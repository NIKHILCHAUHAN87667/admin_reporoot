const mongoose = require('mongoose');

const ConceptSchema = new mongoose.Schema({
  code: { type: String, required: true, index: true },
  display: String,
  definition: String,
  properties: mongoose.Schema.Types.Mixed,
});

const NamasteFHIRSchema = new mongoose.Schema({
  resourceType: { type: String, default: 'CodeSystem' },
  id: { type: String, required: true },
  url: { type: String, required: true },
  version: String,
  name: String,
  title: String,
  status: { type: String, default: 'active' },
  content: { type: String, default: 'complete' },
  date: { type: Date, default: Date.now },
  concept: [ConceptSchema],
  meta: {
    lastUpdated: { type: Date, default: Date.now },
    totalConcepts: Number,
    sourceFiles: [String],
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model('NamasteFHIR', NamasteFHIRSchema);