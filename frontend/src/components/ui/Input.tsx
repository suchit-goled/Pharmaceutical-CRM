import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className = "", label, error, helperText, leftIcon, id, ...props }, ref) => {
    const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, "-")}` : undefined);
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-foreground mb-1.5"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-secondary pointer-events-none">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={`w-full h-10 bg-surface text-foreground text-sm rounded-md border transition-colors duration-150 placeholder:text-foreground-secondary/70 disabled:opacity-50 disabled:bg-muted ${
              leftIcon ? "pl-9 pr-3" : "px-3"
            } ${
              error
                ? "border-error focus:border-error"
                : "border-border focus:border-primary"
            } ${className}`}
            aria-invalid={Boolean(error)}
            {...props}
          />
        </div>
        {error && <p className="mt-1 text-xs text-error">{error}</p>}
        {!error && helperText && (
          <p className="mt-1 text-xs text-foreground-secondary">{helperText}</p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";

export const PasswordInput = React.forwardRef<HTMLInputElement, Omit<InputProps, "type">>(
  ({ className = "", label, error, helperText, leftIcon, id, ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, "-")}` : undefined);

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-foreground mb-1.5"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground-secondary pointer-events-none">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            type={visible ? "text" : "password"}
            className={`w-full h-10 bg-surface text-foreground text-sm rounded-md border transition-colors duration-150 placeholder:text-foreground-secondary/70 disabled:opacity-50 ${
              leftIcon ? "pl-9 pr-10" : "pl-3 pr-10"
            } ${
              error
                ? "border-error focus:border-error"
                : "border-border focus:border-primary"
            } ${className}`}
            aria-invalid={Boolean(error)}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-foreground-secondary hover:text-foreground rounded-sm transition-colors"
          >
            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {error && <p className="mt-1 text-xs text-error">{error}</p>}
        {!error && helperText && (
          <p className="mt-1 text-xs text-foreground-secondary">{helperText}</p>
        )}
      </div>
    );
  }
);
PasswordInput.displayName = "PasswordInput";
