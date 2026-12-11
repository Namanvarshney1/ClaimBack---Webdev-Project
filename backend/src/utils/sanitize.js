function sanitizeUser(user) {
  if (!user) return null;
  const plain = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  const id = plain.id || (plain._id ? String(plain._id) : undefined);

  return {
    id,
    fullName: plain.fullName,
    email: plain.email,
    phone: plain.phone || '',
    role: plain.role,
    accountStatus: plain.accountStatus,
    emailVerified: Boolean(plain.emailVerified),
    lastLoginAt: plain.lastLoginAt || null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
}

function sanitizeBusiness(business) {
  if (!business) return null;
  const plain = typeof business.toObject === 'function' ? business.toObject() : { ...business };
  const id = plain.id || (plain._id ? String(plain._id) : undefined);

  return {
    id,
    name: plain.name,
    businessType: plain.businessType,
    email: plain.email,
    phone: plain.phone || '',
    address: plain.address || {},
    country: plain.country || '',
    registrationDetails: plain.registrationDetails || '',
    status: plain.status,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
}

function sanitizeMembership(membership, business = null, user = null) {
  if (!membership) return null;
  const plain = typeof membership.toObject === 'function' ? membership.toObject() : { ...membership };
  const id = plain.id || (plain._id ? String(plain._id) : undefined);

  const sanitized = {
    id,
    userId: String(plain.userId),
    businessId: String(plain.businessId),
    role: plain.role,
    permissions: Array.isArray(plain.permissions) ? plain.permissions : [],
    membershipStatus: plain.membershipStatus,
    invitedBy: plain.invitedBy ? String(plain.invitedBy) : null,
    joinedAt: plain.joinedAt || null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };

  if (business) {
    sanitized.business = sanitizeBusiness(business);
  }
  if (user) {
    sanitized.user = sanitizeUser(user);
  }
  return sanitized;
}

function sanitizeInvitation(invitation) {
  if (!invitation) return null;
  return {
    id: invitation.id,
    businessId: invitation.businessId,
    email: invitation.email,
    role: invitation.role,
    permissions: Array.isArray(invitation.permissions) ? invitation.permissions : [],
    status: invitation.status,
    invitedBy: invitation.invitedBy,
    expiresAt: invitation.expiresAt,
    acceptedAt: invitation.acceptedAt || null,
    createdAt: invitation.createdAt,
  };
}

function sanitizeProduct(product, manufacturer = null) {
  if (!product) return null;
  const result = {
    id: product.id,
    manufacturerId: product.manufacturerId,
    name: product.name,
    brand: product.brand,
    category: product.category,
    modelNumber: product.modelNumber,
    description: product.description,
    specifications: product.specifications || {},
    image: product.image || 'laptop',
    serialNumberRules: product.serialNumberRules || {
      required: true,
      uniquenessScope: 'manufacturer_product',
      pattern: '',
      exampleFormat: '',
    },
    status: product.status,
    isVisible: product.isVisible !== false,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
  if (manufacturer) {
    result.manufacturer = sanitizeBusiness(manufacturer);
  }
  return result;
}

function sanitizeWarrantyPolicy(policy, manufacturer = null) {
  if (!policy) return null;
  const result = {
    id: policy.id,
    manufacturerId: policy.manufacturerId,
    name: policy.name,
    policyCode: policy.policyCode,
    productIds: Array.isArray(policy.productIds) ? policy.productIds : [],
    category: policy.category || '',
    durationMonths: policy.durationMonths,
    startRule: policy.startRule,
    coverage: Array.isArray(policy.coverage) ? policy.coverage : [],
    exclusions: Array.isArray(policy.exclusions) ? policy.exclusions : [],
    terms: policy.terms,
    effectiveFrom: policy.effectiveFrom,
    effectiveUntil: policy.effectiveUntil || null,
    policyVersion: policy.policyVersion,
    status: policy.status,
    createdAt: policy.createdAt,
    updatedAt: policy.updatedAt,
  };
  if (manufacturer) {
    result.manufacturer = sanitizeBusiness(manufacturer);
  }
  return result;
}

function sanitizeInvoice(invoice) {
  if (!invoice) return null;
  return {
    id: invoice.id,
    uploadedBy: invoice.uploadedBy,
    customerId: invoice.customerId,
    businessId: invoice.businessId || null,
    registeredProductId: invoice.registeredProductId || null,
    originalFileName: invoice.originalFileName,
    mimeType: invoice.mimeType,
    fileSize: invoice.fileSize,
    verificationStatus: invoice.verificationStatus,
    uploadedAt: invoice.uploadedAt,
    createdAt: invoice.createdAt,
  };
}

function sanitizeRegistration(reg, { product = null, manufacturer = null, retailer = null, invoice = null } = {}) {
  if (!reg) return null;
  const result = {
    id: reg.id,
    registrationRef: reg.registrationRef,
    customerId: reg.customerId,
    manufacturerId: reg.manufacturerId,
    productId: reg.productId,
    retailerId: reg.retailerId || null,
    serialNumber: reg.serialNumber,
    purchaseDate: reg.purchaseDate,
    warrantyStartDate: reg.warrantyStartDate,
    warrantyExpiryDate: reg.warrantyExpiryDate,
    warrantyPolicyId: reg.warrantyPolicyId,
    warrantyPolicySnapshot: reg.warrantyPolicySnapshot,
    invoiceId: reg.invoiceId || null,
    verificationStatus: reg.verificationStatus,
    warrantyStatus: reg.warrantyStatus,
    hasWarrantyPass: Boolean(reg.qrVerificationToken),
    verifiedAt: reg.verifiedAt || null,
    rejectionReason: reg.rejectionReason || '',
    correctionRequests: Array.isArray(reg.correctionRequests) ? reg.correctionRequests : [],
    createdAt: reg.createdAt,
    updatedAt: reg.updatedAt,
  };

  if (product) result.product = sanitizeProduct(product);
  if (manufacturer) result.manufacturer = sanitizeBusiness(manufacturer);
  if (retailer) result.retailer = sanitizeBusiness(retailer);
  if (invoice) result.invoice = sanitizeInvoice(invoice);
  return result;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

module.exports = {
  sanitizeUser,
  sanitizeBusiness,
  sanitizeMembership,
  sanitizeInvitation,
  sanitizeProduct,
  sanitizeWarrantyPolicy,
  sanitizeInvoice,
  sanitizeRegistration,
  normalizeEmail,
};
