// backend/src/config/reportDB.js
const mongoose = require('mongoose');

let conn = null;

async function connectReportDB() {
  if (conn) return conn;
  const uri = process.env.REPORT_MONGO_URI;
  if (!uri) {
    console.warn('REPORT_MONGO_URI not set — report DB disabled');
    return null;
  }

  try {
    conn = await mongoose.createConnection(uri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('📊 Reports DB connected');
    return conn;
  } catch (err) {
    console.error('❌ Reports DB connection error:', err.message);
    conn = null;
    return null;
  }
}

module.exports = connectReportDB;
