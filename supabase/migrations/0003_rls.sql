-- ============================================================
-- GSFC SmartPark — Migration 0003: Row Level Security
-- Defense in depth: every sensitive table is protected.
-- ============================================================

ALTER TABLE public.profiles             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_locations    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_layouts      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_slots        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registered_vehicles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_holds        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_history      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cancellation_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_restrictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_messages         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_responses        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entry_exit_logs      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_incidents    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parking_policies     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs           ENABLE ROW LEVEL SECURITY;

-- ---------- profiles ----------
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_staff_side());
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY profiles_admin_update ON public.profiles
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ---------- user_roles ----------
CREATE POLICY user_roles_select_own ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY user_roles_admin_insert ON public.user_roles
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY user_roles_admin_update ON public.user_roles
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY user_roles_admin_delete ON public.user_roles
  FOR DELETE USING (public.is_super_admin());

-- ---------- parking_locations ----------
CREATE POLICY locations_select ON public.parking_locations
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY locations_admin_insert ON public.parking_locations
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY locations_admin_update ON public.parking_locations
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY locations_admin_delete ON public.parking_locations
  FOR DELETE USING (public.is_super_admin());

-- ---------- parking_layouts ----------
CREATE POLICY layouts_select ON public.parking_layouts
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY layouts_admin_write ON public.parking_layouts
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY layouts_admin_update ON public.parking_layouts
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY layouts_admin_delete ON public.parking_layouts
  FOR DELETE USING (public.is_admin());

-- ---------- parking_slots ----------
CREATE POLICY slots_select ON public.parking_slots
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY slots_admin_insert ON public.parking_slots
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY slots_admin_update ON public.parking_slots
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY slots_admin_delete ON public.parking_slots
  FOR DELETE USING (public.is_admin());

-- ---------- registered_vehicles ----------
CREATE POLICY vehicles_select ON public.registered_vehicles
  FOR SELECT USING (owner_id = auth.uid() OR public.is_staff_side());
CREATE POLICY vehicles_insert_own ON public.registered_vehicles
  FOR INSERT WITH CHECK (owner_id = auth.uid());
CREATE POLICY vehicles_update_own ON public.registered_vehicles
  FOR UPDATE USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());
CREATE POLICY vehicles_delete_own ON public.registered_vehicles
  FOR DELETE USING (owner_id = auth.uid() OR public.is_admin());

-- ---------- bookings ----------
CREATE POLICY bookings_select_own_or_staff ON public.bookings
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff_side());
CREATE POLICY bookings_update_admin ON public.bookings
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
-- inserts happen through SECURITY DEFINER RPCs only

-- ---------- booking_holds ----------
CREATE POLICY holds_select_own_or_staff ON public.booking_holds
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff_side());
CREATE POLICY holds_delete_own ON public.booking_holds
  FOR DELETE USING (user_id = auth.uid() OR public.is_admin());

-- ---------- booking_history ----------
CREATE POLICY history_select ON public.booking_history
  FOR SELECT USING (
    public.is_staff_side() OR
    EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND b.user_id = auth.uid())
  );

-- ---------- cancellation_records ----------
CREATE POLICY cancellations_select ON public.cancellation_records
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff_side());

-- ---------- vehicle_restrictions ----------
CREATE POLICY restrictions_select ON public.vehicle_restrictions
  FOR SELECT USING (
    public.is_staff_side() OR
    plate_normalized IN (
      SELECT plate_normalized FROM public.registered_vehicles WHERE owner_id = auth.uid()
    )
  );
CREATE POLICY restrictions_admin_insert ON public.vehicle_restrictions
  FOR INSERT WITH CHECK (public.is_staff_side());
CREATE POLICY restrictions_admin_update ON public.vehicle_restrictions
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ---------- sms_messages ----------
CREATE POLICY sms_select_own_or_staff ON public.sms_messages
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff_side());
CREATE POLICY sms_insert_staff ON public.sms_messages
  FOR INSERT WITH CHECK (public.is_staff_side());

-- ---------- sms_responses ----------
CREATE POLICY sms_responses_select ON public.sms_responses
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff_side());
CREATE POLICY sms_responses_insert_own ON public.sms_responses
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- ---------- notifications ----------
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY notifications_insert_staff ON public.notifications
  FOR INSERT WITH CHECK (public.is_staff_side());

-- ---------- complaints ----------
CREATE POLICY complaints_select ON public.complaints
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY complaints_insert_own ON public.complaints
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY complaints_update_admin ON public.complaints
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY complaints_delete_own ON public.complaints
  FOR DELETE USING (user_id = auth.uid() AND status = 'submitted');

-- ---------- complaint_attachments ----------
CREATE POLICY attachments_select ON public.complaint_attachments
  FOR SELECT USING (
    public.is_admin() OR
    EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.user_id = auth.uid())
  );
CREATE POLICY attachments_insert_own ON public.complaint_attachments
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.user_id = auth.uid())
  );

-- ---------- entry_exit_logs ----------
CREATE POLICY logs_select_staff ON public.entry_exit_logs
  FOR SELECT USING (public.is_staff_side());
CREATE POLICY logs_insert_staff ON public.entry_exit_logs
  FOR INSERT WITH CHECK (public.is_security());

-- ---------- parking_incidents ----------
CREATE POLICY incidents_select_staff ON public.parking_incidents
  FOR SELECT USING (public.is_staff_side());
CREATE POLICY incidents_insert_staff ON public.parking_incidents
  FOR INSERT WITH CHECK (public.is_security());
CREATE POLICY incidents_update_staff ON public.parking_incidents
  FOR UPDATE USING (public.is_security()) WITH CHECK (public.is_security());

-- ---------- parking_policies ----------
CREATE POLICY policies_select ON public.parking_policies
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY policies_admin_write ON public.parking_policies
  FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY policies_admin_update ON public.parking_policies
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ---------- audit_logs ----------
CREATE POLICY audit_select_admin ON public.audit_logs
  FOR SELECT USING (public.is_admin());
