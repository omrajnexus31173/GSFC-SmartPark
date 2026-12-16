-- ============================================================
-- GSFC SmartPark — Migration 0002: Functions & triggers
-- Transaction-safe booking engine, holds, role helpers
-- ============================================================

-- ---------- Role helpers (SECURITY DEFINER to avoid RLS recursion) ----------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_security()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role IN ('security', 'admin', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff_side()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role IN ('security', 'admin', 'super_admin')
  );
$$;

-- ---------- Profile auto-creation on signup ----------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_person public.person_type;
  v_name   TEXT;
BEGIN
  v_person := COALESCE(NEW.raw_user_meta_data->>'person_type', 'student')::public.person_type;
  v_name   := COALESCE(NEW.raw_user_meta_data->>'full_name', 'New User');

  INSERT INTO public.profiles (id, full_name, email, phone, person_type, enrollment_no, staff_id)
  VALUES (
    NEW.id,
    v_name,
    NEW.email,
    NEW.raw_user_meta_data->>'phone',
    v_person,
    CASE WHEN v_person = 'student' THEN NEW.raw_user_meta_data->>'enrollment_no' ELSE NULL END,
    CASE WHEN v_person = 'staff' THEN NEW.raw_user_meta_data->>'staff_id' ELSE NULL END
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, CASE WHEN v_person = 'staff' THEN 'staff'::public.user_role ELSE 'student'::public.user_role END);

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------- updated_at maintenance ----------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER locations_touch BEFORE UPDATE ON public.parking_locations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER slots_touch BEFORE UPDATE ON public.parking_slots
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER vehicles_touch BEFORE UPDATE ON public.registered_vehicles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- Plate normalization ----------
CREATE OR REPLACE FUNCTION public.normalize_plate(p_plate TEXT)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
AS $$
  SELECT upper(regexp_replace(trim(p_plate), '[^A-Za-z0-9]', '', 'g'));
$$;

