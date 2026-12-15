import React from "react";

export type BadgeVariant = "default" | "primary" | "success" | "warning" | "error" | "info";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

const badgeStyles: Record<BadgeVariant, string> = {
  default: "bg-muted text-foreground-secondary border-border",
  primary: "bg-primary-soft text-primary border-primary/20",
  success: "bg-emerald-500/10 text-success border-emerald-500/20",
  warning: "bg-amber-500/10 text-warning border-amber-500/20",
  error: "bg-red-500/10 text-error border-red-500/20",
  info: "bg-blue-500/10 text-info border-blue-500/20",
};

const dotStyles: Record<BadgeVariant, string> = {
  default: "bg-foreground-secondary",
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  info: "bg-info",
};

export function Badge({
  variant = "default",
  dot = false,
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-sm border whitespace-nowrap ${badgeStyles[variant]} ${className}`}
      {...props}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotStyles[variant]}`} aria-hidden="true" />}
      {children}
    </span>
  );
}
