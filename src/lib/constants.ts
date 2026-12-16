// ============================================================
// GSFC SmartPark — shared constants & branding
// ============================================================

export const BRAND = {
  name: 'GSFC SmartPark',
  fullName: 'GSFC University SmartPark',
  university: 'GSFC University',
  tagline: 'Intelligent Parking. Smarter Campus.',
  description:
    'The official AI-Based Smart Parking Management System of GSFC University — book, manage and monitor campus parking across five locations.',
} as const;

export const VEHICLE_CATEGORIES = [
  { value: 'two_wheeler', label: 'Two-Wheeler', short: 'TW', example: 'Bike / Scooter' },
  { value: 'small_car', label: 'Small Car', short: 'SC', example: 'Hatchback, Sedan, Compact SUV' },
  { value: 'large_car', label: 'Large Car', short: 'LC', example: 'Large SUVs (e.g. Toyota Fortuner)' },
] as const;

export type VehicleCategoryValue = (typeof VEHICLE_CATEGORIES)[number]['value'];

export const ALLOCATIONS = [
  { value: 'student', label: 'Student' },
  { value: 'staff', label: 'Staff' },
] as const;

export const SLOT_STATUS_COLORS: Record<string, string> = {
  available: '#16a34a', // green
  booked: '#dc2626', // red
  selected: '#2563eb', // blue
  incorrect: '#f97316', // orange
  disabled: '#9ca3af', // grey
};

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  completed: 'Completed',
  no_show: 'No Show',
};

export const COMPLAINT_STATUSES = [
  'submitted',
  'under_review',
  'in_progress',
  'resolved',
  'rejected',
] as const;

export const COMPLAINT_CATEGORIES = [
  'Slot unavailable / blocked',
  'Incorrect parking by another vehicle',
  'Booking or account issue',
  'Facility maintenance',
  'Safety concern',
  'Other',
] as const;

export const ROLES = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  security: 'Security',
  student: 'Student',
  staff: 'Staff',
} as const;

export type RoleValue = keyof typeof ROLES;

export const SLOT_PREFIX: Record<string, string> = {
  two_wheeler: 'TW',
  small_car: 'SC',
  large_car: 'LC',
};

export const ALLOC_PREFIX: Record<string, string> = {
  student: 'ST',
  staff: 'SF',
};
