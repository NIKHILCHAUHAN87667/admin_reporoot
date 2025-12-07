const jobManager = require('../utils/jobManager');
const IcdFHIR = require('../models/IcdFHIR.model');
const { logAudit } = require('../utils/auth');
const { computeEmbeddings } = require('../lib/computeEmbeddings');

// Import TM2 data from Mini API
exports.importTm2 = async (req, res) => {
  const MINI_API_URL = process.env.MINI_API_URL || 'http://localhost:5000';
  let jobId = null;

  try {
    jobId = await jobManager.createJob('icd-import', req.user?.id || null, { 
      source: MINI_API_URL,
      type: 'tm2-mini-api'
    });

    // Run import asynchronously
    (async () => {
      try {
        await jobManager.addJobLog(jobId, 'info', '📥 Step 1/3: Connecting to Mini API...');
        await jobManager.addJobLog(jobId, 'info', `🔗 Fetching TM2 data from: ${MINI_API_URL}/tm2/entities`);
        
        // Fetch from your Mini API
        const resp = await fetch(`${MINI_API_URL}/tm2/entities`);
        if (!resp.ok) {
          const txt = await resp.text();
          throw new Error(`Mini API returned ${resp.status}: ${txt}`);
        }
        
        const entities = await resp.json();
        await jobManager.addJobLog(jobId, 'success', `✅ Successfully fetched ${entities.length} TM2 entities`);
        await jobManager.addJobLog(jobId, 'info', '🔄 Transforming data to FHIR format...');

        // Transform WHO ICD-11 format to FHIR CodeSystem format
        const concepts = entities.map(entity => ({
          code: entity.code || 'Unknown',
          display: entity.title?.['@value'] || entity.title || 'Unknown',
          definition: entity.title?.['@value'] || entity.title || 'No description',
          synonyms: entity.indexTerm?.map(term => term.label?.['@value']).filter(Boolean) || [],
          system: 'http://id.who.int/icd11/tm2',
          source: entity.source || entity['@id'],
          browserUrl: entity.browserUrl,
          classKind: entity.classKind,
          metadata: {
            originalId: entity['@id'],
            parent: entity.parent
          }
        }));

        await jobManager.addJobLog(jobId, 'success', `✅ Transformed ${concepts.length} concepts`);

        // Create FHIR CodeSystem
        const codeSystem = {
          resourceType: 'CodeSystem',
          id: 'icd11-tm2',
          url: 'http://id.who.int/icd11/tm2',
          version: '1.0.0',
          name: 'ICD11TM2',
          title: 'ICD-11 Traditional Medicine Module 2',
          status: 'active',
          content: 'complete',
          concept: concepts,
          meta: {
            lastUpdated: new Date(),
            source: 'mini-api-fake-data',
            totalConcepts: concepts.length
          },
          importedAt: new Date(),
          sourceApi: MINI_API_URL
        };

        // Save to database
        await jobManager.addJobLog(jobId, 'info', '💾 Saving to database...');
        const doc = await IcdFHIR.findOneAndUpdate(
          { id: 'icd11-tm2' },
          codeSystem,
          { upsert: true, new: true }
        );

        await jobManager.addJobLog(jobId, 'success', `✅ Saved ${concepts.length} concepts to database`);
        await jobManager.addJobLog(jobId, 'info', '📊 Sample concepts:');
        
        // Show clean sample data
        concepts.slice(0, 3).forEach(concept => {
          jobManager.addJobLog(jobId, 'info', `   • ${concept.code}: ${concept.display}`);
        });
        
        await jobManager.completeJob(jobId, {
          success: true,
          conceptCount: concepts.length,
          documentId: doc._id,
          message: `✅ IMPORT COMPLETE: Successfully imported ${concepts.length} TM2 concepts`,
          nextStep: 'Click "Generate ICD CodeSystem" to proceed',
          sample: concepts.slice(0, 3).map(c => ({
            code: c.code,
            display: c.display,
            synonyms: c.synonyms
          }))
        });

      } catch (err) {
        await jobManager.addJobLog(jobId, 'error', `❌ Import failed: ${err.message}`);
        await jobManager.failJob(jobId, err);
      }
    })();

    return res.json({ 
      success: true, 
      jobId, 
      message: 'TM2 import from Mini API started' 
    });

  } catch (err) {
    if (jobId) {
      try { 
        await jobManager.failJob(jobId, err); 
      } catch (e) {}
    }
    return res.status(500).json({ 
      success: false, 
      error: err.message 
    });
  }
};

