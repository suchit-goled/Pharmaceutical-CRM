import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Megaphone,
  BarChart3,
  MessageSquare,
  Kanban,
  PlugZap,
  RefreshCw,
  FlaskConical,
  AlertTriangle,
  PlusCircle,
  MapPin,
} from "lucide-react";
import { Badge, Button } from "../ui";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { extractApiError, hospitalMarketingApi } from "../../services/hospitalMarketingApi";

const SUBMODULES = [
  { label: "Overview", to: "/leads/overview", icon: LayoutDashboard },
  { label: "Meta Ads", to: "/leads/meta-ads", icon: Megaphone },
  { label: "Google Analytics", to: "/leads/google-analytics", icon: BarChart3 },
  { label: "WhatsApp Inbox", to: "/leads/whatsapp-inbox", icon: MessageSquare },
  { label: "Lead Pipeline", to: "/leads", icon: Kanban, end: true },
  { label: "Integrations", to: "/leads/integrations", icon: PlugZap },
];

interface HospitalMarketingShellProps {
  onDataChanged?: () => void;
  showDemoControls?: boolean;
}

export function HospitalMarketingShell({
  onDataChanged,
  showDemoControls = true,
}: HospitalMarketingShellProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [busyEvent, setBusyEvent] = useState<string | null>(null);

  const canDemo = user?.role === "ADMIN" || user?.role === "MEDICAL_DIRECTOR";

  const runDemo = async (
    eventType: "sync_all" | "meta_lead" | "website_enquiry" | "whatsapp_message" | "sync_failure"
  ) => {
    setBusyEvent(eventType);
    try {
      const res = await hospitalMarketingApi.triggerDemoEvent({ event_type: eventType });
      showToast(res.message || "Simulated event processed", eventType === "sync_failure" ? "warning" : "success");
      onDataChanged?.();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Demo action failed"), "error");
    } finally {
      setBusyEvent(null);
    }
  };

  return (
    <div className="space-y-4 mb-6">
      {/* Hospital Context + Submodule Tabs */}
      <div className="bg-surface border border-border rounded-lg p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-primary-soft text-primary border border-primary/20">
              HOSP-001
            </span>
            <span className="text-sm font-semibold text-foreground">
              Aarogya Multispeciality Hospital
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-foreground-secondary">
              <MapPin className="w-3.5 h-3.5" /> Bengaluru
            </span>
            <Badge variant="warning" dot>
              <FlaskConical className="w-3 h-3" /> Demo / Sandbox
            </Badge>
          </div>

          {showDemoControls && canDemo && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                loading={busyEvent === "sync_all"}
                disabled={busyEvent !== null}
                onClick={() => runDemo("sync_all")}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Sync All
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={busyEvent === "meta_lead"}
                disabled={busyEvent !== null}
                onClick={() => runDemo("meta_lead")}
                leftIcon={<PlusCircle className="w-3.5 h-3.5 text-[#1877F2]" />}
              >
                Sim Meta Lead
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={busyEvent === "website_enquiry"}
                disabled={busyEvent !== null}
                onClick={() => runDemo("website_enquiry")}
                leftIcon={<PlusCircle className="w-3.5 h-3.5 text-[#D97706]" />}
              >
                Sim Web Enquiry
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={busyEvent === "whatsapp_message"}
                disabled={busyEvent !== null}
                onClick={() => runDemo("whatsapp_message")}
                leftIcon={<PlusCircle className="w-3.5 h-3.5 text-[#16A34A]" />}
              >
                Sim WhatsApp Msg
              </Button>
              <Button
                variant="ghost"
                size="sm"
                loading={busyEvent === "sync_failure"}
                disabled={busyEvent !== null}
                onClick={() => runDemo("sync_failure")}
                leftIcon={<AlertTriangle className="w-3.5 h-3.5 text-warning" />}
              >
                Sim Failure
              </Button>
            </div>
          )}
        </div>

        {/* Submodule navigation strip */}
        <div className="flex items-center gap-1 overflow-x-auto pt-2 border-t border-border">
          {SUBMODULES.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-primary text-white dark:text-[#0B1413]"
                      : "text-foreground-secondary hover:text-foreground hover:bg-muted"
                  }`
                }
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </NavLink>
            );
          })}
        </div>
      </div>
    </div>
  );
}
