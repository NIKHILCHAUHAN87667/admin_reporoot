const mongoose = require('mongoose');

const DemoConceptMapSchema = new mongoose.Schema(
  {
    namasteCode: { type: String, required: true, index: true },
    icdCode: { type: String, required: true, index: true },
    score: { type: Number, default: 0 },        // similarity / confidence
    strategy: { type: String, default: 'baseline' }, // e.g. 'string-match','semantic'
    status: { type: String, default: 'proposed' },   // proposed | accepted | rejected
    mappingVersion: { type: String, default: 'demo-v1' },
    meta: { type: Object } // any extra metadata
  },
  { timestamps: true }
);

// prevent duplicate mapping entries per version
DemoConceptMapSchema.index(
  { namasteCode: 1, icdCode: 1, mappingVersion: 1 },
  { unique: true }
);

module.exports = mongoose.model(
  'DemoConceptMap',
  DemoConceptMapSchema,
  'DEMO_CONCEPTMAP'
);
