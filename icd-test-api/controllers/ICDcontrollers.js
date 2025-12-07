// icd-test-api/controllers/ICDcontrollers.js
console.log("🔥 USING CONTROLLER: controllers/ICDcontrollers.js");
const fetch = require('node-fetch');

require('dotenv').config();
const { getToken } = require('../utils/auth');
const IcdFhirModel = require('../models/IcdFHIR.model');

async function getICDTM(req, res) {
  try {
    const { entityId } = req.body;
    const baseUrl = process.env.ICD_BASE_URL;
    
    if (!baseUrl) {
      throw new Error('ICD_BASE_URL environment variable is not set');
    }

    const url = `${baseUrl}/${entityId}`;

    console.log(`🔍 Fetching ICD entity: ${url}`);

    const token = await getToken();
    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
        'Accept-Language': 'en',
        'API-Version': 'v2'
      }
    });

    if (!response.ok) {
      throw new Error(`ICD API returned ${response.status}`);
    }

    const data = await response.json();
     
    const simplifiedResponse = {
      code: data.code || 'No code',
      display: data.title?.['@value'] || data.title || 'No title',
      description: data.title?.['@value'] || data.title || 'No description'
    };
    console.log(simplifiedResponse)
    const newEntry = new IcdFhirModel({
  // required by schema
  id: entityId,                    // use the requested entityId as the document id
  url: url,                        // full URL we fetched (helps traceability)

  // existing fields
  code: data.code || 'No code',
  display: data.title?.['@value'] || data.title || 'No title',
  description: data.title?.['@value'] || data.title || 'No description'
});

    await newEntry.save();
    res.json({
      message: `Code added successfully`,
      success: true
    });
    
  } catch (error) {
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
}

async function searchICD(req, res) {
  try {
    const { q, chapterFilter } = req.body;
    const baseUrl = process.env.ICD_BASE_URL;
    
    if (!baseUrl) {
      throw new Error('ICD_BASE_URL environment variable is not set');
    }

    const searchUrl = `${baseUrl}/search`;
    const params = new URLSearchParams({
      q,
      flatResults: 'true',
      subtreeFilterUsesFoundationDescendants: 'false',
      includeKeywordResult: 'false',
      useFlexisearch: 'false',
      highlightingEnabled: 'false',
      medicalCodingMode: 'false'
    });

    if (chapterFilter) {
      params.append('chapterFilter', chapterFilter);
    }

    const url = `${searchUrl}?${params.toString()}`;

    console.log(`🔍 ICD Search: ${url}`);

    const token = await getToken();
    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
        'Accept-Language': 'en',
        'API-Version': 'v2'
      }
    });

    if (!response.ok) {
      throw new Error(`ICD API returned ${response.status}`);
    }

    const data = await response.json();
    const simplifiedResults = (data.destinationEntities || []).map(entity => ({
      code: entity.theCode || 'No code',
      display: entity.title || 'No title',
      description: entity.title || 'No description'
    }));
    
    res.json({
      success: true,
      query: q,
      chapterFilter: chapterFilter || 'none',
      simplifiedResults
    });
    
  } catch (error) {
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
}

module.exports = { getICDTM, searchICD };
