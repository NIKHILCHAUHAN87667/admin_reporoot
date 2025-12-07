// src/routes/icd.routes.js
const express = require('express');
const router = express.Router();
const icdController = require('../controllers/icd.controller');
const auth = require('../utils/auth');

// Debug: Check if controller loads
console.log('Loading icdController...');
console.log('importTm2 exists?', typeof icdController.importTm2);
console.log('All functions:', Object.keys(icdController));

// All routes require authentication
router.use(auth.requireAuth);

// 1. Import from Mini API
router.post('/import-tm2', icdController.importTm2);

// 2. Generate FHIR CodeSystem
router.post('/generate', icdController.generateCodeSystem);

// 3. Compute embeddings
router.post('/embeddings', icdController.computeEmbeddings);

// 4. Get status
router.get('/status', icdController.getStatus);

// 5. Get CodeSystem
router.get('/codesystem', icdController.getCodeSystem);

// 6. Search ICD (optional)
router.post('/search', icdController.searchICD);

// SSE Logs endpoints
router.get('/import-tm2/:jobId/logs', icdController.getImportLogs);
router.get('/generate/:jobId/logs', icdController.getGenerateLogs);
router.get('/embeddings/:jobId/logs', icdController.getEmbeddingsLogs);

// Remove this line if not used:
// router.get('/fetch/:jobId/logs', icdController.getFetchLogs);

module.exports = router;