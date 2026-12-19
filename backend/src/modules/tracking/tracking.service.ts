import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService, haversineMeters } from '../../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { RecordLocationDto } from './tracking.dto';

@Injectable()
export class TrackingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
  ) {}

  async recordLocation(user: AuthenticatedUser, dto: RecordLocationDto) {
    if (user.role !== 'DRIVER' || !user.driverId) {
      throw new ForbiddenException('Only authenticated drivers can publish GPS telemetry');
    }

    const tripRes = await this.db.query(
      `SELECT t.*, r.start_lat, r.start_lng, r.dest_lat, r.dest_lng, r.waypoints,
              v.registration_number
       FROM trips t
       JOIN routes r ON r.id = t.route_id
       JOIN vehicles v ON v.id = t.vehicle_id
       WHERE t.id = $1`,
      [dto.tripId],
    );

    if (tripRes.rowCount === 0) {
      throw new NotFoundException('Trip not found');
    }
    const trip = tripRes.rows[0];
    if (trip.driver_id !== user.driverId) {
      throw new ForbiddenException('Driver cannot publish telemetry for another driver trip');
    }
    if (trip.status !== 'IN_PROGRESS') {
      throw new BadRequestException(`Cannot record GPS for trip with status ${trip.status}`);
    }

    const recordedAt = dto.recordedAt ? new Date(dto.recordedAt) : new Date();
    const staleThresholdSec = Number(process.env.STALE_GPS_THRESHOLD_SEC || 60);
    const deviationThresholdM = Number(process.env.ROUTE_DEVIATION_THRESHOLD_M || 450);

    const isStale = Date.now() - recordedAt.getTime() > staleThresholdSec * 1000;
    const accuracyM = dto.accuracyM ?? 10;
    const speedKmh = dto.speedKmh ?? 24;
    const heading = dto.heading ?? 0;

    // Fetch stops on route to check geofences, next stop ETA, and route corridor
    const tripStudentsRes = await this.db.query(
      `SELECT ts.id AS trip_student_id, ts.student_id, ts.current_status, ts.parent_tracking_active,
              st.full_name AS student_name, st.class_name, st.section, st.photo_url,
              st.pickup_address, st.drop_address,
              rs.id AS stop_id, rs.stop_name, rs.stop_order, rs.latitude AS stop_lat,
              rs.longitude AS stop_lng, rs.geofence_radius_m, rs.expected_arrival_time
       FROM trip_students ts
       JOIN students st ON st.id = ts.student_id
       LEFT JOIN route_stops rs ON rs.id = ts.stop_id
       WHERE ts.trip_id = $1
       ORDER BY COALESCE(rs.stop_order, 999) ASC`,
      [trip.id],
    );

    const corridorPoints: Array<{ lat: number; lng: number }> = [
      { lat: trip.start_lat, lng: trip.start_lng },
      { lat: trip.dest_lat, lng: trip.dest_lng },
    ];
    if (Array.isArray(trip.waypoints)) {
      for (const wp of trip.waypoints) {
        if (typeof wp?.lat === 'number' && typeof wp?.lng === 'number') {
          corridorPoints.push({ lat: wp.lat, lng: wp.lng });
        }
      }
    }
    for (const row of tripStudentsRes.rows) {
      if (row.stop_lat != null && row.stop_lng != null) {
        corridorPoints.push({ lat: row.stop_lat, lng: row.stop_lng });
      }
    }

    let minDistanceToRouteM = Number.POSITIVE_INFINITY;
    for (const pt of corridorPoints) {
      const d = haversineMeters(dto.latitude, dto.longitude, pt.lat, pt.lng);
      if (d < minDistanceToRouteM) minDistanceToRouteM = d;
    }
    const routeDeviation = minDistanceToRouteM > deviationThresholdM;

    await this.db.query(
      `INSERT INTO gps_logs
       (school_id, vendor_id, trip_id, vehicle_id, driver_id, latitude, longitude,
        speed_kmh, heading, accuracy_m, is_stale, route_deviation, recorded_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        trip.school_id,
        trip.vendor_id,
        trip.id,
        trip.vehicle_id,
        trip.driver_id,
        dto.latitude,
        dto.longitude,
        speedKmh,
        heading,
        accuracyM,
        isStale,
        routeDeviation,
        recordedAt.toISOString(),
      ],
    );

    await this.db.query(
      `UPDATE trips
       SET current_lat = $1, current_lng = $2, current_speed_kmh = $3, current_heading = $4,
           gps_accuracy_m = $5, last_location_at = $6,
           route_deviation_detected = $7
       WHERE id = $8`,
      [
        dto.latitude,
        dto.longitude,
        speedKmh,
        heading,
        accuracyM,
        recordedAt.toISOString(),
        routeDeviation,
        trip.id,
      ],
    );

    if (routeDeviation && !trip.route_deviation_detected) {
      await this.db.query(
        `INSERT INTO emergency_logs
         (school_id, vendor_id, trip_id, vehicle_id, driver_id, reported_by_user_id,
          emergency_type, severity, description, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5, $6, 'ROUTE_DEVIATION', 'HIGH', $7, $8, $9)`,
        [
          trip.school_id,
          trip.vendor_id,
          trip.id,
          trip.vehicle_id,
          trip.driver_id,
          user.userId,
          `Vehicle ${trip.registration_number} deviated ${Math.round(minDistanceToRouteM)}m from assigned route corridor`,
          dto.latitude,
          dto.longitude,
        ],
      );

      const admins = await this.db.query(
        `SELECT id FROM users WHERE school_id = $1 AND role IN ('SCHOOL_ADMIN', 'VENDOR') AND is_active = TRUE`,
        [trip.school_id],
      );
      for (const a of admins.rows) {
        await this.notifications.dispatch({
          schoolId: trip.school_id,
          vendorId: trip.vendor_id,
          recipientUserId: a.id,
          tripId: trip.id,
          eventType: 'ROUTE_DEVIATION',
          title: 'Route Deviation Detected',
          message: `Vehicle ${trip.registration_number} is ${Math.round(minDistanceToRouteM)}m off route.`,
        });
      }
    }

    // Check geofence arrival for pending stops
    const geofenceMatches: any[] = [];
    let nextStop: any = null;
    let minNextStopDist = Number.POSITIVE_INFINITY;

    for (const st of tripStudentsRes.rows) {
      if (st.stop_lat == null || st.stop_lng == null) continue;
      const eligibleForArrival =
        trip.direction === 'MORNING'
          ? st.current_status === 'SCHEDULED' || st.current_status === 'PENDING'
          : st.current_status === 'PICKED_FROM_SCHOOL';
      if (!eligibleForArrival) continue;

      const dist = haversineMeters(
        dto.latitude,
        dto.longitude,
        st.stop_lat,
        st.stop_lng,
      );
      const radius = st.geofence_radius_m || 75;
      if (dist <= radius) {
        geofenceMatches.push({
          studentId: st.student_id,
          studentName: st.student_name,
          className: st.class_name,
          section: st.section,
          photoUrl: st.photo_url,
          stopId: st.stop_id,
          stopName: st.stop_name,
          address:
            trip.direction === 'MORNING' ? st.pickup_address : st.drop_address,
          distanceMeters: Math.round(dist),
          geofenceRadiusM: radius,
          expectedAction:
            trip.direction === 'MORNING' ? 'PICKUP_CONFIRMATION' : 'HOME_DROP_CONFIRMATION',
        });
      }
      if (dist < minNextStopDist) {
        minNextStopDist = dist;
        nextStop = {
          stopId: st.stop_id,
          stopName: st.stop_name,
          studentName: st.student_name,
          distanceMeters: Math.round(dist),
          etaMinutes: Math.max(1, Math.round(dist / Math.max((speedKmh * 1000) / 60, 250))),
        };
      }
    }

    // Active parent user IDs (ONLY parents whose child has parent_tracking_active = TRUE)
    const activeParentRes = await this.db.query(
      `SELECT DISTINCT g.user_id
       FROM trip_students ts
       JOIN student_guardians sg ON sg.student_id = ts.student_id
       JOIN guardians g ON g.id = sg.guardian_id
       WHERE ts.trip_id = $1 AND ts.parent_tracking_active = TRUE AND sg.can_view_live_tracking = TRUE`,
      [trip.id],
    );
    const activeParentUserIds = activeParentRes.rows.map((r) => r.user_id);

    const distToDestM = haversineMeters(
      dto.latitude,
      dto.longitude,
      trip.dest_lat,
      trip.dest_lng,
    );
    const etaToDestinationMin = Math.max(
      1,
      Math.round(distToDestM / Math.max((speedKmh * 1000) / 60, 300)),
    );

    const livePayload = {
      tripId: trip.id,
      vehicleId: trip.vehicle_id,
      registrationNumber: trip.registration_number,
      direction: trip.direction,
      latitude: dto.latitude,
      longitude: dto.longitude,
      speedKmh,
      heading,
      accuracyM,
      isStale,
      lowAccuracyWarning: accuracyM > 50,
      routeDeviation,
      etaToDestinationMin,
      nextStop,
      lastLocationAt: recordedAt.toISOString(),
    };

    this.realtime.emitLocationUpdate(
      trip.school_id,
      trip.vendor_id,
      activeParentUserIds,
      livePayload,
    );

    return {
      ...livePayload,
      geofenceMatches,
    };
  }

  async getTripTracking(user: AuthenticatedUser, tripId: string, studentId?: string) {
    const tripRes = await this.db.query(
      `SELECT t.*, r.name AS route_name, r.starting_point, r.destination,
              r.start_lat, r.start_lng, r.dest_lat, r.dest_lng, r.waypoints,
              v.registration_number, v.category AS vehicle_category, v.model AS vehicle_model,
              d.full_name AS driver_name, d.mobile_number AS driver_phone
       FROM trips t
       JOIN routes r ON r.id = t.route_id
       JOIN vehicles v ON v.id = t.vehicle_id
       JOIN drivers d ON d.id = t.driver_id
       WHERE t.id = $1`,
      [tripId],
    );
    if (tripRes.rowCount === 0) {
      throw new NotFoundException('Trip not found');
    }
    const trip = tripRes.rows[0];

    if (user.role === 'PARENT') {
      const childRes = await this.db.query(
        `SELECT ts.student_id, ts.current_status, ts.parent_tracking_active,
                ts.pickup_at, ts.drop_at,
                st.full_name AS student_name, st.class_name, st.section,
                rs.stop_name, rs.latitude AS stop_lat, rs.longitude AS stop_lng, rs.expected_arrival_time
         FROM trip_students ts
         JOIN students st ON st.id = ts.student_id
         JOIN student_guardians sg ON sg.student_id = ts.student_id
         JOIN guardians g ON g.id = sg.guardian_id
         LEFT JOIN route_stops rs ON rs.id = ts.stop_id
         WHERE ts.trip_id = $1 AND g.user_id = $2
           AND ($3::uuid IS NULL OR ts.student_id = $3)`,
        [tripId, user.userId, studentId ?? null],
      );

      if (childRes.rowCount === 0) {
        throw new ForbiddenException('You are not authorized to track this trip');
      }

      const activeChildren = childRes.rows.filter((c) => c.parent_tracking_active);
      const trackingActive =
        trip.status === 'IN_PROGRESS' && activeChildren.length > 0;

      if (!trackingActive) {
        return {
          tripId: trip.id,
          routeName: trip.route_name,
          direction: trip.direction,
          status: trip.status,
          trackingActive: false,
          message:
            'Live GPS tracking is available only after confirmed boarding and ends upon drop-off.',
          vehicle: {
            registrationNumber: trip.registration_number,
            category: trip.vehicle_category,
            model: trip.vehicle_model,
          },
          driver: {
            fullName: trip.driver_name,
            mobileNumber: trip.driver_phone,
          },
          children: childRes.rows,
          vehicleLocation: null,
          etaMinutes: null,
          lastLocationAt: null,
        };
      }

      const distToDestM =
        trip.current_lat != null
          ? haversineMeters(
              trip.current_lat,
              trip.current_lng,
              trip.dest_lat,
              trip.dest_lng,
            )
          : null;
      const speed = trip.current_speed_kmh || 24;
      const etaMinutes =
        distToDestM != null
          ? Math.max(1, Math.round(distToDestM / Math.max((speed * 1000) / 60, 300)))
          : null;

      return {
        tripId: trip.id,
        routeName: trip.route_name,
        direction: trip.direction,
        status: trip.status,
        trackingActive: true,
        vehicle: {
          registrationNumber: trip.registration_number,
          category: trip.vehicle_category,
          model: trip.vehicle_model,
        },
        driver: {
          fullName: trip.driver_name,
          mobileNumber: trip.driver_phone,
        },
        route: {
          startingPoint: trip.starting_point,
          destination: trip.destination,
          startLat: trip.start_lat,
          startLng: trip.start_lng,
          destLat: trip.dest_lat,
          destLng: trip.dest_lng,
          waypoints: trip.waypoints,
        },
        children: childRes.rows,
        vehicleLocation: {
          latitude: trip.current_lat,
          longitude: trip.current_lng,
          speedKmh: trip.current_speed_kmh,
          heading: trip.current_heading,
          accuracyM: trip.gps_accuracy_m,
          routeDeviation: trip.route_deviation_detected,
        },
        etaMinutes,
        lastLocationAt: trip.last_location_at,
      };
    }

    // Tenant & Driver authorization for non-parent viewers
    if (user.role === 'DRIVER' && trip.driver_id !== user.driverId) {
      throw new ForbiddenException('Drivers cannot inspect other drivers telemetry');
    }
    if (user.role === 'VENDOR' && trip.vendor_id !== user.vendorId) {
      throw new ForbiddenException('Cross-vendor tracking access denied');
    }
    if (user.role === 'SCHOOL_ADMIN' && trip.school_id !== user.schoolId) {
      throw new ForbiddenException('Cross-school tracking access denied');
    }

    const logsRes = await this.db.query(
      `SELECT latitude, longitude, speed_kmh, heading, accuracy_m, is_stale, route_deviation, recorded_at
       FROM gps_logs WHERE trip_id = $1 ORDER BY recorded_at DESC LIMIT 60`,
      [tripId],
    );

    const stopsRes = await this.db.query(
      `SELECT * FROM route_stops WHERE route_id = $1 ORDER BY stop_order ASC`,
      [trip.route_id],
    );

    return {
      trip,
      trackingActive: trip.status === 'IN_PROGRESS',
      stops: stopsRes.rows,
      breadcrumbs: logsRes.rows.reverse(),
    };
  }
}
