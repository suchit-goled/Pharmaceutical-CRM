import api from "./api";

export const DEFAULT_HOSPITAL_CODE = "HOSP-001";

export type LeadStage =
  | "New"
  | "Contacted"
  | "Qualified"
  | "Appointment Booked"
  | "Converted"
  | "Lost";

export const PIPELINE_STAGES: LeadStage[] = [
  "New",
  "Contacted",
  "Qualified",
  "Appointment Booked",
  "Converted",
  "Lost",
];

export interface HospitalInfo {
  id: string;
  hospital_code: string;
  name: string;
  location: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pin_code?: string | null;
  phone?: string | null;
  whatsapp_number?: string | null;
  email?: string | null;
  website_url?: string | null;
  integration_mode: string;
  departments: string[];
}

export interface StaffMember {
  id: number;
  full_name: string;
  role: string;
  email: string;
}

export interface DashboardKPIs {
  total_leads: number;
  new_leads: number;
  qualified_leads: number;
  converted_leads: number;
  lost_leads: number;
  ad_spend_inr: number;
  cost_per_lead_inr: number;
  meta_attributed_leads: number;
  website_sessions: number;
  website_form_submissions: number;
  website_conversion_rate: number;
  whatsapp_enquiries: number;
  unread_conversations: number;
  avg_first_response_seconds: number | null;
  appointments_booked: number;
  lead_conversion_rate: number;
}

export interface DashboardResponse {
  hospital: HospitalInfo;
  filters: { start_date: string; end_date: string; source: string | null };
  kpis: DashboardKPIs;
  stage_counts: Record<string, number>;
  trend: Array<{
    date: string;
    "Meta Ads": number;
    Website: number;
    WhatsApp: number;
    total: number;
  }>;
  channels: Array<{
    source: string;
    leads: number;
    qualified: number;
    appointments: number;
    converted: number;
    conversion_rate: number;
    interactions: number;
    spend_inr: number;
    cost_per_lead: number | null;
  }>;
  campaigns: Array<{
    id: number;
    campaign_code: string;
    name: string;
    status: string;
    spend_inr: number;
    impressions: number;
    clicks: number;
    platform_leads: number;
    crm_leads: number;
    converted: number;
    ctr: number;
    cpl: number;
    conversion_rate: number;
  }>;
  funnel: Array<{ stage: string; count: number; rate: number }>;
  recent_enquiries: Array<{
    event_id: number;
    lead_id: number;
    lead_code: string | null;
    contact_name: string | null;
    channel: string;
    event_type: string;
    is_original_source: boolean;
    summary: string | null;
    recorded_at: string | null;
    stage: string | null;
  }>;
  upcoming_follow_ups: Array<{
    id: number;
    lead_id: number;
    lead_code: string | null;
    contact_name: string | null;
    title: string;
    due_date: string;
    due_time: string;
    priority: string;
    assigned_to_name: string | null;
  }>;
  overdue_follow_ups: number;
  integrations: Array<{
    provider: string;
    display_name: string;
    sync_status: string;
    last_sync_at: string | null;
    integration_mode: string;
    last_error_message: string | null;
  }>;
  last_sync_at: string | null;
  can_trigger_demo_events?: boolean;
}

export interface HospitalLead {
  id: number;
  lead_code: string | null;
  hospital_id: string | null;
  contact_id: number | null;
  contact_name: string;
  phone: string | null;
  email: string | null;
  department: string | null;
  source: string;
  campaign_id: number | null;
  campaign_name: string | null;
  campaign_code: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  stage: LeadStage;
  lead_score: number;
  assigned_to_id: number | null;
  assigned_to_name: string | null;
  created_at: string | null;
  updated_at: string | null;
  last_interaction_at: string | null;
  follow_up_date: string | null;
  appointment_reference: string | null;
  conversation_id: number | null;
  notes: string | null;
}

