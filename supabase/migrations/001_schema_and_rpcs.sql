-- =============================================================================
-- School Mobility Ecosystem — Complete Supabase Schema, RLS & RPC Backend
-- Works standalone for Driver APK & Parent APK over HTTPS PostgREST (/rest/v1/rpc/*)
-- AND shares the exact same 18 tables with the NestJS Web Dashboard backend.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Optional PostGIS extension (falls back gracefully to haversine_meters)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS postgis;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'PostGIS not enabled; using exact haversine_meters() SQL function.';
END $$;

CREATE OR REPLACE FUNCTION public.haversine_meters(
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

-- =============================================================================
-- Core 18 Domain Entities + App Session Table
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.schools (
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

CREATE TABLE IF NOT EXISTS public.vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  code VARCHAR(40) UNIQUE NOT NULL,
  contact_name VARCHAR(160) NOT NULL,
  contact_email VARCHAR(160) NOT NULL,
  contact_phone VARCHAR(30) NOT NULL,
  address TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL,
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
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

CREATE TABLE IF NOT EXISTS public.app_sessions (
  token TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE RESTRICT,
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

CREATE TABLE IF NOT EXISTS public.guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  full_name VARCHAR(160) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(160) NOT NULL,
  relationship VARCHAR(40) NOT NULL DEFAULT 'PARENT',
  emergency_contact VARCHAR(30) NOT NULL,
  address TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.student_guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  guardian_id UUID NOT NULL REFERENCES public.guardians(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  can_view_live_tracking BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, guardian_id)
);

CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS public.drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  full_name VARCHAR(160) NOT NULL,
  mobile_number VARCHAR(30) NOT NULL,
  photo_url TEXT,
  license_number VARCHAR(60) UNIQUE NOT NULL,
  license_validity DATE NOT NULL,
  assigned_vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  employment_status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_vehicles_assigned_driver') THEN
    ALTER TABLE public.vehicles
      ADD CONSTRAINT fk_vehicles_assigned_driver
      FOREIGN KEY (assigned_driver_id) REFERENCES public.drivers(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  direction VARCHAR(20) NOT NULL CHECK (direction IN ('MORNING', 'AFTERNOON')),
  starting_point TEXT NOT NULL,
  destination TEXT NOT NULL,
  start_lat DOUBLE PRECISION NOT NULL,
  start_lng DOUBLE PRECISION NOT NULL,
  dest_lat DOUBLE PRECISION NOT NULL,
  dest_lng DOUBLE PRECISION NOT NULL,
  waypoints JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  assigned_driver_id UUID REFERENCES public.drivers(id) ON DELETE SET NULL,
  operating_days JSONB NOT NULL DEFAULT '["MON","TUE","WED","THU","FRI","SAT"]'::jsonb,
  scheduled_start_time VARCHAR(16) NOT NULL DEFAULT '07:15',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.route_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id UUID NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  stop_name VARCHAR(180) NOT NULL,
  stop_order INTEGER NOT NULL CHECK (stop_order >= 1),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geofence_radius_m INTEGER NOT NULL DEFAULT 75 CHECK (geofence_radius_m BETWEEN 25 AND 500),
  expected_arrival_time VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (route_id, stop_order)
);

CREATE TABLE IF NOT EXISTS public.student_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID UNIQUE NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  morning_route_id UUID REFERENCES public.routes(id) ON DELETE SET NULL,
  afternoon_route_id UUID REFERENCES public.routes(id) ON DELETE SET NULL,
  morning_stop_id UUID REFERENCES public.route_stops(id) ON DELETE SET NULL,
  afternoon_stop_id UUID REFERENCES public.route_stops(id) ON DELETE SET NULL,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  route_id UUID NOT NULL REFERENCES public.routes(id) ON DELETE RESTRICT,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  driver_id UUID NOT NULL REFERENCES public.drivers(id) ON DELETE RESTRICT,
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

CREATE TABLE IF NOT EXISTS public.trip_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  stop_id UUID REFERENCES public.route_stops(id) ON DELETE SET NULL,
  current_status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED' CHECK (
    current_status IN ('SCHEDULED','PICKED_UP','NOT_COMING','SELF','DROPPED_AT_SCHOOL','PICKED_FROM_SCHOOL','DROPPED_AT_HOME','PENDING','EXCEPTION')
  ),
  parent_tracking_active BOOLEAN NOT NULL DEFAULT FALSE,
  pickup_at TIMESTAMPTZ,
  drop_at TIMESTAMPTZ,
  last_event_id UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (trip_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.student_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  event_type VARCHAR(30) NOT NULL CHECK (
    event_type IN ('SCHEDULED','PICKED_UP','NOT_COMING','SELF','DROPPED_AT_SCHOOL','PICKED_FROM_SCHOOL','DROPPED_AT_HOME','PENDING','EXCEPTION','CORRECTION')
  ),
  event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  driver_id UUID REFERENCES public.drivers(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  confirmation_source VARCHAR(30) NOT NULL DEFAULT 'MANUAL' CHECK (confirmation_source IN ('GEOFENCE_AUTO','MANUAL','SYSTEM','ADMIN_CORRECTION')),
  sync_status VARCHAR(20) NOT NULL DEFAULT 'SYNCED' CHECK (sync_status IN ('SYNCED','OFFLINE_SYNCED')),
  supersedes_event_id UUID REFERENCES public.student_events(id) ON DELETE RESTRICT,
  authorized_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.gps_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
  recipient_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  trip_id UUID REFERENCES public.trips(id) ON DELETE SET NULL,
  event_type VARCHAR(50) NOT NULL,
  channel VARCHAR(20) NOT NULL DEFAULT 'PUSH' CHECK (channel IN ('PUSH','IN_APP','SMS_FALLBACK')),
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  delivery_status VARCHAR(20) NOT NULL DEFAULT 'DELIVERED' CHECK (delivery_status IN ('QUEUED','SENT','DELIVERED','FAILED')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.emergency_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
  trip_id UUID REFERENCES public.trips(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  driver_id UUID REFERENCES public.drivers(id) ON DELETE SET NULL,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  reported_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  emergency_type VARCHAR(40) NOT NULL CHECK (
    emergency_type IN ('VEHICLE_BREAKDOWN','GPS_FAILURE','INTERNET_FAILURE','STUDENT_ABSENT','STUDENT_NOT_AT_STOP','INCORRECT_CONFIRMATION','ROUTE_DEVIATION','UNRESOLVED_STUDENT','SOS')
  ),
  severity VARCHAR(20) NOT NULL DEFAULT 'HIGH' CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  description TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ACKNOWLEDGED','RESOLVED')),
  resolved_by_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL,
  vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role VARCHAR(30) NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(100),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Immutable ledger triggers
CREATE OR REPLACE FUNCTION public.prevent_immutable_ledger_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Table % is immutable; historical records cannot be modified or deleted.', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_student_events_immutable ON public.student_events;
CREATE TRIGGER trg_student_events_immutable
  BEFORE UPDATE OR DELETE ON public.student_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_ledger_mutation();

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_ledger_mutation();

-- Lock down raw table access via RLS (only SECURITY DEFINER RPCs & service_role/postgres access tables)
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gps_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- Internal Session Resolver Helper
-- =============================================================================
CREATE OR REPLACE FUNCTION public._resolve_session(p_token TEXT)
RETURNS TABLE (
  user_id UUID,
  email VARCHAR,
  phone VARCHAR,
  full_name VARCHAR,
  role VARCHAR,
  school_id UUID,
  vendor_id UUID,
  driver_id UUID,
  guardian_id UUID
) AS $$
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) = 0 THEN
    RAISE EXCEPTION 'Missing authentication token' USING ERRCODE = '28000';
  END IF;

  RETURN QUERY
  SELECT u.id, u.email, u.phone, u.full_name, u.role, u.school_id, u.vendor_id,
         d.id AS driver_id, g.id AS guardian_id
  FROM public.app_sessions s
  JOIN public.users u ON u.id = s.user_id
  LEFT JOIN public.drivers d ON d.user_id = u.id
  LEFT JOIN public.guardians g ON g.user_id = u.id
  WHERE s.token = trim(p_token)
    AND s.expires_at > NOW()
    AND u.is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired session token' USING ERRCODE = '28000';
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 1. rpc_login
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_login(p_identifier TEXT, p_password TEXT)
RETURNS JSONB AS $$
DECLARE
  u RECORD;
  v_token TEXT;
BEGIN
  SELECT usr.id, usr.email, usr.phone, usr.password_hash, usr.full_name, usr.role,
         usr.school_id, usr.vendor_id, usr.is_active,
         sc.name AS school_name, vn.name AS vendor_name,
         dr.id AS driver_id, gr.id AS guardian_id
  INTO u
  FROM public.users usr
  LEFT JOIN public.schools sc ON sc.id = usr.school_id
  LEFT JOIN public.vendors vn ON vn.id = usr.vendor_id
  LEFT JOIN public.drivers dr ON dr.user_id = usr.id
  LEFT JOIN public.guardians gr ON gr.user_id = usr.id
  WHERE LOWER(usr.email) = LOWER(trim(p_identifier)) OR usr.phone = trim(p_identifier)
  LIMIT 1;

  IF NOT FOUND OR NOT u.is_active THEN
    RAISE EXCEPTION 'Invalid credentials' USING ERRCODE = '28000';
  END IF;

  IF u.password_hash <> crypt(p_password, u.password_hash) THEN
    RAISE EXCEPTION 'Invalid credentials' USING ERRCODE = '28000';
  END IF;

  v_token := encode(gen_random_bytes(32), 'hex');
  INSERT INTO public.app_sessions (token, user_id, expires_at)
  VALUES (v_token, u.id, NOW() + INTERVAL '30 days');

  UPDATE public.users SET last_login_at = NOW() WHERE id = u.id;

  INSERT INTO public.audit_logs (school_id, vendor_id, actor_user_id, actor_role, action, entity_type, entity_id)
  VALUES (u.school_id, u.vendor_id, u.id, u.role, 'AUTH_LOGIN', 'USER', u.id::text);

  RETURN jsonb_build_object(
    'accessToken', v_token,
    'tokenType', 'Bearer',
    'user', jsonb_build_object(
      'userId', u.id,
      'email', u.email,
      'phone', u.phone,
      'fullName', u.full_name,
      'role', u.role,
      'schoolId', u.school_id,
      'schoolName', u.school_name,
      'vendorId', u.vendor_id,
      'vendorName', u.vendor_name,
      'driverId', u.driver_id,
      'guardianId', u.guardian_id
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 2. rpc_driver_dashboard
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_driver_dashboard(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_driver JSONB;
  v_routes JSONB;
  v_morning JSONB;
  v_afternoon JSONB;
  v_active JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role <> 'DRIVER' OR sess.driver_id IS NULL THEN
    RAISE EXCEPTION 'Driver role required' USING ERRCODE = '42501';
  END IF;

  SELECT to_jsonb(d_row) INTO v_driver FROM (
    SELECT d.*, s.name AS school_name, s.latitude AS school_lat, s.longitude AS school_lng,
           v.id AS vehicle_id, v.registration_number, v.category AS vehicle_category,
           v.model AS vehicle_model, v.seating_capacity, v.ownership_type, v.availability_status
    FROM public.drivers d
    JOIN public.schools s ON s.id = d.school_id
    LEFT JOIN public.vehicles v ON v.id = d.assigned_vehicle_id
    WHERE d.id = sess.driver_id
  ) d_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(r_row)), '[]'::jsonb) INTO v_routes FROM (
    SELECT r.*,
           (SELECT COUNT(*)::int FROM public.student_assignments sa
            WHERE (r.direction = 'MORNING' AND sa.morning_route_id = r.id)
               OR (r.direction = 'AFTERNOON' AND sa.afternoon_route_id = r.id)) AS assigned_student_count,
           (SELECT to_jsonb(t_row) FROM (
              SELECT t.id, t.route_id, t.direction, t.status, t.started_at, t.ended_at
              FROM public.trips t
              WHERE t.route_id = r.id AND t.trip_date = CURRENT_DATE
              ORDER BY t.created_at DESC LIMIT 1
            ) t_row) AS today_trip
    FROM public.routes r
    WHERE r.assigned_driver_id = sess.driver_id AND r.is_active = TRUE
    ORDER BY CASE WHEN r.direction = 'MORNING' THEN 1 ELSE 2 END, r.scheduled_start_time ASC
  ) r_row;

  SELECT elem INTO v_morning FROM jsonb_array_elements(v_routes) elem WHERE elem->>'direction' = 'MORNING' LIMIT 1;
  SELECT elem INTO v_afternoon FROM jsonb_array_elements(v_routes) elem WHERE elem->>'direction' = 'AFTERNOON' LIMIT 1;

  SELECT to_jsonb(a_row) INTO v_active FROM (
    SELECT id, route_id, direction, status, started_at, ended_at
    FROM public.trips
    WHERE driver_id = sess.driver_id AND trip_date = CURRENT_DATE AND status = 'IN_PROGRESS'
    ORDER BY created_at DESC LIMIT 1
  ) a_row;

  RETURN jsonb_build_object(
    'driver', v_driver,
    'morningRoute', v_morning,
    'afternoonRoute', v_afternoon,
    'routes', v_routes,
    'activeTrip', v_active
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 3. Internal trip hydration helper
-- =============================================================================
CREATE OR REPLACE FUNCTION public._hydrate_trip(p_trip_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_trip JSONB;
  v_stops JSONB;
  v_students JSONB;
  v_route_id UUID;
BEGIN
  SELECT t.route_id, to_jsonb(t_row) INTO v_route_id, v_trip
  FROM public.trips t
  JOIN LATERAL (
    SELECT t.*, r.name AS route_name, r.starting_point, r.destination,
           r.start_lat, r.start_lng, r.dest_lat, r.dest_lng, r.waypoints, r.scheduled_start_time,
           v.registration_number, v.category AS vehicle_category, v.model AS vehicle_model,
           d.full_name AS driver_name, d.mobile_number AS driver_phone,
           s.name AS school_name, s.latitude AS school_lat, s.longitude AS school_lng
    FROM public.routes r
    JOIN public.vehicles v ON v.id = t.vehicle_id
    JOIN public.drivers d ON d.id = t.driver_id
    JOIN public.schools s ON s.id = t.school_id
    WHERE r.id = t.route_id
  ) t_row ON TRUE
  WHERE t.id = p_trip_id;

  IF v_trip IS NULL THEN
    RAISE EXCEPTION 'Trip not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(rs) ORDER BY rs.stop_order ASC), '[]'::jsonb)
  INTO v_stops
  FROM public.route_stops rs
  WHERE rs.route_id = v_route_id;

  SELECT COALESCE(jsonb_agg(to_jsonb(st_row)), '[]'::jsonb)
  INTO v_students
  FROM (
    SELECT ts.*, st.full_name, st.admission_number, st.photo_url, st.class_name, st.section,
           st.pickup_address, st.drop_address,
           rs.stop_name, rs.stop_order, rs.latitude AS stop_lat, rs.longitude AS stop_lng,
           rs.geofence_radius_m, rs.expected_arrival_time,
           (SELECT string_agg(g.full_name || ' (' || g.phone || ')', ', ')
            FROM public.student_guardians sg JOIN public.guardians g ON g.id = sg.guardian_id
            WHERE sg.student_id = st.id) AS guardian_summary
    FROM public.trip_students ts
    JOIN public.students st ON st.id = ts.student_id
    LEFT JOIN public.route_stops rs ON rs.id = ts.stop_id
    WHERE ts.trip_id = p_trip_id
    ORDER BY COALESCE(rs.stop_order, 999), st.full_name ASC
  ) st_row;

  RETURN jsonb_build_object('trip', v_trip, 'stops', v_stops, 'students', v_students);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 4. rpc_start_trip
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_start_trip(
  p_token TEXT,
  p_route_id UUID,
  p_latitude DOUBLE PRECISION DEFAULT NULL,
  p_longitude DOUBLE PRECISION DEFAULT NULL,
  p_accuracy_m DOUBLE PRECISION DEFAULT 10
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_route RECORD;
  v_driver RECORD;
  v_vehicle_id UUID;
  v_existing_id UUID;
  v_trip_id UUID;
  v_evt_id UUID;
  st RECORD;
  gr RECORD;
  ad RECORD;
  v_reg VARCHAR;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role <> 'DRIVER' OR sess.driver_id IS NULL THEN
    RAISE EXCEPTION 'Only authenticated drivers can start routes' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_driver FROM public.drivers WHERE id = sess.driver_id;
  IF v_driver.employment_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'Driver is not active' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_route FROM public.routes WHERE id = p_route_id;
  IF NOT FOUND OR v_route.assigned_driver_id <> sess.driver_id THEN
    RAISE EXCEPTION 'Route is not assigned to this driver' USING ERRCODE = '42501';
  END IF;

  v_vehicle_id := COALESCE(v_route.assigned_vehicle_id, v_driver.assigned_vehicle_id);
  SELECT registration_number INTO v_reg FROM public.vehicles WHERE id = v_vehicle_id;

  SELECT id INTO v_existing_id
  FROM public.trips
  WHERE route_id = p_route_id AND driver_id = sess.driver_id
    AND trip_date = CURRENT_DATE AND status = 'IN_PROGRESS'
  ORDER BY created_at DESC LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN public._hydrate_trip(v_existing_id);
  END IF;

  INSERT INTO public.trips (
    school_id, vendor_id, route_id, vehicle_id, driver_id, trip_date, direction,
    status, started_at, current_lat, current_lng, gps_accuracy_m, last_location_at
  ) VALUES (
    v_route.school_id, v_route.vendor_id, v_route.id, v_vehicle_id, sess.driver_id,
    CURRENT_DATE, v_route.direction, 'IN_PROGRESS', NOW(),
    COALESCE(p_latitude, v_route.start_lat),
    COALESCE(p_longitude, v_route.start_lng),
    COALESCE(p_accuracy_m, 10), NOW()
  ) RETURNING id INTO v_trip_id;

  UPDATE public.vehicles SET availability_status = 'ON_TRIP' WHERE id = v_vehicle_id;

  FOR st IN
    SELECT sa.student_id,
           CASE WHEN v_route.direction = 'MORNING' THEN sa.morning_stop_id ELSE sa.afternoon_stop_id END AS stop_id,
           s.full_name
    FROM public.student_assignments sa
    JOIN public.students s ON s.id = sa.student_id
    WHERE ((v_route.direction = 'MORNING' AND sa.morning_route_id = v_route.id)
        OR (v_route.direction = 'AFTERNOON' AND sa.afternoon_route_id = v_route.id))
      AND sa.is_active = TRUE AND s.is_active = TRUE AND s.transport_eligible = TRUE
  LOOP
    INSERT INTO public.student_events (
      school_id, vendor_id, student_id, trip_id, event_type, driver_id, vehicle_id,
      latitude, longitude, confirmation_source, sync_status, notes
    ) VALUES (
      v_route.school_id, v_route.vendor_id, st.student_id, v_trip_id, 'SCHEDULED',
      sess.driver_id, v_vehicle_id,
      COALESCE(p_latitude, v_route.start_lat), COALESCE(p_longitude, v_route.start_lng),
      'SYSTEM', 'SYNCED', 'Route started'
    ) RETURNING id INTO v_evt_id;

    INSERT INTO public.trip_students (
      trip_id, student_id, school_id, vendor_id, stop_id, current_status, parent_tracking_active, last_event_id
    ) VALUES (
      v_trip_id, st.student_id, v_route.school_id, v_route.vendor_id, st.stop_id, 'SCHEDULED', FALSE, v_evt_id
    );

    FOR gr IN
      SELECT g.user_id FROM public.student_guardians sg
      JOIN public.guardians g ON g.id = sg.guardian_id
      WHERE sg.student_id = st.student_id
    LOOP
      INSERT INTO public.notifications (
        school_id, vendor_id, recipient_user_id, student_id, trip_id, event_type, channel, title, message
      ) VALUES
        (v_route.school_id, v_route.vendor_id, gr.user_id, st.student_id, v_trip_id, 'TRIP_STARTED', 'PUSH',
         CASE WHEN v_route.direction = 'MORNING' THEN 'Morning Route Started' ELSE 'Afternoon Route Started' END,
         v_driver.full_name || ' started ' || v_route.name || ' (' || COALESCE(v_reg, '') || '). Live tracking activates once ' || st.full_name || ' boards.'),
        (v_route.school_id, v_route.vendor_id, gr.user_id, st.student_id, v_trip_id, 'TRIP_STARTED', 'IN_APP',
         CASE WHEN v_route.direction = 'MORNING' THEN 'Morning Route Started' ELSE 'Afternoon Route Started' END,
         v_driver.full_name || ' started ' || v_route.name || ' (' || COALESCE(v_reg, '') || '). Live tracking activates once ' || st.full_name || ' boards.');
    END LOOP;
  END LOOP;

  FOR ad IN
    SELECT id FROM public.users WHERE school_id = v_route.school_id AND role = 'SCHOOL_ADMIN' AND is_active = TRUE
  LOOP
    INSERT INTO public.notifications (
      school_id, vendor_id, recipient_user_id, trip_id, event_type, channel, title, message
    ) VALUES (
      v_route.school_id, v_route.vendor_id, ad.id, v_trip_id, 'TRIP_STARTED', 'IN_APP',
      'Trip Started', v_driver.full_name || ' started ' || v_route.name
    );
  END LOOP;

  INSERT INTO public.audit_logs (school_id, vendor_id, actor_user_id, actor_role, action, entity_type, entity_id)
  VALUES (v_route.school_id, v_route.vendor_id, sess.user_id, sess.role, 'TRIP_STARTED', 'TRIP', v_trip_id::text);

  RETURN public._hydrate_trip(v_trip_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 5. rpc_get_trip
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_get_trip(p_token TEXT, p_trip_id UUID)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_trip RECORD;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  SELECT * INTO v_trip FROM public.trips WHERE id = p_trip_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip not found' USING ERRCODE = 'P0002';
  END IF;
  IF sess.role = 'DRIVER' AND v_trip.driver_id <> sess.driver_id THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  RETURN public._hydrate_trip(p_trip_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 6. rpc_record_student_event
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_record_student_event(
  p_token TEXT,
  p_trip_id UUID,
  p_student_id UUID,
  p_event_type TEXT,
  p_latitude DOUBLE PRECISION DEFAULT NULL,
  p_longitude DOUBLE PRECISION DEFAULT NULL,
  p_confirmation_source TEXT DEFAULT 'MANUAL',
  p_sync_status TEXT DEFAULT 'SYNCED',
  p_event_timestamp TIMESTAMPTZ DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_trip RECORD;
  v_ts RECORD;
  v_evt_id UUID;
  v_event_time TIMESTAMPTZ;
  v_tracking BOOLEAN;
  v_is_pickup BOOLEAN;
  v_is_drop BOOLEAN;
  v_title TEXT;
  v_msg TEXT;
  v_notif_type TEXT;
  gr RECORD;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  SELECT * INTO v_trip FROM public.trips WHERE id = p_trip_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip not found' USING ERRCODE = 'P0002';
  END IF;
  IF sess.role = 'DRIVER' AND v_trip.driver_id <> sess.driver_id THEN
    RAISE EXCEPTION 'Driver is not assigned to this trip' USING ERRCODE = '42501';
  END IF;

  SELECT ts.*, st.full_name INTO v_ts
  FROM public.trip_students ts
  JOIN public.students st ON st.id = ts.student_id
  WHERE ts.trip_id = p_trip_id AND ts.student_id = p_student_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student is not assigned to this trip' USING ERRCODE = '42501';
  END IF;

  v_event_time := COALESCE(p_event_timestamp, NOW());
  v_is_pickup := p_event_type IN ('PICKED_UP', 'PICKED_FROM_SCHOOL');
  v_is_drop := p_event_type IN ('DROPPED_AT_SCHOOL', 'DROPPED_AT_HOME');
  v_tracking := v_is_pickup;

  INSERT INTO public.student_events (
    school_id, vendor_id, student_id, trip_id, event_type, event_timestamp,
    driver_id, vehicle_id, latitude, longitude, confirmation_source, sync_status, notes
  ) VALUES (
    v_trip.school_id, v_trip.vendor_id, p_student_id, p_trip_id, p_event_type, v_event_time,
    v_trip.driver_id, v_trip.vehicle_id,
    COALESCE(p_latitude, v_trip.current_lat),
    COALESCE(p_longitude, v_trip.current_lng),
    COALESCE(p_confirmation_source, 'MANUAL'),
    COALESCE(p_sync_status, 'SYNCED'),
    p_notes
  ) RETURNING id INTO v_evt_id;

  UPDATE public.trip_students
  SET current_status = p_event_type,
      parent_tracking_active = v_tracking,
      pickup_at = CASE WHEN v_is_pickup THEN v_event_time ELSE pickup_at END,
      drop_at = CASE WHEN v_is_drop THEN v_event_time ELSE drop_at END,
      last_event_id = v_evt_id,
      updated_at = NOW()
  WHERE id = v_ts.id;

  CASE p_event_type
    WHEN 'PICKED_UP' THEN
      v_notif_type := 'STUDENT_PICKED_UP';
      v_title := 'Student Picked Up';
      v_msg := v_ts.full_name || ' boarded the morning transport. Live tracking is now active.';
    WHEN 'NOT_COMING' THEN
      v_notif_type := 'STUDENT_NOT_COMING';
      v_title := 'Marked Not Coming Today';
      v_msg := v_ts.full_name || ' was marked NOT COMING for this journey.';
    WHEN 'SELF' THEN
      v_notif_type := 'STUDENT_SELF';
      v_title := 'Travelling With Parent / Guardian (SELF)';
      v_msg := v_ts.full_name || ' is marked SELF (travelling with parent/guardian).';
    WHEN 'DROPPED_AT_SCHOOL' THEN
      v_notif_type := 'STUDENT_DROPPED_AT_SCHOOL';
      v_title := 'Reached School Safely';
      v_msg := v_ts.full_name || ' was safely dropped at school. Active onboard tracking has ended.';
    WHEN 'PICKED_FROM_SCHOOL' THEN
      v_notif_type := 'STUDENT_PICKED_FROM_SCHOOL';
      v_title := 'Picked Up From School';
      v_msg := v_ts.full_name || ' boarded the afternoon return vehicle. Live tracking is now active.';
    WHEN 'DROPPED_AT_HOME' THEN
      v_notif_type := 'STUDENT_DROPPED_AT_HOME';
      v_title := 'Dropped At Home';
      v_msg := v_ts.full_name || ' was safely dropped at home. Live tracking has ended.';
    ELSE
      v_notif_type := 'TRIP_EVENT';
      v_title := 'Journey Status Updated';
      v_msg := v_ts.full_name || ' status updated to ' || p_event_type || '.';
  END CASE;

  FOR gr IN
    SELECT g.user_id FROM public.student_guardians sg
    JOIN public.guardians g ON g.id = sg.guardian_id
    WHERE sg.student_id = p_student_id
  LOOP
    INSERT INTO public.notifications (
      school_id, vendor_id, recipient_user_id, student_id, trip_id, event_type, channel, title, message
    ) VALUES
      (v_trip.school_id, v_trip.vendor_id, gr.user_id, p_student_id, p_trip_id, v_notif_type, 'PUSH', v_title, v_msg),
      (v_trip.school_id, v_trip.vendor_id, gr.user_id, p_student_id, p_trip_id, v_notif_type, 'IN_APP', v_title, v_msg);
    IF p_event_type IN ('PICKED_UP','DROPPED_AT_SCHOOL','PICKED_FROM_SCHOOL','DROPPED_AT_HOME','EXCEPTION') THEN
      INSERT INTO public.notifications (
        school_id, vendor_id, recipient_user_id, student_id, trip_id, event_type, channel, title, message, delivery_status
      ) VALUES (
        v_trip.school_id, v_trip.vendor_id, gr.user_id, p_student_id, p_trip_id, v_notif_type, 'SMS_FALLBACK', v_title, v_msg, 'SENT'
      );
    END IF;
  END LOOP;

  INSERT INTO public.audit_logs (school_id, vendor_id, actor_user_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_trip.school_id, v_trip.vendor_id, sess.user_id, sess.role,
    'STUDENT_EVENT_' || p_event_type, 'STUDENT_EVENT', v_evt_id::text,
    jsonb_build_object('tripId', p_trip_id, 'studentId', p_student_id, 'source', COALESCE(p_confirmation_source, 'MANUAL'))
  );

  RETURN jsonb_build_object(
    'currentStatus', p_event_type,
    'parentTrackingActive', v_tracking,
    'eventId', v_evt_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 7. rpc_record_batch_events
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_record_batch_events(
  p_token TEXT,
  p_trip_id UUID,
  p_events JSONB
) RETURNS JSONB AS $$
DECLARE
  item JSONB;
  cnt INT := 0;
BEGIN
  FOR item IN SELECT * FROM jsonb_array_elements(p_events) LOOP
    PERFORM public.rpc_record_student_event(
      p_token,
      p_trip_id,
      (item->>'studentId')::uuid,
      item->>'eventType',
      (item->>'latitude')::double precision,
      (item->>'longitude')::double precision,
      COALESCE(item->>'confirmationSource', 'MANUAL'),
      'OFFLINE_SYNCED',
      (item->>'eventTimestamp')::timestamptz,
      item->>'notes'
    );
    cnt := cnt + 1;
  END LOOP;
  RETURN jsonb_build_object('syncedCount', cnt);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 8. rpc_end_trip
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_end_trip(
  p_token TEXT,
  p_trip_id UUID,
  p_force_exception BOOLEAN DEFAULT FALSE,
  p_reason TEXT DEFAULT NULL,
  p_latitude DOUBLE PRECISION DEFAULT NULL,
  p_longitude DOUBLE PRECISION DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_trip RECORD;
  v_unresolved JSONB;
  v_unresolved_cnt INT;
  v_final_status TEXT;
  u RECORD;
  v_evt_id UUID;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  SELECT * INTO v_trip FROM public.trips WHERE id = p_trip_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip not found' USING ERRCODE = 'P0002';
  END IF;
  IF sess.role = 'DRIVER' AND v_trip.driver_id <> sess.driver_id THEN
    RAISE EXCEPTION 'Drivers can only end their assigned trips' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*)::int, COALESCE(jsonb_agg(jsonb_build_object('studentId', ts.student_id, 'name', s.full_name, 'status', ts.current_status)), '[]'::jsonb)
  INTO v_unresolved_cnt, v_unresolved
  FROM public.trip_students ts
  JOIN public.students s ON s.id = ts.student_id
  WHERE ts.trip_id = p_trip_id
    AND ts.current_status IN ('SCHEDULED','PENDING','PICKED_UP','PICKED_FROM_SCHOOL');

  IF v_unresolved_cnt > 0 AND NOT COALESCE(p_force_exception, FALSE) THEN
    RETURN jsonb_build_object(
      'conflict', TRUE,
      'code', 'UNRESOLVED_STUDENTS',
      'message', 'Cannot complete trip while assigned students have unresolved statuses.',
      'unresolvedStudents', v_unresolved
    );
  END IF;

  v_final_status := CASE WHEN v_unresolved_cnt > 0 THEN 'EXCEPTION' ELSE 'COMPLETED' END;

  IF v_final_status = 'EXCEPTION' THEN
    FOR u IN
      SELECT ts.student_id, ts.current_status, s.full_name
      FROM public.trip_students ts JOIN public.students s ON s.id = ts.student_id
      WHERE ts.trip_id = p_trip_id
        AND ts.current_status IN ('SCHEDULED','PENDING','PICKED_UP','PICKED_FROM_SCHOOL')
    LOOP
      INSERT INTO public.student_events (
        school_id, vendor_id, student_id, trip_id, event_type, driver_id, vehicle_id,
        latitude, longitude, confirmation_source, sync_status, notes
      ) VALUES (
        v_trip.school_id, v_trip.vendor_id, u.student_id, p_trip_id, 'EXCEPTION',
        v_trip.driver_id, v_trip.vehicle_id,
        COALESCE(p_latitude, v_trip.current_lat), COALESCE(p_longitude, v_trip.current_lng),
        'MANUAL', 'SYNCED', COALESCE(p_reason, 'Unresolved student status at trip end')
      ) RETURNING id INTO v_evt_id;

      UPDATE public.trip_students
      SET current_status = 'EXCEPTION', parent_tracking_active = FALSE, last_event_id = v_evt_id, updated_at = NOW()
      WHERE trip_id = p_trip_id AND student_id = u.student_id;

      INSERT INTO public.emergency_logs (
        school_id, vendor_id, trip_id, vehicle_id, driver_id, student_id,
        reported_by_user_id, emergency_type, severity, description, latitude, longitude
      ) VALUES (
        v_trip.school_id, v_trip.vendor_id, p_trip_id, v_trip.vehicle_id, v_trip.driver_id, u.student_id,
        sess.user_id, 'UNRESOLVED_STUDENT', 'HIGH',
        COALESCE(p_reason, u.full_name || ' unresolved at route end'),
        COALESCE(p_latitude, v_trip.current_lat), COALESCE(p_longitude, v_trip.current_lng)
      );
    END LOOP;
  END IF;

  UPDATE public.trips
  SET status = v_final_status, ended_at = NOW(), exception_reason = p_reason
  WHERE id = p_trip_id;

  UPDATE public.trip_students SET parent_tracking_active = FALSE WHERE trip_id = p_trip_id;
  UPDATE public.vehicles SET availability_status = 'AVAILABLE' WHERE id = v_trip.vehicle_id;

  RETURN public._hydrate_trip(p_trip_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 9. rpc_send_location (GPS + Route Deviation + Geofence Arrival Detection)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_send_location(
  p_token TEXT,
  p_trip_id UUID,
  p_latitude DOUBLE PRECISION,
  p_longitude DOUBLE PRECISION,
  p_speed_kmh DOUBLE PRECISION DEFAULT 24,
  p_heading DOUBLE PRECISION DEFAULT 0,
  p_accuracy_m DOUBLE PRECISION DEFAULT 10,
  p_recorded_at TIMESTAMPTZ DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_trip RECORD;
  v_route RECORD;
  v_recorded TIMESTAMPTZ := COALESCE(p_recorded_at, NOW());
  v_is_stale BOOLEAN;
  v_min_route_dist DOUBLE PRECISION := 1e12;
  v_deviation BOOLEAN;
  v_matches JSONB := '[]'::jsonb;
  v_next_stop JSONB := NULL;
  v_min_next DOUBLE PRECISION := 1e12;
  v_dist DOUBLE PRECISION;
  v_dest_dist DOUBLE PRECISION;
  st RECORD;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  SELECT * INTO v_trip FROM public.trips WHERE id = p_trip_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip not found' USING ERRCODE = 'P0002';
  END IF;
  IF sess.role = 'DRIVER' AND v_trip.driver_id <> sess.driver_id THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_trip.status <> 'IN_PROGRESS' THEN
    RAISE EXCEPTION 'Trip is not in progress';
  END IF;

  SELECT * INTO v_route FROM public.routes WHERE id = v_trip.route_id;
  v_is_stale := EXTRACT(EPOCH FROM (NOW() - v_recorded)) > 60;

  v_min_route_dist := LEAST(
    public.haversine_meters(p_latitude, p_longitude, v_route.start_lat, v_route.start_lng),
    public.haversine_meters(p_latitude, p_longitude, v_route.dest_lat, v_route.dest_lng)
  );

  FOR st IN
    SELECT ts.student_id, ts.current_status, s.full_name AS student_name, s.class_name, s.section,
           s.pickup_address, s.drop_address,
           rs.id AS stop_id, rs.stop_name, rs.latitude AS stop_lat, rs.longitude AS stop_lng,
           COALESCE(rs.geofence_radius_m, 75) AS geofence_radius_m
    FROM public.trip_students ts
    JOIN public.students s ON s.id = ts.student_id
    LEFT JOIN public.route_stops rs ON rs.id = ts.stop_id
    WHERE ts.trip_id = p_trip_id
    ORDER BY COALESCE(rs.stop_order, 999) ASC
  LOOP
    IF st.stop_lat IS NOT NULL THEN
      v_dist := public.haversine_meters(p_latitude, p_longitude, st.stop_lat, st.stop_lng);
      v_min_route_dist := LEAST(v_min_route_dist, v_dist);

      IF (v_trip.direction = 'MORNING' AND st.current_status IN ('SCHEDULED','PENDING'))
         OR (v_trip.direction = 'AFTERNOON' AND st.current_status = 'PICKED_FROM_SCHOOL') THEN
        IF v_dist <= st.geofence_radius_m THEN
          v_matches := v_matches || jsonb_build_array(jsonb_build_object(
            'studentId', st.student_id,
            'studentName', st.student_name,
            'className', st.class_name,
            'section', st.section,
            'stopId', st.stop_id,
            'stopName', st.stop_name,
            'address', CASE WHEN v_trip.direction = 'MORNING' THEN st.pickup_address ELSE st.drop_address END,
            'distanceMeters', ROUND(v_dist)::int,
            'geofenceRadiusM', st.geofence_radius_m,
            'expectedAction', CASE WHEN v_trip.direction = 'MORNING' THEN 'PICKUP_CONFIRMATION' ELSE 'HOME_DROP_CONFIRMATION' END
          ));
        END IF;
        IF v_dist < v_min_next THEN
          v_min_next := v_dist;
          v_next_stop := jsonb_build_object(
            'stopId', st.stop_id,
            'stopName', st.stop_name,
            'studentName', st.student_name,
            'distanceMeters', ROUND(v_dist)::int,
            'etaMinutes', GREATEST(1, ROUND(v_dist / GREATEST((COALESCE(p_speed_kmh, 24) * 1000.0) / 60.0, 250.0))::int)
          );
        END IF;
      END IF;
    END IF;
  END LOOP;

  v_deviation := v_min_route_dist > 450.0;

  INSERT INTO public.gps_logs (
    school_id, vendor_id, trip_id, vehicle_id, driver_id, latitude, longitude,
    speed_kmh, heading, accuracy_m, is_stale, route_deviation, recorded_at
  ) VALUES (
    v_trip.school_id, v_trip.vendor_id, p_trip_id, v_trip.vehicle_id, v_trip.driver_id,
    p_latitude, p_longitude, COALESCE(p_speed_kmh, 24), COALESCE(p_heading, 0),
    COALESCE(p_accuracy_m, 10), v_is_stale, v_deviation, v_recorded
  );

  UPDATE public.trips
  SET current_lat = p_latitude, current_lng = p_longitude,
      current_speed_kmh = COALESCE(p_speed_kmh, 24),
      current_heading = COALESCE(p_heading, 0),
      gps_accuracy_m = COALESCE(p_accuracy_m, 10),
      last_location_at = v_recorded,
      route_deviation_detected = v_deviation
  WHERE id = p_trip_id;

  v_dest_dist := public.haversine_meters(p_latitude, p_longitude, v_route.dest_lat, v_route.dest_lng);

  RETURN jsonb_build_object(
    'tripId', p_trip_id,
    'latitude', p_latitude,
    'longitude', p_longitude,
    'speedKmh', COALESCE(p_speed_kmh, 24),
    'accuracyM', COALESCE(p_accuracy_m, 10),
    'isStale', v_is_stale,
    'lowAccuracyWarning', COALESCE(p_accuracy_m, 10) > 50,
    'routeDeviation', v_deviation,
    'etaToDestinationMin', GREATEST(1, ROUND(v_dest_dist / GREATEST((COALESCE(p_speed_kmh, 24) * 1000.0) / 60.0, 300.0))::int),
    'nextStop', v_next_stop,
    'lastLocationAt', v_recorded,
    'geofenceMatches', v_matches
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 10. rpc_report_emergency
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_report_emergency(
  p_token TEXT,
  p_emergency_type TEXT,
  p_description TEXT,
  p_trip_id UUID DEFAULT NULL,
  p_student_id UUID DEFAULT NULL,
  p_severity TEXT DEFAULT 'HIGH',
  p_latitude DOUBLE PRECISION DEFAULT NULL,
  p_longitude DOUBLE PRECISION DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_trip RECORD;
  v_school_id UUID;
  v_vendor_id UUID;
  v_vehicle_id UUID := NULL;
  v_created JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  v_school_id := sess.school_id;
  v_vendor_id := sess.vendor_id;

  IF p_trip_id IS NOT NULL THEN
    SELECT * INTO v_trip FROM public.trips WHERE id = p_trip_id;
    IF FOUND THEN
      v_school_id := v_trip.school_id;
      v_vendor_id := v_trip.vendor_id;
      v_vehicle_id := v_trip.vehicle_id;
    END IF;
  END IF;

  INSERT INTO public.emergency_logs (
    school_id, vendor_id, trip_id, vehicle_id, driver_id, student_id,
    reported_by_user_id, emergency_type, severity, description, latitude, longitude
  ) VALUES (
    v_school_id, v_vendor_id, p_trip_id, v_vehicle_id, sess.driver_id, p_student_id,
    sess.user_id, p_emergency_type, COALESCE(p_severity, 'HIGH'), p_description, p_latitude, p_longitude
  ) RETURNING to_jsonb(emergency_logs.*) INTO v_created;

  RETURN v_created;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 11. rpc_parent_children
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_parent_children(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_guardian JSONB;
  v_children JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role <> 'PARENT' OR sess.guardian_id IS NULL THEN
    RAISE EXCEPTION 'Parent role required' USING ERRCODE = '42501';
  END IF;

  SELECT to_jsonb(g_row) INTO v_guardian FROM (
    SELECT g.*, s.name AS school_name, s.address AS school_address, s.contact_phone AS school_phone
    FROM public.guardians g
    JOIN public.schools s ON s.id = g.school_id
    WHERE g.id = sess.guardian_id
  ) g_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(c_row)), '[]'::jsonb) INTO v_children FROM (
    SELECT st.*, sc.name AS school_name, sc.latitude AS school_lat, sc.longitude AS school_lng,
           mr.name AS morning_route_name, mv.registration_number AS morning_vehicle_reg, mv.model AS morning_vehicle_model,
           md.full_name AS morning_driver_name, md.mobile_number AS morning_driver_phone,
           mrs.stop_name AS morning_stop_name, mrs.expected_arrival_time AS morning_expected_time,
           ar.name AS afternoon_route_name, av.registration_number AS afternoon_vehicle_reg, av.model AS afternoon_vehicle_model,
           ad.full_name AS afternoon_driver_name, ad.mobile_number AS afternoon_driver_phone,
           ars.stop_name AS afternoon_stop_name, ars.expected_arrival_time AS afternoon_expected_time,
           (SELECT to_jsonb(mt) FROM (
              SELECT t.id AS trip_id, t.direction, t.status AS trip_status, ts.current_status,
                     ts.parent_tracking_active, ts.pickup_at, ts.drop_at, t.last_location_at
              FROM public.trip_students ts JOIN public.trips t ON t.id = ts.trip_id
              WHERE ts.student_id = st.id AND t.trip_date = CURRENT_DATE AND t.direction = 'MORNING'
              ORDER BY t.created_at DESC LIMIT 1
           ) mt) AS "morningTrip",
           (SELECT to_jsonb(at_row) FROM (
              SELECT t.id AS trip_id, t.direction, t.status AS trip_status, ts.current_status,
                     ts.parent_tracking_active, ts.pickup_at, ts.drop_at, t.last_location_at
              FROM public.trip_students ts JOIN public.trips t ON t.id = ts.trip_id
              WHERE ts.student_id = st.id AND t.trip_date = CURRENT_DATE AND t.direction = 'AFTERNOON'
              ORDER BY t.created_at DESC LIMIT 1
           ) at_row) AS "afternoonTrip",
           (SELECT t.id FROM public.trip_students ts JOIN public.trips t ON t.id = ts.trip_id
            WHERE ts.student_id = st.id AND t.trip_date = CURRENT_DATE
              AND t.status = 'IN_PROGRESS' AND ts.parent_tracking_active = TRUE
            ORDER BY t.created_at DESC LIMIT 1) AS "activeTrackingTripId"
    FROM public.student_guardians sg
    JOIN public.students st ON st.id = sg.student_id
    JOIN public.schools sc ON sc.id = st.school_id
    LEFT JOIN public.student_assignments sa ON sa.student_id = st.id
    LEFT JOIN public.routes mr ON mr.id = sa.morning_route_id
    LEFT JOIN public.vehicles mv ON mv.id = mr.assigned_vehicle_id
    LEFT JOIN public.drivers md ON md.id = mr.assigned_driver_id
    LEFT JOIN public.route_stops mrs ON mrs.id = sa.morning_stop_id
    LEFT JOIN public.routes ar ON ar.id = sa.afternoon_route_id
    LEFT JOIN public.vehicles av ON av.id = ar.assigned_vehicle_id
    LEFT JOIN public.drivers ad ON ad.id = ar.assigned_driver_id
    LEFT JOIN public.route_stops ars ON ars.id = sa.afternoon_stop_id
    WHERE sg.guardian_id = sess.guardian_id AND st.is_active = TRUE
    ORDER BY st.full_name ASC
  ) c_row;

  RETURN jsonb_build_object('guardian', v_guardian, 'children', v_children);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 12. rpc_parent_history
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_parent_history(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_rows JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role <> 'PARENT' OR sess.guardian_id IS NULL THEN
    RAISE EXCEPTION 'Parent role required' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(h)), '[]'::jsonb) INTO v_rows FROM (
    SELECT t.trip_date::text AS journey_date,
           st.id AS student_id, st.full_name AS student_name, st.class_name, st.section,
           MAX(CASE WHEN t.direction = 'MORNING' THEN ts.current_status END) AS morning_status,
           MAX(CASE WHEN t.direction = 'MORNING' THEN ts.pickup_at END) AS morning_pickup_time,
           MAX(CASE WHEN t.direction = 'MORNING' THEN ts.drop_at END) AS school_arrival_time,
           MAX(CASE WHEN t.direction = 'AFTERNOON' THEN ts.current_status END) AS afternoon_status,
           MAX(CASE WHEN t.direction = 'AFTERNOON' THEN ts.pickup_at END) AS afternoon_pickup_time,
           MAX(CASE WHEN t.direction = 'AFTERNOON' THEN ts.drop_at END) AS home_drop_time
    FROM public.student_guardians sg
    JOIN public.students st ON st.id = sg.student_id
    JOIN public.trip_students ts ON ts.student_id = st.id
    JOIN public.trips t ON t.id = ts.trip_id
    WHERE sg.guardian_id = sess.guardian_id
    GROUP BY t.trip_date, st.id, st.full_name, st.class_name, st.section
    ORDER BY t.trip_date DESC, st.full_name ASC
    LIMIT 60
  ) h;

  RETURN v_rows;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 13. rpc_get_trip_tracking (Strict Per-Child Privacy-Gated Live Tracking)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_get_trip_tracking(
  p_token TEXT,
  p_trip_id UUID,
  p_student_id UUID DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_trip RECORD;
  v_linked_cnt INT;
  v_active_cnt INT;
  v_dist DOUBLE PRECISION;
  v_eta INT;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);

  SELECT t.*, r.name AS route_name, r.starting_point, r.destination,
         r.start_lat, r.start_lng, r.dest_lat, r.dest_lng,
         v.registration_number, v.category AS vehicle_category, v.model AS vehicle_model,
         d.full_name AS driver_name, d.mobile_number AS driver_phone
  INTO v_trip
  FROM public.trips t
  JOIN public.routes r ON r.id = t.route_id
  JOIN public.vehicles v ON v.id = t.vehicle_id
  JOIN public.drivers d ON d.id = t.driver_id
  WHERE t.id = p_trip_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip not found' USING ERRCODE = 'P0002';
  END IF;

  IF sess.role = 'PARENT' THEN
    SELECT COUNT(*)::int,
           COUNT(*) FILTER (WHERE ts.parent_tracking_active = TRUE)::int
    INTO v_linked_cnt, v_active_cnt
    FROM public.trip_students ts
    JOIN public.student_guardians sg ON sg.student_id = ts.student_id
    JOIN public.guardians g ON g.id = sg.guardian_id
    WHERE ts.trip_id = p_trip_id AND g.user_id = sess.user_id
      AND (p_student_id IS NULL OR ts.student_id = p_student_id);

    IF COALESCE(v_linked_cnt, 0) = 0 THEN
      RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
    END IF;

    IF v_trip.status <> 'IN_PROGRESS' OR COALESCE(v_active_cnt, 0) = 0 THEN
      RETURN jsonb_build_object(
        'tripId', v_trip.id,
        'routeName', v_trip.route_name,
        'direction', v_trip.direction,
        'status', v_trip.status,
        'trackingActive', FALSE,
        'message', 'Live GPS tracking is available only after confirmed boarding and ends upon drop-off.',
        'vehicle', jsonb_build_object('registrationNumber', v_trip.registration_number, 'category', v_trip.vehicle_category, 'model', v_trip.vehicle_model),
        'driver', jsonb_build_object('fullName', v_trip.driver_name, 'mobileNumber', v_trip.driver_phone),
        'vehicleLocation', NULL,
        'etaMinutes', NULL,
        'lastLocationAt', NULL
      );
    END IF;
  END IF;

  v_dist := public.haversine_meters(v_trip.current_lat, v_trip.current_lng, v_trip.dest_lat, v_trip.dest_lng);
  v_eta := CASE WHEN v_dist IS NOT NULL THEN GREATEST(1, ROUND(v_dist / GREATEST((COALESCE(v_trip.current_speed_kmh, 24) * 1000.0) / 60.0, 300.0))::int) ELSE NULL END;

  RETURN jsonb_build_object(
    'tripId', v_trip.id,
    'routeName', v_trip.route_name,
    'direction', v_trip.direction,
    'status', v_trip.status,
    'trackingActive', TRUE,
    'vehicle', jsonb_build_object('registrationNumber', v_trip.registration_number, 'category', v_trip.vehicle_category, 'model', v_trip.vehicle_model),
    'driver', jsonb_build_object('fullName', v_trip.driver_name, 'mobileNumber', v_trip.driver_phone),
    'route', jsonb_build_object('startingPoint', v_trip.starting_point, 'destination', v_trip.destination, 'startLat', v_trip.start_lat, 'startLng', v_trip.start_lng, 'destLat', v_trip.dest_lat, 'destLng', v_trip.dest_lng),
    'vehicleLocation', jsonb_build_object('latitude', v_trip.current_lat, 'longitude', v_trip.current_lng, 'speedKmh', v_trip.current_speed_kmh, 'heading', v_trip.current_heading, 'accuracyM', v_trip.gps_accuracy_m, 'routeDeviation', v_trip.route_deviation_detected),
    'etaMinutes', v_eta,
    'lastLocationAt', v_trip.last_location_at
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 14 & 15. Notifications RPCs
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_get_notifications(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_rows JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  SELECT COALESCE(jsonb_agg(to_jsonb(n_row)), '[]'::jsonb) INTO v_rows FROM (
    SELECT n.*, s.full_name AS student_name
    FROM public.notifications n
    LEFT JOIN public.students s ON s.id = n.student_id
    WHERE n.recipient_user_id = sess.user_id AND n.channel = 'IN_APP'
    ORDER BY n.created_at DESC
    LIMIT 100
  ) n_row;
  RETURN v_rows;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

CREATE OR REPLACE FUNCTION public.rpc_mark_notification_read(p_token TEXT, p_notification_id UUID)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_row JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  UPDATE public.notifications
  SET read_at = NOW()
  WHERE id = p_notification_id AND recipient_user_id = sess.user_id
  RETURNING to_jsonb(notifications.*) INTO v_row;
  RETURN v_row;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- Grant execute permissions on public RPCs to Supabase anon/authenticated roles (if present)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT USAGE ON SCHEMA public TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION
      public.rpc_login(TEXT, TEXT),
      public.rpc_driver_dashboard(TEXT),
      public.rpc_start_trip(TEXT, UUID, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION),
      public.rpc_get_trip(TEXT, UUID),
      public.rpc_record_student_event(TEXT, UUID, UUID, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, TIMESTAMPTZ, TEXT),
      public.rpc_record_batch_events(TEXT, UUID, JSONB),
      public.rpc_end_trip(TEXT, UUID, BOOLEAN, TEXT, DOUBLE PRECISION, DOUBLE PRECISION),
      public.rpc_send_location(TEXT, UUID, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, TIMESTAMPTZ),
      public.rpc_report_emergency(TEXT, TEXT, TEXT, UUID, UUID, TEXT, DOUBLE PRECISION, DOUBLE PRECISION),
      public.rpc_parent_children(TEXT),
      public.rpc_parent_history(TEXT),
      public.rpc_get_trip_tracking(TEXT, UUID, UUID),
      public.rpc_get_notifications(TEXT),
      public.rpc_mark_notification_read(TEXT, UUID)
    TO anon, authenticated;
  END IF;
END $$;
