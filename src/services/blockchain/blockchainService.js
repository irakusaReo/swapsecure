const { ethers } = require('ethers');
const logger = require('../../config/logger');
const {
  provider,
  wallet,
  contracts,
  getGasPrice,
  estimateGas,
  waitForTransaction,
  generateIdentityHash,
  generatePhoneHash
} = require('../../config/blockchain');
const { BlockchainError } = require('../../utils/errors');
const { blockchainTransactions } = require('../../utils/metrics');
const { query } = require('../../config/database');

class BlockchainService {
  /**
   * Register user identity on blockchain
   */
  async registerUser(userId, phoneNumber, biometricHash, idNumber) {
    try {
      if (!contracts.userRegistry) {
        throw new BlockchainError('UserRegistry contract not initialized');
      }
      
      // Generate identity hash (simplified ZK proof)
      const salt = ethers.randomBytes(32);
      const identityHash = generateIdentityHash(biometricHash, idNumber, salt);
      const phoneHash = generatePhoneHash(phoneNumber);
      
      logger.info('Registering user on blockchain', {
        userId,
        phoneHash: phoneHash.substring(0, 10) + '...'
      });
      
      // Estimate gas
      const gasLimit = await estimateGas(
        contracts.userRegistry,
        'registerUser',
        [phoneHash, identityHash]
      );
      
      // Get gas price
      const feeData = await getGasPrice();
      
      // Submit transaction
      const tx = await contracts.userRegistry.registerUser(phoneHash, identityHash, {
        gasLimit,
        maxFeePerGas: feeData.maxFeePerGas,
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas
      });
      
      logger.info('User registration transaction submitted', {
        userId,
        txHash: tx.hash
      });
      
      // Store transaction in database
      await this.recordTransaction(
        tx.hash,
        contracts.userRegistry.target,
        'registerUser',
        userId,
        null
      );
      
      // Wait for confirmation (async - don't block)
      waitForTransaction(tx.hash).then(async (receipt) => {
        await this.updateTransactionStatus(tx.hash, 'CONFIRMED', receipt.blockNumber);
        
        logger.info('User registration confirmed on blockchain', {
          userId,
          txHash: tx.hash,
          blockNumber: receipt.blockNumber
        });
        
        blockchainTransactions.inc({
          contract: 'UserRegistry',
          function: 'registerUser',
          status: 'success'
        });
      }).catch((error) => {
        logger.error('User registration transaction failed', {
          userId,
          txHash: tx.hash,
          error: error.message
        });
        
        blockchainTransactions.inc({
          contract: 'UserRegistry',
          function: 'registerUser',
          status: 'failed'
        });
      });
      
      return {
        txHash: tx.hash,
        identityHash,
        phoneHash
      };
    } catch (error) {
      logger.error('Failed to register user on blockchain', {
        userId,
        error: error.message
      });
      
      blockchainTransactions.inc({
        contract: 'UserRegistry',
        function: 'registerUser',
        status: 'error'
      });
      
      throw new BlockchainError('Failed to register user identity on blockchain');
    }
  }
  
