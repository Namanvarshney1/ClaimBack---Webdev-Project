const mongoose = require('mongoose');

const fileBlobSchema = new mongoose.Schema(
  {
    storageKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    data: {
      type: Buffer,
      required: true,
    },
  },
  {
    collection: 'fileBlobs',
    timestamps: { createdAt: true, updatedAt: false },
  }
);

module.exports = mongoose.models.FileBlob || mongoose.model('FileBlob', fileBlobSchema);
