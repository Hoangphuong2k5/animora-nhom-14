import cron from 'node-cron';
import { AppDataSource } from '../config/data-source.js';
import managerService from '../services/manager.service.js';
import notificationService from '../services/notification.service.js';
import logger from '../utils/logger.js';
import { runWithTrace } from '../utils/traceContext.js';

/**
 * BR-RST-12: Low Stock & Reorder Suggestion Alert Cron Job (100% AnimoraDB SSOT)
 * - Gọi chung SSOT Engine của Module Gợi ý nhập kho (tính theo system_settings mặc định).
 * - Gửi 01 thông báo tổng hợp duy nhất tới tài khoản QL và AD (chỉ xem), chống spam 24 giờ.
 */
async function scanAndNotifyLowStock() {
  return runWithTrace(async () => {
    if (!AppDataSource.isInitialized) return { alertedCount: 0 };

    const queryRunner = AppDataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const lockRes = await queryRunner.query(`
        DECLARE @res INT;
        EXEC @res = sp_getapplock
          @Resource = 'animora_cron_low_stock_lock',
          @LockMode = 'Exclusive',
          @LockOwner = 'Transaction',
          @LockTimeout = 0;
        SELECT @res AS lock_status;
      `);

      if (!lockRes[0] || Number(lockRes[0].lock_status) < 0) {
        await queryRunner.rollbackTransaction();
        logger.info('LowStockJob skipped: another instance holds the distributed lock');
        return { alertedCount: 0, skipped: true };
      }

      const recipients = await queryRunner.query(`
        SELECT u.user_id AS id, r.role_code
        FROM dbo.users u
        INNER JOIN dbo.roles r ON r.role_id = u.role_id
        WHERE r.role_code IN (N'QL', N'AD')
          AND u.account_status = N'ACTIVE'
      `);

      await queryRunner.commitTransaction();

      const report = await managerService.getInventoryReorderDashboard();
      const reorderItems = (report?.items || []).filter((it) => it.needs_reorder);
      if (reorderItems.length === 0) {
        return { alertedCount: 0, reorderCount: 0 };
      }

      const criticalItems = reorderItems.filter((it) => it.reorder_status === 'CRITICAL');
      const topPreview = reorderItems
        .slice(0, 4)
        .map((it) => `${it.product_name} (tồn ${it.stock_quantity}, nhập +${it.suggested_reorder_qty})`)
        .join('; ');
      const extraSuffix =
        reorderItems.length > 4 ? ` và ${reorderItems.length - 4} mặt hàng khác.` : '.';

      const title = `Gợi ý nhập kho: ${reorderItems.length} sản phẩm cần đặt nhập${
        criticalItems.length > 0 ? ` (${criticalItems.length} dưới tồn sàn)` : ''
      }`;

      let alertedCount = 0;
      for (const recipient of recipients) {
        const alreadySent = await notificationService.hasRecentSystemAlert(
          recipient.id,
          title,
          24
        );
        if (alreadySent) continue;

        const isAdmin = String(recipient.role_code || '').toUpperCase() === 'AD';
        const targetPath = isAdmin
          ? '/admin/shop?tab=products&status=reorder'
          : '/manager/shop?tab=products&status=reorder';
        const content = `${topPreview}${extraSuffix} Truy cập ${targetPath} để ${
          isAdmin ? 'tra cứu chỉ xem' : 'xem diễn giải & gom tạo PO theo NCC'
        }.`;

        await notificationService.sendSystemAlert({
          user_id: recipient.id,
          title,
          content,
          type: 'INVENTORY_REORDER',
          ref_type: 'INVENTORY_REORDER',
          ref_id: targetPath,
        });
        alertedCount += 1;
      }

      logger.info('LowStockJob completed (SSOT)', {
        reorderCount: reorderItems.length,
        criticalCount: criticalItems.length,
        alertedCount,
      });
      return { alertedCount, reorderCount: reorderItems.length, criticalCount: criticalItems.length };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      logger.error('LowStockJob failed', {
        errorName: error.name,
        message: error.message,
        stack: error.stack,
      });
      return { alertedCount: 0, error: error.message };
    } finally {
      await queryRunner.release();
    }
  });
}

function startLowStockJob() {
  return cron.schedule('0 */6 * * *', async () => {
    await scanAndNotifyLowStock();
  });
}

export { scanAndNotifyLowStock, startLowStockJob };
export default { scanAndNotifyLowStock, startLowStockJob };
