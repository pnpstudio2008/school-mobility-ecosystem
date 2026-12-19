import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class DriverService {
  constructor(private readonly db: DatabaseService) {}

  async getDashboard(user: AuthenticatedUser) {
    if (user.role !== 'DRIVER' || !user.driverId) {
      throw new ForbiddenException('Driver role required');
    }

    const driverRes = await this.db.query(
      `SELECT d.*, s.name AS school_name, s.latitude AS school_lat, s.longitude AS school_lng,
              v.id AS vehicle_id, v.registration_number, v.category AS vehicle_category,
              v.model AS vehicle_model, v.seating_capacity, v.ownership_type, v.availability_status
       FROM drivers d
       JOIN schools s ON s.id = d.school_id
       LEFT JOIN vehicles v ON v.id = d.assigned_vehicle_id
       WHERE d.id = $1`,
      [user.driverId],
    );
    if (driverRes.rowCount === 0) {
      throw new NotFoundException('Driver profile not found');
    }
    const driver = driverRes.rows[0];

    const routesRes = await this.db.query(
      `SELECT r.*,
              (SELECT COUNT(*)::int FROM student_assignments sa
               WHERE (r.direction = 'MORNING' AND sa.morning_route_id = r.id)
                  OR (r.direction = 'AFTERNOON' AND sa.afternoon_route_id = r.id)) AS assigned_student_count,
              (SELECT row_to_json(t_row) FROM (
                SELECT t.id, t.status, t.started_at, t.ended_at, t.trip_date
                FROM trips t
                WHERE t.route_id = r.id AND t.trip_date = CURRENT_DATE
                ORDER BY t.created_at DESC LIMIT 1
              ) t_row) AS today_trip
       FROM routes r
       WHERE r.assigned_driver_id = $1 AND r.is_active = TRUE
       ORDER BY CASE WHEN r.direction = 'MORNING' THEN 1 ELSE 2 END, r.scheduled_start_time ASC`,
      [driver.id],
    );

    const activeTripRes = await this.db.query(
      `SELECT id, route_id, direction, status, started_at
       FROM trips
       WHERE driver_id = $1 AND trip_date = CURRENT_DATE AND status = 'IN_PROGRESS'
       ORDER BY created_at DESC LIMIT 1`,
      [driver.id],
    );

    const morningRoute = routesRes.rows.find((r) => r.direction === 'MORNING') || null;
    const afternoonRoute = routesRes.rows.find((r) => r.direction === 'AFTERNOON') || null;

    return {
      driver,
      morningRoute,
      afternoonRoute,
      routes: routesRes.rows,
      activeTrip: activeTripRes.rows[0] || null,
    };
  }

  async getAssignedRouteStudents(user: AuthenticatedUser, routeId: string) {
    if (user.role !== 'DRIVER' || !user.driverId) {
      throw new ForbiddenException('Driver role required');
    }

    const routeRes = await this.db.query(`SELECT * FROM routes WHERE id = $1`, [
      routeId,
    ]);
    if (routeRes.rowCount === 0) {
      throw new NotFoundException('Route not found');
    }
    const route = routeRes.rows[0];
    if (route.assigned_driver_id !== user.driverId) {
      throw new ForbiddenException('Access denied: route is not assigned to this driver');
    }

    const routeCol =
      route.direction === 'MORNING' ? 'morning_route_id' : 'afternoon_route_id';
    const stopCol =
      route.direction === 'MORNING' ? 'morning_stop_id' : 'afternoon_stop_id';

    const studentsRes = await this.db.query(
      `SELECT st.id, st.admission_number, st.full_name, st.photo_url, st.class_name, st.section,
              st.pickup_address, st.pickup_lat, st.pickup_lng,
              st.drop_address, st.drop_lat, st.drop_lng,
              rs.id AS stop_id, rs.stop_name, rs.stop_order, rs.latitude AS stop_lat,
              rs.longitude AS stop_lng, rs.geofence_radius_m, rs.expected_arrival_time
       FROM student_assignments sa
       JOIN students st ON st.id = sa.student_id
       LEFT JOIN route_stops rs ON rs.id = sa.${stopCol}
       WHERE sa.${routeCol} = $1 AND sa.is_active = TRUE AND st.is_active = TRUE
       ORDER BY COALESCE(rs.stop_order, 999), st.full_name ASC`,
      [routeId],
    );

    return {
      route,
      students: studentsRes.rows,
    };
  }
}
