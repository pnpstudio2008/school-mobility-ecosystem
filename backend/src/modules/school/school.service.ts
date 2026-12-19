import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../../common/audit/audit.service';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';
import { CreateStudentDto, UpdateStudentDto } from './school.dto';

@Injectable()
export class SchoolService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  private resolveSchoolId(user: AuthenticatedUser, querySchoolId?: string): string {
    if (user.role === 'SUPER_ADMIN' && querySchoolId) return querySchoolId;
    if (!user.schoolId) {
      throw new ForbiddenException('School context required');
    }
    return user.schoolId;
  }

  async getDashboard(user: AuthenticatedUser, querySchoolId?: string) {
    const schoolId = this.resolveSchoolId(user, querySchoolId);

    const schoolRes = await this.db.query(`SELECT * FROM schools WHERE id = $1`, [
      schoolId,
    ]);
    if (schoolRes.rowCount === 0) {
      throw new NotFoundException('School not found');
    }

    const totalStudentsRes = await this.db.query(
      `SELECT COUNT(*)::int AS cnt FROM students WHERE school_id = $1 AND is_active = TRUE AND transport_eligible = TRUE`,
      [schoolId],
    );
    const totalVehiclesRes = await this.db.query(
      `SELECT COUNT(*) FILTER (WHERE availability_status = 'ON_TRIP')::int AS active_vehicles,
              COUNT(*)::int AS total_vehicles
       FROM vehicles WHERE school_id = $1`,
      [schoolId],
    );
    const totalDriversRes = await this.db.query(
      `SELECT COUNT(*)::int AS cnt FROM drivers WHERE school_id = $1 AND employment_status = 'ACTIVE'`,
      [schoolId],
    );

    const activeTripsRes = await this.db.query(
      `SELECT t.*, r.name AS route_name, r.starting_point, r.destination,
              r.start_lat, r.start_lng, r.dest_lat, r.dest_lng,
              v.registration_number, v.category AS vehicle_category, v.model AS vehicle_model,
              d.full_name AS driver_name, d.mobile_number AS driver_phone,
              (SELECT json_agg(row_to_json(ts_row)) FROM (
                 SELECT ts.student_id, st.full_name AS student_name, st.class_name, st.section,
                        ts.current_status, ts.parent_tracking_active, ts.pickup_at, ts.drop_at,
                        rs.stop_name
                 FROM trip_students ts
                 JOIN students st ON st.id = ts.student_id
                 LEFT JOIN route_stops rs ON rs.id = ts.stop_id
                 WHERE ts.trip_id = t.id
                 ORDER BY COALESCE(rs.stop_order, 999), st.full_name
              ) ts_row) AS students
       FROM trips t
       JOIN routes r ON r.id = t.route_id
       JOIN vehicles v ON v.id = t.vehicle_id
       JOIN drivers d ON d.id = t.driver_id
       WHERE t.school_id = $1 AND t.trip_date = CURRENT_DATE
       ORDER BY CASE WHEN t.status = 'IN_PROGRESS' THEN 0 ELSE 1 END, t.created_at DESC`,
      [schoolId],
    );

    const statusCountsRes = await this.db.query(
      `SELECT ts.current_status, COUNT(*)::int AS cnt
       FROM trip_students ts
       JOIN trips t ON t.id = ts.trip_id
       WHERE t.school_id = $1 AND t.trip_date = CURRENT_DATE
       GROUP BY ts.current_status`,
      [schoolId],
    );

    const counts: Record<string, number> = {};
    for (const r of statusCountsRes.rows) {
      counts[r.current_status] = r.cnt;
    }

    const openAlertsRes = await this.db.query(
      `SELECT el.*, s.full_name AS student_name, v.registration_number, d.full_name AS driver_name
       FROM emergency_logs el
       LEFT JOIN students s ON s.id = el.student_id
       LEFT JOIN vehicles v ON v.id = el.vehicle_id
       LEFT JOIN drivers d ON d.id = el.driver_id
       WHERE el.school_id = $1
       ORDER BY CASE WHEN el.status = 'OPEN' THEN 0 ELSE 1 END, el.created_at DESC
       LIMIT 30`,
      [schoolId],
    );

    const studentMonitoringRes = await this.db.query(
      `SELECT st.id AS student_id, st.admission_number, st.full_name, st.class_name, st.section,
              st.transport_eligible, st.pickup_address, st.drop_address,
              mr.name AS morning_route_name, ar.name AS afternoon_route_name,
              latest_trip.trip_id, latest_trip.direction, latest_trip.current_status,
              latest_trip.parent_tracking_active, latest_trip.pickup_at, latest_trip.drop_at,
              latest_trip.vehicle_reg, latest_trip.driver_name,
              latest_evt.id AS last_event_id, latest_evt.event_type AS last_event_type,
              latest_evt.event_timestamp AS last_event_timestamp, latest_evt.confirmation_source
       FROM students st
       LEFT JOIN student_assignments sa ON sa.student_id = st.id
       LEFT JOIN routes mr ON mr.id = sa.morning_route_id
       LEFT JOIN routes ar ON ar.id = sa.afternoon_route_id
       LEFT JOIN LATERAL (
         SELECT ts.trip_id, t.direction, ts.current_status, ts.parent_tracking_active,
                ts.pickup_at, ts.drop_at, ts.last_event_id,
                v.registration_number AS vehicle_reg, d.full_name AS driver_name
         FROM trip_students ts
         JOIN trips t ON t.id = ts.trip_id
         JOIN vehicles v ON v.id = t.vehicle_id
         JOIN drivers d ON d.id = t.driver_id
         WHERE ts.student_id = st.id AND t.trip_date = CURRENT_DATE
         ORDER BY t.created_at DESC LIMIT 1
       ) latest_trip ON TRUE
       LEFT JOIN student_events latest_evt ON latest_evt.id = latest_trip.last_event_id
       WHERE st.school_id = $1 AND st.is_active = TRUE
       ORDER BY st.class_name, st.section, st.full_name`,
      [schoolId],
    );

    const openCount = openAlertsRes.rows.filter((a) => a.status === 'OPEN').length;
    const inProgressTrips = activeTripsRes.rows.filter(
      (t) => t.status === 'IN_PROGRESS',
    );

    return {
      school: schoolRes.rows[0],
      overview: {
        totalTransportStudents: totalStudentsRes.rows[0].cnt,
        totalActiveVehicles: totalVehiclesRes.rows[0].active_vehicles,
        totalRegisteredVehicles: totalVehiclesRes.rows[0].total_vehicles,
        totalDrivers: totalDriversRes.rows[0].cnt,
        activeTrips: inProgressTrips.length,
        studentsPickedUp: (counts.PICKED_UP || 0) + (counts.PICKED_FROM_SCHOOL || 0),
        studentsAwaitingPickup: (counts.SCHEDULED || 0) + (counts.PENDING || 0),
        selfStudents: counts.SELF || 0,
        absentStudents: counts.NOT_COMING || 0,
        studentsDroppedAtSchool: counts.DROPPED_AT_SCHOOL || 0,
        studentsDroppedAtHome: counts.DROPPED_AT_HOME || 0,
        openEmergencyAlerts: openCount,
      },
      trips: activeTripsRes.rows,
      studentMonitoring: studentMonitoringRes.rows,
      emergencyAlerts: openAlertsRes.rows,
    };
  }

  async listStudents(user: AuthenticatedUser) {
    const schoolId = this.resolveSchoolId(user);
    const res = await this.db.query(
      `SELECT st.*,
              sa.morning_route_id, sa.afternoon_route_id,
              mr.name AS morning_route_name, ar.name AS afternoon_route_name,
              (SELECT json_agg(json_build_object(
                 'guardianId', g.id, 'fullName', g.full_name, 'phone', g.phone,
                 'email', g.email, 'relationship', g.relationship, 'isPrimary', sg.is_primary
               ))
               FROM student_guardians sg JOIN guardians g ON g.id = sg.guardian_id
               WHERE sg.student_id = st.id) AS guardians
       FROM students st
       LEFT JOIN student_assignments sa ON sa.student_id = st.id
       LEFT JOIN routes mr ON mr.id = sa.morning_route_id
       LEFT JOIN routes ar ON ar.id = sa.afternoon_route_id
       WHERE st.school_id = $1
       ORDER BY st.full_name ASC`,
      [schoolId],
    );
    return res.rows;
  }

  async createStudent(user: AuthenticatedUser, dto: CreateStudentDto) {
    const schoolId = this.resolveSchoolId(user);

    let vendorId = dto.vendorId;
    if (!vendorId) {
      const vRes = await this.db.query(
        `SELECT id FROM vendors WHERE school_id = $1 AND is_active = TRUE LIMIT 1`,
        [schoolId],
      );
      if (vRes.rowCount === 0) {
        throw new BadRequestException('No active transport vendor found for this school');
      }
      vendorId = vRes.rows[0].id;
    }

    const created = await this.db.transaction(async (client) => {
      const stRes = await client.query(
        `INSERT INTO students
         (school_id, vendor_id, admission_number, full_name, class_name, section,
          transport_eligible, pickup_address, pickup_lat, pickup_lng, drop_address, drop_lat, drop_lng)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [
          schoolId,
          vendorId,
          dto.admissionNumber,
          dto.fullName,
          dto.className,
          dto.section,
          dto.transportEligible ?? true,
          dto.pickupAddress,
          dto.pickupLat,
          dto.pickupLng,
          dto.dropAddress,
          dto.dropLat,
          dto.dropLng,
        ],
      );
      const student = stRes.rows[0];

      if (dto.guardianEmail && dto.guardianName && dto.guardianPhone) {
        const existingUser = await client.query(
          `SELECT id FROM users WHERE LOWER(email) = LOWER($1) OR phone = $2 LIMIT 1`,
          [dto.guardianEmail, dto.guardianPhone],
        );
        let userId: string;
        if (existingUser.rowCount && existingUser.rowCount > 0) {
          userId = existingUser.rows[0].id;
        } else {
          const passwordHash = await bcrypt.hash('Parent@123', 10);
          const uRes = await client.query(
            `INSERT INTO users (school_id, email, phone, password_hash, full_name, role)
             VALUES ($1, $2, $3, $4, $5, 'PARENT') RETURNING id`,
            [schoolId, dto.guardianEmail, dto.guardianPhone, passwordHash, dto.guardianName],
          );
          userId = uRes.rows[0].id;
        }

        const gRes = await client.query(
          `INSERT INTO guardians (user_id, school_id, full_name, phone, email, relationship, emergency_contact, address)
           VALUES ($1, $2, $3, $4, $5, $6, $4, $7)
           ON CONFLICT (user_id) DO UPDATE SET full_name = EXCLUDED.full_name
           RETURNING id`,
          [
            userId,
            schoolId,
            dto.guardianName,
            dto.guardianPhone,
            dto.guardianEmail,
            dto.guardianRelationship || 'PARENT',
            dto.pickupAddress,
          ],
        );

        await client.query(
          `INSERT INTO student_guardians (student_id, guardian_id, school_id, is_primary, can_view_live_tracking)
           VALUES ($1, $2, $3, TRUE, TRUE)
           ON CONFLICT (student_id, guardian_id) DO NOTHING`,
          [student.id, gRes.rows[0].id, schoolId],
        );
      }

      return student;
    });

    await this.audit.log({
      schoolId,
      vendorId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'STUDENT_CREATED',
      entityType: 'STUDENT',
      entityId: created.id,
      metadata: { admissionNumber: dto.admissionNumber },
    });

    return created;
  }

  async updateStudent(
    user: AuthenticatedUser,
    studentId: string,
    dto: UpdateStudentDto,
  ) {
    const schoolId = this.resolveSchoolId(user);
    const existing = await this.db.query(
      `SELECT * FROM students WHERE id = $1 AND school_id = $2`,
      [studentId, schoolId],
    );
    if (existing.rowCount === 0) {
      throw new NotFoundException('Student not found in this school');
    }

    const res = await this.db.query(
      `UPDATE students
       SET full_name = COALESCE($1, full_name),
           class_name = COALESCE($2, class_name),
           section = COALESCE($3, section),
           transport_eligible = COALESCE($4, transport_eligible),
           pickup_address = COALESCE($5, pickup_address),
           pickup_lat = COALESCE($6, pickup_lat),
           pickup_lng = COALESCE($7, pickup_lng),
           drop_address = COALESCE($8, drop_address),
           drop_lat = COALESCE($9, drop_lat),
           drop_lng = COALESCE($10, drop_lng),
           is_active = COALESCE($11, is_active)
       WHERE id = $12
       RETURNING *`,
      [
        dto.fullName ?? null,
        dto.className ?? null,
        dto.section ?? null,
        dto.transportEligible ?? null,
        dto.pickupAddress ?? null,
        dto.pickupLat ?? null,
        dto.pickupLng ?? null,
        dto.dropAddress ?? null,
        dto.dropLat ?? null,
        dto.dropLng ?? null,
        dto.isActive ?? null,
        studentId,
      ],
    );

    await this.audit.log({
      schoolId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'STUDENT_UPDATED',
      entityType: 'STUDENT',
      entityId: studentId,
    });
    return res.rows[0];
  }

  async getReports(user: AuthenticatedUser, type = 'daily_attendance', date?: string) {
    const schoolId = this.resolveSchoolId(user);
    const targetDate = date || new Date().toISOString().slice(0, 10);

    switch (type) {
      case 'incident': {
        const res = await this.db.query(
          `SELECT el.*, st.full_name AS student_name, v.registration_number, d.full_name AS driver_name
           FROM emergency_logs el
           LEFT JOIN students st ON st.id = el.student_id
           LEFT JOIN vehicles v ON v.id = el.vehicle_id
           LEFT JOIN drivers d ON d.id = el.driver_id
           WHERE el.school_id = $1 AND el.created_at::date = $2::date
           ORDER BY el.created_at DESC`,
          [schoolId, targetDate],
        );
        return { reportType: type, date: targetDate, rows: res.rows };
      }

      case 'route_performance': {
        const res = await this.db.query(
          `SELECT t.id AS trip_id, r.name AS route_name, t.direction, t.status,
                  v.registration_number, d.full_name AS driver_name,
                  t.started_at, t.ended_at, t.route_deviation_detected,
                  COUNT(ts.id)::int AS total_students,
                  COUNT(*) FILTER (WHERE ts.current_status IN ('DROPPED_AT_SCHOOL','DROPPED_AT_HOME'))::int AS completed_drops,
                  COUNT(*) FILTER (WHERE ts.current_status = 'EXCEPTION')::int AS exceptions
           FROM trips t
           JOIN routes r ON r.id = t.route_id
           JOIN vehicles v ON v.id = t.vehicle_id
           JOIN drivers d ON d.id = t.driver_id
           LEFT JOIN trip_students ts ON ts.trip_id = t.id
           WHERE t.school_id = $1 AND t.trip_date = $2::date
           GROUP BY t.id, r.name, v.registration_number, d.full_name
           ORDER BY t.started_at DESC NULLS LAST`,
          [schoolId, targetDate],
        );
        return { reportType: type, date: targetDate, rows: res.rows };
      }

      default: {
        const statusFilterMap: Record<string, string | null> = {
          daily_attendance: null,
          morning_pickup: 'PICKED_UP',
          school_arrival: 'DROPPED_AT_SCHOOL',
          afternoon_pickup: 'PICKED_FROM_SCHOOL',
          home_drop: 'DROPPED_AT_HOME',
          student_absence: 'NOT_COMING',
          self_status: 'SELF',
        };
        const filterStatus = statusFilterMap[type] ?? null;

        const res = await this.db.query(
          `SELECT se.id AS event_id, se.event_type, se.event_timestamp, se.confirmation_source, se.sync_status, se.notes,
                  st.admission_number, st.full_name AS student_name, st.class_name, st.section,
                  t.direction, r.name AS route_name, v.registration_number, d.full_name AS driver_name
           FROM student_events se
           JOIN students st ON st.id = se.student_id
           JOIN trips t ON t.id = se.trip_id
           JOIN routes r ON r.id = t.route_id
           LEFT JOIN vehicles v ON v.id = se.vehicle_id
           LEFT JOIN drivers d ON d.id = se.driver_id
           WHERE se.school_id = $1
             AND t.trip_date = $2::date
             AND ($3::text IS NULL OR se.event_type = $3)
           ORDER BY se.event_timestamp DESC`,
          [schoolId, targetDate, filterStatus],
        );
        return { reportType: type, date: targetDate, rows: res.rows };
      }
    }
  }
}
