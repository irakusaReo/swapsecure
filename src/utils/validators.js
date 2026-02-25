/**
 * Validate Kenyan phone number
 */
const isValidKenyanPhone = (phone) => {
  const regex = /^(\+?254|0)[71]\d{8}$/;
  return regex.test(phone);
};

/**
 * Normalize Kenyan phone number to international format
 */
const normalizeKenyanPhone = (phone) => {
  // Remove spaces, dashes, parentheses
  phone = phone.replace(/[\s\-()]/g, '');
  
  // Convert to +254 format
  if (phone.startsWith('0')) {
    return '+254' + phone.substring(1);
  }
  if (phone.startsWith('254')) {
    return '+' + phone;
  }
  if (phone.startsWith('+254')) {
    return phone;
  }
  
  throw new Error('Invalid Kenyan phone number format');
};

/**
 * Validate Kenyan ID number
 */
const isValidKenyanID = (id) => {
  // Kenyan IDs are 1-8 digits
  const regex = /^\d{1,8}$/;
  return regex.test(id);
};

/**
 * Validate SIM serial number (ICCID)
 */
const isValidSimSerial = (serial) => {
  // ICCID is typically 19-20 digits
  const regex = /^\d{19,20}$/;
  return regex.test(serial);
};

/**
 * Validate year of birth
 */
const isValidYearOfBirth = (year) => {
  const currentYear = new Date().getFullYear();
  const minYear = 1900;
  const maxYear = currentYear - 10; // Must be at least 10 years old
  
  return year >= minYear && year <= maxYear;
};

/**
 * Validate email address
 */
const isValidEmail = (email) => {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
};

/**
 * Validate password strength
 */
const isStrongPassword = (password) => {
  // At least 8 characters, 1 uppercase, 1 lowercase, 1 number
  const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
  return regex.test(password);
};

/**
 * Validate UUID
 */
const isValidUUID = (uuid) => {
  const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return regex.test(uuid);
};

/**
 * Validate Ethereum address
 */
const isValidEthereumAddress = (address) => {
  const regex = /^0x[a-fA-F0-9]{40}$/;
  return regex.test(address);
};

/**
 * Validate transaction hash
 */
const isValidTxHash = (hash) => {
  const regex = /^0x[a-fA-F0-9]{64}$/;
  return regex.test(hash);
};

/**
 * Sanitize string (prevent XSS)
 */
const sanitizeString = (str) => {
  if (typeof str !== 'string') return str;
  
  return str
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
    .trim();
};

/**
 * Validate date range
 */
const isValidDateRange = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return false;
  }
  
  return start <= end;
};

/**
 * Validate pagination parameters
 */
const validatePagination = (page, limit) => {
  const p = parseInt(page);
  const l = parseInt(limit);
  
  if (isNaN(p) || p < 1) return false;
  if (isNaN(l) || l < 1 || l > 100) return false;
  
  return true;
};

module.exports = {
  isValidKenyanPhone,
  normalizeKenyanPhone,
  isValidKenyanID,
  isValidSimSerial,
  isValidYearOfBirth,
  isValidEmail,
  isStrongPassword,
  isValidUUID,
  isValidEthereumAddress,
  isValidTxHash,
  sanitizeString,
  isValidDateRange,
  validatePagination
};