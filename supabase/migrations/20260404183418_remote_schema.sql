


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."increment_role_filled"("role_id_param" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    UPDATE volunteer_roles SET filled_count = filled_count + 1 WHERE id = role_id_param;
END;
$$;


ALTER FUNCTION "public"."increment_role_filled"("role_id_param" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_ghl_event_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'net'
    AS $$
DECLARE
  payload jsonb;
  ghl_webhook_url text := 'https://services.leadconnectorhq.com/hooks/CyALeAwHJ8XOZYa39Hbf/webhook-trigger/6875aeb5-9c91-4115-94a6-8ee7292b1a2b';
BEGIN
  payload := jsonb_build_object(
    'id',                  NEW.id,
    'ghl_event_id',        NEW.axc_event_id,
    'title',               NEW.title,
    'category',            NEW.category,
    'start_date',          NEW.start_date,
    'end_date',            NEW.end_date,
    'event_time',          NEW.event_time,
    'location',            NEW.location,
    'location_address',    NEW.location_address,
    'google_maps_url',     NEW.google_maps_url,
    'add_to_calendar_url', NEW.add_to_calendar_url,
    'phase',               NEW.phase,
    'budget_breakdown',    NEW.budget_breakdown,
    'fundraising_goal',    NEW.fundraising_goal,
    'current_funds',       NEW.current_funds,
    'donation_link',       NEW.donation_link,
    'donation_tiers',      NEW.donation_tiers,
    'allocation_segment',  NEW.allocation_segment,
    'leader_name',         NEW.leader_name,
    'registration_url',    NEW.registration_url,
    'max_registrations',   NEW.max_registrations,
    'total_registrations', NEW.total_registrations,
    'volunteers_needed',   NEW.volunteers_needed,
    'volunteer_status',    NEW.volunteer_status,
    'price',               NEW.price,
    'share_url',           NEW.share_url,
    'image_url',           NEW.image_url,
    'slug',                NEW.slug
  );

  -- net.http_post signature: (url text, body jsonb, params jsonb, headers jsonb, timeout_ms int)
  PERFORM net.http_post(
    url     := ghl_webhook_url,
    body    := payload,
    headers := '{"Content-Type": "application/json"}'::jsonb
  );

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."notify_ghl_event_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trigger_sync_ghl_auth"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  webhook_url TEXT := 'https://bxwzywekbbxdbhikicor.supabase.co/functions/v1/sync-ghl-auth';
  webhook_secret TEXT := current_setting('app.sync_webhook_secret', true);
BEGIN
  PERFORM net.http_post(
    url := webhook_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', COALESCE(webhook_secret, 'vm25xR3mOkeBBrqhCtbONN7Kgo2yq9_mrRTy0p-pcyQ')
    ),
    body := jsonb_build_object(
      'type', 'INSERT',
      'table', 'users',
      'schema', 'auth',
      'record', jsonb_build_object(
        'id', NEW.id,
        'email', NEW.email,
        'created_at', NEW.created_at
      )
    )
  );
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."trigger_sync_ghl_auth"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."attendance_logs" (
    "log_id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contact_id" "text" NOT NULL,
    "event_context" "text" NOT NULL,
    "scanned_by_staff_id" "uuid",
    "status" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "attendance_logs_status_check" CHECK (("status" = ANY (ARRAY['success'::"text", 'duplicate_rejected'::"text", 'unregistered_rejected'::"text"])))
);


ALTER TABLE "public"."attendance_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."background_checks" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid",
    "ghl_contact_id" "text" NOT NULL,
    "pco_person_id" "text",
    "first_name" "text",
    "last_name" "text",
    "email" "text",
    "status" "text" DEFAULT 'pending'::"text",
    "pco_background_check_id" "text",
    "submitted_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "expiry_date" "date",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "background_checks_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'submitted'::"text", 'approved'::"text", 'denied'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."background_checks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."beliefs" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" NOT NULL,
    "sort_order" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."beliefs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."churches" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "tagline" "text",
    "description" "text",
    "logo_url" "text",
    "logo_dark_url" "text",
    "hero_image_url" "text",
    "address_street" "text",
    "address_city" "text",
    "address_state" "text",
    "address_zip" "text",
    "address_country" "text" DEFAULT 'US'::"text",
    "phone" "text",
    "email" "text",
    "website_url" "text",
    "timezone" "text" DEFAULT 'America/Phoenix'::"text",
    "service_times" "jsonb" DEFAULT '[]'::"jsonb",
    "social_links" "jsonb" DEFAULT '{}'::"jsonb",
    "brand_colors" "jsonb" DEFAULT '{}'::"jsonb",
    "ghl_location_id" "text",
    "planning_center_org_id" "text",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."churches" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."connect_pathways" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "tab_key" "text" NOT NULL,
    "tab_label" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" NOT NULL,
    "cta_text" "text" DEFAULT 'Learn More'::"text",
    "cta_url" "text",
    "image_url" "text",
    "sort_order" integer DEFAULT 0,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."connect_pathways" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contact_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ghl_contact_id" "text" NOT NULL,
    "role_type" "text" NOT NULL,
    "position_title" "text",
    "ministry" "text",
    "team" "text",
    "source_table" "text",
    "source_record_id" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "synced_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "contact_roles_role_type_check" CHECK (("role_type" = ANY (ARRAY['leadership'::"text", 'staff'::"text", 'volunteer'::"text", 'member'::"text", 'vip_guest'::"text"])))
);


