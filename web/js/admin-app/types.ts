export type AdminModuleId =
  | 'overview'
  | 'users'
  | 'generations'
  | 'providers'
  | 'finance'
  | 'plans'
  | 'studio'
  | 'moderation'
  | 'notifications'
  | 'support'
  | 'security'
  | 'system'
  | 'assets';

export interface AdminUserSession {
  id: string;
  name: string;
  email: string;
  role: string;
  credits: number;
  status: string;
  permissions?: string[];
}

export interface OverviewData {
  kpis: {
    total_users: number;
    active_users: number;
    suspended_users: number;
    active_24h: number;
    new_7d: number;
    new_30d: number;
    total_credits_balance: number;
    total_generations: number;
    image_generations: number;
    video_generations: number;
    audio_generations: number;
    failed_jobs: number;
    pending_jobs: number;
    error_rate: number;
    credits_consumed: number;
    total_transactions: number;
    revenue_usd: number;
    refunded_usd: number;
    storage_mb: number;
    db_tables: number;
    open_tickets: number;
    pending_reports: number;
  };
  providers: Array<{
    id: string;
    name: string;
    slug: string;
    provider_type: string;
    is_enabled: number | boolean;
    health_status: string;
    last_latency_ms: number | null;
    total_requests: number;
    total_errors: number;
    last_checked_at: string | null;
  }>;
  timeseries: Array<{
    date: string;
    generations: number;
    credits: number;
    failed: number;
    signups: number;
    revenue: number;
  }>;
  geo: Array<{
    country_code: string;
    country: string;
    users_count: number;
    lat: number | null;
    lng: number | null;
  }>;
  activity_feed: Array<{
    id: string;
    feed_type: string;
    sub_type: string;
    model: string | null;
    status: string;
    cost: number;
    created_at: string;
    actor_name: string | null;
    actor_email: string | null;
  }>;
  range: string;
  db_host: string;
  generated_at: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: string;
  credits: number;
  status: string;
  email_verified: boolean;
  subscription_tier: string;
  country: string | null;
  country_code: string | null;
  city: string | null;
  suspended_reason: string | null;
  last_active_at: string | null;
  created_at: string;
}

export interface GenerationRecord {
  id: string;
  user_id: string | null;
  user_name?: string | null;
  user_email?: string | null;
  type: string;
  provider_id: string | null;
  model: string | null;
  prompt: string | null;
  result_url: string | null;
  status: string;
  cost: number;
  latency_ms: number | null;
  error_message: string | null;
  is_featured: boolean;
  moderation_status: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface ProviderRecord {
  id: string;
  name: string;
  slug: string;
  provider_type: string;
  base_url: string;
  has_api_key: boolean;
  masked_api_key: string;
  auth_header: string;
  auth_prefix: string;
  health_check_path: string;
  models: string[];
  pricing: Record<string, number>;
  fallback_provider_id: string | null;
  priority: number;
  is_enabled: boolean;
  health_status: string;
  last_latency_ms: number | null;
  total_requests: number;
  total_errors: number;
  last_checked_at: string | null;
}

export interface ProviderModelRecord {
  id: string;
  provider_id: string;
  model_key: string;
  display_name: string;
  category: string;
  credit_cost: number;
  is_enabled: number | boolean;
}
