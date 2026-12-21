-- =============================================================================
-- School Mobility Ecosystem — Platform Super Admin Overview RPC (v1.5.0)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.rpc_super_admin_overview(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  sess RECORD;
  v_kpis JSONB;
  v_schools JSONB;
  v_vendors JSONB;
  v_audits JSONB;
BEGIN
  SELECT * INTO sess FROM public._resolve_session(p_token);
  IF sess.role <> 'SUPER_ADMIN' THEN
    RAISE EXCEPTION 'Super Admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'totalSchools', (SELECT COUNT(*)::int FROM public.schools WHERE is_active = TRUE),
    'totalVendors', (SELECT COUNT(*)::int FROM public.vendors WHERE is_active = TRUE),
    'totalVehicles', (SELECT COUNT(*)::int FROM public.vehicles WHERE availability_status <> 'INACTIVE'),
    'totalDrivers', (SELECT COUNT(*)::int FROM public.drivers WHERE employment_status = 'ACTIVE'),
    'totalStudents', (SELECT COUNT(*)::int FROM public.students WHERE is_active = TRUE),
    'totalUsers', (SELECT COUNT(*)::int FROM public.users WHERE is_active = TRUE),
    'activeTrips', (SELECT COUNT(*)::int FROM public.trips WHERE trip_date = CURRENT_DATE AND status = 'IN_PROGRESS'),
    'openEmergencies', (SELECT COUNT(*)::int FROM public.emergency_logs WHERE status = 'OPEN')
  ) INTO v_kpis;

  SELECT COALESCE(jsonb_agg(to_jsonb(sc_row)), '[]'::jsonb) INTO v_schools FROM (
    SELECT sc.id, sc.name, sc.code, sc.city, sc.state, sc.contact_email, sc.contact_phone,
           sc.subscription_tier,
           (SELECT COUNT(*)::int FROM public.vendors vn WHERE vn.school_id = sc.id AND vn.is_active = TRUE) AS vendor_count,
           (SELECT COUNT(*)::int FROM public.vehicles v WHERE v.school_id = sc.id AND v.availability_status <> 'INACTIVE') AS vehicle_count,
           (SELECT COUNT(*)::int FROM public.drivers d WHERE d.school_id = sc.id AND d.employment_status = 'ACTIVE') AS driver_count,
           (SELECT COUNT(*)::int FROM public.students s WHERE s.school_id = sc.id AND s.is_active = TRUE) AS student_count
    FROM public.schools sc
    WHERE sc.is_active = TRUE
    ORDER BY sc.name ASC
  ) sc_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(vn_row)), '[]'::jsonb) INTO v_vendors FROM (
    SELECT vn.id, vn.name, vn.code, vn.contact_name, vn.contact_phone,
           sc.name AS school_name,
           (SELECT COUNT(*)::int FROM public.vehicles v WHERE v.vendor_id = vn.id AND v.availability_status <> 'INACTIVE') AS vehicle_count,
           (SELECT COUNT(*)::int FROM public.drivers d WHERE d.vendor_id = vn.id AND d.employment_status = 'ACTIVE') AS driver_count,
           (SELECT COUNT(*)::int FROM public.students s WHERE s.vendor_id = vn.id AND s.is_active = TRUE) AS student_count
    FROM public.vendors vn
    JOIN public.schools sc ON sc.id = vn.school_id
    WHERE vn.is_active = TRUE
    ORDER BY vn.name ASC
  ) vn_row;

  SELECT COALESCE(jsonb_agg(to_jsonb(al_row)), '[]'::jsonb) INTO v_audits FROM (
    SELECT a.id, a.action, a.actor_role, a.entity_type, a.created_at, u.full_name AS actor_name
    FROM public.audit_logs a
    LEFT JOIN public.users u ON u.id = a.actor_user_id
    ORDER BY a.created_at DESC
    LIMIT 30
  ) al_row;

  RETURN jsonb_build_object(
    'kpis', v_kpis,
    'schools', v_schools,
    'vendors', v_vendors,
    'recentAuditLogs', v_audits
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    GRANT EXECUTE ON FUNCTION public.rpc_super_admin_overview(TEXT) TO anon, authenticated;
  END IF;
END $$;
