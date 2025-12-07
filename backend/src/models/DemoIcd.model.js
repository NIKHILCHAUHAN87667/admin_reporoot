const mongoose = require('mongoose');

const DemoIcdSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, index: true },
    display: { type: String },
    definition: { type: String },

    chapter: { type: String },
    block: { type: String },

    systemVersion: { type: String, default: 'demo-v1' },

    raw: { type: Object }  // full mock ICD entry (optional)
  },
  { timestamps: true }
);

DemoIcdSchema.index({ code: 1, systemVersion: 1 }, { unique: true });

module.exports = mongoose.model('DemoIcd', DemoIcdSchema, 'DEMO_ICD_CODESYSTEM');
