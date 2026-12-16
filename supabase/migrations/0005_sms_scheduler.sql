-- ============================================================
-- GSFC SmartPark — Migration 0005: SMS scheduler & simulation
-- Simulated SMS expiry-confirmation enforcement pipeline.
-- Runs transactionally via Vercel Cron or admin "run now".
-- ============================================================

-- Staff may record simulated SMS responses on behalf of users
CREATE POLICY sms_responses_insert_staff ON public.sms_responses
  FOR INSERT WITH CHECK (public.is_staff_side());

-- ---------- Scheduler ----------
CREATE OR REPLACE FUNCTION public.run_sms_scheduler()
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_policy JSONB;
  v_rem1 INT; v_rem2 INT; v_enf INT; v_days INT;
  v_booking RECORD;
  v_slot_code TEXT;
  v_has_yes1 BOOLEAN;
  v_has_yes2 BOOLEAN;
  v_has_no BOOLEAN;
  v_reminders INT := 0;
  v_enforced INT := 0;
  v_completed INT := 0;
BEGIN
  -- Callable by service role (cron) or staff-side accounts only
  IF auth.uid() IS NOT NULL AND NOT public.is_staff_side() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT value INTO v_policy FROM public.parking_policies WHERE key = 'sms_enforcement';
  v_rem1 := COALESCE((v_policy->>'reminder_1_minutes_before')::int, 30);
  v_rem2 := COALESCE((v_policy->>'reminder_2_minutes_before')::int, 15);
  v_enf  := COALESCE((v_policy->>'enforce_minutes_after')::int, 2);
  v_days := COALESCE((v_policy->>'restriction_days')::int, 7);

  -- Housekeeping
  PERFORM public.expire_stale_holds();
  PERFORM public.expire_due_restrictions();

  -- ---------- First reminder: T-30 ----------
  FOR v_booking IN
    SELECT b.*, rv.plate_normalized, rv.plate_raw, p.phone, p.full_name,
           ps.slot_code
    FROM public.bookings b
    JOIN public.registered_vehicles rv ON rv.id = b.vehicle_id
    JOIN public.profiles p ON p.id = b.user_id
    JOIN public.parking_slots ps ON ps.id = b.slot_id
    WHERE b.status = 'confirmed'
      AND now() >= b.end_at - make_interval(mins => v_rem1)
      AND now() < b.end_at + make_interval(mins => v_enf)
      AND NOT EXISTS (
        SELECT 1 FROM public.sms_messages m
        WHERE m.booking_id = b.id AND m.kind = 'expiry_reminder_1'
      )
  LOOP
    INSERT INTO public.sms_messages (user_id, phone, booking_id, kind, body, is_simulated, status)
    VALUES (
      v_booking.user_id, v_booking.phone, v_booking.id, 'expiry_reminder_1',
      '[SIMULATED SMS — not a real delivery] GSFC SmartPark: Dear ' || v_booking.full_name ||
      ', your booking ' || v_booking.booking_code || ' (slot ' || v_booking.slot_code ||
      ') expires at ' || to_char(v_booking.end_at AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') ||
      '. Please reply YES if you will vacate on time, or NO if you cannot.',
      TRUE, 'simulated'
    );
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      v_booking.user_id,
      'Parking expiry reminder (simulated SMS)',
      'First expiry-confirmation SMS simulated for booking ' || v_booking.booking_code ||
      '. Please respond YES or NO.',
      'sms', '/dashboard/notifications'
    );
    v_reminders := v_reminders + 1;
  END LOOP;

  -- ---------- Second reminder: T-15 ----------
  FOR v_booking IN
    SELECT b.*, rv.plate_normalized, rv.plate_raw, p.phone, p.full_name,
           ps.slot_code
    FROM public.bookings b
    JOIN public.registered_vehicles rv ON rv.id = b.vehicle_id
    JOIN public.profiles p ON p.id = b.user_id
    JOIN public.parking_slots ps ON ps.id = b.slot_id
    WHERE b.status = 'confirmed'
      AND now() >= b.end_at - make_interval(mins => v_rem2)
      AND now() < b.end_at + make_interval(mins => v_enf)
      AND NOT EXISTS (
        SELECT 1 FROM public.sms_messages m
        WHERE m.booking_id = b.id AND m.kind = 'expiry_reminder_2'
      )
  LOOP
    INSERT INTO public.sms_messages (user_id, phone, booking_id, kind, body, is_simulated, status)
    VALUES (
      v_booking.user_id, v_booking.phone, v_booking.id, 'expiry_reminder_2',
      '[SIMULATED SMS — not a real delivery] GSFC SmartPark: Second reminder for booking ' ||
      v_booking.booking_code || '. Your slot ' || v_booking.slot_code || ' expires at ' ||
      to_char(v_booking.end_at AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') ||
      '. Please reply YES to confirm you will vacate, or NO otherwise.',
      TRUE, 'simulated'
    );
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      v_booking.user_id,
      'Second expiry reminder (simulated SMS)',
      'Second expiry-confirmation SMS simulated for booking ' || v_booking.booking_code ||
      '. A response to BOTH reminders is required.',
      'sms', '/dashboard/notifications'
    );
    v_reminders := v_reminders + 1;
  END LOOP;

  -- ---------- Enforcement decision: T+2 ----------
  FOR v_booking IN
    SELECT b.*, rv.plate_normalized, rv.plate_raw, p.phone, p.full_name,
           ps.slot_code
    FROM public.bookings b
    JOIN public.registered_vehicles rv ON rv.id = b.vehicle_id
    JOIN public.profiles p ON p.id = b.user_id
    JOIN public.parking_slots ps ON ps.id = b.slot_id
    WHERE b.status IN ('confirmed', 'completed')
      AND now() >= b.end_at + make_interval(mins => v_enf)
      AND NOT EXISTS (
        SELECT 1 FROM public.sms_messages m
        WHERE m.booking_id = b.id AND m.kind = 'enforcement'
      )
  LOOP
    SELECT EXISTS (
      SELECT 1 FROM public.sms_responses r
      JOIN public.sms_messages m ON m.id = r.sms_message_id
      WHERE r.booking_id = v_booking.id AND m.kind = 'expiry_reminder_1' AND r.response = 'YES'
    ) INTO v_has_yes1;

    SELECT EXISTS (
      SELECT 1 FROM public.sms_responses r
      JOIN public.sms_messages m ON m.id = r.sms_message_id
      WHERE r.booking_id = v_booking.id AND m.kind = 'expiry_reminder_2' AND r.response = 'YES'
    ) INTO v_has_yes2;

    SELECT EXISTS (
      SELECT 1 FROM public.sms_responses r
      WHERE r.booking_id = v_booking.id AND r.response = 'NO'
    ) INTO v_has_no;

    -- Rule: YES to BOTH reminders and no NO response → no restriction.
    -- YES to first but ignored second → restriction. NO → restriction. Missing → restriction.
    IF NOT v_has_no AND v_has_yes1 AND v_has_yes2 THEN
      INSERT INTO public.sms_messages (user_id, phone, booking_id, kind, body, is_simulated, status)
      VALUES (
        v_booking.user_id, v_booking.phone, v_booking.id, 'enforcement',
        '[SIMULATED SMS — not a real delivery] GSFC SmartPark: Thank you for confirming. Booking ' ||
        v_booking.booking_code || ' closed with no restriction.',
        TRUE, 'simulated'
      );
    ELSE
      INSERT INTO public.sms_messages (user_id, phone, booking_id, kind, body, is_simulated, status)
      VALUES (
        v_booking.user_id, v_booking.phone, v_booking.id, 'enforcement',
        '[SIMULATED SMS — not a real delivery] GSFC SmartPark: Booking ' || v_booking.booking_code ||
        ' ended without a complete vacate confirmation. Vehicle ' || v_booking.plate_raw ||
        ' is restricted for ' || v_days || ' days across all campus parking locations.',
        TRUE, 'simulated'
      );
      PERFORM public.apply_vehicle_restriction(
        v_booking.plate_normalized,
        v_booking.id,
        CASE
          WHEN v_has_no THEN 'Responded NO to expiry-vacate confirmation'
          WHEN NOT v_has_yes1 OR NOT v_has_yes2 THEN 'Missing required expiry-vacate confirmation response'
          ELSE 'Enforcement rule triggered'
        END,
        v_days
      );
      v_enforced := v_enforced + 1;
    END IF;
  END LOOP;

  -- ---------- Mark finished bookings completed ----------
  UPDATE public.bookings
     SET status = 'completed', completed_at = now()
   WHERE status = 'confirmed' AND end_at < now();
  GET DIAGNOSTICS v_completed = ROW_COUNT;

  RETURN jsonb_build_object(
    'ran_at', now(),
    'reminders_sent', v_reminders,
    'restrictions_applied', v_enforced,
    'bookings_completed', v_completed
  );
