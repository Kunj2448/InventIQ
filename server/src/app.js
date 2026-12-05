const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const apiRoutes = require('./routes');
const errorMiddleware = require('./middleware/errorMiddleware');
const { sanitizeRequest } = require('./middleware/securityMiddleware');
const { createCsrfMiddleware } = require('./middleware/csrfMiddleware');

/**
 * Build and configure the Express application without starting the HTTP listener.
 * Enables isolated integration testing via Supertest.
 */
function createApp(envConfig) {
  const app = express();
  const isProduction = Boolean(envConfig?.isProduction);
  const allowedOrigins = envConfig?.allowedOrigins || [];

  // Configure reverse-proxy trust safely (1 hop in production when behind TLS reverse proxy)
  if (isProduction) {
    const proxyHops = Number(process.env.TRUST_PROXY_HOPS);
    app.set('trust proxy', Number.isFinite(proxyHops) && proxyHops >= 0 ? proxyHops : 1);
  } else {
    app.set('trust proxy', false);
  }

  // Production-hardened security headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...allowedOrigins],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      hsts: isProduction
        ? { maxAge: 31536000, includeSubDomains: true, preload: false }
        : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
    })
  );

  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Environment-aware strict CORS allowlist
  const corsOptions = {
    origin: (origin, callback) => {
      // Allow non-browser clients (curl, server-to-server, Supertest) with no Origin header
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS policy: Origin '${origin}' is not allowed.`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Idempotency-Key',
      'X-CSRF-Token',
    ],
    credentials: true,
  };
  app.use(cors(corsOptions));

  // General API rate limiter
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    message: {
      success: false,
      message: 'Too many requests from this IP. Please try again later.',
      data: null,
    },
  });
  app.use('/api', apiLimiter);

  // Bounded body parsers
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  // Express 5-safe NoSQL operator injection sanitizer
  app.use(sanitizeRequest);

  // Disable HTTP caching for sensitive API responses
  app.use(['/api/auth', '/api/reports', '/api/settings', '/api/staff', '/api/activity-logs'], (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  // CSRF & Origin protection for cookie-authenticated mutations
  app.use('/api', createCsrfMiddleware(allowedOrigins));

  // HTTP request logger (disabled in tests; never logs headers/tokens/bodies)
  if (process.env.NODE_ENV !== 'test') {
    app.use((req, res, next) => {
      console.log(`[HTTP] ${new Date().toISOString()} | ${req.method} ${req.originalUrl}`);
      next();
    });
  }

  // Root ping endpoint
  app.get('/', (req, res) => {
    res.json({
      name: 'InventIQ API Engine',
      version: '1.0.0',
      status: 'Active',
      healthCheck: '/api/health',
    });
  });

  // Mount Central API Routes
  app.use('/api', apiRoutes);

  // 404 Handler
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: `Route not found: ${req.method} ${req.originalUrl}`,
      data: null,
    });
  });

  // Centralized Error Handler
  app.use(errorMiddleware);

  return app;
}

module.exports = {
  createApp,
};
