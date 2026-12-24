import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Send,
  Sparkles,
  Check,
  CheckCheck,
  AlertTriangle,
  User,
  Phone,
  CalendarPlus,
  ListTodo,
  StickyNote,
  RefreshCw,
  PlusCircle,
  Lock,
  Unlock,
  MailCheck,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
} from "../../components/ui";
import { HospitalMarketingShell } from "../../components/hospital-marketing/HospitalMarketingShell";
import {
  type ConversationMessage,
  type ConversationSummary,
  type LeadDetail,
  type LeadStage,
  PIPELINE_STAGES,
  type StaffMember,
  type SuggestReplyResponse,
  extractApiError,
  formatRelativeOrDate,
  getDefaultTomorrowDate,
  hospitalMarketingApi,
} from "../../services/hospitalMarketingApi";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

export default function WhatsAppInboxPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canDemo = user?.role === "ADMIN" || user?.role === "MEDICAL_DIRECTOR";

  // Left panel state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [assignedFilter, setAssignedFilter] = useState<string>("");
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  // Selected conversation
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    conversation: ConversationSummary;
    contact: {
      id: number;
      full_name: string;
      phone: string;
      email: string | null;
      locality: string | null;
      preferred_language: string | null;
    } | null;
    lead: LeadDetail | null;
    messages: ConversationMessage[];
  } | null>(null);

  // Composer & AI suggestion state
  const [composer, setComposer] = useState("");
  const [sending, setSending] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<SuggestReplyResponse | null>(null);
  const [editableDraft, setEditableDraft] = useState("");
  const [draftApproved, setDraftApproved] = useState(false);

  // Right panel quick forms
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [fuTitle, setFuTitle] = useState("");
  const [fuDate, setFuDate] = useState(() => getDefaultTomorrowDate());
  const [fuTime, setFuTime] = useState("11:00 AM");
  const [savingFu, setSavingFu] = useState(false);
  const [apptDept, setApptDept] = useState("Cardiology");
  const [apptDate, setApptDate] = useState(() => getDefaultTomorrowDate());
  const [apptSlot, setApptSlot] = useState("10:30 AM");
  const [savingAppt, setSavingAppt] = useState(false);

  // Simulate inbound modal
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simForm, setSimForm] = useState({ full_name: "", phone: "", message: "" });
  const [simBusy, setSimBusy] = useState(false);

  const loadConversations = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const res = await hospitalMarketingApi.getConversations({
        search: search || undefined,
        status: statusFilter || undefined,
        unread_only: unreadOnly || undefined,
        assigned: assignedFilter || undefined,
        page_size: 80,
      });
      setConversations(res.items || []);
      setUnreadTotal(res.unread_conversations || 0);
      setSelectedId((prev) => {
        if (prev && res.items.some((c) => c.id === prev)) return prev;
        return res.items[0]?.id ?? null;
      });
    } catch (err: unknown) {
      setListError(extractApiError(err, "Failed to load WhatsApp conversations."));
    } finally {
      setListLoading(false);
    }
  }, [search, statusFilter, unreadOnly, assignedFilter]);

  const loadDetail = useCallback(async (convId: number) => {
    setDetailLoading(true);
    setDetailError(null);
    setSuggestion(null);
    setEditableDraft("");
    setDraftApproved(false);
    try {
      const res = await hospitalMarketingApi.getConversationDetail(convId);
      setDetail(res);
      if (res.lead?.department) {
        setApptDept(res.lead.department);
      }
    } catch (err: unknown) {
      setDetailError(extractApiError(err, "Failed to load conversation."));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    hospitalMarketingApi.listStaff().then(setStaff).catch(() => {});
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadConversations();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadConversations]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (selectedId !== null) {
        void loadDetail(selectedId);
      } else {
        setDetail(null);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [selectedId, loadDetail]);

  const refreshAll = async () => {
    await loadConversations();
    if (selectedId !== null) {
      await loadDetail(selectedId);
    }
  };

  const handleSendMessage = async (e?: FormEvent, fromApprovedDraft = false) => {
    if (e) e.preventDefault();
    if (!detail) return;
    const textToSend = fromApprovedDraft ? editableDraft.trim() : composer.trim();
    if (!textToSend) return;

    if (fromApprovedDraft && !draftApproved) {
      showToast("Please check the employee review confirmation box before sending the draft.", "warning");
      return;
    }

    setSending(true);
    try {
      await hospitalMarketingApi.sendConversationMessage(detail.conversation.id, {
        body: textToSend,
        ai_generated: fromApprovedDraft && suggestion?.generation_mode === "groq_ai",
        approved: true,
        category: suggestion?.category || null,
      });
      if (fromApprovedDraft) {
        setSuggestion(null);
        setEditableDraft("");
        setDraftApproved(false);
      } else {
        setComposer("");
      }
      showToast("Simulated WhatsApp reply stored", "success");
      await refreshAll();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to send message"), "error");
    } finally {
      setSending(false);
    }
  };

  const handleSuggestReply = async () => {
    if (!detail) return;
    setSuggesting(true);
    try {
      const res = await hospitalMarketingApi.suggestReply(detail.conversation.id);
      setSuggestion(res);
      setEditableDraft(res.draft_text);
      setDraftApproved(false);
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to generate suggested reply"), "error");
    } finally {
      setSuggesting(false);
    }
  };

  const handlePatchConversation = async (payload: {
    mark_read?: boolean;
    status?: "open" | "closed";
    assigned_to_id?: number;
    unassign?: boolean;
    lead_stage?: LeadStage;
    internal_note?: string;
  }) => {
    if (!detail) return;
    try {
      await hospitalMarketingApi.patchConversation(detail.conversation.id, payload);
      showToast("Conversation updated", "success");
      await refreshAll();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Update failed"), "error");
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail || !noteText.trim()) return;
    setSavingNote(true);
    try {
      await hospitalMarketingApi.patchConversation(detail.conversation.id, {
        internal_note: noteText.trim(),
      });
      setNoteText("");
      showToast("Internal note saved", "success");
      await loadDetail(detail.conversation.id);
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to save note"), "error");
    } finally {
      setSavingNote(false);
    }
  };

  const handleCreateFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail?.lead || !fuTitle.trim()) return;
    setSavingFu(true);
    try {
      await hospitalMarketingApi.createFollowUp(detail.lead.id, {
        title: fuTitle.trim(),
        due_date: fuDate,
        due_time: fuTime,
      });
      setFuTitle("");
      showToast("Follow-up task scheduled", "success");
      await loadDetail(detail.conversation.id);
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to create follow-up"), "error");
    } finally {
      setSavingFu(false);
    }
  };

  const handleBookAppointment = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail?.lead) return;
    setSavingAppt(true);
    try {
      await hospitalMarketingApi.createAppointment(detail.lead.id, {
        department: apptDept,
        appointment_date: apptDate,
        slot_time: apptSlot,
        status: "Booked",
      });
      showToast("Appointment booked and lead updated", "success");
      await refreshAll();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to record appointment"), "error");
    } finally {
      setSavingAppt(false);
    }
  };

  const handleSimulateInbound = async (e: FormEvent) => {
    e.preventDefault();
    setSimBusy(true);
    try {
      const res = await hospitalMarketingApi.triggerDemoEvent({
        event_type: "whatsapp_message",
        full_name: simForm.full_name || undefined,
        phone: simForm.phone || undefined,
        message: simForm.message || undefined,
      });
      showToast(res.message || "Simulated inbound WhatsApp message received", "success");
      setSimModalOpen(false);
      setSimForm({ full_name: "", phone: "", message: "" });
      await loadConversations();
      if (res.conversation?.id) {
        setSelectedId(res.conversation.id);
        await loadDetail(res.conversation.id);
      }
    } catch (err: unknown) {
      showToast(extractApiError(err, "Failed to simulate inbound message"), "error");
    } finally {
      setSimBusy(false);
    }
  };

  return (
    <DashboardLayout
      title="WhatsApp Business Inbox (Simulated)"
      subtitle="Aarogya Patient Desk • +91 90000 00001 (Demo WABA) • Outbound messages stay local"
    >
      <HospitalMarketingShell onDataChanged={refreshAll} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[680px]">
        {/* LEFT PANEL: Conversation List & Filters */}
        <Card className="lg:col-span-3 flex flex-col overflow-hidden max-h-[760px]">
          <div className="p-3 border-b border-border space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-sm font-semibold text-foreground">Inbox</h3>
                <Badge variant={unreadTotal > 0 ? "warning" : "default"}>
                  {unreadTotal} unread
                </Badge>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={loadConversations}
                  title="Refresh inbox"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </Button>
                {canDemo && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setSimModalOpen(true)}
                    leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
                  >
                    Sim Msg
                  </Button>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-foreground-secondary absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search name, phone, message..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-8 pl-8 pr-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setUnreadOnly(!unreadOnly)}
                className={`px-2 py-1 rounded border transition-colors ${
                  unreadOnly
                    ? "bg-primary text-white dark:text-[#0B1413] border-primary"
                    : "bg-surface text-foreground-secondary border-border hover:bg-muted"
                }`}
              >
                Unread
              </button>
              <select
                aria-label="Assignment filter"
                value={assignedFilter}
                onChange={(e) => setAssignedFilter(e.target.value)}
                className="h-7 px-2 rounded border border-border bg-surface text-foreground text-[11px]"
              >
                <option value="">All Assignees</option>
                <option value="assigned">Assigned</option>
                <option value="unassigned">Unassigned</option>
                <option value="mine">Assigned to Me</option>
              </select>
              <select
                aria-label="Conversation status filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-7 px-2 rounded border border-border bg-surface text-foreground text-[11px]"
              >
                <option value="">Open & Closed</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {listError ? (
              <div className="p-3">
                <ErrorState description={listError} onRetry={loadConversations} />
              </div>
            ) : listLoading ? (
              <div className="p-3 space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No matching conversations" />
              </div>
            ) : (
              conversations.map((c) => {
                const active = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-3 transition-colors hover:bg-muted/50 ${
                      active ? "bg-primary-soft/60 border-l-2 border-l-primary" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground truncate">
                        {c.contact_name || "Unknown Contact"}
                      </span>
                      <span className="text-[10px] font-mono text-foreground-secondary shrink-0">
                        {formatRelativeOrDate(c.last_message_at)}
                      </span>
                    </div>
                    <p className="text-[11px] text-foreground-secondary line-clamp-2 mt-1">
                      {c.last_message_preview}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={c.status === "open" ? "success" : "default"}>
                          {c.status}
                        </Badge>
                        {c.lead_stage && (
                          <span className="text-[10px] font-mono text-foreground-secondary">
                            {c.lead_stage}
                          </span>
                        )}
                      </div>
                      {c.unread_count > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-primary text-white dark:text-[#0B1413] text-[10px] font-mono font-semibold">
                          {c.unread_count}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* CENTER PANEL: Message History, AI Reply Assistant & Composer */}
        <Card className="lg:col-span-5 flex flex-col overflow-hidden max-h-[760px]">
          {detailError ? (
            <div className="p-5">
              <ErrorState
                description={detailError}
                onRetry={() => selectedId && loadDetail(selectedId)}
              />
            </div>
          ) : detailLoading || !detail ? (
            <div className="p-5 space-y-3 flex-1">
              <Skeleton className="h-12" />
              <Skeleton className="h-64" />
              <Skeleton className="h-24" />
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="p-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-muted/20">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      {detail.contact?.full_name || detail.conversation.contact_name}
                    </h3>
                    <span className="font-mono text-[11px] text-foreground-secondary">
                      {detail.conversation.conversation_code}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-foreground-secondary">
                    {detail.contact?.phone} • Simulated WhatsApp Thread
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {detail.conversation.unread_count > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePatchConversation({ mark_read: true })}
                      leftIcon={<MailCheck className="w-3.5 h-3.5" />}
                    >
                      Mark Read
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handlePatchConversation({
                        status: detail.conversation.status === "open" ? "closed" : "open",
                      })
                    }
                    leftIcon={
                      detail.conversation.status === "open" ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    {detail.conversation.status === "open" ? "Close" : "Reopen"}
                  </Button>
                </div>
              </div>

              {/* Message Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-background/50">
                {detail.messages.map((m) => {
                  const isOutbound = m.direction === "outbound";
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isOutbound ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-xs border ${
                          isOutbound
                            ? "bg-primary-soft text-foreground border-primary/20"
                            : "bg-surface text-foreground border-border"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-1">
                          <span className="font-semibold text-[11px] text-foreground-secondary">
                            {m.sender_name}
                          </span>
                          {m.ai_generated_draft && (
                            <Badge variant="info">Reviewed AI Draft</Badge>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        <div className="flex items-center justify-end gap-1.5 mt-1.5 text-[10px] font-mono text-foreground-secondary">
                          <span>{formatRelativeOrDate(m.sent_at)}</span>
                          {isOutbound && (
                            <span title={`Delivery: ${m.delivery_status}`}>
                              {m.delivery_status === "read" ? (
                                <CheckCheck className="w-3.5 h-3.5 text-primary" />
                              ) : m.delivery_status === "delivered" ? (
                                <CheckCheck className="w-3.5 h-3.5 text-foreground-secondary" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-foreground-secondary" />
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* AI / KB Reply Suggestion Box */}
              {suggestion && (
                <div className="p-3 border-t border-border bg-muted/40 space-y-2.5 max-h-72 overflow-y-auto">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      <span className="text-xs font-semibold text-foreground">
                        {suggestion.label}
                      </span>
                    </div>
                    <Badge variant={suggestion.is_urgent ? "error" : "info"}>
                      {suggestion.category.replace("_", " ")}
                    </Badge>
                  </div>

                  {suggestion.is_urgent && suggestion.escalation_notice && (
                    <div className="p-2.5 rounded border border-error/30 bg-red-500/10 text-xs text-error flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{suggestion.escalation_notice}</span>
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={editableDraft}
                    onChange={(e) => setEditableDraft(e.target.value)}
                    aria-label="Editable suggested reply draft"
                    className="w-full p-2.5 text-xs rounded-md border border-border bg-surface text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />

                  <div className="flex flex-wrap gap-1">
                    {suggestion.quick_templates.slice(0, 4).map((tpl) => (
                      <button
                        key={tpl.category}
                        type="button"
                        onClick={() => setEditableDraft(tpl.text)}
                        className="px-2 py-0.5 text-[11px] rounded border border-border bg-surface text-foreground-secondary hover:text-foreground hover:bg-muted"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-[11px] text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftApproved}
                        onChange={(e) => setDraftApproved(e.target.checked)}
                        className="rounded border-border"
                      />
                      I have reviewed and approved this administrative reply
                    </label>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setComposer(editableDraft);
                          setSuggestion(null);
                        }}
                      >
                        Copy to Composer
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={sending}
                        disabled={detail.conversation.status === "closed"}
                        onClick={() => handleSendMessage(undefined, true)}
                        leftIcon={<Send className="w-3.5 h-3.5" />}
                      >
                        Approve & Send
                      </Button>
                    </div>
                  </div>
                  <p className="text-[10px] text-foreground-secondary">
                    {suggestion.knowledge_source} — {suggestion.disclaimer}
                  </p>
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={(e) => handleSendMessage(e, false)}
                className="p-3 border-t border-border bg-surface space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={suggesting}
                    onClick={handleSuggestReply}
                    leftIcon={<Sparkles className="w-3.5 h-3.5 text-primary" />}
                  >
                    Suggest Reply (AI / KB)
                  </Button>
                  <span className="text-[11px] text-foreground-secondary">
                    Simulated send — stored in DB only
                  </span>
                </div>
                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    placeholder={
                      detail.conversation.status === "closed"
                        ? "Reopen conversation to send a simulated reply..."
                        : "Write an administrative reply..."
                    }
                    disabled={detail.conversation.status === "closed"}
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    className="flex-1 p-2.5 text-xs rounded-md border border-border bg-surface text-foreground resize-none"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={sending}
                    disabled={detail.conversation.status === "closed" || !composer.trim()}
                    leftIcon={<Send className="w-3.5 h-3.5" />}
                  >
                    Send
                  </Button>
                </div>
              </form>
            </>
          )}
        </Card>

        {/* RIGHT PANEL: Contact, CRM Lead, Assignment, Notes, Follow-up & Appointments */}
        <Card className="lg:col-span-4 flex flex-col overflow-y-auto max-h-[760px] p-4 space-y-5">
          {!detail ? (
            <EmptyState title="Select a conversation" description="Choose a WhatsApp thread to inspect contact & CRM details." />
          ) : (
            <>
              {/* Contact & Attribution */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-secondary">
                  <User className="w-3.5 h-3.5" /> Contact & Attribution
                </div>
                <div className="p-3 rounded-md border border-border bg-muted/20 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-foreground-secondary">Name</span>
                    <span className="font-semibold text-foreground">{detail.contact?.full_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-foreground-secondary">Synthetic Phone</span>
                    <span className="font-mono text-foreground inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {detail.contact?.phone}
                    </span>
                  </div>
                  {detail.lead && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-foreground-secondary">CRM Lead ID</span>
                        <span className="font-mono text-primary font-semibold">
                          {detail.lead.lead_code}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-foreground-secondary">Original Source</span>
                        <Badge variant="primary">{detail.lead.source}</Badge>
                      </div>
                      {detail.lead.campaign_name && (
                        <div className="flex justify-between gap-2">
                          <span className="text-foreground-secondary">Campaign</span>
                          <span className="text-right font-medium text-foreground">
                            {detail.lead.campaign_name}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Assignment & Lead Stage */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-foreground-secondary mb-1">
                    Assigned Employee
                  </label>
                  <select
                    aria-label="Assigned employee"
                    value={detail.conversation.assigned_to_id ?? ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      handlePatchConversation(
                        val ? { assigned_to_id: Number(val) } : { unassign: true }
                      );
                    }}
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

                {detail.lead && (
                  <div>
                    <label className="block text-[11px] font-medium text-foreground-secondary mb-1">
                      Lead Stage
                    </label>
                    <select
                      aria-label="Lead pipeline stage"
                      value={detail.lead.stage}
                      onChange={(e) =>
                        handlePatchConversation({ lead_stage: e.target.value as LeadStage })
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
                )}
              </div>

              {/* Internal Notes */}
              {detail.lead && (
                <div className="space-y-2 border-t border-border pt-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-secondary">
                    <StickyNote className="w-3.5 h-3.5" /> Internal Notes
                  </div>
                  <form onSubmit={handleAddNote} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add internal staff note..."
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      className="flex-1 h-8 px-2.5 text-xs rounded border border-border bg-surface text-foreground"
                    />
                    <Button type="submit" size="sm" loading={savingNote} disabled={!noteText.trim()}>
                      Save
                    </Button>
                  </form>
                  {detail.lead.notes && (
                    <pre className="p-2.5 rounded border border-border bg-muted/30 text-[11px] text-foreground-secondary whitespace-pre-wrap font-sans max-h-28 overflow-y-auto">
                      {detail.lead.notes}
                    </pre>
                  )}
                </div>
              )}

              {/* Follow-up Tasks */}
              {detail.lead && (
                <div className="space-y-2 border-t border-border pt-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-secondary">
                    <ListTodo className="w-3.5 h-3.5" /> Follow-up Tasks ({detail.lead.follow_ups.length})
                  </div>
                  <form onSubmit={handleCreateFollowUp} className="space-y-2">
                    <input
                      type="text"
                      placeholder="Follow-up task title..."
                      value={fuTitle}
                      onChange={(e) => setFuTitle(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs rounded border border-border bg-surface text-foreground"
                    />
                    <div className="flex gap-2">
                      <input
                        type="date"
                        value={fuDate}
                        onChange={(e) => setFuDate(e.target.value)}
                        className="flex-1 h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
                      />
                      <input
                        type="text"
                        value={fuTime}
                        onChange={(e) => setFuTime(e.target.value)}
                        className="w-24 h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
                      />
                      <Button type="submit" size="sm" loading={savingFu} disabled={!fuTitle.trim()}>
                        Add
                      </Button>
                    </div>
                  </form>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {detail.lead.follow_ups.map((f) => (
                      <div
                        key={f.id}
                        className="p-2 rounded border border-border text-[11px] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">{f.title}</p>
                          <p className="font-mono text-foreground-secondary">
                            {f.due_date} • {f.due_time}
                          </p>
                        </div>
                        <Badge variant={f.status === "Completed" ? "success" : "warning"}>
                          {f.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Appointment Request / Booking */}
              {detail.lead && (
                <div className="space-y-2 border-t border-border pt-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-secondary">
                    <CalendarPlus className="w-3.5 h-3.5" /> Appointments ({detail.lead.appointments.length})
                  </div>
                  <form onSubmit={handleBookAppointment} className="space-y-2">
                    <input
                      type="text"
                      placeholder="Department"
                      value={apptDept}
                      onChange={(e) => setApptDept(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs rounded border border-border bg-surface text-foreground"
                    />
                    <div className="flex gap-2">
                      <input
                        type="date"
                        value={apptDate}
                        onChange={(e) => setApptDate(e.target.value)}
                        className="flex-1 h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
                      />
                      <input
                        type="text"
                        value={apptSlot}
                        onChange={(e) => setApptSlot(e.target.value)}
                        className="w-24 h-8 px-2 text-xs rounded border border-border bg-surface font-mono"
                      />
                      <Button type="submit" size="sm" loading={savingAppt}>
                        Book
                      </Button>
                    </div>
                  </form>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {detail.lead.appointments.map((a) => (
                      <div
                        key={a.id}
                        className="p-2 rounded border border-border text-[11px] flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-semibold text-primary">
                            {a.appointment_ref}
                          </span>{" "}
                          <span className="text-foreground">{a.department}</span>
                          <p className="font-mono text-foreground-secondary">
                            {a.appointment_date} • {a.slot_time}
                          </p>
                        </div>
                        <Badge variant="success">{a.status}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Simulate Incoming WhatsApp Message Dialog */}
      <Dialog
        open={simModalOpen}
        onClose={() => setSimModalOpen(false)}
        title="Simulate Incoming WhatsApp Message"
        description="Creates or updates a WhatsApp thread and deduplicates against existing CRM leads by phone."
      >
        <form onSubmit={handleSimulateInbound} className="space-y-3">
          <Input
            label="Sender Name (optional)"
            placeholder="Leave blank to generate synthetic name"
            value={simForm.full_name}
            onChange={(e) => setSimForm({ ...simForm, full_name: e.target.value })}
          />
          <Input
            label="Synthetic Phone (optional — reuse an existing phone to test deduplication)"
            placeholder="+91 90000 xxxxx"
            value={simForm.phone}
            onChange={(e) => setSimForm({ ...simForm, phone: e.target.value })}
          />
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">
              Inbound Message (optional)
            </label>
            <textarea
              rows={3}
              placeholder="e.g. Where is Aarogya hospital located? / Need cardiology appointment..."
              value={simForm.message}
              onChange={(e) => setSimForm({ ...simForm, message: e.target.value })}
              className="w-full p-2.5 text-xs rounded-md border border-border bg-surface text-foreground"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setSimModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={simBusy}>
              Receive Simulated Message
            </Button>
          </div>
        </form>
      </Dialog>
    </DashboardLayout>
  );
}
