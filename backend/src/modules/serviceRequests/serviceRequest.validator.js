const { z } = require('zod');
const { SERVICE_REPAIR_STATUSES } = require('../../config/constants');

const assignServiceCenterSchema = z.object({
  serviceCenterId: z
    .string({ required_error: 'Service center ID is required' })
    .trim()
    .min(3, 'Service center ID is required'),
  note: z.string().trim().max(500).optional().default(''),
});

const listServiceRequestsQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  assignmentStatus: z.string().trim().optional().default(''),
  repairStatus: z.string().trim().optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const declineAssignmentSchema = z.object({
  reason: z
    .string({ required_error: 'Decline reason is required' })
    .trim()
    .min(5, 'Please provide a reason for declining this assignment')
    .max(500),
});

const inspectionSchema = z.object({
  inspectionDate: z.coerce.date({ required_error: 'Inspection date is required' }),
  diagnosis: z
    .string({ required_error: 'Diagnosis is required' })
    .trim()
    .min(5, 'Diagnosis must be at least 5 characters')
    .max(1000),
  productCondition: z
    .string({ required_error: 'Product condition is required' })
    .trim()
    .min(3, 'Product condition is required')
    .max(500),
  findings: z
    .string({ required_error: 'Findings are required' })
    .trim()
    .min(5, 'Inspection findings are required')
    .max(2000),
  supportingEvidenceIds: z.array(z.string().trim()).max(10).optional().default([]),
});

const REPAIR_UPDATE_ALLOWED_STATUSES = [
  SERVICE_REPAIR_STATUSES.INSPECTION_IN_PROGRESS,
  SERVICE_REPAIR_STATUSES.AWAITING_PARTS,
  SERVICE_REPAIR_STATUSES.REPAIR_IN_PROGRESS,
  SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED,
  SERVICE_REPAIR_STATUSES.REPLACEMENT_RECOMMENDED,
  SERVICE_REPAIR_STATUSES.UNABLE_TO_REPAIR,
];

const updateRepairStatusSchema = z.object({
  repairStatus: z.enum(REPAIR_UPDATE_ALLOWED_STATUSES, {
    errorMap: () => ({ message: 'Invalid service repair status' }),
  }),
  repairDetails: z.string().trim().max(2000).optional().default(''),
  partsUsed: z.array(z.string().trim().min(1)).optional().default([]),
  note: z.string().trim().max(1000).optional().default(''),
});

const finalReportSchema = z.object({
  resolutionType: z.enum(['Repaired', 'Replacement Recommended', 'Unable to Repair'], {
    errorMap: () => ({
      message: 'Resolution type must be Repaired, Replacement Recommended, or Unable to Repair',
    }),
  }),
  summary: z
    .string({ required_error: 'Service report summary is required' })
    .trim()
    .min(10, 'Final report summary must be at least 10 characters')
    .max(3000),
  partsUsed: z.array(z.string().trim().min(1)).optional().default([]),
  supportingEvidenceIds: z.array(z.string().trim()).max(10).optional().default([]),
});

module.exports = {
  assignServiceCenterSchema,
  listServiceRequestsQuerySchema,
  declineAssignmentSchema,
  inspectionSchema,
  updateRepairStatusSchema,
  finalReportSchema,
};
