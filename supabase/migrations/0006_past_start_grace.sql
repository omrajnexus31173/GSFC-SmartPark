-- ============================================================
-- 0006 — Booking start-time grace window
-- ============================================================
-- Problem: users could see green (available) slots for a start time that had
-- already passed (e.g. page default 09:00 while it is already 12:37), and
-- every hold attempt failed with 'cannot book in the past'.
--
-- Fix (server side): allow bookings whose start is up to 10 minutes in the
-- past ("book now / just arrived") while still clearly rejecting stale
-- windows. The client mirrors this tolerance and never presents past windows
-- as bookable.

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
  -- Allow starts up to 10 minutes in the past ("book now"); reject stale windows.
  IF p_start_at < now() - interval '10 minutes' THEN RAISE EXCEPTION 'cannot book in the past'; END IF;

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
