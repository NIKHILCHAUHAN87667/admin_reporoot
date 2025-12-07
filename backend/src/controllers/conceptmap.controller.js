/**
 * Stop a running ConceptMap job
 */
// backend/src/controllers/conceptmap.controller.js
const jobManager = require('../utils/jobManager');
const ConceptMap = require('../models/ConceptMap.model');
const { logAudit } = require('../utils/auth');

// ========== ADD THIS MISSING FUNCTION ==========
/**
 * Start ConceptMap generation job - MAIN ENTRY POINT
 */
exports.generateConceptMap = async (req, res) => {
  try {
    const { mode = 'full', batchSize = 50, threshold = 70 } = req.body;

    const jobId = await jobManager.createJob('conceptmap-generate', req.user.id, {
      mode,
      batchSize,
      threshold,
    });

    // Fire & forget async worker
    generateConceptMapAsync(jobId, mode, batchSize, threshold, req.user.id);

    res.json({
      success: true,
      jobId,
      message: 'ConceptMap generation started.',
    });
  } catch (error) {
    console.error('generateConceptMap error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};
// ========== END OF ADDED FUNCTION ==========

// Then continue with your existing functions...
// ... the rest of your controller file (stopGeneration, getStatus, etc.)
exports.stopGeneration = async (req, res) => {
  try {
    const { jobId } = req.body;
    if (!jobId) {
      return res.status(400).json({ success: false, error: 'Job ID is required' });
    }

    const stopped = await jobManager.stopJob(jobId);

    await logAudit(req, 'STOP_CONCEPTMAP', 'JOB', null, { jobId });

    res.json({
      success: true,
      stopped,
      message: 'Generation stopped successfully',
    });
  } catch (error) {
    console.error('stopGeneration error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * SSE logs
 */
exports.getGenerationLogs = (req, res) => {
  try {
    const { jobId } = req.params;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    jobManager.addClient(jobId, res);
  } catch (error) {
    console.error('getGenerationLogs error:', error);
    res.status(404).json({ error: error.message });
  }
};

/**
 * Status endpoint used by dashboard
 */
exports.getStatus = async (req, res) => {
  try {
    const activeJobs = jobManager.getActiveJobs();

    const [totalMappings, approvedMappings, pendingMappings] = await Promise.all([
      ConceptMap.countDocuments(),
      ConceptMap.countDocuments({ status: 'approved' }),
      ConceptMap.countDocuments({ status: 'pending' }),
    ]);

    let totalConcepts = 0;
    try {
      // Get from actual collection
      const db = global.db;
      if (db) {
        const namasteCollection = db.collection('namasteraws');
        const namasteData = await namasteCollection.findOne({});
        if (namasteData && Array.isArray(namasteData.rows)) {
          totalConcepts = namasteData.rows.length;
        }
      }
    } catch (innerErr) {
      console.warn('getStatus: unable to read namasteraws:', innerErr.message);
    }

    const lastRun = await ConceptMap.findOne()
      .sort({ updatedAt: -1 })
      .select('updatedAt');

    res.json({
      success: true,
      running: activeJobs.length > 0,
      activeJobs,
      stats: {
        totalMappings,
        approvedMappings,
        pendingMappings,
        totalConcepts,
        progress:
          totalConcepts > 0
            ? Math.round((totalMappings / totalConcepts) * 100)
            : 0,
      },
      lastRun,
    });
  } catch (error) {
    console.error('ConceptMap getStatus error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Paginated results for ConceptMap UI table
 */
exports.getResults = async (req, res) => {
  try {
    const { page = 1, limit = 50, status, search } = req.query;
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 50;
    const skip = (pageNum - 1) * limitNum;

    const query = {};
    if (status && status !== 'all') {
      query.status = status;
    }
    if (search) {
      query.$or = [
        { namasteCode: { $regex: search, $options: 'i' } },
        { namasteDisplay: { $regex: search, $options: 'i' } },
        { 'bestMatch.icdCode': { $regex: search, $options: 'i' } },
      ];
    }

    const [total, mappings] = await Promise.all([
      ConceptMap.countDocuments(query),
      ConceptMap.find(query)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .select('namasteCode namasteDisplay bestMatch status updatedAt'),
    ]);

    res.json({
      success: true,
      data: mappings,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error('getResults error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Single mapping details
 */
exports.getMapping = async (req, res) => {
  try {
    const { namasteCode } = req.params;

    const mapping = await ConceptMap.findOne({ namasteCode });
    if (!mapping) {
      return res.status(404).json({
        success: false,
        error: 'Mapping not found',
      });
    }

    res.json({
      success: true,
      mapping,
      reports: [], // you can wire curator reports here later if needed
    });
  } catch (error) {
    console.error('getMapping error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Manual override of a mapping
 */
exports.updateMapping = async (req, res) => {
  try {
    const { namasteCode } = req.params;
    const { icdCode, confidence, equivalence, comment } = req.body;

    let mapping = await ConceptMap.findOne({ namasteCode });
    if (!mapping) {
      mapping = new ConceptMap({
        namasteCode,
        status: 'approved',
        auditTrail: {
          createdAt: new Date(),
          createdBy: req.user.email,
          updatedAt: new Date(),
          updatedBy: req.user.email,
        },
      });
    }

    mapping.bestMatch = {
      icdCode,
      confidence: confidence || 100,
      method: 'manual',
      equivalence: equivalence || 'equivalent',
      comment: comment || 'Manually mapped by admin',
    };

    mapping.history.push({
      by: req.user.email,
      action: 'manual-update',
      at: new Date(),
      note: `Updated mapping to ${icdCode}`,
      details: { icdCode, confidence, equivalence, comment },
    });

    mapping.status = 'approved';
    mapping.auditTrail = mapping.auditTrail || {};
    mapping.auditTrail.updatedAt = new Date();
    mapping.auditTrail.updatedBy = req.user.email;

    await mapping.save();

    await logAudit(req, 'UPDATE_MAPPING', 'CONCEPTMAP', mapping._id, {
      namasteCode,
      icdCode,
      confidence,
      equivalence,
    });

    res.json({
      success: true,
      mapping,
      message: 'Mapping updated successfully',
    });
  } catch (error) {
    console.error('updateMapping error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};