END;
$$;

-- ---------- Simulated response (used by user & admin SMS panels) ----------
CREATE OR REPLACE FUNCTION public.simulate_sms_response(
  p_booking_id UUID,
  p_reminder_number INT,
  p_response TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_msg public.sms_messages%ROWTYPE;
  v_kind public.sms_kind;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'booking not found'; END IF;

  -- Only the booking owner or staff may record a response
  IF v_booking.user_id <> auth.uid() AND NOT public.is_staff_side() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF upper(p_response) NOT IN ('YES', 'NO') THEN
    RAISE EXCEPTION 'response must be YES or NO';
  END IF;

  v_kind := CASE WHEN p_reminder_number = 1 THEN 'expiry_reminder_1'::public.sms_kind
                 ELSE 'expiry_reminder_2'::public.sms_kind END;

  SELECT * INTO v_msg FROM public.sms_messages
   WHERE booking_id = p_booking_id AND kind = v_kind
   ORDER BY sent_at DESC LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no reminder message found for this booking';
  END IF;

  INSERT INTO public.sms_responses (sms_message_id, booking_id, user_id, response)
  VALUES (v_msg.id, p_booking_id, v_booking.user_id, upper(p_response));

  -- Log the inbound simulated message
  INSERT INTO public.sms_messages (user_id, phone, booking_id, kind, direction, body, is_simulated, status)
  VALUES (
    v_booking.user_id, NULL, p_booking_id, 'custom', 'inbound',
    '[SIMULATED SMS INBOUND] User replied: ' || upper(p_response),
    TRUE, 'simulated'
  );

  RETURN TRUE;
END;
$$;
