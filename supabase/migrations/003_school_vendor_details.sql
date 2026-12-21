-- =============================================================================
-- School Mobility Ecosystem — School Admin Vendor & Driver Drill-Down (v1.4.0)
-- Upgrades rpc_school_overview to include full drivers[] and vehicles[] lists
-- nested under each vendor belonging to the school.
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
           (SELECT COUNT(*)::int FROM public.trips t WHERE t.vendor_id = vn.id AND t.trip_date = CURRENT_DATE AND t.status = 'IN_PROGRESS') AS active_trip_count,
           COALESCE((
             SELECT jsonb_agg(to_jsonb(dr_row)) FROM (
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
               WHERE d.vendor_id = vn.id
               ORDER BY d.employment_status ASC, d.full_name ASC
             ) dr_row
           ), '[]'::jsonb) AS drivers,
           COALESCE((
             SELECT jsonb_agg(to_jsonb(veh_row)) FROM (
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
                      ), 0) AS onboard_now_count
               FROM public.vehicles v
               LEFT JOIN public.drivers d ON d.assigned_vehicle_id = v.id AND d.employment_status = 'ACTIVE'
               WHERE v.vendor_id = vn.id AND v.availability_status <> 'INACTIVE'
               ORDER BY v.category ASC, v.registration_number ASC
             ) veh_row
           ), '[]'::jsonb) AS vehicles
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
