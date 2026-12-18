import { AppDataSource } from '../config/data-source.js';

export const findAllPublicSettings = async (manager = null) => {
  const runner = manager || AppDataSource;
  return await runner.query(
    `SELECT setting_id, setting_key, setting_value, description, updated_at
     FROM dbo.system_settings
     ORDER BY setting_key ASC`
  );
};

export const findActiveHolidays = async ({ from = null, to = null } = {}, manager = null) => {
  const runner = manager || AppDataSource;
  const fromParam = from && /^\d{4}-\d{2}-\d{2}$/.test(String(from).trim()) ? String(from).trim() : null;
  const toParam = to && /^\d{4}-\d{2}-\d{2}$/.test(String(to).trim()) ? String(to).trim() : null;

  return await runner.query(
    `SELECT holiday_id, holiday_date, holiday_name, note, is_active, created_at
     FROM dbo.clinic_holidays
     WHERE is_active = 1
       AND (@0 IS NULL OR holiday_date >= @0)
       AND (@1 IS NULL OR holiday_date <= @1)
     ORDER BY holiday_date ASC`,
    [fromParam, toParam]
  );
};

export default {
  findAllPublicSettings,
  findActiveHolidays,
};
