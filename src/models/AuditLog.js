const { query } = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');

class AuditLog {
  /**
   * Create audit log entry
   */
  static async create({
    action,
    resourceType,
    resourceId = null,
    actorType,
    actorId = null,
    actorIdentifier = null,
    description = null,
    metadata = null,
    ipAddress = null,
    userAgent = null,
    blockchainTxHash = null,
    dataClassification = 'INTERNAL'
  }) {
    const logId = uuidv4();
    
    const sql = `
      INSERT INTO audit_logs (
        log_id, action, resource_type, resource_id,
        actor_type, actor_id, actor_identifier,
        description, metadata, ip_address, user_agent,
        blockchain_tx_hash, data_classification
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING log_id, timestamp
    `;
    
    const values = [
      logId,
      action,
      resourceType,
      resourceId,
      actorType,
      actorId,
      actorIdentifier,
      description,
      metadata ? JSON.stringify(metadata) : null,
      ipAddress,
      userAgent,
      blockchainTxHash,
      dataClassification
    ];
    
    try {
      const result = await query(sql, values);
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to create audit log', { error: error.message });
      // Don't throw - audit logging should not break main flow
      return null;
    }
  }
  
  /**
   * Log user action
   */
  static async logUserAction(userId, action, resourceType, resourceId, metadata = {}) {
    return await this.create({
      action,
      resourceType,
      resourceId,
      actorType: 'USER',
      actorId: userId,
      metadata
    });
  }
  
  /**
   * Log agent action
   */
  static async logAgentAction(agentId, action, resourceType, resourceId, metadata = {}) {
    return await this.create({
      action,
      resourceType,
      resourceId,
      actorType: 'AGENT',
      actorId: agentId,
      metadata
    });
  }
  
  /**
   * Log system action
   */
  static async logSystemAction(action, resourceType, resourceId, metadata = {}) {
    return await this.create({
      action,
      resourceType,
      resourceId,
      actorType: 'SYSTEM',
      metadata
    });
  }
  
  /**
   * Get logs by resource
   */
  static async getByResource(resourceType, resourceId, limit = 50) {
    const sql = `
      SELECT 
        log_id, action, actor_type, actor_identifier,
        description, metadata, timestamp
      FROM audit_logs
      WHERE resource_type = $1 AND resource_id = $2
      ORDER BY timestamp DESC
      LIMIT $3
    `;
    
    const result = await query(sql, [resourceType, resourceId, limit]);
    return result.rows;
  }
  
  /**
   * Get logs by actor
   */
  static async getByActor(actorType, actorId, limit = 50) {
    const sql = `
      SELECT 
        log_id, action, resource_type, resource_id,
        description, metadata, timestamp
      FROM audit_logs
      WHERE actor_type = $1 AND actor_id = $2
      ORDER BY timestamp DESC
      LIMIT $3
    `;
    
    const result = await query(sql, [actorType, actorId, limit]);
    return result.rows;
  }
  
  /**
   * Get logs by action type
   */
  static async getByAction(action, startDate, endDate, limit = 100) {
    const sql = `
      SELECT *
      FROM audit_logs
      WHERE action = $1
        AND timestamp BETWEEN $2 AND $3
      ORDER BY timestamp DESC
      LIMIT $4
    `;
    
    const result = await query(sql, [action, startDate, endDate, limit]);
    return result.rows;
  }
  
  /**
   * Search audit logs (for compliance reporting)
   */
  static async search({
    action = null,
    resourceType = null,
    actorType = null,
    startDate,
    endDate,
    dataClassification = null,
    limit = 100,
    offset = 0
  }) {
    let sql = `
      SELECT *
      FROM audit_logs
      WHERE timestamp BETWEEN $1 AND $2
    `;
    
    const values = [startDate, endDate];
    let paramIndex = 3;
    
    if (action) {
      sql += ` AND action = $${paramIndex}`;
      values.push(action);
      paramIndex++;
    }
    
    if (resourceType) {
      sql += ` AND resource_type = $${paramIndex}`;
      values.push(resourceType);
      paramIndex++;
    }
    
    if (actorType) {
      sql += ` AND actor_type = $${paramIndex}`;
      values.push(actorType);
      paramIndex++;
    }
    
    if (dataClassification) {
      sql += ` AND data_classification = $${paramIndex}`;
      values.push(dataClassification);
      paramIndex++;
    }
    
    sql += ` ORDER BY timestamp DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    values.push(limit, offset);
    
    const result = await query(sql, values);
    return result.rows;
  }
  
  /**
   * Get compliance report
   * (Summary of sensitive data access for Kenya Data Protection Act)
   */
  static async getComplianceReport(startDate, endDate) {
    const sql = `
      SELECT 
        action,
        data_classification,
        COUNT(*) as access_count,
        COUNT(DISTINCT actor_id) as unique_actors
      FROM audit_logs
      WHERE timestamp BETWEEN $1 AND $2
        AND data_classification IN ('CONFIDENTIAL', 'RESTRICTED')
      GROUP BY action, data_classification
      ORDER BY access_count DESC
    `;
    
    const result = await query(sql, [startDate, endDate]);
    return result.rows;
  }
}

module.exports = AuditLog;