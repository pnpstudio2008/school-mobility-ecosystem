import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedUser } from '../types/auth.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly db: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers?.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization Bearer token');
    }

    const token = authHeader.slice(7).trim();
    let payload: any;
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: process.env.JWT_SECRET || 'sme-local-dev-secret-key-school-mobility-2026',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }

    const res = await this.db.query(
      `SELECT u.id, u.email, u.phone, u.full_name, u.role, u.school_id, u.vendor_id, u.is_active,
              d.id AS driver_id, g.id AS guardian_id
       FROM users u
       LEFT JOIN drivers d ON d.user_id = u.id
       LEFT JOIN guardians g ON g.user_id = u.id
       WHERE u.id = $1`,
      [payload.sub],
    );

    if (res.rowCount === 0 || !res.rows[0].is_active) {
      throw new UnauthorizedException('Account not found or inactive');
    }

    const row = res.rows[0];
    const user: AuthenticatedUser = {
      userId: row.id,
      email: row.email,
      phone: row.phone,
      fullName: row.full_name,
      role: row.role,
      schoolId: row.school_id,
      vendorId: row.vendor_id,
      driverId: row.driver_id || null,
      guardianId: row.guardian_id || null,
    };

    request.user = user;
    return true;
  }
}
