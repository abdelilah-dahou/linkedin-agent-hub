import { Badge } from "@/components/badge";
import type { posts } from "@/server/db/schema";

const labels = {
  pending: ["warning", "Waiting for you"],
  approved: ["info", "Approved"],
  rejected: ["neutral", "Rejected"],
  published: ["success", "Published"],
  failed: ["red", "Not published"],
  publishing: ["info", "Being published"],
  unknown: ["red", "Check on LinkedIn"],
} as const;

export function PostStatus({ status }: { status: typeof posts.$inferSelect.status }) {
  const [tone, label] = labels[status];
  return <Badge tone={tone}>{label}</Badge>;
}
