-- School Mobility Ecosystem — Complete 18-Entity Relational & Spatial Schema (PostgreSQL 17 / PostGIS-ready)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enable PostGIS automatically if installed on the PostgreSQL server
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS postgis;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'PostGIS extension not installed on this PostgreSQL instance; using built-in haversine_meters() spatial functions.';
END $$;

-- Exact WGS84 Haversine distance in meters (works identically with or without PostGIS)
CREATE OR REPLACE FUNCTION haversine_meters(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
) RETURNS DOUBLE PRECISION AS $$
DECLARE
  r DOUBLE PRECISION := 6371000.0;
  dlat DOUBLE PRECISION := RADIANS(lat2 - lat1);
  dlon DOUBLE PRECISION := RADIANS(lon2 - lon1);
  a DOUBLE PRECISION;
BEGIN
  IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
    RETURN NULL;
  END IF;
  a := POWER(SIN(dlat / 2.0), 2)
     + COS(RADIANS(lat1)) * COS(RADIANS(lat2)) * POWER(SIN(dlon / 2.0), 2);
  RETURN 2.0 * r * ASIN(LEAST(1.0, SQRT(a)));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 1. Schools
CREATE TABLE IF NOT EXISTS schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL,
  code VARCHAR(40) UNIQUE NOT NULL,
  address TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  contact_email VARCHAR(160) NOT NULL,
  contact_phone VARCHAR(30) NOT NULL,
  subscription_tier VARCHAR(40) NOT NULL DEFAULT 'PILOT_SINGLE_SCHOOL',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Vendors
CREATE TABLE IF NOT EXISTS vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  code VARCHAR(40) UNIQUE NOT NULL,
  contact_name VARCHAR(160) NOT NULL,
  contact_email VARCHAR(160) NOT NULL,
  contact_phone VARCHAR(30) NOT NULL,
  address TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id) ON DELETE SET NULL,
  vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  phone VARCHAR(30) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  role VARCHAR(30) NOT NULL CHECK (role IN ('PARENT', 'DRIVER', 'SCHOOL_ADMIN', 'VENDOR', 'SUPER_ADMIN')),
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Students
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
  admission_number VARCHAR(60) NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  photo_url TEXT,
  class_name VARCHAR(40) NOT NULL,
  section VARCHAR(20) NOT NULL,
  transport_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  pickup_address TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  drop_address TEXT NOT NULL,
  drop_lat DOUBLE PRECISION NOT NULL,
  drop_lng DOUBLE PRECISION NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (school_id, admission_number)
);

-- 5. Guardians
CREATE TABLE IF NOT EXISTS guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(160) NOT NULL,
  relationship VARCHAR(40) NOT NULL DEFAULT 'PARENT',
  emergency_contact VARCHAR(30) NOT NULL,
  address TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Student Guardians
CREATE TABLE IF NOT EXISTS student_guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  guardian_id UUID NOT NULL REFERENCES guardians(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  can_view_live_tracking BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, guardian_id)
);

-- 7. Vehicles
CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  registration_number VARCHAR(40) UNIQUE NOT NULL,
  category VARCHAR(30) NOT NULL CHECK (category IN ('SCHOOL_BUS', 'PRIVATE_VAN')),
  model VARCHAR(120) NOT NULL,
  seating_capacity INTEGER NOT NULL CHECK (seating_capacity > 0),
  ownership_type VARCHAR(30) NOT NULL CHECK (ownership_type IN ('SCHOOL_OWNED', 'VENDOR_OWNED')),
  assigned_driver_id UUID,
  document_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  availability_status VARCHAR(30) NOT NULL DEFAULT 'AVAILABLE' CHECK (availability_status IN ('AVAILABLE', 'ON_TRIP', 'MAINTENANCE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Drivers
CREATE TABLE IF NOT EXISTS drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  full_name VARCHAR(160) NOT NULL,
  mobile_number VARCHAR(30) NOT NULL,
  photo_url TEXT,
  license_number VARCHAR(60) UNIQUE NOT NULL,
  license_validity DATE NOT NULL,
  assigned_vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  employment_status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_vehicles_assigned_driver'
  ) THEN
    ALTER TABLE vehicles
      ADD CONSTRAINT fk_vehicles_assigned_driver
      FOREIGN KEY (assigned_driver_id) REFERENCES drivers(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 9. Routes (Morning & Afternoon routes strictly independent)
CREATE TABLE IF NOT EXISTS routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  direction VARCHAR(20) NOT NULL CHECK (direction IN ('MORNING', 'AFTERNOON')),
  starting_point TEXT NOT NULL,
  destination TEXT NOT NULL,
  start_lat DOUBLE PRECISION NOT NULL,
  start_lng DOUBLE PRECISION NOT NULL,
  dest_lat DOUBLE PRECISION NOT NULL,
  dest_lng DOUBLE PRECISION NOT NULL,
  waypoints JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  assigned_driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  operating_days JSONB NOT NULL DEFAULT '["MON","TUE","WED","THU","FRI","SAT"]'::jsonb,
  scheduled_start_time VARCHAR(16) NOT NULL DEFAULT '07:15',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Route Stops (each with configurable 50-100m geofence radius)
CREATE TABLE IF NOT EXISTS route_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  stop_name VARCHAR(180) NOT NULL,
  stop_order INTEGER NOT NULL CHECK (stop_order >= 1),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geofence_radius_m INTEGER NOT NULL DEFAULT 75 CHECK (geofence_radius_m BETWEEN 25 AND 500),
  expected_arrival_time VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (route_id, stop_order)
);

-- 11. Student Assignments (separate morning & afternoon routes per student)
CREATE TABLE IF NOT EXISTS student_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID UNIQUE NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  morning_route_id UUID REFERENCES routes(id) ON DELETE SET NULL,
  afternoon_route_id UUID REFERENCES routes(id) ON DELETE SET NULL,
  morning_stop_id UUID REFERENCES route_stops(id) ON DELETE SET NULL,
  afternoon_stop_id UUID REFERENCES route_stops(id) ON DELETE SET NULL,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Trips (Morning & Afternoon trips independent)
CREATE TABLE IF NOT EXISTS trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE RESTRICT,
  trip_date DATE NOT NULL DEFAULT CURRENT_DATE,
  direction VARCHAR(20) NOT NULL CHECK (direction IN ('MORNING', 'AFTERNOON')),
  status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'EXCEPTION')),
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  current_speed_kmh DOUBLE PRECISION,
  current_heading DOUBLE PRECISION,
  gps_accuracy_m DOUBLE PRECISION,
  last_location_at TIMESTAMPTZ,
  route_deviation_detected BOOLEAN NOT NULL DEFAULT FALSE,
  exception_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Trip Students
