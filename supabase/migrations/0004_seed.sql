-- ============================================================
-- GSFC SmartPark — Migration 0004: Seed data
-- Five university parking locations + default policies
-- ============================================================

INSERT INTO public.parking_locations (code, name, description, sort_order) VALUES
  ('AVK-UND', 'Under Anviksha Building',      'Initial pilot parking location beneath the Anviksha building.', 1),
  ('AVK-RGT', 'Right-Side Anviksha Parking',  'Parking area on the right side of the Anviksha building.', 2),
  ('SOS',     'SOS Parking',                  'Parking near the School of Science block.', 3),
  ('ANG-BCK', 'Anganva Back-Side Parking',    'Back-side parking area of the Anganva building.', 4),
  ('GRL-HST', 'Girls Hostel Area Parking',    'Parking in the girls hostel area.', 5);

INSERT INTO public.parking_policies (key, value, description) VALUES
  ('booking_policy', '{"max_booking_hours": 8, "min_booking_minutes": 30, "allow_same_day": true}',
   'Booking window rules for students and staff.'),
  ('vehicle_limits', '{"max_two_wheelers": 2, "max_cars": 2}',
   'Maximum registered vehicles per account (admin configurable).'),
  ('sms_enforcement', '{"reminder_1_minutes_before": 30, "reminder_2_minutes_before": 15, "enforce_minutes_after": 2, "restriction_days": 7}',
   'Simulated SMS expiry-confirmation schedule and restriction duration.'),
  ('hold_policy', '{"hold_seconds": 60}',
   'Temporary slot hold duration shown to the user as a countdown.'),
  ('campus', '{"timezone": "Asia/Kolkata", "helpline": "University Helpline — contact number to be provided by GSFC University administration"}',
   'Campus settings. Helpline is a placeholder; no phone number is invented.');
