const path = require('path');
const {
  ROLES,
  ACCOUNT_STATUSES,
  REGISTRATION_STATUSES,
  INVOICE_ALLOWED_EXTENSIONS,
  INVOICE_ALLOWED_MIMES,
  INVOICE_MAX_SIZE_BYTES,
} = require('../../config/constants');
const {
  invoiceRepository,
  registrationRepository,
  claimRepository,
  userRepository,
} = require('../../repositories');
const storageService = require('./storage.service');
const { sanitizeInvoice } = require('../../utils/sanitize');
const auditLogService = require('../auditLogs/auditLog.service');
const {
  ValidationError,
  NotFoundError,
  ForbiddenError,
} = require('../../utils/AppError');

function hasValidMagicBytes(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (ext === '.pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === '.png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  return false;
}

function sanitizeDisplayFileName(originalName) {
  const base = path.basename(String(originalName || 'invoice'));
  return base.replace(/[^\w.\-() ]+/g, '_').slice(0, 140) || 'invoice';
}

function validateUploadedFile(file, label = 'File') {
  if (!file) {
    throw new ValidationError(`${label} is required`, [
      { field: 'file', message: `Please attach a valid file (PDF, JPG, JPEG, or PNG)` },
    ], 422);
  }

  const ext = path.extname(String(file.originalname || '')).toLowerCase();
  if (!INVOICE_ALLOWED_EXTENSIONS.includes(ext)) {
    throw new ValidationError('Unsupported file extension', [
      { field: 'file', message: 'Allowed file types are PDF, JPG, JPEG, and PNG' },
    ], 422);
  }

  if (!INVOICE_ALLOWED_MIMES.includes(file.mimetype)) {
    throw new ValidationError('Unsupported MIME type', [
      { field: 'file', message: 'Allowed MIME types are application/pdf, image/jpeg, and image/png' },
    ], 422);
  }

  if (file.size <= 0 || file.size > INVOICE_MAX_SIZE_BYTES) {
    throw new ValidationError('File size out of range', [
      { field: 'file', message: 'File size must be between 1 byte and 5 MB' },
    ], 422);
  }

  if (!hasValidMagicBytes(file.buffer, ext)) {
    throw new ValidationError('File contents do not match the declared file type', [
      { field: 'file', message: 'Invalid or corrupted PDF/image header' },
    ], 422);
  }

  return ext;
}

async function uploadInvoice(actor, tenant, file, { customerId } = {}) {
  const ext = validateUploadedFile(file, 'Invoice file');

  let resolvedCustomerId = actor.id;
  let resolvedBusinessId = null;

  if (actor.role === ROLES.RETAILER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active retailer workspace is required');
    }
    resolvedBusinessId = tenant.businessId;
    if (customerId) {
      const cust = await userRepository.findById(customerId);
      if (!cust || cust.role !== ROLES.CUSTOMER || cust.accountStatus !== ACCOUNT_STATUSES.ACTIVE) {
        throw new ValidationError('Target customer not found or inactive', [
          { field: 'customerId', message: 'Customer must be an active customer account' },
        ], 422);
      }
      resolvedCustomerId = cust.id;
    }
  } else if (actor.role !== ROLES.CUSTOMER) {
    throw new ForbiddenError('Only customers or authorized retailers can upload invoices');
  }

  const { storageKey } = await storageService.putObject({
    extension: ext,
    buffer: file.buffer,
  });

  let invoice;
  try {
    invoice = await invoiceRepository.create({
      documentType: 'invoice',
      uploadedBy: actor.id,
      customerId: resolvedCustomerId,
      businessId: resolvedBusinessId,
      registeredProductId: null,
      fileStorageKey: storageKey,
      originalFileName: sanitizeDisplayFileName(file.originalname),
      mimeType: file.mimetype,
      fileSize: file.size,
      verificationStatus: REGISTRATION_STATUSES.PENDING_VERIFICATION,
    });
  } catch (err) {
    await storageService.deleteObject(storageKey).catch(() => {});
    throw err;
  }

  return sanitizeInvoice(invoice);
}

async function uploadClaimEvidence(actor, tenant, file) {
  const ext = validateUploadedFile(file, 'Claim evidence file');

  if (![ROLES.CUSTOMER, ROLES.MANUFACTURER, ROLES.SERVICE_CENTER, ROLES.RETAILER].includes(actor.role)) {
    throw new ForbiddenError('Insufficient permissions to upload claim evidence');
  }

  const { storageKey } = await storageService.putObject({
    extension: ext,
    buffer: file.buffer,
  });

  let evidence;
  try {
    evidence = await invoiceRepository.create({
      documentType: 'claim_evidence',
      uploadedBy: actor.id,
      customerId: actor.role === ROLES.CUSTOMER ? actor.id : actor.id,
      businessId: tenant?.businessId || null,
      registeredProductId: null,
      claimId: null,
      fileStorageKey: storageKey,
      originalFileName: sanitizeDisplayFileName(file.originalname),
      mimeType: file.mimetype,
      fileSize: file.size,
      verificationStatus: REGISTRATION_STATUSES.PENDING_VERIFICATION,
    });
  } catch (err) {
    await storageService.deleteObject(storageKey).catch(() => {});
    throw err;
  }

  return sanitizeInvoice(evidence);
}

