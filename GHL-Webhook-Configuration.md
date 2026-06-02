# GHL ↔ Supabase Webhook Configuration Guide
**Honor Church — Bidirectional Sync System**
*Last updated: March 2026*

---

## Overview

The webhook at `https://honorchurch.org/api/ghl-webhook` handles all GHL → Supabase data sync. It accepts a flat JSON payload with an `action` field that determines what operation to perform.

**All four actions are live and tested (HTTP 200):**

| Action | Trigger | Purpose |
|--------|---------|---------|
| `sync_event` | Custom Object Created/Updated (Events) | Sync event record from GHL → Supabase |
| `sync_ministry` | Custom Object Created/Updated (Ministries) | Sync ministry record from GHL → Supabase |
| `sync_volunteer` | Custom Object Created/Updated (Volunteer Positions) | Sync volunteer position from GHL → Supabase |
| `register` | Contact submits registration form | RSVP contact for an event, create checkin record |
| `checkin` | Contact checks in at event | Mark attendance, increment total_attendees |
| `sync_all` | Manual or scheduled trigger | Full Supabase → GHL backfill |

---

## Workflow 1: Event Sync (GHL → Supabase)

**Trigger:** Custom Object — Events — Created or Updated

### GHL Workflow Setup

1. Go to **Workflows** → **Create New Workflow**
2. **Trigger:** `Custom Object` → Select `Events` → Trigger on `Created` and `Updated`
3. **Action:** `Custom Webhook`
4. **URL:** `https://honorchurch.org/api/ghl-webhook`
5. **Method:** `POST`
6. **Content-Type:** `application/json`
7. **Raw Body (paste exactly):**

```json
{
  "action": "sync_event",
  "custom_objects.events.event_id": "{{custom_objects.events.event_id}}",
  "custom_objects.events.event_supabase_id": "{{custom_objects.events.event_supabase_id}}",
  "custom_objects.events.event_name": "{{custom_objects.events.event_name}}",
  "custom_objects.events.event_category": "{{custom_objects.events.event_category}}",
  "custom_objects.events.event_start_datetime": "{{custom_objects.events.event_start_datetime}}",
  "custom_objects.events.event_stop_datetime": "{{custom_objects.events.event_stop_datetime}}",
  "custom_objects.events.event_location": "{{custom_objects.events.event_location}}",
  "custom_objects.events.event_location_address": "{{custom_objects.events.event_location_address}}",
  "custom_objects.events.event_google_maps_url": "{{custom_objects.events.event_google_maps_url}}",
  "custom_objects.events.event_add_to_calendar_url": "{{custom_objects.events.event_add_to_calendar_url}}",
  "custom_objects.events.event_time": "{{custom_objects.events.event_time}}",
  "custom_objects.events.event_phase": "{{custom_objects.events.event_phase}}",
  "custom_objects.events.event_slug": "{{custom_objects.events.event_slug}}",
  "custom_objects.events.registration_form_url": "{{custom_objects.events.registration_form_url}}",
  "custom_objects.events.event_financial_goal": "{{custom_objects.events.event_financial_goal}}",
  "custom_objects.events.monies_currently_raised": "{{custom_objects.events.monies_currently_raised}}",
  "custom_objects.events.event_cost_to_attendees": "{{custom_objects.events.event_cost_to_attendees}}",
  "custom_objects.events.event_share_url": "{{custom_objects.events.event_share_url}}",
  "custom_objects.events.event_featured_image_url": "{{custom_objects.events.event_featured_image_url}}",
  "custom_objects.events.max_registrations_allowed": "{{custom_objects.events.max_registrations_allowed}}",
  "custom_objects.events.volunteers_needed": "{{custom_objects.events.volunteers_needed}}",
  "custom_objects.events.event_leader_full_name": "{{custom_objects.events.event_leader_full_name}}",
  "custom_objects.events.volunteer_status": "{{custom_objects.events.volunteer_status}}",
  "custom_objects.events.donantion_link": "{{custom_objects.events.donantion_link}}",
  "custom_objects.events.donation_tiers": "{{custom_objects.events.donation_tiers}}",
  "custom_objects.events.allocation_segment": "{{custom_objects.events.allocation_segment}}",
  "custom_objects.events.current_registrations": "{{custom_objects.events.current_registrations}}"
}
```

### Field Mapping (GHL → Supabase)

