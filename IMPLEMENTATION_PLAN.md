# DRVN Results — Backend & Dashboards Implementation Plan

Status: **Draft for review** · Tracking: [#6](https://github.com/nefloyd96/drivenresults/issues/6) · Last updated: 2026-12-02

This plan adds accounts, roles, bookable sessions, an approval-based booking flow, lead capture, email notifications, Google Calendar + Meet, and user/client/admin dashboards to the existing DRVN Results site. It is written to be implemented phase by phase, with each phase tracked as its own GitHub issue.

---

## 0. Decisions already made

| Topic | Decision |
| --- | --- |
| Database & auth | **Supabase** (Postgres + Supabase Auth, email + password only) |
| What a "session" is | A **bookable session type** (e.g. "Strategy Call — 45 min") that admins create and clients book |
| Booking confirmation | **Admin approves first.** A booking starts as `pending`; approval confirms it |
| Becoming a client | A `user` becomes a `client` when **their first booking is approved** |
| Payments | **Not handled online.** Clients receive an invoice outside the app. The app only tracks an informational invoice status |
| V1 extras | Email notifications, landing-form lead capture, Google Calendar + Meet links |
| UI rules | Dedicated pages with slugs for anything user-specific; modals only for confirmations and small field edits; toasts at the **top left** |
| Component library | shadcn/ui (project is already initialised with the `base-nova` style, Base UI primitives, lucide icons) |

## 1. Current state (what we're building on)

- Next.js 16 App Router, React 19, Tailwind v4, pnpm. Pages: `/`, `/services`, `/process`.
- shadcn initialised; only `accordion` and `button` are installed.
- Sentry (errors + tracing), Vercel Analytics and Speed Insights are already live.
- The landing page uses raw Tailwind colours (`zinc-*`, `yellow-*`) and a few helper classes in `globals.css` (`.gold-text`, `.eyebrow`, `.section-title`, `.field`). The `apply` form currently only flips local state — nothing is saved.
- No font is loaded via `next/font`; the site renders in Tailwind's default system sans stack.
- No database or auth is connected yet. `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` exists from v0 and will be used for auth email redirects in previews.

---

## 2. Roles, account status, and lifecycle

### 2.1 Roles

| Role | How you get it | Can do |
| --- | --- | --- |
| `user` | Signing up | Edit profile, request bookings, manage own pending bookings |
| `client` | First booking **approved** by an admin (automatic), or set manually by an admin | Everything a user can, plus the client dashboard (upcoming sessions, history, Meet links, invoice status) |
| `admin` | Granted only by another admin. The first admin is bootstrapped once by SQL | Full admin area |

Rules:
- Promotion `user → client` happens inside the same database transaction that approves the booking, and writes a `role_change` audit entry.
- Cancelling or completing bookings **never** demotes a client automatically. Only an admin can change a role back (logged).
- An admin cannot remove their own admin role or ban themselves, and the last remaining admin cannot be demoted.

### 2.2 Account status (separate from role)

| Status | Meaning | Effect |
| --- | --- | --- |
| `active` | Default | Normal access |
| `rejected` | Admin decided this account is not a fit | Can sign in and view their history, but **cannot request new bookings**. Pending bookings are rejected automatically. Sees a polite notice |
| `banned` | Abuse / spam | Signed out everywhere and **cannot sign in** (Supabase Auth ban via the Admin API, plus a proxy check). Pending and upcoming bookings are cancelled and the calendar events removed |

Every status change requires a reason (stored, shown only to admins) and is logged. Rejected and banned can both be reversed by an admin.

### 2.3 Lifecycle diagram

```
sign up ──► user (active)
              │ requests booking ──► booking: pending
              │                         │ admin approves ──► booking: confirmed ──► user becomes client
              │                         │ admin rejects  ──► booking: rejected (role unchanged)
              │
              ├─ admin rejects account ──► status: rejected (can't book)
              └─ admin bans account    ──► status: banned (can't sign in)
```

---

## 3. Page map

Slugs are lowercase, hyphenated. Bookings use a short human reference (e.g. `DRV-7K3Q9`) instead of a UUID in URLs. Admin client pages use the profile ID.

### 3.1 Public

| Route | Purpose | Notes |
| --- | --- | --- |
| `/` | Landing page (existing) | `#apply` form starts saving leads (Phase 3). "Book Strategy Call" buttons point to `/book` |
| `/services`, `/process` | Existing | No change except shared header/footer |
| `/book` | **New.** List of active session types | Public; anyone can browse |
| `/book/[sessionSlug]` | **New.** Pick a date and time slot | Public to view; sign-in required to submit (redirects back after login) |
| `/book/[sessionSlug]/confirm` | **New.** Review details, add a note, submit request | Signed-in only. Slot is re-validated on submit |
| `/privacy`, `/terms` | **Suggested.** Required now that we store personal data, login IPs and calendar data | Static content you provide |

### 3.2 Authentication

| Route | Purpose |
| --- | --- |
| `/signup` | Create account (name, email, password, optional company) |
| `/signup/check-email` | "Confirm your email" screen after sign-up |
| `/login` | Email + password sign-in. Supports `?next=` to return to the page you came from |
| `/forgot-password` | **Suggested.** Request a reset email |
| `/reset-password` | **Suggested.** Set a new password from the email link |
| `/logout` | Confirmation page with a sign-out button (works without JavaScript). Header menus sign out directly with a confirmation modal |
| `/auth/callback` | Route handler that exchanges the Supabase code for a session (required by Supabase) |
| `/auth/error` | Friendly error page for expired or invalid links |

### 3.3 Signed-in account area (users and clients)

One dashboard for both roles; what you see depends on role. This keeps a user with a pending booking and a long-standing client in the same place.

| Route | Purpose |
| --- | --- |
| `/dashboard` | Overview. **User:** welcome, status of pending requests, "Book a session" CTA. **Client:** next session (time, Meet link, add to calendar), recent sessions, invoice status |
| `/dashboard/bookings` | All my bookings with tabs: Upcoming, Pending, Past, Cancelled |
| `/dashboard/bookings/[reference]` | Booking detail: time in my timezone, session type, status timeline, Meet link (once confirmed), my notes, invoice status. Actions: cancel, request reschedule |
| `/dashboard/bookings/[reference]/reschedule` | Pick a new slot. Rescheduling a confirmed booking sends it back to `pending` for approval |
| `/account/profile` | Name, company, phone, website, timezone, avatar. Small field edits can use a modal |
| `/account/security` | **Suggested.** Change password, change email, sign out of other devices, recent sign-ins (from login history) |
| `/account/notifications` | **Suggested.** Choose which optional emails to receive (reminders). Transactional emails can't be turned off |

### 3.4 Admin area (`/admin/*`, admins only)

| Route | Purpose |
| --- | --- |
| `/admin` | **Suggested.** Overview: pending approvals (the main to-do list), today's sessions, new leads, new sign-ups this week |
| `/admin/bookings` | Table of all bookings. Filters: status, session type, date range, client. "Pending" is the default tab |
| `/admin/bookings/[reference]` | Booking detail: client card, status timeline, internal notes, invoice status. Actions: approve, reject (with reason), reschedule, cancel, mark completed / no-show |
| `/admin/sessions` | Session types list (your "session management"): active/inactive, duration, sort order |
| `/admin/sessions/new` | Create a session type |
| `/admin/sessions/[slug]` | Edit a session type, see its change history and upcoming bookings |
| `/admin/availability` | **Suggested as its own page.** Weekly availability rules (per weekday time ranges, optionally per session type) and booking rules (notice period, booking window, buffers) |
| `/admin/availability/exceptions` | Date-specific exceptions: block a day or time range (holiday) or add extra hours. Shown on a calendar |
| `/admin/clients` | Everyone with an account. Tabs: Clients, Users, Rejected, Banned. Search, filter by sign-up date and last activity |
| `/admin/clients/[id]` | Person profile: details, role, status, bookings, login history, leads they came from, internal notes, audit trail. Actions: change role, reject, ban, restore |
| `/admin/leads` | **Suggested.** Landing-form submissions with status (new, contacted, qualified, converted, archived) |
| `/admin/leads/[id]` | Lead detail, notes, link to the matching account if they sign up with the same email |
| `/admin/reports` | Reporting (see section 7) |
| `/admin/activity` | **Suggested.** Searchable audit log and login history across the whole app |
| `/admin/settings` | Business details, business timezone, booking rules defaults, notification recipients, Google Calendar connection, email sender details |

### 3.5 Navigation shells

- **Marketing shell** — existing header/footer, extracted into shared components. Header shows "Log in" or the account menu.
- **Account shell** (`/dashboard`, `/account`) — slim top bar with logo, "Book a session" button, account menu; content max width ~1100px. Mobile: bottom-aligned primary action.
- **Admin shell** (`/admin`) — shadcn `Sidebar` (collapsible to icons) with groups: Overview, Bookings, Sessions, Availability, Clients, Leads, Reports, Activity, Settings. Pending-approval count badge on Bookings. Breadcrumbs in the top bar. Mobile: sidebar becomes a sheet.

### 3.6 Route protection

- `proxy.ts` (Next.js 16) refreshes the Supabase session on every request and redirects:
  - signed-out visitors on `/dashboard`, `/account`, `/admin`, `/book/*/confirm` → `/login?next=…`
  - banned accounts → signed out → `/login` with a generic notice
  - non-admins on `/admin/*` → `/dashboard` (a 404 is also acceptable; avoids revealing the area)
- Every admin page and server action re-checks the role on the server. The proxy redirect is a convenience, not the security boundary; RLS is.

---

## 4. Data model

All tables live in the `public` schema with **RLS enabled**. Times are stored as `timestamptz` (UTC); display converts to the viewer's timezone. Schema changes are applied through the Supabase MCP in transactions, before any code depends on them.

### 4.1 Enums

```
app_role:          user | client | admin
account_status:    active | rejected | banned
booking_status:    pending | confirmed | rejected | cancelled | completed | no_show
cancelled_by:      client | admin | system
location_type:     google_meet | phone | in_person
invoice_status:    not_applicable | to_invoice | invoiced | paid
lead_status:       new | contacted | qualified | converted | archived
exception_kind:    blocked | extra_hours
login_event_type:  sign_in | sign_in_failed | sign_out | password_reset_requested | password_changed | email_changed
```

### 4.2 Core tables

**`profiles`** — one row per account, created automatically by a trigger on sign-up.
| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | references `auth.users(id)` on delete cascade |
| `email` | text | copied from auth for admin search |
| `full_name`, `company`, `phone`, `website` | text | user-editable |
| `timezone` | text | IANA name, defaults from browser at sign-up |
| `avatar_url` | text | optional (Blob storage later) |
| `role` | app_role | default `user`. **Not writable by the user** |
| `status` | account_status | default `active`. **Not writable by the user** |
| `status_reason` | text | admin-only reason for rejected/banned |
| `became_client_at` | timestamptz | set on promotion |
| `last_sign_in_at` | timestamptz | updated on sign-in |
| `created_at`, `updated_at` | timestamptz | |

Users can only update their own profile, and only the user-editable columns (enforced with column-level grants, not just app code).

**`session_types`** — what can be booked.
| Column | Notes |
| --- | --- |
| `id`, `slug` (unique), `name`, `short_description`, `description` | |
| `duration_minutes` | e.g. 30, 45, 60 |
| `buffer_before_minutes`, `buffer_after_minutes` | override global defaults |
| `location_type` | default `google_meet` |
| `requires_approval` | default `true` (kept for future instant-book types) |
| `min_notice_hours`, `max_advance_days` | nullable; fall back to settings |
| `max_per_day` | optional cap |
| `price_note` | informational text only, e.g. "Invoiced after the call" |
| `is_active`, `sort_order` | |
| `created_at`, `updated_at`, `archived_at` | session types are archived, never hard-deleted, so history stays intact |

**`availability_rules`** — recurring weekly hours.
| Column | Notes |
| --- | --- |
| `id`, `weekday` (0–6), `start_time`, `end_time` | local time in the business timezone |
| `session_type_id` | nullable = applies to all session types |
| `effective_from`, `effective_until` | nullable date range, so schedules can change in the future without editing the past |
| `is_active` | |

**`availability_exceptions`** — one-off changes.
| Column | Notes |
| --- | --- |
| `id`, `kind` (`blocked` / `extra_hours`) | |
| `starts_at`, `ends_at` | timestamptz; a full-day block is midnight to midnight in the business timezone |
| `session_type_id` | nullable = all types |
| `reason` | e.g. "Public holiday" (admin-only) |

**`bookings`**
| Column | Notes |
| --- | --- |
| `id`, `reference` (unique, e.g. `DRV-7K3Q9`) | |
| `user_id` → profiles, `session_type_id` → session_types | |
| `starts_at`, `ends_at` | `ends_at` = start + duration |
| `blocked_range` | generated `tstzrange` including buffers, used for the overlap guard |
| `status` | booking_status |
| `client_note` | what the client wants to discuss |
| `rejection_reason`, `cancellation_reason`, `cancelled_by` | |
| `timezone_at_booking` | the client's timezone when they booked |
| `google_event_id`, `meet_url` | set after approval |
| `invoice_status`, `invoice_reference` | informational only (no payments online) |
| `approved_by`, `approved_at` | |
| `rescheduled_from_id` | links to the original booking when rescheduled |
| `created_at`, `updated_at` | |

Double-booking guard: a Postgres **exclusion constraint** (`btree_gist`) rejects any two bookings whose `blocked_range` overlaps while their status is `pending` or `confirmed`. A pending request therefore holds its slot until it is approved, rejected, or expires.

**`leads`** — landing-page form submissions.
`id`, `full_name`, `company`, `email`, `website`, `industry`, `monthly_budget`, `business_stage`, `message`, `status` (lead_status), `profile_id` (nullable, linked when the same email signs up), `source` (`landing_apply`), `utm` jsonb, `ip_hash`, `created_at`.

**`app_settings`** — a single row.
Business name, business timezone, default buffers, default minimum notice (e.g. 24h), default booking window (e.g. 60 days), slot interval (e.g. 15/30 min), pending-request expiry (e.g. 72h), client cancellation cut-off (e.g. 24h), admin notification emails, email sender name/reply-to, Google calendar ID.

**`admin_notes`** — private notes, never visible to users.
`id`, `entity_type` (`profile` / `booking` / `lead`), `entity_id`, `author_id`, `body`, `created_at`. Kept in its own table so internal notes can't leak through a client's access to their own booking row.

### 4.3 History & audit tables (what you asked to track, plus suggestions)

| Table | Records | Written by |
| --- | --- | --- |
| `login_events` | **Login history:** sign-ins, failed attempts, sign-outs, password resets/changes, email changes, with IP, user agent, approximate location (country/city from Vercel headers) | Server actions around Supabase Auth calls |
| `booking_events` | **Booking history:** every status change and edit (requested, approved, rejected, rescheduled, cancelled, completed, no-show, invoice status changed) with actor, old/new values, reason | Database trigger on `bookings` (cannot be skipped by app code) |
| `session_type_revisions` | **Session history:** every change to a session type (who, when, before/after snapshot) | Database trigger on `session_types` |
| `audit_log` | **Suggested.** Every admin action across the app: role changes, rejections, bans/restores, availability rule and exception changes, settings changes, lead status changes, manual edits | Triggers on the relevant tables + server actions |
| `notification_log` | **Suggested.** Every email sent: recipient, template, related booking/lead, provider message ID, status (sent/failed). Lets you answer "did the client get the confirmation?" | Email service |
| `calendar_sync_log` | **Suggested.** Google Calendar create/update/delete attempts and errors, so sync failures are visible and retryable | Calendar service |

Also tracked as columns: `profiles.last_sign_in_at`, `profiles.became_client_at`, and lead → account conversion via `leads.profile_id`.

History tables are **append-only**: no update or delete grants for anyone except via retention jobs. Suggested retention: login events 12 months, everything else kept indefinitely (confirm with your privacy policy).

### 4.4 Access rules (RLS summary)

A `security definer` helper `public.is_admin()` (with `search_path = ''`) checks the caller's role, so policies stay short and can't recurse.

| Table | Users / clients | Admins | Anonymous visitors |
| --- | --- | --- | --- |
| `profiles` | Read and update own row (editable columns only) | Read/update all | None |
| `session_types` | Read active | Full | Read active |
| `availability_rules` / `exceptions` | None directly — slots come from a server function that returns only free times | Full | None |
| `bookings` | Read own. Create/cancel/reschedule **only through database functions** that enforce the rules | Full | None |
| `booking_events` | Read events for own bookings (reasons marked internal are hidden) | Read all | None |
| `leads` | None | Full | Insert only (no read-back) |
| `admin_notes`, `audit_log`, `login_events`, `notification_log`, `calendar_sync_log`, `session_type_revisions` | `login_events`: read own only. Others: none | Read all | None |
| `app_settings` | Read public fields via a view | Full | Read public fields via a view |

### 4.5 Database functions (the only way bookings change)

| Function | Called by | Does |
| --- | --- | --- |
| `request_booking(session_type_id, starts_at, note)` | user/client | Checks account is `active`, slot is inside availability, outside exceptions, meets notice/window rules, under daily cap; inserts `pending` booking. The exclusion constraint is the final race-condition guard |
| `cancel_booking(booking_id, reason)` | owner / admin | Applies the cancellation cut-off for clients; admins can always cancel |
| `request_reschedule(booking_id, new_starts_at)` | owner | Creates the new pending booking linked to the old one and releases the old slot only after approval |
| `approve_booking(booking_id)` | admin | Sets `confirmed`, records approver, **promotes `user → client`** if this is their first approved booking, logs both changes |
| `reject_booking(booking_id, reason)` | admin | Sets `rejected`, frees the slot |
| `set_account_status(profile_id, status, reason)` | admin | Rejects/bans/restores, cascades to bookings as described in 2.2 |
| `set_role(profile_id, role)` | admin | With the last-admin and self-demotion guards |
| `expire_pending_bookings()` | scheduled job | Rejects pending requests older than the expiry setting with reason "expired" |

Side effects that talk to outside services (emails, Google Calendar) run in server code **after** the database function succeeds, so a Google or email outage never blocks an approval. Failures are logged and retried.

### 4.6 Slot calculation

`getAvailableSlots(sessionTypeSlug, fromDate, toDate)` (server-only, TypeScript, unit-tested):
1. Expand active `availability_rules` for each day in the business timezone.
2. Add `extra_hours` exceptions, subtract `blocked` exceptions.
3. Subtract existing `pending`/`confirmed` bookings including buffers.
4. (Phase 8) Subtract busy times from the admin's Google Calendar.
5. Apply minimum notice, booking window, and daily cap.
6. Cut the remaining ranges into slots at the configured interval and duration.
7. Return slots as UTC; the UI shows them in the visitor's timezone with the timezone name visible and changeable.

---

## 5. Integrations

| Integration | Purpose | Setup |
| --- | --- | --- |
| **Supabase** | Database, auth, RLS | Connect through v0 (injects env vars). Schema via Supabase MCP. Auth emails redirect through `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` in previews and `/auth/callback` in production |
| **Resend** | Transactional email, and custom SMTP for Supabase auth emails | Connect through v0. Needs a verified sending domain (e.g. `mail.drvnresults.com`). Supabase's built-in email is limited to ~2 emails/hour and can't be used for real users |
| **Google Calendar + Meet** | Create a calendar event with a Meet link on approval; update/cancel it on changes; optionally read busy times | Connected to the admin's Google account through Vercel Connect (managed tokens, no keys in the codebase). Events are created on the calendar chosen in Settings with the client as an attendee |
| **Vercel Cron** | Reminders and pending-request expiry | `vercel.json` cron hitting protected route handlers |
| **Sentry** | Already live. Add context (user ID, booking reference — never emails or notes) to errors in server actions | — |

### 5.1 Emails in V1

| Email | To | Trigger |
| --- | --- | --- |
| Confirm your email / reset password | User | Supabase Auth (sent through Resend SMTP, branded templates) |
| Booking requested | Client + admin | `request_booking` |
| Booking confirmed (with Meet link and `.ics` attachment) | Client | `approve_booking` |
| Booking declined (with reason, if given) | Client | `reject_booking` / expiry |
| Booking rescheduled / cancelled | Client + admin | Respective functions |
| Reminder (24h before) | Client | Cron, respects notification preferences |
| New lead | Admin | Landing form submission |
| Account rejected | User | `set_account_status` (no email for bans) |

Templates built with React Email, styled with the brand guide in section 8.

---

## 6. UI/UX conventions

### 6.1 Pages vs modals vs inline

| Use a **page** (with a slug) for | Use a **modal** (`AlertDialog` / `Dialog`) for | Use **inline** for |
| --- | --- | --- |
| Anything about a specific person, booking, lead, or session type | Confirming destructive or important actions: cancel booking, approve, reject (with reason field), ban, change role, sign out, delete exception | Toggling active/inactive, filters, tab switches |
| Multi-step flows (booking, rescheduling) | Editing one or two fields: rename, change invoice status, edit phone number, add an internal note | Search |
| Create/edit forms with more than ~3 fields | Choosing a reason from a short list | |

Every page is linkable and the browser back button always works. Mobile uses `Drawer` instead of `Dialog` for small edits.

### 6.2 Toasts

- shadcn **Sonner**, one `<Toaster position="top-left" />` in the root layout, themed to the brand.
- Success: short past tense ("Booking approved"). Error: what happened + what to do ("Couldn't approve — that slot is no longer free. Pick another time."). Never show raw database or auth errors.
- Reversible actions offer **Undo** in the toast where it's safe (e.g. archive lead). Destructive actions use a confirmation modal instead.
- Toasts are announced to screen readers (Sonner handles `aria-live`) and stay ≥4s; errors stay until dismissed.

### 6.3 Forms

- shadcn `Field` + `Input`/`Select`/`Textarea` with labels always visible (no placeholder-only fields — the current landing form relies on placeholders and `aria-label`; we'll add visible labels when we touch it).
- Validation with Zod, shared by client and server. Errors show under the field and in a summary toast.
- Submit buttons show a spinner and are disabled while pending. Enter-to-submit ignores IME composition.

### 6.4 Empty, loading and error states

Every list has an `Empty` state with one clear next action (e.g. "No bookings yet — Book a session"). Loading uses `Skeleton` shaped like the content. Each route segment has `loading.tsx` and `error.tsx` (errors reported to Sentry).

### 6.5 Accessibility

Keyboard-reachable everything, visible focus ring in gold, `sr-only` labels for icon buttons, colour never the only signal for status (badges include text), AA contrast on all text (note: `text-zinc-500/600` on near-black used on the landing page is below AA for small text — dashboards will use `muted-foreground` `#a1a1aa` minimum).

---

## 7. Reporting (`/admin/reports`)

Date-range picker (default: last 90 days) and session-type filter. Built with shadcn Charts.

- **Bookings over time** — requested vs confirmed per week.
- **Approval funnel** — requested → approved → completed; rejection and expiry rates; median time to approve.
- **Attendance** — completed vs cancelled vs no-show, by session type.
- **Growth funnel** — leads → sign-ups → users who booked → clients.
- **Utilisation** — booked hours vs available hours per week.
- **Session type popularity** — bookings and completion rate per type.
- **Invoicing** — completed sessions by invoice status (to invoice / invoiced / paid).
- **Export** — CSV download of bookings, clients, and leads for the selected range.

Reports read from SQL views restricted to admins, so numbers are computed in the database.

---

## 8. Brand guide (for every new page and element)

Derived from the current landing page. Goal: dashboards feel like the same product, but calmer and denser.

### 8.1 Personality

Confident, precise, performance-focused. Dark, high contrast, with gold used sparingly for what matters most. No playful illustration, no emojis.

### 8.2 Colour tokens

The landing page currently uses raw Tailwind classes. Phase 1 moves these into semantic tokens in `app/globals.css` so every new page uses tokens, not hex or `zinc-*` classes. The landing page is migrated to the same tokens without visual change.

| Token | Value | Used for |
| --- | --- | --- |
| `--background` | `#0a0a0a` | Page background |
| `--card` / `--popover` | `#18181b` (zinc-900) | Cards, dialogs, menus, table header |
| `--muted` | `#111113` | Sidebar, inset panels, table row hover |
| `--border` / `--input` | `#27272a` (zinc-800) | Borders, input outlines |
| `--foreground` | `#fafafa` | Primary text |
| `--muted-foreground` | `#a1a1aa` (zinc-400) | Secondary text (minimum for body copy) |
| `--primary` / `--ring` | `#facc15` (yellow-400) | Primary buttons, focus ring, active nav, key numbers |
| `--primary-foreground` | `#09090b` | Text on gold |
| `--success` (new) | `#34d399` (emerald-400) | Confirmed status, success toasts (already used by the landing form's success state) |
| `--destructive` | `#f87171` (red-400) | Reject, ban, cancel, errors |

Palette rule: **gold, near-black, zinc neutrals**, plus emerald and red reserved strictly for status. Gold should cover well under 10% of any screen — one primary action per view.

Status badges (text + colour, never colour alone):
`pending` gold outline · `confirmed` emerald · `rejected` / `cancelled` red outline · `completed` neutral · `no_show` red solid-muted · `banned` red solid · `rejected account` red outline.

### 8.3 Typography

- One family for everything (currently the system sans stack). **Open question:** we recommend loading **Geist** via `next/font` for consistent rendering across devices; the landing page would look slightly different. Otherwise we keep the system stack.
- Monospace (`font-mono`) only for references, codes, and small tags (`DRV-7K3Q9`, `/01`) — matches the landing page.
- Scale:
  - Marketing headlines: `font-black`, tight tracking (`-0.04em` to `-0.06em`), `.section-title`.
  - Dashboard page title: `text-2xl font-bold tracking-tight`. Section title: `text-lg font-semibold`.
  - Body: `text-sm leading-6` in dashboards, `text-base leading-7` on marketing.
  - Eyebrow: `.eyebrow` (uppercase, `tracking-[0.2em]`, gold) — marketing and empty states only, not in tables.
- `.gold-text` gradient is for **marketing headlines only**, never in dashboards.

### 8.4 Shape, spacing, depth

| Element | Marketing (existing) | Dashboards (new) |
| --- | --- | --- |
| Primary button | Pill (`rounded-full`), `min-h-12`, bold, gold, `ArrowUpRight` icon | Pill kept for the one primary CTA per page (`h-10`). Secondary/table actions: `rounded-lg`, `h-9`, outline or ghost |
| Cards | `rounded-2xl`, `border-zinc-800`, `bg-zinc-900/50` | Same (`rounded-2xl`, `border`, `bg-card`), `p-5`–`p-6` |
| Hero panels | `rounded-3xl` with gold gradient border | Not used in dashboards |
| Inputs | `.field` — `rounded-xl`, `py-4` | `rounded-lg`, `h-10`; `.field` stays for marketing forms |
| Radius token | `--radius: 0.75rem` | unchanged |
| Spacing | Generous (`py-24`+) | Page padding `p-6 lg:p-8`, section gap `gap-6`, form gap `gap-4` |
| Shadows | Soft gold glow on primary CTA | No glow in dashboards; depth comes from borders |

### 8.5 Iconography and motion

- lucide icons only, `size-4` in buttons/tables, `size-5` in nav, `size-6` for empty states. Icon tiles: `rounded-xl bg-primary/10 text-primary` (matches service cards).
- Motion: keep the subtle hover lift (`-translate-y-0.5`) on marketing buttons only. Dashboards use colour/opacity transitions, no movement. All motion respects `prefers-reduced-motion`.
- The animated gold pixel background (`body::before/after`) stays on marketing pages only. Account and admin shells turn it off — it distracts in dense screens.

### 8.6 shadcn components to add

`sonner`, `dialog`, `alert-dialog`, `drawer`, `sheet`, `sidebar`, `breadcrumb`, `dropdown-menu`, `avatar`, `badge`, `card`, `tabs`, `table` (+ TanStack data table pattern), `pagination`, `input`, `textarea`, `select`, `field`, `label`, `checkbox`, `switch`, `radio-group`, `calendar`, `popover`, `tooltip`, `skeleton`, `empty`, `separator`, `chart`, `spinner`.

Components are customised only through tokens and `className` — no forks of shadcn source unless unavoidable.

---

## 9. Security & privacy

- RLS on every table; the service-role key is used only in server code for Admin API calls (ban, confirm) and never reaches the browser.
- Roles and status live in `profiles` with column-level grants preventing self-edits; never in user-editable auth metadata.
- All mutations go through server actions or database functions with Zod validation; parameterised queries only.
- Auth calls run server-side so error messages are generic ("Invalid email or password") while still telling users what they must act on (unconfirmed email, weak password).
- Rate limiting on login, sign-up, password reset, lead form and booking requests (Upstash Redis — optional, only if abuse appears; Supabase's built-in limits apply meanwhile). Honeypot field + time-to-submit check on the public lead form.
- Security headers in `next.config.mjs`: `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `X-Frame-Options: SAMEORIGIN` (the app now has signed-in, state-changing UI), `Permissions-Policy`, and a report-only CSP listing the Supabase URL in `connect-src`, tightened later.
- IP addresses in login history are needed for security review; leads store a hashed IP only. Both covered in `/privacy`.
- Sentry never receives emails, notes, or form contents.
- DeepSec review before merging Phases 2, 5 and 6.

---

## 10. Phased delivery

Each phase becomes its own GitHub issue (linked to #6) and its own PR, and ends with a working preview. Phases 1–2 must go first; 3 can run in parallel with 4.

### Phase 1 — Brand tokens & app shells
- Move landing colours into semantic tokens (section 8.2) with no visual change; decide on the font.
- Add the shadcn components from 8.6 and the top-left Sonner `Toaster`.
- Extract shared marketing header/footer; build empty account and admin shells (sidebar, breadcrumbs, mobile sheet).
- Add security headers.
- **Done when:** landing pages look identical; `/dashboard` and `/admin` shells render with placeholder content on desktop and mobile.

### Phase 2 — Supabase, auth, profiles, roles, login history
- Connect Supabase; create enums, `profiles`, `app_settings`, `login_events`, `audit_log`, `is_admin()`, sign-up trigger, column grants, RLS.
- Build `/signup`, `/signup/check-email`, `/login`, `/logout`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/auth/error`, `/account/profile`, `/account/security`.
- `proxy.ts` session refresh and route protection; banned check.
- Bootstrap the first admin account.
- **Done when:** a new account can sign up, confirm, log in, edit their profile, and log out; sign-ins and failures appear in `login_events`; a non-admin is blocked from `/admin` both by redirect and by RLS.

### Phase 3 — Lead capture
- `leads` table; landing `#apply` form saves through a server action with validation, honeypot, and visible labels; success toast plus the existing success panel.
- `/admin/leads` and `/admin/leads/[id]` with status changes and notes; auto-link leads to accounts by email.
- **Done when:** a submission from the live form appears in the admin list and the visitor can't read any lead data.

### Phase 4 — Session types & availability
- `session_types`, `session_type_revisions`, `availability_rules`, `availability_exceptions`.
- `/admin/sessions` (list/new/edit), `/admin/availability`, `/admin/availability/exceptions` with calendar view.
- `getAvailableSlots` with unit tests (timezones, DST changes, buffers, exceptions, notice and window rules).
- **Done when:** an admin can define weekly hours and a holiday, and the slot function returns the expected slots in tests.

### Phase 5 — Booking flow, approvals, role promotion
- `bookings`, `booking_events`, exclusion constraint, booking database functions (4.5), `admin_notes`.
- Public `/book`, `/book/[sessionSlug]`, `/book/[sessionSlug]/confirm`.
- `/dashboard`, `/dashboard/bookings`, `/dashboard/bookings/[reference]`, `/reschedule`.
- `/admin/bookings`, `/admin/bookings/[reference]` with approve/reject/cancel/complete/no-show and invoice status.
- Pending-request expiry cron.
- **Done when:** a user requests a slot, the slot disappears for others, an admin approves it, the user becomes a client, and every step shows in the booking timeline; two simultaneous requests for one slot result in exactly one booking.

### Phase 6 — Client management (reject / ban) & activity
- `/admin/clients` and `/admin/clients/[id]` with role change, reject, ban, restore (confirmation modals with reasons) and all history panels.
- Supabase Auth ban integration and booking cascade.
- `/admin/activity` audit and login history views.
- **Done when:** a banned user is signed out and cannot sign in; a rejected user can sign in but can't book; every action is in the audit log.

### Phase 7 — Email notifications
- Connect Resend; verify sending domain; route Supabase auth emails through Resend SMTP.
- React Email templates for section 5.1; `notification_log`; 24h reminder cron; `/account/notifications`.
- **Done when:** each trigger sends the right email to the right person, failures are logged, and reminders respect preferences.

### Phase 8 — Google Calendar + Meet
- Connect the admin Google account through Vercel Connect; choose the calendar in `/admin/settings`.
- Create the event with a Meet link on approval; update on reschedule; delete on cancel/ban; `calendar_sync_log` with retry.
- Subtract Google busy times from availability.
- **Done when:** approving a booking creates a calendar event with a Meet link that appears in the confirmation email and the client's booking page.

### Phase 9 — Reporting & settings
- Report SQL views, `/admin/reports` charts and CSV exports, `/admin` overview, `/admin/settings`.
- **Done when:** report numbers match direct SQL counts for a test dataset.

### Phase 10 — Hardening & launch
- Enforce CSP, add rate limits if needed, `/privacy` and `/terms`, accessibility pass, QA recordings of the main flows, DeepSec review of the full project, production smoke test.

---

## 11. Testing strategy

- **Unit (Vitest):** slot calculation, reference generator, validation schemas, role/status guards.
- **Database:** SQL checks that each RLS policy allows and denies what it should (user vs other user vs admin vs anonymous), and that the exclusion constraint blocks overlaps.
- **Browser QA:** recorded walkthroughs of sign-up → book → approve → client dashboard, reschedule, cancel, reject, ban, and lead submission, at desktop and mobile sizes.
- **Monitoring:** Sentry alerts for server action errors and calendar/email sync failures.

---

## 12. Open questions for you

1. **Font:** load Geist (or another font) site-wide, or keep the current system font?
2. **Rejected accounts:** is "can sign in but can't book" right, or should rejected accounts also be blocked from signing in?
3. **Booking rules defaults:** minimum notice (24h?), booking window (60 days?), slot interval (30 min?), pending expiry (72h?), client cancellation cut-off (24h?).
4. **Business timezone** for availability (e.g. `America/New_York`)?
5. **Admins:** who should be the first admin (email), and will there be more than one admin or team members with limited access (e.g. a "staff" role that can manage bookings but not settings)?
6. **Guest booking:** should someone be able to request a session without creating an account first? (Plan assumes an account is required.)
7. **Sending domain** for email (e.g. `mail.drvnresults.com`) — you'll need access to DNS to verify it.
8. **Google account** whose calendar holds the sessions, and should clients be added as event attendees (they'd get Google's own invite email too)?
9. **Invoice tracking:** is the simple `to invoice / invoiced / paid` status per booking enough, or do you also want invoice numbers/amounts recorded?
10. **Legal pages:** do you have privacy policy and terms text, or should we draft placeholders for your lawyer to review?
