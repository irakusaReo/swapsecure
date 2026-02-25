# SwapSecure Backend API

Blockchain-powered SIM swap verification system for Safaricom Decode 4.0 Challenge.

## Overview

SwapSecure eliminates the need for physical retail visits for SIM swaps by providing secure, biometric-verified remote SIM swap capabilities with blockchain-backed audit trails.

## Features

- 🔐 **Multi-factor Verification**: Biometric (face + ID) + Security Questions
- ⛓️ **Blockchain Integration**: Immutable records on Base L2
- 🎯 **Agent Support**: MobiGo device integration for agent-assisted swaps
- 📊 **Compliance**: Kenya Data Protection Act compliant with full audit logging
- 🚀 **Production Ready**: Complete error handling, logging, and monitoring

## Tech Stack

- **Backend**: Node.js, Express.js
- **Database**: PostgreSQL, Redis
- **Blockchain**: Base (Ethereum L2), Solidity, ethers.js
- **Biometrics**: didit.me API
- **Authentication**: JWT (RS256)

## Prerequisites

- Node.js 18+
- PostgreSQL 15+
- Redis 7+
- Base testnet wallet with test ETH
- didit.me API key

## Quick Start

### 1. Clone and Install
```bash
git clone <repository-url>
cd swapsecure-backend
npm install
```

### 2. Environment Configuration
```bash
cp .env.example .env
# Edit .env with your configuration
```

### 3. Database Setup
```bash
# Create database
createdb swapsecure

# Run migrations
npm run db:migrate

# Seed test data
npm run db:seed
```

### 4. Deploy Smart Contracts
```bash
# Deploy to Base Sepolia testnet
npm run deploy:contracts

# Copy contract addresses to .env
```

### 5. Start Development Server
```bash
npm run dev
```

API will be available at `http://localhost:3000`

## Docker Setup
```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f app

# Stop services
docker-compose down
```

## API Documentation

### Base URL
```
http://localhost:3000/api/v1
```

### Authentication Endpoints

#### Register User
```http
POST /auth/register
Content-Type: application/json

{
  "phoneNumber": "+254712345678",
  "fullName": "JOHN KAMAU MWANGI",
  "idNumber": "12345678",
  "yearOfBirth": 1985,
  "password": "SecurePass123!"
}
```

#### Login
```http
POST /auth/login
Content-Type: application/json

{
  "phoneNumber": "+254712345678",
  "password": "SecurePass123!"
}
```

### SIM Swap Endpoints

#### Initiate SIM Swap
```http
POST /sim-swap/initiate
Authorization: Bearer <token>
Content-Type: application/json

{
  "phoneNumber": "+254712345678",
  "newSimSerial": "89254021994105234871",
  "oldSimSerial": "89254021003487612905"
}
```

#### Verify Personal Details
```http
POST /sim-swap/:requestId/verify-personal-details
Authorization: Bearer <token>
Content-Type: application/json

{
  "fullName": "JOHN KAMAU MWANGI",
  "idNumber": "12345678",
  "yearOfBirth": 1985
}
```

Full API documentation: [API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)

## Project Structure
```
swapsecure-backend/
├── src/
│   ├── config/          # Configuration files
│   ├── controllers/     # Request handlers
│   ├── services/        # Business logic
│   ├── models/          # Database models
│   ├── middleware/      # Express middleware
│   ├── routes/          # API routes
│   ├── utils/           # Helper functions
│   └── contracts/       # Smart contracts
├── scripts/             # Setup and deployment scripts
├── tests/               # Test files
├── docs/                # Documentation
├── .env.example         # Environment variables template
└── docker-compose.yml   # Docker configuration
```

## Testing
```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test file
npm test -- tests/unit/userModel.test.js
```

## Deployment

See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for production deployment guide.

## Security

- All sensitive data encrypted at rest (AES-256-GCM)
- TLS 1.3 for data in transit
- JWT with RS256 for authentication
- Rate limiting on all endpoints
- Input validation and sanitization
- OWASP security headers (Helmet.js)

## Compliance

- Kenya Data Protection Act 2019 compliant
- Full audit logging for compliance
- Biometric data handling with privacy by design
- Right to deletion (GDPR/KPDPA)

## Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## License

MIT License - see [LICENSE](LICENSE) file

## Support

For issues or questions:
- Email: support@swapsecure.co.ke
- GitHub Issues: [Create Issue](https://github.com/swapsecure/backend/issues)

## Team

SwapSecure Team - Safaricom Decode 4.0 Challenge

---

Built with ❤️ in Kenya