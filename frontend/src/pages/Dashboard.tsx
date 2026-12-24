import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Pill,
  Calendar,
  FileText,
  Sparkles,
  ShoppingBag,
  Package,
  Activity,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Target,
} from "lucide-react";
import DashboardLayout from "../layouts/DashboardLayout";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Badge,
  Skeleton,
  EmptyState,
  ErrorState,
} from "../components/ui";

interface AdminStats {
  total_users: number;
  active_reps: number;
  total_hcps: number;
  total_hcos: number;
  total_products: number;
  total_interactions: number;
  interactions_this_month: number;
  open_tasks: number;
  high_priority_tasks: number;
  active_campaigns: number;
  compliance_rate: number;
  sentiment_breakdown: Record<string, number>;
  interaction_types_breakdown: Record<string, number>;
  top_specialties: Array<{ specialty: string; count: number }>;
  recent_activities: Array<{
    id: number;
    actor: string;
    action: string;
    entity: string;
    details: string;
    timestamp: string | null;
  }>;
}

interface AdherenceData {
  daily_adherence_rate: number;
  weekly_adherence_rate: number;
  total_doses: number;
  taken_doses: number;
  skipped_doses: number;
  missed_doses: number;
}

interface ScheduleItem {
  id: number;
  medicine_name: string;
  strength: string;
  scheduled_slot: string;
  scheduled_time: string;
  status: string;
}

interface AppointmentItem {
  id: number;
  patient_name: string;
  doctor_name: string;
  appointment_date: string;
  slot_time: string;
  appointment_type: string;
  status: string;
}

