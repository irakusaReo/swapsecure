const { query } = require('../config/database');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');

class Agent {
  /**
   * Create new agent
   */
  static async create({
    agentCode,
    fullName,
    phoneNumber,
    email = null,
    agentType,
    location = null,
    region = null,
    password,
    blockchainAddress = null
  }) {
    const agentId = uuidv4();
    const passwordHash = await bcrypt.hash(
      password,
      parseInt(process.env.BCRYPT_ROUNDS) || 12
    );
    
    const sql = `
      INSERT INTO agents (
        agent_id, agent_code, full_name, phone_number, email,
        agent_type, location, region, password_hash, blockchain_address
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING 
        agent_id, agent_code, full_name, phone_number, 
        agent_type, location, created_at
    `;
    
    const values = [
      agentId,
      agentCode,
      fullName,
      phoneNumber,
      email,
      agentType,
      location,
      region,
      passwordHash,
      blockchainAddress
    ];
    
    const result = await query(sql, values);
    
    logger.audit('Agent created', {
      agentId,
      agentCode,
      agentType,
      action: 'AGENT_CREATE'
    });
    
    return result.rows[0];
  }
  
  /**
   * Find agent by code
   */
  static async findByCode(agentCode) {
    const sql = `
      SELECT *
      FROM agents
      WHERE agent_code = $1 AND is_active = true
    `;
    
    const result = await query(sql, [agentCode]);
    return result.rows[0] || null;
  }
  
  /**
   * Find agent by ID
   */
  static async findById(agentId) {
    const sql = `
      SELECT 
        agent_id, agent_code, full_name, phone_number, email,
        agent_type, location, region, blockchain_address,
        is_active, created_at, last_active
      FROM agents
      WHERE agent_id = $1
    `;
    
    const result = await query(sql, [agentId]);
    return result.rows[0] || null;
  }
  
  /**
   * Find agent by phone number
   */
  static async findByPhone(phoneNumber) {
    const sql = `
      SELECT *
      FROM agents
      WHERE phone_number = $1 AND is_active = true
    `;
    
    const result = await query(sql, [phoneNumber]);
    return result.rows[0] || null;
  }
  
  /**
   * Verify password
   */
  static async verifyPassword(agent, password) {
    return await bcrypt.compare(password, agent.password_hash);
  }
  
  /**
   * Update last active timestamp
   */
  static async updateLastActive(agentId) {
    const sql = `
      UPDATE agents
      SET last_active = CURRENT_TIMESTAMP
      WHERE agent_id = $1
      RETURNING agent_id, last_active
    `;
    
    const result = await query(sql, [agentId]);
    return result.rows[0];
  }
  
  /**
   * Update blockchain address
   */
  static async updateBlockchainAddress(agentId, address) {
    const sql = `
      UPDATE agents
      SET blockchain_address = $2
      WHERE agent_id = $1
      RETURNING agent_id, blockchain_address
    `;
    
    const result = await query(sql, [agentId, address]);
    return result.rows[0];
  }
  
  /**
   * Deactivate agent
   */
  static async deactivate(agentId) {
    const sql = `
      UPDATE agents
      SET is_active = false
      WHERE agent_id = $1
      RETURNING agent_id, is_active
    `;
    
    const result = await query(sql, [agentId]);
    
    logger.audit('Agent deactivated', {
      agentId,
      action: 'AGENT_DEACTIVATE'
    });
    
    return result.rows[0];
  }
  
  /**
   * Activate agent
   */
  static async activate(agentId) {
    const sql = `
      UPDATE agents
      SET is_active = true
      WHERE agent_id = $1
      RETURNING agent_id, is_active
    `;
    
    const result = await query(sql, [agentId]);
    
    logger.audit('Agent activated', {
      agentId,
      action: 'AGENT_ACTIVATE'
    });
    
    return result.rows[0];
  }
  
  /**
   * Get agent statistics
   */
  static async getStatistics(agentId, startDate, endDate) {
    const sql = `
      SELECT 
        COUNT(*) as total_approvals,
        COUNT(CASE WHEN s.status = 'COMPLETED' THEN 1 END) as successful_swaps,
        AVG(EXTRACT(EPOCH FROM (s.completed_at - s.agent_approved_at))) as avg_processing_time
      FROM sim_swap_requests s
      WHERE s.agent_id = $1
        AND s.agent_approved_at BETWEEN $2 AND $3
    `;
    
    const result = await query(sql, [agentId, startDate, endDate]);
    return result.rows[0];
  }
  
  /**
   * Get all active agents by type
   */
  static async getByType(agentType, region = null) {
    let sql = `
      SELECT 
        agent_id, agent_code, full_name, phone_number,
        agent_type, location, region, last_active
      FROM agents
      WHERE agent_type = $1 AND is_active = true
    `;
    
    const values = [agentType];
    
    if (region) {
      sql += ` AND region = $2`;
      values.push(region);
    }
    
    sql += ` ORDER BY full_name`;
    
    const result = await query(sql, values);
    return result.rows;
  }
}

module.exports = Agent;