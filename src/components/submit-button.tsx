"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

interface SubmitButtonProps {
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger";
}

/** Submits its form, and cannot be pressed again while the form is being sent. */
export function SubmitButton({ children, variant = "primary" }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`cm-btn cm-btn--${variant}`} disabled={pending} aria-busy={pending}>
      {children}
    </button>
  );
}
