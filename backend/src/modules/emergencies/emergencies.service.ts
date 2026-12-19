import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateEmergencyDto, UpdateEmergencyStatusDto } from './emergencies.dto';

@Injectable()
export class EmergenciesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
    private readonly audit: AuditService,
  ) {}

  async create(user: AuthenticatedUser, dto: CreateEmergencyDto) {
    let schoolId = user.schoolId;
    let vendorId = user.vendorId;
    let vehicleId = dto.vehicleId || null;
    let driverId = user.driverId || null;

    if (dto.tripId) {
      const tripRes = await this.db.query(`SELECT * FROM trips WHERE id = $1`, [
        dto.tripId,
      ]);
      if (tripRes.rowCount === 0) {
        throw new NotFoundException('Trip not found');
      }
      const trip = tripRes.rows[0];
      if (user.role === 'DRIVER' && trip.driver_id !== user.driverId) {
        throw new ForbiddenException('Drivers can only report emergencies on their assigned trips');
      }
      if (user.schoolId && trip.school_id !== user.schoolId) {
        throw new ForbiddenException('Cross-school emergency reporting denied');
      }
      schoolId = trip.school_id;
      vendorId = trip.vendor_id;
      vehicleId = vehicleId || trip.vehicle_id;
      driverId = driverId || trip.driver_id;
    }

    if (!schoolId) {
      throw new ForbiddenException('User must belong to a school context');
    }

    const res = await this.db.query(
      `INSERT INTO emergency_logs
       (school_id, vendor_id, trip_id, vehicle_id, driver_id, student_id, reported_by_user_id,
        emergency_type, severity, description, latitude, longitude)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        schoolId,
        vendorId,
        dto.tripId ?? null,
        vehicleId,
        driverId,
        dto.studentId ?? null,
        user.userId,
        dto.emergencyType,
        dto.severity ?? 'HIGH',
        dto.description,
        dto.latitude ?? null,
        dto.longitude ?? null,
      ],
    );
    const created = res.rows[0];

    // Alert school admins & vendor users
    const recipients = await this.db.query(
      `SELECT id FROM users
       WHERE is_active = TRUE
         AND ((school_id = $1 AND role = 'SCHOOL_ADMIN') OR ($2::uuid IS NOT NULL AND vendor_id = $2 AND role = 'VENDOR'))`,
      [schoolId, vendorId],
    );
    for (const r of recipients.rows) {
      await this.notifications.dispatch({
        schoolId,
        vendorId,
        recipientUserId: r.id,
        studentId: dto.studentId ?? null,
        tripId: dto.tripId ?? null,
        eventType: 'EMERGENCY',
        title: `Alert: ${dto.emergencyType.replace(/_/g, ' ')}`,
        message: dto.description,
        includeSmsFallback: dto.severity === 'CRITICAL',
        metadata: { emergencyId: created.id, emergencyType: dto.emergencyType },
      });
    }

    // If vehicle breakdown/SOS on an active trip, notify guardians of onboard students
    if (
      dto.tripId &&
      ['VEHICLE_BREAKDOWN', 'SOS', 'GPS_FAILURE'].includes(dto.emergencyType)
    ) {
      const onboardRes = await this.db.query(
        `SELECT DISTINCT g.user_id, ts.student_id
         FROM trip_students ts
         JOIN student_guardians sg ON sg.student_id = ts.student_id
         JOIN guardians g ON g.id = sg.guardian_id
         WHERE ts.trip_id = $1 AND ts.current_status IN ('SCHEDULED', 'PICKED_UP', 'PICKED_FROM_SCHOOL')`,
        [dto.tripId],
      );
      for (const row of onboardRes.rows) {
        await this.notifications.dispatch({
          schoolId,
          vendorId,
          recipientUserId: row.user_id,
          studentId: row.student_id,
          tripId: dto.tripId,
          eventType: 'EMERGENCY',
          title: 'Transportation Alert',
          message: `${dto.emergencyType.replace(/_/g, ' ')}: ${dto.description}`,
          includeSmsFallback: true,
        });
      }
    }

    this.realtime.emitEmergency(schoolId, vendorId, created);
    await this.audit.log({
      schoolId,
      vendorId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'EMERGENCY_REPORTED',
      entityType: 'EMERGENCY_LOG',
      entityId: created.id,
      metadata: { emergencyType: dto.emergencyType, severity: created.severity },
    });

    return created;
  }

  async list(user: AuthenticatedUser) {
    if (user.role === 'SUPER_ADMIN') {
      const res = await this.db.query(
        `SELECT el.*, s.full_name AS student_name, v.registration_number, d.full_name AS driver_name
         FROM emergency_logs el
         LEFT JOIN students s ON s.id = el.student_id
         LEFT JOIN vehicles v ON v.id = el.vehicle_id
         LEFT JOIN drivers d ON d.id = el.driver_id
         ORDER BY el.created_at DESC LIMIT 100`,
      );
      return res.rows;
    }

    if (user.role === 'DRIVER') {
      const res = await this.db.query(
        `SELECT el.*, s.full_name AS student_name, v.registration_number
         FROM emergency_logs el
         LEFT JOIN students s ON s.id = el.student_id
         LEFT JOIN vehicles v ON v.id = el.vehicle_id
         WHERE el.driver_id = $1
         ORDER BY el.created_at DESC LIMIT 50`,
        [user.driverId],
      );
      return res.rows;
    }

    const res = await this.db.query(
      `SELECT el.*, s.full_name AS student_name, v.registration_number, d.full_name AS driver_name
       FROM emergency_logs el
       LEFT JOIN students s ON s.id = el.student_id
       LEFT JOIN vehicles v ON v.id = el.vehicle_id
       LEFT JOIN drivers d ON d.id = el.driver_id
       WHERE el.school_id = $1
         AND ($2::uuid IS NULL OR el.vendor_id = $2)
       ORDER BY el.created_at DESC LIMIT 100`,
      [user.schoolId, user.role === 'VENDOR' ? user.vendorId : null],
    );
    return res.rows;
  }

  async updateStatus(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateEmergencyStatusDto,
  ) {
    const existing = await this.db.query(
      `SELECT * FROM emergency_logs WHERE id = $1`,
      [id],
    );
    if (existing.rowCount === 0) {
      throw new NotFoundException('Emergency record not found');
    }
    const row = existing.rows[0];
    if (user.role !== 'SUPER_ADMIN' && row.school_id !== user.schoolId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }

    const res = await this.db.query(
      `UPDATE emergency_logs
       SET status = $1,
           resolved_by_user_id = CASE WHEN $1 = 'RESOLVED' THEN $2 ELSE resolved_by_user_id END,
           resolution_notes = COALESCE($3, resolution_notes),
           resolved_at = CASE WHEN $1 = 'RESOLVED' THEN NOW() ELSE resolved_at END
       WHERE id = $4
       RETURNING *`,
      [dto.status, user.userId, dto.resolutionNotes ?? null, id],
    );

    await this.audit.log({
      schoolId: row.school_id,
      vendorId: row.vendor_id,
      actorUserId: user.userId,
      actorRole: user.role,
      action: `EMERGENCY_${dto.status}`,
      entityType: 'EMERGENCY_LOG',
      entityId: id,
    });
    return res.rows[0];
  }
}
