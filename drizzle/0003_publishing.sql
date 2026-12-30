ALTER TYPE "public"."post_status" ADD VALUE 'publishing';--> statement-breakpoint
ALTER TYPE "public"."post_status" ADD VALUE 'unknown';--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "publish_attempt" uuid;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "publish_started_at" timestamp with time zone;