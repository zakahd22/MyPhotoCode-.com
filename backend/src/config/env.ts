/**
 * Typed & validated environment variables.
 * The app will crash on startup if any required var is missing — better to fail
 * fast in dev than to get cryptic errors in production.
 */
function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`❌ Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(key: string, defaultValue: string): string {
  return process.env[key] ?? defaultValue;
}

export const env = {
  // Server
  NODE_ENV: optionalEnv('NODE_ENV', 'development'),
  PORT: parseInt(optionalEnv('PORT', '3000'), 10),
  API_PREFIX: optionalEnv('API_PREFIX', '/api/v2'),

  // Database
  DATABASE_URL: requireEnv('DATABASE_URL'),

  // JWT
  JWT_SECRET: requireEnv('JWT_SECRET'),
  JWT_EXPIRES_IN: optionalEnv('JWT_EXPIRES_IN', '7d'),
  JWT_REFRESH_SECRET: requireEnv('JWT_REFRESH_SECRET'),
  JWT_REFRESH_EXPIRES_IN: optionalEnv('JWT_REFRESH_EXPIRES_IN', '30d'),

  // CORS
  FRONTEND_URL: optionalEnv('FRONTEND_URL', 'http://localhost:4200'),

  // File storage
  UPLOAD_DIR: optionalEnv('UPLOAD_DIR', './uploads'),
  MAX_FILE_SIZE_MB: parseInt(optionalEnv('MAX_FILE_SIZE_MB', '10'), 10),

  // Email
  SMTP_HOST: optionalEnv('SMTP_HOST', ''),
  SMTP_PORT: parseInt(optionalEnv('SMTP_PORT', '587'), 10),
  SMTP_USER: optionalEnv('SMTP_USER', ''),
  SMTP_PASS: optionalEnv('SMTP_PASS', ''),
  EMAIL_FROM: optionalEnv('EMAIL_FROM', 'noreply@myphotocode.com'),

  // SMS (Esendex)
  ESENDEX_ACCOUNT: optionalEnv('ESENDEX_ACCOUNT', ''),
  ESENDEX_USER: optionalEnv('ESENDEX_USER', ''),
  ESENDEX_PASS: optionalEnv('ESENDEX_PASS', ''),

  // Telegram
  TELEGRAM_BOT_TOKEN: optionalEnv('TELEGRAM_BOT_TOKEN', ''),

  // Social
  FACEBOOK_APP_ID: optionalEnv('FACEBOOK_APP_ID', ''),
  FACEBOOK_APP_SECRET: optionalEnv('FACEBOOK_APP_SECRET', ''),

  // Rate limiting
  RATE_LIMIT_WINDOW_MS: parseInt(optionalEnv('RATE_LIMIT_WINDOW_MS', '900000'), 10),
  RATE_LIMIT_MAX_REQUESTS: parseInt(optionalEnv('RATE_LIMIT_MAX_REQUESTS', '100'), 10),

  // Logging
  LOG_LEVEL: optionalEnv('LOG_LEVEL', 'debug'),
  LOG_DIR: optionalEnv('LOG_DIR', './logs'),
} as const;

export type Env = typeof env;
