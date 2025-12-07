// icd-test-api/ingest.js
const mongoose = require('mongoose');
const app = require('./app');

const PORT = process.env.ICD_TEST_PORT || 5000;
const MONGO = process.env.MONGO_URI_DEMO ;

if (!MONGO) {
  console.error('MONGO_URI_DEMO (or MONGO_URI) not set in env. Exiting.');
  process.exit(1);
}

mongoose.connect(MONGO).then(() => {
  console.log('✅ ICD test DB connected');
  app.listen(PORT, () => {
    console.log(`🚀 ICD test server running on http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error('Mongo connect error:', err);
  process.exit(1);
});