ALTER TABLE "public"."contact_roles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contact_submissions" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "phone" "text",
    "subject" "text",
    "message" "text",
    "ghl_contact_id" "text",
    "ghl_workflow_triggered" "text",
    "source" "text" DEFAULT 'website'::"text",
    "ip_address" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."contact_submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_checkins" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid",
    "event_id" "uuid",
    "ghl_contact_id" "text" NOT NULL,
    "pco_person_id" "text",
    "household_id" "uuid",
    "first_name" "text",
    "last_name" "text",
    "email" "text",
    "check_in_time" timestamp with time zone DEFAULT "now"(),
    "checked_in_by" "text",
    "is_child" boolean DEFAULT false,
    "room_assignment" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "phone" "text",
    "rsvp_status" "text" DEFAULT 'registered'::"text",
    "guest_count" integer DEFAULT 1,
    "ghl_tag" "text",
    "checked_in" boolean DEFAULT false,
    "staff_ref" "text",
    "service_time" "text"
);


ALTER TABLE "public"."event_checkins" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."events" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "planning_center_id" "text",
    "title" "text" NOT NULL,
    "description" "text",
    "category" "text" DEFAULT 'General'::"text",
    "image_url" "text",
    "event_date" "date",
    "event_end_date" "date",
    "event_time" "text",
    "location" "text",
    "price" "text",
    "registration_url" "text",
    "is_featured" boolean DEFAULT false,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "external_id" "text",
    "source" "text" DEFAULT 'manual'::"text",
    "phase" "text" DEFAULT 'pre-event'::"text",
    "subtitle" "text",
    "hero_image" "text",
    "color" "text" DEFAULT 'green'::"text",
    "story" "text",
    "detailed_description" "text",
    "need" "text",
    "venue" "text",
    "end_date" "date",
    "leader" "jsonb",
    "has_fundraising" boolean DEFAULT false,
    "fundraising_goal" numeric,
    "current_funds" numeric DEFAULT 0,
    "budget_breakdown" "jsonb" DEFAULT '[]'::"jsonb",
    "impact_tiers" "jsonb" DEFAULT '[]'::"jsonb",
    "donors" "jsonb" DEFAULT '[]'::"jsonb",
    "registration" "jsonb",
    "live_updates" "jsonb" DEFAULT '[]'::"jsonb",
    "final_kpis" "jsonb" DEFAULT '[]'::"jsonb",
    "success_stories" "jsonb" DEFAULT '[]'::"jsonb",
    "photo_gallery" "jsonb" DEFAULT '[]'::"jsonb",
    "highlight_video" "text",
    "final_budget_report" "jsonb",
    "ghl_event_id" "text",
    "slug" "text",
    "start_date" "date",
    "location_address" "text",
    "google_maps_url" "text",
    "add_to_calendar_url" "text",
    "share_url" "text",
    "ghl_record_id" "text",
    "axc_event_id" "text",
    "total_registrations" integer DEFAULT 0,
    "total_attendees" integer DEFAULT 0,
    "event_tag" "text",
    "case_study_id" "text",
    "volunteer_status" "text",
    "donation_link" "text",
    "donation_tiers" "text",
    "allocation_segment" "text",
    "max_registrations" integer,
    "volunteers_needed" integer,
    "leader_name" "text"
);


ALTER TABLE "public"."events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."form_submissions" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid",
    "form_type" "text" NOT NULL,
    "ghl_contact_id" "text",
    "pco_person_id" "text",
    "household_id" "uuid",
    "first_name" "text",
    "last_name" "text",
    "email" "text",
    "phone" "text",
    "form_data" "jsonb" DEFAULT '{}'::"jsonb",
    "ghl_workflow_triggered" "text",
    "source" "text" DEFAULT 'website'::"text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."form_submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."giving_methods" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "method_type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "cta_text" "text",
    "cta_url" "text",
    "sort_order" integer DEFAULT 0,
    "is_active" boolean DEFAULT true,
    CONSTRAINT "giving_methods_method_type_check" CHECK (("method_type" = ANY (ARRAY['app'::"text", 'online'::"text", 'in_person'::"text"])))
);