| GHL Field Key | Supabase Column | Notes |
|---------------|-----------------|-------|
| `custom_objects.events.event_id` | `axc_event_id` | e.g. AXCE-1001 |
| `custom_objects.events.event_supabase_id` | `id` | UUID lookup key |
| `custom_objects.events.event_name` | `title` | |
| `custom_objects.events.event_category` | `category` | |
| `custom_objects.events.event_start_datetime` | `start_date` | ISO 8601 |
| `custom_objects.events.event_stop_datetime` | `end_date` | ISO 8601 |
| `custom_objects.events.event_location` | `location` | Venue name |
| `custom_objects.events.event_location_address` | `location_address` | Street address |
| `custom_objects.events.event_google_maps_url` | `google_maps_url` | |
| `custom_objects.events.event_add_to_calendar_url` | `add_to_calendar_url` | |
| `custom_objects.events.event_time` | `event_time` | Display time string |
| `custom_objects.events.event_phase` | `phase` | Registration Open, Closed, etc. |
| `custom_objects.events.event_slug` | `slug` | URL slug |
| `custom_objects.events.registration_form_url` | `registration_url` | |
| `custom_objects.events.event_financial_goal` | `fundraising_goal` | |
| `custom_objects.events.monies_currently_raised` | `current_funds` | |
| `custom_objects.events.event_cost_to_attendees` | `price` | |
| `custom_objects.events.event_share_url` | `share_url` | |
| `custom_objects.events.event_featured_image_url` | `image_url` | |
| `custom_objects.events.max_registrations_allowed` | `max_registrations` | |
| `custom_objects.events.volunteers_needed` | `volunteers_needed` | |
| `custom_objects.events.event_leader_full_name` | `leader_name` | |
| `custom_objects.events.volunteer_status` | `volunteer_status` | |
| `custom_objects.events.donantion_link` | `donation_link` | Note: GHL has typo "donantion" |
| `custom_objects.events.donation_tiers` | `donation_tiers` | |
| `custom_objects.events.allocation_segment` | `allocation_segment` | |
| `custom_objects.events.current_registrations` | `total_registrations` | |

---

## Workflow 2: Ministry Sync (GHL → Supabase)

**Trigger:** Custom Object — Ministries — Created or Updated

### Raw Body:

```json
{
  "action": "sync_ministry",
  "custom_objects.ministries.ministry_id": "{{custom_objects.ministries.ministry_id}}",
  "custom_objects.ministries.ministry_name": "{{custom_objects.ministries.ministry_name}}",
  "custom_objects.ministries.ministry_category": "{{custom_objects.ministries.ministry_category}}",
  "custom_objects.ministries.ministry_tagline": "{{custom_objects.ministries.ministry_tagline}}",
  "custom_objects.ministries.ministry_description": "{{custom_objects.ministries.ministry_description}}",
  "custom_objects.ministries.ministry_meeting_time": "{{custom_objects.ministries.ministry_meeting_time}}",
  "custom_objects.ministries.ministry_status": "{{custom_objects.ministries.ministry_status}}",
  "custom_objects.ministries.ministry_location": "{{custom_objects.ministries.ministry_location}}",
  "custom_objects.ministries.ministry_target_audience": "{{custom_objects.ministries.ministry_target_audience}}",
  "custom_objects.ministries.ministry_active": "{{custom_objects.ministries.ministry_active}}",
  "custom_objects.ministries.ministry_slug": "{{custom_objects.ministries.ministry_slug}}",
  "custom_objects.ministries.ghl_pipeline_stage": "{{custom_objects.ministries.ghl_pipeline_stage}}",
  "custom_objects.ministries.director_name": "{{custom_objects.ministries.director_name}}",
  "custom_objects.ministries.director_title": "{{custom_objects.ministries.director_title}}",
  "custom_objects.ministries.director_image": "{{custom_objects.ministries.director_image}}",
  "custom_objects.ministries.director_brief_bio": "{{custom_objects.ministries.director_brief_bio}}",
  "custom_objects.ministries.director_email": "{{custom_objects.ministries.director_email}}"
}
```

---

## Workflow 3: Volunteer Position Sync (GHL → Supabase)

**Trigger:** Custom Object — Volunteer Positions — Created or Updated

### Raw Body:

```json
{
  "action": "sync_volunteer",
  "custom_objects.volunteer_positions.volunteer_position_id": "{{custom_objects.volunteer_positions.volunteer_position_id}}",
  "custom_objects.volunteer_positions.role_name": "{{custom_objects.volunteer_positions.role_name}}",
  "custom_objects.volunteer_positions.team_name": "{{custom_objects.volunteer_positions.team_name}}",
  "custom_objects.volunteer_positions.team_slug": "{{custom_objects.volunteer_positions.team_slug}}",
  "custom_objects.volunteer_positions.engagement_level": "{{custom_objects.volunteer_positions.engagement_level}}",
  "custom_objects.volunteer_positions.volunteer_description": "{{custom_objects.volunteer_positions.volunteer_description}}",
  "custom_objects.volunteer_positions.volunteer_commitment": "{{custom_objects.volunteer_positions.volunteer_commitment}}",
  "custom_objects.volunteer_positions.squad_eligible": "{{custom_objects.volunteer_positions.squad_eligible}}",
  "custom_objects.volunteer_positions.ghl_tag": "{{custom_objects.volunteer_positions.ghl_tag}}",
  "custom_objects.volunteer_positions.target_headcount": "{{custom_objects.volunteer_positions.target_headcount}}",
  "custom_objects.volunteer_positions.current_confirmed": "{{custom_objects.volunteer_positions.current_confirmed}}",
  "custom_objects.volunteer_positions.gap_status": "{{custom_objects.volunteer_positions.gap_status}}"
}
```

