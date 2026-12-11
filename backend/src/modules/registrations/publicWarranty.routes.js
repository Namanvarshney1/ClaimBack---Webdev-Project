const express = require('express');
const registrationController = require('./registration.controller');

const router = express.Router();

// Public QR warranty verification route (SRS FR-QR-03 / 10.5)
router.get('/warranty/:token', registrationController.verifyPublicWarranty);

module.exports = router;
