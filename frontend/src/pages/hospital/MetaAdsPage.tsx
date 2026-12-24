import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  Megaphone,
  Search,
  RefreshCw,
  PlusCircle,
  Eye,
  MousePointerClick,
  Users,
  IndianRupee,
  ShieldAlert,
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
  Drawer,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
} from "../../components/ui";
import { HospitalMarketingShell } from "../../components/hospital-marketing/HospitalMarketingShell";
import { MultiSeriesTrendChart } from "../../components/hospital-marketing/Charts";
import {
  type MetaAnalyticsResponse,
  type MetaCampaign,
  type MetaCampaignDetail,
  extractApiError,
  formatINR,
  formatRelativeOrDate,
  getDateRangePreset,
  hospitalMarketingApi,
} from "../../services/hospitalMarketingApi";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

export default function MetaAdsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canDemo = user?.role === "ADMIN" || user?.role === "MEDICAL_DIRECTOR";

  const initial = getDateRangePreset(30);
  const [startDate, setStartDate] = useState(initial.start_date);
  const [endDate, setEndDate] = useState(initial.end_date);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [campaigns, setCampaigns] = useState<MetaCampaign[]>([]);
  const [analytics, setAnalytics] = useState<MetaAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const [selectedDetail, setSelectedDetail] = useState<MetaCampaignDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [leadForm, setLeadForm] = useState({
    campaign_code: "",
    full_name: "",
    phone: "",
    email: "",
  });
  const [submittingLead, setSubmittingLead] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [campRes, anaRes] = await Promise.all([
        hospitalMarketingApi.getMetaCampaigns({
          start_date: startDate,
          end_date: endDate,
          search: search || undefined,
          status: statusFilter || undefined,
        }),
        hospitalMarketingApi.getMetaAnalytics({ start_date: startDate, end_date: endDate }),
      ]);
      setCampaigns(campRes.items || []);
      setAnalytics(anaRes);
    } catch (err: unknown) {
      setError(extractApiError(err, "Failed to load Meta Ads campaigns."));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, search, statusFilter]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  const openCampaignDetail = async (campaignId: number) => {
    setDetailLoading(true);
    try {
      const detail = await hospitalMarketingApi.getMetaCampaignDetail(campaignId, {
        start_date: startDate,
        end_date: endDate,
      });
      setSelectedDetail(detail);
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to load campaign detail"), "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSyncMeta = async () => {
    setSyncing(true);
    try {
      const res = await hospitalMarketingApi.syncProvider("meta_ads", false);
      showToast(res.sync_log?.summary || "Meta Ads synced (Demo)", "success");
      await loadData();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Meta Ads sync failed"), "error");
    } finally {
      setSyncing(false);
    }
  };

  const handleSimulateLead = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingLead(true);
    try {
      const res = await hospitalMarketingApi.triggerDemoEvent({
        event_type: "meta_lead",
        campaign_code: leadForm.campaign_code || undefined,
        full_name: leadForm.full_name || undefined,
        phone: leadForm.phone || undefined,
        email: leadForm.email || undefined,
      });
      showToast(res.message || "Simulated Meta lead form submitted", "success");
      setLeadModalOpen(false);
      setLeadForm({ campaign_code: "", full_name: "", phone: "", email: "" });
      await loadData();
      if (selectedDetail) {
        openCampaignDetail(selectedDetail.id);
      }
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to simulate Meta lead"), "error");
    } finally {
      setSubmittingLead(false);
    }
  };

  const totals = analytics?.totals;

  return (
    <DashboardLayout
      title="Meta Ads (Simulated)"
      subtitle="Aarogya Multispeciality Hospital — Demo ad account act_demo_9001001"
    >
      <HospitalMarketingShell onDataChanged={loadData} />

      <div className="mb-4 p-3 rounded-lg border border-border bg-surface flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-foreground-secondary">
          <ShieldAlert className="w-4 h-4 text-[#1877F2] shrink-0" />
          <span>
            <strong className="text-foreground">Demo / Sandbox Mode:</strong>{" "}
            Metrics and lead form webhooks are simulated locally. No external ads are published or budgets changed.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={syncing}
            onClick={handleSyncMeta}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Sync Meta Insights
          </Button>
          {canDemo && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setLeadModalOpen(true)}
              leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
            >
              Simulate Lead Form
            </Button>
          )}
        </div>
      </div>

      {/* Totals strip */}
      {totals && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 mb-6">
          <StatMini label="Spend" value={formatINR(totals.spend_inr)} icon={<IndianRupee className="w-3.5 h-3.5 text-[#1877F2]" />} />
          <StatMini label="Impressions" value={totals.impressions.toLocaleString("en-IN")} icon={<Eye className="w-3.5 h-3.5 text-primary" />} />
          <StatMini label="Reach" value={totals.reach.toLocaleString("en-IN")} />
          <StatMini label="Clicks" value={totals.clicks.toLocaleString("en-IN")} icon={<MousePointerClick className="w-3.5 h-3.5 text-primary" />} />
          <StatMini label="CTR" value={`${totals.ctr}%`} />
          <StatMini label="CPC" value={formatINR(totals.cpc)} />
          <StatMini label="CPM" value={formatINR(totals.cpm)} />
          <StatMini label="Form Leads" value={`${totals.leads} (${totals.unique_crm_leads} uniq)`} icon={<Users className="w-3.5 h-3.5 text-success" />} />
        </div>
      )}

      {/* Performance Chart */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Daily Meta Ads Performance</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Meta start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
            />
            <span className="text-xs text-foreground-secondary">to</span>
            <input
              type="date"
              aria-label="Meta end date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
            />
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-52" />
          ) : (
            <MultiSeriesTrendChart
              data={analytics?.daily || []}
              series={[
                { key: "clicks", label: "Clicks", color: "#1877F2" },
                { key: "leads", label: "Form Leads", color: "#15803D" },
              ]}
            />
          )}
        </CardContent>
      </Card>

      {/* Campaign List */}
      <Card>
        <CardHeader className="flex-wrap">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#1877F2]" />
            <CardTitle>Campaigns ({campaigns.length})</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-foreground-secondary absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search campaign or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 pl-8 pr-3 text-xs rounded-md border border-border bg-surface text-foreground w-56"
              />
            </div>
            <select
              aria-label="Campaign status filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
            >
              <option value="">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Paused">Paused</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {error ? (
            <div className="p-5">
              <ErrorState description={error} onRetry={loadData} />
            </div>
          ) : loading ? (
            <div className="p-5 space-y-2">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : campaigns.length === 0 ? (
            <div className="p-5">
              <EmptyState title="No campaigns match your filters" />
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/60 text-foreground-secondary border-b border-border">
                <tr>
                  <th className="py-3 px-4 font-medium">Campaign</th>
                  <th className="py-3 px-3 font-medium">Objective</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 px-3 font-medium text-right">Budget</th>
                  <th className="py-3 px-3 font-medium text-right">Spent</th>
                  <th className="py-3 px-3 font-medium text-right">Impr.</th>
                  <th className="py-3 px-3 font-medium text-right">Clicks (CTR)</th>
                  <th className="py-3 px-3 font-medium text-right">CPL</th>
                  <th className="py-3 px-3 font-medium text-right">CRM Leads</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-foreground">{c.name}</div>
                      <div className="font-mono text-[11px] text-foreground-secondary">
                        {c.campaign_code} • {c.start_date} → {c.end_date || "Ongoing"}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-foreground-secondary">{c.objective}</td>
                    <td className="py-3 px-3">
                      <Badge variant={c.status === "Active" ? "success" : "default"}>
                        {c.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {formatINR(c.budget_inr)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">
                      {formatINR(c.spend_inr)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {c.impressions.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {c.clicks.toLocaleString("en-IN")} ({c.ctr}%)
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {formatINR(c.cpl)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {c.crm_leads}{" "}
                      <span className="text-foreground-secondary">
                        ({c.conversion_rate ?? 0}% conv)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openCampaignDetail(c.id)}
                      >
                        Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Campaign Detail Drawer */}
      <Drawer
        open={Boolean(selectedDetail) || detailLoading}
        onClose={() => setSelectedDetail(null)}
        title={selectedDetail?.name || "Loading campaign..."}
        subtitle={
          selectedDetail
            ? `${selectedDetail.campaign_code} • ${selectedDetail.department || "Hospital"} • ${selectedDetail.lead_form_name || ""}`
            : undefined
        }
        widthClass="max-w-3xl"
      >
        {detailLoading || !selectedDetail ? (
          <div className="space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-48" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatMini label="Spend (Range)" value={formatINR(selectedDetail.spend_inr)} />
              <StatMini label="CTR / CPC" value={`${selectedDetail.ctr}% / ${formatINR(selectedDetail.cpc)}`} />
              <StatMini label="CPM / CPL" value={`${formatINR(selectedDetail.cpm)} / ${formatINR(selectedDetail.cpl)}`} />
              <StatMini label="CRM Leads / Conv." value={`${selectedDetail.crm_leads} / ${selectedDetail.converted}`} />
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground-secondary mb-2">
                Daily Spend & Lead Trend
              </h4>
              <MultiSeriesTrendChart
                data={selectedDetail.daily}
                height={180}
                series={[
                  { key: "clicks", label: "Clicks", color: "#1877F2" },
                  { key: "leads", label: "Leads", color: "#15803D" },
                ]}
              />
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground-secondary mb-2">
                Lead Form Submissions ({selectedDetail.lead_form_submissions.length})
              </h4>
              <div className="border border-border rounded-md divide-y divide-border max-h-56 overflow-y-auto">
                {selectedDetail.lead_form_submissions.map((s) => (
                  <div key={s.id} className="p-2.5 text-xs flex items-start justify-between gap-3">
                    <div>
                      <span className="font-medium text-foreground">{s.contact_name}</span>{" "}
                      <span className="font-mono text-[11px] text-foreground-secondary">
                        {s.lead_code}
                      </span>
                      <p className="text-foreground-secondary mt-0.5">{s.summary}</p>
                    </div>
                    <span className="font-mono text-[11px] text-foreground-secondary shrink-0">
                      {formatRelativeOrDate(s.recorded_at)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground-secondary mb-2">
                Attributed CRM Leads ({selectedDetail.leads.length})
              </h4>
              <div className="border border-border rounded-md divide-y divide-border max-h-56 overflow-y-auto">
                {selectedDetail.leads.map((l) => (
                  <div key={l.id} className="p-2.5 text-xs flex items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-foreground">{l.contact_name}</span>{" "}
                      <span className="font-mono text-[11px] text-foreground-secondary">
                        {l.phone}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="primary">{l.stage}</Badge>
                      <span className="text-[11px] text-foreground-secondary">
                        {l.assigned_to_name || "Unassigned"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Simulate Meta Lead Form Modal */}
      <Dialog
        open={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        title="Simulate Meta Lead Form Submission"
        description="Creates or matches a CRM lead in HOSP-001 with Meta campaign attribution (Demo / Sandbox)."
      >
        <form onSubmit={handleSimulateLead} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">
              Campaign (optional — random active if blank)
            </label>
            <select
              value={leadForm.campaign_code}
              onChange={(e) => setLeadForm({ ...leadForm, campaign_code: e.target.value })}
              className="w-full h-9 px-3 text-xs rounded-md border border-border bg-surface text-foreground"
            >
              <option value="">Auto-select active campaign</option>
              {campaigns.map((c) => (
                <option key={c.campaign_code} value={c.campaign_code}>
                  {c.name} ({c.campaign_code})
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Full Name (optional)"
            placeholder="Leave blank to generate synthetic name"
            value={leadForm.full_name}
            onChange={(e) => setLeadForm({ ...leadForm, full_name: e.target.value })}
          />
          <Input
            label="Synthetic Phone (optional — use existing to test deduplication)"
            placeholder="+91 90000 xxxxx"
            value={leadForm.phone}
            onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
          />
          <Input
            label="Email (optional)"
            placeholder="name@example.com"
            value={leadForm.email}
            onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setLeadModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={submittingLead}>
              Submit Simulated Lead
            </Button>
          </div>
        </form>
      </Dialog>
    </DashboardLayout>
  );
}

function StatMini({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
}) {
  return (
    <Card className="p-3">
      <div className="flex items-center justify-between text-[11px] text-foreground-secondary mb-1">
        <span className="truncate">{label}</span>
        {icon}
      </div>
      <div className="text-sm font-semibold font-mono tabular-nums text-foreground truncate">
        {value}
      </div>
    </Card>
  );
}
