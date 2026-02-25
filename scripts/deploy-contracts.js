require('dotenv').config();
const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const logger = require('../src/config/logger');

// Compile contracts first (using hardhat or similar)
// For this demo, we assume contracts are already compiled

async function deployContracts() {
  try {
    logger.info('Starting smart contract deployment to Base network');
    
    // Connect to Base network
    const provider = new ethers.JsonRpcProvider(process.env.BLOCKCHAIN_RPC_URL);
    const wallet = new ethers.Wallet(process.env.BLOCKCHAIN_PRIVATE_KEY, provider);
    
    logger.info('Wallet connected', {
      address: wallet.address,
      network: await provider.getNetwork()
    });
    
    // Check balance
    const balance = await provider.getBalance(wallet.address);
    logger.info(`Wallet balance: ${ethers.formatEther(balance)} ETH`);
    
    if (balance < ethers.parseEther('0.01')) {
      throw new Error('Insufficient balance for deployment. Please add funds to wallet.');
    }
    
    // Load contract artifacts
    const userRegistryArtifact = require('../src/contracts/artifacts/UserRegistry.json');
    const simSwapManagerArtifact = require('../src/contracts/artifacts/SIMSwapManager.json');
    const accessControlArtifact = require('../src/contracts/artifacts/AccessControl.json');
    
    // Deploy UserRegistry
    logger.info('Deploying UserRegistry contract...');
    const UserRegistryFactory = new ethers.ContractFactory(
      userRegistryArtifact.abi,
      userRegistryArtifact.bytecode,
      wallet
    );
    
    const userRegistry = await UserRegistryFactory.deploy();
    await userRegistry.waitForDeployment();
    const userRegistryAddress = await userRegistry.getAddress();
    
    logger.info('UserRegistry deployed', { address: userRegistryAddress });
    
    // Deploy SIMSwapManager
    logger.info('Deploying SIMSwapManager contract...');
    const SIMSwapManagerFactory = new ethers.ContractFactory(
      simSwapManagerArtifact.abi,
      simSwapManagerArtifact.bytecode,
      wallet
    );
    
    const simSwapManager = await SIMSwapManagerFactory.deploy();
    await simSwapManager.waitForDeployment();
    const simSwapManagerAddress = await simSwapManager.getAddress();
    
    logger.info('SIMSwapManager deployed', { address: simSwapManagerAddress });
    
    // Deploy AccessControl
    logger.info('Deploying AccessControl contract...');
    const AccessControlFactory = new ethers.ContractFactory(
      accessControlArtifact.abi,
      accessControlArtifact.bytecode,
      wallet
    );
    
    const accessControl = await AccessControlFactory.deploy();
    await accessControl.waitForDeployment();
    const accessControlAddress = await accessControl.getAddress();
    
    logger.info('AccessControl deployed', { address: accessControlAddress });
    
    // Save deployment info
    const deploymentInfo = {
      network: process.env.BLOCKCHAIN_NETWORK,
      chainId: (await provider.getNetwork()).chainId.toString(),
      deployer: wallet.address,
      timestamp: new Date().toISOString(),
      contracts: {
        UserRegistry: {
          address: userRegistryAddress,
          transactionHash: userRegistry.deploymentTransaction().hash
        },
        SIMSwapManager: {
          address: simSwapManagerAddress,
          transactionHash: simSwapManager.deploymentTransaction().hash
        },
        AccessControl: {
          address: accessControlAddress,
          transactionHash: accessControl.deploymentTransaction().hash
        }
      }
    };
    
    // Save to file
    const deploymentPath = path.join(__dirname, '../deployment.json');
    fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
    
    logger.info('Deployment completed successfully', deploymentInfo);
    
    // Save ABIs
    const abiPath = path.join(__dirname, '../src/contracts/abis');
    if (!fs.existsSync(abiPath)) {
      fs.mkdirSync(abiPath, { recursive: true });
    }
    
    fs.writeFileSync(
      path.join(abiPath, 'UserRegistry.json'),
      JSON.stringify(userRegistryArtifact.abi, null, 2)
    );
    
    fs.writeFileSync(
      path.join(abiPath, 'SIMSwapManager.json'),
      JSON.stringify(simSwapManagerArtifact.abi, null, 2)
    );
    
    fs.writeFileSync(
      path.join(abiPath, 'AccessControl.json'),
      JSON.stringify(accessControlArtifact.abi, null, 2)
    );
    
    logger.info('ABIs saved to src/contracts/abis/');
    
    console.log('\n===========================================');
    console.log('DEPLOYMENT SUCCESSFUL!');
    console.log('===========================================');
    console.log('\nAdd these addresses to your .env file:\n');
    console.log(`CONTRACT_USER_REGISTRY=${userRegistryAddress}`);
    console.log(`CONTRACT_SIM_SWAP_MANAGER=${simSwapManagerAddress}`);
    console.log(`CONTRACT_ACCESS_CONTROL=${accessControlAddress}`);
    console.log('\n===========================================\n');
    
  } catch (error) {
    logger.error('Deployment failed', { error: error.message, stack: error.stack });
    process.exit(1);
  }
}

// Run deployment
if (require.main === module) {
  deployContracts();
}

module.exports = deployContracts;