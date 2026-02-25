-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Drop existing tables (for clean setup)
DROP TABLE IF EXISTS security_questions CASCADE;
DROP TABLE IF EXISTS blockchain_transactions CASCADE;
DROP TABLE IF EXISTS refresh_tokens CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS sim_swap_requests CASCADE;
DROP TABLE IF EXISTS agents CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- Users Table
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    phone_number VARCHAR(15) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    id_number VARCHAR(20) NOT NULL,
    year_of_birth INTEGER NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    
    biometric_template_encrypted TEXT,
    identity_hash VARCHAR(256) UNIQUE NOT NULL,
    
    blockchain_address VARCHAR(42),
    
    verification_level VARCHAR(20) DEFAULT 'NONE' 
        CHECK (verification_level IN ('NONE', 'BASIC', 'ENHANCED', 'FULL')),
    biometric_verified BOOLEAN DEFAULT FALSE,
    id_document_verified BOOLEAN DEFAULT FALSE,
    
    failed_login_attempts INTEGER DEFAULT 0,
    account_locked_until TIMESTAMP,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP,
    
    CONSTRAINT chk_phone_format CHECK (phone_number ~ '^(\+254|0)[71]\d{8}$')
);

-- Agents Table
CREATE TABLE agents (
    agent_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    agent_code VARCHAR(20) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    phone_number VARCHAR(15) UNIQUE NOT NULL,
    email VARCHAR(255),
    
    agent_type VARCHAR(30) NOT NULL 
        CHECK (agent_type IN ('MPESA_AGENT', 'BRAND_AMBASSADOR', 'CARE_CENTER')),
    
    location VARCHAR(255),
    region VARCHAR(100),
    
    is_active BOOLEAN DEFAULT TRUE,
    blockchain_address VARCHAR(42),
    
    password_hash VARCHAR(255) NOT NULL,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_active TIMESTAMP
);

-- SIM Swap Requests Table
CREATE TABLE sim_swap_requests (
    request_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    
    phone_number VARCHAR(15) NOT NULL,
    old_sim_serial VARCHAR(20),
    new_sim_serial VARCHAR(20) NOT NULL,
    
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'VERIFYING_PERSONAL', 'VERIFYING_BIOMETRIC', 
                         'VERIFYING_ID', 'VERIFYING_QUESTIONS', 'APPROVED', 
                         'COMPLETED', 'REJECTED', 'FAILED')),
    
    personal_details_verified BOOLEAN DEFAULT FALSE,
    face_verification_passed BOOLEAN DEFAULT FALSE,
    id_verification_passed BOOLEAN DEFAULT FALSE,
    security_questions_passed BOOLEAN DEFAULT FALSE,
    
    verification_method VARCHAR(50),
    didit_session_id VARCHAR(100),
    verification_attempts INTEGER DEFAULT 0,
    
    agent_id UUID REFERENCES agents(agent_id),
    agent_approved_at TIMESTAMP,
    
    blockchain_tx_hash VARCHAR(66),
    blockchain_confirmed BOOLEAN DEFAULT FALSE,
    
    initiated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    expires_at TIMESTAMP DEFAULT (CURRENT_TIMESTAMP + INTERVAL '24 hours'),
    
    ip_address INET,
    user_agent TEXT,
    device_info JSONB
);

-- Audit Logs Table
CREATE TABLE audit_logs (
    log_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    resource_id UUID,
    
    actor_type VARCHAR(30) NOT NULL CHECK (actor_type IN ('USER', 'AGENT', 'SYSTEM')),
    actor_id UUID,
    actor_identifier VARCHAR(100),
    
    description TEXT,
    metadata JSONB,
    
    ip_address INET,
    user_agent TEXT,
    
    blockchain_tx_hash VARCHAR(66),
    
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    data_classification VARCHAR(30) 
        CHECK (data_classification IN ('PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED'))
);

-- Security Questions Table
CREATE TABLE security_questions (
    question_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    request_id UUID REFERENCES sim_swap_requests(request_id) ON DELETE CASCADE,
    
    question_type VARCHAR(50) NOT NULL,
    question_text TEXT NOT NULL,
    answer TEXT,
    answer_provided TEXT,
    is_correct BOOLEAN,
    
    asked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Blockchain Transaction Cache
CREATE TABLE blockchain_transactions (
    tx_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tx_hash VARCHAR(66) UNIQUE NOT NULL,
    contract_address VARCHAR(42) NOT NULL,
    function_name VARCHAR(100) NOT NULL,
    
    user_id UUID REFERENCES users(user_id),
    request_id UUID REFERENCES sim_swap_requests(request_id),
    
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED')),
    block_number BIGINT,
    gas_used BIGINT,
    
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP
);

-- Refresh Tokens Table
CREATE TABLE refresh_tokens (
    token_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    revoked BOOLEAN DEFAULT FALSE
);

-- Update timestamp trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();