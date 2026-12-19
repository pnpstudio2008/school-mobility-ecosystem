import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { DatabaseService } from '../../database/database.service';

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly db: DatabaseService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const rawToken =
        (client.handshake.auth?.token as string | undefined) ||
        (client.handshake.headers?.authorization as string | undefined) ||
        '';
      const token = rawToken.replace(/^Bearer\s+/i, '').trim();
      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload: any = await this.jwtService.verifyAsync(token, {
        secret:
          process.env.JWT_SECRET ||
          'sme-local-dev-secret-key-school-mobility-2026',
      });

      const res = await this.db.query(
        `SELECT u.id, u.role, u.school_id, u.vendor_id, d.id AS driver_id
         FROM users u
         LEFT JOIN drivers d ON d.user_id = u.id
         WHERE u.id = $1 AND u.is_active = TRUE`,
        [payload.sub],
      );
      if (res.rowCount === 0) {
        client.disconnect(true);
        return;
      }

      const user = res.rows[0];
      client.data.user = user;

      if (user.role === 'SCHOOL_ADMIN' && user.school_id) {
        await client.join(`school:${user.school_id}`);
      } else if (user.role === 'VENDOR' && user.vendor_id) {
        await client.join(`vendor:${user.vendor_id}`);
      } else if (user.role === 'DRIVER' && user.driver_id) {
        await client.join(`driver:${user.driver_id}`);
      } else if (user.role === 'PARENT') {
        await client.join(`parent:${user.id}`);
      } else if (user.role === 'SUPER_ADMIN') {
        await client.join('superadmin');
      }

      client.emit('realtime:connected', {
        userId: user.id,
        role: user.role,
        timestamp: new Date().toISOString(),
      });
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Socket disconnected: ${client.id}`);
  }

  emitLocationUpdate(
    schoolId: string,
    vendorId: string,
    activeParentUserIds: string[],
    payload: Record<string, any>,
  ) {
    if (!this.server) return;
    this.server.to(`school:${schoolId}`).emit('tracking:location', payload);
    this.server.to(`vendor:${vendorId}`).emit('tracking:location', payload);
    this.server.to('superadmin').emit('tracking:location', payload);

    // Strict privacy rule: ONLY stream live location to parents whose child is actively onboard
    for (const parentUserId of new Set(activeParentUserIds)) {
      this.server.to(`parent:${parentUserId}`).emit('tracking:location', payload);
    }
  }

  emitTrackingStatusChanged(parentUserIds: string[], payload: Record<string, any>) {
    if (!this.server) return;
    for (const parentUserId of new Set(parentUserIds)) {
      this.server.to(`parent:${parentUserId}`).emit('tracking:status', payload);
    }
  }

  emitTripEvent(
    schoolId: string,
    vendorId: string,
    parentUserIds: string[],
    payload: Record<string, any>,
  ) {
    if (!this.server) return;
    this.server.to(`school:${schoolId}`).emit('trip:event', payload);
    this.server.to(`vendor:${vendorId}`).emit('trip:event', payload);
    this.server.to('superadmin').emit('trip:event', payload);
    for (const parentUserId of new Set(parentUserIds)) {
      this.server.to(`parent:${parentUserId}`).emit('trip:event', payload);
    }
  }

  emitNotification(userId: string, payload: Record<string, any>) {
    if (!this.server) return;
    this.server.to(`parent:${userId}`).emit('notification:new', payload);
    this.server.to(`school:${payload.schoolId}`).emit('notification:new', payload);
  }

  emitEmergency(schoolId: string, vendorId: string | null, payload: Record<string, any>) {
    if (!this.server) return;
    this.server.to(`school:${schoolId}`).emit('emergency:new', payload);
    if (vendorId) {
      this.server.to(`vendor:${vendorId}`).emit('emergency:new', payload);
    }
    this.server.to('superadmin').emit('emergency:new', payload);
  }
}
