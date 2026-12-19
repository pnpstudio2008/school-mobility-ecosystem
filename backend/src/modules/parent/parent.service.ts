import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class ParentService {
  constructor(private readonly db: DatabaseService) {}

  async getChildrenDashboard(user: AuthenticatedUser) {
    if (user.role !== 'PARENT' || !user.guardianId) {
      throw new ForbiddenException('Parent/Guardian role required');
    }

    const guardianRes = await this.db.query(
      `SELECT g.*, s.name AS school_name, s.address AS school_address, s.contact_phone AS school_phone
       FROM guardians g
       JOIN schools s ON s.id = g.school_id
       WHERE g.id = $1`,
      [user.guardianId],
    );
    if (guardianRes.rowCount === 0) {
      throw new NotFoundException('Guardian profile not found');
    }

    const childrenRes = await this.db.query(
      `SELECT st.*, sg.is_primary, sg.can_view_live_tracking,
              sc.name AS school_name, sc.address AS school_address, sc.contact_phone AS school_phone,
              sc.latitude AS school_lat, sc.longitude AS school_lng,
              sa.morning_route_id, sa.afternoon_route_id,
              mr.name AS morning_route_name, mr.scheduled_start_time AS morning_start_time,
              mv.registration_number AS morning_vehicle_reg, mv.category AS morning_vehicle_category, mv.model AS morning_vehicle_model,
              md.full_name AS morning_driver_name, md.mobile_number AS morning_driver_phone,
              mrs.stop_name AS morning_stop_name, mrs.expected_arrival_time AS morning_expected_time,
              ar.name AS afternoon_route_name, ar.scheduled_start_time AS afternoon_start_time,
              av.registration_number AS afternoon_vehicle_reg, av.category AS afternoon_vehicle_category, av.model AS afternoon_vehicle_model,
              ad.full_name AS afternoon_driver_name, ad.mobile_number AS afternoon_driver_phone,
              ars.stop_name AS afternoon_stop_name, ars.expected_arrival_time AS afternoon_expected_time
       FROM student_guardians sg
       JOIN students st ON st.id = sg.student_id
       JOIN schools sc ON sc.id = st.school_id
       LEFT JOIN student_assignments sa ON sa.student_id = st.id
       LEFT JOIN routes mr ON mr.id = sa.morning_route_id
       LEFT JOIN vehicles mv ON mv.id = mr.assigned_vehicle_id
       LEFT JOIN drivers md ON md.id = mr.assigned_driver_id
       LEFT JOIN route_stops mrs ON mrs.id = sa.morning_stop_id
       LEFT JOIN routes ar ON ar.id = sa.afternoon_route_id
       LEFT JOIN vehicles av ON av.id = ar.assigned_vehicle_id
       LEFT JOIN drivers ad ON ad.id = ar.assigned_driver_id
       LEFT JOIN route_stops ars ON ars.id = sa.afternoon_stop_id
       WHERE sg.guardian_id = $1 AND st.is_active = TRUE
       ORDER BY st.full_name ASC`,
      [user.guardianId],
    );

    const children: any[] = [];
    for (const child of childrenRes.rows) {
      const todayTripsRes = await this.db.query(
        `SELECT t.id AS trip_id, t.direction, t.status AS trip_status, t.started_at, t.ended_at,
                t.last_location_at, ts.current_status, ts.parent_tracking_active,
                ts.pickup_at, ts.drop_at
         FROM trip_students ts
         JOIN trips t ON t.id = ts.trip_id
         WHERE ts.student_id = $1 AND t.trip_date = CURRENT_DATE
         ORDER BY t.created_at DESC`,
        [child.id],
      );

      const morningTrip =
        todayTripsRes.rows.find((t) => t.direction === 'MORNING') || null;
      const afternoonTrip =
        todayTripsRes.rows.find((t) => t.direction === 'AFTERNOON') || null;

      children.push({
        ...child,
        morningTrip,
        afternoonTrip,
        activeTrackingTripId:
          morningTrip?.parent_tracking_active && morningTrip?.trip_status === 'IN_PROGRESS'
            ? morningTrip.trip_id
            : afternoonTrip?.parent_tracking_active &&
                afternoonTrip?.trip_status === 'IN_PROGRESS'
              ? afternoonTrip.trip_id
              : null,
      });
    }

    return {
      guardian: guardianRes.rows[0],
      children,
    };
  }

  async getJourneyHistory(user: AuthenticatedUser) {
    if (user.role !== 'PARENT' || !user.guardianId) {
      throw new ForbiddenException('Parent/Guardian role required');
    }

    const res = await this.db.query(
      `SELECT t.trip_date::text AS journey_date,
              st.id AS student_id, st.full_name AS student_name, st.class_name, st.section,
              MAX(CASE WHEN t.direction = 'MORNING' THEN ts.current_status END) AS morning_status,
              MAX(CASE WHEN t.direction = 'MORNING' THEN ts.pickup_at END) AS morning_pickup_time,
              MAX(CASE WHEN t.direction = 'MORNING' THEN ts.drop_at END) AS school_arrival_time,
              MAX(CASE WHEN t.direction = 'AFTERNOON' THEN ts.current_status END) AS afternoon_status,
              MAX(CASE WHEN t.direction = 'AFTERNOON' THEN ts.pickup_at END) AS afternoon_pickup_time,
              MAX(CASE WHEN t.direction = 'AFTERNOON' THEN ts.drop_at END) AS home_drop_time
       FROM student_guardians sg
       JOIN students st ON st.id = sg.student_id
       JOIN trip_students ts ON ts.student_id = st.id
       JOIN trips t ON t.id = ts.trip_id
       WHERE sg.guardian_id = $1
       GROUP BY t.trip_date, st.id, st.full_name, st.class_name, st.section
       ORDER BY t.trip_date DESC, st.full_name ASC
       LIMIT 60`,
      [user.guardianId],
    );

    return res.rows;
  }

  async getStudentById(user: AuthenticatedUser, studentId: string) {
    const studentRes = await this.db.query(
      `SELECT st.*, sc.name AS school_name, v.name AS vendor_name,
              sa.morning_route_id, sa.afternoon_route_id,
              mr.name AS morning_route_name, mr.assigned_driver_id AS morning_driver_id,
              ar.name AS afternoon_route_name, ar.assigned_driver_id AS afternoon_driver_id
       FROM students st
       JOIN schools sc ON sc.id = st.school_id
       JOIN vendors v ON v.id = st.vendor_id
       LEFT JOIN student_assignments sa ON sa.student_id = st.id
       LEFT JOIN routes mr ON mr.id = sa.morning_route_id
       LEFT JOIN routes ar ON ar.id = sa.afternoon_route_id
       WHERE st.id = $1`,
      [studentId],
    );
    if (studentRes.rowCount === 0) {
      throw new NotFoundException('Student not found');
    }
    const student = studentRes.rows[0];

    if (user.role === 'PARENT') {
      const link = await this.db.query(
        `SELECT 1 FROM student_guardians WHERE student_id = $1 AND guardian_id = $2`,
        [studentId, user.guardianId],
      );
      if (link.rowCount === 0) {
        throw new ForbiddenException('Guardians can only view their own linked children');
      }
    } else if (user.role === 'DRIVER') {
      if (
        student.morning_driver_id !== user.driverId &&
        student.afternoon_driver_id !== user.driverId
      ) {
        throw new ForbiddenException('Drivers cannot access students not assigned to their routes');
      }
    } else if (user.role === 'SCHOOL_ADMIN' && student.school_id !== user.schoolId) {
      throw new ForbiddenException('Cross-school student access denied');
    } else if (user.role === 'VENDOR' && student.vendor_id !== user.vendorId) {
      throw new ForbiddenException('Cross-vendor student access denied');
    }

    const eventsRes = await this.db.query(
      `SELECT se.*, t.direction, t.trip_date, d.full_name AS driver_name,
              veh.registration_number, au.full_name AS authorized_by_name
       FROM student_events se
       JOIN trips t ON t.id = se.trip_id
       LEFT JOIN drivers d ON d.id = se.driver_id
       LEFT JOIN vehicles veh ON veh.id = se.vehicle_id
       LEFT JOIN users au ON au.id = se.authorized_by_user_id
       WHERE se.student_id = $1
       ORDER BY se.event_timestamp DESC
       LIMIT 100`,
      [studentId],
    );

    const guardiansRes = await this.db.query(
      `SELECT g.id, g.full_name, g.phone, g.email, g.relationship, sg.is_primary
       FROM student_guardians sg
       JOIN guardians g ON g.id = sg.guardian_id
       WHERE sg.student_id = $1`,
      [studentId],
    );

    return {
      student,
      guardians: guardiansRes.rows,
      events: eventsRes.rows,
    };
  }
}
