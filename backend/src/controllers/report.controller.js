// backend/src/controllers/Report.controller.js - COMPLETE VERSION
const mongoose = require('mongoose');
const { getReportDb } = require('../utils/reportDatabase');
const { logAudit } = require('../utils/auth');

// Model on the separate report DB connection
let ReportRequestModel = null;

async function getReportRequestModel() {
  if (ReportRequestModel) return ReportRequestModel;

  const conn = await getReportDb();
  const reportRequestSchema = new mongoose.Schema(
    {},
    {
      collection: 'REPORT_REQUESTS',
      strict: false,
      timestamps: true,
    }
  );

  ReportRequestModel = conn.model('ReportRequest', reportRequestSchema);
  return ReportRequestModel;
}

// Get all reports
exports.getReports = async (req, res) => {
  try {
    const { grouped = 'false', page = 1, limit = 10, status } = req.query;

    const Model = await getReportRequestModel();

    const query = {};
    if (status && status !== 'all') {
      query.status = status;
    }

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const skip = (pageNum - 1) * limitNum;

    const [total, results] = await Promise.all([
      Model.countDocuments(query),
      Model.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
    ]);

    // We ignore "grouped" for now and just return a flat list
    res.json({
      success: true,
      grouped: false,
      data: results,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error('getReports error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Get a specific report
exports.getReport = async (req, res) => {
  try {
    const { reportId } = req.params;
    const Model = await getReportRequestModel();
    
    const report = await Model.findById(reportId);
    
    if (!report) {
      return res.status(404).json({ 
        success: false, 
        error: 'Report not found' 
      });
    }
    
    res.json({
      success: true,
      data: report,
    });
  } catch (error) {
    console.error('getReport error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Take action on a report (approve/reject with mapping)
exports.takeAction = async (req, res) => {
  try {
    const { reportId } = req.params;
    const { action, mappedCode, notes } = req.body;
    
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid action. Must be "approve" or "reject"' 
      });
    }
    
    const Model = await getReportRequestModel();
    const report = await Model.findById(reportId);
    
    if (!report) {
      return res.status(404).json({ 
        success: false, 
        error: 'Report not found' 
      });
    }
    
    // Update report status
    report.status = action === 'approve' ? 'approved' : 'rejected';
    report.processedAt = new Date();
    report.processedBy = req.user.email;
    report.mappedCode = mappedCode;
    report.notes = notes;
    
    await report.save();
    
    // Log audit
    await logAudit(req, action.toUpperCase(), 'REPORT', reportId, {
      mappedCode,
      notes,
    });
    
    // If approved and mapped, update concept map (placeholder)
    if (action === 'approve' && mappedCode) {
      // TODO: Update conceptmaps collection with this mapping
      console.log(`Would update concept map for NAMASTE code with ICD code: ${mappedCode}`);
    }
    
    res.json({
      success: true,
      message: `Report ${action}d successfully`,
      data: report,
    });
  } catch (error) {
    console.error('takeAction error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Apply mapping to a group of reports
exports.applyGroupAction = async (req, res) => {
  try {
    const { groupKey } = req.params;
    const { action, mappedCode, notes } = req.body;
    
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid action. Must be "approve" or "reject"' 
      });
    }
    
    const Model = await getReportRequestModel();
    
    // Find reports with this groupKey (sourceCode)
    const query = { sourceCode: groupKey, status: 'pending' };
    const reports = await Model.find(query);
    
    if (reports.length === 0) {
      return res.json({
        success: true,
        message: 'No pending reports found for this group',
        count: 0,
      });
    }
    
    // Update all reports in the group
    const updatePromises = reports.map(report => {
      report.status = action === 'approve' ? 'approved' : 'rejected';
      report.processedAt = new Date();
      report.processedBy = req.user.email;
      report.mappedCode = mappedCode;
      report.notes = notes;
      return report.save();
    });
    
    await Promise.all(updatePromises);
    
    // Log audit
    await logAudit(req, `GROUP_${action.toUpperCase()}`, 'REPORT_GROUP', groupKey, {
      mappedCode,
      notes,
      reportCount: reports.length,
    });
    
    // If approved and mapped, update concept map (placeholder)
    if (action === 'approve' && mappedCode) {
      // TODO: Update conceptmaps collection with this mapping
      console.log(`Would update concept map for NAMASTE code ${groupKey} with ICD code: ${mappedCode}`);
    }
    
    res.json({
      success: true,
      message: `${reports.length} reports ${action}d successfully`,
      count: reports.length,
      groupKey,
    });
  } catch (error) {
    console.error('applyGroupAction error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Apply mapping to specific reports (from frontend reports page)
exports.applyMapping = async (req, res) => {
  try {
    const { reportIds, icdCode, notes } = req.body;
    
    if (!reportIds || !Array.isArray(reportIds) || reportIds.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Report IDs array is required' 
      });
    }
    
    if (!icdCode) {
      return res.status(400).json({ 
        success: false, 
        error: 'ICD code is required for mapping' 
      });
    }
    
    const Model = await getReportRequestModel();
    
    // Update selected reports
    const updateResult = await Model.updateMany(
      { _id: { $in: reportIds.map(id => new mongoose.Types.ObjectId(id)) } },
      {
        $set: {
          status: 'approved',
          processedAt: new Date(),
          processedBy: req.user.email,
          mappedCode: icdCode,
          notes: notes || '',
        }
      }
    );
    
    // Log audit
    await logAudit(req, 'BULK_APPLY_MAPPING', 'REPORT', null, {
      reportCount: updateResult.modifiedCount,
      icdCode,
      notes,
    });
    
    // TODO: Update conceptmaps collection with this mapping
    // For now, just log it
    console.log(`Would update concept map with ICD code: ${icdCode} for ${updateResult.modifiedCount} reports`);
    
    res.json({
      success: true,
      message: `Mapping applied to ${updateResult.modifiedCount} reports`,
      modifiedCount: updateResult.modifiedCount,
      icdCode,
    });
  } catch (error) {
    console.error('applyMapping error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Reject reports
exports.rejectReports = async (req, res) => {
  try {
    const { reportIds, reason } = req.body;
    
    if (!reportIds || !Array.isArray(reportIds) || reportIds.length === 0) {
      return res.status(400).json({ 
        success: false, 
        error: 'Report IDs array is required' 
      });
    }
    
    const Model = await getReportRequestModel();
    
    // Reject selected reports
    const updateResult = await Model.updateMany(
      { _id: { $in: reportIds.map(id => new mongoose.Types.ObjectId(id)) } },
      {
        $set: {
          status: 'rejected',
          processedAt: new Date(),
          processedBy: req.user.email,
          notes: reason || 'Rejected by admin',
        }
      }
    );
    
    // Log audit
    await logAudit(req, 'BULK_REJECT_REPORTS', 'REPORT', null, {
      reportCount: updateResult.modifiedCount,
      reason,
    });
    
    res.json({
      success: true,
      message: `${updateResult.modifiedCount} reports rejected`,
      modifiedCount: updateResult.modifiedCount,
    });
  } catch (error) {
    console.error('rejectReports error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Test endpoint
exports.testReports = async (req, res) => {
  try {
    const Model = await getReportRequestModel();
    const count = await Model.countDocuments();
    
    res.json({
      success: true,
      message: 'Reports API is working',
      reportCount: count,
      timestamp: new Date().toISOString(),
      user: req.user.email,
    });
  } catch (error) {
    console.error('testReports error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Export reports as CSV
exports.exportCSV = async (req, res) => {
  try {
    const { status, startDate, endDate } = req.query;
    const Model = await getReportRequestModel();
    
    const query = {};
    if (status && status !== 'all') {
      query.status = status;
    }
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }
    
    const reports = await Model.find(query).sort({ createdAt: -1 });
    
    if (reports.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No reports found for the selected criteria',
      });
    }
    
    // Create CSV headers
    const headers = [
      'Report ID',
      'Source Code',
      'Problem Code',
      'Report Text',
      'Reported By',
      'Mapping Confidence',
      'Status',
      'Mapped Code',
      'Processed By',
      'Processed At',
      'Created At',
    ];
    
    // Create CSV rows
    const rows = reports.map(report => [
      report._id,
      report.sourceCode || report.namasteCode || '',
      report.problemCode || report.suggestedIcd || '',
      report.reportText || '',
      report.reportedBy || '',
      report.mappingConfidence || '',
      report.status || 'pending',
      report.mappedCode || '',
      report.processedBy || '',
      report.processedAt ? report.processedAt.toISOString() : '',
      report.createdAt.toISOString(),
    ]);
    
    // Combine headers and rows
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');
    
    // Set response headers for CSV download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=reports_export.csv');
    
    // Send CSV
    res.send(csvContent);
    
    // Log audit
    await logAudit(req, 'EXPORT_REPORTS_CSV', 'REPORT', null, {
      reportCount: reports.length,
      status,
      startDate,
      endDate,
    });
    
  } catch (error) {
    console.error('exportCSV error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Export reports (alias for backward compatibility)
exports.exportReports = exports.exportCSV;