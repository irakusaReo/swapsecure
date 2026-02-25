const logger = require('../../config/logger');
const { sleep } = require('../../utils/helpers');

class SafaricomMockService {
  /**
   * Mock View 360 - Get customer profile
   */
  async getCustomerProfile(phoneNumber) {
    // Simulate API latency
    await sleep(500);
    
    logger.info('[MOCK] Fetching customer profile from View 360', {
      phoneNumber: this.maskPhone(phoneNumber)
    });
    
    // Generate deterministic mock data based on phone number
    const seed = this.generateSeed(phoneNumber);
    
    return {
      fullName: this.generateMockName(seed),
      idNumber: this.generateMockID(seed),
      yearOfBirth: 1970 + (seed % 35), // 1970-2005
      accountStatus: 'ACTIVE',
      registrationDate: this.generateMockDate(seed),
      currentSimSerial: this.generateMockSimSerial(seed),
      verificationLevel: 'BASIC'
    };
  }
  
  /**
   * Mock M-PESA API - Get account details
   */
  async getMPESADetails(phoneNumber) {
    await sleep(400);
    
    logger.info('[MOCK] Fetching M-PESA details', {
      phoneNumber: this.maskPhone(phoneNumber)
    });
    
    const seed = this.generateSeed(phoneNumber);
    
    return {
      balance: parseFloat((seed * 123.45 % 10000).toFixed(2)),
      fulizaLimit: [0, 500, 1000, 2000, 5000][seed % 5],
      mshwariLimit: [0, 1000, 5000, 10000, 50000][seed % 5],
      kcbMPESALimit: [0, 5000, 10000, 50000, 100000][seed % 5],
      storoTarget: seed % 2 === 0 ? null : 5000,
      lastTransaction: {
        type: 'SEND_MONEY',
        amount: parseFloat((seed * 50 % 5000).toFixed(2)),
        recipient: this.generateMockPhone((seed + 1) % 1000),
        date: new Date(Date.now() - (seed % 30) * 24 * 60 * 60 * 1000).toISOString()
      },
      accountActive: true
    };
  }
  
  /**
   * Mock Siebel - Get customer interactions
   */
  async getCustomerInteractions(phoneNumber) {
    await sleep(300);
    
    logger.info('[MOCK] Fetching customer interactions from Siebel', {
      phoneNumber: this.maskPhone(phoneNumber)
    });
    
    const seed = this.generateSeed(phoneNumber);
    
    return {
      recentCalls: seed % 20,
      lastInteraction: new Date(Date.now() - (seed % 60) * 24 * 60 * 60 * 1000).toISOString(),
      npsScore: 5 + (seed % 6), // 5-10
      satisfactionLevel: ['LOW', 'MEDIUM', 'HIGH'][seed % 3],
      totalInteractions: seed % 100
    };
  }
  
  /**
   * Mock SIM swap execution in Safaricom's system
   */
  async executeSIMSwap(phoneNumber, oldSimSerial, newSimSerial) {
    await sleep(2000); // Simulate processing time
    
    logger.info('[MOCK] Executing SIM swap in Safaricom system', {
      phoneNumber: this.maskPhone(phoneNumber),
      oldSim: oldSimSerial?.substring(0, 8) + '***',
      newSim: newSimSerial.substring(0, 8) + '***'
    });
    
    // Simulate 95% success rate
    const seed = this.generateSeed(phoneNumber);
    const success = seed % 20 !== 0; // 95% success
    
    if (!success) {
      throw new Error('SIM swap execution failed in backend system');
    }
    
    return {
      success: true,
      oldSimDeactivated: true,
      newSimActivated: true,
      activationTime: new Date().toISOString(),
      mpesaSuspended: true, // M-PESA suspended for 24 hours as security measure
      mpesaReactivationTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      message: 'SIM swap completed successfully'
    };
  }
  
