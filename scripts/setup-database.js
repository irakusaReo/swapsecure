require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function setupDatabase() {
  const client = await pool.connect();
  
  try {
    console.log('Setting up database...\n');
    
    // Read SQL schema file
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    
    // Execute schema
    await client.query(schema);
    
    console.log('✓ Database tables created successfully\n');
    
    // Create indexes
    console.log('Creating indexes...');
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
      CREATE INDEX IF NOT EXISTS idx_users_id_number ON users(id_number);
      CREATE INDEX IF NOT EXISTS idx_users_blockchain_address ON users(blockchain_address);
      CREATE INDEX IF NOT EXISTS idx_swap_requests_user ON sim_swap_requests(user_id);
      CREATE INDEX IF NOT EXISTS idx_swap_requests_status ON sim_swap_requests(status);
      CREATE INDEX IF NOT EXISTS idx_swap_requests_phone ON sim_swap_requests(phone_number);
      CREATE INDEX IF NOT EXISTS idx_agents_code ON agents(agent_code);
      CREATE INDEX IF NOT EXISTS idx_agents_phone ON agents(phone_number);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);
    `);
    
    console.log('✓ Indexes created successfully\n');
    
    console.log('Database setup completed!\n');
    
  } catch (error) {
    console.error('Error setting up database:', error.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

setupDatabase();