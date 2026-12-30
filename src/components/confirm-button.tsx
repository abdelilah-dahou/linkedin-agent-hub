"use client";

import { type ReactNode, useId, useRef } from "react";
import { SubmitButton } from "./submit-button";

interface ConfirmButtonProps {
  /** The button's words, repeated on the button that confirms. */
  label: string;
  title: string;
  /** What will happen, in the dialog. */
  children: ReactNode;
  action: (form: FormData) => Promise<void>;
  /** Hidden values sent with the action. */
  fields: Record<string, string>;
  variant: "primary" | "danger";
}

/** A button for something that cannot be undone: it asks first, in a dialog. */
export function ConfirmButton({ label, title, children, action, fields, variant }: ConfirmButtonProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button type="button" className={`cm-btn cm-btn--${variant}`} onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog ref={dialog} className="cm-modal" aria-labelledby={titleId}>
        <form
          className="flex flex-col gap-4"
          action={async (form) => {
            await action(form);
            dialog.current?.close();
          }}
        >
          <h2 id={titleId} className="cm-h3">
            {title}
          </h2>
          <div className="text-muted">{children}</div>
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="cm-btn cm-btn--secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <SubmitButton variant={variant}>{label}</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}
