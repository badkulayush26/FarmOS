import type {
  ActivityStatus, ActivityType, FieldStatus, InventoryCategory, MemberRole,
  MovementType, PriorityLevel, ResourceCategory, ResourceStatus, SeasonType,
  WorkerType,
} from '@/lib/types';

export const navigationItems = [
  { label: 'Dashboard', icon: 'dashboard', href: '/' },
  { label: 'Operations', icon: 'assignment', href: '/planner' },
  { label: 'Fields', icon: 'map', href: '/fields' },
  { label: 'Harvest', icon: 'agriculture', href: '/harvest' },
  { label: 'Machinery', icon: 'agriculture', href: '/resources' },
  { label: 'Inventory', icon: 'warehouse', href: '/inventory' },
  { label: 'Money', icon: 'account_balance_wallet', href: '/finance' },
  { label: 'Reports', icon: 'leaderboard', href: '/reports' },
  { label: 'Ask FarmOS', icon: 'chat', href: '/ask' },
  { label: 'Workers', icon: 'group', href: '/team' },
  { label: 'Rewards', icon: 'redeem', href: '/rewards' },
  { label: 'Sponsored offers', icon: 'local_offer', href: '/offers' },
  { label: 'Farm workspaces', icon: 'switch_account', href: '/workspaces' },
  { label: 'Settings', icon: 'settings', href: '/settings' },
];

/*
  Enum labels live here so the DB keeps machine-safe values while the UI
  shows plain words. When Hindi is added, this is the only file that needs
  a second column.
*/

export const activityTypeLabels: Record<ActivityType, string> = {
  cultivation: 'Cultivation',
  sowing: 'Sowing',
  spraying: 'Spraying',
  irrigation: 'Irrigation',
  harvesting: 'Harvesting',
  fertilizing: 'Fertilizing',
  weeding: 'Weeding',
  repair: 'Repair',
  diesel_refill: 'Diesel Refill',
  transport: 'Transport',
  other: 'Other',
};

export const activityStatusLabels: Record<ActivityStatus, string> = {
  planned: 'Planned',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const fieldStatusLabels: Record<FieldStatus, string> = {
  cultivated: 'Cultivated',
  fallow: 'Fallow',
  preparing: 'Preparing',
  harvested: 'Harvested',
};

export const resourceCategoryLabels: Record<ResourceCategory, string> = {
  tractor: 'Tractor',
  implement: 'Implement',
  irrigation: 'Irrigation',
  sprayer: 'Sprayer',
  vehicle: 'Vehicle',
  other: 'Other',
};

export const resourceStatusLabels: Record<ResourceStatus, string> = {
  available: 'Available',
  working: 'Working',
  maintenance: 'Maintenance',
  broken: 'Broken',
};

export const workerTypeLabels: Record<WorkerType, string> = {
  permanent: 'Permanent',
  contract: 'Contract',
  seasonal: 'Seasonal',
};

export const inventoryCategoryLabels: Record<InventoryCategory, string> = {
  seed: 'Seed',
  fertilizer: 'Fertilizer',
  pesticide: 'Pesticide',
  fuel: 'Fuel',
  produce: 'Produce',
  spare_part: 'Spare Part',
  other: 'Other',
};

export const movementTypeLabels: Record<MovementType, string> = {
  purchase: 'Purchased',
  consumption: 'Used',
  harvest_in: 'Harvest In',
  sale: 'Sold',
  adjustment: 'Adjusted',
  wastage: 'Wastage',
};

export const priorityLabels: Record<PriorityLevel, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  critical: 'Critical',
};

export const seasonTypeLabels: Record<SeasonType, string> = {
  kharif: 'Kharif (monsoon)',
  rabi: 'Rabi (winter)',
  zaid: 'Zaid (summer)',
  perennial: 'Perennial',
};

export const roleLabels: Record<MemberRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  supervisor: 'Supervisor',
  worker: 'Worker',
  viewer: 'Viewer',
};

export const roleDescriptions: Record<MemberRole, string> = {
  owner: 'Full control, including money and members',
  manager: 'Everything except removing the owner',
  supervisor: 'Day-to-day work, stock, attendance and job costs',
  worker: 'Can see work and update their own tasks',
  viewer: 'Can only look, cannot change anything',
};

/** Expense heads a smallholding actually uses, in the order they occur. */
export const expenseCategories = [
  'Seed',
  'Fertilizer',
  'Pesticide',
  'Diesel & Fuel',
  'Labour',
  'Machinery Rent',
  'Repairs',
  'Irrigation & Power',
  'Transport',
  'Other',
];

export const revenueCategories = [
  'Crop Sale',
  'Machinery Rent Received',
  'Subsidy',
  'Other Income',
];

export const commonCrops = [
  'Soybean', 'Wheat', 'Chana (Gram)', 'Masoor (Lentil)', 'Paddy (Rice)',
  'Maize', 'Mustard', 'Cotton', 'Sugarcane', 'Groundnut', 'Tur (Arhar)',
  'Vegetables', 'Fodder',
];

export const commonUnits = ['kg', 'quintal', 'litre', 'bag', 'piece', 'gram'];

/** Rupee formatting the way it is read in India: ₹1,20,000 not ₹120,000. */
export function formatINR(amount: number, compact = false): string {
  if (compact) {
    if (Math.abs(amount) >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
    if (Math.abs(amount) >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
    if (Math.abs(amount) >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatNumber(value: number, digits = 1): string {
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: digits,
  }).format(value);
}
