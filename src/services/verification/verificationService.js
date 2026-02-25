const logger = require('../../config/logger');
const User = require('../../models/User');
const SIMSwapRequest = require('../../models/SIMSwapRequest');
const diditService = require('../didit/diditService');
const blockchainService = require('../blockchain/blockchainService');
const safaricomMockService = require('../safaricom/safaricomMockService');
const { ValidationError, NotFoundError } = require('../../utils/errors');
const { verificationAttempts } = require('../../utils/metrics');

class VerificationService {
  /**
   * Verify personal details against Safaricom records
   */
  async verifyPersonalDetails(requestId, providedDetails) {
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request) {
        throw new NotFoundError('SIM swap request');
      }
      
      const user = await User.findById(request.user_id);
      
      // Get customer profile from Safaricom systems
      const safaricomProfile = await safaricomMockService.getCustomerProfile(
        request.phone_number
      );
      
      // Verify full name
      const nameMatch = this.normalizeString(providedDetails.fullName) === 
                       this.normalizeString(safaricomProfile.fullName);
      
      // Verify ID number
      const idMatch = providedDetails.idNumber === safaricomProfile.idNumber;
      
      // Verify year of birth
      const yobMatch = parseInt(providedDetails.yearOfBirth) === 
                      parseInt(safaricomProfile.yearOfBirth);
      
      const allMatch = nameMatch && idMatch && yobMatch;
      
      logger.info('Personal details verification', {
        requestId,
        nameMatch,
        idMatch,
        yobMatch,
        allMatch
      });
      
      verificationAttempts.inc({
        type: 'personal_details',
        result: allMatch ? 'success' : 'failed'
      });
      
      if (allMatch) {
        // Update request
        await SIMSwapRequest.updateVerification(requestId, {
          personalDetailsVerified: true
        });
        
        // Update status
        await SIMSwapRequest.updateStatus(requestId, 'VERIFYING_BIOMETRIC');
      }
      
