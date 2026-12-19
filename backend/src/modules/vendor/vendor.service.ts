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
import {
  AssignStudentRoutesDto,
  CreateDriverDto,
  CreateRouteDto,
  CreateVehicleDto,
  UpdateVehicleDto,
} from './vendor.dto';

@Injectable()
export class VendorService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  private async resolveVendorContext(
    user: AuthenticatedUser,
    queryVendorId?: string,
  ): Promise<{ vendorId: string; schoolId: string }> {
    const vendorId =
      user.role === 'SUPER_ADMIN' && queryVendorId ? queryVendorId : user.vendorId;
    if (!vendorId) {
      throw new ForbiddenException('Vendor context required');
    }
    const res = await this.db.query(`SELECT id, school_id FROM vendors WHERE id = $1`, [
      vendorId,
    ]);
    if (res.rowCount === 0) {
      throw new NotFoundException('Vendor not found');
    }
    return { vendorId: res.rows[0].id, schoolId: res.rows[0].school_id };
  }

  async getFleetDashboard(user: AuthenticatedUser, queryVendorId?: string) {
    const { vendorId, schoolId } = await this.resolveVendorContext(
      user,
      queryVendorId,
    );

    const vendorRes = await this.db.query(
      `SELECT v.*, s.name AS school_name, s.latitude AS school_lat, s.longitude AS school_lng
       FROM vendors v JOIN schools s ON s.id = v.school_id WHERE v.id = $1`,
      [vendorId],
    );

    const vehiclesRes = await this.db.query(
      `SELECT vh.*, d.full_name AS assigned_driver_name
       FROM vehicles vh
       LEFT JOIN drivers d ON d.id = vh.assigned_driver_id
       WHERE vh.vendor_id = $1
       ORDER BY vh.registration_number ASC`,
      [vendorId],
    );

    const driversRes = await this.db.query(
      `SELECT d.*, vh.registration_number AS assigned_vehicle_reg
       FROM drivers d
       LEFT JOIN vehicles vh ON vh.id = d.assigned_vehicle_id
       WHERE d.vendor_id = $1
       ORDER BY d.full_name ASC`,
      [vendorId],
    );

    const routesRes = await this.db.query(
      `SELECT r.*, vh.registration_number AS vehicle_reg, d.full_name AS driver_name,
              (SELECT json_agg(row_to_json(rs_row) ORDER BY rs_row.stop_order) FROM (
                 SELECT rs.*, st.full_name AS student_name
                 FROM route_stops rs
                 LEFT JOIN students st ON st.id = rs.student_id
                 WHERE rs.route_id = r.id
               ) rs_row) AS stops
       FROM routes r
       LEFT JOIN vehicles vh ON vh.id = r.assigned_vehicle_id
       LEFT JOIN drivers d ON d.id = r.assigned_driver_id
       WHERE r.vendor_id = $1
       ORDER BY CASE WHEN r.direction = 'MORNING' THEN 1 ELSE 2 END, r.name ASC`,
      [vendorId],
    );

    const studentsRes = await this.db.query(
      `SELECT st.*, sa.morning_route_id, sa.afternoon_route_id, sa.morning_stop_id, sa.afternoon_stop_id,
              mr.name AS morning_route_name, ar.name AS afternoon_route_name
       FROM students st
       LEFT JOIN student_assignments sa ON sa.student_id = st.id
       LEFT JOIN routes mr ON mr.id = sa.morning_route_id
       LEFT JOIN routes ar ON ar.id = sa.afternoon_route_id
       WHERE st.school_id = $1 AND st.is_active = TRUE AND st.transport_eligible = TRUE
       ORDER BY st.full_name ASC`,
      [schoolId],
    );

    const tripsRes = await this.db.query(
      `SELECT t.*, r.name AS route_name, vh.registration_number, d.full_name AS driver_name,
              COUNT(ts.id)::int AS total_students,
              COUNT(*) FILTER (WHERE ts.current_status IN ('SCHEDULED','PENDING'))::int AS pending_confirmations
       FROM trips t
       JOIN routes r ON r.id = t.route_id
       JOIN vehicles vh ON vh.id = t.vehicle_id
       JOIN drivers d ON d.id = t.driver_id
       LEFT JOIN trip_students ts ON ts.trip_id = t.id
       WHERE t.vendor_id = $1 AND t.trip_date = CURRENT_DATE
       GROUP BY t.id, r.name, vh.registration_number, d.full_name
       ORDER BY t.created_at DESC`,
      [vendorId],
    );

    const activeVehicles = vehiclesRes.rows.filter(
      (v) => v.availability_status === 'ON_TRIP',
    ).length;
    const completedTrips = tripsRes.rows.filter((t) => t.status === 'COMPLETED').length;
    const pendingStudentConfirmations = tripsRes.rows
      .filter((t) => t.status === 'IN_PROGRESS')
      .reduce((acc, t) => acc + (t.pending_confirmations || 0), 0);
    const totalAssignedStudents = studentsRes.rows.filter(
      (s) => s.morning_route_id || s.afternoon_route_id,
    ).length;

    return {
      vendor: vendorRes.rows[0],
      kpis: {
        totalRegisteredVehicles: vehiclesRes.rowCount || 0,
        totalRegisteredDrivers: driversRes.rowCount || 0,
        totalAssignedStudents,
        totalActiveRoutes: routesRes.rows.filter((r) => r.is_active).length,
        activeVehicles,
        completedTrips,
        pendingStudentConfirmations,
      },
      vehicles: vehiclesRes.rows,
      drivers: driversRes.rows,
      routes: routesRes.rows,
      students: studentsRes.rows,
      trips: tripsRes.rows,
    };
  }

  async createVehicle(user: AuthenticatedUser, dto: CreateVehicleDto) {
    const { vendorId, schoolId } = await this.resolveVendorContext(user);
    const res = await this.db.query(
      `INSERT INTO vehicles
       (school_id, vendor_id, registration_number, category, model, seating_capacity, ownership_type, assigned_driver_id, document_info)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
       RETURNING *`,
      [
        schoolId,
        vendorId,
        dto.registrationNumber,
        dto.category,
        dto.model,
        dto.seatingCapacity,
        dto.ownershipType,
        dto.assignedDriverId ?? null,
        JSON.stringify(dto.documentInfo ?? {}),
      ],
    );
    await this.audit.log({
      schoolId,
      vendorId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'VEHICLE_CREATED',
      entityType: 'VEHICLE',
      entityId: res.rows[0].id,
      metadata: { registrationNumber: dto.registrationNumber },
    });
    return res.rows[0];
  }

  async updateVehicle(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateVehicleDto,
  ) {
    const { vendorId, schoolId } = await this.resolveVendorContext(user);
    const res = await this.db.query(
      `UPDATE vehicles
       SET availability_status = COALESCE($1, availability_status),
           assigned_driver_id = COALESCE($2, assigned_driver_id),
           model = COALESCE($3, model)
       WHERE id = $4 AND vendor_id = $5
       RETURNING *`,
      [
        dto.availabilityStatus ?? null,
        dto.assignedDriverId ?? null,
        dto.model ?? null,
        id,
        vendorId,
      ],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException('Vehicle not found');
    }
    if (dto.assignedDriverId) {
      await this.db.query(
        `UPDATE drivers SET assigned_vehicle_id = $1 WHERE id = $2 AND vendor_id = $3`,
        [id, dto.assignedDriverId, vendorId],
      );
    }
    await this.audit.log({
      schoolId,
      vendorId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'VEHICLE_UPDATED',
      entityType: 'VEHICLE',
      entityId: id,
    });
    return res.rows[0];
  }

  async createDriver(user: AuthenticatedUser, dto: CreateDriverDto) {
    const { vendorId, schoolId } = await this.resolveVendorContext(user);
    const passwordHash = await bcrypt.hash(dto.password || 'Driver@123', 10);

    const created = await this.db.transaction(async (client) => {
      const uRes = await client.query(
        `INSERT INTO users (school_id, vendor_id, email, phone, password_hash, full_name, role)
         VALUES ($1, $2, $3, $4, $5, $6, 'DRIVER')
         RETURNING id`,
        [schoolId, vendorId, dto.email, dto.mobileNumber, passwordHash, dto.fullName],
      );
      const dRes = await client.query(
        `INSERT INTO drivers
         (user_id, school_id, vendor_id, full_name, mobile_number, license_number, license_validity, assigned_vehicle_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8)
         RETURNING *`,
        [
          uRes.rows[0].id,
          schoolId,
          vendorId,
          dto.fullName,
          dto.mobileNumber,
          dto.licenseNumber,
          dto.licenseValidity,
          dto.assignedVehicleId ?? null,
        ],
      );
      const driver = dRes.rows[0];
      if (dto.assignedVehicleId) {
        await client.query(
          `UPDATE vehicles SET assigned_driver_id = $1 WHERE id = $2 AND vendor_id = $3`,
          [driver.id, dto.assignedVehicleId, vendorId],
        );
      }
      return driver;
    });

    await this.audit.log({
      schoolId,
      vendorId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'DRIVER_CREATED',
      entityType: 'DRIVER',
      entityId: created.id,
    });
    return created;
  }

  async createRoute(user: AuthenticatedUser, dto: CreateRouteDto) {
    const { vendorId, schoolId } = await this.resolveVendorContext(user);

    const created = await this.db.transaction(async (client) => {
      const rRes = await client.query(
        `INSERT INTO routes
         (school_id, vendor_id, name, direction, starting_point, destination,
          start_lat, start_lng, dest_lat, dest_lng, assigned_vehicle_id, assigned_driver_id,
          operating_days, scheduled_start_time)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14)
         RETURNING *`,
        [
          schoolId,
          vendorId,
          dto.name,
          dto.direction,
          dto.startingPoint,
          dto.destination,
          dto.startLat,
          dto.startLng,
          dto.destLat,
          dto.destLng,
          dto.assignedVehicleId ?? null,
          dto.assignedDriverId ?? null,
          JSON.stringify(dto.operatingDays ?? ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']),
          dto.scheduledStartTime || (dto.direction === 'MORNING' ? '07:15' : '13:30'),
        ],
      );
      const route = rRes.rows[0];

      if (dto.stops && dto.stops.length > 0) {
        for (const s of dto.stops) {
          await client.query(
            `INSERT INTO route_stops
             (route_id, school_id, vendor_id, student_id, stop_name, stop_order, latitude, longitude, geofence_radius_m, expected_arrival_time)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              route.id,
              schoolId,
              vendorId,
              s.studentId ?? null,
              s.stopName,
              s.stopOrder,
              s.latitude,
              s.longitude,
              s.geofenceRadiusM ?? 75,
              s.expectedArrivalTime,
            ],
          );
        }
      }

      return route;
    });

    await this.audit.log({
      schoolId,
      vendorId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'ROUTE_CREATED',
      entityType: 'ROUTE',
      entityId: created.id,
      metadata: { direction: dto.direction, name: dto.name },
    });

    return created;
  }

  async assignStudentRoutes(user: AuthenticatedUser, dto: AssignStudentRoutesDto) {
    const { vendorId, schoolId } = await this.resolveVendorContext(user);

    const stRes = await this.db.query(
      `SELECT * FROM students WHERE id = $1 AND school_id = $2`,
      [dto.studentId, schoolId],
    );
    if (stRes.rowCount === 0) {
      throw new NotFoundException('Student not found in this school');
    }

    if (dto.morningRouteId) {
      const mr = await this.db.query(
        `SELECT direction FROM routes WHERE id = $1 AND vendor_id = $2`,
        [dto.morningRouteId, vendorId],
      );
      if (mr.rowCount === 0 || mr.rows[0].direction !== 'MORNING') {
        throw new BadRequestException('Invalid morning route selection');
      }
    }
    if (dto.afternoonRouteId) {
      const ar = await this.db.query(
        `SELECT direction FROM routes WHERE id = $1 AND vendor_id = $2`,
        [dto.afternoonRouteId, vendorId],
      );
      if (ar.rowCount === 0 || ar.rows[0].direction !== 'AFTERNOON') {
        throw new BadRequestException('Invalid afternoon route selection');
      }
    }

    const res = await this.db.query(
      `INSERT INTO student_assignments
       (student_id, school_id, vendor_id, morning_route_id, afternoon_route_id, morning_stop_id, afternoon_stop_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (student_id) DO UPDATE
       SET morning_route_id = EXCLUDED.morning_route_id,
           afternoon_route_id = EXCLUDED.afternoon_route_id,
           morning_stop_id = EXCLUDED.morning_stop_id,
           afternoon_stop_id = EXCLUDED.afternoon_stop_id,
           updated_at = NOW()
       RETURNING *`,
      [
        dto.studentId,
        schoolId,
        vendorId,
        dto.morningRouteId ?? null,
        dto.afternoonRouteId ?? null,
        dto.morningStopId ?? null,
        dto.afternoonStopId ?? null,
      ],
    );

    await this.audit.log({
      schoolId,
      vendorId,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'STUDENT_ROUTE_ALLOCATED',
      entityType: 'STUDENT_ASSIGNMENT',
      entityId: res.rows[0].id,
      metadata: { ...dto },
    });

    return res.rows[0];
  }
}
