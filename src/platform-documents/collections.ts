/**
 * Platform-level (not per-business) document collections that used to live at
 * the top level of Firestore. Each row belongs to the user who created it:
 * users see and change only their own rows, platform admins see all of them.
 */
export const PLATFORM_COLLECTIONS = new Set<string>([
  'product_installation_requests',
  'installation_payments',
  'batch_operations',
]);

/** Fields only a platform admin may set. Ignored when anyone else writes them. */
export const ADMIN_ONLY_FIELDS: Record<string, readonly string[]> = {
  product_installation_requests: [
    'status',
    'statusUpdatedAt',
    'adminNotes',
    'assignedOfficerName',
    'assignedOfficerId',
    'evaluationDate',
    'receiptConfirmed',
    'paymentApprovedAt',
    'paymentApprovedBy',
  ],
  installation_payments: ['status', 'approvedAt', 'approvedBy'],
};

/** Values a user-created row starts with, whatever the user sent. */
export const CREATE_DEFAULTS: Record<string, Record<string, unknown>> = {
  product_installation_requests: { status: 'pending' },
  installation_payments: { status: 'pending' },
};
