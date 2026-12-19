import { Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../../common/types/auth.types';
import { DatabaseService } from '../../database/database.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

export interface NotificationDispatchInput {
  schoolId: string;
  vendorId?: string | null;
  recipientUserId: string;
  studentId?: string | null;
  tripId?: string | null;
  eventType: string;
  title: string;
  message: string;
  includeSmsFallback?: boolean;
  metadata?: Record<string, any>;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async dispatch(input: NotificationDispatchInput) {
    const channels: Array<'PUSH' | 'IN_APP' | 'SMS_FALLBACK'> = ['PUSH', 'IN_APP'];
    if (input.includeSmsFallback) {
      channels.push('SMS_FALLBACK');
    }

    const created: any[] = [];
    for (const channel of channels) {
      const deliveryStatus = channel === 'SMS_FALLBACK' ? 'SENT' : 'DELIVERED';
      const res = await this.db.query(
        `INSERT INTO notifications
         (school_id, vendor_id, recipient_user_id, student_id, trip_id, event_type, channel, title, message, delivery_status, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
         RETURNING *`,
        [
          input.schoolId,
          input.vendorId ?? null,
          input.recipientUserId,
          input.studentId ?? null,
          input.tripId ?? null,
          input.eventType,
          channel,
          input.title,
          input.message,
          deliveryStatus,
          JSON.stringify(input.metadata ?? {}),
        ],
      );
      created.push(res.rows[0]);
    }

    const primary = created[0];
    this.realtime.emitNotification(input.recipientUserId, {
      id: primary.id,
      schoolId: input.schoolId,
      studentId: input.studentId ?? null,
      tripId: input.tripId ?? null,
      eventType: input.eventType,
      title: input.title,
      message: input.message,
      createdAt: primary.created_at,
    });

    return created;
  }

  async notifyStudentGuardiansAndSchool(params: {
    schoolId: string;
    vendorId: string;
    studentId: string;
    tripId: string;
    eventType: string;
    title: string;
    message: string;
    includeSmsFallback?: boolean;
    metadata?: Record<string, any>;
  }): Promise<string[]> {
    const guardianUsers = await this.db.query(
      `SELECT g.user_id
       FROM student_guardians sg
       JOIN guardians g ON g.id = sg.guardian_id
       WHERE sg.student_id = $1 AND sg.school_id = $2`,
      [params.studentId, params.schoolId],
    );

    const parentUserIds: string[] = [];
    for (const row of guardianUsers.rows) {
      parentUserIds.push(row.user_id);
      await this.dispatch({
        schoolId: params.schoolId,
        vendorId: params.vendorId,
        recipientUserId: row.user_id,
        studentId: params.studentId,
        tripId: params.tripId,
        eventType: params.eventType,
        title: params.title,
        message: params.message,
        includeSmsFallback: params.includeSmsFallback ?? true,
        metadata: params.metadata,
      });
    }

    const schoolAdmins = await this.db.query(
      `SELECT id FROM users WHERE school_id = $1 AND role = 'SCHOOL_ADMIN' AND is_active = TRUE`,
      [params.schoolId],
    );
    for (const admin of schoolAdmins.rows) {
      await this.dispatch({
        schoolId: params.schoolId,
        vendorId: params.vendorId,
        recipientUserId: admin.id,
        studentId: params.studentId,
        tripId: params.tripId,
        eventType: params.eventType,
        title: params.title,
        message: params.message,
        includeSmsFallback: false,
        metadata: params.metadata,
      });
    }

    return parentUserIds;
  }

  async getMyNotifications(user: AuthenticatedUser) {
    const res = await this.db.query(
      `SELECT n.*, s.full_name AS student_name
       FROM notifications n
       LEFT JOIN students s ON s.id = n.student_id
       WHERE n.recipient_user_id = $1 AND n.channel IN ('IN_APP', 'PUSH')
       ORDER BY n.created_at DESC
       LIMIT 100`,
      [user.userId],
    );
    return res.rows;
  }

  async markAsRead(user: AuthenticatedUser, notificationId: string) {
    const res = await this.db.query(
      `UPDATE notifications
       SET read_at = NOW()
       WHERE id = $1 AND recipient_user_id = $2
       RETURNING *`,
      [notificationId, user.userId],
    );
    return res.rows[0] || null;
  }
}
