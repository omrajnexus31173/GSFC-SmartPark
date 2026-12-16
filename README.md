# GSFC SmartPark

**Intelligent Parking. Smarter Campus.**

The official **AI-Based Smart Parking Management System** developed for **GSFC University**.
GSFC SmartPark is a complete, production-quality web platform for managing campus parking
across five university locations — built for students, university staff, administrators and
security personnel.

---

## 1. Overview

| Area | Technology |
| --- | --- |
| Frontend | Next.js (App Router) · React · TypeScript · Tailwind CSS · Lucide icons · Recharts |
| Backend / Database | Supabase PostgreSQL · Supabase Auth · Row Level Security · transactional RPC booking engine |
| Reports | Branded PDF export (jsPDF) · Excel export (SheetJS) |
| Deployment | GitHub → Vercel · Supabase hosted project |
| Scheduling | Vercel Cron → `/api/cron/sms-reminders` (server-side, browser-independent) |

### Key features

- **Five independent parking locations** — Under Anviksha Building (pilot), Right-Side Anviksha
  Parking, SOS Parking, Anganva Back-Side Parking, Girls Hostel Area Parking — each with its own
  slot inventory, allocations, bookings and analytics. New locations can be added without core
  system changes.
- **Three vehicle categories** (Two-Wheeler, Small Car, Large Car) × **two allocations**
  (Student, Staff) = six independent allocation groups. Students book student slots only; staff
  book staff slots only — enforced in PostgreSQL, not just in the UI.
- **Dynamic slot management** — admins create slots on demand with collision-safe auto IDs
  (`TW-ST-001`, `SC-SF-002`, …), edit, disable and remove them. Capacity is always computed
  from real slot records — never hardcoded.
- **Parking Layout Designer** — Method A: automatic rows × columns grid generation.
  Method B: manual drag, reposition and resize on a visual canvas. Layouts persist per slot.
- **Interactive booking map** (GSRTC seat-selection style) — green available · red booked ·
  blue selected · orange incorrectly parked · grey disabled. Availability is time-based.
- **1-minute temporary slot holds** with a visible countdown, backed by a unique partial index
  and row locks — double booking is impossible even under concurrency.
- **Transaction-safe booking engine** — `create_slot_hold`, `convert_hold_to_booking`,
  `cancel_booking` SECURITY DEFINER RPCs with `FOR UPDATE` locks and range-overlap checks.
- **SMS expiry confirmation (simulated)** — reminder 1 at T−30 min, reminder 2 at T−15 min,
  enforcement decision at T+2 min. NO or a missing response to **either** reminder restricts
  the vehicle for **7 days across all five locations**; restrictions lift automatically.
  Every simulated message is clearly labelled — no real SMS is ever claimed.
- **Role hierarchy** — Super Admin (environment-provisioned only), Admin, Security,
  Student/Staff — with strict backend RLS on every sensitive table.
- **Security portal** — booking/plate search, simulated entry & exit verification, manual
  verification, incorrect-parking and incident reporting (software-only; no hardware).
- **Complaints & support** — categories, optional attachments, status workflow
  (Submitted → Under Review → In Progress → Resolved/Rejected) with admin responses.
- **Analytics & AI-assisted insights** — utilization, peak-hour identification, 7-day demand
  forecasting (moving averages + least-squares regression over real booking data), optional
  server-side AI narration (`AI_API_KEY`). The core system works fully without AI.
- **Branded reports** — PDF and Excel exports carry the GSFC SmartPark identity and tagline.

## 2. Branding

- Product name: **GSFC SmartPark**
- Tagline: **"Intelligent Parking. Smarter Campus."**
- Institution: **GSFC University**
- Browser title: **GSFC SmartPark | GSFC University**
- Logo: `public/logo.svg` / `public/icon.svg` (navy badge, geometric "P", parking-bay accent)
- The same name, logo and tagline are designed for reuse in the future GSFC SmartPark
  Android/iOS application (`public/manifest.webmanifest`, `public/icon-512.png`).

## 3. Repository structure

```
├── public/                  # Brand assets (logo, favicons, hero) + manifest
├── scripts/render_icons.py  # Reproducible icon rendering from logo geometry
├── supabase/
│   ├── migrations/          # SQL migrations (schema, functions, RLS, seed, SMS scheduler)
│   └── setup/               # Protected Super Admin provisioning script
├── src/
│   ├── app/                 # Next.js App Router pages & API routes
│   │   ├── admin/           # Admin control panel (14 modules)
│   │   ├── dashboard/       # Student/Staff portal
│   │   ├── security/        # Security portal
│   │   └── api/             # Cron SMS scheduler + AI insights (server-side)
│   ├── components/          # UI components (AppShell, Logo, ui primitives)
│   ├── lib/                 # Supabase clients, types, insights, branded reports
│   └── middleware.ts        # Session refresh + route protection (defense in depth)
├── vercel.json              # Vercel Cron schedule for SMS reminders
└── .env.example             # Environment template (never commit real .env)
```

## 4. Supabase setup

