const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const jobManager = require('../utils/jobManager');
const NamasteRaw = require('../models/NamasteRaw.model');
const NamasteFHIR = require('../models/NamasteFHIR.model');
const { logAudit } = require('../utils/auth');

// Configure multer for file upload
const upload = multer({
  dest: 'uploads/',
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== '.csv') {
      return cb(new Error('Only CSV files are allowed'));
    }
    cb(null, true);
  },
}).array('files', 10); // Max 10 files

exports.uploadCSV = async (req, res) => {
  try {
    upload(req, res, async (err) => {
      if (err) {
        return res.status(400).json({ error: err.message });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: 'No files uploaded' });
      }

      console.log(`📁 Starting upload for ${req.files.length} files`);
      const jobId = await jobManager.createJob('namaste-upload', req.user.id, {
        files: req.files.map(f => f.originalname),
      });
      
      console.log(`🆔 Created job ${jobId}, sending response...`);

      // Start processing in background
      processUploadAsync(jobId, req.files, req.user.id);

      res.json({
        success: true,
        jobId,
        message: 'Upload started. Use jobId to get logs.',
      });
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};
async function processUploadAsync(jobId, files, userId) {
  try {
    await jobManager.addJobLog(jobId, 'info', 'Starting CSV upload processing');
    
    console.log(`🔍 Attempting to load libraries for job ${jobId}`);
    
    const csvsToFhir = require('../lib/csvs_to_fhir_codesystems');
    console.log('✅ Loaded csvsToFhir');
    
    const parseCodeSystem = require('../lib/parseCodeSystem');
    console.log('✅ Loaded parseCodeSystem');
    
    const normalizeText = require('../lib/normalize_text');
    console.log('✅ Loaded normalizeText');

    const allRows = [];
    const sourceFiles = [];

    for (const file of files) {
      await jobManager.addJobLog(jobId, 'info', `Processing file: ${file.originalname}`);
      console.log(`📄 Processing file: ${file.originalname}, path: ${file.path}`);

      // Read and parse CSV
      const results = await new Promise((resolve, reject) => {
        const results = [];
        fs.createReadStream(file.path)
          .pipe(require('csv-parser')())
          .on('data', (data) => results.push(data))
          .on('end', () => {
            console.log(`📊 File ${file.originalname} has ${results.length} rows`);
            resolve(results);
          })
          .on('error', reject);
      });

      sourceFiles.push({
        filename: file.originalname,
        uploadedAt: new Date(),
        size: file.size,
        rowCount: results.length,
      });

      console.log(`🔍 Transforming ${results.length} rows...`);
      let validRows = 0;
      
      // Transform rows
      for (let i = 0; i < results.length; i++) {
        const row = results[i];
        const key = name => Object.keys(row).find(h => h.toLowerCase() === name.toLowerCase());

        const code = row[key('NAMC_code')] || row[key('NUMC_CODE')];
        const display = row[key('NAMC_term')] || row[key('NUMC_TERM')];
        const definition = row[key('Long_definition')] || row[key('Short_definition')];

        if (code && display && definition) {
          allRows.push({
            code: normalizeText(code),
            display: normalizeText(display),
            description: normalizeText(definition),
            raw: row,
            fileSource: file.originalname,
            rowIndex: i + 1,
          });
          validRows++;
        }
      }
      
      console.log(`✅ Found ${validRows} valid rows out of ${results.length}`);

      // Clean up uploaded file
      try {
        fs.unlinkSync(file.path);
        console.log(`🗑️ Cleaned up temp file: ${file.path}`);
      } catch (err) {
        console.warn(`⚠️ Could not delete temp file: ${err.message}`);
      }

      await jobManager.updateJobProgress(jobId, files.indexOf(file) + 1, files.length);
      console.log(`📊 Updated progress: ${files.indexOf(file) + 1}/${files.length}`);
    } // <-- ADD THIS: Closing brace for the file loop
    
    console.log(`📈 Total valid rows across all files: ${allRows.length}`);

    // Save to database
    console.log(`💾 Attempting to save ${allRows.length} rows to NamasteRaw...`);
    const namasteRaw = new NamasteRaw({
      sourceFiles,
      rows: allRows,
      status: 'completed',
      stats: {
        totalRows: allRows.length,
        validRows: allRows.length,
        duplicateRows: 0,
        missingCodeRows: 0,
        missingDisplayRows: 0,
        missingDefinitionRows: 0,
      },
    });

    try {
      await namasteRaw.save();
      console.log(`✅ Saved to NamasteRaw with ID: ${namasteRaw._id}`);
    } catch (saveError) {
      console.error(`❌ Failed to save NamasteRaw:`, saveError);
      console.error(`❌ Save error details:`, saveError.message);
      console.error(`❌ Save error stack:`, saveError.stack);
      throw saveError;
    }

    await logAudit({ user: { id: userId } }, 'UPLOAD_CSV', 'NAMASTE_RAW', namasteRaw._id, {
      fileCount: files.length,
      rowCount: allRows.length,
    });

    await jobManager.addJobLog(jobId, 'info', `Upload completed. Processed ${allRows.length} rows.`);
    await jobManager.completeJob(jobId, {
      rawId: namasteRaw._id,
      rowCount: allRows.length,
      fileCount: files.length,
    });

  } catch (error) {
    console.error(`❌ processUploadAsync error for job ${jobId}:`, error);
    await jobManager.addJobLog(jobId, 'error', `Upload failed: ${error.message}`);
    await jobManager.failJob(jobId, error);
  }
}

exports.generateCodeSystem = async (req, res) => {
  try {
    const { sourceId } = req.body;

    const jobId = await jobManager.createJob('namaste-generate', req.user.id, {
      sourceId,
    });

    // Start generation in background
    generateCodeSystemAsync(jobId, sourceId, req.user.id);

    res.json({
      success: true,
      jobId,
      message: 'CodeSystem generation started.',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

async function generateCodeSystemAsync(jobId, sourceId, userId) {
  try {
    await jobManager.addJobLog(jobId, 'info', 'Starting FHIR CodeSystem generation');

    let namasteRaw;
    if (sourceId) {
      namasteRaw = await NamasteRaw.findById(sourceId);
    } else {
      // Get the most recent raw data
      namasteRaw = await NamasteRaw.findOne().sort({ createdAt: -1 });
    }

    if (!namasteRaw) {
      throw new Error('No NAMASTE raw data found. Please upload CSV files first.');
    }

    await jobManager.addJobLog(jobId, 'info', `Found ${namasteRaw.rows.length} raw concepts`);

    // Transform to FHIR CodeSystem
    const concepts = namasteRaw.rows.map(row => ({
      code: row.code,
      display: row.display,
      definition: row.description,
    }));

    const codeSystem = {
      resourceType: 'CodeSystem',
      id: 'namaste-codesystem',
      url: 'https://purl.org/ayush/namaste',
      version: new Date().toISOString().split('T')[0],
      name: 'NamasteCodeSystem',
      title: 'NAMASTE Traditional Medicine Code System',
      status: 'active',
      content: 'complete',
      date: new Date(),
      concept: concepts,
      meta: {
        lastUpdated: new Date(),
        totalConcepts: concepts.length,
        sourceFiles: namasteRaw.sourceFiles.map(f => f.filename),
      },
    };

    // Save to database
    const existing = await NamasteFHIR.findOne({ id: 'namaste-codesystem' });
    if (existing) {
      existing.concept = concepts;
      existing.version = codeSystem.version;
      existing.meta = codeSystem.meta;
      await existing.save();
    } else {
      await NamasteFHIR.create(codeSystem);
    }

    await logAudit({ user: { id: userId } }, 'GENERATE_CODESYSTEM', 'NAMASTE_FHIR', null, {
      conceptCount: concepts.length,
    });

    await jobManager.addJobLog(jobId, 'info', `Generated FHIR CodeSystem with ${concepts.length} concepts`);
    await jobManager.completeJob(jobId, {
      conceptCount: concepts.length,
      version: codeSystem.version,
    });

  } catch (error) {
    await jobManager.addJobLog(jobId, 'error', `Generation failed: ${error.message}`);
    await jobManager.failJob(jobId, error);
  }
}

exports.getUploadLogs = (req, res) => {
  try {
    const { jobId } = req.params;

    // Check if job exists first
    const job = jobManager.activeJobs.get(jobId);
    if (!job) {
      return res.status(404).json({ error: `Job ${jobId} not found or completed` });
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    jobManager.addClient(jobId, res);

    // Send initial progress
    if (job.job) {
      res.write(`event: progress\ndata: ${JSON.stringify({
        done: job.job.progress.current,
        total: job.job.progress.total,
        percent: job.job.progress.percentage,
      })}\n\n`);
    }

  } catch (error) {
    // Don't try to send JSON if we already set SSE headers
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    } else {
      // If headers already sent, close connection
      res.end();
    }
  }
};

exports.getGenerateLogs = (req, res) => {
  try {
    const { jobId } = req.params;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    jobManager.addClient(jobId, res);

  } catch (error) {
    res.status(404).json({ error: error.message });
  }
};

exports.getStatus = async (req, res) => {
  try {
    const rawCount = await NamasteRaw.countDocuments();
    const latestRaw = await NamasteRaw.findOne().sort({ createdAt: -1 });
    const fhirCount = await NamasteFHIR.countDocuments();
    const latestFHIR = await NamasteFHIR.findOne().sort({ createdAt: -1 });

    res.json({
      success: true,
      rawData: {
        count: rawCount,
        latest: latestRaw ? {
          id: latestRaw._id,
          ingestedAt: latestRaw.ingestedAt,
          rowCount: latestRaw.rows.length,
          fileCount: latestRaw.sourceFiles.length,
        } : null,
      },
      fhirData: {
        count: fhirCount,
        latest: latestFHIR ? {
          id: latestFHIR._id,
          version: latestFHIR.version,
          conceptCount: latestFHIR.concept?.length || 0,
          lastUpdated: latestFHIR.meta?.lastUpdated,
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

exports.getRawData = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const skip = (page - 1) * limit;

    const rawData = await NamasteRaw.findOne().sort({ createdAt: -1 });
    if (!rawData) {
      return res.json({
        success: true,
        data: [],
        pagination: { page, limit, total: 0, pages: 0 },
      });
    }

    const total = rawData.rows.length;
    const paginatedRows = rawData.rows.slice(skip, skip + parseInt(limit));

    res.json({
      success: true,
      data: paginatedRows,
      metadata: {
        sourceFiles: rawData.sourceFiles,
        stats: rawData.stats,
        ingestedAt: rawData.ingestedAt,
      },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

exports.getCodeSystem = async (req, res) => {
  try {
    const codeSystem = await NamasteFHIR.findOne().sort({ createdAt: -1 });

    if (!codeSystem) {
      return res.status(404).json({
        success: false,
        error: 'No FHIR CodeSystem found. Please generate one first.',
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
        lastUpdated: codeSystem.meta?.lastUpdated,
      },
      concepts: codeSystem.concept?.slice(0, 100) || [], // Return first 100 concepts
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};