// Generate CodeSystem
exports.generateCodeSystem = async (req, res) => {
  try {
    const jobId = await jobManager.createJob('icd-generate', req.user.id, {});

    // Start generation in background
    generateCodeSystemAsync(jobId, req.user.id);

    res.json({
      success: true,
      jobId,
      message: 'ICD FHIR CodeSystem generation started.',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

async function generateCodeSystemAsync(jobId, userId) {
  try {
    await jobManager.addJobLog(jobId, 'info', '📥 Step 2/3: Generating ICD FHIR CodeSystem...');
    
    // Check if we have imported data
    const importedData = await IcdFHIR.findOne({ id: 'icd11-tm2' });
    if (!importedData) {
      throw new Error('❌ No ICD-11 TM2 data found. Please import from Mini API first.');
    }

    await jobManager.addJobLog(jobId, 'info', `📊 Found ${importedData.concept.length} imported concepts`);
    await jobManager.addJobLog(jobId, 'info', '🔄 Enhancing concepts with metadata...');

    // Enhance the concepts with additional metadata
    const enhancedConcepts = importedData.concept.map(concept => ({
      ...concept.toObject ? concept.toObject() : concept,
      hierarchy: concept.metadata?.parent ? {
        parentIds: concept.metadata.parent,
        level: concept.metadata.parent?.length || 0
      } : undefined,
      searchText: `${concept.code} ${concept.display} ${concept.definition} ${concept.synonyms?.join(' ') || ''}`.toLowerCase(),
      status: 'active',
      lastUpdated: new Date()
    }));

    // Update the CodeSystem with enhanced concepts
    importedData.concept = enhancedConcepts;
    importedData.meta.lastUpdated = new Date();
    importedData.meta.generatedAt = new Date();
    importedData.meta.totalEnhancedConcepts = enhancedConcepts.length;
    
    await importedData.save();

    await logAudit({ user: { id: userId } }, 'GENERATE_ICD_CODESYSTEM', 'ICD_FHIR', null, {
      conceptCount: enhancedConcepts.length,
      source: 'mini-api-generated'
    });

    await jobManager.addJobLog(jobId, 'success', `✅ Enhanced ${enhancedConcepts.length} concepts with metadata`);
    await jobManager.addJobLog(jobId, 'info', '📊 Sample enhanced concepts:');
    
    // Show clean sample data
    enhancedConcepts.slice(0, 3).forEach(concept => {
      const synonymText = concept.synonyms?.length > 0 ? ` (${concept.synonyms.length} synonyms)` : '';
      jobManager.addJobLog(jobId, 'info', `   • ${concept.code}: ${concept.display}${synonymText}`);
    });
    
    await jobManager.addJobLog(jobId, 'success', '✅ GENERATION COMPLETE: CodeSystem ready for concept mapping');
    
    await jobManager.completeJob(jobId, {
      conceptCount: enhancedConcepts.length,
      version: importedData.version,
      message: `✅ GENERATION COMPLETE: Successfully generated CodeSystem with ${enhancedConcepts.length} enhanced concepts`,
      nextStep: 'Click "Compute Embeddings" to proceed',
      sample: enhancedConcepts.slice(0, 3).map(c => ({
        code: c.code,
        display: c.display,
        synonymsCount: c.synonyms?.length || 0,
        hasHierarchy: !!c.hierarchy
      }))
    });

  } catch (error) {
    await jobManager.addJobLog(jobId, 'error', `❌ Generation failed: ${error.message}`);
    await jobManager.failJob(jobId, error);
  }
}

// Compute embeddings
exports.computeEmbeddings = async (req, res) => {
  try {
    const jobId = await jobManager.createJob('icd-embeddings', req.user.id, {
      type: 'pinecone-embeddings'
    });

    // Start embeddings computation in background
    computeEmbeddingsAsync(jobId, req.user.id);

    res.json({
      success: true,
      jobId,
      message: 'Embeddings computation started.',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

async function computeEmbeddingsAsync(jobId, userId) {
  try {
    await jobManager.addJobLog(jobId, 'info', '📥 Step 3/3: Computing embeddings...');
    await jobManager.addJobLog(jobId, 'info', '🔗 Connecting to Pinecone...');
    
    // Get ICD CodeSystem from database
    const codeSystem = await IcdFHIR.findOne({ id: 'icd11-tm2' });
    if (!codeSystem) {
      throw new Error('❌ ICD FHIR CodeSystem not found. Please import and generate it first.');
    }

    await jobManager.addJobLog(jobId, 'info', `📊 Found ${codeSystem.concept.length} concepts to process`);

    // Transform to the format expected by computeEmbeddings
    const icdData = {
      concept: codeSystem.concept.map(c => ({
        code: c.code,
        display: c.display,
        definition: c.definition || c.display,
        searchText: c.searchText || `${c.code} ${c.display} ${c.definition}`,
        synonyms: c.synonyms || []
      })),
    };

    // Call computeEmbeddings
    const result = await computeEmbeddings(icdData);
    
    await jobManager.addJobLog(jobId, 'info', `📊 Pinecone Stats: ${result.pineconeVectorCount} total vectors`);
    await jobManager.addJobLog(jobId, 'info', `📊 Found ${result.existingVectors} existing embeddings`);
    
    if (result.missingVectors > 0) {
      await jobManager.addJobLog(jobId, 'warn', `⚠️  ${result.missingVectors} concepts need embeddings (Gemini quota exhausted)`);
    }
    
    // Update embedding status in database
    const updatedConcepts = codeSystem.concept.map(concept => {
      const existsInPinecone = result.existingVectors > 0;
      return {
        ...concept.toObject ? concept.toObject() : concept,
        embeddingStatus: existsInPinecone ? 'embedded' : 'pending',
        lastEmbeddingCheck: new Date()
      };
    });
    
    codeSystem.concept = updatedConcepts;
    codeSystem.meta.embeddings = {
      lastComputed: new Date(),
      embeddedCount: updatedConcepts.filter(c => c.embeddingStatus === 'embedded').length,
      pendingCount: updatedConcepts.filter(c => c.embeddingStatus === 'pending').length,
      pineconeIndex: result.index,
      pineconeNamespace: result.namespace
    };
    
    await codeSystem.save();

    await logAudit({ user: { id: userId } }, 'COMPUTE_EMBEDDINGS', 'ICD_FHIR', null, {
      conceptCount: codeSystem.concept.length,
      embeddedCount: codeSystem.meta.embeddings.embeddedCount,
      pendingCount: codeSystem.meta.embeddings.pendingCount,
      pineconeVectorCount: result.pineconeVectorCount
    });

    const embeddedCount = codeSystem.meta.embeddings.embeddedCount;
    const pendingCount = codeSystem.meta.embeddings.pendingCount;
    
    await jobManager.addJobLog(jobId, 'success', `✅ Embeddings processed: ${embeddedCount} embedded, ${pendingCount} pending`);
    
    if (pendingCount === 0) {
      await jobManager.addJobLog(jobId, 'success', '🎉 ALL CONCEPTS HAVE EMBEDDINGS!');
      await jobManager.addJobLog(jobId, 'info', '✅ SYSTEM READY: You can now use concept mapping and similarity search');
    } else {
      await jobManager.addJobLog(jobId, 'warn', `⚠️  Note: ${pendingCount} concepts are pending embeddings due to Gemini API quota`);
      await jobManager.addJobLog(jobId, 'info', '✅ PARTIAL READY: Some features available, but embeddings incomplete');
    }
    
    await jobManager.completeJob(jobId, {
      success: true,
      totalConcepts: codeSystem.concept.length,
      embeddedCount: embeddedCount,
      pendingCount: pendingCount,
      pineconeVectorCount: result.pineconeVectorCount,
      message: result.message,
      warning: result.warning,
      status: pendingCount === 0 ? 'complete' : 'partial',
      nextStep: pendingCount === 0 ? 'System ready for use' : 'Consider updating Gemini API quota for full functionality'
    });

  } catch (error) {
    await jobManager.addJobLog(jobId, 'error', `❌ Embeddings computation failed: ${error.message}`);
    await jobManager.failJob(jobId, error);
  }
}

// ... keep other functions (getStatus, getCodeSystem, etc.) the same
// Get status
exports.getStatus = async (req, res) => {
  try {
    const fhirCount = await IcdFHIR.countDocuments();
    const latestFHIR = await IcdFHIR.findOne({ id: 'icd11-tm2' });

    let embeddedCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    if (latestFHIR && latestFHIR.concept) {
      embeddedCount = latestFHIR.concept.filter(c => c.embeddingStatus === 'embedded').length;
      failedCount = latestFHIR.concept.filter(c => c.embeddingStatus === 'failed').length;
      pendingCount = latestFHIR.concept.length - embeddedCount - failedCount;
    }

    res.json({
      success: true,
      fhirData: {
        count: fhirCount,
        latest: latestFHIR ? {
          id: latestFHIR._id,
          version: latestFHIR.version,
          conceptCount: latestFHIR.concept?.length || 0,
          embeddedCount,
          pendingCount,
          failedCount,
          source: latestFHIR.sourceApi || 'unknown',
          lastUpdated: latestFHIR.meta?.lastUpdated,
          embeddings: latestFHIR.meta?.embeddings || null
        } : null,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Get CodeSystem
exports.getCodeSystem = async (req, res) => {
  try {
    const codeSystem = await IcdFHIR.findOne({ id: 'icd11-tm2' });

    if (!codeSystem) {
      return res.status(404).json({
        success: false,
        error: 'No ICD FHIR CodeSystem found. Please import from Mini API first.',
      });
    }

    res.json({
      success: true,
      codeSystem: {
        id: codeSystem.id,
        url: codeSystem.url,
        version: codeSystem.version,
        name: codeSystem.name,
        title: codeSystem.title,
        conceptCount: codeSystem.concept?.length || 0,
        embeddedCount: codeSystem.concept?.filter(c => c.embeddingStatus === 'embedded').length || 0,
        failedCount: codeSystem.concept?.filter(c => c.embeddingStatus === 'failed').length || 0,
        lastUpdated: codeSystem.meta?.lastUpdated,
        source: codeSystem.sourceApi,
        importedAt: codeSystem.importedAt
      },
      concepts: codeSystem.concept?.slice(0, 100) || [],
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// ADD THIS MISSING FUNCTION: Search ICD
exports.searchICD = async (req, res) => {
  try {
    const { q } = req.body;
    
    if (!q) {
      return res.status(400).json({ 
        success: false, 
        error: 'Search query is required' 
      });
    }

    // Search in database
    const codeSystem = await IcdFHIR.findOne({ id: 'icd11-tm2' });
    if (!codeSystem) {
      return res.json({
        success: true,
        query: q,
        results: [],
        message: 'No CodeSystem found. Please import data first.'
      });
    }

    const query = q.toLowerCase();
    const results = codeSystem.concept.filter(concept => 
      concept.code.toLowerCase().includes(query) ||
      concept.display.toLowerCase().includes(query) ||
      (concept.definition && concept.definition.toLowerCase().includes(query)) ||
      (concept.synonyms && concept.synonyms.some(syn => syn.toLowerCase().includes(query)))
    ).slice(0, 20);

    res.json({
      success: true,
      query: q,
      count: results.length,
      results: results.map(c => ({
        code: c.code,
        display: c.display,
        description: c.definition,
        synonyms: c.synonyms
      }))
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// ADD THIS MISSING FUNCTION: Get Fetch Logs
exports.getFetchLogs = (req, res) => {
  try {
    const { jobId } = req.params;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    res.write('');
    jobManager.addClient(jobId, res);

    req.on('close', () => {
      console.log(`Client disconnected from job ${jobId} logs`);
    });

  } catch (error) {
    if (!res.headersSent) {
      res.status(404).json({ error: error.message });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ error: error.message })}\n\n`);
      res.end();
    }
  }
};

// Import logs
exports.getImportLogs = (req, res) => {
  try {
    const { jobId } = req.params;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });

    res.write('');
    jobManager.addClient(jobId, res);

    req.on('close', () => {
      console.log(`Client disconnected from import-tm2 job ${jobId} logs`);
    });
  } catch (error) {
    if (!res.headersSent) {
      res.status(404).json({ error: error.message });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ error: error.message })}\n\n`);
      res.end();
    }
  }
};

// Generate logs
exports.getGenerateLogs = (req, res) => {
  try {
    const { jobId } = req.params;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    res.write('');
    jobManager.addClient(jobId, res);

    req.on('close', () => {
      console.log(`Client disconnected from job ${jobId} logs`);
    });

  } catch (error) {
    if (!res.headersSent) {
      res.status(404).json({ error: error.message });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ error: error.message })}\n\n`);
      res.end();
    }
  }
};

// Embeddings logs
exports.getEmbeddingsLogs = (req, res) => {
  try {
    const { jobId } = req.params;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    res.write('');
    jobManager.addClient(jobId, res);

    req.on('close', () => {
      console.log(`Client disconnected from job ${jobId} logs`);
    });

  } catch (error) {
    if (!res.headersSent) {
      res.status(404).json({ error: error.message });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ error: error.message })}\n\n`);
      res.end();
    }
  }
};

// ADD THIS AT THE END: Export all functions
module.exports = {
  importTm2: exports.importTm2,
  generateCodeSystem: exports.generateCodeSystem,
  computeEmbeddings: exports.computeEmbeddings,
  getStatus: exports.getStatus,
  getCodeSystem: exports.getCodeSystem,
  searchICD: exports.searchICD,
  getFetchLogs: exports.getFetchLogs,
  getImportLogs: exports.getImportLogs,
  getGenerateLogs: exports.getGenerateLogs,
  getEmbeddingsLogs: exports.getEmbeddingsLogs
};