# SwapSecure Backend Quick Start Guide

Welcome to SwapSecure! Follow these steps to get your backend environment up and running.

## Prerequisites

- **Node.js**: Version 18.x or higher (check with `node -v`)
- **NPM**: Version 9.x or higher (check with `npm -v`)
- **PostgreSQL**: Local or a Supabase account
- **Redis**: Local or an Upstash account
- **Git**: Installed on your machine

## Step-by-Step Setup

### 1. Clone the repository
```bash
git clone [BACKEND_REPO_URL] swapsecure-backend
cd swapsecure-backend
```

### 2. Install dependencies
```bash
npm install
```

### 3. Environment Configuration
Create a `.env` file from the provided template:
```bash
cp .env.example .env
```
Open `.env` and fill in the required values (see the comments in the file for guidance).

### 4. Generate Security Keys
Generate your encryption keys and JWT secrets:
```bash
npm run generate:keys
```
Copy the generated keys into your `.env` file.

### 5. Database Setup
Ensure your PostgreSQL database is running and accessible. Then, run the setup script:
```bash
npm run db:migrate
```
*(Optional) Seed some demo data:*
```bash
npm run db:seed
```

### 6. Start the Server
For development with automatic restarts:
```bash
npm run dev
```
For production:
```bash
npm start
```

## Verifying the Installation

- **Health Check**: Visit `http://localhost:3000/health` in your browser. You should see `{"status": "healthy"}`.
- **API Version**: Visit `http://localhost:3000/api/v1` to see the API root.
- **Logs**: Check the `logs/` directory for any error logs.

## Common Issues & Fixes

### Error: "Cannot find module 'dotenv'"
- **Fix**: Run `npm install`.

### Error: "Database connection failed"
- **Fix**: Check your `DATABASE_URL` in `.env`. Ensure your DB is running and accepting connections.

### Error: "Redis client error"
- **Fix**: Check your `REDIS_URL` in `.env`. If using Upstash, ensure the credentials are correct.

### Error: "Contract ABIs not found"
- **Fix**: Ensure `src/contracts/abis/` contains the compiled contract JSON files. If missing, placeholders have been provided.

## Next Steps
Once the backend is running, follow the [Frontend Integration Guide](./docs/INTEGRATION.md) to connect your React Native app.
