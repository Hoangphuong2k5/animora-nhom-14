/**
 * DTO phân hệ Thông báo (AnimoraDB ver 1.5)
 */
const toNotificationDTO = (entity) => {
  if (!entity) return null;
  const id = Number(entity.notification_id ?? entity.NotificationID ?? entity.id);
  const userId = Number(entity.recipient_user_id ?? entity.UserID ?? entity.user_id);
  const notifType = String(
    entity.notification_type ?? entity.NotificationType ?? entity.type ?? 'SYSTEM'
  );
  const severity = String(entity.severity ?? 'INFO').toUpperCase();
  const title = String(entity.title ?? entity.Title ?? '');
  const content = entity.content ?? entity.MessageContent ?? null;
  const refType = entity.reference_type ?? entity.RelatedEntityType ?? entity.ref_type ?? null;
  const rawRefId = entity.reference_id ?? entity.RelatedEntityID ?? entity.ref_id ?? null;
  const referenceId =
    rawRefId !== null && rawRefId !== undefined && String(rawRefId).trim() !== ''
      ? String(rawRefId).trim()
      : null;
  const legacyRefId =
    referenceId !== null && /^\d+$/.test(referenceId) ? Number(referenceId) : referenceId;
  const isRead = Boolean(entity.is_read ?? entity.IsRead);
  const createdAt = entity.created_at ?? entity.SentAt ?? null;
  const readAt = entity.read_at ?? entity.ReadAt ?? null;

  return Object.freeze({
    id,
    notification_id: id,
    user_id: userId,
    recipient_user_id: userId,
    severity,
    type: notifType,
    notification_type: notifType,
    title,
    content,
    ref_type: refType,
    reference_type: refType,
    ref_id: legacyRefId,
    reference_id: referenceId,
    is_read: isRead,
    created_at: createdAt,
    read_at: readAt,
  });
};

export { toNotificationDTO };
export default { toNotificationDTO };
