// backend/src/controllers/demo/demoIcd.controller.js
const DemoIcd = require('../../models/DemoIcd.model');

/**
 * Controller: ingestIcd
 * Body: { code: "TM2-001", display?: "...", definition?: "...", systemVersion?: "demo-v1" }
 *
 * - If display/definition are omitted, creates simple mock values.
 * - Upserts by (code, systemVersion).
 */
exports.ingestIcd = async (req, res) => {
  try {
    const {
      code,
      display,
      definition,
      chapter = null,
      block = null,
      systemVersion = `demo-${new Date().toISOString().slice(0,10)}`
    } = req.body || {};

    if (!code) {
      return res.status(400).json({ success: false, error: 'code is required in request body' });
    }

    const doc = {
      code,
      display: display || `Mock ${code}`,
      definition: definition || `Demo ICD entry for ${code}`,
      chapter,
      block,
      systemVersion,
      raw: { mock: true, createdAt: new Date().toISOString() }
    };

    const result = await DemoIcd.updateOne(
      { code: doc.code, systemVersion: doc.systemVersion },
      { $set: doc },
      { upsert: true }
    );

    return res.json({
      success: true,
      message: 'ICD demo record saved',
      upserted: result.upsertedCount || (result.upsertedId ? 1 : 0),
      modified: result.modifiedCount || 0,
      doc
    });
  } catch (err) {
    console.error('ingestIcd error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};
