// icd-test-api/server.js - SIMPLIFIED VERSION
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

// Load sample data
const sampleData = [
  {
    "@context": "http://id.who.int/icd/contexts/contextForLinearizationEntity.json",
    "@id": "http://id.who.int/icd/release/11/2025-01/mms/968797594",
    "parent": ["http://id.who.int/icd/release/11/2025-01/mms/627880448"],
    "browserUrl": "https://icd.who.int/browse/2025-01/mms/en#968797594",
    "code": "SK52",
    "source": "http://id.who.int/icd/entity/968797594",
    "classKind": "category",
    "title": {
      "@language": "en",
      "@value": "Tremor disorder (TM2)"
    },
    "indexTerm": [
      {
        "label": {
          "@language": "en",
          "@value": "Tremor disorder (TM2)"
        }
      }
    ]
  },
  {
    "@context": "http://id.who.int/icd/contexts/contextForLinearizationEntity.json",
    "@id": "http://id.who.int/icd/release/11/2025-01/mms/110329586",
    "parent": ["http://id.who.int/icd/release/11/2025-01/mms/627880448"],
    "browserUrl": "https://icd.who.int/browse/2025-01/mms/en#110329586",
    "code": "SP51",
    "source": "http://id.who.int/icd/entity/110329586",
    "classKind": "category",
    "title": {
      "@language": "en",
      "@value": "Fever (TM2)"
    },
    "indexTerm": [
      {
        "label": {
          "@language": "en",
          "@value": "Fever (TM2)"
        }
      }
    ]
  },
  {
    "@context": "http://id.who.int/icd/contexts/contextForLinearizationEntity.json",
    "@id": "http://id.who.int/icd/release/11/2025-01/mms/1287951255",
    "parent": ["http://id.who.int/icd/release/11/2025-01/mms/627880448"],
    "browserUrl": "https://icd.who.int/browse/2025-01/mms/en#1287951255",
    "code": "SP59",
    "source": "http://id.who.int/icd/entity/1287951255",
    "classKind": "category",
    "title": {
      "@language": "en",
      "@value": "Cough (TM2)"
    },
    "indexTerm": [
      {
        "label": {
          "@language": "en",
          "@value": "Cough (TM2)"
        }
      }
    ]
  },
  {
    "@context": "http://id.who.int/icd/contexts/contextForLinearizationEntity.json",
    "@id": "http://id.who.int/icd/release/11/2025-01/mms/1507843407",
    "parent": ["http://id.who.int/icd/release/11/2025-01/mms/627880448"],
    "browserUrl": "https://icd.who.int/browse/2025-01/mms/en#1507843407",
    "code": "SP61",
    "source": "http://id.who.int/icd/entity/1507843407",
    "classKind": "category",
    "title": {
      "@language": "en",
      "@value": "Headache (TM2)"
    },
    "indexTerm": [
      {
        "label": {
          "@language": "en",
          "@value": "Headache (TM2)"
        }
      }
    ]
  },
  {
    "@context": "http://id.who.int/icd/contexts/contextForLinearizationEntity.json",
    "@id": "http://id.who.int/icd/release/11/2025-01/mms/590686526",
    "parent": ["http://id.who.int/icd/release/11/2025-01/mms/627880448"],
    "browserUrl": "https://icd.who.int/browse/2025-01/mms/en#590686526",
    "code": "SP63",
    "source": "http://id.who.int/icd/entity/590686526",
    "classKind": "category",
    "title": {
      "@language": "en",
      "@value": "Nausea and vomiting (TM2)"
    },
    "indexTerm": [
      {
        "label": {
          "@language": "en",
          "@value": "Nausea and vomiting (TM2)"
        }
      }
    ]
  }
];

// Main endpoint - serve WHO ICD-11 format data
app.get('/tm2/entities', (req, res) => {
  console.log(`📤 Serving ${sampleData.length} TM2 entities`);
  res.json(sampleData);
});

// Get specific entity by code
app.get('/tm2/entities/:code', (req, res) => {
  const { code } = req.params;
  const entity = sampleData.find(item => item.code === code);
  
  if (!entity) {
    return res.status(404).json({ error: `Code ${code} not found` });
  }
  
  res.json(entity);
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    dataCount: sampleData.length,
    endpoints: {
      entities: '/tm2/entities',
      entityByCode: '/tm2/entities/:code',
      health: '/health'
    }
  });
});

// Search endpoint
app.get('/tm2/search', (req, res) => {
  const query = (req.query.q || '').toLowerCase();
  
  const results = sampleData
    .filter(item => 
      item.code.toLowerCase().includes(query) ||
      item.title['@value'].toLowerCase().includes(query)
    );
  
  res.json({
    success: true,
    query,
    count: results.length,
    results
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`✅ Mini API running on http://localhost:${PORT}`);
  console.log(`📁 TM2 Data: http://localhost:${PORT}/tm2/entities`);
  console.log(`❤️  Health: http://localhost:${PORT}/health`);
});