// ============================================================
// GSFC SmartPark — database entity types
// ============================================================

export type UserRole = 'super_admin' | 'admin' | 'security' | 'student' | 'staff';
export type PersonType = 'student' | 'staff';
export type VehicleCategory = 'two_wheeler' | 'small_car' | 'large_car';
export type AllocationType = 'student' | 'staff';
export type BookingStatus = 'confirmed' | 'cancelled' | 'completed' | 'no_show';
export type HoldStatus = 'active' | 'converted' | 'expired' | 'released';
export type ComplaintStatus =
  | 'submitted'
  | 'under_review'
  | 'in_progress'
  | 'resolved'
  | 'rejected';
export type RestrictionStatus = 'active' | 'expired' | 'overridden';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  person_type: PersonType;
  enrollment_no: string | null;
  staff_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  role?: UserRole;
}

export interface ParkingLocation {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  total_slots?: number;
  available_slots?: number;
}

export interface ParkingSlot {
  id: string;
  location_id: string;
  layout_id: string | null;
  slot_code: string;
  category: VehicleCategory;
  allocation: AllocationType;
  status: 'active' | 'disabled';
  length_cm: number;
  width_cm: number;
  row_idx: number;
  col_idx: number;
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'horizontal' | 'vertical';
  seq: number;
  created_at: string;
  updated_at: string;
}

export interface ParkingLayout {
  id: string;
  location_id: string;
  name: string;
  method: 'auto' | 'manual';
  rows: number | null;
  cols: number | null;
  spacing: number;
  orientation: 'horizontal' | 'vertical';
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RegisteredVehicle {
  id: string;
  owner_id: string;
  plate_raw: string;
  plate_normalized: string;
  category: VehicleCategory;
  make_model: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  owner_name?: string;
  owner_email?: string;
}

export interface Booking {
  id: string;
  booking_code: string;
  user_id: string;
  vehicle_id: string;
  location_id: string;
  slot_id: string;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  created_at: string;
  cancelled_at: string | null;
  completed_at: string | null;
  // joined
  slot_code?: string;
  location_name?: string;
  plate_raw?: string;
  plate_normalized?: string;
  vehicle_category?: VehicleCategory;
  user_name?: string;
  user_email?: string;
  user_phone?: string;
}

export interface BookingHold {
  id: string;
  slot_id: string;
  user_id: string;
  vehicle_id: string;
  location_id: string;
  start_at: string;
  end_at: string;
  expires_at: string;
  status: HoldStatus;
  created_at: string;
}

export interface VehicleRestriction {
  id: string;
  vehicle_id: string | null;
  plate_normalized: string;
  booking_id: string | null;
  reason: string;
  violation_type: string;
  starts_at: string;
  expires_at: string;
  status: RestrictionStatus;
  overridden_by: string | null;
  overridden_at: string | null;
  override_reason: string | null;
  created_at: string;
  owner_name?: string;
  plate_raw?: string;
  booking_code?: string;
}

export interface SmsMessage {
  id: string;
  user_id: string | null;
  phone: string | null;
  booking_id: string | null;
  kind: 'expiry_reminder_1' | 'expiry_reminder_2' | 'enforcement' | 'welcome' | 'custom';
  direction: 'outbound' | 'inbound';
  body: string;
  is_simulated: boolean;
  status: string;
  sent_at: string;
  created_at: string;
  user_name?: string;
  booking_code?: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Complaint {
  id: string;
  user_id: string;
  category: string;
  booking_id: string | null;
  description: string;
  status: ComplaintStatus;
  admin_response: string | null;
  responded_by: string | null;
  created_at: string;
  updated_at: string;
  user_name?: string;
  user_email?: string;
  booking_code?: string;
}

export interface EntryExitLog {
  id: string;
  booking_id: string | null;
  vehicle_id: string | null;
  location_id: string | null;
  event: 'entry' | 'exit' | 'manual_verification';
  plate_normalized: string | null;
  verified_by: string | null;
  notes: string | null;
  created_at: string;
  booking_code?: string;
  location_name?: string;
}

export interface ParkingIncident {
  id: string;
  location_id: string | null;
  slot_id: string | null;
  reported_by: string | null;
  incident_type: 'incorrect_parking' | 'parking_incident' | 'other';
  plate_normalized: string | null;
  description: string;
  status: 'open' | 'reviewing' | 'resolved';
  created_at: string;
  location_name?: string;
  slot_code?: string;
}

export interface ParkingPolicy {
  id: string;
  key: string;
  value: Record<string, unknown>;
  description: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface SlotAvailability {
  slot: ParkingSlot;
  state: 'available' | 'booked' | 'selected' | 'incorrect' | 'disabled';
}
