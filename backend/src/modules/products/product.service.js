const {
  ROLES,
  PRODUCT_STATUSES,
  BUSINESS_TYPES,
  BUSINESS_STATUSES,
  RELATIONSHIP_TYPES,
  RELATIONSHIP_STATUSES,
} = require('../../config/constants');
const {
  productRepository,
  businessRepository,
  relationshipRepository,
} = require('../../repositories');
const { sanitizeProduct } = require('../../utils/sanitize');
const auditLogService = require('../auditLogs/auditLog.service');
const {
  ConflictError,
  NotFoundError,
  ForbiddenError,
} = require('../../utils/AppError');

async function enrichProducts(items, { publicCatalogOnly = false } = {}) {
  const enriched = [];
  for (const p of items) {
    const mfg = await businessRepository.findById(p.manufacturerId);
    const sanitized = sanitizeProduct(p, mfg);
    if (publicCatalogOnly && sanitized.manufacturer) {
      sanitized.manufacturer = {
        id: sanitized.manufacturer.id,
        name: sanitized.manufacturer.name,
        country: sanitized.manufacturer.country || '',
        status: sanitized.manufacturer.status,
      };
    }
    enriched.push(sanitized);
  }
  return enriched;
}

async function createProduct(manufacturerId, payload, actor = null) {
  const existing = await productRepository.findByManufacturerAndModel(
    manufacturerId,
    payload.modelNumber
  );
  if (existing) {
    throw new ConflictError('A product with this model number already exists in your catalog', [
      { field: 'modelNumber', message: 'Model number must be unique within your catalog' },
    ]);
  }

  const product = await productRepository.create({
    ...payload,
    manufacturerId,
    serialNumberRules: payload.serialNumberRules || {
      required: true,
      uniquenessScope: 'manufacturer_product',
      pattern: '',
      exampleFormat: '',
    },
  });

  const mfg = await businessRepository.findById(manufacturerId);
  await auditLogService.recordAudit({
    actor,
    businessId: manufacturerId,
    actorRole: actor?.role || ROLES.MANUFACTURER,
    action: 'PRODUCT_CREATED',
    entityType: 'Product',
    entityId: product.id,
    description: `Created product ${product.name} (${product.modelNumber})`,
    after: { name: product.name, modelNumber: product.modelNumber, status: product.status },
  });
  return sanitizeProduct(product, mfg);
}

async function getAuthorizedManufacturerIdsForRetailer(retailerBusinessId) {
  const rels = await relationshipRepository.findByBusinessId(retailerBusinessId);
  return rels
    .filter(
      (r) =>
        r.targetBusinessId === retailerBusinessId &&
        r.relationshipType === RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER &&
        r.status === RELATIONSHIP_STATUSES.ACTIVE
    )
    .map((r) => r.sourceBusinessId);
}

async function listProducts(actor, tenant, query) {
  const filters = {
    search: query.search,
    category: query.category,
    status: query.status,
    page: query.page,
    limit: query.limit,
  };

  if (actor.role === ROLES.MANUFACTURER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active manufacturer workspace membership is required');
    }
    if (tenant.business?.status !== BUSINESS_STATUSES.ACTIVE) {
      throw new ForbiddenError(`Manufacturer workspace is currently ${tenant.business?.status || 'inactive'}`);
    }
    // Enforce strict tenant isolation — ignore any query.manufacturerId
    filters.manufacturerId = tenant.businessId;
  } else if (actor.role === ROLES.RETAILER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active retailer workspace membership is required');
    }
    if (tenant.business?.status !== BUSINESS_STATUSES.ACTIVE) {
      throw new ForbiddenError(`Retailer workspace is currently ${tenant.business?.status || 'inactive'}`);
    }
    const authorizedMfgIds = await getAuthorizedManufacturerIdsForRetailer(tenant.businessId);
    if (authorizedMfgIds.length === 0) {
      return {
        products: [],
        pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 1 },
      };
    }
    filters.manufacturerIds = authorizedMfgIds;
    filters.status = PRODUCT_STATUSES.ACTIVE;
    filters.visibleOnly = true;
  } else if (actor.role === ROLES.CUSTOMER) {
    const activeMfgs = await businessRepository.list({
      businessType: BUSINESS_TYPES.MANUFACTURER,
      status: BUSINESS_STATUSES.ACTIVE,
      limit: 200,
    });
    const activeMfgIds = activeMfgs.items.map((m) => m.id);
    if (activeMfgIds.length === 0) {
      return {
        products: [],
        pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 1 },
      };
    }
    filters.status = PRODUCT_STATUSES.ACTIVE;
    filters.visibleOnly = true;
    if (query.manufacturerId) {
      if (!activeMfgIds.includes(query.manufacturerId)) {
        return {
          products: [],
          pagination: { total: 0, page: query.page, limit: query.limit, totalPages: 1 },
        };
      }
      filters.manufacturerId = query.manufacturerId;
    } else {
      filters.manufacturerIds = activeMfgIds;
    }
  } else if (actor.role === ROLES.SUPER_ADMIN) {
    if (query.manufacturerId) {
      filters.manufacturerId = query.manufacturerId;
    }
  } else {
    throw new ForbiddenError('Your role does not have access to the product catalog');
  }

  const result = await productRepository.list(filters);
  const products = await enrichProducts(result.items, {
    publicCatalogOnly: actor.role === ROLES.CUSTOMER,
  });

  return {
    products,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  };
}

