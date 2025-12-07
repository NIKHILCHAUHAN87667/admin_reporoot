const mongoose = require('mongoose');

const DemoNamasteSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, index: true },
    display: { type: String },
    definition: { type: String },

    // Track demo version to show “updates”
    systemVersion: { type: String, default: 'demo-v1' },

    // store full raw CSV row or FHIR concept
    raw: { type: Object }
  },
  { timestamps: true }
);

// prevent duplicate codes per version
DemoNamasteSchema.index({ code: 1, systemVersion: 1 }, { unique: true });

module.exports = mongoose.model('DemoNamaste', DemoNamasteSchema, 'DEMO_NAMASTE_CODESYSTEM');
