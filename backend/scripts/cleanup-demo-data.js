/**
 * ClaimBack Presentation Demo Data Cleanup Script (MongoDB Atlas)
 *
 * Removes ONLY records created by scripts/seed-demo-data.js.
 * Preserves all existing non-demo user accounts, scheduledJobs, and platform records.
 *
 * Requires explicit confirmation:
 *   node scripts/cleanup-demo-data.js --confirm
 */

const readline = require('readline');
const env = require('../src/config/env');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');

const UserModel = require('../src/models/User.model');
const BusinessModel = require('../src/models/Business.model');
const BusinessMembershipModel = require('../src/models/BusinessMembership.model');
const BusinessRelationshipModel = require('../src/models/BusinessRelationship.model');
const BusinessInvitationModel = require('../src/models/BusinessInvitation.model');
const SessionTokenModel = require('../src/models/SessionToken.model');
const ProductModel = require('../src/models/Product.model');
const WarrantyPolicyModel = require('../src/models/WarrantyPolicy.model');
const RegisteredProductModel = require('../src/models/RegisteredProduct.model');
const InvoiceModel = require('../src/models/Invoice.model');
const FileBlobModel = require('../src/models/FileBlob.model');
const ClaimModel = require('../src/models/Claim.model');
const ClaimActivityModel = require('../src/models/ClaimActivity.model');
const ServiceRequestModel = require('../src/models/ServiceRequest.model');
const NotificationModel = require('../src/models/Notification.model');
const AuditLogModel = require('../src/models/AuditLog.model');
const ReminderLogModel = require('../src/models/ReminderLog.model');

const DEMO_USER_EMAILS = [
  'admin@claimback.demo',
  'manufacturer@novatech.demo',
  'retailer@circuitlane.demo',
  'service@apexrepair.demo',
  'customer@claimback.demo',
  'arjun.mehta@claimback.demo',
  'sneha.kapoor@claimback.demo',
];

const DEMO_BUSINESS_EMAILS = [
  'ops@novatech.demo',
  'store@circuitlane.demo',
  'bench@apexrepair.demo',
];

const DEMO_MODEL_NUMBERS = [
  'CB-SB-PRO14',
  'CB-SB-AIR15',
  'CB-SP-X2',
  'CB-SB-500',
  'CB-VIS-55',
  'CB-VIS-43',
  'CB-PM-20K',
  'CB-SW-ACT08',
];

const DEMO_POLICY_CODES = [
  'CB-LAP-STD24',
  'CB-LAP-EXT36',
  'CB-AUD-STD12',
  'CB-TV-STD24',
  'CB-ACC-STD12',
];

const DEMO_SERIAL_PREFIX = /^CB-SN-2026-/;

async function confirmCleanup() {
  if (process.argv.includes('--confirm')) return true;

  if (!process.stdin.isTTY) {
    console.error('Refusing to clean demo data without explicit confirmation.');
    console.error('Run with: node scripts/cleanup-demo-data.js --confirm');
    return false;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) => {
    rl.question(
      'This will delete ONLY seeded ClaimBack presentation demo records. Type DELETE_DEMO_DATA to confirm: ',
      (ans) => {
        rl.close();
        resolve(ans.trim());
      }
    );
  });
  return answer === 'DELETE_DEMO_DATA';
}

