// Mirrors supabase/migrations/20260805090000_farmos_baseline.sql.
// Keep these in sync when the schema changes.

export type MemberRole = 'owner' | 'manager' | 'supervisor' | 'worker' | 'viewer';
export type FieldStatus = 'cultivated' | 'fallow' | 'preparing' | 'harvested';
export type SeasonType = 'kharif' | 'rabi' | 'zaid' | 'perennial';
export type ResourceCategory =
  | 'tractor' | 'implement' | 'irrigation' | 'sprayer' | 'vehicle' | 'other';
export type ResourceStatus = 'available' | 'working' | 'maintenance' | 'broken';
export type WorkerType = 'permanent' | 'contract' | 'seasonal';
export type ActivityType =
  | 'cultivation' | 'sowing' | 'spraying' | 'irrigation' | 'harvesting'
  | 'fertilizing' | 'weeding' | 'repair' | 'diesel_refill' | 'transport' | 'other';
export type ActivityStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';
export type PriorityLevel = 'low' | 'normal' | 'high' | 'critical';
export type InventoryCategory =
  | 'seed' | 'fertilizer' | 'pesticide' | 'fuel' | 'produce' | 'spare_part' | 'other';
export type MovementType =
  | 'purchase' | 'consumption' | 'harvest_in' | 'sale' | 'adjustment' | 'wastage';
export type TransactionKind = 'expense' | 'revenue';
export type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'leave';

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  preferred_language: string;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
};

export type Farm = {
  id: string;
  organization_id: string;
  name: string;
  village: string | null;
  district: string | null;
  state: string | null;
  country: string;
  total_acres: number;
};

export type Season = {
  id: string;
  organization_id: string;
  name: string;
  season_type: SeasonType;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
};

export type Field = {
  id: string;
  organization_id: string;
  farm_id: string;
  name: string;
  code: string | null;
  area_acres: number;
  status: FieldStatus;
  soil_type: string | null;
  boundary_geojson: unknown | null;
  notes: string | null;
  created_at: string;
};

export type FieldSeason = {
  id: string;
  field_id: string;
  season_id: string;
  crop: string;
  variety: string | null;
  sown_on: string | null;
  harvested_on: string | null;
  expected_yield_quintal: number | null;
  actual_yield_quintal: number | null;
};

export type Worker = {
  id: string;
  organization_id: string;
  farm_id: string | null;
  user_id: string | null;
  name: string;
  role: string;
  worker_type: WorkerType;
  phone: string | null;
  daily_wage: number | null;
  is_active: boolean;
};

export type Resource = {
  id: string;
  organization_id: string;
  farm_id: string | null;
  name: string;
  category: ResourceCategory;
  status: ResourceStatus;
  location: string | null;
  operator_worker_id: string | null;
  unit_count: number;
  notes: string | null;
};

export type Attendance = {
  id: string;
  worker_id: string;
  work_date: string;
  status: AttendanceStatus;
  wage_paid: number | null;
  notes: string | null;
};

export type Activity = {
  id: string;
  organization_id: string;
  farm_id: string;
  field_id: string | null;
  season_id: string | null;
  title: string;
  activity_type: ActivityType;
  status: ActivityStatus;
  priority: PriorityLevel;
  planned_for: string | null;
  start_time: string | null;
  end_time: string | null;
  started_at: string | null;
  completed_at: string | null;
  supervisor_worker_id: string | null;
  notes: string | null;
  created_at: string;
};

export type InventoryItem = {
  id: string;
  organization_id: string;
  farm_id: string | null;
  name: string;
  category: InventoryCategory;
  unit: string;
  reorder_level: number | null;
  storage_location: string | null;
  warehouse_id: string | null;
};

export type InventoryMovement = {
  id: string;
  item_id: string;
  activity_id: string | null;
  movement_type: MovementType;
  quantity: number;
  unit_price: number | null;
  notes: string | null;
  created_at: string;
};

export type Transaction = {
  id: string;
  organization_id: string;
  farm_id: string | null;
  field_id: string | null;
  season_id: string | null;
  activity_id: string | null;
  kind: TransactionKind;
  category: string;
  amount: number;
  party: string | null;
  occurred_on: string;
  notes: string | null;
};

export type Budget = {
  id: string;
  season_id: string;
  category: string;
  planned_amount: number;
};

// ── Joined shapes returned by the queries in lib/queries.ts ──

export type ActivityWithRefs = Activity & {
  field: Pick<Field, 'id' | 'name'> | null;
  supervisor: Pick<Worker, 'id' | 'name'> | null;
  /** Machinery assigned to this job — drives the timeline's per-machine rows. */
  resources: Pick<Resource, 'id' | 'name' | 'category'>[];
};

export type WarehouseKind = 'godown' | 'silo' | 'tank' | 'open_yard' | 'cold_store';

export type Warehouse = {
  id: string;
  organization_id: string;
  farm_id: string | null;
  name: string;
  kind: WarehouseKind;
  capacity: number | null;
  capacity_unit: string;
  location: string | null;
  is_default: boolean;
};

export type StorageBin = {
  id: string;
  organization_id: string;
  warehouse_id: string;
  code: string;
  item_id: string | null;
  crop: string | null;
  quantity: number;
  capacity: number | null;
  unit: string;
  moisture_pct: number | null;
  notes: string | null;
  updated_at: string;
};

export type WarehouseWithBins = Warehouse & {
  bins: StorageBin[];
  /** Sum of bin quantities, for the fill gauge. */
  stored: number;
};

export type InventoryItemWithBalance = InventoryItem & {
  quantity: number;
};

export type FieldWithCrop = Field & {
  crop: string | null;
  variety: string | null;
  /** Quintals, from field_seasons. Null until the farmer records them. */
  expectedYield: number | null;
  actualYield: number | null;
};

/** Everything the shell needs to render for the signed-in user. */
export type Membership = {
  userId: string;
  organization: Organization;
  role: MemberRole;
  farm: Farm | null;
  activeSeason: Season | null;
};