ALTER TABLE "public"."giving_methods" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."households" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid",
    "household_name" "text" NOT NULL,
    "ghl_company_id" "text",
    "pco_household_id" "text",
    "address_street" "text",
    "address_city" "text",
    "address_state" "text",
    "address_zip" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."households" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."impact_stats" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "label" "text" NOT NULL,
    "value" "text" NOT NULL,
    "sort_order" integer DEFAULT 0,
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."impact_stats" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."leadership" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "title" "text" NOT NULL,
    "campus" "text",
    "bio" "text",
    "focus_area" "text",
    "quote" "text",
    "image_url" "text",
    "initials" "text",
    "avatar_color" "text" DEFAULT '#155DFC'::"text",
    "sort_order" integer DEFAULT 0,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "GHL Staff id" "text"
);


ALTER TABLE "public"."leadership" OWNER TO "postgres";


COMMENT ON COLUMN "public"."leadership"."GHL Staff id" IS 'GHL Staff ID';



CREATE TABLE IF NOT EXISTS "public"."ministries" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid",
    "name" "text" NOT NULL,
    "category" "text" NOT NULL,
    "tagline" "text",
    "description" "text",
    "meeting_time" "text",
    "status" "text" DEFAULT 'Open for Enrollment'::"text",
    "cta_text" "text" DEFAULT 'Learn More'::"text",
    "cta_url" "text",
    "image_url" "text",
    "color" "text" DEFAULT 'blue'::"text",
    "sort_order" integer DEFAULT 0,
    "is_active" boolean DEFAULT true,
    "ghl_pipeline_stage" "text",
    "pco_group_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "location" "text",
    "target_audience" "text",
    "hero_image" "text",
    "detailed_description" "text",
    "features" "jsonb" DEFAULT '[]'::"jsonb",
    "safety_protocols" "jsonb" DEFAULT '[]'::"jsonb",
    "impact_story" "jsonb",
    "director" "jsonb",
    "upcoming_events" "jsonb" DEFAULT '[]'::"jsonb",
    "volunteer_roles" "jsonb" DEFAULT '[]'::"jsonb",
    "resources" "jsonb" DEFAULT '[]'::"jsonb",
    "primary_cta" "jsonb",
    "slug" "text",
    "ghl_record_id" "text",
    "axc_ministry_id" "text"
);


ALTER TABLE "public"."ministries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."opportunities" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid",
    "contact_id" "text" NOT NULL,
    "ghl_contact_id" "text",
    "ghl_opportunity_id" "text",
    "pco_person_id" "text",
    "household_id" "uuid",
    "pipeline_name" "text" DEFAULT 'Connection Pathway'::"text",
    "stage" "text" DEFAULT 'New Guest'::"text" NOT NULL,
    "status" "text" DEFAULT 'open'::"text",
    "title" "text",
    "notes" "text",
    "assigned_to" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."opportunities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prayer_requests" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid",
    "ghl_contact_id" "text",
    "first_name" "text" NOT NULL,
    "last_name" "text",
    "email" "text",
    "phone" "text",
    "request" "text" NOT NULL,
    "is_private" boolean DEFAULT false,
    "status" "text" DEFAULT 'received'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "prayer_requests_status_check" CHECK (("status" = ANY (ARRAY['received'::"text", 'praying'::"text", 'answered'::"text"])))
);


ALTER TABLE "public"."prayer_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sermons" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "speaker" "text" NOT NULL,
    "series" "text",
    "description" "text",
    "thumbnail_url" "text",
    "video_url" "text",
    "audio_url" "text",
    "notes_url" "text",
    "sermon_date" "date" NOT NULL,
    "duration_minutes" integer,
    "is_featured" boolean DEFAULT false,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."sermons" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."site_settings" (
    "id" "uuid" DEFAULT "extensions"."uuid_generate_v4"() NOT NULL,
    "church_id" "uuid" NOT NULL,
    "key" "text" NOT NULL,
    "value" "text",
    "value_json" "jsonb"
);


ALTER TABLE "public"."site_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_identities" (
    "id" "uuid" NOT NULL,
    "ghl_contact_id" "text" NOT NULL,
    "ghl_household_id" "text",
    "is_staff" boolean DEFAULT false NOT NULL,
    "is_volunteer" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "portal_role" "text" DEFAULT 'member'::"text" NOT NULL,
    "ghl_contact_type" "text",
    "ghl_tags" "text"[] DEFAULT ARRAY[]::"text"[],
    "user_id" "uuid",
    CONSTRAINT "user_identities_portal_role_check" CHECK (("portal_role" = ANY (ARRAY['admin'::"text", 'leadership'::"text", 'staff'::"text", 'volunteer'::"text", 'member'::"text", 'vip_guest'::"text", 'none'::"text"])))
);


