const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "12 Dec 2026", in UTC so the server and every device agree. */
export function formatDate(value: Date): string {
  return date.format(value);
}

const time = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** "12 Dec 2026, 14:05 UTC" */
export function formatTime(value: Date): string {
  return `${time.format(value)} UTC`;
}
