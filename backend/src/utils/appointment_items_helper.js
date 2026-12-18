/**
 * Tải danh sách appointment_items theo batch appointment_id (tránh N+1 và tái sử dụng cho LT / NVCS / BS).
 * @param {import('typeorm').EntityManager|import('typeorm').DataSource} mgr
 * @param {Array<number|string>} appointmentIds
 * @returns {Promise<Map<number, Array<Record<string, unknown>>>>}
 */
export async function fetchAppointmentItemsMap(mgr, appointmentIds = []) {
  const uniqueIds = [
    ...new Set(
      (appointmentIds || [])
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    ),
  ];

  const itemsMap = new Map();
  if (uniqueIds.length === 0) return itemsMap;

  const rows =
    (await mgr.query(
      `SELECT ai.appointment_item_id,
              ai.appointment_id,
              ai.sequence_order,
              ai.service_id,
              s.service_code,
              s.service_name,
              s.service_kind,
              s.is_weight_based,
              ai.assigned_staff_user_id,
              u.full_name AS staff_name,
              sp.staff_role,
              ai.is_preferred_staff,
              ai.preferred_staff_surcharge,
              ai.is_preferred_surcharge_waived,
              ai.emergency_discount_amount,
              ai.booked_weight_tier_id,
              ai.base_price_snapshot,
              ai.adjusted_weight_tier_id,
              ai.adjusted_base_price,
              COALESCE(ai.adjusted_base_price, ai.base_price_snapshot) AS effective_base_price,
              ai.line_final_amount,
              CONVERT(VARCHAR(5), ai.item_start_time, 108) AS item_start_time,
              CONVERT(VARCHAR(5), ai.item_end_time, 108) AS item_end_time,
              ai.duration_minutes,
              ai.item_status,
              ai.care_step_stage
       FROM dbo.appointment_items ai
       JOIN dbo.services s ON s.service_id = ai.service_id
       LEFT JOIN dbo.users u ON u.user_id = ai.assigned_staff_user_id
       LEFT JOIN dbo.staff_profiles sp ON sp.user_id = u.user_id
       WHERE ai.appointment_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
       ORDER BY ai.appointment_id ASC, ai.sequence_order ASC`,
      [JSON.stringify(uniqueIds)]
    )) || [];

  for (const row of rows) {
    const aptId = Number(row.appointment_id);
    if (!itemsMap.has(aptId)) itemsMap.set(aptId, []);
    itemsMap.get(aptId).push(row);
  }

  return itemsMap;
}

/**
 * Ghép tên tất cả dịch vụ hiệu lực trong một lịch hẹn theo thứ tự sequence_order.
 * @param {Array<Record<string, unknown>>} items
 * @param {string|null} fallbackName
 * @returns {string|null}
 */
export function joinAppointmentServiceNames(items = [], fallbackName = null) {
  if (!Array.isArray(items) || items.length === 0) return fallbackName;
  const active = items.filter(
    (it) => String(it.item_status || '').toUpperCase() !== 'CANCELLED'
  );
  const source = active.length > 0 ? active : items;
  const names = source.map((it) => it.service_name).filter(Boolean);
  return names.length > 0 ? names.join(' + ') : fallbackName;
}
