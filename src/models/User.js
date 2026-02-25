const { query } = require('../config/database');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');
const { encrypt, decrypt } = require('../utils/crypto');

class User {
  /**
   * Create a new user
   */
  static async create({
    phoneNumber,
    fullName,
    idNumber,
    yearOfBirth,
    password,
    biometricHash = null,
    identityHash,
    blockchainAddress = null
  }) {
    const userId = uuidv4();
    const passwordHash = await bcrypt.hash(
      password,
      parseInt(process.env.BCRYPT_ROUNDS) || 12
    );
    
    // Encrypt biometric hash if provided (Kenya Data Protection Act compliance)
    let biometricTemplateEncrypted = null;
    if (biometricHash) {
      biometricTemplateEncrypted = encrypt(biometricHash);
    }
    
    const sql = `
      INSERT INTO users (
        user_id, phone_number, full_name, id_number, year_of_birth,
        password_hash, biometric_template_encrypted, identity_hash,
        blockchain_address, verification_level
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING user_id, phone_number, full_name, created_at
    `;
    
    const values = [
      userId,
      phoneNumber,
      fullName,
      idNumber,
      yearOfBirth,
      passwordHash,
      biometricTemplateEncrypted,
      identityHash,
      blockchainAddress,
      'BASIC' // Initial verification level
    ];
    
    try {
      const result = await query(sql, values);
      
      logger.audit('User created', {
        userId,
        phoneNumber: this.maskPhone(phoneNumber),
        action: 'USER_CREATE'
      });
      
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to create user', {
        error: error.message,
        phoneNumber: this.maskPhone(phoneNumber)
      });
      throw error;
    }
  }
  
  /**
   * Find user by phone number
   */
  static async findByPhone(phoneNumber) {
    const sql = `
      SELECT 
        user_id, phone_number, full_name, id_number, year_of_birth,
        password_hash, identity_hash, blockchain_address,
        verification_level, biometric_verified, id_document_verified,
        failed_login_attempts, account_locked_until,
        created_at, updated_at, last_login
      FROM users
      WHERE phone_number = $1
    `;
    
    const result = await query(sql, [phoneNumber]);
    return result.rows[0] || null;
  }
  
  /**
   * Find user by ID
   */
  static async findById(userId) {
    const sql = `
      SELECT 
        user_id, phone_number, full_name, id_number, year_of_birth,
        identity_hash, blockchain_address,
        verification_level, biometric_verified, id_document_verified,
        created_at, updated_at, last_login
      FROM users
      WHERE user_id = $1
    `;
    
    const result = await query(sql, [userId]);
    return result.rows[0] || null;
  }
  
  /**
   * Find user by identity hash
   */
  static async findByIdentityHash(identityHash) {
    const sql = `
      SELECT user_id, phone_number, full_name
      FROM users
      WHERE identity_hash = $1
    `;
    
    const result = await query(sql, [identityHash]);
    return result.rows[0] || null;
  }
  
  /**
   * Verify password
   */
  static async verifyPassword(user, password) {
    return await bcrypt.compare(password, user.password_hash);
  }
  
  /**
   * Update verification level
   */
  static async updateVerificationLevel(userId, level, biometricVerified = false, idVerified = false) {
    const sql = `
      UPDATE users
      SET 
        verification_level = $2,
        biometric_verified = $3,
        id_document_verified = $4,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
      RETURNING user_id, verification_level
    `;
    
    const result = await query(sql, [userId, level, biometricVerified, idVerified]);
    
    logger.audit('User verification level updated', {
      userId,
      level,
      biometricVerified,
      idVerified,
      action: 'VERIFICATION_LEVEL_UPDATE'
    });
    
    return result.rows[0];
  }
  
  /**
   * Update blockchain address
   */
  static async updateBlockchainAddress(userId, address) {
    const sql = `
      UPDATE users
      SET blockchain_address = $2, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
      RETURNING user_id, blockchain_address
    `;
    
    const result = await query(sql, [userId, address]);
    return result.rows[0];
  }
  
  /**
   * Update biometric data
   */
  static async updateBiometric(userId, biometricHash) {
    const biometricTemplateEncrypted = encrypt(biometricHash);
    
    const sql = `
      UPDATE users
      SET 
        biometric_template_encrypted = $2,
        biometric_verified = true,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
      RETURNING user_id
    `;
    
    const result = await query(sql, [userId, biometricTemplateEncrypted]);
    
    logger.audit('Biometric data updated', {
      userId,
      action: 'BIOMETRIC_UPDATE',
      dataClassification: 'RESTRICTED'
    });
    
    return result.rows[0];
  }
  
  /**
   * Get biometric hash (decrypted)
   */
  static async getBiometricHash(userId) {
    const sql = `
      SELECT biometric_template_encrypted
      FROM users
      WHERE user_id = $1
    `;
    
    const result = await query(sql, [userId]);
    
    if (!result.rows[0] || !result.rows[0].biometric_template_encrypted) {
      return null;
    }
    
    logger.audit('Biometric data accessed', {
      userId,
      action: 'BIOMETRIC_READ',
      dataClassification: 'RESTRICTED'
    });
    
    return decrypt(result.rows[0].biometric_template_encrypted);
  }
  
  /**
   * Record failed login attempt
   */
  static async recordFailedLogin(userId) {
    const lockDuration = parseInt(process.env.ACCOUNT_LOCK_DURATION_MINUTES) || 30;
    const maxAttempts = parseInt(process.env.MAX_LOGIN_ATTEMPTS) || 5;
    
    const sql = `
      UPDATE users
      SET 
        failed_login_attempts = failed_login_attempts + 1,
        account_locked_until = CASE
          WHEN failed_login_attempts + 1 >= $2
          THEN CURRENT_TIMESTAMP + INTERVAL '${lockDuration} minutes'
          ELSE account_locked_until
        END,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
      RETURNING failed_login_attempts, account_locked_until
    `;
    
    const result = await query(sql, [userId, maxAttempts]);
    
    logger.security('Failed login attempt recorded', {
      userId,
      attempts: result.rows[0].failed_login_attempts,
      locked: result.rows[0].account_locked_until !== null
    });
    
    return result.rows[0];
  }
  
  /**
   * Reset failed login attempts
   */
  static async resetFailedLogins(userId) {
    const sql = `
      UPDATE users
      SET 
        failed_login_attempts = 0,
        account_locked_until = NULL,
        last_login = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE user_id = $1
      RETURNING user_id
    `;
    
    const result = await query(sql, [userId]);
    return result.rows[0];
  }
  
  /**
   * Check if account is locked
   */
  static isAccountLocked(user) {
    if (!user.account_locked_until) return false;
    return new Date(user.account_locked_until) > new Date();
  }
  
  /**
   * Mask phone number for logging (privacy)
   */
  static maskPhone(phone) {
    if (!phone || phone.length < 10) return phone;
    return phone.substring(0, 4) + '****' + phone.substring(phone.length - 3);
  }
  
  /**
   * Delete user (GDPR/KPDPA compliance)
   */
  static async deleteUser(userId) {
    const sql = `
      DELETE FROM users
      WHERE user_id = $1
      RETURNING user_id, phone_number
    `;
    
    const result = await query(sql, [userId]);
    
    if (result.rows[0]) {
      logger.audit('User deleted', {
        userId,
        phoneNumber: this.maskPhone(result.rows[0].phone_number),
        action: 'USER_DELETE',
        reason: 'User requested account deletion'
      });
    }
    
    return result.rows[0];
  }
}

module.exports = User;