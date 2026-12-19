import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../../common/audit/audit.service';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';
import { LoginDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string) {
    const rawIdentifier = (dto.identifier || dto.email || dto.phone || '').trim();
    if (!rawIdentifier) {
      throw new BadRequestException('Email, phone, or identifier is required');
    }

    const res = await this.db.query(
      `SELECT u.id, u.email, u.phone, u.password_hash, u.full_name, u.role,
              u.school_id, u.vendor_id, u.avatar_url, u.is_active,
              s.name AS school_name, v.name AS vendor_name,
              d.id AS driver_id, g.id AS guardian_id
       FROM users u
       LEFT JOIN schools s ON s.id = u.school_id
       LEFT JOIN vendors v ON v.id = u.vendor_id
       LEFT JOIN drivers d ON d.user_id = u.id
       LEFT JOIN guardians g ON g.user_id = u.id
       WHERE LOWER(u.email) = LOWER($1) OR u.phone = $1
       LIMIT 1`,
      [rawIdentifier],
    );

    if (res.rowCount === 0) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const userRow = res.rows[0];
    if (!userRow.is_active) {
      throw new UnauthorizedException('Account is disabled');
    }

    const valid = await bcrypt.compare(dto.password, userRow.password_hash);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.db.query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [
      userRow.id,
    ]);

    const accessToken = await this.jwtService.signAsync(
      {
        sub: userRow.id,
        role: userRow.role,
        schoolId: userRow.school_id,
        vendorId: userRow.vendor_id,
      },
      {
        secret:
          process.env.JWT_SECRET ||
          'sme-local-dev-secret-key-school-mobility-2026',
        expiresIn: '24h',
      },
    );

    await this.audit.log({
      schoolId: userRow.school_id,
      vendorId: userRow.vendor_id,
      actorUserId: userRow.id,
      actorRole: userRow.role,
      action: 'AUTH_LOGIN',
      entityType: 'USER',
      entityId: userRow.id,
      ipAddress: ipAddress || null,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      user: {
        userId: userRow.id,
        email: userRow.email,
        phone: userRow.phone,
        fullName: userRow.full_name,
        role: userRow.role,
        schoolId: userRow.school_id,
        schoolName: userRow.school_name,
        vendorId: userRow.vendor_id,
        vendorName: userRow.vendor_name,
        driverId: userRow.driver_id || null,
        guardianId: userRow.guardian_id || null,
        avatarUrl: userRow.avatar_url || null,
      },
    };
  }

  async getMe(user: AuthenticatedUser) {
    const res = await this.db.query(
      `SELECT u.id, u.email, u.phone, u.full_name, u.role, u.school_id, u.vendor_id,
              u.avatar_url, u.last_login_at,
              s.name AS school_name, v.name AS vendor_name,
              d.id AS driver_id, g.id AS guardian_id
       FROM users u
       LEFT JOIN schools s ON s.id = u.school_id
       LEFT JOIN vendors v ON v.id = u.vendor_id
       LEFT JOIN drivers d ON d.user_id = u.id
       LEFT JOIN guardians g ON g.user_id = u.id
       WHERE u.id = $1`,
      [user.userId],
    );
    const row = res.rows[0];
    return {
      userId: row.id,
      email: row.email,
      phone: row.phone,
      fullName: row.full_name,
      role: row.role,
      schoolId: row.school_id,
      schoolName: row.school_name,
      vendorId: row.vendor_id,
      vendorName: row.vendor_name,
      driverId: row.driver_id || null,
      guardianId: row.guardian_id || null,
      avatarUrl: row.avatar_url || null,
      lastLoginAt: row.last_login_at,
    };
  }
}
