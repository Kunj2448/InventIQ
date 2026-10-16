const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const apiRoutes = require('./routes');
const errorMiddleware = require('./middleware/errorMiddleware');

// Load environment variables
dotenv.config();

// Initialize Express Application
const app = express();
const PORT = process.env.PORT || 5000;

// Configure Database Connection
connectDB();

// Dynamic & Permissive CORS Configuration for Local Development
const allowedOrigins = [
  process.env.CLIENT_URL,
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
].filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (like Postman, mobile apps, or local curl)
    if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV === 'development') {
      callback(null, true);
    } else {
      callback(null, true);
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: true,
};
app.use(cors(corsOptions));

// Body Parser Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// HTTP Request Logger Middleware
app.use((req, res, next) => {
  console.log(`[HTTP] ${new Date().toISOString()} | ${req.method} ${req.originalUrl}`);
  next();
});

// Root Ping Endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'InventIQ API Engine',
    version: '1.0.0',
    status: 'Active',
    healthCheck: '/api/health',
  });
});

// Mount Central API Routes (/api/...)
app.use('/api', apiRoutes);

// Handle Undefined 404 Routes
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler Middleware
app.use(errorMiddleware);

// Start Express Listener
app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(`🚀 InventIQ Server initialized in [${process.env.NODE_ENV || 'development'}] mode`);
  console.log(`📡 Listening on http://localhost:${PORT}`);
  console.log(`🏥 Health Check: http://localhost:${PORT}/api/health`);
  console.log(`=================================================`);
});
