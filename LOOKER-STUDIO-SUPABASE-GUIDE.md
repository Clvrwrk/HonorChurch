# Connecting Supabase to Looker Studio: Step-by-Step Guide

This guide outlines the exact steps to connect the Honor Church Supabase PostgreSQL database to Google Looker Studio. It also covers how to set up dynamic dashboard filtering so you can simulate views for different user types (e.g., Staff vs. Volunteer) using their GHL Contact IDs.

---

## Part 1: Connect Supabase to Looker Studio

Looker Studio has a native PostgreSQL connector. You will use the direct database connection string from your Supabase project.

### 1. Get Your Supabase Database Credentials
1. Log in to your [Supabase Dashboard](https://supabase.com/dashboard).
2. Select the `aia4-church-platform` project (`bxwzywekbbxdbhikicor`).
3. Navigate to **Project Settings** (the gear icon) → **Database**.
4. Scroll down to the **Connection string** section.
5. Select the **URI** tab and copy the connection string. It will look like this:
   `postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres`
6. Note the individual components:
   - **Host:** `aws-0-[region].pooler.supabase.com`
   - **Port:** `6543` (Supabase uses IPv4 connection pooling on port 6543)
   - **Database:** `postgres`
   - **Username:** `postgres.[project-ref]`
   - **Password:** Your database password.

### 2. Configure the Looker Studio Data Source
1. Open [Looker Studio](https://lookerstudio.google.com/) and click **Create** → **Data Source**.
2. Search for and select the **PostgreSQL** connector.
3. Choose the **BASIC** connection option and fill in the details:
   - **Hostname or IP address:** Paste the Host from step 1.
   - **Port:** `6543`
   - **Database:** `postgres`
   - **Username:** Paste the Username from step 1.
   - **Password:** Enter your database password.
4. **Enable SSL:** Check this box (Supabase requires SSL). You do not need to upload client certificates.
5. Click **AUTHENTICATE**.
6. You will see a list of tables. Select the table you want to analyze (e.g., `event_checkins`, `attendance_logs`, or `vip_guests`).
7. Click **CONNECT** in the top right corner.

*Note: Looker Studio connects from specific Google IP addresses. If you have IP Allowlisting enabled in Supabase (under Network Restrictions), you must add Google's Looker Studio IPs (`142.251.74.0/23` and `2001:4860:4807::/48`).*

---

## Part 2: Dynamic Dashboard Filtering by User ID

To simulate dashboards for different staff members or volunteers, you can use Looker Studio **Parameters** combined with a **Custom Query**. This allows you to input a `staff_ref` or `contact_id` and dynamically filter the entire dashboard.

### 1. Create a Custom Query Data Source
Instead of selecting a single table in Step 6 above, select the **CUSTOM QUERY** option.

### 2. Add a Parameter
1. In the Custom Query editor, click **+ ADD PARAMETER**.
2. Configure the parameter:
   - **Parameter Name:** `Viewer_ID`
   - **Parameter ID:** `viewer_id`
   - **Data Type:** Text
   - **Default Value:** Enter a default GHL Contact ID (e.g., the CTO's ID) so the dashboard doesn't break on load.
3. Click **Save**.

### 3. Write the Parameterized SQL Query
Write a SQL query that joins your relevant tables and filters based on the parameter. Looker Studio uses the `@parameter_name` syntax.

**Example Query for Staff Gamification (Easter Event):**
```sql
SELECT 
  ec.id,
  ec.first_name,
  ec.last_name,
  ec.event_id,
  ec.checked_in,
  ec.staff_ref,
  al.status as scan_status
FROM event_checkins ec
LEFT JOIN attendance_logs al ON ec.ghl_contact_id = al.contact_id
WHERE ec.staff_ref = @viewer_id
```

### 4. Build the Dashboard Controls
1. Click **CONNECT** to load the data source into a new report.
2. In the report editor, go to **Add a control** → **Input box**.
3. Set the **Control field** to your new `Viewer_ID` parameter.
4. Now, when you type a different GHL Contact ID into that input box, Looker Studio will pass it back to Supabase, re-run the SQL query, and update all charts on the page to reflect only that user's data.

---

## Part 3: Recommended Tables for Dashboards

Based on the Honor Church schema, here are the key tables to pull into Looker Studio:

| Table | Key Metrics | Important Columns |
| :--- | :--- | :--- |
| `event_checkins` | Registrations, RSVPs, Gamification | `staff_ref`, `checked_in`, `rsvp_status`, `guest_count` |
| `attendance_logs` | Physical door scans, Event popularity | `event_context`, `scanned_by_staff_id`, `status` |
| `vip_guests` | First-time visitor tracking, Pathway stages | `staff_ref`, `is_first_time`, `pathway_stage` |
| `volunteer_positions` | Volunteer gaps, Team health | `target_headcount`, `current_confirmed`, `gap_status` |

### Pro-Tip: Blending Data
If you prefer not to write complex SQL, you can connect each table individually (using the standard table selector) and use Looker Studio's **Blend Data** feature to join them visually. You can then apply a standard Filter Control (Dropdown or Input Box) on the `staff_ref` dimension to filter the blended data.
