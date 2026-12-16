-- ============================================================
-- GSFC SmartPark — Migration 0001: Core schema
-- AI-Based Smart Parking Management System · GSFC University
-- ============================================================

-- ---------- Enums ----------
CREATE TYPE public.user_role AS ENUM ('super_admin', 'admin', 'security', 'student', 'staff');
CREATE TYPE public.person_type AS ENUM ('student', 'staff');
CREATE TYPE public.vehicle_category AS ENUM ('two_wheeler', 'small_car', 'large_car');
CREATE TYPE public.allocation_type AS ENUM ('student', 'staff');
CREATE TYPE public.slot_status AS ENUM ('active', 'disabled');
CREATE TYPE public.booking_status AS ENUM ('confirmed', 'cancelled', 'completed', 'no_show');
CREATE TYPE public.hold_status AS ENUM ('active', 'converted', 'expired', 'released');
CREATE TYPE public.complaint_status AS ENUM ('submitted', 'under_review', 'in_progress', 'resolved', 'rejected');
CREATE TYPE public.restriction_status AS ENUM ('active', 'expired', 'overridden');
CREATE TYPE public.sms_kind AS ENUM ('expiry_reminder_1', 'expiry_reminder_2', 'enforcement', 'welcome', 'custom');
CREATE TYPE public.sms_direction AS ENUM ('outbound', 'inbound');
CREATE TYPE public.log_event AS ENUM ('entry', 'exit', 'manual_verification');
CREATE TYPE public.incident_type AS ENUM ('incorrect_parking', 'parking_incident', 'other');

-- ---------- Profiles ----------
CREATE TABLE public.profiles (
  id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name     TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  phone         TEXT,
  person_type   public.person_type NOT NULL,
  enrollment_no TEXT,
  staff_id      TEXT,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT person_identifier_present CHECK (
    (person_type = 'student' AND enrollment_no IS NOT NULL) OR
    (person_type = 'staff'   AND staff_id IS NOT NULL)
  ),
  CONSTRAINT enrollment_no_unique UNIQUE (enrollment_no),
  CONSTRAINT staff_id_unique UNIQUE (staff_id)
);
CREATE INDEX profiles_person_type_idx ON public.profiles (person_type);

