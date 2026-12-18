import { EntitySchema } from 'typeorm';

/**
 * Entities phân hệ Thông báo & Nhật ký hệ thống — khớp 100% Animora.sql
 * (`dbo.system_notifications`, `dbo.system_audit_logs`).
 */
const NotificationEntity = new EntitySchema({
  name: 'Notification',
  tableName: 'system_notifications',
  columns: {
    notification_id: { type: 'bigint', primary: true, generated: 'increment' },
    recipient_user_id: { type: 'bigint', nullable: false },
    severity: { type: 'nvarchar', length: 15, default: 'INFO' },
    notification_type: { type: 'nvarchar', length: 60, nullable: false },
    title: { type: 'nvarchar', length: 250, nullable: false },
    content: { type: 'nvarchar', length: 1500, nullable: false },
    reference_type: { type: 'nvarchar', length: 50, nullable: true },
    reference_id: { type: 'nvarchar', length: 50, nullable: true },
    is_read: { type: 'bit', default: false },
    read_at: { type: 'datetime2', precision: 0, nullable: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

const AuditLogEntity = new EntitySchema({
  name: 'AuditLog',
  tableName: 'system_audit_logs',
  columns: {
    audit_id: { type: 'bigint', primary: true, generated: 'increment' },
    audit_group: { type: 'nvarchar', length: 30, nullable: false },
    actor_user_id: { type: 'bigint', nullable: true },
    actor_role_code: { type: 'nvarchar', length: 10, nullable: true },
    action_code: { type: 'nvarchar', length: 100, nullable: false },
    entity_name: { type: 'nvarchar', length: 100, nullable: false },
    entity_id: { type: 'nvarchar', length: 50, nullable: true },
    old_values_json: { type: 'nvarchar', length: 'MAX', nullable: true },
    new_values_json: { type: 'nvarchar', length: 'MAX', nullable: true },
    reason: { type: 'nvarchar', length: 500, nullable: true },
    ip_address: { type: 'nvarchar', length: 50, nullable: true },
    created_at: { type: 'datetime2', precision: 0, createDate: true },
  },
});

// Keep named export alias for legacy data-source imports
const NotificationTemplateEntity = NotificationEntity;

export { NotificationTemplateEntity, NotificationEntity, AuditLogEntity };
export default { NotificationTemplateEntity, NotificationEntity, AuditLogEntity };
