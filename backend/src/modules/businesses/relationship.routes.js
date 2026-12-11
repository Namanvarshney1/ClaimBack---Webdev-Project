const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { validate } = require('../../middleware/validate.middleware');
const businessController = require('./business.controller');
const { updateRelationshipStatusSchema } = require('./business.validator');

const router = express.Router();

router.use(authenticate);

router.patch('/:id', validate(updateRelationshipStatusSchema), businessController.updateRelationshipStatus);

module.exports = router;
