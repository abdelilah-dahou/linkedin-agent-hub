type Tone = "neutral" | "red" | "success" | "warning" | "info";

/** A small status label. The dot and the word carry the meaning, not the colour alone. */
export function Badge({ tone, children }: { tone: Tone; children: string }) {
  return <span className={`cm-badge cm-badge--${tone}`}>{children}</span>;
}