ALTER TABLE "public"."user_identities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."vip_guests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "church_id" "uuid",
    "first_name" "text" NOT NULL,
    "last_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "phone" "text",
    "visit_date" "date" NOT NULL,
    "service_time" "text",
    "is_first_time" boolean DEFAULT false,
    "party_size" integer DEFAULT 1,
    "has_children" boolean DEFAULT false,
    "children" "jsonb",
    "kids_special_requests" "text",
    "heard_about_us" "text",
    "accessibility_needs" "text"[],
    "prayer_request" "text",
    "questions" "text",
    "ghl_contact_id" "text",
    "ghl_child_contact_ids" "text"[],
    "preferred_contact" "text",
    "gender" "text",
    "marital_status" "text",
    "status" "text" DEFAULT 'pending'::"text",
    "submitted_at" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "household_id" "uuid",
    "pco_person_id" "text",
    "pco_household_id" "text",
    "ghl_opportunity_id" "text",
    "pathway_stage" "text" DEFAULT 'new-guest'::"text",
    "staff_ref" "text"
);


ALTER TABLE "public"."vip_guests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteer_positions" (
    "id" "text" NOT NULL,
    "team_slug" "text" NOT NULL,
    "team_name" "text" NOT NULL,
    "role_name" "text" NOT NULL,
    "engagement_level" "text" NOT NULL,
    "description" "text",
    "commitment" "text",
    "squad_eligible" boolean DEFAULT true,
    "ghl_tag" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "target_headcount" integer DEFAULT 0,
    "current_confirmed" integer DEFAULT 0,
    "gap_status" "text",
    "ghl_record_id" "text",
    "axc_volunteer_id" "text"
);


ALTER TABLE "public"."volunteer_positions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteer_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "team_id" "uuid",
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "engagement_level" "text" DEFAULT 'Medium'::"text",
    "time_commitment" "text",
    "skills_needed" "text"[],
    "background_check_required" boolean DEFAULT false,
    "min_age" integer DEFAULT 16,
    "target_headcount" integer DEFAULT 1,
    "current_confirmed" integer DEFAULT 0,
    "ghl_position_id" "text",
    "sort_order" integer DEFAULT 0,
    "active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "filled_count" integer DEFAULT 0,
    "capacity" integer DEFAULT 2,
    CONSTRAINT "volunteer_roles_engagement_level_check" CHECK (("engagement_level" = ANY (ARRAY['Low'::"text", 'Medium'::"text", 'High'::"text"])))
);


ALTER TABLE "public"."volunteer_roles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteer_roster" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "church_id" "uuid",
    "role_id" "uuid",
    "team_id" "uuid",
    "first_name" "text" NOT NULL,
    "last_name" "text" NOT NULL,
    "email" "text",
    "phone" "text",
    "ghl_contact_id" "text",
    "ghl_opportunity_id" "text",
    "squad" "text" DEFAULT 'A'::"text",
    "status" "text" DEFAULT 'Interest Flagged'::"text",
    "cycle_week" integer DEFAULT 1,
    "sunday_confirmation" "text" DEFAULT 'Pending'::"text",
    "background_check_cleared" boolean DEFAULT false,
    "background_check_expires" timestamp with time zone,
    "last_served_date" "date",
    "no_show_count" integer DEFAULT 0,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "volunteer_roster_cycle_week_check" CHECK (("cycle_week" = ANY (ARRAY[1, 2, 3, 4]))),
    CONSTRAINT "volunteer_roster_squad_check" CHECK (("squad" = ANY (ARRAY['A'::"text", 'B'::"text", 'C'::"text", 'D'::"text", 'Reserve'::"text"]))),
    CONSTRAINT "volunteer_roster_status_check" CHECK (("status" = ANY (ARRAY['Interest Flagged'::"text", 'Discovery Interview'::"text", 'Background Check Pending'::"text", 'Orientation Scheduled'::"text", 'Shadowing'::"text", 'Active'::"text", 'Reserve'::"text", 'Inactive'::"text"]))),
    CONSTRAINT "volunteer_roster_sunday_confirmation_check" CHECK (("sunday_confirmation" = ANY (ARRAY['Confirmed'::"text", 'Declined'::"text", 'Pending'::"text"])))
);


