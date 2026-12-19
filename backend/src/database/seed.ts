import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'node:path';
import { Pool } from 'pg';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Deterministic UUIDs for idempotent seeding
const IDS = {
  school: '10000000-0000-4000-8000-000000000001',
  vendor: '20000000-0000-4000-8000-000000000001',
  userSuperAdmin: '30000000-0000-4000-8000-000000000001',
  userSchoolAdmin: '30000000-0000-4000-8000-000000000002',
  userVendor: '30000000-0000-4000-8000-000000000003',
  userDriver1: '30000000-0000-4000-8000-000000000004',
  userDriver2: '30000000-0000-4000-8000-000000000005',
  userParent1: '30000000-0000-4000-8000-000000000006',
  userParent2: '30000000-0000-4000-8000-000000000007',
  userParent3: '30000000-0000-4000-8000-000000000008',
  userParent4: '30000000-0000-4000-8000-000000000009',
  vehicle1: '40000000-0000-4000-8000-000000000001',
  vehicle2: '40000000-0000-4000-8000-000000000002',
  driver1: '50000000-0000-4000-8000-000000000001',
  driver2: '50000000-0000-4000-8000-000000000002',
  guardian1: '60000000-0000-4000-8000-000000000001',
  guardian2: '60000000-0000-4000-8000-000000000002',
  guardian3: '60000000-0000-4000-8000-000000000003',
  guardian4: '60000000-0000-4000-8000-000000000004',
  studentAarav: '70000000-0000-4000-8000-000000000001',
  studentDiya: '70000000-0000-4000-8000-000000000002',
  studentKabir: '70000000-0000-4000-8000-000000000003',
  studentMeera: '70000000-0000-4000-8000-000000000004',
  studentRohan: '70000000-0000-4000-8000-000000000005',
  routeMorningA: '80000000-0000-4000-8000-000000000001',
  routeAfternoonA: '80000000-0000-4000-8000-000000000002',
  routeMorningB: '80000000-0000-4000-8000-000000000003',
  routeAfternoonB: '80000000-0000-4000-8000-000000000004',
  stopMA1: '81000000-0000-4000-8000-000000000001',
  stopMA2: '81000000-0000-4000-8000-000000000002',
  stopMA3: '81000000-0000-4000-8000-000000000003',
  stopMA4: '81000000-0000-4000-8000-000000000004',
  stopAA1: '81000000-0000-4000-8000-000000000005',
  stopAA2: '81000000-0000-4000-8000-000000000006',
  stopAA3: '81000000-0000-4000-8000-000000000007',
  stopMB1: '81000000-0000-4000-8000-000000000008',
  stopAB1: '81000000-0000-4000-8000-000000000009',
  stopAB2: '81000000-0000-4000-8000-000000000010',
  pastTripMorning: '90000000-0000-4000-8000-000000000001',
  pastTripAfternoon: '90000000-0000-4000-8000-000000000002',
};