export interface LeadDetail extends HospitalLead {
  source_events: Array<{
    id: number;
    external_event_id: string;
    source_channel: string;
    event_type: string;
    is_original_source: boolean;
    campaign_id: number | null;
    campaign_name: string | null;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
    enquiry_summary: string | null;
    recorded_at: string | null;
  }>;
  activities: Array<{
    id: number;
    activity_type: string;
    title: string;
    description: string | null;
    actor_name: string;
    metadata: Record<string, unknown> | null;
    created_at: string | null;
  }>;
  follow_ups: Array<{
    id: number;
    title: string;
    notes: string | null;
    due_date: string;
    due_time: string;
    priority: string;
    status: string;
    assigned_to_id: number | null;
    assigned_to_name: string | null;
    completed_at?: string | null;
  }>;
  appointments: Array<{
    id: number;
    appointment_ref: string;
    department: string;
    appointment_date: string;
    slot_time: string;
    visit_type: string;
    status: string;
    notes: string | null;
    created_at?: string | null;
  }>;
}

export interface MetaCampaign {
  id: number;
  campaign_code: string;
  platform: string;
  name: string;
  objective: string;
  department: string | null;
  status: string;
  budget_inr: number;
  daily_budget_inr: number;
  lifetime_spend_inr: number;
  start_date: string;
  end_date: string | null;
  lead_form_name: string | null;
  utm_campaign: string | null;
  spend_inr: number;
  impressions: number;
  reach: number;
  clicks: number;
  leads: number;
  ctr: number;
  cpc: number;
  cpm: number;
  cpl: number;
  crm_leads: number;
  converted: number;
  conversion_rate: number | null;
}

export interface MetaCampaignDetail extends Omit<MetaCampaign, "leads"> {
  leads_count?: number;
  daily: Array<{
    date: string;
    spend_inr: number;
    impressions: number;
    reach: number;
    clicks: number;
    leads: number;
    ctr: number;
    cpl: number;
  }>;
  leads: HospitalLead[];
  lead_form_submissions: Array<{
    id: number;
    external_event_id: string;
    lead_id: number;
    contact_name: string | null;
    lead_code: string | null;
    is_original_source: boolean;
    summary: string | null;
    recorded_at: string | null;
  }>;
}

export interface ConversationSummary {
  id: number;
  conversation_code: string;
  status: "open" | "closed";
  channel: string;
  contact_name: string | null;
  contact_phone: string | null;
  lead_id: number | null;
  lead_code: string | null;
  lead_stage: LeadStage | null;
  lead_source: string | null;
  assigned_to_id: number | null;
  assigned_to_name: string | null;
  unread_count: number;
  last_message_preview: string | null;
  last_message_at: string | null;
  first_response_seconds: number | null;
  created_at: string | null;
}

export interface ConversationMessage {
  id: number;
  external_message_id: string;
  direction: "inbound" | "outbound";
  sender_type: string;
  sender_name: string;
  body: string;
  delivery_status: string;
  ai_generated_draft: boolean;
  inquiry_category: string | null;
  sent_at: string | null;
}

export interface SuggestReplyResponse {
  category: string;
  is_urgent: boolean;
  escalate_to_human: boolean;
  escalation_notice: string | null;
  draft_text: string;
  generation_mode: "groq_ai" | "predefined_template" | "urgent_escalation_protocol";
  ai_available: boolean;
  label: string;
  requires_review: boolean;
  editable: boolean;
  knowledge_source: string;
  quick_templates: Array<{ category: string; label: string; text: string }>;
  disclaimer: string;
}

export interface IntegrationItem {
  id: number;
  provider: string;
  display_name: string;
  account_name: string;
  account_id: string;
  website_identifier: string | null;
  phone_identifier: string | null;
  integration_mode: string;
  is_simulated: boolean;
  sync_status: string;
  last_sync_at: string | null;
  last_error_message: string | null;
  campaign_count?: number;
  conversation_count?: number;
  days_of_data?: number;
  recent_syncs: SyncLogItem[];
}

