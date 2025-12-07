const express = require('express');
const router = express.Router();
const namasteController = require('../controllers/namaste.controller');
const auth = require('../utils/auth');

// All routes require authentication
router.use(auth.requireAuth);

// Upload CSV files
router.post('/upload', namasteController.uploadCSV);

// Generate FHIR CodeSystem from raw data
router.post('/generate', namasteController.generateCodeSystem);

// Get upload logs via SSE
router.get('/upload/:jobId/logs', namasteController.getUploadLogs);

// Get generation logs via SSE
router.get('/generate/:jobId/logs', namasteController.getGenerateLogs);

// Get status
router.get('/status', namasteController.getStatus);

// Get raw data
router.get('/raw', namasteController.getRawData);

// Get FHIR CodeSystem
router.get('/codesystem', namasteController.getCodeSystem);

module.exports = router;