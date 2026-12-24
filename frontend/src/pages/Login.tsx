import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, Lock, Mail, ArrowRight, Activity } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Button, Input, PasswordInput } from "../components/ui";
import clinicalReceptionImg from "../assets/images/auth/clinical-reception.jpg";

export default function Login() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid work or patient email address.");
      return;
    }
    if (!password || password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      await login(trimmedEmail, password);
      showToast("Signed in successfully", "success");
      navigate("/dashboard", { replace: true });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Invalid email or password. Please verify your credentials.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background text-foreground">
      {/* Left: Authentication Form */}
      <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-surface">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-primary flex items-center justify-center text-white dark:text-[#0B1413] font-semibold text-sm">
            M
          </div>
          <div>
            <span className="text-sm font-semibold text-foreground tracking-tight">
              MedIntel
            </span>
            <span className="ml-2 text-[11px] font-mono px-1.5 py-0.5 rounded-sm bg-primary-soft text-primary">
              CRM
            </span>
          </div>
        </div>

        <div className="w-full max-w-sm mx-auto my-12">
          <div className="mb-7">
            <h1 className="text-[28px] font-semibold text-foreground tracking-tight leading-tight">
              Sign in to workspace
            </h1>
            <p className="mt-1.5 text-sm text-foreground-secondary">
              Access clinical detailing, prescriptions, and healthcare operations.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3 rounded-md border border-error/30 bg-red-500/10 text-xs text-error font-medium"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="name@organization.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              leftIcon={<Mail className="w-4 h-4" />}
              required
            />

            <PasswordInput
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
              required
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              rightIcon={<ArrowRight className="w-4 h-4" />}
              className="w-full mt-2"
            >
              Sign in
            </Button>
          </form>
        </div>

        <div className="flex items-center justify-between text-xs text-foreground-secondary border-t border-border pt-4">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-primary" />
            CDSCO & DPDPA 2023 Compliant
          </span>
          <span className="font-mono">v2.0</span>
        </div>
      </div>

      {/* Right: Restrained Clinical Enterprise Panel (Desktop only) */}
      <div className="hidden lg:flex flex-col justify-between p-14 bg-[#0F766E] text-white relative overflow-hidden">
        <img
          src={clinicalReceptionImg}
          alt="Modern Indian clinical reception and hospital lobby"
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none"
        />
        <div
          className="absolute inset-0 bg-[#0F766E]/75 pointer-events-none"
        />

        <div className="relative z-10 flex items-center gap-2 text-xs font-medium text-teal-100">
          <Activity className="w-4 h-4" />
          <span>Clinical Enterprise Platform</span>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h2 className="text-3xl font-semibold tracking-tight leading-snug">
            Structured clinical operations for pharmaceutical teams and care providers.
          </h2>
          <p className="text-sm text-teal-100/90 leading-relaxed">
            Unified workspace for HCP detailing, digital prescriptions, medication adherence tracking, and Schedule H1 pharmacy compliance.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15">
            <div>
              <p className="text-xs text-teal-200">Access Control</p>
              <p className="text-sm font-medium mt-0.5">Role-Based RBAC</p>
            </div>
            <div>
              <p className="text-xs text-teal-200">Auditability</p>
              <p className="text-sm font-medium mt-0.5">Immutable Audit Trail</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-teal-200">
          MedIntel Healthcare Systems
        </div>
      </div>
    </div>
  );
}
