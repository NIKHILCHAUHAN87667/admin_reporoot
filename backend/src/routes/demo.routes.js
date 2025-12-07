const express = require('express');
const router = express.Router();

// Controllers
const {
    ingestNamaste
} = require('../controllers/demo/demoNamaste.controller');

const {
    ingestIcd
} = require('../controllers/demo/demoIcd.controller');

const {
    generateDemoConceptMap
} = require('../controllers/demo/demoConceptmap.controller');

// Routes
router.post('/namaste', ingestNamaste);
router.post('/icd', ingestIcd);
router.post('/conceptmap', generateDemoConceptMap);

module.exports = router;
