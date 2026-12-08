CREATE TYPE "public"."agrement" AS ENUM('public', 'agree', 'en_cours', 'non_agree', 'non_renseigne');--> statement-breakpoint
CREATE TYPE "public"."link_type" AS ENUM('public', 'field_agent', 'representative');--> statement-breakpoint
CREATE TYPE "public"."position_precision" AS ENUM('gps', 'rue', 'quartier', 'manual');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'agent');--> statement-breakpoint
CREATE TYPE "public"."school_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."submission_status" AS ENUM('awaiting_consensus', 'queued', 'grouped', 'validated', 'rejected');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text,
	"actor_label" text NOT NULL,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"changes" jsonb,
	"prev_hash" text NOT NULL,
	"hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contribution_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"type" "link_type" NOT NULL,
	"label" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"departements" text[] DEFAULT '{}'::text[] NOT NULL,
	"max_submissions" integer,
	"school_id" uuid,
	"rule_version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contribution_links_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "infrastructure_types" (
	"id" serial PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"sort_order" integer DEFAULT 100 NOT NULL,
	CONSTRAINT "infrastructure_types_label_unique" UNIQUE("label")
);
--> statement-breakpoint
CREATE TABLE "link_rules" (
	"link_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"mode" text NOT NULL,
	"validators" text NOT NULL,
	"min_matches" integer NOT NULL,
	"threshold" integer NOT NULL,
	"position_tolerance_m" integer NOT NULL,
	"number_tolerance_pct" integer NOT NULL,
	"required_fields" text[] NOT NULL,
	"on_consensus" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "link_rules_link_id_version_pk" PRIMARY KEY("link_id","version")
);
--> statement-breakpoint
CREATE TABLE "login_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox_emails" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"to" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "school_exams" (
	"school_id" uuid NOT NULL,
	"exam" text NOT NULL,
	"session" text NOT NULL,
	"registered" integer,
	"registered_girls" integer,
	"passed" integer,
	"passed_girls" integer,
	CONSTRAINT "school_exams_school_id_exam_session_pk" PRIMARY KEY("school_id","exam","session")
);
--> statement-breakpoint
CREATE TABLE "school_headcounts" (
	"school_id" uuid NOT NULL,
	"school_year" text NOT NULL,
	"students_total" integer,
	"students_girls" integer,
	"teachers_total" integer,
	"teachers_women" integer,
	"admin_total" integer,
	"admin_women" integer,
	CONSTRAINT "school_headcounts_school_id_school_year_pk" PRIMARY KEY("school_id","school_year")
);
--> statement-breakpoint
CREATE TABLE "school_infrastructure" (
	"school_id" uuid NOT NULL,
	"type_id" integer NOT NULL,
	"quantity" integer,
	CONSTRAINT "school_infrastructure_school_id_type_id_pk" PRIMARY KEY("school_id","type_id")
);
--> statement-breakpoint
CREATE TABLE "school_positions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"school_id" uuid NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"approximate" boolean NOT NULL,
	"precision" "position_precision" NOT NULL,
	"source" text,
	"set_by" text NOT NULL,
	"set_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"acronym" text,
	"nature" text DEFAULT 'Privé' NOT NULL,
	"agrement" "agrement" DEFAULT 'non_renseigne' NOT NULL,
	"agrement_detail" text,
	"arrete_number" text,
	"arrete_date" date,
	"arrete_scan_key" text,
	"conventionnement" text,
	"departement" text NOT NULL,
	"arrondissement" smallint,
	"arrondissement_inferred" boolean DEFAULT false NOT NULL,
	"address" text,
	"phones" text[] DEFAULT '{}'::text[] NOT NULL,
	"email" text,
	"hours" text,
	"capacity" integer,
	"cycles" text,
	"levels" text[] DEFAULT '{}'::text[] NOT NULL,
	"lycee_levels" text,
	"lycee_series" text[] DEFAULT '{}'::text[] NOT NULL,
	"college_levels" text,
	"college_filieres" text,
	"source" text,
	"status" "school_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "schools_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"link_id" uuid NOT NULL,
	"rule_version" integer NOT NULL,
	"school_id" uuid,
	"departement" text NOT NULL,
	"payload" jsonb NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"gps_accuracy" double precision,
	"position_method" text,
	"contact" jsonb,
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"device_hash" text,
	"ip_hash" text,
	"status" "submission_status" NOT NULL,
	"group_ref" uuid,
	"decision" jsonb,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"reject_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"role" "user_role" NOT NULL,
	"departements" text[] DEFAULT '{}'::text[] NOT NULL,
	"password_hash" text,
	"active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "contribution_links" ADD CONSTRAINT "contribution_links_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contribution_links" ADD CONSTRAINT "contribution_links_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_rules" ADD CONSTRAINT "link_rules_link_id_contribution_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."contribution_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_rules" ADD CONSTRAINT "link_rules_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "login_challenges" ADD CONSTRAINT "login_challenges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_exams" ADD CONSTRAINT "school_exams_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_headcounts" ADD CONSTRAINT "school_headcounts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_infrastructure" ADD CONSTRAINT "school_infrastructure_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_infrastructure" ADD CONSTRAINT "school_infrastructure_type_id_infrastructure_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."infrastructure_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_positions" ADD CONSTRAINT "school_positions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_link_id_contribution_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."contribution_links"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_tokens" ADD CONSTRAINT "user_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_actor_idx" ON "audit_log" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "school_positions_school_idx" ON "school_positions" USING btree ("school_id","set_at");--> statement-breakpoint
CREATE INDEX "schools_departement_idx" ON "schools" USING btree ("departement");--> statement-breakpoint
CREATE INDEX "schools_status_idx" ON "schools" USING btree ("status");--> statement-breakpoint
CREATE INDEX "submissions_link_idx" ON "submissions" USING btree ("link_id","status");--> statement-breakpoint
CREATE INDEX "submissions_ip_idx" ON "submissions" USING btree ("ip_hash","created_at");