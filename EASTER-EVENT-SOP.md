# Honor Church — Easter Event Configuration SOP

This Standard Operating Procedure (SOP) outlines the steps required to configure the Honor Church platform and GoHighLevel (GHL) for the annual Easter event. It ensures that VIP registrations, staff gamification (invited vs. attended), and door check-ins function correctly.

---

## 1. Supabase Configuration

### 1.1 Create the Event Record
1. Open the Supabase Dashboard → Table Editor → `events`.
2. Insert a new row for the upcoming Easter event (e.g., `Easter Celebration 2027`).
3. Note the generated `id` (UUID) and the `axc_event_id` (e.g., `AXCE-1015`).

### 1.2 Update Environment Variables
If the GHL webhook URL for Easter changes year-to-year, update the Supabase Edge Function secret:
1. Go to Supabase Dashboard → Project Settings → Edge Functions → Secrets.
2. Update `GHL_EASTER_WEBHOOK_URL` to the new GHL inbound webhook URL.

---

## 2. Codebase Updates (Astro PWA)

### 2.1 Update the VIP Registration API
File: `src/pages/api/easter-vip-register.ts`
1. Update `EASTER_EVENT_AXC_ID` to the new year's ID (e.g., `AXCE-1015`).
2. Update `EASTER_EVENT_SUPABASE_ID` to the new year's UUID.
3. Update the GHL tags applied in the code (e.g., change `[REGISTERED: EASTER 2026]` to `[REGISTERED: EASTER 2027]`).

### 2.2 Update the Door Check-In API
File: `src/pages/api/door-checkin.ts`
1. Update `EASTER_EVENT_AXC_ID` and `EASTER_EVENT_SUPABASE_ID` to match the new year.
2. Update the GHL tag applied in the code (e.g., change `[ATTENDED: EASTER 2026]` to `[ATTENDED: EASTER 2027]`).

### 2.3 Update the QR Scanner Dropdown
File: `src/components/QRScanner.tsx`
1. Locate the `EVENT_CONTEXTS` array.
2. Update the pinned Easter options to the new year:
   ```typescript
   { value: 'easter_2027_first_service', label: '🌅 Easter 2027 — 9:00 AM' },
   { value: 'easter_2027_second_service', label: '🌅 Easter 2027 — 11:00 AM' },
   ```

### 2.4 Update the Edge Function Routing
File: `supabase/functions/process-qr-scan/index.ts` (and deploy via CLI)
1. Update the `isEaster` check: `event_context.startsWith("easter_2027")`.
2. Update the `event_id` payload to the new `AXCE-XXXX` ID.
3. Update the `tag` payload to `[ATTENDED: EASTER 2027]`.

---

## 3. GoHighLevel (GHL) Configuration

### 3.1 Easter Registration Workflow
**Trigger:** Inbound Webhook (from `/api/easter-vip-register`)
**Payload mapping:**
- `contact_id` → Contact ID
- `staff_ref` → Custom Field (Staff Reference)
- `service_time` → Custom Field (Next Scheduled Date)

**Actions:**
1. Assign Contact to User (using the `staff_ref` field).
2. Send Confirmation Email/SMS.
3. Generate Dynamic QR Code URL:
   `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=https://honorchurch.org/check-in?contact_id={{contact.id}}`

### 3.2 Easter Attendance Workflow
**Trigger:** Inbound Webhook (from `/api/door-checkin` or `process-qr-scan`)
**Payload mapping:**
- `contact_id` → Contact ID
- `tag` → `[ATTENDED: EASTER 2027]`

**Actions:**
1. Add Tag: `[ATTENDED: EASTER 2027]`.
2. Send "Thanks for coming" follow-up Email/SMS.

---

## 4. Staff Gamification (Looker Studio)

To view the leaderboard of which staff members successfully invited the most attendees:
1. Open Looker Studio (or GHL Custom Dashboard).
2. Create a Bar Chart.
3. **Metric:** Record Count.
4. **Dimension:** Assigned User.
5. **Filter:** Tag includes `[ATTENDED: EASTER 2027]`.

Staff members generate their personal invite links by appending their GHL Contact ID to the registration URL:
`https://honorchurch.org/easter-vip-2027?ref={{staff.contact.id}}`
