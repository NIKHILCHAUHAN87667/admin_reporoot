const mongoose = require('mongoose');

const IcdConceptSchema = new mongoose.Schema({
  code: { type: String, required: true, index: true },
  display: String,
  description: String,
  system: { type: String, default: 'http://id.who.int/icd11/tm2' },
  embeddingStatus: {
    type: String,
    enum: ['pending', 'embedded', 'failed'],
    default: 'pending',
  },
});

const IcdFHIRSchema = new mongoose.Schema({
  resourceType: { type: String, default: 'CodeSystem' },
  id: { type: String, required: true, unique: true },
  url: { type: String, required: true },
  version: String,
  name: String,
  title: String,
  status: { type: String, default: 'active' },
  content: { type: String, default: 'complete' },
  date: { type: Date, default: Date.now },
  concept: [IcdConceptSchema],
  meta: {
    lastUpdated: { type: Date, default: Date.now },
    totalConcepts: Number,
    source: { type: String, default: 'WHO ICD-11 API' },
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model('IcdFHIR', IcdFHIRSchema);