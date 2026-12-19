export type Role = 'PARENT' | 'DRIVER' | 'SCHOOL_ADMIN' | 'VENDOR' | 'SUPER_ADMIN';

export interface AuthUser {
  userId: string;
  email: string;
  phone: string;
  fullName: string;
  role: Role;
  schoolId: string | null;
  schoolName?: string | null;
  vendorId: string | null;
  vendorName?: string | null;
  avatarUrl?: string | null;
}

export interface RouteStop {
  id: string;
  stop_name: string;
  stop_order: number;
  latitude: number;
  longitude: number;
  geofence_radius_m: number;
  expected_arrival_time: string;
  student_id?: string | null;
  student_name?: string | null;
}

export interface RouteItem {
  id: string;
  name: string;
  direction: 'MORNING' | 'AFTERNOON';
  starting_point: string;
  destination: string;
  start_lat: number;
  start_lng: number;
  dest_lat: number;
  dest_lng: number;
  waypoints?: Array<{ lat: number; lng: number }>;
  assigned_vehicle_id?: string | null;
  assigned_driver_id?: string | null;
  vehicle_reg?: string | null;
  driver_name?: string | null;
  scheduled_start_time: string;
  is_active: boolean;
  stops?: RouteStop[] | null;
}

export interface ActiveTrip {
  id: string;
  route_id: string;
  route_name: string;
  direction: 'MORNING' | 'AFTERNOON';
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'EXCEPTION';
  registration_number: string;
  vehicle_category?: string;
  vehicle_model?: string;
  driver_name: string;
  driver_phone?: string;
  starting_point?: string;
  destination?: string;
  start_lat?: number;
  start_lng?: number;
  dest_lat?: number;
  dest_lng?: number;
  current_lat?: number | null;
  current_lng?: number | null;
  current_speed_kmh?: number | null;
  gps_accuracy_m?: number | null;
  last_location_at?: string | null;
  route_deviation_detected?: boolean;
  started_at?: string | null;
  ended_at?: string | null;
  total_students?: number;
  pending_confirmations?: number;
  students?: Array<{
    student_id: string;
    student_name: string;
    class_name: string;
    section: string;
    current_status: string;
    parent_tracking_active: boolean;
    pickup_at?: string | null;
    drop_at?: string | null;
    stop_name?: string | null;
  }> | null;
}

export interface EmergencyLog {
  id: string;
  trip_id?: string | null;
  student_name?: string | null;
  registration_number?: string | null;
  driver_name?: string | null;
  emergency_type: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  latitude?: number | null;
  longitude?: number | null;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  resolution_notes?: string | null;
  created_at: string;
}
