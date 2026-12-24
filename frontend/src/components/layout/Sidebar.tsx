import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Building2,
  Pill,
  Calendar,
  FileText,
  Sparkles,
  History,
  Target,
  CheckSquare,
  Megaphone,
  MessageSquare,
  PlugZap,
  ShoppingBag,
  Package,
  MapPin,
  BarChart3,
  UserCog,
  ShieldCheck,
  LogOut,
  X,
  Activity,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: string[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Workspace",
    items: [
      { label: "Overview", to: "/dashboard", icon: LayoutDashboard },
      { label: "Medication Reminders", to: "/medications", icon: Pill, roles: ["PATIENT", "DOCTOR", "MEDICAL_DIRECTOR", "ADMIN"] },
      { label: "Appointments", to: "/appointments", icon: Calendar, roles: ["PATIENT", "DOCTOR", "MEDICAL_DIRECTOR", "ADMIN"] },
      { label: "Medical Reports", to: "/medical-reports", icon: FileText, roles: ["PATIENT", "DOCTOR", "MEDICAL_DIRECTOR", "ADMIN"] },
      { label: "Medicines", to: "/products", icon: Activity },
    ],
  },
  {
    title: "Clinical & CRM",
    items: [
      { label: "HCP Directory", to: "/hcps", icon: Users, roles: ["ADMIN", "MEDICAL_DIRECTOR", "DOCTOR", "SALES_REP"] },
      { label: "HCO Directory", to: "/hcos", icon: Building2, roles: ["ADMIN", "MEDICAL_DIRECTOR", "DOCTOR", "SALES_REP", "PHARMACIST"] },
      { label: "Log Visit (AI)", to: "/log-interaction", icon: Sparkles, roles: ["ADMIN", "MEDICAL_DIRECTOR", "DOCTOR", "SALES_REP"] },
      { label: "Interactions", to: "/interactions", icon: History, roles: ["ADMIN", "MEDICAL_DIRECTOR", "DOCTOR", "SALES_REP"] },
      { label: "Tasks", to: "/tasks", icon: CheckSquare, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP", "DOCTOR"] },
      { label: "Campaigns", to: "/campaigns", icon: Megaphone, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"] },
    ],
  },
  {
    title: "Lead Pipelines",
    items: [
      { label: "Overview", to: "/leads/overview", icon: LayoutDashboard, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"] },
      { label: "Meta Ads", to: "/leads/meta-ads", icon: Megaphone, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"] },
      { label: "Google Analytics", to: "/leads/google-analytics", icon: BarChart3, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"] },
      { label: "WhatsApp Inbox", to: "/leads/whatsapp-inbox", icon: MessageSquare, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"] },
      { label: "Lead Pipeline", to: "/leads", icon: Target, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"] },
      { label: "Integrations", to: "/leads/integrations", icon: PlugZap, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"] },
    ],
  },
  {
    title: "Pharmacy & Services",
    items: [
      { label: "Pharmacy Orders", to: "/pharmacy-orders", icon: ShoppingBag, roles: ["PATIENT", "PHARMACIST", "ADMIN", "MEDICAL_DIRECTOR"] },
      { label: "Retail Inventory", to: "/pharmacy-inventory", icon: Package, roles: ["PHARMACIST", "ADMIN"] },
      { label: "Nearby Healthcare", to: "/nearby-healthcare", icon: MapPin },
    ],
  },
  {
    title: "Management",
    items: [
      { label: "Reports & Analytics", to: "/reports", icon: BarChart3, roles: ["ADMIN", "MEDICAL_DIRECTOR", "SALES_REP"] },
      { label: "User Management", to: "/admin/users", icon: UserCog, roles: ["ADMIN"] },
      { label: "Audit Logs", to: "/admin/audit-logs", icon: ShieldCheck, roles: ["ADMIN", "COMPLIANCE_OFFICER"] },
    ],
  },
];

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function Sidebar({ collapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const { user, logout } = useAuth();
  const role = user?.role || "PATIENT";

  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((g) => g.items.length > 0);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-surface border-r border-border select-none">
      {/* Brand */}
      <div className={`h-14 flex items-center border-b border-border px-3.5 shrink-0 ${collapsed ? "justify-center" : "justify-between"}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center text-white dark:text-[#0B1413] font-semibold text-sm shrink-0">
            M
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate leading-tight">
                MedIntel
              </p>
              <p className="text-[11px] text-foreground-secondary truncate leading-tight">
                Clinical Enterprise
              </p>
            </div>
          )}
        </div>
        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden p-1.5 rounded-sm text-foreground-secondary hover:text-foreground hover:bg-muted"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5" aria-label="Main navigation">
        {visibleGroups.map((group) => (
          <div key={group.title}>
            {!collapsed && (
              <p className="px-2.5 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-foreground-secondary">
                {group.title}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === "/leads"}
                      onClick={onCloseMobile}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors duration-150 ${
                          collapsed ? "justify-center" : ""
                        } ${
                          isActive
                            ? "bg-primary-soft text-primary"
                            : "text-foreground-secondary hover:text-foreground hover:bg-muted"
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* User Footer */}
      <div className="p-2.5 border-t border-border shrink-0">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md bg-muted/60">
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground truncate">
                {user?.full_name || "Clinical User"}
              </p>
              <p className="text-[11px] font-mono text-foreground-secondary truncate">
                {role}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-sm text-foreground-secondary hover:text-error hover:bg-surface transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="w-full flex items-center justify-center p-2 rounded-md text-foreground-secondary hover:text-error hover:bg-muted transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