  /**
   * Mock - Get FDNs (Frequently Dialed Numbers)
   */
  async getFDNs(phoneNumber, limit = 5) {
    await sleep(300);
    
    const seed = this.generateSeed(phoneNumber);
    const fdns = [];
    
    for (let i = 1; i <= limit; i++) {
      fdns.push({
        number: this.generateMockPhone((seed + i) % 1000),
        callCount: Math.floor(seed * i % 50) + 5,
        lastCall: new Date(Date.now() - (seed + i) % 30 * 24 * 60 * 60 * 1000).toISOString()
      });
    }
    
    return fdns;
  }
  
  /**
   * Mock - Get recent bundles
   */
  async getRecentBundles(phoneNumber) {
    await sleep(300);
    
    const seed = this.generateSeed(phoneNumber);
    
    const bundles = [
      { name: 'Daily Bundle', data: '250MB', validity: '24 hours', price: 20 },
      { name: 'Weekly Bundle', data: '1.5GB', validity: '7 days', price: 100 },
      { name: 'Monthly Bundle', data: '10GB', validity: '30 days', price: 500 }
    ];
    
    return bundles[seed % bundles.length];
  }
  
  /**
   * Mock - Validate SIM serial number
   */
  async validateSimSerial(simSerial) {
    await sleep(200);
    
    // Check format
    if (!/^\d{19,20}$/.test(simSerial)) {
      return {
        valid: false,
        reason: 'Invalid SIM serial format'
      };
    }
    
    // Check if already activated (mock check)
    const seed = parseInt(simSerial.substring(0, 5));
    const alreadyActivated = seed % 100 === 0; // 1% chance
    
    if (alreadyActivated) {
      return {
        valid: false,
        reason: 'SIM card already activated'
      };
    }
    
    return {
      valid: true,
      simType: 'Prepaid',
      provider: 'Safaricom'
    };
  }
  
  // Helper methods for generating deterministic mock data
  
  generateSeed(phoneNumber) {
    // Generate seed from phone number for consistent mock data
    const digits = phoneNumber.replace(/\D/g, '');
    return parseInt(digits.substring(digits.length - 6)) || 123456;
  }
  
  generateMockName(seed) {
    const firstNames = ['JOHN', 'MARY', 'PETER', 'JANE', 'DAVID', 'SARAH', 'JAMES', 'LUCY'];
    const middleNames = ['KAMAU', 'WANJIKU', 'MWANGI', 'AKINYI', 'OMONDI', 'NJERI', 'KIPCHOGE', 'WAMBUI'];
    const lastNames = ['MWANGI', 'ODHIAMBO', 'KARIUKI', 'WANJIRU', 'MUTUA', 'KIBET', 'OTIENO', 'NJOROGE'];
    
    return `${firstNames[seed % firstNames.length]} ${middleNames[(seed + 1) % middleNames.length]} ${lastNames[(seed + 2) % lastNames.length]}`;
  }
  
  generateMockID(seed) {
    // Generate 8-digit ID
    return String(seed).padStart(8, '0');
  }
  
  generateMockDate(seed) {
    const year = 2010 + (seed % 15); // 2010-2025
    const month = (seed % 12) + 1;
    const day = (seed % 28) + 1;
    
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  
  generateMockSimSerial(seed) {
    // Generate 20-digit SIM serial (ICCID format: 89254...)
    return '89254021' + String(seed).padStart(12, '0');
  }
  
  generateMockPhone(seed) {
    const prefixes = ['0712', '0722', '0733', '0745'];
    const prefix = prefixes[seed % prefixes.length];
    const suffix = String(seed).padStart(6, '0').substring(0, 6);
    return prefix + suffix;
  }
  
  maskPhone(phone) {
    if (!phone || phone.length < 10) return phone;
    return phone.substring(0, 4) + '****' + phone.substring(phone.length - 3);
  }
}

module.exports = new SafaricomMockService();