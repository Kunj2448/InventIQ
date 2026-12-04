const mongoose = require('mongoose');

/**
 * Liveness Probe: confirms the Express process is up.
 * GET /api/health/live
 */
const getLivenessStatus = (req, res) => {
  return res.status(200).json({
    success: true,
    status: 'alive',
    uptimeSeconds: Math.floor(process.uptime()),
  });
};

/**
 * Readiness Check: reflects actual MongoDB connection state.
 * GET /api/health and GET /api/health/ready
 */
const getHealthStatus = (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;

  if (!isDbConnected) {
    return res.status(503).json({
      success: false,
      status: 'degraded',
      message: 'Service unavailable: database is disconnected',
      database: 'Disconnected',
    });
  }

  return res.status(200).json({
    success: true,
    status: 'ready',
    message: 'InventIQ Backend Running Successfully',
    database: 'Connected',
  });
};

module.exports = {
  getLivenessStatus,
  getHealthStatus,
};
