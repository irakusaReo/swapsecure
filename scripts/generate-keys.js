const crypto = require('crypto');

/**
 * Generate a random 64-character hex string (32 bytes)
 */
function generateKey() {
  return crypto.randomBytes(32).toString('hex');
}

console.log('--- SwapSecure Encryption Key Generator ---');
console.log('\nCopy these values into your .env file:\n');

const masterKey = generateKey();
const dbKey = generateKey();
const jwtSecret = generateKey();
const refreshSecret = generateKey();

console.log(`MASTER_ENCRYPTION_KEY=${masterKey}`);
console.log(`DATABASE_ENCRYPTION_KEY=${dbKey}`);
console.log(`JWT_SECRET=${jwtSecret}`);
console.log(`JWT_REFRESH_SECRET=${refreshSecret}`);

console.log('\n--- Keep these keys secure and NEVER share them! ---');