ALTER TABLE "public"."volunteer_roster" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteer_teams" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "church_id" "uuid",
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "tagline" "text",
    "description" "text",
    "icon" "text",
    "color" "text",
    "hero_image" "text",
    "team_lead" "text",
    "team_lead_title" "text",
    "team_lead_bio" "text",
    "team_lead_photo" "text",
    "target_headcount" integer DEFAULT 0,
    "current_confirmed" integer DEFAULT 0,
    "background_check_required" boolean DEFAULT false,
    "min_age" integer DEFAULT 18,
    "commitment_description" "text",
    "schedule_description" "text",
    "sort_order" integer DEFAULT 0,
    "active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."volunteer_teams" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."volunteers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "church_id" "uuid",
    "first_name" "text" NOT NULL,
    "last_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "phone" "text",
    "team_id" "uuid",
    "role_id" "uuid",
    "acxv_position_id" "text",
    "squad" "text",
    "status" "text" DEFAULT 'interest_flagged'::"text",
    "availability" "text" DEFAULT 'weekends'::"text",
    "frequency" "text" DEFAULT 'biweekly'::"text",
    "motivation_note" "text",
    "ghl_contact_id" "text",
    "ghl_opportunity_id" "text",
    "ghl_pipeline_stage" "text" DEFAULT 'Interest Flagged'::"text",
    "last_served_date" "date",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "volunteers_squad_check" CHECK (("squad" = ANY (ARRAY['A'::"text", 'B'::"text", 'C'::"text", 'D'::"text"]))),
    CONSTRAINT "volunteers_status_check" CHECK (("status" = ANY (ARRAY['interest_flagged'::"text", 'discovery_interview'::"text", 'background_check_pending'::"text", 'orientation_scheduled'::"text", 'shadowing'::"text", 'active_in_rotation'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."volunteers" OWNER TO "postgres";


ALTER TABLE ONLY "public"."attendance_logs"
    ADD CONSTRAINT "attendance_logs_pkey" PRIMARY KEY ("log_id");



ALTER TABLE ONLY "public"."background_checks"
    ADD CONSTRAINT "background_checks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."beliefs"
    ADD CONSTRAINT "beliefs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."churches"
    ADD CONSTRAINT "churches_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."churches"
    ADD CONSTRAINT "churches_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."connect_pathways"
    ADD CONSTRAINT "connect_pathways_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contact_roles"
    ADD CONSTRAINT "contact_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contact_submissions"
    ADD CONSTRAINT "contact_submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_checkins"
    ADD CONSTRAINT "event_checkins_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_external_id_key" UNIQUE ("external_id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."form_submissions"
    ADD CONSTRAINT "form_submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."giving_methods"
    ADD CONSTRAINT "giving_methods_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."households"
    ADD CONSTRAINT "households_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."impact_stats"
    ADD CONSTRAINT "impact_stats_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."leadership"
    ADD CONSTRAINT "leadership_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."ministries"
    ADD CONSTRAINT "ministries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."opportunities"
    ADD CONSTRAINT "opportunities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."prayer_requests"
    ADD CONSTRAINT "prayer_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sermons"
    ADD CONSTRAINT "sermons_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."site_settings"
    ADD CONSTRAINT "site_settings_church_id_key_key" UNIQUE ("church_id", "key");



ALTER TABLE ONLY "public"."site_settings"
    ADD CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_identities"
    ADD CONSTRAINT "user_identities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_identities"
    ADD CONSTRAINT "user_identities_user_id_unique" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."vip_guests"
    ADD CONSTRAINT "vip_guests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_positions"
    ADD CONSTRAINT "volunteer_positions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_roles"
    ADD CONSTRAINT "volunteer_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_roster"
    ADD CONSTRAINT "volunteer_roster_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_teams"
    ADD CONSTRAINT "volunteer_teams_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."volunteer_teams"
    ADD CONSTRAINT "volunteer_teams_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."volunteers"
    ADD CONSTRAINT "volunteers_email_church_id_key" UNIQUE ("email", "church_id");



ALTER TABLE ONLY "public"."volunteers"
    ADD CONSTRAINT "volunteers_pkey" PRIMARY KEY ("id");



CREATE INDEX "idx_beliefs_church_id" ON "public"."beliefs" USING "btree" ("church_id");



CREATE INDEX "idx_churches_ghl_location_id" ON "public"."churches" USING "btree" ("ghl_location_id");



CREATE INDEX "idx_churches_slug" ON "public"."churches" USING "btree" ("slug");



CREATE INDEX "idx_contact_roles_ghl_contact_id" ON "public"."contact_roles" USING "btree" ("ghl_contact_id");



CREATE INDEX "idx_contact_roles_role_type" ON "public"."contact_roles" USING "btree" ("role_type");



CREATE UNIQUE INDEX "idx_contact_roles_unique_position" ON "public"."contact_roles" USING "btree" ("ghl_contact_id", "role_type", "position_title") WHERE ("position_title" IS NOT NULL);



CREATE INDEX "idx_contact_submissions_church_id" ON "public"."contact_submissions" USING "btree" ("church_id");



CREATE INDEX "idx_contact_submissions_email" ON "public"."contact_submissions" USING "btree" ("email");



CREATE INDEX "idx_event_checkins_event_staff" ON "public"."event_checkins" USING "btree" ("event_id", "staff_ref") WHERE ("staff_ref" IS NOT NULL);



CREATE INDEX "idx_event_checkins_staff_ref" ON "public"."event_checkins" USING "btree" ("staff_ref") WHERE ("staff_ref" IS NOT NULL);



CREATE INDEX "idx_events_church_id" ON "public"."events" USING "btree" ("church_id");



CREATE INDEX "idx_events_event_date" ON "public"."events" USING "btree" ("event_date");



CREATE INDEX "idx_leadership_church_id" ON "public"."leadership" USING "btree" ("church_id");



CREATE INDEX "idx_sermons_church_id" ON "public"."sermons" USING "btree" ("church_id");



CREATE INDEX "idx_sermons_sermon_date" ON "public"."sermons" USING "btree" ("sermon_date");



CREATE INDEX "idx_user_identities_ghl_contact_id" ON "public"."user_identities" USING "btree" ("ghl_contact_id");



CREATE INDEX "idx_user_identities_portal_role" ON "public"."user_identities" USING "btree" ("portal_role");



CREATE INDEX "idx_user_identities_user_id" ON "public"."user_identities" USING "btree" ("user_id");



CREATE OR REPLACE TRIGGER "ghl_events_outbound" AFTER INSERT OR UPDATE ON "public"."events" FOR EACH ROW EXECUTE FUNCTION "public"."notify_ghl_event_change"();



CREATE OR REPLACE TRIGGER "update_user_identities_updated_at" BEFORE UPDATE ON "public"."user_identities" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."attendance_logs"
    ADD CONSTRAINT "attendance_logs_scanned_by_staff_id_fkey" FOREIGN KEY ("scanned_by_staff_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."background_checks"
    ADD CONSTRAINT "background_checks_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id");



ALTER TABLE ONLY "public"."beliefs"
    ADD CONSTRAINT "beliefs_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."connect_pathways"
    ADD CONSTRAINT "connect_pathways_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contact_submissions"
    ADD CONSTRAINT "contact_submissions_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_checkins"
    ADD CONSTRAINT "event_checkins_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id");



ALTER TABLE ONLY "public"."event_checkins"
    ADD CONSTRAINT "event_checkins_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id");



ALTER TABLE ONLY "public"."event_checkins"
    ADD CONSTRAINT "event_checkins_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."form_submissions"
    ADD CONSTRAINT "form_submissions_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id");



ALTER TABLE ONLY "public"."form_submissions"
    ADD CONSTRAINT "form_submissions_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id");



ALTER TABLE ONLY "public"."giving_methods"
    ADD CONSTRAINT "giving_methods_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."households"
    ADD CONSTRAINT "households_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id");



