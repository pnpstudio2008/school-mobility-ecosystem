import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class RoutesService {
  constructor(private readonly db: DatabaseService) {}

  async getRouteById(user: AuthenticatedUser, routeId: string) {
    const routeRes = await this.db.query(
      `SELECT r.*,
              v.registration_number, v.category AS vehicle_category, v.model AS vehicle_model,
              d.full_name AS driver_name, d.mobile_number AS driver_phone,
              s.name AS school_name, s.latitude AS school_lat, s.longitude AS school_lng
       FROM routes r
       JOIN schools s ON s.id = r.school_id
       LEFT JOIN vehicles v ON v.id = r.assigned_vehicle_id
       LEFT JOIN drivers d ON d.id = r.assigned_driver_id
       WHERE r.id = $1`,
      [routeId],
    );

    if (routeRes.rowCount === 0) {
      throw new NotFoundException('Route not found');
    }
    const route = routeRes.rows[0];

    if (user.role === 'DRIVER') {
      if (route.assigned_driver_id !== user.driverId) {
        throw new ForbiddenException('Drivers cannot access routes not assigned to them');
      }
    } else if (user.role === 'VENDOR') {
      if (route.vendor_id !== user.vendorId) {
        throw new ForbiddenException('Cross-vendor route access denied');
      }
    } else if (user.role === 'SCHOOL_ADMIN') {
      if (route.school_id !== user.schoolId) {
        throw new ForbiddenException('Cross-school route access denied');
      }
    } else if (user.role === 'PARENT') {
      const linked = await this.db.query(
        `SELECT 1
         FROM student_assignments sa
         JOIN student_guardians sg ON sg.student_id = sa.student_id
         WHERE sg.guardian_id = $1
           AND (sa.morning_route_id = $2 OR sa.afternoon_route_id = $2)
         LIMIT 1`,
        [user.guardianId, routeId],
      );
      if (linked.rowCount === 0) {
        throw new ForbiddenException('Parents can only inspect routes assigned to their children');
      }
    }

    const stopsRes = await this.db.query(
      `SELECT rs.*, st.full_name AS student_name, st.class_name, st.section, st.photo_url
       FROM route_stops rs
       LEFT JOIN students st ON st.id = rs.student_id
       WHERE rs.route_id = $1
       ORDER BY rs.stop_order ASC`,
      [routeId],
    );

    // Parents must not receive personal details of unrelated students on the route
    const sanitizedStops =
      user.role === 'PARENT'
        ? stopsRes.rows.map((stop) => ({
            id: stop.id,
            stopName: stop.stop_name,
            stopOrder: stop.stop_order,
            latitude: stop.latitude,
            longitude: stop.longitude,
            geofenceRadiusM: stop.geofence_radius_m,
            expectedArrivalTime: stop.expected_arrival_time,
          }))
        : stopsRes.rows;

    return {
      ...route,
      stops: sanitizedStops,
    };
  }
}