export interface SyncLogItem {
  id: number;
  sync_code: string;
  provider: string;
  trigger_type: string;
  status: string;
  records_processed: number;
  summary: string;
  error_detail: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface GA4OverviewResponse {
  filters: { start_date: string; end_date: string };
  totals: {
    active_users: number;
    new_users: number;
    sessions: number;
    engaged_sessions: number;
    engagement_rate: number;
    avg_engagement_time_sec: number;
    page_views: number;
    appointment_form_submissions: number;
    contact_form_submissions: number;
    whatsapp_button_clicks: number;
    key_events: number;
    form_conversion_rate: number;
    website_enquiries_crm: number;
    new_crm_leads_from_website: number;
  };
  daily: Array<{
    date: string;
    active_users: number;
    new_users: number;
    sessions: number;
    engaged_sessions: number;
    page_views: number;
    form_submissions: number;
    whatsapp_button_clicks: number;
  }>;
  devices: Array<{ device: string; sessions: number; share: number }>;
  geo: Array<{ city: string; sessions: number; share: number }>;
  key_events: Array<{ event: string; label: string; count: number }>;
  privacy_note: string;
}

export interface GA4AcquisitionResponse {
  filters: { start_date: string; end_date: string };
  items: Array<{
    channel: string;
    source_medium: string | null;
    sessions: number;
    engaged_sessions: number;
    active_users: number;
    new_users: number;
    key_events: number;
    form_submissions: number;
    engagement_rate: number;
    conversion_rate: number;
    crm_enquiries: number;
    crm_new_leads: number;
    crm_converted: number;
  }>;
  daily: Array<Record<string, string | number>>;
}

export interface GA4PagesResponse {
  filters: { start_date: string; end_date: string };
  items: Array<{
    page: string;
    sessions: number;
    engaged_sessions: number;
    engagement_rate: number;
    share: number;
  }>;
}

export interface MetaAnalyticsResponse {
  totals: {
    spend_inr: number;
    impressions: number;
    reach: number;
    clicks: number;
    leads: number;
    ctr: number;
    cpc: number;
    cpm: number;
    cpl: number;
    unique_crm_leads: number;
  };
  daily: Array<Record<string, string | number>>;
  filters: { start_date: string; end_date: string };
}

export function extractApiError(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { detail?: string } } };
  return e?.response?.data?.detail || fallback;
}