ALTER TABLE ONLY "public"."impact_stats"
    ADD CONSTRAINT "impact_stats_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."leadership"
    ADD CONSTRAINT "leadership_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ministries"
    ADD CONSTRAINT "ministries_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id");



ALTER TABLE ONLY "public"."opportunities"
    ADD CONSTRAINT "opportunities_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id");



ALTER TABLE ONLY "public"."opportunities"
    ADD CONSTRAINT "opportunities_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id");



ALTER TABLE ONLY "public"."prayer_requests"
    ADD CONSTRAINT "prayer_requests_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id");



ALTER TABLE ONLY "public"."sermons"
    ADD CONSTRAINT "sermons_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."site_settings"
    ADD CONSTRAINT "site_settings_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_identities"
    ADD CONSTRAINT "user_identities_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_identities"
    ADD CONSTRAINT "user_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."vip_guests"
    ADD CONSTRAINT "vip_guests_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."vip_guests"
    ADD CONSTRAINT "vip_guests_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id");



ALTER TABLE ONLY "public"."volunteer_roles"
    ADD CONSTRAINT "volunteer_roles_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."volunteer_teams"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_roster"
    ADD CONSTRAINT "volunteer_roster_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteer_roster"
    ADD CONSTRAINT "volunteer_roster_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."volunteer_roles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."volunteer_roster"
    ADD CONSTRAINT "volunteer_roster_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."volunteer_teams"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."volunteer_teams"
    ADD CONSTRAINT "volunteer_teams_church_id_fkey" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."volunteers"
    ADD CONSTRAINT "volunteers_acxv_position_id_fkey" FOREIGN KEY ("acxv_position_id") REFERENCES "public"."volunteer_positions"("id");



ALTER TABLE ONLY "public"."volunteers"
    ADD CONSTRAINT "volunteers_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "public"."volunteer_roles"("id");



ALTER TABLE ONLY "public"."volunteers"
    ADD CONSTRAINT "volunteers_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."volunteer_teams"("id");



CREATE POLICY "Anon insert" ON "public"."vip_guests" FOR INSERT TO "anon" WITH CHECK (true);



CREATE POLICY "Members can read own contact_roles" ON "public"."contact_roles" FOR SELECT TO "authenticated" USING (("ghl_contact_id" = (("auth"."jwt"() -> 'user_metadata'::"text") ->> 'ghl_contact_id'::"text")));



