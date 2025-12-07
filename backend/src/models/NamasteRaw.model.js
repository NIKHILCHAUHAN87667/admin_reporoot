const mongoose = require('mongoose');

const NamasteRawSchema = new mongoose.Schema({
  sourceFiles: [{
    filename: String,
    uploadedAt: { type: Date, default: Date.now },
    size: Number,
    rowCount: Number,
  }],
  rows: [{
    code: String,
    display: String,
    description: String,
    raw: mongoose.Schema.Types.Mixed,
    fileSource: String,
    rowIndex: Number,
  }],
  ingestedAt: { type: Date, default: Date.now },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending',
  },
  error: String,
  stats: {
    totalRows: Number,
    validRows: Number,
    duplicateRows: Number,
    missingCodeRows: Number,
    missingDisplayRows: Number,
    missingDefinitionRows: Number,
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model('NamasteRaw', NamasteRawSchema);