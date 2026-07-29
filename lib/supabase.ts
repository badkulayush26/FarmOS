import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Asset = {
  id: string;
  name: string;
  category: string;
  status: string;
  location: string;
  image_url: string;
  metric_label: string;
  metric_value: string;
  secondary_label: string;
  secondary_value: string;
};

export type Schedule = {
  id: string;
  asset_id: string;
  asset_name: string;
  asset_code: string;
  asset_icon: string;
  title: string;
  operator: string;
  location: string;
  priority: 'active' | 'critical' | 'scheduled' | 'admin';
  day_start: number;
  day_span: number;
};

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  tier: string;
  avatar_url: string | null;
};

export type Task = {
  id: string;
  title: string;
  scheduled_time: string;
  operator: string;
  status: 'in_progress' | 'pending' | 'completed';
  icon: string;
  icon_bg: string;
  icon_text: string;
  completed_at: string | null;
  sort_order: number;
};

export type ActivityItem = {
  id: string;
  message: string;
  message_bold: string;
  timestamp_label: string;
  dot_type: 'primary' | 'outline' | 'error';
  sort_order: number;
};

export type Alert = {
  id: string;
  type: 'alert' | 'maintenance';
  title: string;
  description: string;
  action_label: string | null;
  action_style: 'error' | 'secondary';
  icon: string;
  icon_color: string;
  extra_note: string | null;
  sort_order: number;
};

export type Field = {
  id: string;
  name: string;
  field_id_code: string;
  status: 'cultivated' | 'prep' | 'fallow';
  crop_type: string | null;
  area_acres: number;
  last_activity: string | null;
  last_activity_time: string | null;
  health_score: number;
  image_url: string | null;
  ndvi_image_url: string | null;
  moisture_sparkline: string | null;
  moisture_stroke: string;
  temperature: string | null;
  footer_icon: string;
  footer_text: string | null;
  card_badge_text: string | null;
  card_badge_style: 'active' | 'optimal' | 'irrigating' | 'fallow';
  crop_label: string | null;
  projected_yield: string | null;
  projected_yield_delta: string | null;
  expenses_ytd: string | null;
  expenses_note: string | null;
  supervisor: string | null;
  supervisor_initials: string | null;
  soil_type: string | null;
  total_area_hectares: string | null;
  last_irrigation: string | null;
  active_cycle_text: string | null;
  organic_certified: boolean;
  registered_year: string | null;
  sort_order: number;
};