export const hospitalMarketingApi = {
  listHospitals: async () => {
    const res = await api.get("/api/hospitals");
    return res.data;
  },
  listStaff: async (hospitalCode = DEFAULT_HOSPITAL_CODE): Promise<StaffMember[]> => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/staff`);
    return res.data.items || [];
  },
  getDashboard: async (
    params: { start_date?: string; end_date?: string; source?: string },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<DashboardResponse> => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/dashboard`, { params });
    return res.data;
  },
  getIntegrations: async (hospitalCode = DEFAULT_HOSPITAL_CODE) => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/integrations`);
    return res.data as {
      items: IntegrationItem[];
      recent_logs: SyncLogItem[];
      can_trigger_demo_events: boolean;
    };
  },
  syncProvider: async (
    provider: string,
    injectFailure = false,
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.post(`/api/hospitals/${hospitalCode}/integrations/${provider}/sync`, {
      inject_failure: injectFailure,
    });
    return res.data;
  },
  getMetaCampaigns: async (
    params: { start_date?: string; end_date?: string; search?: string; status?: string },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/meta/campaigns`, { params });
    return res.data as { items: MetaCampaign[]; total: number };
  },
  getMetaCampaignDetail: async (
    campaignId: number,
    params: { start_date?: string; end_date?: string },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<MetaCampaignDetail> => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/meta/campaigns/${campaignId}`, {
      params,
    });
    return res.data;
  },
  getMetaAnalytics: async (
    params: { start_date?: string; end_date?: string },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<MetaAnalyticsResponse> => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/meta/analytics`, { params });
    return res.data;
  },
  getGA4Overview: async (
    params: { start_date?: string; end_date?: string },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<GA4OverviewResponse> => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/analytics/overview`, { params });
    return res.data;
  },
  getGA4Acquisition: async (
    params: { start_date?: string; end_date?: string },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<GA4AcquisitionResponse> => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/analytics/acquisition`, { params });
    return res.data;
  },
  getGA4Pages: async (
    params: { start_date?: string; end_date?: string },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<GA4PagesResponse> => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/analytics/pages`, { params });
    return res.data;
  },
  getConversations: async (
    params: {
      search?: string;
      status?: string;
      unread_only?: boolean;
      assigned?: string;
      page?: number;
      page_size?: number;
    },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/conversations`, { params });
    return res.data as {
      items: ConversationSummary[];
      total: number;
      unread_conversations: number;
    };
  },
  getConversationDetail: async (
    conversationId: number,
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/conversations/${conversationId}`);
    return res.data as {
      conversation: ConversationSummary;
      contact: {
        id: number;
        full_name: string;
        phone: string;
        email: string | null;
        locality: string | null;
        preferred_language: string | null;
        whatsapp_id: string | null;
      } | null;
      lead: (LeadDetail & {
        follow_ups: LeadDetail["follow_ups"];
        appointments: LeadDetail["appointments"];
        source_events: LeadDetail["source_events"];
      }) | null;
      messages: ConversationMessage[];
    };
  },
  sendConversationMessage: async (
    conversationId: number,
    payload: { body: string; ai_generated?: boolean; approved?: boolean; category?: string | null },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.post(
      `/api/hospitals/${hospitalCode}/conversations/${conversationId}/messages`,
      payload
    );
    return res.data;
  },
  patchConversation: async (
    conversationId: number,
    payload: {
      mark_read?: boolean;
      status?: "open" | "closed";
      assigned_to_id?: number;
      unassign?: boolean;
      lead_stage?: LeadStage;
      internal_note?: string;
    },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.patch(
      `/api/hospitals/${hospitalCode}/conversations/${conversationId}`,
      payload
    );
    return res.data;
  },
  suggestReply: async (
    conversationId: number,
    instruction?: string,
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<SuggestReplyResponse> => {
    const res = await api.post(
      `/api/hospitals/${hospitalCode}/conversations/${conversationId}/suggest-reply`,
      { instruction: instruction || null }
    );
    return res.data;
  },
  getLeads: async (
    params: {
      search?: string;
      stage?: string;
      source?: string;
      campaign_id?: number;
      assigned_to_id?: number;
      page?: number;
      page_size?: number;
    },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/leads`, { params });
    return res.data as {
      items: HospitalLead[];
      total: number;
      stage_counts: Record<string, number>;
      stages: LeadStage[];
      sources: string[];
    };
  },
  getLeadDetail: async (
    leadId: number,
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<LeadDetail> => {
    const res = await api.get(`/api/hospitals/${hospitalCode}/leads/${leadId}`);
    return res.data;
  },
  patchLead: async (
    leadId: number,
    payload: {
      stage?: LeadStage;
      assigned_to_id?: number;
      unassign?: boolean;
      note?: string;
      reason?: string;
    },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ): Promise<LeadDetail> => {
    const res = await api.patch(`/api/hospitals/${hospitalCode}/leads/${leadId}`, payload);
    return res.data;
  },
  createFollowUp: async (
    leadId: number,
    payload: {
      title: string;
      due_date: string;
      due_time?: string;
      notes?: string;
      priority?: string;
      assigned_to_id?: number;
    },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.post(
      `/api/hospitals/${hospitalCode}/leads/${leadId}/follow-ups`,
      payload
    );
    return res.data;
  },
  patchFollowUp: async (
    leadId: number,
    followUpId: number,
    status: "Pending" | "Completed" | "Cancelled",
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.patch(
      `/api/hospitals/${hospitalCode}/leads/${leadId}/follow-ups/${followUpId}`,
      { status }
    );
    return res.data;
  },
  createAppointment: async (
    leadId: number,
    payload: {
      department: string;
      appointment_date: string;
      slot_time: string;
      visit_type?: string;
      status?: string;
      notes?: string;
    },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.post(
      `/api/hospitals/${hospitalCode}/leads/${leadId}/appointments`,
      payload
    );
    return res.data;
  },
  triggerDemoEvent: async (
    payload: {
      event_type:
        | "meta_lead"
        | "website_enquiry"
        | "whatsapp_message"
        | "sync_all"
        | "sync_failure"
        | "retry_sync";
      provider?: string;
      campaign_code?: string;
      full_name?: string;
      phone?: string;
      email?: string;
      department?: string;
      channel?: string;
      form_type?: string;
      message?: string;
    },
    hospitalCode = DEFAULT_HOSPITAL_CODE
  ) => {
    const res = await api.post(`/api/hospitals/${hospitalCode}/demo/events`, payload);
    return res.data;
  },
};

export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);
}

export function formatDurationSeconds(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "—";
  if (sec < 60) return `${Math.round(sec)}s`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatRelativeOrDate(isoStr: string | null | undefined): string {
  if (!isoStr) return "Never";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getDefaultTomorrowDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function getDateRangePreset(days: number): { start_date: string; end_date: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { start_date: fmt(start), end_date: fmt(end) };
}
