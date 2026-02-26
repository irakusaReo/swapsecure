# Frontend + Backend Integration Testing Guide

Follow these steps to ensure the entire SwapSecure system is working correctly.

## Phase 1: Backend Verification
1.  **Start the server**: `npm run dev`
2.  **Check Health**: Run `curl http://localhost:3000/api/v1/health`
    - Verify `status` is `healthy`.
    - Verify `database` and `redis` are `up`.

## Phase 2: Frontend Connection
1.  **Configure `.env`**: Set `API_BASE_URL` to your backend URL.
2.  **Run Frontend**: `npx expo start`
3.  **Network Check**: Ensure the app shows a "Connected" status or does not throw a network error on the landing page.

## Phase 3: Functional Scenarios

### Scenario 1: User Registration
- **Action**: Fill in the registration form on the app.
- **Verification**:
    - App shows "Registration Successful".
    - Backend logs show a `POST /auth/register` with status 201.
    - Check database `users` table for the new record.

### Scenario 2: Initiate SIM Swap
- **Action**: Start a new swap request in the app.
- **Verification**:
    - Backend logs show `POST /sim-swap/initiate`.
    - A new record appears in the `sim_swap_requests` table with status `PENDING`.

### Scenario 3: Biometric Verification
- **Action**: Complete the face scan in the app.
- **Verification**:
    - Backend logs show interaction with the `didit.me` webhook (if configured) or the initiate-biometric endpoint.
    - Request status updates to `VERIFYING_BIOMETRIC`.

### Scenario 4: Blockchain Confirmation
- **Action**: Complete the final step of the swap.
- **Verification**:
    - Backend logs show `Transaction confirmed` with a hash.
    - Status updates to `COMPLETED` or `APPROVED`.
    - Check the Base Sepolia explorer for the transaction.

## Troubleshooting Connectivity
- If the app can't reach the backend, try using your machine's IP address instead of `localhost` in the frontend `.env`.
- Check that the backend's `CORS_ORIGIN` includes the URL where the frontend is running (e.g., `http://localhost:8081` for Metro).
