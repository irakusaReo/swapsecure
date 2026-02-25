const { query } = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');

class SIMSwapRequest {
  /**
   * Create new SIM swap request
   */
  static async create({
    userId,
    phoneNumber,
    oldSimSerial = null,
    newSimSerial,
    verificationMethod = 'self-service',
    ipAddress = null,
    userAgent = null,
    deviceInfo = null
  }) {
    const requestId = uuidv4();
    
    const sql = `
      INSERT INTO sim_swap_requests (
        request_id, user_id, phone_number, old_sim_serial, new_sim_serial,
        verification_method, status, ip_address, user_agent, device_info
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING 
        request_id, user_id, phone_number, status, 
        verification_method, initiated_at, expires_at
    `;
    
    const values = [
      requestId,
      userId,
      phoneNumber,
      oldSimSerial,
      newSimSerial,
      verificationMethod,
      'PENDING',
      ipAddress,
      userAgent,
      deviceInfo ? JSON.stringify(deviceInfo) : null
    ];
    
    const result = await query(sql, values);
    
    logger.audit('SIM swap request created', {
      requestId,
      userId,
      phoneNumber: this.maskPhone(phoneNumber),
      method: verificationMethod,
      action: 'SIM_SWAP_INITIATED'
    });
    
    return result.rows[0];
  }
  
  /**
   * Find request by ID
   */
  static async findById(requestId) {
    const sql = `
      SELECT 
        r.*,
        u.phone_number as user_phone,
        u.full_name,
        u.verification_level
      FROM sim_swap_requests r
      JOIN users u ON r.user_id = u.user_id
      WHERE r.request_id = $1
    `;
    
    const result = await query(sql, [requestId]);
    return result.rows[0] || null;
  }
  
  /**
   * Find active request by user ID
   */
  static async findActiveByUserId(userId) {
    const sql = `
      SELECT *
      FROM sim_swap_requests
      WHERE user_id = $1
        AND status NOT IN ('COMPLETED', 'REJECTED', 'FAILED')
        AND expires_at > CURRENT_TIMESTAMP
      ORDER BY initiated_at DESC
      LIMIT 1
    `;
    
    const result = await query(sql, [userId]);
    return result.rows[0] || null;
  }
  
  /**
   * Find request by didit session ID
   */
  static async findByDiditSession(sessionId) {
    const sql = `
      SELECT *
      FROM sim_swap_requests
      WHERE didit_session_id = $1
    `;
    
    const result = await query(sql, [sessionId]);
    return result.rows[0] || null;
  }
  
  /**
   * Update status
   */
  static async updateStatus(requestId, status) {
    const sql = `
      UPDATE sim_swap_requests
      SET 
        status = $2,
        updated_at = CURRENT_TIMESTAMP,
        completed_at = CASE 
          WHEN $2 IN ('COMPLETED', 'REJECTED', 'FAILED') 
          THEN CURRENT_TIMESTAMP 
          ELSE completed_at 
        END
      WHERE request_id = $1
      RETURNING request_id, status, completed_at
    `;
    
    const result = await query(sql, [requestId, status]);
    
    logger.audit('SIM swap status updated', {
      requestId,
      status,
      action: 'SIM_SWAP_STATUS_UPDATE'
    });
    
    return result.rows[0];
  }
  
  /**
   * Update verification flags
   */
  static async updateVerification(requestId, verificationData) {
    const {
      personalDetailsVerified,
      faceVerificationPassed,
      idVerificationPassed,
      securityQuestionsPassed,
      diditSessionId
    } = verificationData;
    
    const sql = `
      UPDATE sim_swap_requests
      SET 
        personal_details_verified = COALESCE($2, personal_details_verified),
        face_verification_passed = COALESCE($3, face_verification_passed),
        id_verification_passed = COALESCE($4, id_verification_passed),
        security_questions_passed = COALESCE($5, security_questions_passed),
        didit_session_id = COALESCE($6, didit_session_id),
        verification_attempts = verification_attempts + 1,
        updated_at = CURRENT_TIMESTAMP
      WHERE request_id = $1
      RETURNING *
    `;
    
    const values = [
      requestId,
      personalDetailsVerified,
      faceVerificationPassed,
      idVerificationPassed,
      securityQuestionsPassed,
      diditSessionId
    ];
    
    const result = await query(sql, values);
    
    logger.audit('SIM swap verification updated', {
      requestId,
      verificationData,
      action: 'VERIFICATION_UPDATE'
    });
    
    return result.rows[0];
  }
  
