import type { ReactNode } from "react";
import { Icon } from "./icon";

const icons = {
  info: "info",
  success: "check-circle",
  warning: "alert-triangle",
  danger: "alert-circle",
} as const;

interface AlertProps {
  tone: keyof typeof icons;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

/** An inline message: what happened, then what to do about it. */
export function Alert({ tone, title, children, action }: AlertProps) {
  const urgent = tone === "danger" || tone === "warning";
  return (
    <div className={`cm-alert cm-alert--${tone}`} role={urgent ? "alert" : "status"}>
      <span className="cm-alert__icon">
        <Icon name={icons[tone]} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-bold">{title}</p>
        {children && <div className="text-sm leading-[21px]">{children}</div>}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}
