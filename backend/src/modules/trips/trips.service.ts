import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  EndTripDto,
  RecordBatchEventsDto,
  RecordStudentEventDto,
  StartTripDto,
} from './trips.dto';

@Injectable()
export class TripsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
    private readonly audit: AuditService,
  ) {}

  async startTrip(user: AuthenticatedUser, dto: StartTripDto) {
    if (user.role !== 'DRIVER' || !user.driverId) {
      throw new ForbiddenException('Only authenticated drivers can start routes');
    }

    const driverRes = await this.db.query(
      `SELECT d.*, v.id AS vehicle_id, v.registration_number, v.availability_status, v.category, v.model
       FROM drivers d
       LEFT JOIN vehicles v ON v.id = d.assigned_vehicle_id
       WHERE d.id = $1`,
      [user.driverId],
    );
    if (driverRes.rowCount === 0) {
      throw new NotFoundException('Driver profile not found');
    }
    const driver = driverRes.rows[0];
    if (driver.employment_status !== 'ACTIVE') {
      throw new ForbiddenException(`Driver employment status is ${driver.employment_status}`);
    }

    const routeRes = await this.db.query(
      `SELECT r.*, s.name AS school_name, s.latitude AS school_lat, s.longitude AS school_lng
       FROM routes r
       JOIN schools s ON s.id = r.school_id
       WHERE r.id = $1`,
      [dto.routeId],
    );
    if (routeRes.rowCount === 0) {
      throw new NotFoundException('Assigned route not found');
    }
    const route = routeRes.rows[0];

    if (route.assigned_driver_id !== driver.id) {
      throw new ForbiddenException('This route is not assigned to the authenticated driver');
    }

    const vehicleId = route.assigned_vehicle_id || driver.assigned_vehicle_id;
    if (!vehicleId) {
      throw new BadRequestException('No vehicle assigned to this driver or route');
    }
    const vehicleRes = await this.db.query(`SELECT * FROM vehicles WHERE id = $1`, [
      vehicleId,
    ]);
    if (vehicleRes.rowCount === 0 || vehicleRes.rows[0].availability_status === 'MAINTENANCE' || vehicleRes.rows[0].availability_status === 'INACTIVE') {
      throw new BadRequestException('Assigned vehicle is unavailable or under maintenance');
    }

    // Resume existing active trip for today if already in progress (idempotent mobile start)
    const existingTripRes = await this.db.query(
      `SELECT * FROM trips
       WHERE route_id = $1 AND driver_id = $2 AND trip_date = CURRENT_DATE AND status = 'IN_PROGRESS'
       ORDER BY created_at DESC LIMIT 1`,
      [route.id, driver.id],
    );

    if (existingTripRes.rowCount && existingTripRes.rowCount > 0) {
      return this.getTripHydration(existingTripRes.rows[0].id);
    }

    const createdTrip = await this.db.transaction(async (client) => {
      const tripInsert = await client.query(
        `INSERT INTO trips
         (school_id, vendor_id, route_id, vehicle_id, driver_id, trip_date, direction, status,
          started_at, current_lat, current_lng, gps_accuracy_m, last_location_at)
         VALUES ($1, $2, $3, $4, $5, CURRENT_DATE, $6, 'IN_PROGRESS', NOW(), $7, $8, $9,
                 CASE WHEN $7::double precision IS NOT NULL THEN NOW() ELSE NULL END)
         RETURNING *`,
        [
          route.school_id,
          route.vendor_id,
          route.id,
          vehicleId,
          driver.id,
          route.direction,
          dto.latitude ?? route.start_lat,
          dto.longitude ?? route.start_lng,
          dto.accuracyM ?? 10,
        ],
      );
      const trip = tripInsert.rows[0];

      await client.query(
        `UPDATE vehicles SET availability_status = 'ON_TRIP' WHERE id = $1`,
        [vehicleId],
      );

      // Load only students explicitly assigned to this morning or afternoon route
      const routeCol =
        route.direction === 'MORNING' ? 'morning_route_id' : 'afternoon_route_id';
      const stopCol =
        route.direction === 'MORNING' ? 'morning_stop_id' : 'afternoon_stop_id';

      const assignedStudents = await client.query(
        `SELECT sa.student_id, sa.${stopCol} AS stop_id
         FROM student_assignments sa
         JOIN students st ON st.id = sa.student_id
         WHERE sa.${routeCol} = $1 AND sa.is_active = TRUE AND st.is_active = TRUE AND st.transport_eligible = TRUE`,
        [route.id],
      );

      for (const st of assignedStudents.rows) {
        const evtRes = await client.query(
          `INSERT INTO student_events
           (school_id, vendor_id, student_id, trip_id, event_type, driver_id, vehicle_id,
            latitude, longitude, confirmation_source, sync_status, notes)
           VALUES ($1, $2, $3, $4, 'SCHEDULED', $5, $6, $7, $8, 'SYSTEM', 'SYNCED', 'Route started')
           RETURNING id`,
          [
            route.school_id,
            route.vendor_id,
            st.student_id,
            trip.id,
            driver.id,
            vehicleId,
            dto.latitude ?? route.start_lat,
            dto.longitude ?? route.start_lng,
          ],
        );

        await client.query(
          `INSERT INTO trip_students
           (trip_id, student_id, school_id, vendor_id, stop_id, current_status, parent_tracking_active, last_event_id)
           VALUES ($1, $2, $3, $4, $5, 'SCHEDULED', FALSE, $6)`,
          [
            trip.id,
            st.student_id,
            route.school_id,
            route.vendor_id,
            st.stop_id || null,
            evtRes.rows[0].id,
          ],
        );
      }

      return trip;
    });

    // Notify parents & school that the route started (without exposing live onboard GPS before pickup!)
    const studentRows = await this.db.query(
      `SELECT ts.student_id, st.full_name
       FROM trip_students ts
       JOIN students st ON st.id = ts.student_id
       WHERE ts.trip_id = $1`,
      [createdTrip.id],
    );
    for (const s of studentRows.rows) {
      await this.notifications.notifyStudentGuardiansAndSchool({
        schoolId: route.school_id,
        vendorId: route.vendor_id,
        studentId: s.student_id,
        tripId: createdTrip.id,
        eventType: 'TRIP_STARTED',
        title: `${route.direction === 'MORNING' ? 'Morning' : 'Afternoon'} Route Started`,
        message: `${driver.full_name} started ${route.name} (${vehicleRes.rows[0].registration_number}). Live tracking activates once ${s.full_name} boards.`,
        includeSmsFallback: false,
      });
    }

    await this.audit.log({
      schoolId: route.school_id,
      vendorId: route.vendor_id,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'TRIP_STARTED',
      entityType: 'TRIP',
      entityId: createdTrip.id,
      metadata: { routeId: route.id, direction: route.direction, vehicleId },
    });

    return this.getTripHydration(createdTrip.id);
  }

  async getTripHydration(tripId: string) {
    const tripRes = await this.db.query(
      `SELECT t.*, r.name AS route_name, r.starting_point, r.destination,
              r.start_lat, r.start_lng, r.dest_lat, r.dest_lng, r.waypoints, r.scheduled_start_time,
              v.registration_number, v.category AS vehicle_category, v.model AS vehicle_model,
              d.full_name AS driver_name, d.mobile_number AS driver_phone,
              s.name AS school_name, s.latitude AS school_lat, s.longitude AS school_lng
       FROM trips t
       JOIN routes r ON r.id = t.route_id
       JOIN vehicles v ON v.id = t.vehicle_id
       JOIN drivers d ON d.id = t.driver_id
       JOIN schools s ON s.id = t.school_id
       WHERE t.id = $1`,
      [tripId],
    );
    if (tripRes.rowCount === 0) {
      throw new NotFoundException('Trip not found');
    }

    const stopsRes = await this.db.query(
      `SELECT * FROM route_stops WHERE route_id = $1 ORDER BY stop_order ASC`,
      [tripRes.rows[0].route_id],
    );

    const studentsRes = await this.db.query(
      `SELECT ts.*, st.full_name, st.admission_number, st.photo_url, st.class_name, st.section,
              st.pickup_address, st.pickup_lat, st.pickup_lng,
              st.drop_address, st.drop_lat, st.drop_lng,
              rs.stop_name, rs.stop_order, rs.latitude AS stop_lat, rs.longitude AS stop_lng,
              rs.geofence_radius_m, rs.expected_arrival_time,
              (SELECT string_agg(g.full_name || ' (' || g.phone || ')', ', ')
               FROM student_guardians sg JOIN guardians g ON g.id = sg.guardian_id
               WHERE sg.student_id = st.id) AS guardian_summary
       FROM trip_students ts
       JOIN students st ON st.id = ts.student_id
       LEFT JOIN route_stops rs ON rs.id = ts.stop_id
       WHERE ts.trip_id = $1
       ORDER BY COALESCE(rs.stop_order, 999), st.full_name ASC`,
      [tripId],
    );

    return {
      trip: tripRes.rows[0],
      stops: stopsRes.rows,
      students: studentsRes.rows,
    };
  }

  async recordStudentEvent(
    user: AuthenticatedUser,
    tripId: string,
    dto: RecordStudentEventDto,
  ) {
    const tripRes = await this.db.query(`SELECT * FROM trips WHERE id = $1`, [tripId]);
    if (tripRes.rowCount === 0) {
      throw new NotFoundException('Trip not found');
    }
    const trip = tripRes.rows[0];

    const isCorrection = dto.eventType === 'CORRECTION';
    if (isCorrection) {
      if (!['SCHOOL_ADMIN', 'VENDOR', 'SUPER_ADMIN'].includes(user.role)) {
        throw new ForbiddenException('Only authorized administrators can record event corrections');
      }
      if (user.role !== 'SUPER_ADMIN' && trip.school_id !== user.schoolId) {
        throw new ForbiddenException('Cross-school correction denied');
      }
      if (!dto.supersedesEventId || !dto.correctedStatus) {
        throw new BadRequestException('CORRECTION requires supersedesEventId and correctedStatus');
      }
    } else {
      if (user.role === 'DRIVER') {
        if (trip.driver_id !== user.driverId) {
          throw new ForbiddenException('Driver is not assigned to this trip');
        }
      } else if (!['SCHOOL_ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
        throw new ForbiddenException('Not authorized to record trip events');
      }
    }

    const tripStudentRes = await this.db.query(
      `SELECT ts.*, st.full_name
       FROM trip_students ts
       JOIN students st ON st.id = ts.student_id
       WHERE ts.trip_id = $1 AND ts.student_id = $2`,
      [tripId, dto.studentId],
    );
    if (tripStudentRes.rowCount === 0) {
      throw new ForbiddenException('Student is not assigned to this trip');
    }
    const tripStudent = tripStudentRes.rows[0];

    const effectiveStatus =
      isCorrection && dto.correctedStatus ? dto.correctedStatus : dto.eventType;
    const eventTs = dto.eventTimestamp ? new Date(dto.eventTimestamp) : new Date();
    const trackingActive =
      effectiveStatus === 'PICKED_UP' || effectiveStatus === 'PICKED_FROM_SCHOOL';
    const isPickup = trackingActive;
    const isDrop =
      effectiveStatus === 'DROPPED_AT_SCHOOL' || effectiveStatus === 'DROPPED_AT_HOME';

    const recordedEvent = await this.db.transaction(async (client) => {
      const evtInsert = await client.query(
        `INSERT INTO student_events
         (school_id, vendor_id, student_id, trip_id, event_type, event_timestamp,
          driver_id, vehicle_id, latitude, longitude, confirmation_source, sync_status,
          supersedes_event_id, authorized_by_user_id, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING *`,
        [
          trip.school_id,
          trip.vendor_id,
          dto.studentId,
          tripId,
          dto.eventType,
          eventTs.toISOString(),
          trip.driver_id,
          trip.vehicle_id,
          dto.latitude ?? trip.current_lat,
          dto.longitude ?? trip.current_lng,
          isCorrection ? 'ADMIN_CORRECTION' : dto.confirmationSource ?? 'MANUAL',
          dto.syncStatus ?? 'SYNCED',
          dto.supersedesEventId ?? null,
          isCorrection ? user.userId : null,
          dto.notes ?? null,
        ],
      );
      const evt = evtInsert.rows[0];

      await client.query(
        `UPDATE trip_students
         SET current_status = $1,
             parent_tracking_active = $2,
             pickup_at = CASE WHEN $3::boolean THEN $4::timestamptz ELSE pickup_at END,
             drop_at = CASE WHEN $5::boolean THEN $4::timestamptz ELSE drop_at END,
             last_event_id = $6,
             updated_at = NOW()
         WHERE id = $7`,
        [
          effectiveStatus,
          trackingActive,
          isPickup,
          eventTs.toISOString(),
          isDrop,
          evt.id,
          tripStudent.id,
        ],
      );

      if (effectiveStatus === 'EXCEPTION') {
        await client.query(
          `INSERT INTO emergency_logs
           (school_id, vendor_id, trip_id, vehicle_id, driver_id, student_id, reported_by_user_id,
            emergency_type, severity, description, latitude, longitude)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'STUDENT_NOT_AT_STOP', 'MEDIUM', $8, $9, $10)`,
          [
            trip.school_id,
            trip.vendor_id,
            tripId,
            trip.vehicle_id,
            trip.driver_id,
            dto.studentId,
            user.userId,
            dto.notes || `Student exception recorded for ${tripStudent.full_name}`,
            dto.latitude ?? trip.current_lat,
            dto.longitude ?? trip.current_lng,
          ],
        );
      }

      return evt;
    });

    const notificationCopy = this.buildEventNotificationCopy(
      effectiveStatus,
      tripStudent.full_name,
      trip.direction,
      isCorrection,
    );
    const parentUserIds = await this.notifications.notifyStudentGuardiansAndSchool({
      schoolId: trip.school_id,
      vendorId: trip.vendor_id,
      studentId: dto.studentId,
      tripId,
      eventType: notificationCopy.eventType,
      title: notificationCopy.title,
      message: notificationCopy.message,
      includeSmsFallback: ['PICKED_UP', 'DROPPED_AT_SCHOOL', 'PICKED_FROM_SCHOOL', 'DROPPED_AT_HOME', 'EXCEPTION'].includes(effectiveStatus),
      metadata: {
        eventId: recordedEvent.id,
        status: effectiveStatus,
        confirmationSource: recordedEvent.confirmation_source,
      },
    });

    this.realtime.emitTripEvent(trip.school_id, trip.vendor_id, parentUserIds, {
      tripId,
      studentId: dto.studentId,
      studentName: tripStudent.full_name,
      status: effectiveStatus,
      parentTrackingActive: trackingActive,
      event: recordedEvent,
    });

    this.realtime.emitTrackingStatusChanged(parentUserIds, {
      tripId,
      studentId: dto.studentId,
      trackingActive,
      status: effectiveStatus,
    });

    await this.audit.log({
      schoolId: trip.school_id,
      vendorId: trip.vendor_id,
      actorUserId: user.userId,
      actorRole: user.role,
      action: isCorrection ? 'STUDENT_EVENT_CORRECTED' : `STUDENT_EVENT_${effectiveStatus}`,
      entityType: 'STUDENT_EVENT',
      entityId: recordedEvent.id,
      metadata: {
        tripId,
        studentId: dto.studentId,
        effectiveStatus,
        confirmationSource: recordedEvent.confirmation_source,
        supersedesEventId: dto.supersedesEventId ?? null,
      },
    });

    return {
      event: recordedEvent,
      currentStatus: effectiveStatus,
      parentTrackingActive: trackingActive,
    };
  }

  async recordBatchEvents(
    user: AuthenticatedUser,
    tripId: string,
    dto: RecordBatchEventsDto,
  ) {
    const results: any[] = [];
    for (const item of dto.events) {
      results.push(
        await this.recordStudentEvent(user, tripId, {
          ...item,
          syncStatus: item.syncStatus ?? 'OFFLINE_SYNCED',
        }),
      );
    }
    return { syncedCount: results.length, results };
  }

  async endTrip(user: AuthenticatedUser, tripId: string, dto: EndTripDto) {
    const tripRes = await this.db.query(`SELECT * FROM trips WHERE id = $1`, [tripId]);
    if (tripRes.rowCount === 0) {
      throw new NotFoundException('Trip not found');
    }
    const trip = tripRes.rows[0];
    if (user.role === 'DRIVER' && trip.driver_id !== user.driverId) {
      throw new ForbiddenException('Drivers can only end their own assigned trips');
    }

    const unresolvedRes = await this.db.query(
      `SELECT ts.student_id, ts.current_status, st.full_name, st.class_name, st.section
       FROM trip_students ts
       JOIN students st ON st.id = ts.student_id
       WHERE ts.trip_id = $1
         AND ts.current_status IN ('SCHEDULED', 'PENDING', 'PICKED_UP', 'PICKED_FROM_SCHOOL')`,
      [tripId],
    );

    if (unresolvedRes.rowCount && unresolvedRes.rowCount > 0 && !dto.forceException) {
      throw new ConflictException({
        code: 'UNRESOLVED_STUDENTS',
        message: 'Cannot complete trip while assigned students have unresolved statuses.',
        unresolvedStudents: unresolvedRes.rows,
      });
    }

    const finalTripStatus =
      unresolvedRes.rowCount && unresolvedRes.rowCount > 0 ? 'EXCEPTION' : 'COMPLETED';

    await this.db.transaction(async (client) => {
      if (finalTripStatus === 'EXCEPTION') {
        for (const u of unresolvedRes.rows) {
          const evtRes = await client.query(
            `INSERT INTO student_events
             (school_id, vendor_id, student_id, trip_id, event_type, driver_id, vehicle_id,
              latitude, longitude, confirmation_source, sync_status, notes)
             VALUES ($1, $2, $3, $4, 'EXCEPTION', $5, $6, $7, $8, 'MANUAL', 'SYNCED', $9)
             RETURNING id`,
            [
              trip.school_id,
              trip.vendor_id,
              u.student_id,
              tripId,
              trip.driver_id,
              trip.vehicle_id,
              dto.latitude ?? trip.current_lat,
              dto.longitude ?? trip.current_lng,
              dto.reason || 'Unresolved student status at trip completion',
            ],
          );

          await client.query(
            `UPDATE trip_students
             SET current_status = 'EXCEPTION', parent_tracking_active = FALSE, last_event_id = $1, updated_at = NOW()
             WHERE trip_id = $2 AND student_id = $3`,
            [evtRes.rows[0].id, tripId, u.student_id],
          );

          await client.query(
            `INSERT INTO emergency_logs
             (school_id, vendor_id, trip_id, vehicle_id, driver_id, student_id, reported_by_user_id,
              emergency_type, severity, description, latitude, longitude)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'UNRESOLVED_STUDENT', 'HIGH', $8, $9, $10)`,
            [
              trip.school_id,
              trip.vendor_id,
              tripId,
              trip.vehicle_id,
              trip.driver_id,
              u.student_id,
              user.userId,
              dto.reason || `${u.full_name} unresolved (${u.current_status}) at route end`,
              dto.latitude ?? trip.current_lat,
              dto.longitude ?? trip.current_lng,
            ],
          );
        }
      }

      await client.query(
        `UPDATE trips
         SET status = $1,
             ended_at = NOW(),
             exception_reason = $2
         WHERE id = $3`,
        [finalTripStatus, dto.reason ?? null, tripId],
      );

      await client.query(
        `UPDATE trip_students SET parent_tracking_active = FALSE WHERE trip_id = $1`,
        [tripId],
      );

      await client.query(
        `UPDATE vehicles SET availability_status = 'AVAILABLE' WHERE id = $1`,
        [trip.vehicle_id],
      );
    });

    const guardians = await this.db.query(
      `SELECT DISTINCT g.user_id, ts.student_id
       FROM trip_students ts
       JOIN student_guardians sg ON sg.student_id = ts.student_id
       JOIN guardians g ON g.id = sg.guardian_id
       WHERE ts.trip_id = $1`,
      [tripId],
    );

    const parentUserIds = guardians.rows.map((r) => r.user_id);
    this.realtime.emitTrackingStatusChanged(parentUserIds, {
      tripId,
      trackingActive: false,
      status: finalTripStatus,
    });

    const schoolAdmins = await this.db.query(
      `SELECT id FROM users WHERE school_id = $1 AND role = 'SCHOOL_ADMIN' AND is_active = TRUE`,
      [trip.school_id],
    );
    for (const admin of schoolAdmins.rows) {
      await this.notifications.dispatch({
        schoolId: trip.school_id,
        vendorId: trip.vendor_id,
        recipientUserId: admin.id,
        tripId,
        eventType: finalTripStatus === 'EXCEPTION' ? 'TRIP_EXCEPTION' : 'TRIP_COMPLETED',
        title:
          finalTripStatus === 'EXCEPTION'
            ? 'Trip Ended With Exception'
            : 'Trip Completed Safely',
        message:
          finalTripStatus === 'EXCEPTION'
            ? dto.reason || 'Trip ended with unresolved student statuses.'
            : 'All assigned students resolved and trip completed.',
      });
    }

    await this.audit.log({
      schoolId: trip.school_id,
      vendorId: trip.vendor_id,
      actorUserId: user.userId,
      actorRole: user.role,
      action: `TRIP_${finalTripStatus}`,
      entityType: 'TRIP',
      entityId: tripId,
      metadata: { reason: dto.reason ?? null },
    });

    return this.getTripHydration(tripId);
  }

  private buildEventNotificationCopy(
    status: string,
    studentName: string,
    direction: string,
    isCorrection: boolean,
  ) {
    const prefix = isCorrection ? '[Admin Correction] ' : '';
    switch (status) {
      case 'PICKED_UP':
        return {
          eventType: 'STUDENT_PICKED_UP',
          title: `${prefix}Student Picked Up`,
          message: `${studentName} boarded the morning transport. Live tracking is now active.`,
        };
      case 'NOT_COMING':
        return {
          eventType: 'STUDENT_NOT_COMING',
          title: `${prefix}Marked Not Coming Today`,
          message: `${studentName} was marked NOT COMING for the ${direction.toLowerCase()} journey.`,
        };
      case 'SELF':
        return {
          eventType: 'STUDENT_SELF',
          title: `${prefix}Travelling With Parent / Guardian (SELF)`,
          message: `${studentName} is marked SELF (travelling independently with parent/guardian).`,
        };
      case 'DROPPED_AT_SCHOOL':
        return {
          eventType: 'STUDENT_DROPPED_AT_SCHOOL',
          title: `${prefix}Reached School Safely`,
          message: `${studentName} was safely dropped at school. Active onboard tracking has ended.`,
        };
      case 'PICKED_FROM_SCHOOL':
        return {
          eventType: 'STUDENT_PICKED_FROM_SCHOOL',
          title: `${prefix}Picked Up From School`,
          message: `${studentName} boarded the afternoon return vehicle. Live tracking is now active.`,
        };
      case 'DROPPED_AT_HOME':
        return {
          eventType: 'STUDENT_DROPPED_AT_HOME',
          title: `${prefix}Dropped At Home`,
          message: `${studentName} was safely dropped at their registered home stop. Live tracking has ended.`,
        };
      case 'EXCEPTION':
        return {
          eventType: 'TRIP_EXCEPTION',
          title: `${prefix}Student Journey Exception`,
          message: `An operational exception was recorded for ${studentName}.`,
        };
      default:
        return {
          eventType: 'TRIP_EVENT',
          title: `${prefix}Journey Status Updated`,
          message: `${studentName} status updated to ${status}.`,
        };
    }
  }
}
