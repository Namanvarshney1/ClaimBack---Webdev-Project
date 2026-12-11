const { getStore, generateId } = require('./store');

class MemoryInvoiceRepository {
  async findById(id) {
    const { invoices } = getStore();
    return invoices.find((inv) => inv.id === id) || null;
  }

  async findByIds(ids = []) {
    const idSet = new Set(ids);
    const { invoices } = getStore();
    return invoices.filter((inv) => idSet.has(inv.id));
  }

  async create(data) {
    const { invoices } = getStore();
    const now = new Date();
    const record = {
      id: generateId('inv'),
      documentType: data.documentType || 'invoice',
      uploadedBy: data.uploadedBy,
      customerId: data.customerId,
      businessId: data.businessId || null,
      registeredProductId: data.registeredProductId || null,
      claimId: data.claimId || null,
      serviceRequestId: data.serviceRequestId || null,
      fileStorageKey: data.fileStorageKey,
      originalFileName: data.originalFileName,
      mimeType: data.mimeType,
      fileSize: data.fileSize,
      verificationStatus: data.verificationStatus,
      uploadedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    invoices.push(record);
    return record;
  }

  async updateById(id, updates) {
    const inv = await this.findById(id);
    if (!inv) return null;
    Object.assign(inv, updates, { updatedAt: new Date() });
    return inv;
  }

  async deleteById(id) {
    const { invoices } = getStore();
    const idx = invoices.findIndex((inv) => inv.id === id);
    if (idx === -1) return null;
    const [removed] = invoices.splice(idx, 1);
    return removed;
  }

  async saveBlob(storageKey, buffer) {
    const { storedBlobs } = getStore();
    storedBlobs.set(storageKey, buffer);
  }

  async getBlob(storageKey) {
    const { storedBlobs } = getStore();
    return storedBlobs.get(storageKey) || null;
  }

  async deleteBlob(storageKey) {
    const { storedBlobs } = getStore();
    storedBlobs.delete(storageKey);
  }
}

module.exports = new MemoryInvoiceRepository();
