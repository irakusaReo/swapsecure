# Common Startup Errors & Solutions

## Error: "Cannot find module 'dotenv'"
**Cause**: Missing dependencies or `npm install` was not run.
**Solution**:
```bash
npm install
```

## Error: "Redis client error: getaddrinfo ENOTFOUND [REPLACE_THIS]"
**Cause**: The `.env` file contains placeholder values for `REDIS_HOST`.
**Solution**: Update your `.env` file with the actual host from your Upstash console.

## Error: "Database connection failed: password authentication failed"
**Cause**: Incorrect database credentials in `.env`.
**Solution**: Verify `DATABASE_USER` and `DATABASE_PASSWORD` in your `.env` file against your Supabase settings.

## Error: "Contract ABIs not found"
**Cause**: The files in `src/contracts/abis/` are placeholders.
**Solution**: Ensure you have copied the actual compiled JSON artifacts from your smart contract deployment.

## Error: "JWT_SECRET must be at least 32 characters long"
**Cause**: Insecure or missing JWT secret.
**Solution**: Run `npm run generate:keys` and copy the generated `JWT_SECRET` to your `.env`.

## Error: "ECONNREFUSED 127.0.0.1:5432"
**Cause**: Local PostgreSQL is not running or the host is incorrect.
**Solution**: Ensure your database is started. If using Supabase, ensure `DATABASE_HOST` does not point to `localhost`.