async function getProductById(actor, tenant, productId) {
  const product = await productRepository.findById(productId);
  if (!product) {
    throw new NotFoundError('Product not found');
  }

  if (actor.role === ROLES.MANUFACTURER) {
    if (product.manufacturerId !== tenant?.businessId) {
      throw new ForbiddenError('You do not have access to another manufacturer’s product');
    }
  } else if (actor.role === ROLES.RETAILER) {
    const authorizedMfgIds = await getAuthorizedManufacturerIdsForRetailer(tenant?.businessId);
    if (
      !authorizedMfgIds.includes(product.manufacturerId) ||
      product.status !== PRODUCT_STATUSES.ACTIVE ||
      product.isVisible === false
    ) {
      throw new ForbiddenError('Product is not authorized for your retailer workspace');
    }
  } else if (actor.role === ROLES.CUSTOMER) {
    if (product.status !== PRODUCT_STATUSES.ACTIVE || product.isVisible === false) {
      throw new ForbiddenError('This product is currently unavailable');
    }
  } else if (actor.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Insufficient permissions to view this product');
  }

  const mfg = await businessRepository.findById(product.manufacturerId);
  return sanitizeProduct(product, mfg);
}

async function updateProduct(manufacturerId, productId, payload, actor = null) {
  const product = await productRepository.findById(productId);
  if (!product) {
    throw new NotFoundError('Product not found');
  }

  if (product.manufacturerId !== manufacturerId) {
    throw new ForbiddenError('You cannot modify another manufacturer’s product');
  }

  if (payload.modelNumber) {
    const existing = await productRepository.findByManufacturerAndModel(
      manufacturerId,
      payload.modelNumber
    );
    if (existing && existing.id !== productId) {
      throw new ConflictError('Model number already exists in your catalog', [
        { field: 'modelNumber', message: 'Model number must be unique within your catalog' },
      ]);
    }
  }

  const beforeSnapshot = { name: product.name, status: product.status };

  const updates = { ...payload };
  if (payload.serialNumberRules) {
    updates.serialNumberRules = {
      ...product.serialNumberRules,
      ...payload.serialNumberRules,
    };
  }

  const updated = await productRepository.updateById(productId, updates);
  const mfg = await businessRepository.findById(manufacturerId);
  await auditLogService.recordAudit({
    actor,
    businessId: manufacturerId,
    actorRole: actor?.role || ROLES.MANUFACTURER,
    action: 'PRODUCT_UPDATED',
    entityType: 'Product',
    entityId: updated.id,
    description: `Updated product ${updated.name} (${updated.modelNumber})`,
    before: beforeSnapshot,
    after: { name: updated.name, status: updated.status },
  });
  return sanitizeProduct(updated, mfg);
}

async function updateProductStatus(manufacturerId, productId, { status }, actor = null) {
  const product = await productRepository.findById(productId);
  if (!product) {
    throw new NotFoundError('Product not found');
  }
  if (product.manufacturerId !== manufacturerId) {
    throw new ForbiddenError('You cannot update another manufacturer’s product status');
  }

  const beforeSnapshot = { status: product.status };
  const updated = await productRepository.updateById(productId, { status });
  const mfg = await businessRepository.findById(manufacturerId);
  await auditLogService.recordAudit({
    actor,
    businessId: manufacturerId,
    actorRole: actor?.role || ROLES.MANUFACTURER,
    action: 'PRODUCT_STATUS_UPDATED',
    entityType: 'Product',
    entityId: updated.id,
    description: `Product ${updated.name} status changed to ${status}`,
    before: beforeSnapshot,
    after: { status },
  });
  return sanitizeProduct(updated, mfg);
}

async function getAuthorizedRetailersForProduct(productId, actor = null, tenant = null) {
  const product = await productRepository.findById(productId);
  if (!product) {
    throw new NotFoundError('Product not found');
  }

  const mfg = await businessRepository.findById(product.manufacturerId);

  if (actor) {
    if (actor.role === ROLES.MANUFACTURER) {
      if (!tenant?.businessId || product.manufacturerId !== tenant.businessId) {
        throw new ForbiddenError('You can only inspect authorized retailers for your own products');
      }
    } else if (actor.role === ROLES.RETAILER) {
      if (!tenant?.businessId || tenant.business?.status !== BUSINESS_STATUSES.ACTIVE) {
        throw new ForbiddenError('Active retailer workspace membership is required');
      }
      const authorizedMfgIds = await getAuthorizedManufacturerIdsForRetailer(tenant.businessId);
      if (
        !authorizedMfgIds.includes(product.manufacturerId) ||
        product.status !== PRODUCT_STATUSES.ACTIVE ||
        product.isVisible === false
      ) {
        throw new ForbiddenError('Product is not authorized for your retailer workspace');
      }
    } else if (actor.role === ROLES.CUSTOMER) {
      if (
        product.status !== PRODUCT_STATUSES.ACTIVE ||
        product.isVisible === false ||
        !mfg ||
        mfg.status !== BUSINESS_STATUSES.ACTIVE
      ) {
        throw new ForbiddenError('This product is currently unavailable');
      }
    } else if (actor.role !== ROLES.SUPER_ADMIN) {
      throw new ForbiddenError('Insufficient permissions to view product retailers');
    }
  }
  const rels = await relationshipRepository.findByBusinessId(product.manufacturerId);
  const retailers = [];
  for (const r of rels) {
    if (
      r.sourceBusinessId === product.manufacturerId &&
      r.relationshipType === RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER &&
      r.status === RELATIONSHIP_STATUSES.ACTIVE
    ) {
      const biz = await businessRepository.findById(r.targetBusinessId);
      if (biz && biz.status === BUSINESS_STATUSES.ACTIVE) {
        retailers.push({
          id: biz.id,
          name: biz.name,
          country: biz.country || '',
        });
      }
    }
  }
  return retailers;
}

module.exports = {
  createProduct,
  listProducts,
  getProductById,
  updateProduct,
  updateProductStatus,
  getAuthorizedRetailersForProduct,
};