async function assertInvoiceReadAccess(actor, tenant, invoice) {
  if (actor.role === ROLES.SUPER_ADMIN) return;

  if (actor.role === ROLES.CUSTOMER) {
    if (invoice.customerId === actor.id || invoice.uploadedBy === actor.id) return;
    if (invoice.claimId) {
      const claim = await claimRepository.findById(invoice.claimId);
      if (claim && claim.customerId === actor.id) return;
    }
    throw new ForbiddenError('You do not have permission to access this document');
  }

  if (actor.role === ROLES.MANUFACTURER) {
    if (invoice.businessId === tenant?.businessId) return;
    if (invoice.registeredProductId) {
      const reg = await registrationRepository.findById(invoice.registeredProductId);
      if (reg && reg.manufacturerId === tenant?.businessId) return;
    }
    if (invoice.claimId) {
      const claim = await claimRepository.findById(invoice.claimId);
      if (claim && claim.manufacturerId === tenant?.businessId) return;
    }
    throw new ForbiddenError('You do not have permission to access this customer document');
  }

  if (actor.role === ROLES.RETAILER) {
    if (invoice.businessId === tenant?.businessId) return;
    if (invoice.registeredProductId) {
      const reg = await registrationRepository.findById(invoice.registeredProductId);
      if (reg && reg.retailerId === tenant?.businessId) return;
    }
    if (invoice.claimId) {
      const claim = await claimRepository.findById(invoice.claimId);
      if (claim && claim.retailerId === tenant?.businessId) return;
    }
    throw new ForbiddenError('You do not have permission to access this document');
  }

  if (actor.role === ROLES.SERVICE_CENTER) {
    if (invoice.businessId === tenant?.businessId) return;
    if (invoice.claimId) {
      const claim = await claimRepository.findById(invoice.claimId);
      if (claim && claim.assignedServiceCenterId === tenant?.businessId) return;
    }
    throw new ForbiddenError('You do not have permission to access documents for unassigned claims');
  }

  throw new ForbiddenError('Insufficient permissions to access document files');
}

async function getAuthorizedInvoiceFile(actor, tenant, invoiceId) {
  const invoice = await invoiceRepository.findById(invoiceId);
  if (!invoice) {
    throw new NotFoundError('Invoice document not found');
  }

  await assertInvoiceReadAccess(actor, tenant, invoice);

  const buffer = await storageService.getObject(invoice.fileStorageKey);
  if (!buffer) {
    throw new NotFoundError('Stored invoice content is unavailable');
  }

  await auditLogService.recordAudit({
    actor,
    businessId: tenant?.businessId || invoice.businessId || null,
    action: 'DOCUMENT_ACCESSED',
    entityType: 'InvoiceDocument',
    entityId: invoice.id,
    description: `Authorized file access: ${invoice.originalFileName} (${invoice.documentType || 'invoice'})`,
    metadata: { mimeType: invoice.mimeType, documentType: invoice.documentType || 'invoice' },
  });

  return {
    invoice: sanitizeInvoice(invoice),
    buffer,
  };
}

async function removeInvoice(actor, invoiceId) {
  const invoice = await invoiceRepository.findById(invoiceId);
  if (!invoice) {
    throw new NotFoundError('Invoice document not found');
  }

  if (
    actor.role !== ROLES.SUPER_ADMIN &&
    invoice.customerId !== actor.id &&
    invoice.uploadedBy !== actor.id
  ) {
    throw new ForbiddenError('You do not have permission to delete this invoice');
  }

  if (invoice.registeredProductId) {
    const reg = await registrationRepository.findById(invoice.registeredProductId);
    if (reg && reg.verificationStatus === REGISTRATION_STATUSES.VERIFIED) {
      throw new ValidationError('Verified registration invoices cannot be deleted', [
        { field: 'id', message: 'Cannot delete evidence linked to a verified registration' },
      ], 422);
    }
    if (reg) {
      throw new ValidationError('Cannot delete an invoice currently linked to a product registration', [
        { field: 'id', message: 'Invoice is attached to an active registration record' },
      ], 422);
    }
  }

  if (invoice.claimId) {
    throw new ValidationError('Evidence linked to a claim cannot be deleted', [
      { field: 'id', message: 'Document is retained as claim activity evidence' },
    ], 422);
  }

  await invoiceRepository.deleteById(invoice.id);
  await storageService.deleteObject(invoice.fileStorageKey).catch(() => {});

  await auditLogService.recordAudit({
    actor,
    businessId: invoice.businessId || null,
    action: 'DOCUMENT_DELETED',
    entityType: 'InvoiceDocument',
    entityId: invoice.id,
    description: `Deleted document ${invoice.originalFileName} (${invoice.documentType || 'invoice'})`,
    before: {
      originalFileName: invoice.originalFileName,
      documentType: invoice.documentType || 'invoice',
    },
  });
}

module.exports = {
  uploadInvoice,
  uploadClaimEvidence,
  getAuthorizedInvoiceFile,
  removeInvoice,
};
