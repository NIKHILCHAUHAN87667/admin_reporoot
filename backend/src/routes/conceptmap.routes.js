const express = require('express');
const router = express.Router();
const conceptmapController = require('../controllers/conceptmap.controller');
const auth = require('../utils/auth');

// All routes require authentication
router.use(auth.requireAuth);

// Generate concept map
router.post('/generate', conceptmapController.generateConceptMap);

// Stop a running generation job
router.post('/stop', conceptmapController.stopGeneration);

// Get generation logs via SSE
router.get('/generate/:jobId/logs', conceptmapController.getGenerationLogs);

// Get current status
router.get('/status', conceptmapController.getStatus);

// Get concept map results
router.get('/results', conceptmapController.getResults);

// Get mapping for a specific NAMASTE code
router.get('/mapping/:namasteCode', conceptmapController.getMapping);

// Update a specific mapping (manual override)
router.put('/mapping/:namasteCode', conceptmapController.updateMapping);

module.exports = router;