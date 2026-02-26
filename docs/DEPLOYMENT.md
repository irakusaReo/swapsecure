# Deployment Checklist

## Backend Deployment
- [ ] **Environment Variables**: All variables in `.env` are configured for the production environment.
- [ ] **Database**: Migrations run successfully using `npm run db:migrate`.
- [ ] **Redis**: Upstash (or other) Redis instance is reachable and authorized.
- [ ] **Blockchain**: Smart contracts are deployed to Base Sepolia.
- [ ] **Contract Addresses**: Deployed contract addresses are added to the production `.env`.
- [ ] **Secrets**: All encryption keys and JWT secrets are unique and at least 32 bytes.
- [ ] **Health Check**: `GET /api/v1/health` returns 200 OK with all systems "up".

## Frontend Deployment (React Native)
- [ ] **API_BASE_URL**: Pointed to the production backend URL.
- [ ] **Production Build**: Built with `expo build` or `eas build`.
- [ ] **Permissions**: Camera and biometric permissions are correctly declared.

## Integration Testing
- [ ] **Connectivity**: Frontend can successfully reach the backend `/health` endpoint.
- [ ] **Auth**: New users can register and existing users can log in.
- [ ] **End-to-End**: A full SIM swap flow can be completed from the app through to the blockchain.
- [ ] **Monitoring**: Logs are being correctly written to the `logs/` directory or a log management service.
