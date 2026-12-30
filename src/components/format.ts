const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "12 Dec 2026", in UTC so the server and every device agree. */
export function formatDate(value: Date): string {
  return date.format(value);
}
