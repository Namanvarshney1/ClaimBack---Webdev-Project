const InvoiceModel = require('../../models/Invoice.model');
const FileBlobModel = require('../../models/FileBlob.model');
const { isValidObjectId, toObjectId, serializeDoc, rethrowMongoError } = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['uploadedBy', 'customerId', 'businessId', 'registeredProductId', 'claimId', 'serviceRequestId'],
};

class MongoInvoiceRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await InvoiceModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByIds(ids = []) {
    const validIds = Array.isArray(ids) ? ids.map(toObjectId).filter(Boolean) : [];
    if (validIds.length === 0) return [];
    const docs = await InvoiceModel.find({ _id: { $in: validIds } }).lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async create(data) {
    try {
      const created = await InvoiceModel.create({
        documentType: data.documentType || 'invoice',
        uploadedBy: data.uploadedBy,
        customerId: data.customerId,
        businessId: isValidObjectId(data.businessId) ? data.businessId : null,
        registeredProductId: isValidObjectId(data.registeredProductId) ? data.registeredProductId : null,
        claimId: isValidObjectId(data.claimId) ? data.claimId : null,
        serviceRequestId: isValidObjectId(data.serviceRequestId) ? data.serviceRequestId : null,
        fileStorageKey: data.fileStorageKey,
        originalFileName: data.originalFileName,
        mimeType: data.mimeType,
        fileSize: data.fileSize,
        verificationStatus: data.verificationStatus,
        uploadedAt: data.uploadedAt || new Date(),
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Duplicate invoice storage key');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const updated = await InvoiceModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update invoice metadata');
    }
  }

  async deleteById(id) {
    if (!isValidObjectId(id)) return null;
    const removed = await InvoiceModel.findByIdAndDelete(id).lean();
    return serializeDoc(removed, SERIALIZE_OPTS);
  }

  async saveBlob(storageKey, buffer) {
    await FileBlobModel.findOneAndUpdate(
      { storageKey },
      { $set: { storageKey, data: buffer } },
      { upsert: true }
    );
  }

  async getBlob(storageKey) {
    const doc = await FileBlobModel.findOne({ storageKey }).lean();
    if (!doc || !doc.data) return null;
    if (Buffer.isBuffer(doc.data)) return doc.data;
    if (doc.data.buffer) return Buffer.from(doc.data.buffer);
    return Buffer.from(doc.data);
  }

  async deleteBlob(storageKey) {
    await FileBlobModel.deleteOne({ storageKey });
  }
}

module.exports = new MongoInvoiceRepository();
