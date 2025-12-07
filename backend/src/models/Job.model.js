const mongoose = require('mongoose');

const JobSchema = new mongoose.Schema({
  jobId: { type: String, required: true, unique: true },
  type: { 
    type: String, 
    enum: [
      'namaste-upload',
      'namaste-generate',
      'icd-fetch',
      'icd-generate',
      'icd-embeddings',
      'icd-import',       // <-- added
      'conceptmap-generate', // <-- ADD THIS
      'report',
      'other'
    ], 
    required: true 
  },
  status: {
    type: String,
    enum: ['pending', 'running', 'completed', 'failed', 'stopped'],
    default: 'pending',
  },
  progress: {
    current: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
  },
  logs: [{
    timestamp: { type: Date, default: Date.now },
    level: { type: String, enum: ['info', 'warn', 'error', 'progress', 'complete'] },
    message: String,
    data: mongoose.Schema.Types.Mixed,
  }],
  result: mongoose.Schema.Types.Mixed,
  error: String,
  startedAt: Date,
  completedAt: Date,
  createdBy: mongoose.Schema.Types.ObjectId,
  metadata: mongoose.Schema.Types.Mixed,
}, {
  timestamps: true,
});

module.exports = mongoose.model('Job', JobSchema);