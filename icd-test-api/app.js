// icd-test-api/app.js - UPDATED
require('dotenv').config({ path: '../backend/.env' });
const express = require('express');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');

const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('dev'));
app.use(cors()); // ADD THIS

// Load WHO ICD-11 format data
const icdDataPath = path.join(__dirname, 'fake-data', 'icd-tm2.json');
const icdData = JSON.parse(fs.readFileSync(icdDataPath, 'utf8'));

// 1. MAIN ENDPOINT: Serve WHO ICD-11 format data
app.get('/tm2/entities', (req, res) => {
  try {
    console.log(`📤 Serving ${icdData.length} TM2 entities in WHO format`);
    
    // Transform your existing JSON to WHO format if needed
    const whoFormatData = icdData.map(item => {
      // If your data is already in WHO format, return as-is
      if (item['@id']) {
        return item;
      }
      
      // If it's simple format, convert to WHO format
      return {
        "@context": "http://id.who.int/icd/contexts/contextForLinearizationEntity.json",
        "@id": `http://id.who.int/icd/release/11/2025-01/mms/${Math.floor(Math.random() * 1000000000)}`,
        "parent": ["http://id.who.int/icd/release/11/2025-01/mms/627880448"],
        "browserUrl": `https://icd.who.int/browse/2025-01/mms/en#${item.code}`,
        "code": item.code,
        "source": `http://id.who.int/icd/entity/${item.code}`,
        "classKind": "category",
        "title": {
          "@language": "en",
          "@value": item.display
        },
        "indexTerm": [
          {
            "label": {
              "@language": "en",
              "@value": item.display
            }
          }
        ]
      };
    });
    
    res.json(whoFormatData);
  } catch (error) {
    console.error('Error serving TM2 entities:', error);
    res.status(500).json({ error: 'Failed to load TM2 data' });
  }
});

// 2. Get specific entity by code
app.get('/tm2/entities/:code', (req, res) => {
  const { code } = req.params;
  const entity = icdData.find(item => item.code === code);
  
  if (!entity) {
    return res.status(404).json({ error: `Code ${code} not found` });
  }
  
  res.json(entity);
});

// 3. Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    dataCount: icdData.length
  });
});

// 4. Search endpoint (optional)
app.get('/tm2/search', (req, res) => {
  const query = (req.query.q || '').toLowerCase();
  
  const results = icdData
    .filter(item => 
      item.code.toLowerCase().includes(query) ||
      (item.display && item.display.toLowerCase().includes(query)) ||
      (item.title && item.title.toLowerCase().includes(query))
    )
    .slice(0, 20);
  
  res.json({
    success: true,
    query,
    count: results.length,
    results
  });
});

module.exports = app;