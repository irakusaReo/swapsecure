require('dotenv').config();
const bcrypt = require('bcrypt');
const { Pool } = require('pg');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function seedData() {
  const client = await pool.connect();
  
  try {
    console.log('Seeding database with test data...\n');
    
    // Create test users
    console.log('Creating test users...');
    
    const testUsers = [
      {
        phoneNumber: '+254712345678',
        fullName: 'JOHN KAMAU MWANGI',
        idNumber: '12345678',
        yearOfBirth: 1985,
        password: 'Test@1234'
      },
      {
        phoneNumber: '+254722345678',
        fullName: 'MARY WANJIKU KARIUKI',
        idNumber: '23456789',
        yearOfBirth: 1990,
        password: 'Test@1234'
      },
      {
        phoneNumber: '+254733345678',
        fullName: 'PETER OMONDI OTIENO',
        idNumber: '34567890',
        yearOfBirth: 1988,
        password: 'Test@1234'
      }
    ];
    
    for (const user of testUsers) {
      const passwordHash = await bcrypt.hash(user.password, 12);
      const identityHash = crypto
        .createHash('sha256')
        .update(`${user.fullName}${user.idNumber}${user.yearOfBirth}`)
        .digest('hex');
      
      await client.query(`
        INSERT INTO users (
          phone_number, full_name, id_number, year_of_birth,
          password_hash, identity_hash, verification_level
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (phone_number) DO NOTHING
      `, [
        user.phoneNumber,
        user.fullName,
        user.idNumber,
        user.yearOfBirth,
        passwordHash,
        identityHash,
        'BASIC'
      ]);
      
      console.log(`✓ Created user: ${user.phoneNumber}`);
    }
    
    // Create test agents
    console.log('\nCreating test agents...');
    
    const testAgents = [
      {
        agentCode: 'AG001',
        fullName: 'AGENT ONE',
        phoneNumber: '+254745000001',
        agentType: 'MPESA_AGENT',
        location: 'Nairobi CBD',
        region: 'Nairobi',
        password: 'Agent@1234'
      },
      {
        agentCode: 'AG002',
        fullName: 'AGENT TWO',
        phoneNumber: '+254745000002',
        agentType: 'BRAND_AMBASSADOR',
        location: 'Westlands',
        region: 'Nairobi',
        password: 'Agent@1234'
      }
    ];
    
    for (const agent of testAgents) {
      const passwordHash = await bcrypt.hash(agent.password, 12);
      
      await client.query(`
        INSERT INTO agents (
          agent_code, full_name, phone_number, agent_type,
          location, region, password_hash, is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (agent_code) DO NOTHING
      `, [
        agent.agentCode,
        agent.fullName,
        agent.phoneNumber,
        agent.agentType,
        agent.location,
        agent.region,
        passwordHash,
        true
      ]);
      
      console.log(`✓ Created agent: ${agent.agentCode}`);
    }
    
    console.log('\n✓ Database seeded successfully!\n');
    console.log('Test Credentials:');
    console.log('================');
    console.log('\nTest Users:');
    testUsers.forEach(user => {
      console.log(`  Phone: ${user.phoneNumber}`);
      console.log(`  Password: ${user.password}\n`);
    });
    
    console.log('Test Agents:');
    testAgents.forEach(agent => {
      console.log(`  Agent Code: ${agent.agentCode}`);
      console.log(`  Password: ${agent.password}\n`);
    });
    
  } catch (error) {
    console.error('Error seeding database:', error.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seedData();