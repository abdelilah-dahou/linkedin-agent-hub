"use client";

import { useState } from "react";

/** Copies `text`. Says so, or says that the browser refused, so the owner can copy by hand. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
    setTimeout(() => setResult(null), 2500);
  }

  return (
    <button type="button" className="cm-btn cm-btn--secondary" onClick={copy}>
      <span aria-live="polite">
        {result === "copied" ? "Copied" : result === "failed" ? "Select the text to copy it" : label}
      </span>
    </button>
  );
}
