// utils/reportDatabase.js
const mongoose = require('mongoose');

const REPORT_MONGO_URI = process.env.REPORT_MONGO_URI;

if (!REPORT_MONGO_URI) {
  throw new Error('REPORT_MONGO_URI is required');
}

console.log('📊 Report database URI found');

let ReportRequestModel = null;

async function getReportRequestModel() {
  if (ReportRequestModel) {
    return ReportRequestModel;
  }
  
  try {
    console.log('🔗 Connecting to report database...');
    
    // Create a NEW mongoose instance for this connection
    const reportMongoose = require('mongoose');
    
    // Create connection
    const conn = await reportMongoose.createConnection(REPORT_MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    }).asPromise();
    
    console.log('✅ Connected to report database:', conn.db.databaseName);
    
    // Create schema using this mongoose instance
    const schema = new reportMongoose.Schema(
      {
        sourceCode: String,
        problemCode: String,
        reportText: String,
        reportedBy: String,
        mappingConfidence: Number,
        timestamp: Date,
        meta: reportMongoose.Schema.Types.Mixed,
        createdAt: Date,
      },
      {
        collection: 'REPORT_REQUESTS',
        timestamps: false,
      }
    );
    
    // Create model
    ReportRequestModel = conn.model('ReportRequest', schema);
    
    console.log('✅ ReportRequest model created');
    
    // Test
    const count = await ReportRequestModel.countDocuments();
    console.log(`📊 Reports found: ${count}`);
    
    return ReportRequestModel;
    
  } catch (error) {
    console.error('❌ Failed to create report model:', error.message);
    throw error;
  }
}

// Test on startup
setTimeout(async () => {
  try {
    await getReportRequestModel();
  } catch (err) {
    console.log('⚠️ Startup test failed, will retry when needed:', err.message);
  }
}, 1500);

module.exports = getReportRequestModel;