const mongoose = require('mongoose');
const {
  RELATIONSHIP_TYPE_LIST,
  RELATIONSHIP_STATUS_LIST,
  RELATIONSHIP_STATUSES,
} = require('../config/constants');

const businessRelationshipSchema = new mongoose.Schema(
  {
    sourceBusinessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    targetBusinessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    relationshipType: {
      type: String,
      required: true,
      enum: RELATIONSHIP_TYPE_LIST,
    },
    status: {
      type: String,
      required: true,
      enum: RELATIONSHIP_STATUS_LIST,
      default: RELATIONSHIP_STATUSES.PENDING,
      index: true,
    },
    authorizedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'businessRelationships',
    timestamps: { createdAt: true, updatedAt: true },
  }
);

businessRelationshipSchema.index(
  { sourceBusinessId: 1, targetBusinessId: 1, relationshipType: 1 },
  { unique: true }
);

module.exports =
  mongoose.models.BusinessRelationship ||
  mongoose.model('BusinessRelationship', businessRelationshipSchema);
