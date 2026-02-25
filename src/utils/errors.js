const { StatusCodes } = require('http-status-codes');

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, details = []) {
    super(message, StatusCodes.BAD_REQUEST, 'VALIDATION_ERROR');
    this.details = details;
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, StatusCodes.UNAUTHORIZED, 'AUTHENTICATION_ERROR');
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Insufficient permissions') {
    super(message, StatusCodes.FORBIDDEN, 'AUTHORIZATION_ERROR');
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, StatusCodes.NOT_FOUND, 'NOT_FOUND');
  }
}

class ConflictError extends AppError {
  constructor(message) {
    super(message, StatusCodes.CONFLICT, 'CONFLICT');
  }
}

class BlockchainError extends AppError {
  constructor(message) {
    super(message, StatusCodes.INTERNAL_SERVER_ERROR, 'BLOCKCHAIN_ERROR');
  }
}

class ExternalAPIError extends AppError {
  constructor(service, message) {
    super(`${service} error: ${message}`, StatusCodes.BAD_GATEWAY, 'EXTERNAL_API_ERROR');
    this.service = service;
  }
}

class DatabaseError extends AppError {
  constructor(message) {
    super(message, StatusCodes.INTERNAL_SERVER_ERROR, 'DATABASE_ERROR');
  }
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  BlockchainError,
  ExternalAPIError,
  DatabaseError
};