-- ---------- Vehicle registration (enforces limits + uniqueness) ----------
CREATE OR REPLACE FUNCTION public.register_vehicle(
  p_plate TEXT,
  p_category public.vehicle_category,
  p_make_model TEXT
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_owner public.profiles%ROWTYPE;
  v_norm  TEXT;
  v_cars  BIGINT;
  v_twos  BIGINT;
  v_limit_cars INT;
  v_limit_twos INT;
  v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  SELECT * INTO v_owner FROM public.profiles WHERE id = auth.uid();
  IF NOT FOUND OR NOT v_owner.is_active THEN RAISE EXCEPTION 'profile not found or inactive'; END IF;

  v_norm := public.normalize_plate(p_plate);
  IF length(v_norm) < 4 THEN RAISE EXCEPTION 'invalid registration plate'; END IF;

  -- global plate uniqueness (DB-enforced, not just frontend)
  IF EXISTS (SELECT 1 FROM public.registered_vehicles WHERE plate_normalized = v_norm AND is_active) THEN
    RAISE EXCEPTION 'VEHICLE_PLATE_EXISTS: this number plate is already registered';
  END IF;

  SELECT COALESCE((value->>'max_two_wheelers')::int, 2),
         COALESCE((value->>'max_cars')::int, 2)
  INTO v_limit_twos, v_limit_cars
  FROM public.parking_policies WHERE key = 'vehicle_limits';

  SELECT count(*) INTO v_twos FROM public.registered_vehicles
   WHERE owner_id = auth.uid() AND category = 'two_wheeler' AND is_active;
  SELECT count(*) INTO v_cars FROM public.registered_vehicles
   WHERE owner_id = auth.uid() AND category IN ('small_car','large_car') AND is_active;

  IF p_category = 'two_wheeler' AND v_twos >= v_limit_twos THEN
    RAISE EXCEPTION 'VEHICLE_LIMIT: two-wheeler limit reached (%)', v_limit_twos;
  END IF;
  IF p_category <> 'two_wheeler' AND v_cars >= v_limit_cars THEN
    RAISE EXCEPTION 'VEHICLE_LIMIT: car limit reached (%)', v_limit_cars;
  END IF;

  INSERT INTO public.registered_vehicles (owner_id, plate_raw, plate_normalized, category, make_model)
  VALUES (auth.uid(), trim(p_plate), v_norm, p_category, p_make_model)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- ---------- Active restriction check ----------
CREATE OR REPLACE FUNCTION public.has_active_restriction(p_plate_norm TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.vehicle_restrictions
    WHERE plate_normalized = p_plate_norm
      AND status = 'active'
      AND expires_at > now()
  );
$$;

-- ---------- Slot compatibility ----------
CREATE OR REPLACE FUNCTION public.slot_compatible(
  p_slot public.parking_slots,
  p_category public.vehicle_category,
  p_person public.person_type
)
RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE
AS $$
  SELECT p_slot.category = p_category
     AND p_slot.allocation = CASE WHEN p_person = 'staff' THEN 'staff'::public.allocation_type
                                  ELSE 'student'::public.allocation_type END;
$$;

-- ---------- Create a 1-minute hold ----------
CREATE OR REPLACE FUNCTION public.create_slot_hold(
  p_slot_id UUID,
  p_vehicle_id UUID,
  p_start_at TIMESTAMPTZ,
  p_end_at TIMESTAMPTZ
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_slot public.parking_slots%ROWTYPE;
  v_vehicle public.registered_vehicles%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_hold_id UUID;
  v_max_hours INT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  SELECT * INTO v_vehicle FROM public.registered_vehicles WHERE id = p_vehicle_id AND owner_id = auth.uid() AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'vehicle not found for current user'; END IF;

  IF public.has_active_restriction(v_vehicle.plate_normalized) THEN
    RAISE EXCEPTION 'VEHICLE_RESTRICTED: this vehicle is currently restricted';
  END IF;

  IF p_end_at <= p_start_at THEN RAISE EXCEPTION 'invalid time window'; END IF;
  IF p_start_at < now() - interval '1 minute' THEN RAISE EXCEPTION 'cannot book in the past'; END IF;

  SELECT COALESCE((value->>'max_booking_hours')::int, 8) INTO v_max_hours
    FROM public.parking_policies WHERE key = 'booking_policy';
  IF extract(epoch FROM (p_end_at - p_start_at)) / 3600.0 > v_max_hours THEN
    RAISE EXCEPTION 'BOOKING_TOO_LONG: maximum booking duration is % hours', v_max_hours;
  END IF;

  -- Lock the slot row to serialize concurrent hold attempts
  SELECT * INTO v_slot FROM public.parking_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'slot not found'; END IF;
  IF v_slot.status <> 'active' THEN RAISE EXCEPTION 'slot unavailable (disabled)'; END IF;

  IF NOT public.slot_compatible(v_slot, v_vehicle.category, v_profile.person_type) THEN
    RAISE EXCEPTION 'SLOT_INCOMPATIBLE: slot does not match your vehicle category / allocation';
  END IF;

  -- purge expired holds for this slot
  UPDATE public.booking_holds SET status = 'expired'
   WHERE slot_id = p_slot_id AND status = 'active' AND expires_at <= now();

  IF EXISTS (SELECT 1 FROM public.booking_holds WHERE slot_id = p_slot_id AND status = 'active' AND expires_at > now()) THEN
    RAISE EXCEPTION 'SLOT_HELD: slot is currently held by another user';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings
     WHERE slot_id = p_slot_id AND status = 'confirmed'
       AND tstzrange(start_at, end_at) && tstzrange(p_start_at, p_end_at)
  ) THEN
    RAISE EXCEPTION 'SLOT_BOOKED: slot already booked for this time';
  END IF;

  INSERT INTO public.booking_holds (slot_id, user_id, vehicle_id, location_id, start_at, end_at, expires_at)
  VALUES (p_slot_id, auth.uid(), p_vehicle_id, v_slot.location_id, p_start_at, p_end_at, now() + interval '1 minute')
  RETURNING id INTO v_hold_id;

  RETURN v_hold_id;
END;
$$;

-- ---------- Convert hold → booking (transaction safe) ----------
CREATE OR REPLACE FUNCTION public.convert_hold_to_booking(p_hold_id UUID)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_hold public.booking_holds%ROWTYPE;
  v_booking_id UUID;
  v_code TEXT;
  v_user UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  SELECT * INTO v_hold FROM public.booking_holds WHERE id = p_hold_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'hold not found'; END IF;
  IF v_hold.user_id <> auth.uid() THEN RAISE EXCEPTION 'hold belongs to another user'; END IF;
  IF v_hold.status <> 'active' THEN RAISE EXCEPTION 'hold is no longer active'; END IF;
  IF v_hold.expires_at <= now() THEN
    UPDATE public.booking_holds SET status = 'expired' WHERE id = p_hold_id;
    RAISE EXCEPTION 'HOLD_EXPIRED: your 1-minute hold expired';
  END IF;

  -- Re-check overlap under lock
  PERFORM 1 FROM public.parking_slots WHERE id = v_hold.slot_id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM public.bookings
     WHERE slot_id = v_hold.slot_id AND status = 'confirmed'
       AND tstzrange(start_at, end_at) && tstzrange(v_hold.start_at, v_hold.end_at)
  ) THEN
    RAISE EXCEPTION 'SLOT_BOOKED: slot was booked by someone else';
  END IF;

  v_code := 'BK-' || to_char(now(), 'YYMMDD') || '-' || upper(substring(gen_random_uuid()::text from 1 for 6));

  INSERT INTO public.bookings (booking_code, user_id, vehicle_id, location_id, slot_id, start_at, end_at, status)
  VALUES (v_code, v_hold.user_id, v_hold.vehicle_id, v_hold.location_id, v_hold.slot_id, v_hold.start_at, v_hold.end_at, 'confirmed')
  RETURNING id INTO v_booking_id;

  UPDATE public.booking_holds SET status = 'converted' WHERE id = p_hold_id;

  INSERT INTO public.booking_history (booking_id, action, actor_id, details)
  VALUES (v_booking_id, 'created', auth.uid(), jsonb_build_object('hold_id', p_hold_id));

  -- Notify admins about new booking
  INSERT INTO public.notifications (user_id, title, body, type, link)
  SELECT ur.user_id, 'New booking created',
         'Booking ' || v_code || ' was created.', 'booking', '/admin/bookings'
  FROM public.user_roles ur WHERE ur.role IN ('admin', 'super_admin');

  -- Notify user
  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES (auth.uid(), 'Booking confirmed', 'Your booking ' || v_code || ' is confirmed.', 'booking', '/dashboard/bookings');

  RETURN v_code;