-- ---------- User roles ----------
CREATE TABLE public.user_roles (
  user_id    UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role       public.user_role NOT NULL,
  granted_by UUID,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX user_roles_role_idx ON public.user_roles (role);

-- ---------- Parking locations ----------
CREATE TABLE public.parking_locations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Parking layouts ----------
CREATE TABLE public.parking_layouts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID NOT NULL REFERENCES public.parking_locations(id) ON DELETE CASCADE,
  name        TEXT NOT NULL DEFAULT 'Default layout',
  method      TEXT NOT NULL CHECK (method IN ('auto', 'manual')),
  rows        INT,
  cols        INT,
  spacing     INT NOT NULL DEFAULT 8,
  orientation TEXT NOT NULL DEFAULT 'horizontal' CHECK (orientation IN ('horizontal', 'vertical')),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_by  UUID REFERENCES public.profiles(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX parking_layouts_location_idx ON public.parking_layouts (location_id);

-- ---------- Parking slots ----------
CREATE TABLE public.parking_slots (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID NOT NULL REFERENCES public.parking_locations(id) ON DELETE CASCADE,
  layout_id   UUID REFERENCES public.parking_layouts(id) ON DELETE SET NULL,
  slot_code   TEXT NOT NULL,               -- e.g. TW-ST-001 (unique per location)
  category    public.vehicle_category NOT NULL,
  allocation  public.allocation_type NOT NULL,
  status      public.slot_status NOT NULL DEFAULT 'active',
  length_cm   INT NOT NULL DEFAULT 500,
  width_cm    INT NOT NULL DEFAULT 250,
  row_idx     INT NOT NULL DEFAULT 0,
  col_idx     INT NOT NULL DEFAULT 0,
  x           NUMERIC(8,2) NOT NULL DEFAULT 0,
  y           NUMERIC(8,2) NOT NULL DEFAULT 0,
  w           NUMERIC(8,2) NOT NULL DEFAULT 60,
  h           NUMERIC(8,2) NOT NULL DEFAULT 100,
  orientation TEXT NOT NULL DEFAULT 'vertical' CHECK (orientation IN ('horizontal', 'vertical')),
  seq         INT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT slot_code_unique_per_location UNIQUE (location_id, slot_code),
  CONSTRAINT slot_dims_positive CHECK (length_cm > 0 AND width_cm > 0 AND w > 0 AND h > 0)
);
CREATE INDEX parking_slots_location_cat_idx ON public.parking_slots (location_id, category, allocation);
CREATE INDEX parking_slots_status_idx ON public.parking_slots (status);

-- ---------- Registered vehicles ----------
CREATE TABLE public.registered_vehicles (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id          UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plate_raw         TEXT NOT NULL,
  plate_normalized  TEXT NOT NULL UNIQUE,     -- global uniqueness enforced in PostgreSQL
  category          public.vehicle_category NOT NULL,
  make_model        TEXT,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX registered_vehicles_owner_idx ON public.registered_vehicles (owner_id);

-- ---------- Bookings ----------
CREATE TABLE public.bookings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code  TEXT NOT NULL UNIQUE,
  user_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_id    UUID NOT NULL REFERENCES public.registered_vehicles(id) ON DELETE RESTRICT,
  location_id   UUID NOT NULL REFERENCES public.parking_locations(id) ON DELETE RESTRICT,
  slot_id       UUID NOT NULL REFERENCES public.parking_slots(id) ON DELETE RESTRICT,
  start_at      TIMESTAMPTZ NOT NULL,
  end_at        TIMESTAMPTZ NOT NULL,
  status        public.booking_status NOT NULL DEFAULT 'confirmed',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at  TIMESTAMPTZ,
  completed_at  TIMESTAMPTZ,
  CONSTRAINT booking_window_valid CHECK (end_at > start_at),
  CONSTRAINT booking_status_cancelled_at CHECK (
    (status = 'cancelled' AND cancelled_at IS NOT NULL) OR (status <> 'cancelled')
  )
);
-- One active booking per slot at a time (double-booking prevention)
CREATE UNIQUE INDEX bookings_slot_no_overlap
  ON public.bookings (slot_id, start_at, end_at)
  WHERE status = 'confirmed';
CREATE INDEX bookings_user_idx ON public.bookings (user_id, start_at DESC);
CREATE INDEX bookings_slot_time_idx ON public.bookings (slot_id, start_at, end_at);
CREATE INDEX bookings_location_idx ON public.bookings (location_id, start_at DESC);
CREATE INDEX bookings_status_idx ON public.bookings (status);

-- ---------- Booking holds (1-minute temporary reservation) ----------
CREATE TABLE public.booking_holds (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id      UUID NOT NULL REFERENCES public.parking_slots(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_id   UUID NOT NULL REFERENCES public.registered_vehicles(id) ON DELETE CASCADE,
  location_id  UUID NOT NULL REFERENCES public.parking_locations(id) ON DELETE CASCADE,
  start_at     TIMESTAMPTZ NOT NULL,
  end_at       TIMESTAMPTZ NOT NULL,
  expires_at   TIMESTAMPTZ NOT NULL,
  status       public.hold_status NOT NULL DEFAULT 'active',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT hold_window_valid CHECK (end_at > start_at)
);
-- A slot may hold only one ACTIVE hold at a time
CREATE UNIQUE INDEX booking_holds_active_slot_unique
  ON public.booking_holds (slot_id)
  WHERE status = 'active';
CREATE INDEX booking_holds_user_idx ON public.booking_holds (user_id);
CREATE INDEX booking_holds_expiry_idx ON public.booking_holds (expires_at) WHERE status = 'active';

-- ---------- Booking history / cancellations ----------
CREATE TABLE public.booking_history (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE,
  action     TEXT NOT NULL,
  actor_id   UUID REFERENCES public.profiles(id),
  details    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX booking_history_booking_idx ON public.booking_history (booking_id);

CREATE TABLE public.cancellation_records (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX cancellation_records_user_idx ON public.cancellation_records (user_id, created_at DESC);

-- ---------- Vehicle restrictions (7-day enforcement) ----------
CREATE TABLE public.vehicle_restrictions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id       UUID REFERENCES public.registered_vehicles(id) ON DELETE SET NULL,
  plate_normalized TEXT NOT NULL,
  booking_id       UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  reason           TEXT NOT NULL,
  violation_type   TEXT NOT NULL DEFAULT 'sms_no_vacate_confirmation',
  starts_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at       TIMESTAMPTZ NOT NULL,
  status           public.restriction_status NOT NULL DEFAULT 'active',
  overridden_by    UUID REFERENCES public.profiles(id),
  overridden_at    TIMESTAMPTZ,
  override_reason  TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX vehicle_restrictions_plate_idx ON public.vehicle_restrictions (plate_normalized, status);
CREATE INDEX vehicle_restrictions_status_idx ON public.vehicle_restrictions (status, expires_at);

-- ---------- SMS simulation ----------
CREATE TABLE public.sms_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  phone      TEXT,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  kind       public.sms_kind NOT NULL,
  direction  public.sms_direction NOT NULL DEFAULT 'outbound',
  body       TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  status     TEXT NOT NULL DEFAULT 'simulated',
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sms_messages_booking_idx ON public.sms_messages (booking_id);
CREATE INDEX sms_messages_user_idx ON public.sms_messages (user_id, created_at DESC);

CREATE TABLE public.sms_responses (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sms_message_id UUID REFERENCES public.sms_messages(id) ON DELETE CASCADE,
  booking_id     UUID REFERENCES public.bookings(id) ON DELETE CASCADE,
  user_id        UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  response       TEXT NOT NULL CHECK (response IN ('YES', 'NO')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sms_responses_booking_idx ON public.sms_responses (booking_id);

-- ---------- Notifications ----------
CREATE TABLE public.notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT 'info',
  link       TEXT,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON public.notifications (user_id, is_read, created_at DESC);

-- ---------- Complaints ----------
CREATE TABLE public.complaints (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category        TEXT NOT NULL,
  booking_id      UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  description     TEXT NOT NULL,
  status          public.complaint_status NOT NULL DEFAULT 'submitted',
  admin_response  TEXT,
  responded_by    UUID REFERENCES public.profiles(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX complaints_user_idx ON public.complaints (user_id, created_at DESC);
CREATE INDEX complaints_status_idx ON public.complaints (status);

CREATE TABLE public.complaint_attachments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  file_path   TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Entry / exit logs & incidents (Security portal) ----------
CREATE TABLE public.entry_exit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  vehicle_id  UUID REFERENCES public.registered_vehicles(id) ON DELETE SET NULL,
  location_id UUID REFERENCES public.parking_locations(id) ON DELETE SET NULL,
  event       public.log_event NOT NULL,
  plate_normalized TEXT,
  verified_by UUID REFERENCES public.profiles(id),
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX entry_exit_logs_booking_idx ON public.entry_exit_logs (booking_id);
CREATE INDEX entry_exit_logs_plate_idx ON public.entry_exit_logs (plate_normalized);

CREATE TABLE public.parking_incidents (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID REFERENCES public.parking_locations(id) ON DELETE SET NULL,
  slot_id     UUID REFERENCES public.parking_slots(id) ON DELETE SET NULL,
  reported_by UUID REFERENCES public.profiles(id),
  incident_type public.incident_type NOT NULL,
  plate_normalized TEXT,
  description TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX parking_incidents_status_idx ON public.parking_incidents (status);

-- ---------- Policies ----------
CREATE TABLE public.parking_policies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key         TEXT NOT NULL UNIQUE,
  value       JSONB NOT NULL,
  description TEXT,
  updated_by  UUID REFERENCES public.profiles(id),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Audit logs ----------
CREATE TABLE public.audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id   UUID,
  action     TEXT NOT NULL,
  entity     TEXT,
  entity_id  TEXT,
  details    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_idx ON public.audit_logs (created_at DESC);
