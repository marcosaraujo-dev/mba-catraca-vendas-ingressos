CREATE TYPE "public"."ticket_status" AS ENUM('pending', 'confirmed', 'declined', 'cancelled', 'refunded');--> statement-breakpoint
CREATE TABLE "gateway_jobs" (
	"ticket_id" text PRIMARY KEY NOT NULL,
	"approve" boolean NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"event_id" text NOT NULL,
	"buyer_user_id" text,
	"buyer_email" text NOT NULL,
	"price_cents" integer NOT NULL,
	"status" "ticket_status" DEFAULT 'pending' NOT NULL,
	"checked_in_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tickets_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "gateway_jobs" ADD CONSTRAINT "gateway_jobs_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_buyer_user_id_users_id_fk" FOREIGN KEY ("buyer_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gateway_jobs_pending_due_at_idx" ON "gateway_jobs" USING btree ("due_at") WHERE "gateway_jobs"."processed_at" is null;--> statement-breakpoint
CREATE INDEX "tickets_event_id_status_idx" ON "tickets" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "tickets_buyer_user_id_idx" ON "tickets" USING btree ("buyer_user_id");