      return {
        verified: allMatch,
        details: {
          nameMatch,
          idMatch,
          yobMatch
        }
      };
    } catch (error) {
      logger.error('Personal details verification failed', {
        requestId,
        error: error.message
      });
      
      verificationAttempts.inc({
        type: 'personal_details',
        result: 'error'
      });
      
      throw error;
    }
  }
  
  /**
   * Initiate biometric verification (face + ID)
   */
  async initiateBiometricVerification(requestId, userId) {
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request) {
        throw new NotFoundError('SIM swap request');
      }
      
      // Initialize didit.me session
      const session = await diditService.initializeVerification(userId, requestId, {
        verificationType: 'face_and_id'
      });
      
      // Update request with session ID
      await SIMSwapRequest.updateVerification(requestId, {
        diditSessionId: session.sessionId
      });
      
      logger.info('Biometric verification initiated', {
        requestId,
        sessionId: session.sessionId
      });
      
      return {
        sessionId: session.sessionId,
        sdkToken: session.sdkToken,
        expiresAt: session.expiresAt
      };
    } catch (error) {
      logger.error('Failed to initiate biometric verification', {
        requestId,
        error: error.message
      });
      throw error;
    }
  }
  
  /**
   * Process biometric verification results (from webhook)
   */
  async processBiometricResults(sessionId, verificationData) {
    try {
      const request = await SIMSwapRequest.findByDiditSession(sessionId);
      
      if (!request) {
        throw new NotFoundError('SIM swap request for session');
      }
      
      const { faceMatch, livenessCheck, idVerified, extractedData, biometricHash } = verificationData;
      
      const passed = faceMatch && livenessCheck && idVerified;
      
      logger.info('Biometric verification results', {
        requestId: request.request_id,
        sessionId,
        faceMatch,
        livenessCheck,
        idVerified,
        passed
      });
      
      verificationAttempts.inc({
        type: 'biometric',
        result: passed ? 'success' : 'failed'
      });
      
      if (passed) {
        // Update request
        await SIMSwapRequest.updateVerification(request.request_id, {
          faceVerificationPassed: true,
          idVerificationPassed: true
        });
        
        // Update user's biometric data if provided
        if (biometricHash) {
          await User.updateBiometric(request.user_id, biometricHash);
        }
        
        // Update user verification level
        await User.updateVerificationLevel(
          request.user_id,
          'ENHANCED',
          true,
          true
        );
        
        // Record on blockchain
        if (process.env.ENABLE_BLOCKCHAIN === 'true') {
          await blockchainService.recordVerification(
            request.request_id,
            'BIOMETRIC_AND_ID'
          );
        }
        
        // Move to next step
        await SIMSwapRequest.updateStatus(request.request_id, 'APPROVED');
      } else {
        // Move to alternative verification (security questions)
        await SIMSwapRequest.updateStatus(request.request_id, 'VERIFYING_QUESTIONS');
      }
      
      return { passed, extractedData };
    } catch (error) {
      logger.error('Failed to process biometric results', {
        sessionId,
        error: error.message
      });
      
      verificationAttempts.inc({
        type: 'biometric',
        result: 'error'
      });
      
      throw error;
    }
  }
  
  /**
   * Generate security questions based on user's Safaricom usage
   */
  async generateSecurityQuestions(requestId, userId) {
    try {
      const request = await SIMSwapRequest.findById(requestId);
      const user = await User.findById(userId);
      
      // Get M-PESA and usage details
      const mpesaDetails = await safaricomMockService.getMPESADetails(user.phone_number);
      const customerProfile = await safaricomMockService.getCustomerProfile(user.phone_number);
      
      // Build pool of possible questions
      const questionPool = [];
      
      // M-PESA balance question
      if (mpesaDetails.balance !== null) {
        questionPool.push({
          type: 'MPESA_BALANCE',
          question: 'What is your current M-PESA balance?',
          answer: mpesaDetails.balance,
          margin: this.getBalanceMargin(mpesaDetails.balance)
        });
      }
      
      // Fuliza limit
      if (mpesaDetails.fulizaLimit) {
        questionPool.push({
          type: 'FULIZA_LIMIT',
          question: 'What is your M-PESA Fuliza limit?',
          answer: mpesaDetails.fulizaLimit,
          exactMatch: true
        });
      }
      
      // M-Shwari limit
      if (mpesaDetails.mshwariLimit) {
        questionPool.push({
          type: 'MSHWARI_LIMIT',
          question: 'What is your M-Shwari limit?',
          answer: mpesaDetails.mshwariLimit,
          exactMatch: true
        });
      }
      
      // Last transaction
      if (mpesaDetails.lastTransaction) {
        questionPool.push({
          type: 'LAST_TRANSACTION',
          question: 'What was the amount of your last M-PESA transaction?',
          answer: mpesaDetails.lastTransaction.amount,
          margin: 10
        });
      }
      
      // Registration date
      if (customerProfile.registrationDate) {
        const regDate = new Date(customerProfile.registrationDate);
        questionPool.push({
          type: 'REGISTRATION_DATE',
          question: 'In which year did you register this number?',
          answer: regDate.getFullYear(),
          exactMatch: true
        });
      }
      
      // Select 3 random questions
      const selectedQuestions = this.shuffleArray(questionPool).slice(0, 3);
      
      // Store questions in database for later verification
      const questionsWithIds = selectedQuestions.map(q => ({
        ...q,
        questionId: require('uuid').v4()
      }));
      
      // Store in database
      for (const question of questionsWithIds) {
        await this.storeSecurityQuestion(requestId, userId, question);
      }
      
      logger.info('Security questions generated', {
        requestId,
        questionCount: questionsWithIds.length
      });
      
      // Return questions without answers
      return questionsWithIds.map(q => ({
        questionId: q.questionId,
        type: q.type,
        question: q.question
      }));
    } catch (error) {
      logger.error('Failed to generate security questions', {
        requestId,
        error: error.message
      });
      throw error;
    }
  }
  
  /**
   * Verify security question answers
   */
  async verifySecurityAnswers(requestId, answers) {
    try {
      const request = await SIMSwapRequest.findById(requestId);
      
      if (!request) {
        throw new NotFoundError('SIM swap request');
      }
      
      // Get stored questions
      const questions = await this.getStoredSecurityQuestions(requestId);
      
      if (questions.length === 0) {
        throw new ValidationError('No security questions found for this request');
      }
      
      let correctCount = 0;
      const results = [];
      
      for (const answer of answers) {
        const question = questions.find(q => q.question_id === answer.questionId);
        
        if (!question) {
          continue;
        }
        
        const isCorrect = this.checkAnswer(
          answer.answer,
          JSON.parse(question.answer),
          question.margin
        );
        
        correctCount += isCorrect ? 1 : 0;
        
        results.push({
          questionId: answer.questionId,
          correct: isCorrect
        });
        
        // Update in database
        await this.updateSecurityQuestionResult(
          question.question_id,
          answer.answer,
          isCorrect
        );
      }
      
      // Need at least 2 out of 3 correct
      const passed = correctCount >= 2;
      
      logger.info('Security questions verification', {
        requestId,
        totalQuestions: questions.length,
        correctCount,
        passed
      });
      
      verificationAttempts.inc({
        type: 'security_questions',
        result: passed ? 'success' : 'failed'
      });
      
      if (passed) {
        // Update request
        await SIMSwapRequest.updateVerification(requestId, {
          securityQuestionsPassed: true
        });
        
        // Update status to approved
        await SIMSwapRequest.updateStatus(requestId, 'APPROVED');
        
        // Record on blockchain
        if (process.env.ENABLE_BLOCKCHAIN === 'true') {
          await blockchainService.recordVerification(
            requestId,
            'SECURITY_QUESTIONS'
          );
        }
      }
      
      return {
        passed,
        correctCount,
        totalQuestions: questions.length,
        results
      };
    } catch (error) {
      logger.error('Security questions verification failed', {
        requestId,
        error: error.message
      });
      
      verificationAttempts.inc({
        type: 'security_questions',
        result: 'error'
      });
      
      throw error;
    }
  }
  
  // Helper methods
  
  normalizeString(str) {
    return str.trim().toUpperCase().replace(/\s+/g, ' ');
  }
  
  getBalanceMargin(balance) {
    if (balance <= 100) return 10;
    if (balance <= 1000) return 50;
    if (balance <= 10000) return 100;
    return Math.ceil(balance * 0.1);
  }
  
  checkAnswer(providedAnswer, correctAnswer, margin = 0) {
    // Numeric answer with margin
    if (typeof correctAnswer === 'number' && margin > 0) {
      const provided = parseFloat(providedAnswer);
      return Math.abs(provided - correctAnswer) <= margin;
    }
    
    // Exact match
    return String(providedAnswer).toLowerCase() === String(correctAnswer).toLowerCase();
  }
  
  shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }
  
  async storeSecurityQuestion(requestId, userId, question) {
    const { query } = require('../../config/database');
    
    const sql = `
      INSERT INTO security_questions (
        question_id, user_id, request_id, question_type, question_text, answer
      )
      VALUES ($1, $2, $3, $4, $5, $6)
    `;
    
    await query(sql, [
      question.questionId,
      userId,
      requestId,
      question.type,
      question.question,
      JSON.stringify({ answer: question.answer, margin: question.margin || 0 })
    ]);
  }
  
  async getStoredSecurityQuestions(requestId) {
    const { query } = require('../../config/database');
    
    const sql = `
      SELECT question_id, question_type, question_text, answer
      FROM security_questions
      WHERE request_id = $1
      ORDER BY asked_at
    `;
    
    const result = await query(sql, [requestId]);
    return result.rows;
  }
  
  async updateSecurityQuestionResult(questionId, providedAnswer, isCorrect) {
    const { query } = require('../../config/database');
    
    const sql = `
      UPDATE security_questions
      SET 
        answer_provided = $2,
        is_correct = $3
      WHERE question_id = $1
    `;
    
    await query(sql, [questionId, String(providedAnswer), isCorrect]);
  }
}

module.exports = new VerificationService();