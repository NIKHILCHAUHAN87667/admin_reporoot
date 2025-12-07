// backend/src/controllers/demo/demoConceptmap.controller.js
const DemoNamaste = require('../../models/DemoNamaste.model');
const DemoIcd = require('../../models/DemoIcd.model');
const DemoConceptMap = require('../../models/DemoConceptMap.model');

/**
 * Helper - normalize text to words array
 */
function tokenize(s) {
  if (!s) return [];
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9\s\-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Compute simple shared-word similarity:
 * score = (# shared words) / (avg length in words)
 */
function wordSimilarity(a, b) {
  const wa = tokenize(a);
  const wb = tokenize(b);
  if (!wa.length || !wb.length) return 0;
  const setB = new Set(wb);
  let shared = 0;
  wa.forEach(w => { if (setB.has(w)) shared++; });
  const avgLen = (wa.length + wb.length) / 2;
  return shared / avgLen; // 0..1 (approx)
}

/**
 * Controller: generateDemoConceptMap
 * Body: { mappingVersion?: "demo-v2", limit?: 0 | N }
 * - If limit>0, only process first N NAMASTE codes (useful for quick tests)
 */
exports.generateDemoConceptMap = async (req, res) => {
  try {
    const { mappingVersion = `demo-${new Date().toISOString().slice(0,10)}`, limit = 0 } = req.body || {};

    // 1) Load ICD docs into memory
    const icdDocs = await DemoIcd.find({}).lean();
    if (!icdDocs || icdDocs.length === 0) {
      return res.status(400).json({ success: false, message: 'No DEMO ICD docs found. Ingest ICD demo docs first.' });
    }

    // 2) Cursor through NAMASTE docs (optionally limited)
    const query = {};
    let namasteCursor;
    if (limit && Number(limit) > 0) {
      namasteCursor = DemoNamaste.find(query).limit(Number(limit)).lean();
    } else {
      namasteCursor = DemoNamaste.find(query).lean();
    }

    const namasteDocs = await namasteCursor;
    if (!namasteDocs || namasteDocs.length === 0) {
      return res.status(400).json({ success: false, message: 'No DEMO NAMASTE docs found. Ingest NAMASTE demo CSV first.' });
    }

    const bulkOps = [];
    const preview = [];
    let processed = 0;

    for (const n of namasteDocs) {
      processed++;
      // compute best ICD match by wordSimilarity over display + definition
      let best = null;
      let bestScore = 0;

      for (const icd of icdDocs) {
        const scoreDisplay = wordSimilarity(n.display, icd.display);
        const scoreDef = wordSimilarity(n.definition, icd.definition);
        // weight display higher
        const score = (scoreDisplay * 0.7) + (scoreDef * 0.3);

                // accept equal score to ensure we pick a candidate even if score is 0
        if (best === null || score >= bestScore) {
          bestScore = score;
          best = icd;
        }

      }

      // prepare mapping doc
      if (best) {
        const mappingDoc = {
          namasteCode: n.code,
          icdCode: best.code,
          score: Number((bestScore).toFixed(4)),
          strategy: 'shared-word',
          status: 'proposed',
          mappingVersion,
          meta: {
            namasteDisplay: n.display,
            icdDisplay: best.display
          }
        };

        bulkOps.push({
          updateOne: {
            filter: { namasteCode: mappingDoc.namasteCode, icdCode: mappingDoc.icdCode, mappingVersion },
            update: { $set: mappingDoc },
            upsert: true
          }
        });

        // collect preview for first 10 mappings
        if (preview.length < 10) {
          preview.push(mappingDoc);
        }
      }
    }

    // execute bulk upsert if any
    if (bulkOps.length > 0) {
      await DemoConceptMap.bulkWrite(bulkOps);
    }

    return res.json({
      success: true,
      message: 'Demo concept map generated',
      processed: namasteDocs.length,
      mappingsCreatedOrUpdated: bulkOps.length,
      preview
    });
  } catch (err) {
    console.error('generateDemoConceptMap error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};
