const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  MANUFACTURER: 'manufacturer',
  RETAILER: 'retailer',
  SERVICE_CENTER: 'service_center',
  CUSTOMER: 'customer',
});

const ALL_ROLES = Object.freeze(Object.values(ROLES));

const BUSINESS_TYPES = Object.freeze({
  MANUFACTURER: 'Manufacturer',
  RETAILER: 'Retailer',
  SERVICE_CENTER: 'Service Center',
});

const BUSINESS_TYPE_LIST = Object.freeze(Object.values(BUSINESS_TYPES));

const BUSINESS_TYPE_TO_ROLE = Object.freeze({
  [BUSINESS_TYPES.MANUFACTURER]: ROLES.MANUFACTURER,
  [BUSINESS_TYPES.RETAILER]: ROLES.RETAILER,
  [BUSINESS_TYPES.SERVICE_CENTER]: ROLES.SERVICE_CENTER,
});

const ACCOUNT_STATUSES = Object.freeze({
  ACTIVE: 'Active',
  PENDING_VERIFICATION: 'Pending Verification',
  SUSPENDED: 'Suspended',
  DEACTIVATED: 'Deactivated',
});

const ACCOUNT_STATUS_LIST = Object.freeze(Object.values(ACCOUNT_STATUSES));

const BUSINESS_STATUSES = Object.freeze({
  ACTIVE: 'Active',
  PENDING_VERIFICATION: 'Pending Verification',
  SUSPENDED: 'Suspended',
  DEACTIVATED: 'Deactivated',
});

const BUSINESS_STATUS_LIST = Object.freeze(Object.values(BUSINESS_STATUSES));

const MEMBERSHIP_ROLES = Object.freeze({
  ADMIN: 'Business Admin',
  MANAGER: 'Operations Manager',
  REVIEWER: 'Claim Reviewer',
  TECHNICIAN: 'Service Technician',
  MEMBER: 'Member',
});

const MEMBERSHIP_ROLE_LIST = Object.freeze(Object.values(MEMBERSHIP_ROLES));

const MEMBERSHIP_STATUSES = Object.freeze({
  ACTIVE: 'Active',
  PENDING: 'Pending',
  SUSPENDED: 'Suspended',
  REVOKED: 'Revoked',
});

const MEMBERSHIP_STATUS_LIST = Object.freeze(Object.values(MEMBERSHIP_STATUSES));

const INVITATION_STATUSES = Object.freeze({
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  EXPIRED: 'Expired',
  REVOKED: 'Revoked',
});

const INVITATION_STATUS_LIST = Object.freeze(Object.values(INVITATION_STATUSES));

const RELATIONSHIP_TYPES = Object.freeze({
  MANUFACTURER_TO_RETAILER: 'Manufacturer-Retailer',
  MANUFACTURER_TO_SERVICE_CENTER: 'Manufacturer-ServiceCenter',
});

const RELATIONSHIP_TYPE_LIST = Object.freeze(Object.values(RELATIONSHIP_TYPES));

const RELATIONSHIP_STATUSES = Object.freeze({
  PENDING: 'Pending',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  REVOKED: 'Revoked',
});

const RELATIONSHIP_STATUS_LIST = Object.freeze(Object.values(RELATIONSHIP_STATUSES));

const PASSWORD_POLICY = Object.freeze({
  MIN_LENGTH: 10,
  REGEX: /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,}$/,
  MESSAGE: 'Password must be at least 10 characters and include letters, numbers, and symbols.',
});

const PHONE_POLICY = Object.freeze({
  REGEX: /^\d{10}$/,
  MESSAGE: 'Phone number must contain exactly 10 numeric digits.',
});

const REFRESH_COOKIE_NAME = 'cb_refresh_token';

const PRODUCT_STATUSES = Object.freeze({
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  DISCONTINUED: 'Discontinued',
});

const PRODUCT_STATUS_LIST = Object.freeze(Object.values(PRODUCT_STATUSES));

const SERIAL_UNIQUENESS_SCOPES = Object.freeze({
  MANUFACTURER_PRODUCT: 'manufacturer_product',
  MANUFACTURER: 'manufacturer',
  GLOBAL: 'global',
});

const SERIAL_UNIQUENESS_SCOPE_LIST = Object.freeze(Object.values(SERIAL_UNIQUENESS_SCOPES));

const WARRANTY_POLICY_STATUSES = Object.freeze({
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  RETIRED: 'Retired',
});

const WARRANTY_POLICY_STATUS_LIST = Object.freeze(Object.values(WARRANTY_POLICY_STATUSES));

const WARRANTY_START_RULES = Object.freeze({
  PURCHASE_DATE: 'purchase_date',
  REGISTRATION_DATE: 'registration_date',
});

const WARRANTY_START_RULE_LIST = Object.freeze(Object.values(WARRANTY_START_RULES));

const REGISTRATION_STATUSES = Object.freeze({
  PENDING_VERIFICATION: 'Pending Verification',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
  SUSPENDED: 'Suspended',
});

const REGISTRATION_STATUS_LIST = Object.freeze(Object.values(REGISTRATION_STATUSES));

const WARRANTY_STATUSES = Object.freeze({
  PENDING_VERIFICATION: 'Pending Verification',
  ACTIVE: 'Active',
  EXPIRED: 'Expired',
  SUSPENDED: 'Suspended',
  VOIDED: 'Voided',
});

const WARRANTY_STATUS_LIST = Object.freeze(Object.values(WARRANTY_STATUSES));

const ELIGIBILITY_RESULTS = Object.freeze({
  ELIGIBLE: 'Eligible',
  NOT_ELIGIBLE: 'Not Eligible',
  REQUIRES_MANUAL_REVIEW: 'Requires Manual Review',
});

