import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Kanban,
  List,
  Search,
  RefreshCw,
  MessageSquare,
  CalendarCheck,
  Clock,
  CheckCircle2,
  User,
  GitBranch,
  StickyNote,
  CalendarPlus,
  ListTodo,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../../components/ui";
import { HospitalMarketingShell } from "../../components/hospital-marketing/HospitalMarketingShell";
import {
  type HospitalLead,
  type LeadDetail,
  type LeadStage,
  type MetaCampaign,
  PIPELINE_STAGES,
  type StaffMember,
  extractApiError,
  formatRelativeOrDate,
  getDefaultTomorrowDate,
  hospitalMarketingApi,
} from "../../services/hospitalMarketingApi";
import { useToast } from "../../context/ToastContext";

const STAGE_BORDER: Record<LeadStage, string> = {
  New: "border-t-blue-500",
  Contacted: "border-t-amber-500",
  Qualified: "border-t-primary",
  "Appointment Booked": "border-t-sky-500",
  Converted: "border-t-emerald-600",
  Lost: "border-t-slate-400",
};

const STAGE_BADGE: Record<LeadStage, "info" | "warning" | "primary" | "success" | "default"> = {
  New: "info",
  Contacted: "warning",
  Qualified: "primary",
  "Appointment Booked": "info",
  Converted: "success",
  Lost: "default",
};

