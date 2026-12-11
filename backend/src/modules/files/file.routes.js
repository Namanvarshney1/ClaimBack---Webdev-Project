const express = require('express');
const multer = require('multer');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { attachUserMemberships } = require('../../middleware/tenant.middleware');
const { ROLES, INVOICE_MAX_SIZE_BYTES } = require('../../config/constants');
const { ValidationError } = require('../../utils/AppError');
const fileController = require('./file.controller');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: INVOICE_MAX_SIZE_BYTES,
    files: 1,
  },
});

function handleUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new ValidationError('Invoice file exceeds maximum allowed size of 5 MB', [
            { field: 'file', message: 'File size must not exceed 5 MB' },
          ], 422)
        );
      }
      return next(
        new ValidationError(err.message || 'File upload failed', [
          { field: 'file', message: err.message },
        ], 422)
      );
    }
    if (err) return next(err);
    return next();
  });
}

const router = express.Router();

router.use(authenticate, attachUserMemberships);

router.post(
  '/invoices',
  authorizeRoles(ROLES.CUSTOMER, ROLES.RETAILER),
  handleUpload,
  fileController.uploadInvoice
);

router.post(
  '/claim-evidence',
  authorizeRoles(ROLES.CUSTOMER, ROLES.MANUFACTURER, ROLES.SERVICE_CENTER, ROLES.RETAILER),
  handleUpload,
  fileController.uploadClaimEvidence
);

router.get(
  '/:id',
  authorizeRoles(
    ROLES.CUSTOMER,
    ROLES.MANUFACTURER,
    ROLES.RETAILER,
    ROLES.SERVICE_CENTER,
    ROLES.SUPER_ADMIN
  ),
  fileController.getFile
);

router.delete(
  '/:id',
  authorizeRoles(ROLES.CUSTOMER, ROLES.SUPER_ADMIN),
  fileController.deleteFile
);

module.exports = router;
