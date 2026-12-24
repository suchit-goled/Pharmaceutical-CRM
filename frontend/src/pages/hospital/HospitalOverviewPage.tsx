import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  UserPlus,
  CheckCircle2,
  Award,
  IndianRupee,
  Globe,
  MessageSquare,
  Clock,
  CalendarCheck,
  TrendingUp,
  RefreshCw,
  ArrowRight,
  Phone,
  MapPin,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../../components/ui";
import { HospitalMarketingShell } from "../../components/hospital-marketing/HospitalMarketingShell";
import {
  HorizontalBarBreakdown,
  MultiSeriesTrendChart,
} from "../../components/hospital-marketing/Charts";
import {
  type DashboardResponse,
  extractApiError,
  formatDurationSeconds,
  formatINR,
  formatRelativeOrDate,
  getDateRangePreset,
  hospitalMarketingApi,
} from "../../services/hospitalMarketingApi";
import hospitalPhoto from "../../assets/images/healthcare/aarogya-hospital.jpg";

export default function HospitalOverviewPage() {
  const navigate = useNavigate();
  const [daysPreset, setDaysPreset] = useState<number>(30);
  const [customStart, setCustomStart] = useState<string>(getDateRangePreset(30).start_date);
  const [customEnd, setCustomEnd] = useState<string>(getDateRangePreset(30).end_date);
  const [sourceFilter, setSourceFilter] = useState<string>("");
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await hospitalMarketingApi.getDashboard({
        start_date: customStart,
        end_date: customEnd,
        source: sourceFilter || undefined,
      });
      setData(res);
    } catch (err: unknown) {
      setError(extractApiError(err, "Failed to load hospital marketing overview."));
    } finally {
      setLoading(false);
    }
  }, [customStart, customEnd, sourceFilter]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadDashboard]);

  const applyPreset = (days: number) => {
    setDaysPreset(days);
    const range = getDateRangePreset(days);
    setCustomStart(range.start_date);
    setCustomEnd(range.end_date);
  };

  const kpis = data?.kpis;

  return (
    <DashboardLayout
      title="Hospital Marketing & Lead Overview"
      subtitle="Unified acquisition analytics, Meta Ads, GA4 traffic, WhatsApp enquiries & CRM pipeline"
    >
      <HospitalMarketingShell onDataChanged={loadDashboard} />

      {/* Hospital Profile Banner & Filters */}
      <Card className="mb-6 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-4 relative min-h-[170px] bg-muted">
            <img
              src={hospitalPhoto}
              alt="Aarogya Multispeciality Hospital Bengaluru"
              className="w-full h-full object-cover max-h-[220px]"
            />
            <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface/95 border border-border text-xs font-medium text-foreground shadow-sm">
              <span className="font-mono text-primary font-semibold">HOSP-001</span>
              <span>•</span>
              <span>Demo / Sandbox</span>
            </div>
          </div>

          <div className="lg:col-span-8 p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  {data?.hospital.name || "Aarogya Multispeciality Hospital"}
                </h2>
                <p className="text-xs text-foreground-secondary flex flex-wrap items-center gap-3 mt-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    {data?.hospital.address || "No. 18, Outer Ring Road, Bellandur, Bengaluru 560103"}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="w-3.5 h-3.5 text-primary" />
                    {data?.hospital.phone || "+91 80 4000 1000"}
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-wider text-foreground-secondary">
                  Last Simulated Sync
                </p>
                <p className="text-xs font-mono font-medium text-foreground mt-0.5">
                  {formatRelativeOrDate(data?.last_sync_at)}
                </p>
              </div>
            </div>

            {/* Integration Status Strip */}
            <div className="flex flex-wrap items-center gap-2">
              {(data?.integrations || []).map((integ) => (
                <div
                  key={integ.provider}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-border bg-muted/40 text-xs"
                >
                  <span className="font-medium text-foreground">{integ.display_name}</span>
                  <Badge
                    variant={integ.sync_status === "Failed" ? "error" : "success"}
                    dot
                  >
                    {integ.sync_status} (Demo)
                  </Badge>
                </div>
              ))}
            </div>

            {/* Date Range & Source Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
              <div className="flex flex-wrap items-center gap-1.5">
                {[7, 14, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => applyPreset(d)}
                    className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                      daysPreset === d
                        ? "bg-primary text-white dark:text-[#0B1413] border-primary"
                        : "bg-surface text-foreground-secondary border-border hover:bg-muted"
                    }`}
                  >
                    Last {d}d
                  </button>
                ))}
                <input
                  type="date"
                  aria-label="Start date"
                  value={customStart}
                  onChange={(e) => {
                    setDaysPreset(0);
                    setCustomStart(e.target.value);
                  }}
                  className="h-7 px-2 text-xs rounded border border-border bg-surface text-foreground font-mono"
                />
                <span className="text-xs text-foreground-secondary">to</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={customEnd}
                  onChange={(e) => {
                    setDaysPreset(0);
                    setCustomEnd(e.target.value);
                  }}
                  className="h-7 px-2 text-xs rounded border border-border bg-surface text-foreground font-mono"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter by acquisition source"
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className="h-8 px-2.5 text-xs rounded border border-border bg-surface text-foreground"
                >
                  <option value="">All Sources</option>
                  <option value="Meta Ads">Meta Ads</option>
                  <option value="Website">Website</option>
                  <option value="WhatsApp">WhatsApp</option>
                </select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadDashboard}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Refresh
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {error ? (
        <ErrorState description={error} onRetry={loadDashboard} />
      ) : loading || !kpis ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {Array.from({ length: 10 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Bento Grid (all computed from stored records) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            <KpiCard
              icon={<Users className="w-4 h-4 text-primary" />}
              label="Total Unique Leads"
              value={kpis.total_leads.toLocaleString("en-IN")}
              hint={`${kpis.lead_conversion_rate}% lead conv.`}
            />
            <KpiCard
              icon={<UserPlus className="w-4 h-4 text-info" />}
              label="New Leads"
              value={kpis.new_leads.toLocaleString("en-IN")}
              hint="Awaiting first outreach"
            />
            <KpiCard
              icon={<CheckCircle2 className="w-4 h-4 text-primary" />}
              label="Qualified Leads"
              value={kpis.qualified_leads.toLocaleString("en-IN")}
              hint="Qualified + Booked + Conv."
            />
            <KpiCard
              icon={<Award className="w-4 h-4 text-success" />}
              label="Converted Leads"
              value={kpis.converted_leads.toLocaleString("en-IN")}
              hint={`${kpis.lead_conversion_rate}% overall rate`}
            />
            <KpiCard
              icon={<IndianRupee className="w-4 h-4 text-[#1877F2]" />}
              label="Total Ad Spend"
              value={formatINR(kpis.ad_spend_inr)}
              hint={`CPL ${formatINR(kpis.cost_per_lead_inr)}`}
            />
            <KpiCard
              icon={<TrendingUp className="w-4 h-4 text-[#1877F2]" />}
              label="Cost Per Lead"
              value={formatINR(kpis.cost_per_lead_inr)}
              hint={`${kpis.meta_attributed_leads} Meta unique`}
            />
            <KpiCard
              icon={<Globe className="w-4 h-4 text-[#D97706]" />}
              label="Website Sessions"
              value={kpis.website_sessions.toLocaleString("en-IN")}
              hint={`${kpis.website_conversion_rate}% form conv.`}
            />
            <KpiCard
              icon={<Globe className="w-4 h-4 text-[#D97706]" />}
              label="Web Conv. Rate"
              value={`${kpis.website_conversion_rate}%`}
              hint={`${kpis.website_form_submissions} CRM forms`}
            />
            <KpiCard
              icon={<MessageSquare className="w-4 h-4 text-[#16A34A]" />}
              label="WhatsApp Enquiries"
              value={kpis.whatsapp_enquiries.toLocaleString("en-IN")}
              hint={`${kpis.unread_conversations} unread threads`}
            />
            <KpiCard
              icon={<MessageSquare className="w-4 h-4 text-warning" />}
              label="Unread Threads"
              value={kpis.unread_conversations.toLocaleString("en-IN")}
              hint="Open WhatsApp inbox"
            />
            <KpiCard
              icon={<Clock className="w-4 h-4 text-primary" />}
              label="Avg First Response"
              value={formatDurationSeconds(kpis.avg_first_response_seconds)}
              hint="WhatsApp inbound → reply"
            />
            <KpiCard
              icon={<CalendarCheck className="w-4 h-4 text-success" />}
              label="Appointments Booked"
              value={kpis.appointments_booked.toLocaleString("en-IN")}
              hint="Non-cancelled bookings"
            />
            <KpiCard
              icon={<Award className="w-4 h-4 text-primary" />}
              label="Lead Conv. Rate"
              value={`${kpis.lead_conversion_rate}%`}
              hint="Converted ÷ unique leads"
            />
          </div>

          {/* Trend Chart + Lead Conversion Funnel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-8">
              <CardHeader>
                <div>
                  <CardTitle>Daily Lead Acquisition Trend</CardTitle>
                  <p className="text-xs text-foreground-secondary mt-0.5">
                    Unique CRM leads by original acquisition source
                  </p>
                </div>
              </CardHeader>
              <CardContent>
                <MultiSeriesTrendChart
                  data={data.trend}
                  series={[
                    { key: "Meta Ads", label: "Meta Ads", color: "#1877F2" },
                    { key: "Website", label: "Website", color: "#D97706" },
                    { key: "WhatsApp", label: "WhatsApp", color: "#16A34A" },
                  ]}
                />
              </CardContent>
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>Lead Conversion Funnel</CardTitle>
                  <p className="text-xs text-foreground-secondary mt-0.5">
                    Current pipeline progression ({kpis.lost_leads} lost)
                  </p>
                </div>
              </CardHeader>
              <CardContent>
                <HorizontalBarBreakdown
                  items={data.funnel.map((f, idx) => ({
                    label: f.stage,
                    value: f.count,
                    secondary: `${f.rate}%`,
                    color:
                      idx === 4
                        ? "#15803D"
                        : idx === 3
                        ? "#0284C7"
                        : "var(--color-primary)",
                  }))}
                  maxOverride={Math.max(1, data.funnel[0]?.count || 1)}
                />
              </CardContent>
            </Card>
          </div>

          {/* Channel Performance & Campaign Performance */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <Card className="xl:col-span-5">
              <CardHeader>
                <CardTitle>Channel Performance Comparison</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/60 text-foreground-secondary border-b border-border">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Channel</th>
                      <th className="py-2.5 px-3 font-medium text-right">Leads</th>
                      <th className="py-2.5 px-3 font-medium text-right">Touches</th>
                      <th className="py-2.5 px-3 font-medium text-right">Appts</th>
                      <th className="py-2.5 px-3 font-medium text-right">Conv.</th>
                      <th className="py-2.5 px-4 font-medium text-right">CPL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.channels.map((ch) => (
                      <tr key={ch.source} className="hover:bg-muted/40">
                        <td className="py-2.5 px-4 font-medium text-foreground">{ch.source}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{ch.leads}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-foreground-secondary">
                          {ch.interactions}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{ch.appointments}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {ch.converted} ({ch.conversion_rate}%)
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {ch.cost_per_lead !== null ? formatINR(ch.cost_per_lead) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card className="xl:col-span-7">
              <CardHeader>
                <CardTitle>Meta Ads Campaign Performance</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/leads/meta-ads")}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Open Meta Ads
                </Button>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/60 text-foreground-secondary border-b border-border">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Campaign</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium text-right">Spend</th>
                      <th className="py-2.5 px-3 font-medium text-right">CTR</th>
                      <th className="py-2.5 px-3 font-medium text-right">CRM Leads</th>
                      <th className="py-2.5 px-4 font-medium text-right">Conv.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.campaigns.map((c) => (
                      <tr key={c.id} className="hover:bg-muted/40">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-foreground">{c.name}</div>
                          <div className="font-mono text-[11px] text-foreground-secondary">
                            {c.campaign_code}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant={c.status === "Active" ? "success" : "default"}>
                            {c.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatINR(c.spend_inr)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{c.ctr}%</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{c.crm_leads}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {c.converted} ({c.conversion_rate}%)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>

          {/* Recent Enquiries + Upcoming Follow-ups */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle>Recent Multi-Channel Enquiries</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/leads")}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Open Pipeline
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.recent_enquiries.length === 0 ? (
                  <EmptyState title="No enquiries in range" />
                ) : (
                  data.recent_enquiries.map((ev) => (
                    <div
                      key={ev.event_id}
                      className="flex items-start justify-between gap-3 p-3 rounded-md border border-border bg-muted/20 hover:bg-muted/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {ev.contact_name}
                          </span>
                          {ev.lead_code && (
                            <span className="font-mono text-[11px] text-foreground-secondary">
                              {ev.lead_code}
                            </span>
                          )}
                          <Badge variant="primary">{ev.channel}</Badge>
                          {!ev.is_original_source && (
                            <Badge variant="info">Repeat Touch</Badge>
                          )}
                        </div>
                        <p className="text-xs text-foreground-secondary mt-1 line-clamp-2">
                          {ev.summary || ev.event_type}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <Badge variant="default">{ev.stage || "New"}</Badge>
                        <p className="text-[11px] font-mono text-foreground-secondary mt-1">
                          {formatRelativeOrDate(ev.recorded_at)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CardTitle>Upcoming Follow-ups</CardTitle>
                  {data.overdue_follow_ups > 0 && (
                    <Badge variant="warning">{data.overdue_follow_ups} overdue</Badge>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate("/leads")}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Manage in Pipeline
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.upcoming_follow_ups.length === 0 ? (
                  <EmptyState title="No upcoming follow-ups scheduled" />
                ) : (
                  data.upcoming_follow_ups.map((fu) => (
                    <div
                      key={fu.id}
                      className="flex items-start justify-between gap-3 p-3 rounded-md border border-border bg-muted/20"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {fu.contact_name}
                          </span>
                          <span className="font-mono text-[11px] text-foreground-secondary">
                            {fu.lead_code}
                          </span>
                          <Badge variant={fu.priority === "High" ? "error" : "default"}>
                            {fu.priority}
                          </Badge>
                        </div>
                        <p className="text-xs text-foreground-secondary mt-1">{fu.title}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-mono font-medium text-foreground">
                          {fu.due_date} • {fu.due_time}
                        </p>
                        <p className="text-[11px] text-foreground-secondary mt-0.5">
                          {fu.assigned_to_name || "Unassigned"}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

function KpiCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Card className="p-3.5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-medium text-foreground-secondary truncate">
          {label}
        </span>
        {icon}
      </div>
      <div className="text-lg font-semibold text-foreground font-mono tabular-nums truncate">
        {value}
      </div>
      <p className="text-[11px] text-foreground-secondary mt-1 truncate">{hint}</p>
    </Card>
  );
}
