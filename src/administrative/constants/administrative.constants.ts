export const GRACE_DAYS = 7;
export const ENTITLEMENT_TTL_MS = 60_000;
export const ENTITLEMENT_CACHE_MAX = 5000;
export const DASHBOARD_DUE_ITEMS = 10;
export const FOLDER_LIST_CAP = 200;
export const GIB = 1024n * 1024n * 1024n;
export const DAY_MS = 24 * 60 * 60 * 1000;

export const MANAGER_ROLES = ['owner', 'admin', 'sub_admin'];

export const TIER_LIMITS = {
  tier1: { storageGb: 4, staffLimit: 4, clientLimit: 30, branchLimit: 0 },
  tier2: { storageGb: 10, staffLimit: 10, clientLimit: 75, branchLimit: 2 },
  tier3: { storageGb: 25, staffLimit: 20, clientLimit: 200, branchLimit: 5 },
  premium: { storageGb: 50, staffLimit: 50, clientLimit: 400, branchLimit: 10 },
  enterprise: {
    storageGb: null,
    staffLimit: null,
    clientLimit: null,
    branchLimit: null,
  },
} as const;

export type AdministrativeTier = keyof typeof TIER_LIMITS;

export const PLAN_ID_RE =
  /^administrative_(tier1|tier2|tier3|premium|enterprise)_(3m|6m|12m)$/;

export const TASK_STATUSES = [
  'assigned',
  'in_progress',
  'submitted',
  'approved',
  'rejected',
] as const;

export const STORAGE_ACTIONS = [
  'replace_original',
  'store_as_new_version',
] as const;

export const MAX_STORED_FILE_URL_LENGTH = 14 * 1024 * 1024;

export const CLIENT_SELECT = {
  id: true,
  businessId: true,
  name: true,
  companyName: true,
  location: true,
  contactAddress: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
};