export async function runSeed(pool?: Pool) {
  const ownPool = !pool;
  const db =
    pool ||
    new Pool({
      connectionString:
        process.env.DATABASE_URL ||
        'postgresql://postgres:postgres@127.0.0.1:5432/school_mobility',
    });

  try {
    const existingSchool = await db.query(`SELECT id FROM schools WHERE id = $1`, [
      IDS.school,
    ]);
    if (existingSchool.rowCount && existingSchool.rowCount > 0) {
      console.log('[DB] Demo dataset already seeded.');
      return;
    }

    const passwordHash = await bcrypt.hash('Password@123', 10);

    await db.query('BEGIN');

    // 1. School
    await db.query(
      `INSERT INTO schools (id, name, code, address, city, state, latitude, longitude, contact_email, contact_phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        IDS.school,
        'Sunrise Public School',
        'SPS-AHD-01',
        'University Road, Navrangpura, Ahmedabad 380009',
        'Ahmedabad',
        'Gujarat',
        23.0365,
        72.5450,
        'transport@sunrise.edu.in',
        '+917926301100',
      ],
    );

    // 2. Vendor
    await db.query(
      `INSERT INTO vendors (id, school_id, name, code, contact_name, contact_email, contact_phone, address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        IDS.vendor,
        IDS.school,
        'SafeWheels Fleet Services',
        'SWF-01',
        'Suresh Parmar',
        'ops@safewheels.in',
        '+919825044401',
        'Drive-In Road Depot, Memnagar, Ahmedabad 380052',
      ],
    );

    // 3. Users (All 5 stakeholder roles)
    const usersData = [
      [IDS.userSuperAdmin, null, null, 'superadmin@schoolmobility.in', '+919825055501', 'Parth Desai', 'SUPER_ADMIN'],
      [IDS.userSchoolAdmin, IDS.school, null, 'school@sunrise.edu.in', '+919825033301', 'Dr. Kavita Joshi', 'SCHOOL_ADMIN'],
      [IDS.userVendor, IDS.school, IDS.vendor, 'vendor@safewheels.in', '+919825044401', 'Suresh Parmar', 'VENDOR'],
      [IDS.userDriver1, IDS.school, IDS.vendor, 'driver1@safewheels.in', '+919825011101', 'Rameshbhai Patel', 'DRIVER'],
      [IDS.userDriver2, IDS.school, IDS.vendor, 'driver2@safewheels.in', '+919825011102', 'Mahesh Solanki', 'DRIVER'],
      [IDS.userParent1, IDS.school, null, 'parent1@schoolmobility.in', '+919825022201', 'Ananya Desai', 'PARENT'],
      [IDS.userParent2, IDS.school, null, 'parent2@schoolmobility.in', '+919825022202', 'Vikram Mistry', 'PARENT'],
      [IDS.userParent3, IDS.school, null, 'parent3@schoolmobility.in', '+919825022203', 'Neha Shah', 'PARENT'],
      [IDS.userParent4, IDS.school, null, 'parent4@schoolmobility.in', '+919825022204', 'Rajesh Mehta', 'PARENT'],
    ];
    for (const u of usersData) {
      await db.query(
        `INSERT INTO users (id, school_id, vendor_id, email, phone, password_hash, full_name, role)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [u[0], u[1], u[2], u[3], u[4], passwordHash, u[5], u[6]],
      );
    }

    // 4. Vehicles (Vendor-owned Bus & School-owned Private Van)
    await db.query(
      `INSERT INTO vehicles (id, school_id, vendor_id, registration_number, category, model, seating_capacity, ownership_type, document_info)
       VALUES
       ($1, $3, $4, 'GJ-01-BX-4410', 'SCHOOL_BUS', 'Tata Starbus Ultra AC 32', 32, 'VENDOR_OWNED', '{"fitnessValidTill":"2027-08-31","insuranceValidTill":"2027-05-15","permit":"GJ-SCHOOL-881"}'::jsonb),
       ($2, $3, $4, 'GJ-01-SV-8821', 'PRIVATE_VAN', 'Force Traveller School Van', 14, 'SCHOOL_OWNED', '{"fitnessValidTill":"2027-11-20","insuranceValidTill":"2027-06-30","permit":"GJ-VAN-309"}'::jsonb)`,
      [IDS.vehicle1, IDS.vehicle2, IDS.school, IDS.vendor],
    );

    // 5. Drivers & link vehicles
    await db.query(
      `INSERT INTO drivers (id, user_id, school_id, vendor_id, full_name, mobile_number, license_number, license_validity, assigned_vehicle_id)
       VALUES
       ($1, $3, $5, $6, 'Rameshbhai Patel', '+919825011101', 'GJ01-20160044120', '2030-06-30', $7),
       ($2, $4, $5, $6, 'Mahesh Solanki', '+919825011102', 'GJ01-20180071892', '2031-03-15', $8)`,
      [
        IDS.driver1,
        IDS.driver2,
        IDS.userDriver1,
        IDS.userDriver2,
        IDS.school,
        IDS.vendor,
        IDS.vehicle1,
        IDS.vehicle2,
      ],
    );
    await db.query(`UPDATE vehicles SET assigned_driver_id = $1 WHERE id = $2`, [
      IDS.driver1,
      IDS.vehicle1,
    ]);
    await db.query(`UPDATE vehicles SET assigned_driver_id = $1 WHERE id = $2`, [
      IDS.driver2,
      IDS.vehicle2,
    ]);

    // 6. Guardians
    await db.query(
      `INSERT INTO guardians (id, user_id, school_id, full_name, phone, email, relationship, emergency_contact, address)
       VALUES
       ($1, $5, $9, 'Ananya Desai', '+919825022201', 'parent1@schoolmobility.in', 'MOTHER', '+919825022291', '402 Shivalik Enclave, Bodakdev, Ahmedabad'),
       ($2, $6, $9, 'Vikram Mistry', '+919825022202', 'parent2@schoolmobility.in', 'FATHER', '+919825022292', 'B-14 Vastrapur Fountain Residency, Ahmedabad'),
       ($3, $7, $9, 'Neha Shah', '+919825022203', 'parent3@schoolmobility.in', 'MOTHER', '+919825022293', '19 Gulmohar Park, IIM Road, Ahmedabad'),
       ($4, $8, $9, 'Rajesh Mehta', '+919825022204', 'parent4@schoolmobility.in', 'FATHER', '+919825022294', '803 Titanium Heights, Prahlad Nagar, Ahmedabad')`,
      [
        IDS.guardian1,
        IDS.guardian2,
        IDS.guardian3,
        IDS.guardian4,
        IDS.userParent1,
        IDS.userParent2,
        IDS.userParent3,
        IDS.userParent4,
        IDS.school,
      ],
    );

    // 7. Students (5 students)
    await db.query(
      `INSERT INTO students (id, school_id, vendor_id, admission_number, full_name, class_name, section, pickup_address, pickup_lat, pickup_lng, drop_address, drop_lat, drop_lng)
       VALUES
       ($1, $6, $7, 'SPS-2026-101', 'Aarav Desai', 'Class 6', 'A', 'Bodakdev Cross Road Gate', 23.0398, 72.5126, 'Bodakdev Cross Road Gate', 23.0398, 72.5126),
       ($2, $6, $7, 'SPS-2026-102', 'Diya Desai', 'Class 3', 'B', 'Bodakdev Cross Road Gate', 23.0398, 72.5126, 'Shivalik Enclave Main Gate', 23.0372, 72.5175),
       ($3, $6, $7, 'SPS-2026-103', 'Kabir Mistry', 'Class 7', 'B', 'Vastrapur Lake North Gate', 23.0389, 72.5290, 'Vastrapur Lake North Gate', 23.0389, 72.5290),
       ($4, $6, $7, 'SPS-2026-104', 'Meera Shah', 'Class 5', 'A', 'IIM Road Junction Bus Bay', 23.0342, 72.5364, 'IIM Road Junction Bus Bay', 23.0342, 72.5364),
       ($5, $6, $7, 'SPS-2026-105', 'Rohan Mehta', 'Class 8', 'C', 'Prahlad Nagar Garden Stop', 23.0120, 72.5105, 'Prahlad Nagar Garden Stop', 23.0120, 72.5105)`,
      [
        IDS.studentAarav,
        IDS.studentDiya,
        IDS.studentKabir,
        IDS.studentMeera,
        IDS.studentRohan,
        IDS.school,
        IDS.vendor,
      ],
    );

    // 8. Student-Guardian Links (Parent 1 has two children: Aarav & Diya)
    await db.query(
      `INSERT INTO student_guardians (student_id, guardian_id, school_id, is_primary, can_view_live_tracking)
       VALUES
       ($1, $6, $10, TRUE, TRUE),
       ($2, $6, $10, TRUE, TRUE),
       ($3, $7, $10, TRUE, TRUE),
       ($4, $8, $10, TRUE, TRUE),
       ($5, $9, $10, TRUE, TRUE)`,
      [
        IDS.studentAarav,
        IDS.studentDiya,
        IDS.studentKabir,
        IDS.studentMeera,
        IDS.studentRohan,
        IDS.guardian1,
        IDS.guardian2,
        IDS.guardian3,
        IDS.guardian4,
        IDS.school,
      ],
    );

    // 9. Separate Morning & Afternoon Routes
    await db.query(
      `INSERT INTO routes (id, school_id, vendor_id, name, direction, starting_point, destination, start_lat, start_lng, dest_lat, dest_lng, waypoints, assigned_vehicle_id, assigned_driver_id, scheduled_start_time)
       VALUES
       ($1, $5, $6, 'Morning Bus Route A — West Wing', 'MORNING', 'Bodakdev Depot', 'Sunrise Public School', 23.0410, 72.5070, 23.0365, 72.5450,
        '[{"lat":23.0398,"lng":72.5126},{"lat":23.0389,"lng":72.5290},{"lat":23.0342,"lng":72.5364}]'::jsonb, $7, $9, '07:15'),
       ($2, $5, $6, 'Afternoon Bus Route A — West Return', 'AFTERNOON', 'Sunrise Public School', 'Bodakdev Depot', 23.0365, 72.5450, 23.0410, 72.5070,
        '[{"lat":23.0342,"lng":72.5364},{"lat":23.0389,"lng":72.5290},{"lat":23.0398,"lng":72.5126}]'::jsonb, $7, $9, '13:45'),
       ($3, $5, $6, 'Morning Van Route B — South Loop', 'MORNING', 'Prahlad Nagar Sector 2', 'Sunrise Public School', 23.0105, 72.5060, 23.0365, 72.5450,
        '[{"lat":23.0120,"lng":72.5105},{"lat":23.0250,"lng":72.5280}]'::jsonb, $8, $10, '07:25'),
       ($4, $5, $6, 'Afternoon Van Route B — Activity Return', 'AFTERNOON', 'Sunrise Public School', 'Prahlad Nagar & Shivalik', 23.0365, 72.5450, 23.0105, 72.5060,
        '[{"lat":23.0372,"lng":72.5175},{"lat":23.0120,"lng":72.5105}]'::jsonb, $8, $10, '14:30')`,
      [
        IDS.routeMorningA,
        IDS.routeAfternoonA,
        IDS.routeMorningB,
        IDS.routeAfternoonB,
        IDS.school,
        IDS.vendor,
        IDS.vehicle1,
        IDS.vehicle2,
        IDS.driver1,
        IDS.driver2,
      ],
    );

    // 10. Ordered Route Stops with configurable 50-100m geofence radii
    await db.query(
      `INSERT INTO route_stops (id, route_id, school_id, vendor_id, student_id, stop_name, stop_order, latitude, longitude, geofence_radius_m, expected_arrival_time)
       VALUES
       ($1, $11, $15, $16, $17, 'Bodakdev Cross Road Gate (Aarav)', 1, 23.0398, 72.5126, 75, '07:22'),
       ($2, $11, $15, $16, $18, 'Bodakdev Cross Road Gate (Diya)', 2, 23.0398, 72.5126, 75, '07:23'),
       ($3, $11, $15, $16, $19, 'Vastrapur Lake North Gate', 3, 23.0389, 72.5290, 80, '07:32'),
       ($4, $11, $15, $16, $20, 'IIM Road Junction Bus Bay', 4, 23.0342, 72.5364, 75, '07:40'),

       ($5, $12, $15, $16, $20, 'IIM Road Junction Drop', 1, 23.0342, 72.5364, 75, '13:55'),
       ($6, $12, $15, $16, $19, 'Vastrapur Lake North Drop', 2, 23.0389, 72.5290, 80, '14:04'),
       ($7, $12, $15, $16, $17, 'Bodakdev Cross Road Drop', 3, 23.0398, 72.5126, 75, '14:15'),

       ($8, $13, $15, $16, $21, 'Prahlad Nagar Garden Stop', 1, 23.0120, 72.5105, 85, '07:35'),

       ($9, $14, $15, $16, $18, 'Shivalik Enclave Main Gate (Diya)', 1, 23.0372, 72.5175, 75, '14:42'),
       ($10, $14, $15, $16, $21, 'Prahlad Nagar Garden Drop (Rohan)', 2, 23.0120, 72.5105, 85, '14:58')`,
      [
        IDS.stopMA1,
        IDS.stopMA2,
        IDS.stopMA3,
        IDS.stopMA4,
        IDS.stopAA1,
        IDS.stopAA2,
        IDS.stopAA3,
        IDS.stopMB1,
        IDS.stopAB1,
        IDS.stopAB2,
        IDS.routeMorningA,
        IDS.routeAfternoonA,
        IDS.routeMorningB,
        IDS.routeAfternoonB,
        IDS.school,
        IDS.vendor,
        IDS.studentAarav,
        IDS.studentDiya,
        IDS.studentKabir,
        IDS.studentMeera,
        IDS.studentRohan,
      ],
    );

    // 11. Independent Morning & Afternoon Student Route Assignments
    // Note: Diya takes Bus A in the morning with Aarav, and Van B in the afternoon (proving independent route assignment!)
    await db.query(
      `INSERT INTO student_assignments (student_id, school_id, vendor_id, morning_route_id, afternoon_route_id, morning_stop_id, afternoon_stop_id)
       VALUES
       ($1, $6, $7, $8, $9, $12, $18),
       ($2, $6, $7, $8, $11, $13, $20),
       ($3, $6, $7, $8, $9, $14, $17),
       ($4, $6, $7, $8, $9, $15, $16),
       ($5, $6, $7, $10, $11, $19, $21)`,
      [
        IDS.studentAarav,
        IDS.studentDiya,
        IDS.studentKabir,
        IDS.studentMeera,
        IDS.studentRohan,
        IDS.school,
        IDS.vendor,
        IDS.routeMorningA,
        IDS.routeAfternoonA,
        IDS.routeMorningB,
        IDS.routeAfternoonB,
        IDS.stopMA1,
        IDS.stopMA2,
        IDS.stopMA3,
        IDS.stopMA4,
        IDS.stopAA1,
        IDS.stopAA2,
        IDS.stopAA3,
        IDS.stopMB1,
        IDS.stopAB1,
        IDS.stopAB2,
      ],
    );

    // 12. Historical Completed Trips from Yesterday (so Journey History & Reports show real data right away)
    await db.query(
      `INSERT INTO trips (id, school_id, vendor_id, route_id, vehicle_id, driver_id, trip_date, direction, status, started_at, ended_at, current_lat, current_lng)
       VALUES
       ($1, $3, $4, $5, $7, $8, CURRENT_DATE - INTERVAL '1 day', 'MORNING', 'COMPLETED', NOW() - INTERVAL '1 day' + INTERVAL '7 hours 15 minutes', NOW() - INTERVAL '1 day' + INTERVAL '7 hours 52 minutes', 23.0365, 72.5450),
       ($2, $3, $4, $6, $7, $8, CURRENT_DATE - INTERVAL '1 day', 'AFTERNOON', 'COMPLETED', NOW() - INTERVAL '1 day' + INTERVAL '13 hours 45 minutes', NOW() - INTERVAL '1 day' + INTERVAL '14 hours 25 minutes', 23.0398, 72.5126)`,
      [
        IDS.pastTripMorning,
        IDS.pastTripAfternoon,
        IDS.school,
        IDS.vendor,
        IDS.routeMorningA,
        IDS.routeAfternoonA,
        IDS.vehicle1,
        IDS.driver1,
      ],
    );

    // Yesterday's trip students & immutable events for Aarav, Kabir, Meera
    for (const [idx, stId, stopId] of [
      [0, IDS.studentAarav, IDS.stopMA1],
      [1, IDS.studentKabir, IDS.stopMA3],
      [2, IDS.studentMeera, IDS.stopMA4],
    ] as const) {
      const mPickup = `NOW() - INTERVAL '1 day' + INTERVAL '7 hours ${22 + idx * 8} minutes'`;
      const mDrop = `NOW() - INTERVAL '1 day' + INTERVAL '7 hours 50 minutes'`;
      const aPickup = `NOW() - INTERVAL '1 day' + INTERVAL '13 hours 47 minutes'`;
      const aDrop = `NOW() - INTERVAL '1 day' + INTERVAL '14 hours ${5 + idx * 6} minutes'`;

      await db.query(
        `INSERT INTO trip_students (trip_id, student_id, school_id, vendor_id, stop_id, current_status, parent_tracking_active, pickup_at, drop_at)
         VALUES ($1, $2, $3, $4, $5, 'DROPPED_AT_SCHOOL', FALSE, ${mPickup}, ${mDrop})`,
        [IDS.pastTripMorning, stId, IDS.school, IDS.vendor, stopId],
      );
      await db.query(
        `INSERT INTO student_events (school_id, vendor_id, student_id, trip_id, event_type, event_timestamp, driver_id, vehicle_id, latitude, longitude, confirmation_source, sync_status)
         VALUES
         ($1, $2, $3, $4, 'PICKED_UP', ${mPickup}, $5, $6, 23.0398, 72.5126, 'GEOFENCE_AUTO', 'SYNCED'),
         ($1, $2, $3, $4, 'DROPPED_AT_SCHOOL', ${mDrop}, $5, $6, 23.0365, 72.5450, 'MANUAL', 'SYNCED')`,
        [IDS.school, IDS.vendor, stId, IDS.pastTripMorning, IDS.driver1, IDS.vehicle1],
      );

      await db.query(
        `INSERT INTO trip_students (trip_id, student_id, school_id, vendor_id, stop_id, current_status, parent_tracking_active, pickup_at, drop_at)
         VALUES ($1, $2, $3, $4, $5, 'DROPPED_AT_HOME', FALSE, ${aPickup}, ${aDrop})`,
        [IDS.pastTripAfternoon, stId, IDS.school, IDS.vendor, stopId],
      );
      await db.query(
        `INSERT INTO student_events (school_id, vendor_id, student_id, trip_id, event_type, event_timestamp, driver_id, vehicle_id, latitude, longitude, confirmation_source, sync_status)
         VALUES
         ($1, $2, $3, $4, 'PICKED_FROM_SCHOOL', ${aPickup}, $5, $6, 23.0365, 72.5450, 'MANUAL', 'SYNCED'),
         ($1, $2, $3, $4, 'DROPPED_AT_HOME', ${aDrop}, $5, $6, 23.0398, 72.5126, 'MANUAL', 'SYNCED')`,
        [IDS.school, IDS.vendor, stId, IDS.pastTripAfternoon, IDS.driver1, IDS.vehicle1],
      );
    }

    // Seed initial audit log
    await db.query(
      `INSERT INTO audit_logs (school_id, vendor_id, actor_user_id, actor_role, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, $3, 'SUPER_ADMIN', 'PILOT_TENANT_PROVISIONED', 'SCHOOL', $4, '{"stage":"Single-School Pilot"}'::jsonb)`,
      [IDS.school, IDS.vendor, IDS.userSuperAdmin, IDS.school],
    );

    await db.query('COMMIT');
    console.log('[DB] Demo dataset seeded successfully (Sunrise Public School + SafeWheels Fleet Services).');
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    if (ownPool) {
      await db.end();
    }
  }
}

if (require.main === module) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB] Seed failed:', err);
      process.exit(1);
    });
}
