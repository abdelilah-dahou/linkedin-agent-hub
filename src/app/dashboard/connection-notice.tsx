import { Alert } from "@/components/alert";
import { formatDate } from "@/components/format";
import { requireOwner } from "@/server/auth/owner";
import { getDb } from "@/server/db";
import { connectionStatus } from "@/server/linkedin/connection";

const reconnect = (
  <a href="/auth/linkedin" className="cm-btn cm-btn--secondary">
    Reconnect LinkedIn
  </a>
);

/** Tells the owner whether posts can go out, and how to fix it when they cannot. */
export async function ConnectionNotice() {
  await requireOwner();
  const { state, name, expiresAt } = await connectionStatus(getDb());
  if (state === "missing" || !expiresAt) {
    return (
      <Alert tone="warning" title="LinkedIn is not connected" action={reconnect}>
        Approved posts cannot be published until you connect.
      </Alert>
    );
  }
  if (state === "expired") {
    return (
      <Alert tone="danger" title="LinkedIn access has ended" action={reconnect}>
        Approved posts cannot be published until you reconnect. Your drafts are safe.
      </Alert>
    );
  }
  if (state === "expiring") {
    return (
      <Alert tone="warning" title={`LinkedIn access ends on ${formatDate(expiresAt)}`} action={reconnect}>
        LinkedIn limits access to 60 days. Reconnect now to avoid interruptions.
      </Alert>
    );
  }
  return (
    <p className="text-[13px] leading-5 text-muted">
      Connected to LinkedIn{name ? ` as ${name}` : ""}. Access lasts until {formatDate(expiresAt)}.
    </p>
  );
}
