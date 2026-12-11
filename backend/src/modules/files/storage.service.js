const crypto = require('crypto');
const path = require('path');
const { invoiceRepository } = require('../../repositories');

/**
 * Modular file storage abstraction.
 * Currently backed by the in-memory blob store in MemoryInvoiceRepository.
 * Can be swapped to S3 / GCS / Cloudinary without changing file.service.js.
 */
class TemporaryStorageProvider {
  generateSafeKey(extension) {
    const safeExt = path.basename(String(extension || '')).toLowerCase().replace(/[^a-z0-9.]/g, '');
    return `inv_${crypto.randomBytes(16).toString('hex')}${safeExt}`;
  }

  async putObject({ extension, buffer }) {
    const storageKey = this.generateSafeKey(extension);
    await invoiceRepository.saveBlob(storageKey, buffer);
    return { storageKey };
  }

  async getObject(storageKey) {
    return invoiceRepository.getBlob(storageKey);
  }

  async deleteObject(storageKey) {
    await invoiceRepository.deleteBlob(storageKey);
  }
}

module.exports = new TemporaryStorageProvider();
