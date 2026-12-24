import type { ComponentType } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  PlugZap,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Megaphone,
  BarChart3,
  MessageSquare,
  RotateCcw,
  Lock,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorState,
  Skeleton,
} from "../../components/ui";
import { HospitalMarketingShell } from "../../components/hospital-marketing/HospitalMarketingShell";
import {
  type IntegrationItem,
  type SyncLogItem,
  extractApiError,
  formatRelativeOrDate,
  hospitalMarketingApi,
} from "../../services/hospitalMarketingApi";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

const PROVIDER_META_UI: Record<
  string,
  { icon: ComponentType<{ className?: string }>; accent: string; futureApi: string }
> = {
  meta_ads: {
    icon: Megaphone,
    accent: "text-[#1877F2]",
    futureApi: "Meta Marketing API + Lead Ads Webhooks (App ID, System User Token, Verify Token)",
  },
  google_analytics: {
    icon: BarChart3,
    accent: "text-[#D97706]",
    futureApi: "Google Analytics Data API v1beta for GA4 (Service Account / OAuth2 + Property ID)",
  },
  whatsapp_business: {
    icon: MessageSquare,
    accent: "text-[#16A34A]",
    futureApi: "WhatsApp Business Platform Cloud API + Webhooks (WABA ID, Phone Number ID, Permanent Token)",
  },
};