const INVOICE_ALLOWED_EXTENSIONS = Object.freeze(['.pdf', '.jpg', '.jpeg', '.png']);
const INVOICE_ALLOWED_MIMES = Object.freeze([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
const INVOICE_MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const CLAIM_STATUSES = Object.freeze({
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  MORE_INFO_REQUIRED: 'More Information Required',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ON_HOLD: 'On Hold',
  SERVICE_ASSIGNED: 'Service Assigned',
  INSPECTION_IN_PROGRESS: 'Inspection In Progress',
  REPAIR_IN_PROGRESS: 'Repair In Progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
});

const CLAIM_STATUS_LIST = Object.freeze(Object.values(CLAIM_STATUSES));

const ACTIVE_CLAIM_STATUSES = Object.freeze([
  CLAIM_STATUSES.SUBMITTED,
  CLAIM_STATUSES.UNDER_REVIEW,
  CLAIM_STATUSES.MORE_INFO_REQUIRED,
  CLAIM_STATUSES.APPROVED,
  CLAIM_STATUSES.ON_HOLD,
  CLAIM_STATUSES.SERVICE_ASSIGNED,
  CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
  CLAIM_STATUSES.REPAIR_IN_PROGRESS,
]);

const CLAIM_ISSUE_CATEGORIES = Object.freeze([
  'Display / Screen',
  'Battery / Power',
  'Audio / Microphone',
  'Hardware Malfunction',
  'Connectivity / Ports',
  'Accessory Defect',
  'Other',
]);

const SERVICE_REPAIR_STATUSES = Object.freeze({
  ASSIGNED: 'Assigned',
  ACCEPTED: 'Accepted',
  INSPECTION_PENDING: 'Inspection Pending',
  INSPECTION_IN_PROGRESS: 'Inspection In Progress',
  AWAITING_PARTS: 'Awaiting Parts',
  REPAIR_IN_PROGRESS: 'Repair In Progress',
  REPAIR_COMPLETED: 'Repair Completed',
  REPLACEMENT_RECOMMENDED: 'Replacement Recommended',
  UNABLE_TO_REPAIR: 'Unable to Repair',
  ASSIGNMENT_CANCELLED: 'Assignment Cancelled',
});

const SERVICE_REPAIR_STATUS_LIST = Object.freeze(Object.values(SERVICE_REPAIR_STATUSES));

const SERVICE_ASSIGNMENT_STATUSES = Object.freeze({
  ASSIGNED: 'Assigned',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
});

const SERVICE_ASSIGNMENT_STATUS_LIST = Object.freeze(Object.values(SERVICE_ASSIGNMENT_STATUSES));

const NOTIFICATION_TYPES = Object.freeze({
  CLAIM_SUBMITTED: 'claim_submitted',
  CLAIM_STATUS_CHANGED: 'claim_status_changed',
  INFO_REQUESTED: 'additional_info_requested',
  CUSTOMER_RESPONDED: 'customer_response_received',
  CLAIM_APPROVED: 'claim_approved',
  CLAIM_REJECTED: 'claim_rejected',
  SERVICE_ASSIGNED: 'service_center_assigned',
  SERVICE_ACCEPTED: 'service_assignment_accepted',
  SERVICE_DECLINED: 'service_assignment_declined',
  INSPECTION_UPDATED: 'inspection_updated',
  REPAIR_STATUS_CHANGED: 'repair_status_changed',
  SERVICE_REPORT_SUBMITTED: 'service_report_submitted',
  CLAIM_RESOLVED: 'claim_resolved',
  WARRANTY_EXPIRY_REMINDER: 'warranty_expiry_reminder',
});

module.exports = {
  ROLES,
  ALL_ROLES,
  BUSINESS_TYPES,
  BUSINESS_TYPE_LIST,
  BUSINESS_TYPE_TO_ROLE,
  ACCOUNT_STATUSES,
  ACCOUNT_STATUS_LIST,
  BUSINESS_STATUSES,
  BUSINESS_STATUS_LIST,
  MEMBERSHIP_ROLES,
  MEMBERSHIP_ROLE_LIST,
  MEMBERSHIP_STATUSES,
  MEMBERSHIP_STATUS_LIST,
  INVITATION_STATUSES,
  INVITATION_STATUS_LIST,
  RELATIONSHIP_TYPES,
  RELATIONSHIP_TYPE_LIST,
  RELATIONSHIP_STATUSES,
  RELATIONSHIP_STATUS_LIST,
  PASSWORD_POLICY,
  PHONE_POLICY,
  REFRESH_COOKIE_NAME,
  PRODUCT_STATUSES,
  PRODUCT_STATUS_LIST,
  SERIAL_UNIQUENESS_SCOPES,
  SERIAL_UNIQUENESS_SCOPE_LIST,
  WARRANTY_POLICY_STATUSES,
  WARRANTY_POLICY_STATUS_LIST,
  WARRANTY_START_RULES,
  WARRANTY_START_RULE_LIST,
  REGISTRATION_STATUSES,
  REGISTRATION_STATUS_LIST,
  WARRANTY_STATUSES,
  WARRANTY_STATUS_LIST,
  ELIGIBILITY_RESULTS,
  INVOICE_ALLOWED_EXTENSIONS,
  INVOICE_ALLOWED_MIMES,
  INVOICE_MAX_SIZE_BYTES,
  CLAIM_STATUSES,
  CLAIM_STATUS_LIST,
  ACTIVE_CLAIM_STATUSES,
  CLAIM_ISSUE_CATEGORIES,
  SERVICE_REPAIR_STATUSES,
  SERVICE_REPAIR_STATUS_LIST,
  SERVICE_ASSIGNMENT_STATUSES,
  SERVICE_ASSIGNMENT_STATUS_LIST,
  NOTIFICATION_TYPES,
};
