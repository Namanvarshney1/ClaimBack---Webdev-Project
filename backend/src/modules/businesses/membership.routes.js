const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { validate } = require('../../middleware/validate.middleware');
const businessController = require('./business.controller');
const { updateMembershipSchema } = require('./business.validator');

const router = express.Router();

router.use(authenticate);

router.patch('/:id', validate(updateMembershipSchema), businessController.updateMembership);
router.delete('/:id', businessController.revokeMembership);

module.exports = router;