export default function HospitalIntegrationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canDemo = user?.role === "ADMIN" || user?.role === "MEDICAL_DIRECTOR";

  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [logs, setLogs] = useState<SyncLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await hospitalMarketingApi.getIntegrations();
      setIntegrations(res.items || []);
      setLogs(res.recent_logs || []);
    } catch (err: unknown) {
      setError(extractApiError(err, "Failed to load hospital integrations."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  const handleSync = async (provider: string, injectFailure: boolean) => {
    const key = `${provider}:${injectFailure ? "fail" : "ok"}`;
    setBusyKey(key);
    try {
      const res = await hospitalMarketingApi.syncProvider(provider, injectFailure);
      const status = res.sync_log?.status;
      showToast(
        res.sync_log?.error_detail || res.sync_log?.summary || "Sync processed",
        status === "FAILED" ? "warning" : "success"
      );
      await loadData();
    } catch (err: unknown) {
      showToast(extractApiError(err, "Synchronisation action failed"), "error");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <DashboardLayout
      title="Hospital Marketing Integrations"
      subtitle="Simulated Demo / Sandbox adapters for Aarogya Multispeciality Hospital (HOSP-001)"
    >
      <HospitalMarketingShell onDataChanged={loadData} />

      <div className="mb-5 p-3.5 rounded-lg border border-border bg-surface flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-foreground-secondary max-w-3xl">
          <FlaskConical className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-foreground">
              Demo Mode Active — No Live External Connections:
            </span>{" "}
            All three integrations run against deterministic mock adapters backed by PostgreSQL.
            No real Meta Ads, Google Analytics, or WhatsApp Cloud API credentials are requested or stored.
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadData}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh Status
        </Button>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={loadData} />
      ) : loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* 3 Integration Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {integrations.map((integ) => {
              const meta = PROVIDER_META_UI[integ.provider] || {
                icon: PlugZap,
                accent: "text-primary",
                futureApi: "Platform API",
              };
              const Icon = meta.icon;
              const isFailed = integ.sync_status === "Failed";

              return (
                <Card key={integ.id} className="flex flex-col justify-between">
                  <div>
                    <CardHeader>
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-md bg-muted flex items-center justify-center">
                          <Icon className={`w-4 h-4 ${meta.accent}`} />
                        </div>
                        <div>
                          <CardTitle>{integ.display_name}</CardTitle>
                          <p className="text-[11px] font-mono text-foreground-secondary">
                            {integ.integration_mode}
                          </p>
                        </div>
                      </div>
                      <Badge variant="warning">Demo Mode</Badge>
                    </CardHeader>

                    <CardContent className="space-y-3 text-xs">
                      <div className="space-y-2">
                        <InfoRow
                          label={
                            integ.provider === "google_analytics"
                              ? "Demo Property Name"
                              : integ.provider === "whatsapp_business"
                              ? "Demo Business Account"
                              : "Demo Account Name"
                          }
                          value={integ.account_name}
                        />
                        <InfoRow
                          label={
                            integ.provider === "google_analytics"
                              ? "Property ID"
                              : integ.provider === "whatsapp_business"
                              ? "WABA Account ID"
                              : "Account ID"
                          }
                          value={integ.account_id}
                          mono
                        />
                        {integ.website_identifier && (
                          <InfoRow label="Website Identifier" value={integ.website_identifier} mono />
                        )}
                        {integ.phone_identifier && (
                          <InfoRow label="Synthetic Phone ID" value={integ.phone_identifier} mono />
                        )}
                        {integ.campaign_count !== undefined && (
                          <InfoRow label="Campaign Count" value={String(integ.campaign_count)} mono />
                        )}
                        {integ.days_of_data !== undefined && (
                          <InfoRow label="Days of Analytics" value={`${integ.days_of_data} days`} mono />
                        )}
                        {integ.conversation_count !== undefined && (
                          <InfoRow
                            label="Conversation Count"
                            value={String(integ.conversation_count)}
                            mono
                          />
                        )}
                        <InfoRow label="Last Simulated Sync" value={formatRelativeOrDate(integ.last_sync_at)} mono />
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-foreground-secondary">Sync Status</span>
                          <Badge variant={isFailed ? "error" : "success"} dot>
                            {isFailed ? (
                              <span className="inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" /> Failed (Simulated)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Synced (Simulated)
                              </span>
                            )}
                          </Badge>
                        </div>
                      </div>

                      {isFailed && integ.last_error_message && (
                        <div className="p-2.5 rounded-md border border-error/30 bg-red-500/5 text-[11px] text-error">
                          {integ.last_error_message}
                        </div>
                      )}

                      <div className="p-2.5 rounded-md bg-muted/50 border border-border text-[11px] text-foreground-secondary flex items-start gap-2">
                        <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-foreground-secondary" />
                        <span>
                          <strong className="text-foreground">Future Live Target:</strong>{" "}
                          {meta.futureApi}
                        </span>
                      </div>
                    </CardContent>
                  </div>

                  <div className="px-5 py-3.5 border-t border-border flex flex-wrap items-center gap-2 bg-muted/20">
                    <Button
                      variant={isFailed ? "primary" : "outline"}
                      size="sm"
                      loading={busyKey === `${integ.provider}:ok`}
                      disabled={busyKey !== null}
                      onClick={() => handleSync(integ.provider, false)}
                      leftIcon={
                        isFailed ? (
                          <RotateCcw className="w-3.5 h-3.5" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {isFailed ? "Retry Sync" : "Sync Now"}
                    </Button>
                    {canDemo && (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={busyKey === `${integ.provider}:fail`}
                        disabled={busyKey !== null}
                        onClick={() => handleSync(integ.provider, true)}
                        leftIcon={<AlertTriangle className="w-3.5 h-3.5 text-warning" />}
                      >
                        Simulate Failure
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Sync Audit History */}
          <Card>
            <CardHeader>
              <CardTitle>Simulated Synchronisation Log</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 text-foreground-secondary border-b border-border">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Sync ID</th>
                    <th className="py-2.5 px-3 font-medium">Provider</th>
                    <th className="py-2.5 px-3 font-medium">Trigger</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium text-right">Records</th>
                    <th className="py-2.5 px-3 font-medium">Summary</th>
                    <th className="py-2.5 px-4 font-medium text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-muted/40">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-foreground">
                        {log.sync_code}
                      </td>
                      <td className="py-2.5 px-3 font-medium">{log.provider}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-foreground-secondary">
                        {log.trigger_type}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant={log.status === "SUCCESS" ? "success" : "error"}>
                          {log.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {log.records_processed}
                      </td>
                      <td className="py-2.5 px-3 text-foreground-secondary max-w-md">
                        {log.error_detail || log.summary}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[11px] text-foreground-secondary">
                        {formatRelativeOrDate(log.completed_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}

function InfoRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-foreground-secondary">{label}</span>
      <span className={`text-foreground font-medium text-right ${mono ? "font-mono text-[11px]" : ""}`}>
        {value}
      </span>
    </div>
  );
}