export default function HospitalLeadPipelinePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");

  const [leads, setLeads] = useState<HospitalLead[]>([]);
  const [stageCounts, setStageCounts] = useState<Record<string, number>>({});
  const [campaigns, setCampaigns] = useState<MetaCampaign[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [draggedLead, setDraggedLead] = useState<HospitalLead | null>(null);
  const [dragOverStage, setDragOverStage] = useState<LeadStage | null>(null);

  // Detail Drawer
  const [selectedLead, setSelectedLead] = useState<LeadDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [fuTitle, setFuTitle] = useState("");
  const [fuDate, setFuDate] = useState(() => getDefaultTomorrowDate());
  const [fuTime, setFuTime] = useState("11:00 AM");
  const [apptDept, setApptDept] = useState("Cardiology");
  const [apptDate, setApptDate] = useState(() => getDefaultTomorrowDate());
  const [apptSlot, setApptSlot] = useState("10:30 AM");

  const loadLookups = useCallback(async () => {
    try {
      const [staffRes, campRes] = await Promise.all([
        hospitalMarketingApi.listStaff(),
        hospitalMarketingApi.getMetaCampaigns({}),
      ]);
      setStaff(staffRes);
      setCampaigns(campRes.items || []);
    } catch {
      // ignore lookup failure
    }
  }, []);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await hospitalMarketingApi.getLeads({
        search: search || undefined,
        source: sourceFilter || undefined,
        stage: stageFilter || undefined,
        campaign_id: campaignFilter ? Number(campaignFilter) : undefined,
        assigned_to_id: assigneeFilter ? Number(assigneeFilter) : undefined,
        page_size: 250,
      });
      setLeads(res.items || []);
      setStageCounts(res.stage_counts || {});
    } catch (err: unknown) {
      setError(extractApiError(err, "Failed to load hospital lead pipeline."));
    } finally {
      setLoading(false);
    }
  }, [search, sourceFilter, stageFilter, campaignFilter, assigneeFilter]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadLookups();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadLookups]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadLeads();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadLeads]);

  const openLeadDetail = async (leadId: number) => {
    setDrawerLoading(true);
    try {
      const detail = await hospitalMarketingApi.getLeadDetail(leadId);
      setSelectedLead(detail);
      if (detail.department) setApptDept(detail.department);
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to open lead detail"), "error");
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleStageChange = async (leadId: number, targetStage: LeadStage) => {
    try {
      const updated = await hospitalMarketingApi.patchLead(leadId, { stage: targetStage });
      showToast(`Lead moved to ${targetStage}`, "success");
      if (selectedLead?.id === leadId) setSelectedLead(updated);
      await loadLeads();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Stage update failed"), "error");
    }
  };

  const handleAssign = async (leadId: number, assigneeId: string) => {
    try {
      const updated = await hospitalMarketingApi.patchLead(
        leadId,
        assigneeId ? { assigned_to_id: Number(assigneeId) } : { unassign: true }
      );
      showToast("Lead assignment updated", "success");
      if (selectedLead?.id === leadId) setSelectedLead(updated);
      await loadLeads();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Assignment failed"), "error");
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !noteText.trim()) return;
    try {
      const updated = await hospitalMarketingApi.patchLead(selectedLead.id, {
        note: noteText.trim(),
      });
      setSelectedLead(updated);
      setNoteText("");
      showToast("Internal note recorded", "success");
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to add note"), "error");
    }
  };

  const handleCreateFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !fuTitle.trim()) return;
    try {
      await hospitalMarketingApi.createFollowUp(selectedLead.id, {
        title: fuTitle.trim(),
        due_date: fuDate,
        due_time: fuTime,
      });
      setFuTitle("");
      showToast("Follow-up scheduled", "success");
      await openLeadDetail(selectedLead.id);
      await loadLeads();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to schedule follow-up"), "error");
    }
  };

  const handleToggleFollowUp = async (fuId: number, currentStatus: string) => {
    if (!selectedLead) return;
    const next = currentStatus === "Completed" ? "Pending" : "Completed";
    try {
      await hospitalMarketingApi.patchFollowUp(selectedLead.id, fuId, next);
      showToast(`Follow-up marked ${next.toLowerCase()}`, "success");
      await openLeadDetail(selectedLead.id);
      await loadLeads();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to update follow-up"), "error");
    }
  };

  const handleBookAppointment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;
    try {
      await hospitalMarketingApi.createAppointment(selectedLead.id, {
        department: apptDept,
        appointment_date: apptDate,
        slot_time: apptSlot,
        status: "Booked",
      });
      showToast("Appointment tracked & lead updated", "success");
      await openLeadDetail(selectedLead.id);
      await loadLeads();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to book appointment"), "error");
    }
  };

  const onDropStage = async (targetStage: LeadStage) => {
    setDragOverStage(null);
    if (!draggedLead || draggedLead.stage === targetStage) {
      setDraggedLead(null);
      return;
    }
    const leadId = draggedLead.id;
    setDraggedLead(null);
    await handleStageChange(leadId, targetStage);
  };

  return (
    <DashboardLayout
      title="Unified Hospital Lead Pipeline"
      subtitle="Deduplicated multi-channel leads across Meta Ads, Website & WhatsApp (HOSP-001)"
    >
      <HospitalMarketingShell onDataChanged={loadLeads} />

      {/* Controls & Filters */}
      <Card className="p-3.5 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-foreground-secondary absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search name, phone, LEAD ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 pl-8 pr-3 text-xs rounded-md border border-border bg-surface text-foreground w-56"
              />
            </div>
            <select
              aria-label="Filter by source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
            >
              <option value="">All Sources</option>
              <option value="Meta Ads">Meta Ads</option>
              <option value="Website">Website</option>
              <option value="WhatsApp">WhatsApp</option>
            </select>
            <select
              aria-label="Filter by stage"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
            >
              <option value="">All Stages</option>
              {PIPELINE_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st} ({stageCounts[st] ?? 0})
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by campaign"
              value={campaignFilter}
              onChange={(e) => setCampaignFilter(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-md border border-border bg-surface text-foreground max-w-[200px]"
            >
              <option value="">All Campaigns</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by assignee"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="h-8 px-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
            >
              <option value="">All Employees</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-foreground-secondary">
              {leads.length} leads
            </span>
            <div className="inline-flex rounded-md border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium ${
                  viewMode === "kanban"
                    ? "bg-primary text-white dark:text-[#0B1413]"
                    : "bg-surface text-foreground-secondary hover:bg-muted"
                }`}
              >
                <Kanban className="w-3.5 h-3.5" /> Kanban
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border-l border-border ${
                  viewMode === "list"
                    ? "bg-primary text-white dark:text-[#0B1413]"
                    : "bg-surface text-foreground-secondary hover:bg-muted"
                }`}
              >
                <List className="w-3.5 h-3.5" /> List
              </button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={loadLeads}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {error ? (
        <ErrorState description={error} onRetry={loadLeads} />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-96" />
          ))}
        </div>
      ) : leads.length === 0 ? (
        <EmptyState title="No leads match your filters" />
      ) : viewMode === "kanban" ? (
        /* KANBAN VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3.5 overflow-x-auto pb-4">
          {PIPELINE_STAGES.map((stage) => {
            const colLeads = leads.filter((l) => l.stage === stage);
            const isTarget = dragOverStage === stage;
            return (
              <div
                key={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(stage);
                }}
                onDragLeave={() => setDragOverStage(null)}
                onDrop={() => onDropStage(stage)}
                className={`rounded-lg border border-border border-t-4 ${STAGE_BORDER[stage]} p-3 flex flex-col min-h-[540px] max-h-[720px] transition-colors ${
                  isTarget ? "bg-primary-soft/50" : "bg-muted/30"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="text-xs font-semibold text-foreground truncate">{stage}</h4>
                  <span className="px-2 py-0.5 rounded-full bg-surface border border-border text-[11px] font-mono font-semibold text-foreground-secondary">
                    {colLeads.length}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1 overflow-y-auto pr-0.5">
                  {colLeads.map((lead) => (
                    <div
                      key={lead.id}
                      draggable
                      onDragStart={() => setDraggedLead(lead)}
                      onDragEnd={() => {
                        setDraggedLead(null);
                        setDragOverStage(null);
                      }}
                      onClick={() => openLeadDetail(lead.id)}
                      className="bg-surface border border-border rounded-md p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-primary/50 cursor-pointer transition-all space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {lead.contact_name}
                          </p>
                          <p className="text-[10px] font-mono text-foreground-secondary">
                            {lead.lead_code} • {lead.hospital_id}
                          </p>
                        </div>
                        <Badge variant="primary">{lead.source}</Badge>
                      </div>

                      <div className="text-[11px] text-foreground-secondary space-y-0.5">
                        <p className="font-mono truncate">{lead.phone}</p>
                        {lead.department && <p className="truncate">{lead.department}</p>}
                        {lead.campaign_name && (
                          <p className="truncate text-[10px] text-primary">
                            {lead.campaign_name}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-border text-[10px] text-foreground-secondary">
                        <span className="truncate max-w-[110px]">
                          {lead.assigned_to_name || "Unassigned"}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {lead.appointment_reference && (
                            <span
                              title={`Appointment ${lead.appointment_reference}`}
                              className="inline-flex items-center gap-0.5 text-success font-mono"
                            >
                              <CalendarCheck className="w-3 h-3" />
                            </span>
                          )}
                          {lead.conversation_id && (
                            <span
                              title="Linked WhatsApp Thread"
                              className="inline-flex items-center gap-0.5 text-[#16A34A]"
                            >
                              <MessageSquare className="w-3 h-3" />
                            </span>
                          )}
                          {lead.follow_up_date && (
                            <span
                              title={`Follow-up ${lead.follow_up_date}`}
                              className="inline-flex items-center gap-0.5 font-mono"
                            >
                              <Clock className="w-3 h-3" /> {lead.follow_up_date}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* LIST VIEW */
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/60 text-foreground-secondary border-b border-border">
                <tr>
                  <th className="py-3 px-4 font-medium">Lead</th>
                  <th className="py-3 px-3 font-medium">Contact</th>
                  <th className="py-3 px-3 font-medium">Source / Campaign</th>
                  <th className="py-3 px-3 font-medium">Stage</th>
                  <th className="py-3 px-3 font-medium">Assignee</th>
                  <th className="py-3 px-3 font-medium">Follow-up / Appt</th>
                  <th className="py-3 px-3 font-medium">Last Interaction</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {leads.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-foreground">{l.contact_name}</div>
                      <div className="font-mono text-[11px] text-foreground-secondary">
                        {l.lead_code} • {l.hospital_id}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-foreground">{l.phone}</div>
                      <div className="text-[11px] text-foreground-secondary">{l.department || "—"}</div>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant="primary">{l.source}</Badge>
                      {l.campaign_name && (
                        <div className="text-[11px] text-foreground-secondary mt-0.5 truncate max-w-[180px]">
                          {l.campaign_name}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Stage for ${l.contact_name}`}
                        value={l.stage}
                        onChange={(e) => handleStageChange(l.id, e.target.value as LeadStage)}
                        className="h-7 px-2 text-xs rounded border border-border bg-surface text-foreground"
                      >
                        {PIPELINE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-foreground-secondary">
                      {l.assigned_to_name || "Unassigned"}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px]">
                      {l.follow_up_date && <div>FU: {l.follow_up_date}</div>}
                      {l.appointment_reference && (
                        <div className="text-success">{l.appointment_reference}</div>
                      )}
                      {!l.follow_up_date && !l.appointment_reference && "—"}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-foreground-secondary">
                      {formatRelativeOrDate(l.last_interaction_at || l.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button variant="outline" size="sm" onClick={() => openLeadDetail(l.id)}>
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* LEAD DETAIL DRAWER */}
      <Drawer
        open={Boolean(selectedLead) || drawerLoading}
        onClose={() => setSelectedLead(null)}
        title={selectedLead?.contact_name || "Loading lead..."}
        subtitle={
          selectedLead
            ? `${selectedLead.lead_code} • ${selectedLead.hospital_id} • ${selectedLead.phone || ""}`
            : undefined
        }
        widthClass="max-w-2xl"
      >
        {drawerLoading || !selectedLead ? (
          <div className="space-y-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-48" />
          </div>
        ) : (
          <div className="space-y-6 text-xs">
            {/* Stage, Assignment & Conversation Link */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg border border-border bg-muted/20">
              <div>
                <label className="block text-[11px] font-medium text-foreground-secondary mb-1">
                  Pipeline Stage
                </label>
                <select
                  value={selectedLead.stage}
                  onChange={(e) =>
                    handleStageChange(selectedLead.id, e.target.value as LeadStage)
                  }
                  className="w-full h-8 px-2 text-xs rounded border border-border bg-surface text-foreground"
                >
                  {PIPELINE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-foreground-secondary mb-1">
                  Assigned Employee
                </label>
                <select
                  value={selectedLead.assigned_to_id ?? ""}
                  onChange={(e) => handleAssign(selectedLead.id, e.target.value)}
                  className="w-full h-8 px-2 text-xs rounded border border-border bg-surface text-foreground"
                >
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col justify-end">
                {selectedLead.conversation_id ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/leads/whatsapp-inbox")}
                    leftIcon={<MessageSquare className="w-3.5 h-3.5 text-[#16A34A]" />}
                  >
                    Open WhatsApp Thread
                  </Button>
                ) : (
                  <Badge variant={STAGE_BADGE[selectedLead.stage]}>
                    {selectedLead.stage}
                  </Badge>
                )}
              </div>
            </div>

            {/* Source Attribution & Deduplicated Multi-Channel Touches */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-[11px] text-foreground-secondary">
                <GitBranch className="w-3.5 h-3.5" /> Source Attribution & Deduplicated Touches (
                {selectedLead.source_events.length})
              </div>
              <div className="p-3 rounded-md border border-border bg-surface space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-foreground-secondary">Original Acquisition Source:</span>
                  <Badge variant="primary">{selectedLead.source}</Badge>
                  {selectedLead.campaign_name && (
                    <span className="font-medium text-foreground">
                      • {selectedLead.campaign_name} ({selectedLead.campaign_code})
                    </span>
                  )}
                </div>
                <div className="divide-y divide-border border-t border-border pt-2">
                  {selectedLead.source_events.map((ev) => (
                    <div key={ev.id} className="py-2 flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={ev.is_original_source ? "primary" : "info"}>
                            {ev.source_channel}
                          </Badge>
                          <span className="font-mono text-[11px] text-foreground-secondary">
                            {ev.event_type}
                          </span>
                          {ev.is_original_source && (
                            <span className="text-[10px] font-semibold text-primary">
                              Original
                            </span>
                          )}
                        </div>
                        {ev.enquiry_summary && (
                          <p className="text-foreground-secondary mt-1">{ev.enquiry_summary}</p>
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-foreground-secondary shrink-0">
                        {formatRelativeOrDate(ev.recorded_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Appointments */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-[11px] text-foreground-secondary">
                <CalendarPlus className="w-3.5 h-3.5" /> Appointments (
                {selectedLead.appointments.length})
              </div>
              <form
                onSubmit={handleBookAppointment}
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              >
                <input
                  type="text"
                  value={apptDept}
                  onChange={(e) => setApptDept(e.target.value)}
                  placeholder="Department"
                  className="h-8 px-2.5 text-xs rounded border border-border bg-surface text-foreground"
                />
                <input
                  type="date"
                  value={apptDate}
                  onChange={(e) => setApptDate(e.target.value)}
                  className="h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
                />
                <input
                  type="text"
                  value={apptSlot}
                  onChange={(e) => setApptSlot(e.target.value)}
                  placeholder="10:30 AM"
                  className="h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
                />
                <Button type="submit" size="sm">
                  Book Appointment
                </Button>
              </form>
              {selectedLead.appointments.length > 0 && (
                <div className="border border-border rounded-md divide-y divide-border">
                  {selectedLead.appointments.map((a) => (
                    <div key={a.id} className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-primary">
                          {a.appointment_ref}
                        </span>{" "}
                        <span className="font-medium text-foreground">{a.department}</span>
                        <span className="text-foreground-secondary">
                          {" "}
                          • {a.appointment_date} {a.slot_time}
                        </span>
                      </div>
                      <Badge variant="success">{a.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Follow-ups */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-[11px] text-foreground-secondary">
                <ListTodo className="w-3.5 h-3.5" /> Follow-ups ({selectedLead.follow_ups.length})
              </div>
              <form onSubmit={handleCreateFollowUp} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Follow-up action..."
                  value={fuTitle}
                  onChange={(e) => setFuTitle(e.target.value)}
                  className="flex-1 min-w-[160px] h-8 px-2.5 text-xs rounded border border-border bg-surface text-foreground"
                />
                <input
                  type="date"
                  value={fuDate}
                  onChange={(e) => setFuDate(e.target.value)}
                  className="h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
                />
                <input
                  type="text"
                  value={fuTime}
                  onChange={(e) => setFuTime(e.target.value)}
                  className="w-24 h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
                />
                <Button type="submit" size="sm" disabled={!fuTitle.trim()}>
                  Schedule
                </Button>
              </form>
              {selectedLead.follow_ups.length > 0 && (
                <div className="border border-border rounded-md divide-y divide-border">
                  {selectedLead.follow_ups.map((f) => (
                    <div key={f.id} className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p
                          className={`font-medium ${
                            f.status === "Completed"
                              ? "line-through text-foreground-secondary"
                              : "text-foreground"
                          }`}
                        >
                          {f.title}
                        </p>
                        <p className="font-mono text-[11px] text-foreground-secondary">
                          {f.due_date} • {f.due_time} • {f.assigned_to_name || "Unassigned"}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleFollowUp(f.id, f.status)}
                        leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      >
                        {f.status === "Completed" ? "Reopen" : "Complete"}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Internal Notes */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-[11px] text-foreground-secondary">
                <StickyNote className="w-3.5 h-3.5" /> Internal Notes
              </div>
              <form onSubmit={handleAddNote} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add internal note..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="flex-1 h-8 px-2.5 text-xs rounded border border-border bg-surface text-foreground"
                />
                <Button type="submit" size="sm" disabled={!noteText.trim()}>
                  Save Note
                </Button>
              </form>
              {selectedLead.notes && (
                <pre className="p-2.5 rounded border border-border bg-muted/30 whitespace-pre-wrap font-sans text-foreground-secondary">
                  {selectedLead.notes}
                </pre>
              )}
            </div>

            {/* Activity Timeline */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-[11px] text-foreground-secondary">
                <User className="w-3.5 h-3.5" /> Activity Timeline ({selectedLead.activities.length})
              </div>
              <div className="border border-border rounded-md divide-y divide-border">
                {selectedLead.activities.map((a) => (
                  <div key={a.id} className="p-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">{a.title}</p>
                      {a.description && (
                        <p className="text-foreground-secondary mt-0.5">{a.description}</p>
                      )}
                      <p className="text-[10px] text-foreground-secondary mt-1">
                        By {a.actor_name}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-foreground-secondary shrink-0">
                      {formatRelativeOrDate(a.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </DashboardLayout>
  );
}
