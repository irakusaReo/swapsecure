const { ethers } = require('ethers');
const logger = require('./logger');

// Blockchain configuration
const blockchainConfig = {
  network: process.env.BLOCKCHAIN_NETWORK || 'base-sepolia',
  rpcUrl: process.env.BLOCKCHAIN_RPC_URL || 'https://sepolia.base.org',
  chainId: parseInt(process.env.BLOCKCHAIN_CHAIN_ID) || 84532,
  privateKey: process.env.BLOCKCHAIN_PRIVATE_KEY,
  gasLimit: parseInt(process.env.BLOCKCHAIN_GAS_LIMIT) || 500000,
  gasPriceMultiplier: parseFloat(process.env.BLOCKCHAIN_GAS_PRICE_MULTIPLIER) || 1.2
};

// Contract addresses
const contractAddresses = {
  userRegistry: process.env.CONTRACT_USER_REGISTRY,
  simSwapManager: process.env.CONTRACT_SIM_SWAP_MANAGER,
  accessControl: process.env.CONTRACT_ACCESS_CONTROL
};

// Contract ABIs (will be loaded from compiled contracts)
let contractABIs = {
  userRegistry: null,
  simSwapManager: null,
  accessControl: null
};

// Provider and wallet
let provider = null;
let wallet = null;
let contracts = {
  userRegistry: null,
  simSwapManager: null,
  accessControl: null
};

/**
 * Initialize blockchain connection
 */
const initBlockchain = async () => {
  try {
    // Create provider
    provider = new ethers.JsonRpcProvider(blockchainConfig.rpcUrl);
    
    // Test connection
    const network = await provider.getNetwork();
    logger.info('Blockchain provider connected', {
      network: network.name,
      chainId: network.chainId.toString()
    });
    
    // Validate chain ID
    if (Number(network.chainId) !== blockchainConfig.chainId) {
      throw new Error(
        `Chain ID mismatch. Expected ${blockchainConfig.chainId}, got ${network.chainId}`
      );
    }
    
    // Create wallet
    if (blockchainConfig.privateKey) {
      wallet = new ethers.Wallet(blockchainConfig.privateKey, provider);
      const balance = await provider.getBalance(wallet.address);
      
      logger.info('Blockchain wallet initialized', {
        address: wallet.address,
        balance: ethers.formatEther(balance) + ' ETH'
      });
      
      // Warn if balance is low
      if (balance < ethers.parseEther('0.01')) {
        logger.warn('Low wallet balance! Please add funds to continue transactions');
      }
    } else {
      logger.warn('No private key provided, blockchain writes will not be available');
    }
    
    // Load contract ABIs
    try {
      contractABIs.userRegistry = require('../contracts/abis/UserRegistry.json');
      contractABIs.simSwapManager = require('../contracts/abis/SIMSwapManager.json');
      contractABIs.accessControl = require('../contracts/abis/AccessControl.json');
      
      logger.info('Contract ABIs loaded successfully');
    } catch (error) {
      logger.error('Failed to load contract ABIs', { error: error.message });
      logger.warn('Contract interactions will not be available until ABIs are provided');
    }
    
    // Initialize contract instances
    if (wallet && contractABIs.userRegistry) {
      contracts.userRegistry = new ethers.Contract(
        contractAddresses.userRegistry,
        contractABIs.userRegistry,
        wallet
      );
      
      contracts.simSwapManager = new ethers.Contract(
        contractAddresses.simSwapManager,
        contractABIs.simSwapManager,
        wallet
      );
      
      contracts.accessControl = new ethers.Contract(
        contractAddresses.accessControl,
        contractABIs.accessControl,
        wallet
      );
      
      logger.info('Smart contracts initialized', {
        userRegistry: contractAddresses.userRegistry,
        simSwapManager: contractAddresses.simSwapManager,
        accessControl: contractAddresses.accessControl
      });
    }
    
    return { provider, wallet, contracts };
  } catch (error) {
    logger.error('Failed to initialize blockchain', { error: error.message });
    throw error;
  }
};

/**
 * Get current block number
 */
const getCurrentBlock = async () => {
  if (!provider) throw new Error('Blockchain not initialized');
  return await provider.getBlockNumber();
};

/**
 * Get gas price
 */
const getGasPrice = async () => {
  if (!provider) throw new Error('Blockchain not initialized');
  const feeData = await provider.getFeeData();
  return feeData;
};

/**
 * Estimate gas for transaction
 */
const estimateGas = async (contract, method, args) => {
  try {
    const estimatedGas = await contract[method].estimateGas(...args);
    // Add 20% buffer
    const gasLimit = estimatedGas * BigInt(120) / BigInt(100);
    return gasLimit;
  } catch (error) {
    logger.error('Gas estimation failed', {
      contract: contract.target,
      method,
      error: error.message
    });
    // Return default gas limit
    return BigInt(blockchainConfig.gasLimit);
  }
};

/**
 * Wait for transaction confirmation
 */
const waitForTransaction = async (txHash, confirmations = 1) => {
  if (!provider) throw new Error('Blockchain not initialized');
  
  logger.info('Waiting for transaction confirmation', {
    txHash,
    confirmations
  });
  
  const receipt = await provider.waitForTransaction(txHash, confirmations);
  
  if (!receipt) {
    throw new Error('Transaction receipt not found');
  }
  
  if (receipt.status === 0) {
    throw new Error('Transaction failed');
  }
  
  logger.info('Transaction confirmed', {
    txHash,
    blockNumber: receipt.blockNumber,
    gasUsed: receipt.gasUsed.toString()
  });
  
  return receipt;
};

/**
 * Get transaction by hash
 */
const getTransaction = async (txHash) => {
  if (!provider) throw new Error('Blockchain not initialized');
  return await provider.getTransaction(txHash);
};

/**
 * Get transaction receipt
 */
const getTransactionReceipt = async (txHash) => {
  if (!provider) throw new Error('Blockchain not initialized');
  return await provider.getTransactionReceipt(txHash);
};

/**
 * Generate identity hash for blockchain
 * (Simplified ZK proof - keccak256 hash of biometric + salt)
 */
const generateIdentityHash = (biometricHash, idNumber, salt) => {
  const packed = ethers.solidityPacked(
    ['bytes32', 'string', 'bytes32'],
    [biometricHash, idNumber, salt]
  );
  return ethers.keccak256(packed);
};

/**
 * Generate phone hash for privacy
 */
const generatePhoneHash = (phoneNumber) => {
  return ethers.keccak256(ethers.toUtf8Bytes(phoneNumber));
};

module.exports = {
  blockchainConfig,
  contractAddresses,
  provider,
  wallet,
  contracts,
  initBlockchain,
  getCurrentBlock,
  getGasPrice,
  estimateGas,
  waitForTransaction,
  getTransaction,
  getTransactionReceipt,
  generateIdentityHash,
  generatePhoneHash
};