const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      immutable: true,
    },
    scope: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
      immutable: true,
    },
    seq: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

counterSchema.index({ companyId: 1, scope: 1 }, { unique: true });

counterSchema.statics.nextSequence = async function nextSequence(companyId, scope, session = null) {
  if (!companyId) {
    throw new Error('companyId is required for Counter.nextSequence.');
  }
  if (!scope || typeof scope !== 'string') {
    throw new Error('scope is required for Counter.nextSequence.');
  }

  const options = {
    returnDocument: 'after',
    upsert: true,
    setDefaultsOnInsert: true,
  };
  if (session) {
    options.session = session;
  }

  const doc = await this.findOneAndUpdate(
    { companyId, scope: scope.trim() },
    { $inc: { seq: 1 } },
    options
  );
  return doc.seq;
};

module.exports = mongoose.model('Counter', counterSchema);
