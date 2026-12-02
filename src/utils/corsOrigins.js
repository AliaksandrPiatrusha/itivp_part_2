const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(o => o.trim()).filter(Boolean)
  : [/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

module.exports = allowedOrigins;