  /**
   * Set blockchain transaction hash
   */
  static async setBlockchainTx(requestId, txHash, confirmed = false) {
    const sql = `
      UPDATE sim_swap_requests
      SET 
        blockchain_tx_hash = $2,
        blockchain_confirmed = $3,
        updated_at = CURRENT_TIMESTAMP
      WHERE request_id = $1
      RETURNING request_id, blockchain_tx_hash, blockchain_confirmed
    `;
    
    const result = await query(sql, [requestId, txHash, confirmed]);
    
    logger.audit('Blockchain transaction recorded', {
      requestId,
      txHash,
      confirmed,
      action: 'BLOCKCHAIN_TX_RECORD'
    });
    
    return result.rows[0];
  }
  
  /**
   * Set agent approval
   */
  static async setAgentApproval(requestId, agentId) {
    const sql = `
      UPDATE sim_swap_requests
      SET 
        agent_id = $2,
        agent_approved_at = CURRENT_TIMESTAMP,
        status = 'APPROVED',
        updated_at = CURRENT_TIMESTAMP
      WHERE request_id = $1
      RETURNING request_id, agent_id, agent_approved_at
    `;
    
    const result = await query(sql, [requestId, agentId]);
    
    logger.audit('SIM swap approved by agent', {
      requestId,
      agentId,
      action: 'AGENT_APPROVAL'
    });
    
    return result.rows[0];
  }
  
  /**
   * Get user's swap history
   */
  static async getHistory(userId, limit = 10) {
    const sql = `
      SELECT 
        request_id, phone_number, old_sim_serial, new_sim_serial,
        status, verification_method, blockchain_tx_hash,
        initiated_at, completed_at
      FROM sim_swap_requests
      WHERE user_id = $1
      ORDER BY initiated_at DESC
      LIMIT $2
    `;
    
    const result = await query(sql, [userId, limit]);
    return result.rows;
  }
  
  /**
   * Check if all verifications passed
   */
  static hasAllVerificationsPassed(request) {
    // At minimum, need personal details and either (face + ID) OR security questions
    const personalOk = request.personal_details_verified;
    const biometricOk = request.face_verification_passed && request.id_verification_passed;
    const questionsOk = request.security_questions_passed;
    
    return personalOk && (biometricOk || questionsOk);
  }
  
  /**
   * Check if request is expired
   */
  static isExpired(request) {
    if (!request.expires_at) return false;
    return new Date(request.expires_at) < new Date();
  }
  
  /**
   * Mask phone number for logging
   */
  static maskPhone(phone) {
    if (!phone || phone.length < 10) return phone;
    return phone.substring(0, 4) + '****' + phone.substring(phone.length - 3);
  }
  
  /**
   * Get statistics (for dashboard)
   */
  static async getStatistics(startDate, endDate) {
    const sql = `
      SELECT 
        COUNT(*) as total_requests,
        COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) as completed,
        COUNT(CASE WHEN status = 'REJECTED' THEN 1 END) as rejected,
        COUNT(CASE WHEN status = 'FAILED' THEN 1 END) as failed,
        COUNT(CASE WHEN verification_method = 'self-service' THEN 1 END) as self_service,
        COUNT(CASE WHEN verification_method = 'agent-assisted' THEN 1 END) as agent_assisted,
        AVG(
          EXTRACT(EPOCH FROM (completed_at - initiated_at))
        ) as avg_completion_time_seconds
      FROM sim_swap_requests
      WHERE initiated_at BETWEEN $1 AND $2
    `;
    
    const result = await query(sql, [startDate, endDate]);
    return result.rows[0];
  }
}

module.exports = SIMSwapRequest;