interface PharmacyOrderItem {
  id: number;
  order_number: string;
  medicine_name: string;
  status: string;
  created_at: string;
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = user?.role || "PATIENT";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [adherence, setAdherence] = useState<AdherenceData | null>(null);
  const [todaySchedule, setTodaySchedule] = useState<ScheduleItem[]>([]);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [orders, setOrders] = useState<PharmacyOrderItem[]>([]);
  const [hcpCount, setHcpCount] = useState<number>(0);
  const [leadCount, setLeadCount] = useState<number>(0);
  const [taskCount, setTaskCount] = useState<number>(0);
  const [inventoryCount, setInventoryCount] = useState<number>(0);
  const [lowStockCount, setLowStockCount] = useState<number>(0);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      if (role === "ADMIN") {
        const res = await api.get("/api/admin/stats");
        setAdminStats(res.data);
      } else if (role === "PATIENT") {
        const [adhRes, schedRes, apptRes, ordRes] = await Promise.all([
          api.get("/api/medications/adherence"),
          api.get("/api/medications/schedule/today"),
          api.get("/api/appointments"),
          api.get("/api/pharmacy/orders"),
        ]);
        setAdherence(adhRes.data);
        setTodaySchedule(schedRes.data || []);
        setAppointments(apptRes.data || []);
        setOrders(ordRes.data || []);
      } else if (role === "PHARMACIST") {
        const [ordRes, invRes] = await Promise.all([
          api.get("/api/pharmacy/orders"),
          api.get("/api/pharmacy/inventory"),
        ]);
        const inv = invRes.data || [];
        setOrders(ordRes.data || []);
        setInventoryCount(inv.length);
        setLowStockCount(
          inv.filter((i: { status: string }) => i.status === "Low Stock" || i.status === "Out of Stock").length
        );
      } else if (role === "DOCTOR" || role === "MEDICAL_DIRECTOR") {
        const [apptRes, hcpRes] = await Promise.all([
          api.get("/api/appointments"),
          api.get("/api/hcps?page=1&page_size=1"),
        ]);
        setAppointments(apptRes.data || []);
        setHcpCount(hcpRes.data?.total || 0);
      } else {
        // SALES_REP or other roles
        const [hcpRes, leadRes, taskRes] = await Promise.all([
          api.get("/api/hcps?page=1&page_size=1"),
          api.get("/api/leads?page=1&page_size=1"),
          api.get("/api/tasks?page=1&page_size=1"),
        ]);
        setHcpCount(hcpRes.data?.total || 0);
        setLeadCount(leadRes.data?.total || 0);
        setTaskCount(taskRes.data?.total || 0);
      }
    } catch {
      setError("Failed to load workspace metrics. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [role]);

  const primaryAction = () => {
    if (role === "PATIENT") return { label: "Book Appointment", to: "/appointments" };
    if (role === "PHARMACIST") return { label: "View Dispensing Queue", to: "/pharmacy-orders" };
    if (role === "ADMIN") return { label: "Manage Users", to: "/admin/users" };
    return { label: "Log Visit (AI)", to: "/log-interaction" };
  };

  const action = primaryAction();

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Section 1: Page Heading & Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold text-foreground tracking-tight leading-tight">
              Operational Overview
            </h1>
            <p className="mt-1 text-sm text-foreground-secondary">
              Real-time clinical, pharmacy, and CRM metrics for{" "}
              <span className="font-medium text-foreground">{user?.full_name || "your workspace"}</span>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="md"
              onClick={() => navigate("/nearby-healthcare")}
            >
              Nearby Healthcare
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate(action.to)}
              rightIcon={<ArrowUpRight className="w-4 h-4" />}
            >
              {action.label}
            </Button>
          </div>
        </div>

        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
        )}

        {!loading && error && (
          <ErrorState title="Dashboard unavailable" description={error} onRetry={fetchDashboardData} />
        )}

        {/* ADMIN BENTO DASHBOARD */}
        {!loading && !error && role === "ADMIN" && adminStats && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                label="Total HCPs"
                value={adminStats.total_hcps}
                sub={`${adminStats.total_hcos} healthcare organizations`}
                icon={<Users className="w-4 h-4 text-primary" />}
              />
              <MetricCard
                label="Interactions (Month)"
                value={adminStats.interactions_this_month}
                sub={`${adminStats.total_interactions} total logged`}
                icon={<Sparkles className="w-4 h-4 text-primary" />}
              />
              <MetricCard
                label="Open Tasks"
                value={adminStats.open_tasks}
                sub={`${adminStats.high_priority_tasks} high priority`}
                icon={<Activity className="w-4 h-4 text-warning" />}
              />
              <MetricCard
                label="Compliance Rate"
                value={`${adminStats.compliance_rate}%`}
                sub={`${adminStats.active_campaigns} active campaigns`}
                icon={<CheckCircle2 className="w-4 h-4 text-success" />}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Top Specialties (2 cols) */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Top Clinical Specialties</CardTitle>
                  <Badge variant="primary">{adminStats.total_products} Active Products</Badge>
                </CardHeader>
                <CardContent>
                  {adminStats.top_specialties.length === 0 ? (
                    <EmptyState title="No specialty data" description="HCP specialty distribution will appear here." />
                  ) : (
                    <div className="space-y-3">
                      {adminStats.top_specialties.map((s) => {
                        const pct = Math.min(100, Math.round((s.count / Math.max(adminStats.total_hcps, 1)) * 100));
                        return (
                          <div key={s.specialty} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-foreground">{s.specialty}</span>
                              <span className="font-mono tabular-nums text-foreground-secondary">
                                {s.count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Recent Audit Activity */}
              <Card>
                <CardHeader>
                  <CardTitle>Recent Audit Events</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => navigate("/admin/audit-logs")}>
                    View all
                  </Button>
                </CardHeader>
                <CardContent>
                  {adminStats.recent_activities.length === 0 ? (
                    <EmptyState title="No recent events" />
                  ) : (
                    <ul className="divide-y divide-border">
                      {adminStats.recent_activities.map((act) => (
                        <li key={act.id} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-foreground truncate">
                              {act.action}
                            </span>
                            <span className="text-[11px] font-mono text-foreground-secondary shrink-0">
                              #{act.id}
                            </span>
                          </div>
                          <p className="text-xs text-foreground-secondary truncate mt-0.5">
                            {act.actor}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}

        {/* PATIENT BENTO DASHBOARD */}
        {!loading && !error && role === "PATIENT" && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                label="Daily Adherence"
                value={`${adherence?.daily_adherence_rate ?? 100}%`}
                sub={`${adherence?.taken_doses ?? 0} doses taken this week`}
                icon={<CheckCircle2 className="w-4 h-4 text-success" />}
              />
              <MetricCard
                label="Today's Doses"
                value={todaySchedule.length}
                sub="Scheduled medication slots"
                icon={<Pill className="w-4 h-4 text-primary" />}
              />
              <MetricCard
                label="Appointments"
                value={appointments.length}
                sub="Clinical consultations"
                icon={<Calendar className="w-4 h-4 text-info" />}
              />
              <MetricCard
                label="Pharmacy Orders"
                value={orders.length}
                sub="Prescription fulfillments"
                icon={<ShoppingBag className="w-4 h-4 text-primary" />}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Today's Medication Schedule</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => navigate("/medications")}>
                    Open timeline
                  </Button>
                </CardHeader>
                <CardContent>
                  {todaySchedule.length === 0 ? (
                    <EmptyState
                      title="No doses scheduled today"
                      description="Your active prescriptions will appear here."
                    />
                  ) : (
                    <ul className="divide-y divide-border">
                      {todaySchedule.slice(0, 5).map((item) => (
                        <li key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {item.medicine_name}{" "}
                              <span className="text-xs font-mono text-foreground-secondary">
                                {item.strength}
                              </span>
                            </p>
                            <p className="text-xs text-foreground-secondary flex items-center gap-1.5 mt-0.5">
                              <Clock className="w-3 h-3" />
                              {item.scheduled_slot} ({item.scheduled_time})
                            </p>
                          </div>
                          <Badge
                            variant={
                              item.status === "Taken"
                                ? "success"
                                : item.status === "Skipped"
                                ? "warning"
                                : "primary"
                            }
                            dot
                          >
                            {item.status}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Recent Appointments</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => navigate("/appointments")}>
                    View all
                  </Button>
                </CardHeader>
                <CardContent>
                  {appointments.length === 0 ? (
                    <EmptyState title="No appointments" description="Book a consultation when needed." />
                  ) : (
                    <ul className="divide-y divide-border">
                      {appointments.slice(0, 4).map((a) => (
                        <li key={a.id} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-foreground truncate">
                              {a.doctor_name}
                            </span>
                            <Badge variant="default">{a.status}</Badge>
                          </div>
                          <p className="text-xs font-mono text-foreground-secondary mt-0.5">
                            {a.appointment_date} · {a.slot_time}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}

        {/* PHARMACIST BENTO DASHBOARD */}
        {!loading && !error && role === "PHARMACIST" && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              label="Dispensing Orders"
              value={orders.length}
              sub="Total prescription orders"
              icon={<ShoppingBag className="w-4 h-4 text-primary" />}
            />
            <MetricCard
              label="Inventory SKUs"
              value={inventoryCount}
              sub="Tracked formulations"
              icon={<Package className="w-4 h-4 text-info" />}
            />
            <MetricCard
              label="Low / Out of Stock"
              value={lowStockCount}
              sub="Requires reorder attention"
              icon={<AlertTriangle className="w-4 h-4 text-warning" />}
            />
          </div>
        )}

        {/* DOCTOR / SALES_REP / OTHER ROLES */}
        {!loading && !error && !["ADMIN", "PATIENT", "PHARMACIST"].includes(role) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              label="HCP Directory"
              value={hcpCount}
              sub="Registered healthcare professionals"
              icon={<Users className="w-4 h-4 text-primary" />}
            />
            {role === "DOCTOR" || role === "MEDICAL_DIRECTOR" ? (
              <MetricCard
                label="Clinical Appointments"
                value={appointments.length}
                sub="Active consultation queue"
                icon={<Calendar className="w-4 h-4 text-info" />}
              />
            ) : (
              <MetricCard
                label="Active Leads"
                value={leadCount}
                sub="Territory pipeline"
                icon={<Target className="w-4 h-4 text-info" />}
              />
            )}
            <MetricCard
              label={role === "DOCTOR" || role === "MEDICAL_DIRECTOR" ? "Medical Reports" : "Open Tasks"}
              value={role === "DOCTOR" || role === "MEDICAL_DIRECTOR" ? "Active" : taskCount}
              sub={role === "DOCTOR" || role === "MEDICAL_DIRECTOR" ? "Review diagnostic PDFs" : "Assigned follow-ups"}
              icon={<FileText className="w-4 h-4 text-primary" />}
            />
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function MetricCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string | number;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground-secondary">{label}</span>
          <span className="p-1.5 rounded-sm bg-muted">{icon}</span>
        </div>
        <p className="mt-2.5 text-[32px] font-semibold text-foreground tracking-tight tabular-nums leading-none">
          {value}
        </p>
        <p className="mt-2 text-xs text-foreground-secondary truncate">{sub}</p>
      </CardContent>
    </Card>
  );
}
