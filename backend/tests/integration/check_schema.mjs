// Author: ToanNgoDev & Animora Team (Group 14)
import sql from 'mssql';
import { env } from '../../src/config/environment.js';

async function checkSchema() {
  const pool = await sql.connect({
    user: env.DB_USER || 'sa',
    password: env.DB_PASSWORD,
    server: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT) || 1433,
    database: env.DB_NAME || 'AnimoraDB',
    options: { encrypt: false, trustServerCertificate: true }
  });

  const tables = ['appointments', 'leave_requests', 'prescriptions', 'prescription_items', 'stock_movements', 'system_audit_logs', 'invoices', 'appointment_payments', 'customers', 'users', 'pets'];
  for (const t of tables) {
    const res = await pool.request().query(`
      SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = '${t}'
      ORDER BY ORDINAL_POSITION
    `);
    console.log('=== ' + t + ' ===');
    console.log(res.recordset.map(r => r.COLUMN_NAME + ' (' + r.DATA_TYPE + ')').join(', '));
  }
  await pool.close();
}
checkSchema().catch(console.error);