1. Create a Supabase project at [supabase.com](https://supabase.com) (region close to campus).
2. Apply the migrations **in order** using the SQL editor or the CLI:

   ```bash
   # With the Supabase CLI:
   supabase link --project-ref <PROJECT_REF>
   supabase db push
   ```

   Or paste each file from `supabase/migrations/` into the SQL editor in numeric order:

   | Migration | Purpose |
   | --- | --- |
   | `0001_schema.sql` | Enums, tables, foreign keys, unique/check constraints, indexes |
   | `0002_functions.sql` | Role helpers, profile trigger, booking RPCs, holds, restrictions |
   | `0003_rls.sql` | Row Level Security policies for every sensitive table |
   | `0004_seed.sql` | The five parking locations + default policies |
   | `0005_sms_scheduler.sql` | Simulated SMS scheduler & response functions |

3. Provision the initial **Super Admin** (no public registration exists):

   ```bash
   # In the SQL editor, after registering the account:
   SELECT public.promote_to_super_admin('admin@gsfcuniversity.ac.in');
   ```

   See `supabase/setup/create_super_admin.sql`.

4. Copy `.env.example` → `.env.local` and fill in:

   | Variable | Purpose |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL (public) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon/public key (public) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Service-role key — **server only, never expose** |
   | `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | Environment-based Super Admin provisioning |
   | `CRON_SECRET` | Protects `/api/cron/*` endpoints |
   | `NEXT_PUBLIC_CAMPUS_TZ` | Campus timezone (default `Asia/Kolkata`) |
   | `AI_API_KEY` / `AI_API_URL` | Optional server-side AI narration |

5. **Auth URLs** — in Supabase Auth settings add the production URL and
   `<URL>/auth/callback` to the redirect allow-list.

6. **Storage** — create a `complaint-attachments` bucket (private) for complaint attachments.

> Security note: the service-role key is used only by server-side API routes (cron). All user
> traffic is governed by the anon key plus RLS. Never commit `.env` files.

## 5. Local development

```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck  # TypeScript validation
npm run build      # production build
```

## 6. Vercel deployment

1. Push this repository to GitHub.
2. In Vercel: **New Project → Import** the GitHub repository (framework: Next.js — auto-detected).
3. Add the environment variables from section 4 (mark secret values as *sensitive*).
4. Deploy. The `vercel.json` cron calls `/api/cron/sms-reminders` daily as a catch-up run
   (Hobby-plan limit), authenticated with `Authorization: Bearer $CRON_SECRET` — set
   `CRON_SECRET` in Vercel. For minute-level scheduling see "Known limitations" below.
5. Verify: auth login/callback, an end-to-end booking, the SMS scheduler response in
   `/admin/sms`, and PDF/Excel export from `/admin/reports`.

## 7. Booking rules (summary)

- Max booking duration: configurable (default 8 h) in **Admin → Policies**.
- Vehicle limits: default 2 two-wheelers + 2 cars per account (configurable).
- Cancellation is allowed until the booking starts; afterwards it is disabled.
- Number plates are unique **globally** — enforced by a PostgreSQL unique constraint.
- A 1-minute hold is placed on slot selection; the confirmation window shows a countdown.

## 8. SMS enforcement logic (simulated prototype)

| Time | Event |
| --- | --- |
| End − 30 min | Simulated SMS #1 — "Will you vacate? Reply YES/NO" |
| End − 15 min | Simulated SMS #2 — second confirmation request |
| End + 2 min | Enforcement decision |
| Decision | YES to **both** reminders and no NO → clear. NO, or any missing response → **7-day restriction** across all five locations (auto-lifts) |

Messages are stored in `sms_messages` with `is_simulated = true` and are labelled **Simulated SMS**
in the UI. A real SMS gateway can replace the simulator without changing the workflow.

## 9. Testing checklist

Authentication (student/staff registration, login/logout, role gates) · vehicles (duplicate
plate prevention, limits) · parking (dynamic slots, auto/manual layouts, allocations) ·
booking (time-based availability, 60-second hold + expiry, concurrency, cancellation) ·
SMS (both reminders, YES/NO/missing scenarios, 7-day restriction, auto expiry) ·
administration (notifications, complaints, reports, PDF/Excel, policies) ·
security portal (search, entry/exit logging, incidents) · RLS (each role sees only its rows) ·
responsive layout · production build (`npm run build` passes).

## 10. Known limitations & future work

- **SMS is simulated** by design for this prototype; integrate a production SMS gateway
  (e.g. an Indian DLT-approved provider) behind `run_sms_scheduler` later.
- **AI narration** requires `AI_API_KEY`/`AI_API_URL`; without them the UI reports a
  transparent statistical summary (moving averages + regression) — the system never pretends
  rule-based math is AI.
- **Entry/exit verification is manual/simulated** — no cameras, barriers, ESP32, MQTT or
  physical sensors, per the project scope.
- **University helpline** shows a placeholder — no phone number is invented. GSFC University
  administration should supply the official contact.
- **Cron frequency** — the bundled `vercel.json` schedules a **daily** catch-up run of
  `/api/cron/sms-reminders` (the Vercel Hobby plan only permits daily cron jobs). For
  production-grade minute-level reminder scheduling use either:
  1. an external free scheduler (e.g. cron-job.org, Upstash QStash) calling
     `https://<your-domain>/api/cron/sms-reminders` every minute with the header
     `Authorization: Bearer $CRON_SECRET`, or
  2. a Vercel Pro plan, which allows `* * * * *` in `vercel.json`.
  The scheduler is idempotent and catch-up safe — enforcement decisions are never missed;
  admins can also run it manually from **Admin → SMS Centre**.

---

© GSFC University · **GSFC SmartPark** · Intelligent Parking. Smarter Campus.
