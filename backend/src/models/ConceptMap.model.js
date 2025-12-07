// backend/src/models/ConceptMap.model.js
const mongoose = require('mongoose');

const mappedIcdCodeSchema = new mongoose.Schema(
  {
    icdCode: String,
    confidence: Number,
    method: String, // 'vector' | 'llm' | 'manual' | 'imported'
    similarity: {
      cosine: Number,
      confidence: Number,
    },
    metadata: {
      text: String, // extra details
    },
  },
  { _id: false }
);

const bestMatchSchema = new mongoose.Schema(
  {
    icdCode: String,
    confidence: Number,
    method: String,
    equivalence: {
      type: String,
      enum: ['equivalent', 'narrower', 'broader', 'related', 'wider', 'unmatched'],
      default: 'equivalent',
    },
    comment: String,
  },
  { _id: false }
);

const historySchema = new mongoose.Schema(
  {
    by: String,
    action: String,
    at: { type: Date, default: Date.now },
    note: String,
    details: mongoose.Schema.Types.Mixed,
  },
  { _id: false }
);

const auditTrailSchema = new mongoose.Schema(
  {
    createdAt: { type: Date, default: Date.now },
    createdBy: String,
    updatedAt: { type: Date, default: Date.now },
    updatedBy: String,
  },
  { _id: false }
);

const conceptMapSchema = new mongoose.Schema(
  {
    namasteCode: {
      type: String,
      required: true,
      index: true,
    },
    namasteDisplay: String,
    namasteDefinition: String,

    mappedIcdCodes: [mappedIcdCodeSchema],
    bestMatch: bestMatchSchema,

    status: {
      type: String,
      enum: ['draft', 'pending', 'mapped', 'approved', 'rejected'],
      default: 'mapped',
    },

    auditTrail: auditTrailSchema,
    history: [historySchema],
  },
  {
    collection: 'concept_maps',
    timestamps: true, // adds createdAt, updatedAt
  }
);

const ConceptMap =
  mongoose.models.ConceptMap || mongoose.model('ConceptMap', conceptMapSchema);

module.exports = ConceptMap;
