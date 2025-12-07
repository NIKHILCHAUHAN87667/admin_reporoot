const mongoose = require('mongoose');

const AuditLogSchema = new mongoose.Schema({
  actor: String,
  actorId: mongoose.Schema.Types.ObjectId,
  action: { type: String, required: true },
  resourceType: String,
  resourceId: mongoose.Schema.Types.ObjectId,
  detail: mongoose.Schema.Types.Mixed,
  ipAddress: String,
  userAgent: String,
  createdAt: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('AuditLog', AuditLogSchema);