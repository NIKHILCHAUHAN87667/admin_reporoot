// [file name]: report.routes.js
const express = require('express');
const router = express.Router();
const reportController = require('../controllers/Report.controller');
const auth = require('../utils/auth');

// All routes require authentication
router.use(auth.requireAuth);

// Get reports (grouped or flat)
router.get('/', reportController.getReports);

// Get a specific report
router.get('/:reportId', reportController.getReport);

// Take action on a report
router.post('/:reportId/action', reportController.takeAction);

// Apply mapping to a group of reports
router.post('/group/:groupKey/apply', reportController.applyGroupAction);

// Apply mapping to specific reports
router.post('/apply-mapping', reportController.applyMapping);

// Reject reports
router.post('/reject-reports', reportController.rejectReports);

// Test endpoint
router.get('/test', reportController.testReports);

// Export reports as CSV
router.get('/export/csv', reportController.exportCSV);

module.exports = router;