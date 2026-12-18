// Test environment defaults (a dedicated database; never the dev database).
process.env.DATABASE_URL ??= "postgres://postgres:postgres@localhost:5432/closelayer_test";
process.env.AUTH_MODE ??= "local";
process.env.SESSION_SECRET ??= "test-session-secret-0123456789-abcdefghijklmnop";
process.env.STORAGE_MODE ??= "local";
process.env.LOCAL_STORAGE_DIR ??= ".local/test-storage";
process.env.INTEGRATIONS_MODE ??= "mock";
process.env.PARTNER_WEBHOOK_SECRET ??= "test-webhook-secret-0123456789-abcdefghijklmnop";
