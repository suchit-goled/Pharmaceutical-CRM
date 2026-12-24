import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Globe,
  RefreshCw,
  PlusCircle,
  ShieldCheck,
  Smartphone,
  MapPin,
  MousePointer,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  ErrorState,
  Input,
  Skeleton,
} from "../../components/ui";
import { HospitalMarketingShell } from "../../components/hospital-marketing/HospitalMarketingShell";
import {
  HorizontalBarBreakdown,
  MultiSeriesTrendChart,
} from "../../components/hospital-marketing/Charts";
import {
  type GA4AcquisitionResponse,
  type GA4OverviewResponse,
  type GA4PagesResponse,
  extractApiError,
  formatDurationSeconds,
  getDateRangePreset,
  hospitalMarketingApi,
} from "../../services/hospitalMarketingApi";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

const DEPARTMENTS = [
  "General Medicine",
  "Cardiology",
  "Orthopaedics",
  "Dental Care",
  "Obstetrics & Gynaecology",
  "Paediatrics",
  "Dermatology",
  "ENT",
  "Preventive Health Checkup",
];

export default function GoogleAnalyticsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canDemo = user?.role === "ADMIN" || user?.role === "MEDICAL_DIRECTOR";

  const initial = getDateRangePreset(30);
  const [startDate, setStartDate] = useState(initial.start_date);
  const [endDate, setEndDate] = useState(initial.end_date);

  const [overview, setOverview] = useState<GA4OverviewResponse | null>(null);
  const [acquisition, setAcquisition] = useState<GA4AcquisitionResponse | null>(null);
  const [pages, setPages] = useState<GA4PagesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const [webModalOpen, setWebModalOpen] = useState(false);
  const [webForm, setWebForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    channel: "Organic Search",
    form_type: "appointment_request",
    department: "Cardiology",
    message: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { start_date: startDate, end_date: endDate };
      const [ov, acq, pg] = await Promise.all([
        hospitalMarketingApi.getGA4Overview(params),
        hospitalMarketingApi.getGA4Acquisition(params),
        hospitalMarketingApi.getGA4Pages(params),
      ]);
      setOverview(ov);
      setAcquisition(acq);
      setPages(pg);
    } catch (err: unknown) {
      setError(extractApiError(err, "Failed to load Google Analytics 4 data."));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  const handleSyncGA4 = async () => {
    setSyncing(true);
    try {
      const res = await hospitalMarketingApi.syncProvider("google_analytics", false);
      showToast(res.sync_log?.summary || "GA4 demo report synchronised", "success");
      await loadData();
    } catch (err: unknown) {
      showToast(extractApiError(err, "GA4 sync failed"), "error");
    } finally {
      setSyncing(false);
    }
  };

  const handleSimulateWebsiteEnquiry = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await hospitalMarketingApi.triggerDemoEvent({
        event_type: "website_enquiry",
        full_name: webForm.full_name || undefined,
        phone: webForm.phone || undefined,
        email: webForm.email || undefined,
        channel: webForm.channel,
        form_type: webForm.form_type,
        department: webForm.department,
        message: webForm.message || undefined,
      });
      showToast(res.message || "Website enquiry ingested into CRM", "success");
      setWebModalOpen(false);
      setWebForm({
        full_name: "",
        phone: "",
        email: "",
        channel: "Organic Search",
        form_type: "appointment_request",
        department: "Cardiology",
        message: "",
      });
      await loadData();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to simulate website enquiry"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const totals = overview?.totals;

  return (
    <DashboardLayout
      title="Google Analytics 4 (Simulated)"
      subtitle="Aarogya Hospital Web Property G-DEMO001HOSP • aarogyahospital.example.com"
    >
      <HospitalMarketingShell onDataChanged={loadData} />

      {/* Privacy & Attribution Banner */}
      <div className="mb-4 p-3 rounded-lg border border-border bg-surface flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-foreground-secondary max-w-3xl">
          <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-foreground">
              Privacy-Preserving GA4 Demo Mode:
            </span>{" "}
            {overview?.privacy_note ||
              "GA4 stores aggregated, anonymous metrics only. Names, phone numbers, and medical conditions are never tracked in GA4; website enquiries use separate CRM form ingestion."}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={syncing}
            onClick={handleSyncGA4}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Sync GA4 Reports
          </Button>
          {canDemo && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setWebModalOpen(true)}
              leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
            >
              Simulate Website Enquiry
            </Button>
          )}
        </div>
      </div>

      {/* Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2 text-xs">
          <Badge variant="warning">Demo / Sandbox</Badge>
          <span className="font-mono text-foreground-secondary">Property: G-DEMO001HOSP</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="GA4 start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
          />
          <span className="text-xs text-foreground-secondary">to</span>
          <input
            type="date"
            aria-label="GA4 end date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
          />
        </div>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={loadData} />
      ) : loading || !totals ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <MetricTile label="Active Users" value={totals.active_users.toLocaleString("en-IN")} />
            <MetricTile label="New Users" value={totals.new_users.toLocaleString("en-IN")} />
            <MetricTile label="Sessions" value={totals.sessions.toLocaleString("en-IN")} />
            <MetricTile
              label="Engaged Sessions"
              value={`${totals.engaged_sessions.toLocaleString("en-IN")} (${totals.engagement_rate}%)`}
            />
            <MetricTile
              label="Avg Engagement Time"
              value={formatDurationSeconds(totals.avg_engagement_time_sec)}
            />
            <MetricTile label="Page Views" value={totals.page_views.toLocaleString("en-IN")} />
            <MetricTile label="Key Events Total" value={totals.key_events.toLocaleString("en-IN")} />
            <MetricTile
              label="Appointment Forms"
              value={totals.appointment_form_submissions.toLocaleString("en-IN")}
            />
            <MetricTile
              label="Contact Forms"
              value={totals.contact_form_submissions.toLocaleString("en-IN")}
            />
            <MetricTile
              label="Web Enquiry Conv. Rate"
              value={`${totals.form_conversion_rate}%`}
              hint={`${totals.website_enquiries_crm} CRM enquiries`}
            />
          </div>

          {/* Traffic Trend Chart */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Website Traffic & Key Events Trend</CardTitle>
                <p className="text-xs text-foreground-secondary mt-0.5">
                  Daily anonymous sessions and engaged sessions
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <MultiSeriesTrendChart
                data={overview.daily || []}
                series={[
                  { key: "sessions", label: "Sessions", color: "#D97706" },
                  { key: "engaged_sessions", label: "Engaged Sessions", color: "#0F766E" },
                  { key: "active_users", label: "Active Users", color: "#2563EB" },
                ]}
              />
            </CardContent>
          </Card>

          {/* Acquisition Source Table */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#D97706]" />
                <CardTitle>Traffic Acquisition Channels & CRM Form Attribution</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-foreground-secondary border-b border-border">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Channel</th>
                    <th className="py-2.5 px-3 font-medium">Source / Medium</th>
                    <th className="py-2.5 px-3 font-medium text-right">Sessions</th>
                    <th className="py-2.5 px-3 font-medium text-right">Engaged</th>
                    <th className="py-2.5 px-3 font-medium text-right">Eng. Rate</th>
                    <th className="py-2.5 px-3 font-medium text-right">Key Events</th>
                    <th className="py-2.5 px-3 font-medium text-right">CRM Enquiries</th>
                    <th className="py-2.5 px-4 font-medium text-right">CRM Conv.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(acquisition?.items || []).map((row) => (
                    <tr key={row.channel} className="hover:bg-muted/40">
                      <td className="py-2.5 px-4 font-semibold text-foreground">{row.channel}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-foreground-secondary">
                        {row.source_medium || "—"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {row.sessions.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {row.engaged_sessions.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {row.engagement_rate}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {row.key_events.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                        {row.crm_enquiries} ({row.conversion_rate}%)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {row.crm_converted}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Top Landing Pages + Devices + Geo + Key Events */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-6">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary" />
                  <CardTitle>Top Landing Pages</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/60 text-foreground-secondary border-b border-border">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Landing Page</th>
                      <th className="py-2.5 px-3 font-medium text-right">Sessions</th>
                      <th className="py-2.5 px-3 font-medium text-right">Eng. Rate</th>
                      <th className="py-2.5 px-4 font-medium text-right">Traffic Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(pages?.items || []).map((p) => (
                      <tr key={p.page} className="hover:bg-muted/40">
                        <td className="py-2.5 px-4 font-mono text-foreground">{p.page}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {p.sessions.toLocaleString("en-IN")}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {p.engagement_rate}%
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.share}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <div className="lg:col-span-6 space-y-5">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-primary" />
                    <CardTitle>Device Breakdown</CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <HorizontalBarBreakdown
                    items={(overview.devices || []).map((d) => ({
                      label: d.device.charAt(0).toUpperCase() + d.device.slice(1),
                      value: d.sessions,
                      secondary: `${d.share}%`,
                      color: d.device === "mobile" ? "#0F766E" : d.device === "desktop" ? "#2563EB" : "#D97706",
                    }))}
                  />
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-primary" />
                      <CardTitle>Approximate Geography</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <HorizontalBarBreakdown
                      items={(overview.geo || []).map((g) => ({
                        label: g.city,
                        value: g.sessions,
                        secondary: `${g.share}%`,
                      }))}
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <MousePointer className="w-4 h-4 text-[#D97706]" />
                      <CardTitle>Key Events</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {(overview.key_events || []).map((ke) => (
                      <div
                        key={ke.event}
                        className="flex items-center justify-between p-2.5 rounded border border-border bg-muted/30 text-xs"
                      >
                        <div>
                          <div className="font-medium text-foreground">{ke.label}</div>
                          <div className="font-mono text-[11px] text-foreground-secondary">
                            {ke.event}
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-sm text-foreground">
                          {ke.count.toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Simulate Website Enquiry Modal */}
      <Dialog
        open={webModalOpen}
        onClose={() => setWebModalOpen(false)}
        title="Simulate Website Enquiry Form Submission"
        description="Submits an enquiry through the CRM ingestion endpoint (separate from anonymous GA4 tracking)."
      >
        <form onSubmit={handleSimulateWebsiteEnquiry} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                Acquisition Channel
              </label>
              <select
                value={webForm.channel}
                onChange={(e) => setWebForm({ ...webForm, channel: e.target.value })}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
              >
                <option value="Organic Search">Organic Search</option>
                <option value="Paid Social">Paid Social</option>
                <option value="Paid Search">Paid Search</option>
                <option value="Direct">Direct</option>
                <option value="Referral">Referral</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground mb-1">
                Form Type
              </label>
              <select
                value={webForm.form_type}
                onChange={(e) => setWebForm({ ...webForm, form_type: e.target.value })}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
              >
                <option value="appointment_request">Appointment Request</option>
                <option value="contact_enquiry">Contact Enquiry</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">Department</label>
            <select
              value={webForm.department}
              onChange={(e) => setWebForm({ ...webForm, department: e.target.value })}
              className="w-full h-9 px-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Visitor Name (optional)"
            placeholder="Leave blank to generate synthetic visitor"
            value={webForm.full_name}
            onChange={(e) => setWebForm({ ...webForm, full_name: e.target.value })}
          />
          <Input
            label="Synthetic Phone (optional)"
            placeholder="+91 90000 xxxxx"
            value={webForm.phone}
            onChange={(e) => setWebForm({ ...webForm, phone: e.target.value })}
          />
          <Input
            label="Message (optional)"
            placeholder="Requesting an appointment slot..."
            value={webForm.message}
            onChange={(e) => setWebForm({ ...webForm, message: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setWebModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={submitting}>
              Submit Website Enquiry
            </Button>
          </div>
        </form>
      </Dialog>
    </DashboardLayout>
  );
}

function MetricTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-3.5">
      <div className="text-[11px] font-medium text-foreground-secondary truncate">{label}</div>
      <div className="text-base font-semibold font-mono tabular-nums text-foreground mt-1 truncate">
        {value}
      </div>
      {hint && <div className="text-[11px] text-foreground-secondary mt-0.5 truncate">{hint}</div>}
    </Card>
  );
}