CREATE POLICY "Members can view own logs" ON "public"."attendance_logs" FOR SELECT USING (("contact_id" = COALESCE((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'ghl_id'::"text"), (("auth"."jwt"() -> 'user_metadata'::"text") ->> 'ghl_contact_id'::"text"))));



CREATE POLICY "Public can read active churches" ON "public"."churches" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public can read active events" ON "public"."events" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public can read active sermons" ON "public"."sermons" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public can read beliefs" ON "public"."beliefs" FOR SELECT USING (true);



CREATE POLICY "Public can read connect pathways" ON "public"."connect_pathways" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public can read giving methods" ON "public"."giving_methods" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public can read impact stats" ON "public"."impact_stats" FOR SELECT USING (true);



CREATE POLICY "Public can read leadership" ON "public"."leadership" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Public can read site settings" ON "public"."site_settings" FOR SELECT USING (true);



CREATE POLICY "Public can submit contact forms" ON "public"."contact_submissions" FOR INSERT WITH CHECK (true);



CREATE POLICY "Public read" ON "public"."background_checks" FOR SELECT USING (true);



CREATE POLICY "Public read" ON "public"."event_checkins" FOR SELECT USING (true);



CREATE POLICY "Public read" ON "public"."form_submissions" FOR SELECT USING (true);



CREATE POLICY "Public read" ON "public"."households" FOR SELECT USING (true);



CREATE POLICY "Public read" ON "public"."ministries" FOR SELECT USING (true);



CREATE POLICY "Public read" ON "public"."opportunities" FOR SELECT USING (true);



CREATE POLICY "Public read" ON "public"."prayer_requests" FOR SELECT USING (true);



CREATE POLICY "Service insert" ON "public"."background_checks" FOR INSERT WITH CHECK (true);



CREATE POLICY "Service insert" ON "public"."event_checkins" FOR INSERT WITH CHECK (true);



CREATE POLICY "Service insert" ON "public"."form_submissions" FOR INSERT WITH CHECK (true);



CREATE POLICY "Service insert" ON "public"."households" FOR INSERT WITH CHECK (true);



CREATE POLICY "Service insert" ON "public"."ministries" FOR INSERT WITH CHECK (true);



CREATE POLICY "Service insert" ON "public"."opportunities" FOR INSERT WITH CHECK (true);



CREATE POLICY "Service insert" ON "public"."prayer_requests" FOR INSERT WITH CHECK (true);



CREATE POLICY "Service role can manage identities" ON "public"."user_identities" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service role full access" ON "public"."vip_guests" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "Service update" ON "public"."background_checks" FOR UPDATE USING (true);



CREATE POLICY "Service update" ON "public"."event_checkins" FOR UPDATE USING (true);



CREATE POLICY "Service update" ON "public"."form_submissions" FOR UPDATE USING (true);



CREATE POLICY "Service update" ON "public"."households" FOR UPDATE USING (true);



CREATE POLICY "Service update" ON "public"."ministries" FOR UPDATE USING (true);



CREATE POLICY "Service update" ON "public"."opportunities" FOR UPDATE USING (true);



CREATE POLICY "Service update" ON "public"."prayer_requests" FOR UPDATE USING (true);



CREATE POLICY "Staff and admin can read all contact_roles" ON "public"."contact_roles" FOR SELECT TO "authenticated" USING (((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'role'::"text") = ANY (ARRAY['staff'::"text", 'admin'::"text", 'leadership'::"text"])));



CREATE POLICY "Staff can manage all logs" ON "public"."attendance_logs" USING (((("auth"."jwt"() -> 'app_metadata'::"text") ->> 'role'::"text") = 'staff'::"text"));



CREATE POLICY "Users view own identity" ON "public"."user_identities" FOR SELECT USING (("auth"."uid"() = "id"));



ALTER TABLE "public"."attendance_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."background_checks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."beliefs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."churches" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."connect_pathways" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contact_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contact_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_checkins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."form_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."giving_methods" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."households" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."impact_stats" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."leadership" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."ministries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."opportunities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prayer_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sermons" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."site_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_identities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."vip_guests" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";





GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";

























































































































































