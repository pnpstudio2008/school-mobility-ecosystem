-- =============================================================================
-- School Mobility Ecosystem — Vendor & School Admin Supabase RPCs (v1.3.0)
-- Adds full mobile management for VENDOR (drivers, vans/buses, students per van,
-- add/reassign driver, alerts) and SCHOOL_ADMIN (school overview, live trips,
-- vendor summary, student-wise status, emergency resolution).
-- =============================================================================

-- =============================================================================
-- 16. rpc_vendor_overview
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_vendor_overview(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_vendor JSONB;
  v_kpis JSONB;
  v_vehicles JSONB;
  v_drivers JSONB;
  v_active_trips JSONB;
  v_emergencies JSONB;
  v_routes JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role <> 'VENDOR' OR sess.vendor_id IS NULL THEN
    RAISE EXCEPTION 'Vendor role required' USING ERRCODE = '42501';
  END IF;

  SELECT to_jsonb(vn_row) INTO v_vendor FROM (
    SELECT vn.id, vn.name, vn.code, vn.contact_name, vn.contact_email, vn.contact_phone,
           vn.address, sc.name AS school_name, sc.city AS school_city
    FROM public.vendors vn
    JOIN public.schools sc ON sc.id = vn.school_id
    WHERE vn.id = sess.vendor_id
  ) vn_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(veh_row)), '[]'::jsonb) INTO v_vehicles FROM (
    SELECT v.id,
           v.registration_number,
           v.category,
           v.model,
           v.seating_capacity,
           v.ownership_type,
           v.availability_status,
           d.id AS driver_id,
           d.full_name AS driver_name,
           d.mobile_number AS driver_phone,
           COALESCE((
             SELECT COUNT(DISTINCT sa.student_id)::int
             FROM public.student_assignments sa
             JOIN public.students s ON s.id = sa.student_id AND s.is_active = TRUE
             LEFT JOIN public.routes mr ON mr.id = sa.morning_route_id
             LEFT JOIN public.routes ar ON ar.id = sa.afternoon_route_id
             WHERE sa.is_active = TRUE
               AND (mr.assigned_vehicle_id = v.id OR ar.assigned_vehicle_id = v.id)
           ), 0) AS total_assigned_students,
           COALESCE((
             SELECT COUNT(DISTINCT sa.student_id)::int
             FROM public.student_assignments sa
             JOIN public.students s ON s.id = sa.student_id AND s.is_active = TRUE
             JOIN public.routes mr ON mr.id = sa.morning_route_id
             WHERE sa.is_active = TRUE AND mr.assigned_vehicle_id = v.id
           ), 0) AS morning_assigned_count,
           COALESCE((
             SELECT COUNT(DISTINCT sa.student_id)::int
             FROM public.student_assignments sa
             JOIN public.students s ON s.id = sa.student_id AND s.is_active = TRUE
             JOIN public.routes ar ON ar.id = sa.afternoon_route_id
             WHERE sa.is_active = TRUE AND ar.assigned_vehicle_id = v.id
           ), 0) AS afternoon_assigned_count,
           COALESCE((
             SELECT COUNT(*)::int
             FROM public.trip_students ts
             JOIN public.trips t ON t.id = ts.trip_id
             WHERE t.vehicle_id = v.id
               AND t.trip_date = CURRENT_DATE
               AND t.status = 'IN_PROGRESS'
               AND ts.current_status IN ('PICKED_UP', 'PICKED_FROM_SCHOOL')
           ), 0) AS onboard_now_count,
           (
             SELECT to_jsonb(at_row) FROM (
               SELECT t.id, r.name AS route_name, t.direction, t.status,
                      t.current_lat, t.current_lng, t.current_speed_kmh, t.last_location_at,
                      (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id) AS total_students,
                      (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('PICKED_UP','PICKED_FROM_SCHOOL')) AS onboard_count,
                      (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('DROPPED_AT_SCHOOL','DROPPED_AT_HOME')) AS dropped_count,
                      (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('SCHEDULED','PENDING')) AS waiting_count
               FROM public.trips t
               JOIN public.routes r ON r.id = t.route_id
               WHERE t.vehicle_id = v.id AND t.trip_date = CURRENT_DATE AND t.status = 'IN_PROGRESS'
               ORDER BY t.created_at DESC LIMIT 1
             ) at_row
           ) AS active_trip
    FROM public.vehicles v
    LEFT JOIN public.drivers d ON d.assigned_vehicle_id = v.id AND d.employment_status = 'ACTIVE'
    WHERE v.vendor_id = sess.vendor_id AND v.availability_status <> 'INACTIVE'
    ORDER BY v.category ASC, v.registration_number ASC
  ) veh_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(dr_row)), '[]'::jsonb) INTO v_drivers FROM (
    SELECT d.id,
           d.full_name,
           d.mobile_number,
           d.license_number,
           d.license_validity,
           d.employment_status,
           u.email,
           v.id AS vehicle_id,
           v.registration_number AS vehicle_reg,
           v.category AS vehicle_category,
           v.model AS vehicle_model,
           v.seating_capacity,
           COALESCE((
             SELECT COUNT(DISTINCT sa.student_id)::int
             FROM public.student_assignments sa
             JOIN public.students s ON s.id = sa.student_id AND s.is_active = TRUE
             LEFT JOIN public.routes mr ON mr.id = sa.morning_route_id
             LEFT JOIN public.routes ar ON ar.id = sa.afternoon_route_id
             WHERE sa.is_active = TRUE
               AND (mr.assigned_driver_id = d.id OR ar.assigned_driver_id = d.id)
           ), 0) AS assigned_student_count,
           COALESCE((
             SELECT COUNT(*)::int
             FROM public.trip_students ts
             JOIN public.trips t ON t.id = ts.trip_id
             WHERE t.driver_id = d.id
               AND t.trip_date = CURRENT_DATE
               AND t.status = 'IN_PROGRESS'
               AND ts.current_status IN ('PICKED_UP', 'PICKED_FROM_SCHOOL')
           ), 0) AS carrying_now_count,
           (
             SELECT COUNT(*)::int FROM public.routes r
             WHERE r.assigned_driver_id = d.id AND r.is_active = TRUE
           ) AS route_count,
           (
             SELECT r.name FROM public.trips t JOIN public.routes r ON r.id = t.route_id
             WHERE t.driver_id = d.id AND t.trip_date = CURRENT_DATE AND t.status = 'IN_PROGRESS'
             ORDER BY t.created_at DESC LIMIT 1
           ) AS active_route_name
    FROM public.drivers d
    JOIN public.users u ON u.id = d.user_id
    LEFT JOIN public.vehicles v ON v.id = d.assigned_vehicle_id
    WHERE d.vendor_id = sess.vendor_id
    ORDER BY d.employment_status ASC, d.full_name ASC
  ) dr_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(tr_row)), '[]'::jsonb) INTO v_active_trips FROM (
    SELECT t.id, r.name AS route_name, t.direction, t.status,
           v.registration_number AS vehicle_reg, v.category AS vehicle_category, v.seating_capacity,
           d.full_name AS driver_name, d.mobile_number AS driver_phone,
           t.current_lat, t.current_lng, t.current_speed_kmh, t.last_location_at,
           t.route_deviation_detected,
           (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id) AS total_students,
           (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('PICKED_UP','PICKED_FROM_SCHOOL')) AS onboard_count,
           (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('DROPPED_AT_SCHOOL','DROPPED_AT_HOME')) AS dropped_count,
           (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('SCHEDULED','PENDING')) AS waiting_count
    FROM public.trips t
    JOIN public.routes r ON r.id = t.route_id
    JOIN public.vehicles v ON v.id = t.vehicle_id
    JOIN public.drivers d ON d.id = t.driver_id
    WHERE t.vendor_id = sess.vendor_id
      AND t.trip_date = CURRENT_DATE
      AND t.status = 'IN_PROGRESS'
    ORDER BY t.started_at DESC
  ) tr_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(em_row)), '[]'::jsonb) INTO v_emergencies FROM (
    SELECT e.id, e.emergency_type, e.severity, e.description, e.status, e.created_at,
           e.resolved_at, e.resolution_notes,
           d.full_name AS driver_name, v.registration_number AS vehicle_reg,
           s.full_name AS student_name, r.name AS route_name
    FROM public.emergency_logs e
    LEFT JOIN public.drivers d ON d.id = e.driver_id
    LEFT JOIN public.vehicles v ON v.id = e.vehicle_id
    LEFT JOIN public.students s ON s.id = e.student_id
    LEFT JOIN public.trips t ON t.id = e.trip_id
    LEFT JOIN public.routes r ON r.id = t.route_id
    WHERE e.vendor_id = sess.vendor_id
    ORDER BY CASE WHEN e.status = 'OPEN' THEN 0 ELSE 1 END, e.created_at DESC
    LIMIT 50
  ) em_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(rt_row)), '[]'::jsonb) INTO v_routes FROM (
    SELECT r.id, r.name, r.direction, r.starting_point, r.destination, r.scheduled_start_time,
           v.registration_number AS vehicle_reg, v.category AS vehicle_category,
           d.full_name AS driver_name,
           (SELECT COUNT(*)::int FROM public.student_assignments sa
            WHERE sa.is_active = TRUE
              AND ((r.direction = 'MORNING' AND sa.morning_route_id = r.id)
                OR (r.direction = 'AFTERNOON' AND sa.afternoon_route_id = r.id))) AS assigned_students
    FROM public.routes r
    LEFT JOIN public.vehicles v ON v.id = r.assigned_vehicle_id
    LEFT JOIN public.drivers d ON d.id = r.assigned_driver_id
    WHERE r.vendor_id = sess.vendor_id AND r.is_active = TRUE
    ORDER BY r.direction ASC, r.name ASC
  ) rt_row;

  SELECT jsonb_build_object(
    'totalVehicles', (SELECT COUNT(*)::int FROM public.vehicles WHERE vendor_id = sess.vendor_id AND availability_status <> 'INACTIVE'),
    'totalDrivers', (SELECT COUNT(*)::int FROM public.drivers WHERE vendor_id = sess.vendor_id AND employment_status = 'ACTIVE'),
    'totalStudents', (SELECT COUNT(*)::int FROM public.students WHERE vendor_id = sess.vendor_id AND is_active = TRUE AND transport_eligible = TRUE),
    'activeTrips', (SELECT COUNT(*)::int FROM public.trips WHERE vendor_id = sess.vendor_id AND trip_date = CURRENT_DATE AND status = 'IN_PROGRESS'),
    'studentsOnboardNow', (SELECT COUNT(*)::int FROM public.trip_students ts JOIN public.trips t ON t.id = ts.trip_id
                           WHERE t.vendor_id = sess.vendor_id AND t.trip_date = CURRENT_DATE AND t.status = 'IN_PROGRESS'
                             AND ts.current_status IN ('PICKED_UP','PICKED_FROM_SCHOOL')),
    'openEmergencies', (SELECT COUNT(*)::int FROM public.emergency_logs WHERE vendor_id = sess.vendor_id AND status = 'OPEN')
  ) INTO v_kpis;

  RETURN jsonb_build_object(
    'vendor', v_vendor,
    'kpis', v_kpis,
    'vehicles', v_vehicles,
    'drivers', v_drivers,
    'activeTrips', v_active_trips,
    'routes', v_routes,
    'emergencies', v_emergencies
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 17. rpc_vendor_add_driver
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_vendor_add_driver(
  p_token TEXT,
  p_full_name TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_password TEXT,
  p_license_number TEXT,
  p_assigned_vehicle_id UUID DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_user_id UUID;
  v_driver_id UUID;
  v_veh RECORD;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role <> 'VENDOR' OR sess.vendor_id IS NULL THEN
    RAISE EXCEPTION 'Vendor role required' USING ERRCODE = '42501';
  END IF;

  IF trim(COALESCE(p_full_name, '')) = '' OR trim(COALESCE(p_email, '')) = '' OR trim(COALESCE(p_phone, '')) = '' THEN
    RAISE EXCEPTION 'Full name, email, and phone are required';
  END IF;

  IF LENGTH(COALESCE(p_password, '')) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters';
  END IF;

  IF p_assigned_vehicle_id IS NOT NULL THEN
    SELECT * INTO v_veh FROM public.vehicles WHERE id = p_assigned_vehicle_id AND vendor_id = sess.vendor_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected vehicle does not belong to your vendor fleet' USING ERRCODE = '42501';
    END IF;
    -- Clear previous driver holding this vehicle to keep 1:1 clean
    UPDATE public.drivers SET assigned_vehicle_id = NULL WHERE assigned_vehicle_id = p_assigned_vehicle_id;
  END IF;

  INSERT INTO public.users (school_id, vendor_id, email, phone, password_hash, full_name, role, is_active)
  VALUES (
    sess.school_id,
    sess.vendor_id,
    LOWER(trim(p_email)),
    trim(p_phone),
    crypt(p_password, gen_salt('bf', 10)),
    trim(p_full_name),
    'DRIVER',
    TRUE
  ) RETURNING id INTO v_user_id;

  INSERT INTO public.drivers (
    user_id, school_id, vendor_id, full_name, mobile_number, license_number,
    license_validity, assigned_vehicle_id, employment_status
  ) VALUES (
    v_user_id, sess.school_id, sess.vendor_id, trim(p_full_name), trim(p_phone),
    COALESCE(NULLIF(trim(p_license_number), ''), 'GJ01-TEMP-' || FLOOR(1000 + RANDOM() * 8999)::int),
    CURRENT_DATE + INTERVAL '2 years',
    p_assigned_vehicle_id,
    'ACTIVE'
  ) RETURNING id INTO v_driver_id;

  IF p_assigned_vehicle_id IS NOT NULL THEN
    UPDATE public.vehicles SET assigned_driver_id = v_driver_id WHERE id = p_assigned_vehicle_id;
  END IF;

  INSERT INTO public.audit_logs (school_id, vendor_id, actor_user_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (sess.school_id, sess.vendor_id, sess.user_id, sess.role, 'DRIVER_CREATED', 'DRIVER', v_driver_id::text,
          jsonb_build_object('email', LOWER(trim(p_email)), 'vehicleId', p_assigned_vehicle_id));

  RETURN public.rpc_vendor_overview(p_token);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 18. rpc_vendor_assign_driver_vehicle
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_vendor_assign_driver_vehicle(
  p_token TEXT,
  p_driver_id UUID,
  p_vehicle_id UUID DEFAULT NULL
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_driver RECORD;
  v_veh RECORD;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role <> 'VENDOR' OR sess.vendor_id IS NULL THEN
    RAISE EXCEPTION 'Vendor role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_driver FROM public.drivers WHERE id = p_driver_id AND vendor_id = sess.vendor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Driver not found in your vendor fleet' USING ERRCODE = 'P0002';
  END IF;

  IF p_vehicle_id IS NOT NULL THEN
    SELECT * INTO v_veh FROM public.vehicles WHERE id = p_vehicle_id AND vendor_id = sess.vendor_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Vehicle not found in your vendor fleet' USING ERRCODE = 'P0002';
    END IF;
    UPDATE public.drivers SET assigned_vehicle_id = NULL WHERE assigned_vehicle_id = p_vehicle_id AND id <> p_driver_id;
  END IF;

  UPDATE public.vehicles SET assigned_driver_id = NULL WHERE assigned_driver_id = p_driver_id AND vendor_id = sess.vendor_id;
  UPDATE public.drivers SET assigned_vehicle_id = p_vehicle_id WHERE id = p_driver_id;
  IF p_vehicle_id IS NOT NULL THEN
    UPDATE public.vehicles SET assigned_driver_id = p_driver_id WHERE id = p_vehicle_id;
  END IF;
  UPDATE public.routes SET assigned_vehicle_id = p_vehicle_id WHERE assigned_driver_id = p_driver_id AND vendor_id = sess.vendor_id;

  IF p_assigned_vehicle_id IS NOT NULL THEN
    UPDATE public.vehicles SET assigned_driver_id = v_driver_id WHERE id = p_assigned_vehicle_id;
  END IF;

  INSERT INTO public.audit_logs (school_id, vendor_id, actor_user_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (sess.school_id, sess.vendor_id, sess.user_id, sess.role, 'DRIVER_VEHICLE_ASSIGNED', 'DRIVER', p_driver_id::text,
          jsonb_build_object('vehicleId', p_vehicle_id));

  RETURN public.rpc_vendor_overview(p_token);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 19. rpc_school_overview
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_school_overview(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_school JSONB;
  v_kpis JSONB;
  v_vendors JSONB;
  v_active_trips JSONB;
  v_students JSONB;
  v_emergencies JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role NOT IN ('SCHOOL_ADMIN', 'SUPER_ADMIN') OR sess.school_id IS NULL THEN
    RAISE EXCEPTION 'School Admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT to_jsonb(sc_row) INTO v_school FROM (
    SELECT id, name, code, address, city, state, contact_email, contact_phone, subscription_tier
    FROM public.schools WHERE id = sess.school_id
  ) sc_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(vn_row)), '[]'::jsonb) INTO v_vendors FROM (
    SELECT vn.id, vn.name, vn.code, vn.contact_name, vn.contact_phone,
           (SELECT COUNT(*)::int FROM public.vehicles v WHERE v.vendor_id = vn.id AND v.availability_status <> 'INACTIVE') AS vehicle_count,
           (SELECT COUNT(*)::int FROM public.drivers d WHERE d.vendor_id = vn.id AND d.employment_status = 'ACTIVE') AS driver_count,
           (SELECT COUNT(*)::int FROM public.students s WHERE s.vendor_id = vn.id AND s.is_active = TRUE) AS student_count,
           (SELECT COUNT(*)::int FROM public.trips t WHERE t.vendor_id = vn.id AND t.trip_date = CURRENT_DATE AND t.status = 'IN_PROGRESS') AS active_trip_count
    FROM public.vendors vn
    WHERE vn.school_id = sess.school_id AND vn.is_active = TRUE
    ORDER BY vn.name ASC
  ) vn_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(tr_row)), '[]'::jsonb) INTO v_active_trips FROM (
    SELECT t.id, r.name AS route_name, t.direction, t.status,
           vn.name AS vendor_name,
           v.registration_number AS vehicle_reg, v.category AS vehicle_category, v.seating_capacity,
           d.full_name AS driver_name, d.mobile_number AS driver_phone,
           t.current_lat, t.current_lng, t.current_speed_kmh, t.last_location_at,
           t.route_deviation_detected,
           (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id) AS total_students,
           (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('PICKED_UP','PICKED_FROM_SCHOOL')) AS onboard_count,
           (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('DROPPED_AT_SCHOOL','DROPPED_AT_HOME')) AS dropped_count,
           (SELECT COUNT(*)::int FROM public.trip_students ts WHERE ts.trip_id = t.id AND ts.current_status IN ('SCHEDULED','PENDING')) AS waiting_count
    FROM public.trips t
    JOIN public.routes r ON r.id = t.route_id
    JOIN public.vendors vn ON vn.id = t.vendor_id
    JOIN public.vehicles v ON v.id = t.vehicle_id
    JOIN public.drivers d ON d.id = t.driver_id
    WHERE t.school_id = sess.school_id AND t.trip_date = CURRENT_DATE AND t.status = 'IN_PROGRESS'
    ORDER BY t.started_at DESC
  ) tr_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(st_row)), '[]'::jsonb) INTO v_students FROM (
    SELECT s.id, s.admission_number, s.full_name, s.class_name, s.section,
           s.pickup_address, s.transport_eligible,
           vn.name AS vendor_name,
           mr.name AS morning_route_name, mv.registration_number AS morning_vehicle_reg,
           ar.name AS afternoon_route_name, av.registration_number AS afternoon_vehicle_reg,
           (SELECT ts.current_status FROM public.trip_students ts JOIN public.trips t ON t.id = ts.trip_id
            WHERE ts.student_id = s.id AND t.trip_date = CURRENT_DATE AND t.direction = 'MORNING'
            ORDER BY t.created_at DESC LIMIT 1) AS morning_status,
           (SELECT ts.current_status FROM public.trip_students ts JOIN public.trips t ON t.id = ts.trip_id
            WHERE ts.student_id = s.id AND t.trip_date = CURRENT_DATE AND t.direction = 'AFTERNOON'
            ORDER BY t.created_at DESC LIMIT 1) AS afternoon_status,
           (SELECT string_agg(g.full_name || ' (' || g.phone || ')', ', ')
            FROM public.student_guardians sg JOIN public.guardians g ON g.id = sg.guardian_id
            WHERE sg.student_id = s.id) AS guardian_summary
    FROM public.students s
    JOIN public.vendors vn ON vn.id = s.vendor_id
    LEFT JOIN public.student_assignments sa ON sa.student_id = s.id
    LEFT JOIN public.routes mr ON mr.id = sa.morning_route_id
    LEFT JOIN public.vehicles mv ON mv.id = mr.assigned_vehicle_id
    LEFT JOIN public.routes ar ON ar.id = sa.afternoon_route_id
    LEFT JOIN public.vehicles av ON av.id = ar.assigned_vehicle_id
    WHERE s.school_id = sess.school_id AND s.is_active = TRUE
    ORDER BY s.class_name ASC, s.full_name ASC
  ) st_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(em_row)), '[]'::jsonb) INTO v_emergencies FROM (
    SELECT e.id, e.emergency_type, e.severity, e.description, e.status, e.created_at,
           e.resolved_at, e.resolution_notes,
           d.full_name AS driver_name, v.registration_number AS vehicle_reg,
           s.full_name AS student_name, r.name AS route_name
    FROM public.emergency_logs e
    LEFT JOIN public.drivers d ON d.id = e.driver_id
    LEFT JOIN public.vehicles v ON v.id = e.vehicle_id
    LEFT JOIN public.students s ON s.id = e.student_id
    LEFT JOIN public.trips t ON t.id = e.trip_id
    LEFT JOIN public.routes r ON r.id = t.route_id
    WHERE e.school_id = sess.school_id
    ORDER BY CASE WHEN e.status = 'OPEN' THEN 0 ELSE 1 END, e.created_at DESC
    LIMIT 50
  ) em_row;

  SELECT jsonb_build_object(
    'totalStudents', (SELECT COUNT(*)::int FROM public.students WHERE school_id = sess.school_id AND is_active = TRUE),
    'totalVendors', (SELECT COUNT(*)::int FROM public.vendors WHERE school_id = sess.school_id AND is_active = TRUE),
    'totalVehicles', (SELECT COUNT(*)::int FROM public.vehicles WHERE school_id = sess.school_id AND availability_status <> 'INACTIVE'),
    'totalDrivers', (SELECT COUNT(*)::int FROM public.drivers WHERE school_id = sess.school_id AND employment_status = 'ACTIVE'),
    'activeTrips', (SELECT COUNT(*)::int FROM public.trips WHERE school_id = sess.school_id AND trip_date = CURRENT_DATE AND status = 'IN_PROGRESS'),
    'studentsOnboardNow', (SELECT COUNT(*)::int FROM public.trip_students ts JOIN public.trips t ON t.id = ts.trip_id
                           WHERE t.school_id = sess.school_id AND t.trip_date = CURRENT_DATE AND t.status = 'IN_PROGRESS'
                             AND ts.current_status IN ('PICKED_UP','PICKED_FROM_SCHOOL')),
    'studentsDroppedSafeToday', (SELECT COUNT(*)::int FROM public.trip_students ts JOIN public.trips t ON t.id = ts.trip_id
                                 WHERE t.school_id = sess.school_id AND t.trip_date = CURRENT_DATE
                                   AND ts.current_status IN ('DROPPED_AT_SCHOOL','DROPPED_AT_HOME')),
    'openEmergencies', (SELECT COUNT(*)::int FROM public.emergency_logs WHERE school_id = sess.school_id AND status = 'OPEN')
  ) INTO v_kpis;

  RETURN jsonb_build_object(
    'school', v_school,
    'kpis', v_kpis,
    'vendors', v_vendors,
    'activeTrips', v_active_trips,
    'students', v_students,
    'emergencies', v_emergencies
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

-- =============================================================================
-- 20. rpc_resolve_emergency
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_resolve_emergency(
  p_token TEXT,
  p_emergency_id UUID,
  p_notes TEXT DEFAULT 'Acknowledged and resolved'
) RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_row JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role NOT IN ('VENDOR', 'SCHOOL_ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION 'Only Vendor or School Admin can resolve alerts' USING ERRCODE = '42501';
  END IF;

  UPDATE public.emergency_logs
  SET status = 'RESOLVED',
      resolved_by_user_id = sess.user_id,
      resolved_at = NOW(),
      resolution_notes = COALESCE(NULLIF(trim(p_notes), ''), 'Acknowledged and resolved')
  WHERE id = p_emergency_id
    AND (sess.role = 'SUPER_ADMIN'
         OR (sess.role = 'SCHOOL_ADMIN' AND school_id = sess.school_id)
         OR (sess.role = 'VENDOR' AND vendor_id = sess.vendor_id))
  RETURNING to_jsonb(emergency_logs.*) INTO v_row;

  IF v_row IS NULL THEN
    RAISE EXCEPTION 'Emergency alert not found or access denied' USING ERRCODE = 'P0002';
  END IF;

  IF p_assigned_vehicle_id IS NOT NULL THEN
    UPDATE public.vehicles SET assigned_driver_id = v_driver_id WHERE id = p_assigned_vehicle_id;
  END IF;

  INSERT INTO public.audit_logs (school_id, vendor_id, actor_user_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (sess.school_id, sess.vendor_id, sess.user_id, sess.role, 'EMERGENCY_RESOLVED', 'EMERGENCY', p_emergency_id::text,
          jsonb_build_object('notes', p_notes));

  RETURN v_row;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION
      public.rpc_vendor_overview(TEXT),
      public.rpc_vendor_add_driver(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID),
      public.rpc_vendor_assign_driver_vehicle(TEXT, UUID, UUID),
      public.rpc_school_overview(TEXT),
      public.rpc_resolve_emergency(TEXT, UUID, TEXT)
    TO anon, authenticated;
  END IF;
END $$;