  /**
   * Initiate SIM swap on blockchain
   */
  async initiateSIMSwap(requestId, userId, phoneNumber, oldSimSerial, newSimSerial) {
    try {
      if (!contracts.simSwapManager) {
        throw new BlockchainError('SIMSwapManager contract not initialized');
      }
      
      const phoneHash = generatePhoneHash(phoneNumber);
      
      // Convert SIM serials to bytes32 for storage efficiency
      const oldSimBytes = ethers.zeroPadValue(
        ethers.toUtf8Bytes(oldSimSerial || ''),
        32
      );
      const newSimBytes = ethers.zeroPadValue(
        ethers.toUtf8Bytes(newSimSerial),
        32
      );
      
      logger.info('Initiating SIM swap on blockchain', {
        requestId,
        userId
      });
      
      // Estimate gas
      const gasLimit = await estimateGas(
        contracts.simSwapManager,
        'initiateSIMSwap',
        [phoneHash, oldSimBytes, newSimBytes]
      );
      
      // Get gas price
      const feeData = await getGasPrice();
      
      // Submit transaction
      const tx = await contracts.simSwapManager.initiateSIMSwap(
        phoneHash,
        oldSimBytes,
        newSimBytes,
        {
          gasLimit,
          maxFeePerGas: feeData.maxFeePerGas,
          maxPriorityFeePerGas: feeData.maxPriorityFeePerGas
        }
      );
      
      logger.info('SIM swap initiation transaction submitted', {
        requestId,
        txHash: tx.hash
      });
      
      // Store transaction
      await this.recordTransaction(
        tx.hash,
        contracts.simSwapManager.target,
        'initiateSIMSwap',
        userId,
        requestId
      );
      
      // Wait for confirmation
      waitForTransaction(tx.hash).then(async (receipt) => {
        await this.updateTransactionStatus(tx.hash, 'CONFIRMED', receipt.blockNumber);
        
        // Extract swap ID from event
        const event = receipt.logs.find(log => {
          try {
            const parsed = contracts.simSwapManager.interface.parseLog(log);
            return parsed.name === 'SIMSwapInitiated';
          } catch {
            return false;
          }
        });
        
        if (event) {
          const parsed = contracts.simSwapManager.interface.parseLog(event);
          const swapId = parsed.args.swapId;
          
          logger.info('SIM swap initiated on blockchain', {
            requestId,
            txHash: tx.hash,
            blockNumber: receipt.blockNumber,
            swapId: swapId.toString()
          });
        }
        
        blockchainTransactions.inc({
          contract: 'SIMSwapManager',
          function: 'initiateSIMSwap',
          status: 'success'
        });
      }).catch((error) => {
        logger.error('SIM swap initiation failed', {
          requestId,
          txHash: tx.hash,
          error: error.message
        });
        
        blockchainTransactions.inc({
          contract: 'SIMSwapManager',
          function: 'initiateSIMSwap',
          status: 'failed'
        });
      });
      
      return {
        txHash: tx.hash
      };
    } catch (error) {
      logger.error('Failed to initiate SIM swap on blockchain', {
        requestId,
        error: error.message
      });
      
      blockchainTransactions.inc({
        contract: 'SIMSwapManager',
        function: 'initiateSIMSwap',
        status: 'error'
      });
      
      throw new BlockchainError('Failed to initiate SIM swap on blockchain');
    }
  }
  
  /**
   * Record verification completion on blockchain
   */
  async recordVerification(requestId, verificationType) {
    try {
      if (!contracts.simSwapManager) {
        throw new BlockchainError('SIMSwapManager contract not initialized');
      }
      
      // Get swap ID from database (would be stored after initiation)
      const swapIdBytes = ethers.zeroPadValue(
        ethers.toUtf8Bytes(requestId),
        32
      );
      
      // Map verification type to enum
      const verificationTypeMap = {
        'PERSONAL_DETAILS': 0,
        'BIOMETRIC': 1,
        'ID_DOCUMENT': 2,
        'SECURITY_QUESTIONS': 3,
        'BIOMETRIC_AND_ID': 4
      };
      
      const typeEnum = verificationTypeMap[verificationType] || 0;
      
      logger.info('Recording verification on blockchain', {
        requestId,
        verificationType
      });
      
      const gasLimit = await estimateGas(
        contracts.simSwapManager,
        'completeVerification',
        [swapIdBytes, typeEnum]
      );
      
      const feeData = await getGasPrice();
      
      const tx = await contracts.simSwapManager.completeVerification(
        swapIdBytes,
        typeEnum,
        {
          gasLimit,
          maxFeePerGas: feeData.maxFeePerGas,
          maxPriorityFeePerGas: feeData.maxPriorityFeePerGas
        }
      );
      
      logger.info('Verification recording transaction submitted', {
        requestId,
        txHash: tx.hash
      });
      
      await this.recordTransaction(
        tx.hash,
        contracts.simSwapManager.target,
        'completeVerification',
        null,
        requestId
      );
      
      blockchainTransactions.inc({
        contract: 'SIMSwapManager',
        function: 'completeVerification',
        status: 'pending'
      });
      
      return { txHash: tx.hash };
    } catch (error) {
      logger.error('Failed to record verification on blockchain', {
        requestId,
        error: error.message
      });
      
      blockchainTransactions.inc({
        contract: 'SIMSwapManager',
        function: 'completeVerification',
        status: 'error'
      });
      
      // Don't throw - verification recording is not critical
      return null;
    }
  }
  
