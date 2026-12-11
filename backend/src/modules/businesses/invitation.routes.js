const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { validate } = require('../../middleware/validate.middleware');
const businessController = require('./business.controller');
const { acceptInvitationSchema } = require('./business.validator');

const router = express.Router();

router.use(authenticate);

router.post('/accept', validate(acceptInvitationSchema), businessController.acceptInvitation);

module.exports = router;