---

## Workflow 4: Event Registration (Contact → Supabase)

**Trigger:** Contact submits a form or fills out a registration pipeline stage

### Raw Body:

```json
{
  "action": "register",
  "id": "{{contact.id}}",
  "first_name": "{{contact.first_name}}",
  "last_name": "{{contact.last_name}}",
  "email": "{{contact.email}}",
  "phone": "{{contact.phone}}",
  "event_id": "{{custom_objects.events.event_id}}",
  "event_supabase_id": "{{custom_objects.events.event_supabase_id}}",
  "guest_count": "1"
}
```

**What this does:**
- Creates a record in `event_checkins` table (or updates if already registered)
- Increments `total_registrations` on the event record
- Applies the event tag (e.g. `event-easter-celebration-2026`) to the contact record

---

## Workflow 5: Event Check-In (Contact → Supabase)

**Trigger:** Contact scans QR code or staff marks attendance in GHL

### Raw Body:

```json
{
  "action": "checkin",
  "email": "{{contact.email}}",
  "event_id": "{{custom_objects.events.event_id}}",
  "event_supabase_id": "{{custom_objects.events.event_supabase_id}}"
}
```

**What this does:**
- Sets `checked_in = true` and records `check_in_time` in `event_checkins`
- Increments `total_attendees` on the event record

---

## Bidirectional Sync Architecture

```
GHL Custom Objects                    Supabase Database
─────────────────                    ─────────────────
Events (AXCE-XXXX)  ←── webhook ───  events table
Ministries (AXCM-XXXX) ←── webhook ── ministries table
Volunteer Positions ←── webhook ───  volunteer_positions table
(AXCV-XXXX)

GHL Custom Objects  ──── cron ────→  (read only, GHL is source of truth for CRM)
                    every 5 min
```

**Supabase → GHL (Push):** Runs every 5 minutes via Coolify cron job at `https://honorchurch.org/api/ghl-sync`

**GHL → Supabase (Push):** Instant via webhook at `https://honorchurch.org/api/ghl-webhook` triggered by GHL Workflows

---

## Lookup Logic

The webhook uses a **two-tier lookup** to find the matching Supabase record:

1. **Primary:** `event_supabase_id` (UUID) — exact match on `id` column
2. **Fallback:** `event_id` (AXCE-1001 format) — match on `axc_event_id` column
3. **Create:** If neither matches, insert a new record

This means you can safely omit `event_supabase_id` from GHL and the system will still find the correct record using the AXCE-XXXX ID.

---

## Testing the Webhook

You can test any action using curl:

```bash
# Test sync_event
curl -X POST https://honorchurch.org/api/ghl-webhook \
  -H "Content-Type: application/json" \
  -d '{
    "action": "sync_event",
    "custom_objects.events.event_id": "AXCE-1001",
    "custom_objects.events.event_name": "Updated Event Name",
    "custom_objects.events.event_phase": "Registration Closed"
  }'

# Expected response: {"success":true,"object":"event","axc_id":"AXCE-1001"}

# Health check
curl https://honorchurch.org/api/ghl-webhook
```

---

## Supabase Columns Added (March 2026)

The following columns were added to the `events` table to support full GHL field sync:

| Column | Type | Maps From |
|--------|------|-----------|
| `axc_event_id` | TEXT | `custom_objects.events.event_id` |
| `max_registrations` | INTEGER | `custom_objects.events.max_registrations_allowed` |
| `volunteers_needed` | INTEGER | `custom_objects.events.volunteers_needed` |
| `leader_name` | TEXT | `custom_objects.events.event_leader_full_name` |
| `ghl_record_id` | TEXT | GHL internal record ID |
| `event_time` | TEXT | `custom_objects.events.event_time` |
| `location_address` | TEXT | `custom_objects.events.event_location_address` |
| `google_maps_url` | TEXT | `custom_objects.events.event_google_maps_url` |
| `add_to_calendar_url` | TEXT | `custom_objects.events.event_add_to_calendar_url` |
| `share_url` | TEXT | `custom_objects.events.event_share_url` |
| `phase` | TEXT | `custom_objects.events.event_phase` |
