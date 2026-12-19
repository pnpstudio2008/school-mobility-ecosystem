import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../../common/audit/audit.service';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class SuperAdminService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async getOverview() {
    const schoolsRes = await this.db.query(
      `SELECT s.*,
              (SELECT COUNT(*)::int FROM students st WHERE st.school_id = s.id) AS student_count,
              (SELECT COUNT(*)::int FROM vendors v WHERE v.school_id = s.id) AS vendor_count
       FROM schools s ORDER BY s.created_at DESC`,
    );
    const vendorsRes = await this.db.query(
      `SELECT v.*, s.name AS school_name,
              (SELECT COUNT(*)::int FROM vehicles vh WHERE vh.vendor_id = v.id) AS vehicle_count,
              (SELECT COUNT(*)::int FROM drivers d WHERE d.vendor_id = v.id) AS driver_count
       FROM vendors v JOIN schools s ON s.id = v.school_id
       ORDER BY v.created_at DESC`,
    );
    const auditRes = await this.db.query(
      `SELECT al.*, u.full_name AS actor_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id
       ORDER BY al.created_at DESC LIMIT 80`,
    );
    const activeTripsRes = await this.db.query(
      `SELECT COUNT(*)::int AS active_trips FROM trips WHERE status = 'IN_PROGRESS'`,
    );
    const usersCountRes = await this.db.query(
      `SELECT role, COUNT(*)::int AS cnt FROM users GROUP BY role`,
    );

    return {
      metrics: {
        totalSchools: schoolsRes.rowCount || 0,
        totalVendors: vendorsRes.rowCount || 0,
        activeTrips: activeTripsRes.rows[0].active_trips,
        usersByRole: usersCountRes.rows,
      },
      schools: schoolsRes.rows,
      vendors: vendorsRes.rows,
      auditLogs: auditRes.rows,
    };
  }

  async createSchool(user: AuthenticatedUser, body: any) {
    const res = await this.db.query(
      `INSERT INTO schools (name, code, address, city, state, latitude, longitude, contact_email, contact_phone, subscription_tier)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        body.name,
        body.code,
        body.address,
        body.city,
        body.state,
        body.latitude,
        body.longitude,
        body.contactEmail,
        body.contactPhone,
        body.subscriptionTier || 'PILOT_SINGLE_SCHOOL',
      ],
    );
    await this.audit.log({
      schoolId: res.rows[0].id,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'SCHOOL_ONBOARDED',
      entityType: 'SCHOOL',
      entityId: res.rows[0].id,
    });
    return res.rows[0];
  }

  async createVendor(user: AuthenticatedUser, body: any) {
    const res = await this.db.query(
      `INSERT INTO vendors (school_id, name, code, contact_name, contact_email, contact_phone, address)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        body.schoolId,
        body.name,
        body.code,
        body.contactName,
        body.contactEmail,
        body.contactPhone,
        body.address,
      ],
    );
    await this.audit.log({
      schoolId: body.schoolId,
      vendorId: res.rows[0].id,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'VENDOR_ONBOARDED',
      entityType: 'VENDOR',
      entityId: res.rows[0].id,
    });
    return res.rows[0];
  }

  async provisionUser(user: AuthenticatedUser, body: any) {
    const hash = await bcrypt.hash(body.password || 'Welcome@123', 10);
    const res = await this.db.query(
      `INSERT INTO users (school_id, vendor_id, email, phone, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, email, phone, full_name, role, school_id, vendor_id, is_active`,
      [
        body.schoolId || null,
        body.vendorId || null,
        body.email,
        body.phone,
        hash,
        body.fullName,
        body.role,
      ],
    );
    await this.audit.log({
      schoolId: body.schoolId || null,
      vendorId: body.vendorId || null,
      actorUserId: user.userId,
      actorRole: user.role,
      action: 'USER_PROVISIONED',
      entityType: 'USER',
      entityId: res.rows[0].id,
      metadata: { role: body.role },
    });
    return res.rows[0];
  }
}
