import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

export interface AuditEntry {
  schoolId?: string | null;
  vendorId?: string | null;
  actorUserId?: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, any>;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  async log(entry: AuditEntry): Promise<void> {
    await this.db.query(
      `INSERT INTO audit_logs
       (school_id, vendor_id, actor_user_id, actor_role, action, entity_type, entity_id, metadata, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
      [
        entry.schoolId ?? null,
        entry.vendorId ?? null,
        entry.actorUserId ?? null,
        entry.actorRole,
        entry.action,
        entry.entityType,
        entry.entityId ?? null,
        JSON.stringify(entry.metadata ?? {}),
        entry.ipAddress ?? null,
      ],
    );
  }
}
