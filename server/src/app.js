const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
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

  // Configure reverse-proxy trust safely from validated envConfig
  app.set('trust proxy', isProduction ? envConfig.trustProxyHops ?? 1 : false);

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
    exposedHeaders: ['X-Export-Limit', 'X-Export-Truncated'],
    credentials: true,
  };
  app.use(cors(corsOptions));

  // General API rate limiter: user-aware bucket for authenticated traffic, IP fallback otherwise
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { keyGeneratorIpFallback: false },
    keyGenerator: (req) => {
      try {
        const cookieHeader = req.headers.cookie || '';
        const match = cookieHeader.match(/(?:^|;\s*)inventiq_access=([^;]+)/);
        const token =
          (match ? decodeURIComponent(match[1]) : null) ||
          (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')
            ? req.headers.authorization.split(' ')[1]
            : null);
        if (token) {
          const decoded = jwt.decode(token);
          if (decoded && decoded.id) {
            return `user:${String(decoded.id)}`;
          }
        }
      } catch {
        // Fallback to IP key
      }
      return req.ip;
    },
    skip: () => process.env.NODE_ENV === 'test',
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please wait a moment and try again.',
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

  // Structured request ID + HTTP access logger (disabled in tests; never logs headers/tokens/bodies)
  app.use((req, res, next) => {
    const requestId = crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    if (process.env.NODE_ENV !== 'test') {
      const start = process.hrtime.bigint();
      res.on('finish', () => {
        const durationMs = Number((Number(process.hrtime.bigint() - start) / 1e6).toFixed(1));
        if (isProduction) {
          console.log(
            JSON.stringify({
              level: res.statusCode >= 500 ? 'error' : 'info',
              requestId,
              method: req.method,
              path: req.path,
              status: res.statusCode,
              durationMs,
            })
          );
        } else {
          console.log(
            `[HTTP] ${new Date().toISOString()} | ${requestId.slice(0, 8)} | ${req.method} ${req.path} -> ${res.statusCode} (${durationMs}ms)`
          );
        }
      });
    }
    next();
  });

  // Optional emergency/cutover write-freeze mode (blocks mutations across business, onboarding, registration, and account routes)
  app.use('/api', (req, res, next) => {
    if (process.env.MAINTENANCE_WRITE_FREEZE !== 'true') {
      return next();
    }
    const method = (req.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next();
    }
    const reqPath = req.path || '';
    // Only narrowly defined operational/auth-session endpoints are exempt during write-freeze;
    // all business, registration, onboarding, account, and platform mutations return 503.
    if (
      reqPath.startsWith('/health') ||
      reqPath === '/auth/logout' ||
      reqPath === '/auth/login' ||
      reqPath === '/auth/mfa/verify'
    ) {
      return next();
    }
    res.setHeader('Retry-After', '300');
    return res.status(503).json({
      success: false,
      code: 'MAINTENANCE_MODE',
      message: 'InventIQ is currently in a scheduled maintenance write-freeze. Please try again shortly.',
      data: null,
    });
  });

  // Mount Central API Routes
  app.use('/api', apiRoutes);

  // Unknown API routes always return JSON 404 (never fall through to SPA HTML)
  app.use('/api', (req, res) => {
    res.status(404).json({
      success: false,
      message: `API route not found: ${req.method} ${req.originalUrl}`,
      data: null,
    });
  });

  // Serve compiled React SPA in production (same-origin architecture)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  const indexHtmlPath = path.join(clientDistPath, 'index.html');
  if (isProduction && fs.existsSync(indexHtmlPath)) {
    app.use(
      '/assets',
      express.static(path.join(clientDistPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
        dotfiles: 'deny',
      })
    );
    app.use(
      express.static(clientDistPath, {
        index: false,
        dotfiles: 'deny',
        maxAge: '1h',
      })
    );
    // Express 5 catch-all route for React Router deep links
    app.get('/{*splat}', (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.sendFile(indexHtmlPath);
    });
  } else {
    // Root ping endpoint in development/test when frontend is served by Vite
    app.get('/', (req, res) => {
      res.json({
        name: 'InventIQ API Engine',
        version: '1.0.0',
        status: 'Active',
        healthCheck: '/api/health',
      });
    });

    // 404 Handler
    app.use((req, res) => {
      res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
        data: null,
      });
    });
  }

  // Centralized Error Handler
  app.use(errorMiddleware);

  return app;
}

module.exports = {
  createApp,
};