END;
$$;

-- ---------- Cancel booking ----------
CREATE OR REPLACE FUNCTION public.cancel_booking(p_booking_id UUID, p_reason TEXT DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking not found'; END IF;
  IF v_booking.user_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not allowed to cancel this booking';
  END IF;
  IF v_booking.status <> 'confirmed' THEN RAISE EXCEPTION 'booking cannot be cancelled'; END IF;
  IF now() >= v_booking.start_at THEN
    RAISE EXCEPTION 'BOOKING_STARTED: cancellation is disabled once the booking has started';
  END IF;

  UPDATE public.bookings SET status = 'cancelled', cancelled_at = now() WHERE id = p_booking_id;
  INSERT INTO public.cancellation_records (booking_id, user_id, reason) VALUES (p_booking_id, auth.uid(), p_reason);
  INSERT INTO public.booking_history (booking_id, action, actor_id, details)
  VALUES (p_booking_id, 'cancelled', auth.uid(), jsonb_build_object('reason', p_reason));

  INSERT INTO public.notifications (user_id, title, body, type, link)
  SELECT ur.user_id, 'Booking cancelled',
         'Booking ' || v_booking.booking_code || ' was cancelled.', 'booking', '/admin/bookings'
  FROM public.user_roles ur WHERE ur.role IN ('admin', 'super_admin');

  RETURN TRUE;
END;
$$;

-- ---------- Expire stale holds ----------
CREATE OR REPLACE FUNCTION public.expire_stale_holds()
RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE public.booking_holds SET status = 'expired'
   WHERE status = 'active' AND expires_at <= now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- ---------- Apply 7-day restriction ----------
CREATE OR REPLACE FUNCTION public.apply_vehicle_restriction(
  p_plate_norm TEXT,
  p_booking_id UUID,
  p_reason TEXT,
  p_days INT DEFAULT 7
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_vehicle_id UUID;
BEGIN
  SELECT id INTO v_vehicle_id FROM public.registered_vehicles WHERE plate_normalized = p_plate_norm LIMIT 1;

  INSERT INTO public.vehicle_restrictions
    (vehicle_id, plate_normalized, booking_id, reason, starts_at, expires_at, status)
  VALUES
    (v_vehicle_id, p_plate_norm, p_booking_id, p_reason, now(), now() + make_interval(days => p_days), 'active')
  RETURNING id INTO v_id;

  INSERT INTO public.notifications (user_id, title, body, type, link)
  SELECT rv.owner_id, 'Vehicle restricted for 7 days',
         'Vehicle ' || rv.plate_raw || ' was restricted: ' || p_reason, 'restriction', '/dashboard/restrictions'
  FROM public.registered_vehicles rv WHERE rv.plate_normalized = p_plate_norm;

  INSERT INTO public.notifications (user_id, title, body, type, link)
  SELECT ur.user_id, 'Vehicle restricted',
         'Plate ' || p_plate_norm || ' restricted: ' || p_reason, 'restriction', '/admin/restrictions'
  FROM public.user_roles ur WHERE ur.role IN ('admin', 'super_admin');

  RETURN v_id;
END;
$$;

-- ---------- Auto-expire restrictions ----------
CREATE OR REPLACE FUNCTION public.expire_due_restrictions()
RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  UPDATE public.vehicle_restrictions
     SET status = 'expired'
   WHERE status = 'active' AND expires_at <= now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- ---------- Slot code generation helper ----------
CREATE OR REPLACE FUNCTION public.next_slot_code(
  p_location_id UUID,
  p_category public.vehicle_category,
  p_allocation public.allocation_type
)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_next INT;
  v_code TEXT;
BEGIN
  v_prefix :=
    CASE p_category WHEN 'two_wheeler' THEN 'TW' WHEN 'small_car' THEN 'SC' ELSE 'LC' END
    || '-' ||
    CASE p_allocation WHEN 'student' THEN 'ST' ELSE 'SF' END;

  SELECT COALESCE(MAX(seq), 0) + 1 INTO v_next
    FROM public.parking_slots
   WHERE location_id = p_location_id AND category = p_category AND allocation = p_allocation;

  LOOP
    v_code := v_prefix || '-' || lpad(v_next::text, 3, '0');
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.parking_slots
       WHERE location_id = p_location_id AND slot_code = v_code
    );
    v_next := v_next + 1;
  END LOOP;

  RETURN v_code;
END;
$$;

-- ---------- Audit helper ----------
CREATE OR REPLACE FUNCTION public.log_audit(p_action TEXT, p_entity TEXT, p_entity_id TEXT, p_details JSONB DEFAULT '{}'::jsonb)
RETURNS VOID
LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, details)
  VALUES (auth.uid(), p_action, p_entity, p_entity_id, p_details);
$$;
