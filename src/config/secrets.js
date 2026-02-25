// config/secrets.js

const AWS = require('aws-sdk');

class SecretsManager {
  constructor() {
    this.client = new AWS.SecretsManager({
      region: process.env.AWS_REGION || 'us-east-1'
    });
  }
  
  async getSecret(secretName) {
    if (process.env.NODE_ENV === 'development') {
      // Use .env file
      return process.env[secretName];
    }
    
    try {
      const data = await this.client.getSecretValue({
        SecretId: secretName
      }).promise();
      
      if ('SecretString' in data) {
        return JSON.parse(data.SecretString);
      }
      
      // Binary secret
      const buff = Buffer.from(data.SecretBinary, 'base64');
      return buff.toString('ascii');
    } catch (error) {
      console.error(`Error fetching secret ${secretName}:`, error);
      throw error;
    }
  }
  
  async refreshSecrets() {
    // Refresh secrets on a schedule (e.g., every hour)
    // This allows key rotation without restarting the app
  }
}

module.exports = new SecretsManager();