// backend/src/utils/reportDatabase.js - FIXED
const mongoose = require('mongoose');

let reportConnection = null;

/**
 * Get (or create) a dedicated Mongo connection for the REPORT_REQUESTS DB.
 * Uses REPORT_MONGO_URI from .env (you have this)
 */
async function getReportDb() {
  // FIX: Use REPORT_MONGO_URI instead of REPORT_DB_URI
  const uri = process.env.REPORT_MONGO_URI;

  if (!uri) {
    throw new Error('REPORT_MONGO_URI is not set in .env');
  }

  // If already connected, reuse it
  if (reportConnection && reportConnection.readyState === 1) {
    return reportConnection;
  }

  // Create a new connection
  reportConnection = mongoose.createConnection(uri, {
    maxPoolSize: 5,
  });

  reportConnection.on('connected', () => {
    console.log('✅ Report DB connected');
  });

  reportConnection.on('error', (err) => {
    console.error('❌ Report DB connection error:', err.message);
  });

  return reportConnection;
}

module.exports = {
  getReportDb,
};