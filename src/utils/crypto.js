const crypto = require('crypto');
const logger = require('../config/logger');

// Encryption configuration
const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 128 bits
const AUTH_TAG_LENGTH = 16; // 128 bits
const SALT_LENGTH = 64;

/**
 * Get encryption key from environment
 */
const getEncryptionKey = () => {
  const key = process.env.MASTER_ENCRYPTION_KEY;
  
  if (!key) {
    throw new Error('MASTER_ENCRYPTION_KEY not configured');
  }
  
  // Convert hex string to buffer
  return Buffer.from(key, 'hex');
};

/**
 * Encrypt data using AES-256-GCM
 */
const encrypt = (plaintext) => {
  try {
    if (!plaintext) return null;
    
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    // Return format: iv:authTag:encrypted
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  } catch (error) {
    logger.error('Encryption failed', { error: error.message });
    throw new Error('Encryption failed');
  }
};

/**
 * Decrypt data using AES-256-GCM
 */
const decrypt = (ciphertext) => {
  try {
    if (!ciphertext) return null;
    
    const key = getEncryptionKey();
    const parts = ciphertext.split(':');
    
    if (parts.length !== 3) {
      throw new Error('Invalid ciphertext format');
    }
    
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];
    
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (error) {
    logger.error('Decryption failed', { error: error.message });
    throw new Error('Decryption failed');
  }
};

/**
 * Hash data using SHA-256
 */
const hash = (data) => {
  return crypto.createHash('sha256').update(data).digest('hex');
};

/**
 * Hash data with salt (for passwords - though we use bcrypt for passwords)
 */
const hashWithSalt = (data, salt = null) => {
  if (!salt) {
    salt = crypto.randomBytes(SALT_LENGTH).toString('hex');
  }
  
  const hash = crypto.createHash('sha256').update(data + salt).digest('hex');
  return { hash, salt };
};

/**
 * Verify hashed data
 */
const verifyHash = (data, hash, salt) => {
  const computed = crypto.createHash('sha256').update(data + salt).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(hash));
};

/**
 * Generate random token
 */
const generateToken = (length = 32) => {
  return crypto.randomBytes(length).toString('hex');
};

/**
 * Generate secure random string
 */
const generateSecureString = (length = 16) => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const randomBytes = crypto.randomBytes(length);
  
  for (let i = 0; i < length; i++) {
    result += chars[randomBytes[i] % chars.length];
  }
  
  return result;
};

/**
 * Generate UUID v4
 */
const generateUUID = () => {
  return crypto.randomUUID();
};

/**
 * HMAC signature generation
 */
const generateHMAC = (data, secret) => {
  return crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('hex');
};

/**
 * Verify HMAC signature (timing-safe)
 */
const verifyHMAC = (data, signature, secret) => {
  const expected = generateHMAC(data, secret);
  
  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expected)
    );
  } catch {
    return false;
  }
};

/**
 * Derive key using PBKDF2
 */
const deriveKey = (password, salt, iterations = 100000, keyLength = 32) => {
  return crypto.pbkdf2Sync(password, salt, iterations, keyLength, 'sha256');
};

/**
 * Mask sensitive data for logging
 */
const maskSensitiveData = {
  phone: (phone) => {
    if (!phone || phone.length < 10) return phone;
    return phone.substring(0, 4) + '****' + phone.substring(phone.length - 3);
  },
  
  email: (email) => {
    if (!email || !email.includes('@')) return email;
    const [local, domain] = email.split('@');
    return local.substring(0, 2) + '***@' + domain;
  },
  
  idNumber: (id) => {
    if (!id || id.length < 4) return id;
    return '****' + id.substring(id.length - 4);
  },
  
  cardNumber: (card) => {
    if (!card || card.length < 4) return card;
    return '****-****-****-' + card.substring(card.length - 4);
  }
};

module.exports = {
  encrypt,
  decrypt,
  hash,
  hashWithSalt,
  verifyHash,
  generateToken,
  generateSecureString,
  generateUUID,
  generateHMAC,
  verifyHMAC,
  deriveKey,
  maskSensitiveData
};