async function runCleanup() {
  if (env.DATA_STORE !== 'mongodb' || !env.MONGODB_ENABLED) {
    throw new Error('Cleanup script requires MongoDB mode (DATA_STORE=mongodb, MONGODB_ENABLED=true).');
  }

  const confirmed = await confirmCleanup();
  if (!confirmed) {
    process.exit(1);
  }

  await connectDatabase();

  try {
    const demoUsers = await UserModel.find({ email: { $in: DEMO_USER_EMAILS } }).select('_id email').lean();
    const demoUserIds = demoUsers.map((u) => u._id);

    const demoBusinesses = await BusinessModel.find({ email: { $in: DEMO_BUSINESS_EMAILS } }).select('_id name').lean();
    const demoBizIds = demoBusinesses.map((b) => b._id);

    const demoProducts = await ProductModel.find({
      manufacturerId: { $in: demoBizIds },
      modelNumber: { $in: DEMO_MODEL_NUMBERS },
    })
      .select('_id')
      .lean();
    const demoProductIds = demoProducts.map((p) => p._id);

    const demoPolicies = await WarrantyPolicyModel.find({
      manufacturerId: { $in: demoBizIds },
      policyCode: { $in: DEMO_POLICY_CODES },
    })
      .select('_id')
      .lean();
    const demoPolicyIds = demoPolicies.map((p) => p._id);

    const demoRegs = await RegisteredProductModel.find({
      $or: [
        { manufacturerId: { $in: demoBizIds }, serialNumber: DEMO_SERIAL_PREFIX },
        { customerId: { $in: demoUserIds } },
      ],
    })
      .select('_id invoiceId')
      .lean();
    const demoRegIds = demoRegs.map((r) => r._id);

    const demoClaims = await ClaimModel.find({
      $or: [
        { registeredProductId: { $in: demoRegIds } },
        { manufacturerId: { $in: demoBizIds } },
        { customerId: { $in: demoUserIds } },
      ],
    })
      .select('_id')
      .lean();
    const demoClaimIds = demoClaims.map((c) => c._id);

    const demoInvoices = await InvoiceModel.find({
      $or: [
        { uploadedBy: { $in: demoUserIds } },
        { customerId: { $in: demoUserIds } },
        { registeredProductId: { $in: demoRegIds } },
        { claimId: { $in: demoClaimIds } },
      ],
    })
      .select('_id fileStorageKey')
      .lean();
    const demoInvoiceIds = demoInvoices.map((i) => i._id);
    const demoStorageKeys = demoInvoices.map((i) => i.fileStorageKey).filter(Boolean);

    const deleted = {};
    deleted.fileBlobs = demoStorageKeys.length
      ? (await FileBlobModel.deleteMany({ storageKey: { $in: demoStorageKeys } })).deletedCount
      : 0;
    deleted.serviceRequests = (
      await ServiceRequestModel.deleteMany({
        $or: [{ claimId: { $in: demoClaimIds } }, { manufacturerId: { $in: demoBizIds } }],
      })
    ).deletedCount;
    deleted.claimActivities = (
      await ClaimActivityModel.deleteMany({ claimId: { $in: demoClaimIds } })
    ).deletedCount;
    deleted.claims = (await ClaimModel.deleteMany({ _id: { $in: demoClaimIds } })).deletedCount;
    deleted.reminderLogs = (
      await ReminderLogModel.deleteMany({
        $or: [{ registeredProductId: { $in: demoRegIds } }, { customerId: { $in: demoUserIds } }],
      })
    ).deletedCount;
    deleted.registeredProducts = (
      await RegisteredProductModel.deleteMany({ _id: { $in: demoRegIds } })
    ).deletedCount;
    deleted.invoices = (
      await InvoiceModel.deleteMany({ _id: { $in: demoInvoiceIds } })
    ).deletedCount;
    deleted.warrantyPolicies = (
      await WarrantyPolicyModel.deleteMany({ _id: { $in: demoPolicyIds } })
    ).deletedCount;
    deleted.products = (await ProductModel.deleteMany({ _id: { $in: demoProductIds } })).deletedCount;
    deleted.businessRelationships = (
      await BusinessRelationshipModel.deleteMany({
        $or: [{ sourceBusinessId: { $in: demoBizIds } }, { targetBusinessId: { $in: demoBizIds } }],
      })
    ).deletedCount;
    deleted.businessInvitations = (
      await BusinessInvitationModel.deleteMany({ businessId: { $in: demoBizIds } })
    ).deletedCount;
    deleted.businessMemberships = (
      await BusinessMembershipModel.deleteMany({
        $or: [{ businessId: { $in: demoBizIds } }, { userId: { $in: demoUserIds } }],
      })
    ).deletedCount;
    deleted.businesses = (await BusinessModel.deleteMany({ _id: { $in: demoBizIds } })).deletedCount;
    deleted.notifications = (
      await NotificationModel.deleteMany({ userId: { $in: demoUserIds } })
    ).deletedCount;
    deleted.sessionTokens = (
      await SessionTokenModel.deleteMany({ userId: { $in: demoUserIds } })
    ).deletedCount;
    deleted.auditLogs = (
      await AuditLogModel.deleteMany({
        $or: [{ actorId: { $in: demoUserIds } }, { businessId: { $in: demoBizIds } }],
      })
    ).deletedCount;
    deleted.users = (await UserModel.deleteMany({ _id: { $in: demoUserIds } })).deletedCount;

    console.log(JSON.stringify({ status: 'CLEANUP_COMPLETE', deleted }, null, 2));
  } finally {
    await disconnectDatabase();
  }
}

runCleanup().catch((err) => {
  console.error('Demo cleanup failed:', err);
  process.exit(1);
});
