# Frontend-Backend Integration Guide

This guide provides the necessary information to connect the SwapSecure React Native mobile application to the backend API.

## API Base Configuration

The backend API is versioned and follows RESTful principles.

- **Base URL**: `http://localhost:3000/api/v1` (or your deployed URL)
- **Content-Type**: `application/json`
- **Authentication**: Bearer Token (JWT)

### API Client Setup (React Native)

```javascript
// src/config/api.js

export const API_BASE_URL = 'http://localhost:3000/api/v1';

export const API_ENDPOINTS = {
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    agentLogin: '/auth/agent/login',
    logout: '/auth/logout',
    profile: '/auth/profile',
  },
  simSwap: {
    initiate: '/sim-swap/initiate',
    verifyPersonal: (id) => `/sim-swap/${id}/verify-personal-details`,
    initiateBiometric: (id) => `/sim-swap/${id}/initiate-biometric`,
    getQuestions: (id) => `/sim-swap/${id}/security-questions`,
    submitAnswers: (id) => `/sim-swap/${id}/security-questions`,
    complete: (id) => `/sim-swap/${id}/complete`,
    status: (id) => `/sim-swap/${id}/status`,
    history: '/sim-swap/history',
  },
  agent: {
    dashboard: '/agent/dashboard',
    pendingRequests: '/agent/requests/pending',
    approveRequest: (id) => `/agent/requests/${id}/approve`,
  },
  health: '/health',
};
```

## Authentication Flow

1.  **Login**: Send credentials to `/auth/login`.
2.  **Storage**: On success, the backend returns an `accessToken` and `refreshToken`.
    - **Recommendation**: Use `expo-secure-store` for storing tokens on mobile devices.
3.  **Authorization**: For all subsequent private requests, include the token in the headers:
    ```
    Authorization: Bearer [ACCESS_TOKEN]
    ```
4.  **Token Expiry**: If a request returns a `401 Unauthorized`, use the `refreshToken` to obtain a new `accessToken`.

## Error Handling

The backend returns errors in a consistent JSON format:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {}, // Optional extra info
    "timestamp": "2023-10-27T10:00:00Z"
  }
}
```

### Common Error Codes
- `UNAUTHORIZED`: Token missing or invalid
- `FORBIDDEN`: Insufficient permissions
- `NOT_FOUND`: Resource not found
- `VALIDATION_ERROR`: Invalid input data (check `details` for specific fields)
- `RATE_LIMIT_EXCEEDED`: Too many requests

## Main SIM Swap Flow

1.  **Initiate**: `POST /sim-swap/initiate` with `phoneNumber` and `newSimSerial`.
2.  **Personal Details**: `POST /sim-swap/:requestId/verify-personal-details` with user's ID number and birth year.
3.  **Biometric**: `POST /sim-swap/:requestId/initiate-biometric`. Returns a `sessionId` for the `didit.me` SDK.
4.  **Questions**: `GET /sim-swap/:requestId/security-questions` to get questions, then `POST` answers.
5.  **Complete**: `POST /sim-swap/:requestId/complete` to finalize and record on the blockchain.

## Environment Variables (.env) for React Native

Create a `.env` file in your React Native project:

```bash
API_URL=http://your-machine-ip:3000/api/v1
DIDIT_SDK_KEY=[REPLACE_WITH_YOUR_DIDIT_SDK_KEY]
ENABLE_MOCK_MODE=false
```

> **Note**: When testing on a physical device, use your computer's local IP address (e.g., `192.168.1.5`) instead of `localhost`.

## Step-by-Step Connection Instructions

1.  **Start the Backend**: Run `npm run dev` and ensure it's listening on port 3000.
2.  **Configure Frontend**: Update `API_BASE_URL` in your React Native app.
3.  **Test Connectivity**: Open the app and check the connection to the `/health` endpoint.
4.  **Register/Login**: Attempt to create an account or log in with existing credentials.
5.  **Start Swap**: Follow the SIM swap flow and monitor the backend logs for any issues.