  /**
   * Approve SIM swap on blockchain (final step)
   */
  async approveSIMSwap(requestId, approverAddress = null) {
    try {
      if (!contracts.simSwapManager) {
        throw new BlockchainError('SIMSwapManager contract not initialized');
      }
      
      const swapIdBytes = ethers.zeroPadValue(
        ethers.toUtf8Bytes(requestId),
        32
      );
      
      logger.info('Approving SIM swap on blockchain', {
        requestId
      });
      
      const gasLimit = await estimateGas(
        contracts.simSwapManager,
        'approveSIMSwap',
        [swapIdBytes]
      );
      
      const feeData = await getGasPrice();
      
      const tx = await contracts.simSwapManager.approveSIMSwap(swapIdBytes, {
        gasLimit,
        maxFeePerGas: feeData.maxFeePerGas,
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas
      });
      
      logger.info('SIM swap approval transaction submitted', {
        requestId,
        txHash: tx.hash
      });
      
      await this.recordTransaction(
        tx.hash,
        contracts.simSwapManager.target,
        'approveSIMSwap',
        null,
        requestId
      );
      
      waitForTransaction(tx.hash).then(async (receipt) => {
        await this.updateTransactionStatus(tx.hash, 'CONFIRMED', receipt.blockNumber);
        
        logger.info('SIM swap approved on blockchain', {
          requestId,
          txHash: tx.hash,
          blockNumber: receipt.blockNumber
        });
        
        blockchainTransactions.inc({
          contract: 'SIMSwapManager',
          function: 'approveSIMSwap',
          status: 'success'
        });
      }).catch((error) => {
        logger.error('SIM swap approval failed', {
          requestId,
          txHash: tx.hash,
          error: error.message
        });
        
        blockchainTransactions.inc({
          contract: 'SIMSwapManager',
          function: 'approveSIMSwap',
          status: 'failed'
        });
      });
      
      return { txHash: tx.hash };
    } catch (error) {
      logger.error('Failed to approve SIM swap on blockchain', {
        requestId,
        error: error.message
      });
      
      blockchainTransactions.inc({
        contract: 'SIMSwapManager',
        function: 'approveSIMSwap',
        status: 'error'
      });
      
      throw new BlockchainError('Failed to approve SIM swap on blockchain');
    }
  }
  
  /**
   * Get user identity from blockchain
   */
  async getUserIdentity(phoneNumber) {
    try {
      if (!contracts.userRegistry) {
        throw new BlockchainError('UserRegistry contract not initialized');
      }
      
      const phoneHash = generatePhoneHash(phoneNumber);
      
      const identityHash = await contracts.userRegistry.getUserIdentity(phoneHash);
      
      return identityHash;
    } catch (error) {
      logger.error('Failed to get user identity from blockchain', {
        error: error.message
      });
      return null;
    }
  }
  
  /**
   * Check if user is registered on blockchain
   */
  async isUserRegistered(phoneNumber) {
    try {
      if (!contracts.userRegistry) {
        return false;
      }
      
      const phoneHash = generatePhoneHash(phoneNumber);
      
      const isRegistered = await contracts.userRegistry.isUserRegistered(phoneHash);
      
      return isRegistered;
    } catch (error) {
      logger.error('Failed to check user registration on blockchain', {
        error: error.message
      });
      return false;
    }
  }
  
  /**
   * Get current block number
   */
  async getCurrentBlock() {
    try {
      return await provider.getBlockNumber();
    } catch (error) {
      logger.error('Failed to get current block number', {
        error: error.message
      });
      throw new BlockchainError('Failed to get current block number');
    }
  }
  
  /**
   * Get transaction receipt
   */
  async getTransactionReceipt(txHash) {
    try {
      return await provider.getTransactionReceipt(txHash);
    } catch (error) {
      logger.error('Failed to get transaction receipt', {
        txHash,
        error: error.message
      });
      return null;
    }
  }
  
  /**
   * Record transaction in database
   */
  async recordTransaction(txHash, contractAddress, functionName, userId = null, requestId = null) {
    const sql = `
      INSERT INTO blockchain_transactions (
        tx_hash, contract_address, function_name, user_id, request_id, status
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (tx_hash) DO NOTHING
    `;
    
    await query(sql, [
      txHash,
      contractAddress,
      functionName,
      userId,
      requestId,
      'PENDING'
    ]);
  }
  
  /**
   * Update transaction status in database
   */
  async updateTransactionStatus(txHash, status, blockNumber = null) {
    const sql = `
      UPDATE blockchain_transactions
      SET 
        status = $2,
        block_number = $3,
        confirmed_at = CASE WHEN $2 = 'CONFIRMED' THEN CURRENT_TIMESTAMP ELSE confirmed_at END
      WHERE tx_hash = $1
    `;
    
    await query(sql, [txHash, status, blockNumber]);
  }
  
  /**
   * Get wallet balance
   */
  async getWalletBalance() {
    try {
      if (!wallet) {
        throw new BlockchainError('Wallet not initialized');
      }
      
      const balance = await provider.getBalance(wallet.address);
      return ethers.formatEther(balance);
    } catch (error) {
      logger.error('Failed to get wallet balance', {
        error: error.message
      });
      throw new BlockchainError('Failed to get wallet balance');
    }
  }
}

module.exports = new BlockchainService();