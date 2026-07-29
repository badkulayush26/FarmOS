export const farmProfile = {
  productName: 'FarmOS',
  farmName: "Hukum's Farm",
  location: 'Koha, Sagar, Madhya Pradesh',
  shortLocation: 'Koha, Sagar',
  totalAcreage: 270,
  mappedAcreage: 197,
  mappedFields: 13,
  currentSeason: 'Kharif 2026',
  currentCrop: 'Soybean',
  winterCrops: ['Wheat', 'Chana', 'Masoor'],
};

export const fieldNames = [
  'Tala',
  'DP Wala',
  'Gulliya',
  'Chakola',
  'Bageecha',
  'Tarenta',
  'Saunta Malaiya',
  'Bheekam 1',
  'Bheekam 2',
  'Munje',
  'Tukdi 1',
  'Tukdi 2',
  'Bageecha 2',
];

export const machinery = [
  {
    name: 'Powertrac 60 HP',
    category: 'Tractor',
    status: 'Working',
    location: 'Tala',
    operator: 'Bheekam',
    metric: 'Primary field tractor',
  },
  {
    name: 'Massey Ferguson 45 HP',
    category: 'Tractor',
    status: 'Available',
    location: 'Main yard',
    operator: 'Vicky',
    metric: 'General operations',
  },
  {
    name: 'Powertrac Orchard 28 HP',
    category: 'Tractor',
    status: 'Available',
    location: 'Bageecha',
    operator: 'Unassigned',
    metric: 'Orchard tractor',
  },
  {
    name: 'Cultivators',
    category: 'Implement',
    status: '2 units',
    location: 'Implement shed',
    operator: 'Attach as needed',
    metric: 'Soil preparation',
  },
  {
    name: 'Rotavator',
    category: 'Implement',
    status: 'Available',
    location: 'Implement shed',
    operator: 'Attach as needed',
    metric: 'Seed bed preparation',
  },
  {
    name: 'Seed drills',
    category: 'Implement',
    status: '3 units',
    location: 'Implement shed',
    operator: 'Attach as needed',
    metric: '1 ridge furrow, 2 normal',
  },
  {
    name: 'Motors',
    category: 'Irrigation',
    status: '4-5 units',
    location: 'Wells and lines',
    operator: 'Bheekam',
    metric: '5 HP to 10 HP',
  },
  {
    name: 'Pump sprayer',
    category: 'Sprayer',
    status: 'Available',
    location: 'Chemical store',
    operator: 'Vicky',
    metric: 'Tractor sprayer is contractual',
  },
];

export const workers = [
  {
    name: 'Bheekam',
    role: 'Supervisor / Farm Manager',
    type: 'Permanent',
    status: 'Active',
    currentTask: 'Supervising daily operations',
  },
  {
    name: 'Vicky',
    role: 'Assistant Manager',
    type: 'Permanent',
    status: 'Active',
    currentTask: 'Physical work and updates',
  },
  {
    name: 'Contract Labour',
    role: 'Daily labour',
    type: 'Contract',
    status: '2-4 present daily',
    currentTask: 'Assigned by Bheekam/Vicky',
  },
];

export const navigationItems = [
  { label: 'Dashboard', icon: 'dashboard', href: '/' },
  { label: 'Operations', icon: 'assignment', href: '/operations' },
  { label: 'Fields', icon: 'map', href: '/fields' },
  { label: 'Resources', icon: 'agriculture', href: '/resources' },
  { label: 'Inventory', icon: 'warehouse', href: '/inventory' },
  { label: 'Finance', icon: 'account_balance_wallet', href: '/finance' },
  { label: 'Reports', icon: 'leaderboard', href: '/reports' },
  { label: 'Team', icon: 'group', href: '/team' },
  { label: 'Administration', icon: 'settings', href: '/settings' },
];

export const dashboardMetrics = [
  {
    label: 'Total Farm Area',
    value: farmProfile.totalAcreage.toString(),
    unit: 'Acres',
    icon: 'map',
    footer: farmProfile.location,
  },
  {
    label: 'Mapped Area',
    value: farmProfile.mappedAcreage.toString(),
    unit: 'Acres',
    progress: Math.round((farmProfile.mappedAcreage / farmProfile.totalAcreage) * 100),
  },
  {
    label: 'Fields',
    value: farmProfile.mappedFields.toString(),
    unit: 'Mapped',
    icon: 'grid_view',
    footer: 'From Google Earth KML',
  },
  {
    label: 'Workers Present',
    value: '2+',
    unit: 'Core team',
    avatars: true,
  },
  {
    label: 'Machinery',
    value: '3',
    unit: 'Tractors',
    icon: 'agriculture',
    footer: 'Plus implements and motors',
  },
];

export const activityTypes = [
  'Cultivation',
  'Sowing',
  'Spraying',
  'Irrigation',
  'Harvesting',
  'Repair',
  'Diesel Refill',
  'Inventory Movement',
  'Warehouse Receipt',
  'Warehouse Dispatch',
];
