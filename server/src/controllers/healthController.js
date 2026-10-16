const mongoose = require('mongoose');

/**
 * Health Check Controller
 * GET /api/health
 */
const getHealthStatus = (req, res) => {
  const dbState = mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected';

  return res.status(200).json({
    success: true,
    message: 'InventIQ Backend Running Successfully',
    database: dbState,
  });
};

module.exports = {
  getHealthStatus,
};
