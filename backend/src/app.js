const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
const { attachRequestContext } = require('./utils/requestContext');
const { sendSuccess } = require('./utils/apiResponse');
const { apiRateLimiter } = require('./middleware/rateLimit.middleware');
const { notFoundHandler, errorHandler } = require('./middleware/error.middleware');

const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/users/user.routes');
const businessRoutes = require('./modules/businesses/business.routes');
const membershipRoutes = require('./modules/businesses/membership.routes');
const invitationRoutes = require('./modules/businesses/invitation.routes');
const relationshipRoutes = require('./modules/businesses/relationship.routes');
const productRoutes = require('./modules/products/product.routes');
const warrantyRoutes = require('./modules/warranties/warranty.routes');
const registrationRoutes = require('./modules/registrations/registration.routes');
const publicWarrantyRoutes = require('./modules/registrations/publicWarranty.routes');
const fileRoutes = require('./modules/files/file.routes');
const claimRoutes = require('./modules/claims/claim.routes');
const serviceRequestRoutes = require('./modules/serviceRequests/serviceRequest.routes');
const notificationRoutes = require('./modules/notifications/notification.routes');
const analyticsRoutes = require('./modules/analytics/analytics.routes');
const auditLogRoutes = require('./modules/auditLogs/auditLog.routes');
const scheduledJobRoutes = require('./modules/jobs/job.routes');
const exportRoutes = require('./modules/exports/export.routes');

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Business-Id'],
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(attachRequestContext);
app.use('/api/v1', apiRateLimiter);

app.get('/api/v1/health', (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'ClaimBack API is running',
    data: {
      status: 'ok',
      phase: 'part-3',
      completedParts: ['part-1', 'part-2', 'part-3', 'part-4'],
      dataStore: env.DATA_STORE,
      mongodbEnabled: env.MONGODB_ENABLED,
      mongodbConnected: mongoose.connection.readyState === 1,
      dbName: mongoose.connection.readyState === 1 ? mongoose.connection.name : null,
    },
  });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/businesses', businessRoutes);
app.use('/api/v1/memberships', membershipRoutes);
app.use('/api/v1/invitations', invitationRoutes);
app.use('/api/v1/relationships', relationshipRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/warranties', warrantyRoutes);
app.use('/api/v1/registrations', registrationRoutes);
app.use('/api/v1/files', fileRoutes);
app.use('/api/v1/public', publicWarrantyRoutes);
app.use('/api/v1/claims', claimRoutes);
app.use('/api/v1/service-requests', serviceRequestRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/audit-logs', auditLogRoutes);
app.use('/api/v1/admin/scheduled-jobs', scheduledJobRoutes);
app.use('/api/v1/exports', exportRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
