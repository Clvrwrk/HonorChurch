# UI/UX Fixes Notes

## Issues Identified from Screenshots

### Issue 1: Ministry Hero - Heading Text Missing / Low Contrast
- Screenshot: CleanShot2026-03-22at21.28.26.png
- The ministry name "Honor Kids" is barely visible in the hero (dark text on dark background)
- The h1 at line 120-122 of ministries/[slug].astro has `text-white` class but the ministry name renders dark
- ROOT CAUSE: The h1 has no explicit color class — it inherits from parent but the `text-white` is on the parent div
- Actually looking at code, h1 has no explicit color. The parent div has `text-white` so it should inherit.
- BUT: The screenshot shows the title is VERY dark/invisible. This is because the hero_image opacity is 25% and the gradient overlay may not be covering the text area well.
- FIX: Add explicit `text-white` to the h1 element in ministries/[slug].astro line 120

### Issue 2: Event Hero - Title and Subtitle Missing
- Screenshot: CleanShot2026-03-22at21.28.51.png  
- Easter Celebration event hero shows only WORSHIP badge and Share button - NO title, NO subtitle
- The event has no hero_image so the image is not rendered
- The h1 and subtitle ARE in the code but they're invisible — same contrast issue
- ROOT CAUSE: The h1 and subtitle text are white but the background is also very dark (#0f172a) with no image
- Actually the issue is the text IS there but invisible because the dot-grid overlay and gradient are making the background too dark
- WAIT: Looking more carefully — the title "Easter Celebration" is completely missing from the hero
- The daysUntil badge shows "WORSHIP" category but no title
- ROOT CAUSE: The event record in Supabase for "easter-celebration" slug may have null/empty title, OR the hero text is rendering with wrong color
- We just updated the subtitle in Supabase - the title should be "Easter Celebration"
- The text IS white but the background is pure #0f172a dark — text should be visible
- ACTUAL ROOT CAUSE: The h1 is rendering but the text color may be getting overridden by something
- Need to add explicit `!text-white` or check if there's a CSS conflict

### Issue 3: Duplicate "Plan Your Visit" CTAs on Events page
- Screenshot: CleanShot2026-03-22at21.29.59.png
- The events page bottom shows TWO Plan Your Visit sections:
  1. "Your First Step Is Easier Than You Think" section with dark button
  2. "Ready to Go Deeper?" section with green button
- These are in the events/index.astro page footer area
- Need to check events/index.astro for duplicate CTA sections

### Issue 4: Ways to Give - 3 cards in 4-column grid (give.astro)
- Screenshot: CleanShot2026-03-22at21.31.37.png
- The give.astro page has `grid md:grid-cols-2 lg:grid-cols-4` but only 3 cards are showing
- The Supabase giving_methods table returns 3 records (app, online, in-person)
- FIX: Change grid to `lg:grid-cols-3` when 3 items, or add a 4th giving method

### Issue 5: Homepage Partner With Us - Cards missing icons
- Screenshot: CleanShot2026-03-22at21.33.45.png
- The GenerositySection cards show empty light-green boxes where icons should be
- ROOT CAUSE: The Supabase giving_methods records don't have an `icon` field
- The GenerositySection uses `<Fragment set:html={method.icon} />` which renders nothing when icon is undefined
- FIX: The GenerositySection is using LIVE data from Supabase (givingMethods.length > 0 = true)
  so it bypasses the fallback which has icons
- Need to either: (a) add icon SVG paths to Supabase giving_methods records, OR
  (b) map method_type to icon in the component

### Issue 6: Give Now button linking to wrong URL
- The hero "Give Now" button links to `https://app.axon.church/give` (line 115 of give.astro)
- Should link to `https://honorchurch.churchcenter.com/giving`
- FIX: Update href in give.astro line 115

### Issue 7: Event pages need inline registration module
- Currently registration is only in a modal (triggered by button)
- Need an inline registration form section in the main content area
- The sidebar has a registration card but the main column doesn't have inline form
- FIX: Add an inline registration section in the main column for pre-event pages with registration

## Files to Fix
1. /home/ubuntu/axon-church/src/pages/ministries/[slug].astro - Add explicit text-white to h1
2. /home/ubuntu/axon-church/src/pages/events/[slug].astro - Fix hero text visibility + add inline registration
3. /home/ubuntu/axon-church/src/pages/events/index.astro - Remove duplicate Plan Your Visit CTA
4. /home/ubuntu/axon-church/src/pages/give.astro - Fix grid columns + Give Now URL
5. /home/ubuntu/axon-church/src/components/sections/GenerositySection.astro - Fix missing icons