GRANT ALL ON FUNCTION "public"."increment_role_filled"("role_id_param" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."increment_role_filled"("role_id_param" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_role_filled"("role_id_param" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."notify_ghl_event_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."notify_ghl_event_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."notify_ghl_event_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trigger_sync_ghl_auth"() TO "anon";
GRANT ALL ON FUNCTION "public"."trigger_sync_ghl_auth"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trigger_sync_ghl_auth"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";


















GRANT ALL ON TABLE "public"."attendance_logs" TO "anon";
GRANT ALL ON TABLE "public"."attendance_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."attendance_logs" TO "service_role";



GRANT ALL ON TABLE "public"."background_checks" TO "anon";
GRANT ALL ON TABLE "public"."background_checks" TO "authenticated";
GRANT ALL ON TABLE "public"."background_checks" TO "service_role";



GRANT ALL ON TABLE "public"."beliefs" TO "anon";
GRANT ALL ON TABLE "public"."beliefs" TO "authenticated";
GRANT ALL ON TABLE "public"."beliefs" TO "service_role";



GRANT ALL ON TABLE "public"."churches" TO "anon";
GRANT ALL ON TABLE "public"."churches" TO "authenticated";
GRANT ALL ON TABLE "public"."churches" TO "service_role";



GRANT ALL ON TABLE "public"."connect_pathways" TO "anon";
GRANT ALL ON TABLE "public"."connect_pathways" TO "authenticated";
GRANT ALL ON TABLE "public"."connect_pathways" TO "service_role";



GRANT ALL ON TABLE "public"."contact_roles" TO "anon";
GRANT ALL ON TABLE "public"."contact_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."contact_roles" TO "service_role";



GRANT ALL ON TABLE "public"."contact_submissions" TO "anon";
GRANT ALL ON TABLE "public"."contact_submissions" TO "authenticated";
GRANT ALL ON TABLE "public"."contact_submissions" TO "service_role";



GRANT ALL ON TABLE "public"."event_checkins" TO "anon";
GRANT ALL ON TABLE "public"."event_checkins" TO "authenticated";
GRANT ALL ON TABLE "public"."event_checkins" TO "service_role";



GRANT ALL ON TABLE "public"."events" TO "anon";
GRANT ALL ON TABLE "public"."events" TO "authenticated";
GRANT ALL ON TABLE "public"."events" TO "service_role";



GRANT ALL ON TABLE "public"."form_submissions" TO "anon";
GRANT ALL ON TABLE "public"."form_submissions" TO "authenticated";
GRANT ALL ON TABLE "public"."form_submissions" TO "service_role";



GRANT ALL ON TABLE "public"."giving_methods" TO "anon";
GRANT ALL ON TABLE "public"."giving_methods" TO "authenticated";
GRANT ALL ON TABLE "public"."giving_methods" TO "service_role";



GRANT ALL ON TABLE "public"."households" TO "anon";
GRANT ALL ON TABLE "public"."households" TO "authenticated";
GRANT ALL ON TABLE "public"."households" TO "service_role";



GRANT ALL ON TABLE "public"."impact_stats" TO "anon";
GRANT ALL ON TABLE "public"."impact_stats" TO "authenticated";
GRANT ALL ON TABLE "public"."impact_stats" TO "service_role";



GRANT ALL ON TABLE "public"."leadership" TO "anon";
GRANT ALL ON TABLE "public"."leadership" TO "authenticated";
GRANT ALL ON TABLE "public"."leadership" TO "service_role";



GRANT ALL ON TABLE "public"."ministries" TO "anon";
GRANT ALL ON TABLE "public"."ministries" TO "authenticated";
GRANT ALL ON TABLE "public"."ministries" TO "service_role";



GRANT ALL ON TABLE "public"."opportunities" TO "anon";
GRANT ALL ON TABLE "public"."opportunities" TO "authenticated";
GRANT ALL ON TABLE "public"."opportunities" TO "service_role";



GRANT ALL ON TABLE "public"."prayer_requests" TO "anon";
GRANT ALL ON TABLE "public"."prayer_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."prayer_requests" TO "service_role";



GRANT ALL ON TABLE "public"."sermons" TO "anon";
GRANT ALL ON TABLE "public"."sermons" TO "authenticated";
GRANT ALL ON TABLE "public"."sermons" TO "service_role";



GRANT ALL ON TABLE "public"."site_settings" TO "anon";
GRANT ALL ON TABLE "public"."site_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."site_settings" TO "service_role";



GRANT ALL ON TABLE "public"."user_identities" TO "anon";
GRANT ALL ON TABLE "public"."user_identities" TO "authenticated";
GRANT ALL ON TABLE "public"."user_identities" TO "service_role";



GRANT ALL ON TABLE "public"."vip_guests" TO "anon";
GRANT ALL ON TABLE "public"."vip_guests" TO "authenticated";
GRANT ALL ON TABLE "public"."vip_guests" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_positions" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_positions" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_positions" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_roles" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_roles" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_roster" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_roster" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_roster" TO "service_role";



GRANT ALL ON TABLE "public"."volunteer_teams" TO "anon";
GRANT ALL ON TABLE "public"."volunteer_teams" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteer_teams" TO "service_role";



GRANT ALL ON TABLE "public"."volunteers" TO "anon";
GRANT ALL ON TABLE "public"."volunteers" TO "authenticated";
GRANT ALL ON TABLE "public"."volunteers" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.trigger_sync_ghl_auth();