CREATE TABLE IF NOT EXISTS trip_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  stop_id UUID REFERENCES route_stops(id) ON DELETE SET NULL,
  current_status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED' CHECK (
    current_status IN (
      'SCHEDULED',
      'PICKED_UP',
      'NOT_COMING',
      'SELF',
      'DROPPED_AT_SCHOOL',
      'PICKED_FROM_SCHOOL',
      'DROPPED_AT_HOME',
      'PENDING',
      'EXCEPTION'
    )
  ),
  parent_tracking_active BOOLEAN NOT NULL DEFAULT FALSE,
  pickup_at TIMESTAMPTZ,
  drop_at TIMESTAMPTZ,
  last_event_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (trip_id, student_id)
);

-- 14. Student Events (Immutable append-only history; corrections link via supersedes_event_id)
CREATE TABLE IF NOT EXISTS student_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  event_type VARCHAR(30) NOT NULL CHECK (
    event_type IN (
      'SCHEDULED',
      'PICKED_UP',
      'NOT_COMING',
      'SELF',
      'DROPPED_AT_SCHOOL',
      'PICKED_FROM_SCHOOL',
      'DROPPED_AT_HOME',
      'PENDING',
      'EXCEPTION',
      'CORRECTION'
    )
  ),
  event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  confirmation_source VARCHAR(30) NOT NULL DEFAULT 'MANUAL' CHECK (confirmation_source IN ('GEOFENCE_AUTO', 'MANUAL', 'SYSTEM', 'ADMIN_CORRECTION')),
  sync_status VARCHAR(20) NOT NULL DEFAULT 'SYNCED' CHECK (sync_status IN ('SYNCED', 'OFFLINE_SYNCED')),
  supersedes_event_id UUID REFERENCES student_events(id) ON DELETE RESTRICT,
  authorized_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. GPS Logs
CREATE TABLE IF NOT EXISTS gps_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  heading DOUBLE PRECISION NOT NULL DEFAULT 0,
  accuracy_m DOUBLE PRECISION NOT NULL DEFAULT 10,
  is_stale BOOLEAN NOT NULL DEFAULT FALSE,
  route_deviation BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
  recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  event_type VARCHAR(50) NOT NULL,
  channel VARCHAR(20) NOT NULL DEFAULT 'PUSH' CHECK (channel IN ('PUSH', 'IN_APP', 'SMS_FALLBACK')),
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  delivery_status VARCHAR(20) NOT NULL DEFAULT 'DELIVERED' CHECK (delivery_status IN ('QUEUED', 'SENT', 'DELIVERED', 'FAILED')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Emergency Logs
CREATE TABLE IF NOT EXISTS emergency_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
  trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  reported_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  emergency_type VARCHAR(40) NOT NULL CHECK (
    emergency_type IN (
      'VEHICLE_BREAKDOWN',
      'GPS_FAILURE',
      'INTERNET_FAILURE',
      'STUDENT_ABSENT',
      'STUDENT_NOT_AT_STOP',
      'INCORRECT_CONFIRMATION',
      'ROUTE_DEVIATION',
      'UNRESOLVED_STUDENT',
      'SOS'
    )
  ),
  severity VARCHAR(20) NOT NULL DEFAULT 'HIGH' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  description TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
  resolved_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- 18. Audit Logs (Immutable append-only audit trail)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id) ON DELETE SET NULL,
  vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role VARCHAR(30) NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(100),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce immutability of historical student_events & audit_logs
CREATE OR REPLACE FUNCTION prevent_immutable_ledger_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Table % is immutable; historical records cannot be modified or deleted.', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_student_events_immutable ON student_events;
CREATE TRIGGER trg_student_events_immutable
  BEFORE UPDATE OR DELETE ON student_events
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_ledger_mutation();

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_ledger_mutation();

-- Performance & Tenant Isolation Indexes
CREATE INDEX IF NOT EXISTS idx_users_school_role ON users(school_id, role);
CREATE INDEX IF NOT EXISTS idx_students_school ON students(school_id, vendor_id);
CREATE INDEX IF NOT EXISTS idx_routes_school_vendor_dir ON routes(school_id, vendor_id, direction);
CREATE INDEX IF NOT EXISTS idx_route_stops_route_order ON route_stops(route_id, stop_order);
CREATE INDEX IF NOT EXISTS idx_trips_date_status ON trips(school_id, vendor_id, trip_date, status);
CREATE INDEX IF NOT EXISTS idx_trip_students_trip ON trip_students(trip_id, current_status);
CREATE INDEX IF NOT EXISTS idx_student_events_student_time ON student_events(student_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_gps_logs_trip_time ON gps_logs(trip_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_logs_school_status ON emergency_logs(school_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_school_time ON audit_logs(school_id, created_at DESC);
