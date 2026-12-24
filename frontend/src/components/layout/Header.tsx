import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Monitor,
  Search,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTheme, type ThemePreference } from "../../context/ThemeContext";
import { Dialog } from "../ui/Dialog";

interface HeaderProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
}

const ROUTE_LABELS: Record<string, string> = {
  "/dashboard": "Overview",
  "/medications": "Medication Reminders",
  "/appointments": "Appointments",
  "/medical-reports": "Medical Reports",
  "/products": "Medicines",
  "/hcps": "HCP Directory",
  "/hcos": "HCO Directory",
  "/log-interaction": "Log Visit (AI)",
  "/interactions": "Interaction History",
  "/leads": "Lead Pipeline",
  "/tasks": "Tasks",
  "/campaigns": "Campaigns",
  "/pharmacy-orders": "Pharmacy Orders",
  "/pharmacy-inventory": "Retail Inventory",
  "/nearby-healthcare": "Nearby Healthcare",
  "/reports": "Reports & Analytics",
  "/admin/users": "User Management",
  "/admin/audit-logs": "Audit Logs",
};

const QUICK_ROUTES = Object.entries(ROUTE_LABELS).map(([path, label]) => ({
  path,
  label,
}));

export default function Header({
  collapsed,
  onToggleCollapse,
  onOpenMobile,
}: HeaderProps) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const currentLabel = ROUTE_LABELS[location.pathname] || "Workspace";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const cycleTheme = () => {
    const order: ThemePreference[] = ["light", "dark", "system"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  };

  const filteredRoutes = QUICK_ROUTES.filter((r) =>
    r.label.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <>
      <header className="sticky top-0 z-30 h-14 bg-surface/95 backdrop-blur-sm border-b border-border px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0">
        {/* Left: Sidebar toggles & Breadcrumbs */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobile}
            aria-label="Open navigation"
            className="lg:hidden p-2 rounded-md text-foreground-secondary hover:text-foreground hover:bg-muted transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:inline-flex p-1.5 rounded-md text-foreground-secondary hover:text-foreground hover:bg-muted transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
            <span className="text-foreground-secondary hidden sm:inline">MedIntel</span>
            <ChevronRight className="w-3.5 h-3.5 text-foreground-secondary hidden sm:inline shrink-0" />
            <span className="font-medium text-foreground truncate">{currentLabel}</span>
          </nav>
        </div>

        {/* Right: Search, Theme, User */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden sm:inline-flex items-center gap-2 h-8 px-2.5 rounded-md border border-border bg-background text-xs text-foreground-secondary hover:text-foreground hover:border-foreground-secondary/40 transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Quick jump...</span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-muted rounded border border-border">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            title={`Theme: ${theme}`}
            aria-label={`Switch theme (current: ${theme})`}
            className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-border bg-surface text-xs font-medium text-foreground-secondary hover:text-foreground hover:bg-muted transition-colors"
          >
            {theme === "light" && <Sun className="w-3.5 h-3.5" />}
            {theme === "dark" && <Moon className="w-3.5 h-3.5" />}
            {theme === "system" && <Monitor className="w-3.5 h-3.5" />}
            <span className="hidden md:inline capitalize">{theme}</span>
          </button>

          <div className="hidden md:flex items-center gap-2 pl-2 border-l border-border">
            <div className="text-right">
              <p className="text-xs font-medium text-foreground leading-tight">
                {user?.full_name || "User"}
              </p>
              <p className="text-[11px] font-mono text-foreground-secondary leading-tight">
                {user?.role || "GUEST"}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-md text-foreground-secondary hover:text-error hover:bg-muted transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <Dialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Quick Navigation"
        description="Jump to any clinical or CRM workspace"
        maxWidth="sm"
      >
        <input
          type="text"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type a page name..."
          className="w-full h-10 px-3 mb-3 rounded-md border border-border bg-background text-sm text-foreground placeholder:text-foreground-secondary"
        />
        <ul className="space-y-1 max-h-64 overflow-y-auto">
          {filteredRoutes.map((r) => (
            <li key={r.path}>
              <button
                type="button"
                onClick={() => {
                  navigate(r.path);
                  setSearchOpen(false);
                  setQuery("");
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-sm text-foreground hover:bg-primary-soft hover:text-primary transition-colors text-left"
              >
                <span>{r.label}</span>
                <span className="text-xs font-mono text-foreground-secondary">{r.path}</span>
              </button>
            </li>
          ))}
          {filteredRoutes.length === 0 && (
            <li className="py-6 text-center text-xs text-foreground-secondary">
              No matching workspaces
            </li>
          )}
        </ul>
      </Dialog>
    </>
  );
}
