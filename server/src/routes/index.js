const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const productRoutes = require('./productRoutes');
const categoryRoutes = require('./categoryRoutes');
const supplierRoutes = require('./supplierRoutes');
const purchaseRoutes = require('./purchaseRoutes');
const saleRoutes = require('./saleRoutes');
const reportRoutes = require('./reportRoutes');
const staffRoutes = require('./staffRoutes');
const settingRoutes = require('./settingRoutes');
const notificationRoutes = require('./notificationRoutes');
const activityLogRoutes = require('./activityLogRoutes');
const inventoryRoutes = require('./inventoryRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const platformRoutes = require('./platformRoutes');
const onboardingRoutes = require('./onboardingRoutes');
const accountRoutes = require('./accountRoutes');
const {
  companyConnectionRouter,
  staffConnectionLookupRouter,
} = require('./connectionInviteRoutes');
const {
  staffRequestRouter,
  companyRequestRouter,
} = require('./connectionRequestRoutes');

const router = express.Router();

// Mount Health Check Route
router.use('/health', healthRoutes);

// Mount Authentication Routes
router.use('/auth', authRoutes);

// Mount Product Routes
router.use('/products', productRoutes);

// Mount Category & Supplier Routes
router.use('/categories', categoryRoutes);
router.use('/suppliers', supplierRoutes);

// Mount Purchase Order Routes
router.use('/purchases', purchaseRoutes);

// Mount Customer Sale Routes
router.use('/sales', saleRoutes);

// Mount Reports & Analytics Routes
router.use('/reports', reportRoutes);

// Mount Staff Management Routes
router.use('/staff', staffRoutes);

// Mount Settings Routes
router.use('/settings', settingRoutes);

// Mount Notifications & Activity Logs Routes
router.use('/notifications', notificationRoutes);
router.use('/activity-logs', activityLogRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/platform', platformRoutes);
router.use('/onboarding', onboardingRoutes);
router.use('/account', accountRoutes);
router.use('/company/connection-id', companyConnectionRouter);
router.use('/company/connection-requests', companyRequestRouter);
router.use('/connections', staffConnectionLookupRouter);
router.use('/connections', staffRequestRouter);

module.exports = router;
