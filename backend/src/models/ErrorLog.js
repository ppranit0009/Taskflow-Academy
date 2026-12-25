const mongoose = require('mongoose');

const errorLogSchema = new mongoose.Schema(
  {
    fingerprint: { type: String, required: true, index: true },
    source: { type: String, enum: ['frontend', 'backend'], required: true },
    severity: { type: String, enum: ['critical', 'error', 'warning'], default: 'error' },
    message: { type: String, required: true, maxlength: 1000 },
    stack: { type: String, maxlength: 4000 },
    route: { type: String, maxlength: 300 },
    component: { type: String, maxlength: 200 },
    environment: { type: String, default: 'development' },
    userRole: { type: String },
    userId: { type: String },
    status: { type: String, enum: ['open', 'resolved'], default: 'open' },
    occurrences: { type: Number, default: 1 },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ErrorLog', errorLogSchema);
