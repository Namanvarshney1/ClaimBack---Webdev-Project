const { sendSuccess } = require('../../utils/apiResponse');
const productService = require('./product.service');

async function createProduct(req, res, next) {
  try {
    const product = await productService.createProduct(
      req.tenant.businessId,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Product created successfully',
      data: { product },
    });
  } catch (err) {
    return next(err);
  }
}

async function listProducts(req, res, next) {
  try {
    const data = await productService.listProducts(req.user, req.tenant, req.query);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Products retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getProductById(req, res, next) {
  try {
    const product = await productService.getProductById(req.user, req.tenant, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product retrieved successfully',
      data: { product },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateProduct(req, res, next) {
  try {
    const product = await productService.updateProduct(
      req.tenant.businessId,
      req.params.id,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product updated successfully',
      data: { product },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateProductStatus(req, res, next) {
  try {
    const product = await productService.updateProductStatus(
      req.tenant.businessId,
      req.params.id,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product status updated successfully',
      data: { product },
    });
  } catch (err) {
    return next(err);
  }
}

async function getAuthorizedRetailers(req, res, next) {
  try {
    const retailers = await productService.getAuthorizedRetailersForProduct(
      req.params.id,
      req.user,
      req.tenant
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Authorized retailers retrieved',
      data: { retailers },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createProduct,
  listProducts,
  getProductById,
  updateProduct,
  updateProductStatus,
  getAuthorizedRetailers,
};
