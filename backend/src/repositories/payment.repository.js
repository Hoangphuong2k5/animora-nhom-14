import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import {
  BookingEntity,
  PaymentMethodEntity,
  PaymentEntity,
} from '../entities/booking.entity.js';
import { CustomerProfileEntity, UserEntity } from '../entities/user.entity.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import notificationRepository from './notification.repository.js';
import violationPolicyService from '../services/violation-policy.service.js';

const generateInvoiceCode = () =>
  `INV-${dayjs().format('YYYYMMDD')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/**
 * PaymentRepository ánh xạ với AnimoraDB_Complete_ver1_5_Clean.sql (bao gồm Stored Procedures)
 */
class PaymentRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  getRepo(entity, manager = null) {
    return manager ? manager.getRepository(entity) : this.dataSource.getRepository(entity);
  }

  async resolveCustomerByUserId(userId) {
    const rows = await this.dataSource.query(
      `SELECT c.customer_id, c.customer_id AS CustomerID, c.user_id, c.user_id AS UserID,
              u.full_name, u.full_name AS FullName, u.email, u.phone_number
       FROM dbo.customers c
       JOIN dbo.users u ON u.user_id = c.user_id
       WHERE c.user_id = @0`,
      [Number(userId)]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async findMethodByCode(methodCode) {
    return await this.getRepo(PaymentMethodEntity).findOne({
      where: { MethodCode: methodCode, IsActive: true },
    });
  }

  async findAppointmentById(appointmentId) {
    const rows = await this.dataSource.query(
      `SELECT a.*, c.user_id, u.full_name, u.email, u.phone_number
       FROM dbo.appointments a
       JOIN dbo.customers c ON a.customer_id = c.customer_id
       JOIN dbo.users u ON c.user_id = u.user_id
       WHERE a.appointment_id = @0`,
      [Number(appointmentId)]
    );
    if (rows && rows.length > 0) {
      const apt = rows[0];
      return {
        ...apt,
        AppointmentID: apt.appointment_id,
        CustomerID: apt.customer_id,
        TotalAmount: apt.final_total_amount,
        AppointmentStatus: apt.appointment_status,
        PaymentTiming: apt.payment_timing,
        PaymentStatus: apt.payment_status,
      };
    }
    return await this.getRepo(BookingEntity).findOne({
      where: { AppointmentID: Number(appointmentId) },
    });
  }

  async findAppointmentForPayos(appointmentId) {
    const rows = await this.dataSource.query(
      `SELECT a.appointment_id, a.appointment_code, a.customer_id, a.final_total_amount,
              a.paid_amount, a.weight_adjustment_delta,
              a.appointment_status, a.payment_timing, a.payment_status, a.hold_expires_at,
              c.user_id, u.full_name, u.email, u.phone_number
       FROM dbo.appointments a
       JOIN dbo.customers c ON a.customer_id = c.customer_id
       JOIN dbo.users u ON c.user_id = u.user_id
       WHERE a.appointment_id = @0`,
      [Number(appointmentId)]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async createPayosPaymentRecord({
    appointmentId,
    paymentCode,
    amount,
    orderCode,
    transactionDirection = 'SERVICE_CHARGE',
    reason = null,
  }) {
    const safeDirection =
      String(transactionDirection || '').toUpperCase() === 'WEIGHT_TOPUP'
        ? 'WEIGHT_TOPUP'
        : 'SERVICE_CHARGE';
    const insertSql = `
      INSERT INTO dbo.appointment_payments (
        payment_code, appointment_id, transaction_direction, payment_method,
        amount, payment_tx_status, gateway_transaction_ref, idempotency_key, reason
      )
      VALUES (
        @0, @1, @2, N'PAYOS',
        @3, N'PENDING', @4, @5, @6
      );
      SELECT SCOPE_IDENTITY() AS payment_id;
    `;
    const res = await this.dataSource.query(insertSql, [
      paymentCode,
      Number(appointmentId),
      safeDirection,
      Number(amount),
      String(orderCode),
      `PAYOS-${orderCode}`,
      reason,
    ]);
    return res && res.length > 0 ? Number(res[0].payment_id) : null;
  }

  async markPayosPaymentSuccess({ orderCode, reference, amount }) {
    const orderCodeStr = String(orderCode);
    const refStr = reference ? String(reference) : orderCodeStr;

    const run = async (mgr) => {
      // 1. Tìm tất cả dòng appointment_payments thuộc orderCode này (hỗ trợ cả bill gộp 2 dòng SVC + RX)
      const matchedPayments = await mgr.query(
        `SELECT payment_id, payment_code, appointment_id, prescription_id, transaction_direction,
                amount, payment_tx_status, gateway_transaction_ref, idempotency_key, operator_user_id
         FROM dbo.appointment_payments WITH (UPDLOCK, HOLDLOCK)
         WHERE gateway_transaction_ref IN (@0, CONCAT(@0, N'-RX'), @1, CONCAT(@1, N'-RX'))
            OR payment_code IN (@0, CONCAT(N'PAY-SVC-', @0), CONCAT(N'PAY-RX-', @0))
            OR idempotency_key IN (CONCAT(N'PAYOS-', @0), CONCAT(N'PAYOS-SVC-', @0), CONCAT(N'PAYOS-RX-', @0))
         ORDER BY payment_id ASC`,
        [orderCodeStr, refStr]
      );

      if (matchedPayments && matchedPayments.length > 0) {
        const appointmentId = Number(matchedPayments[0].appointment_id);
        const pendingRows = matchedPayments.filter(
          (row) => String(row.payment_tx_status || '').toUpperCase() === 'PENDING'
        );

        if (pendingRows.length > 0) {
          const isSplitOrder = matchedPayments.length > 1;
          for (const row of pendingRows) {
            const safeGatewayRef =
              isSplitOrder && String(row.transaction_direction || '').toUpperCase() === 'PRESCRIPTION_COUNTER_SALE'
                ? `${refStr}-RX`
                : refStr;
            await mgr.query(
              `UPDATE dbo.appointment_payments
               SET payment_tx_status = N'SUCCESS',
                   paid_at = ISNULL(paid_at, SYSDATETIME()),
                   gateway_transaction_ref = @1
               WHERE payment_id = @0`,
              [Number(row.payment_id), safeGatewayRef]
            );
          }

          const aptRows = await mgr.query(
            `SELECT appointment_id, appointment_code, customer_id, created_by_user_id, appointment_status,
                    payment_timing, payment_status, final_total_amount, paid_amount,
                    voucher_discount_amount, emergency_discount_amount
             FROM dbo.appointments WITH (UPDLOCK, HOLDLOCK)
             WHERE appointment_id = @0`,
            [appointmentId]
          );
          const apt = aptRows?.[0];

          if (apt) {
            const servicePaidDelta = pendingRows
              .filter((r) => ['SERVICE_CHARGE', 'WEIGHT_TOPUP'].includes(String(r.transaction_direction || '').toUpperCase()))
              .reduce((sum, r) => sum + Number(r.amount || 0), 0);

            if (servicePaidDelta > 0) {
              const currentPaid =
                String(apt.payment_status || '').toUpperCase() === 'PAID' && Number(apt.paid_amount || 0) === 0
                  ? Number(apt.final_total_amount || 0)
                  : Number(apt.paid_amount || 0);
              const nextPaid = currentPaid + servicePaidDelta;
              const isFullyPaid = nextPaid >= Number(apt.final_total_amount || 0);

              await mgr.query(
                `UPDATE dbo.appointments
                 SET paid_amount = @1,
                     payment_status = CASE WHEN @2 = 1 THEN N'PAID' ELSE payment_status END,
                     appointment_status = CASE
                       WHEN appointment_status = N'HOLDING' THEN N'CONFIRMED'
                       WHEN @2 = 1
                        AND appointment_status IN (N'CHECKED_IN', N'IN_PROGRESS')
                        AND NOT EXISTS (
                          SELECT 1 FROM dbo.appointment_items ai
                          WHERE ai.appointment_id = @0 AND ai.item_status NOT IN (N'COMPLETED', N'CANCELLED')
                        )
                       THEN N'COMPLETED'
                       ELSE appointment_status
                     END,
                     updated_at = SYSDATETIME()
                 WHERE appointment_id = @0`,
                [appointmentId, nextPaid, isFullyPaid ? 1 : 0]
              );

              if (isFullyPaid) {
                await violationPolicyService.checkAndUnlockPostpaidAfterCompletion({
                  appointmentId,
                  manager: mgr,
                });
                if (String(apt.appointment_status || '').toUpperCase() === 'HOLDING') {
                  await notificationRepository.notifyCustomerSafe(
                    {
                      customerId: Number(apt.customer_id),
                      type: 'BOOKING_PAID_CONFIRMED',
                      title: `Lịch hẹn ${apt.appointment_code} đã thanh toán & xác nhận`,
                      content: 'Cảm ơn bạn đã thanh toán PayOS. Hẹn gặp bạn và bé đúng giờ tại Animora!',
                      refType: 'APPOINTMENT',
                      refId: apt.appointment_code,
                      dedupeByTypeAndRef: true,
                    },
                    mgr
                  );
                }
              }
            }

            // 2. Xử lý các dòng thu đơn thuốc qua PayOS tại quầy: đổi PAID_AT_COUNTER & trừ kho SALE (-)
            const rxRows = pendingRows.filter(
              (r) =>
                String(r.transaction_direction || '').toUpperCase() === 'PRESCRIPTION_COUNTER_SALE' &&
                r.prescription_id
            );
            const fallbackActorId =
              Number(pendingRows.find((r) => r.operator_user_id)?.operator_user_id) ||
              Number(apt.created_by_user_id);

            for (const rxPay of rxRows) {
              const rxId = Number(rxPay.prescription_id);
              const actorId = Number(rxPay.operator_user_id || fallbackActorId);
              const lockedRxRows = await mgr.query(
                `SELECT prescription_id, counter_payment_status
                 FROM dbo.prescriptions WITH (UPDLOCK, HOLDLOCK)
                 WHERE prescription_id = @0`,
                [rxId]
              );
              const lockedRx = lockedRxRows?.[0];
              if (lockedRx && String(lockedRx.counter_payment_status || '').toUpperCase() !== 'PAID_AT_COUNTER') {
                await mgr.query(
                  `UPDATE dbo.prescriptions
                   SET counter_payment_status = N'PAID_AT_COUNTER',
                       counter_paid_at = SYSDATETIME(),
                       counter_paid_by = @1,
                       updated_at = SYSDATETIME()
                   WHERE prescription_id = @0`,
                  [rxId, actorId]
                );

                const rxItems = await mgr.query(
                  `SELECT product_id, quantity
                   FROM dbo.prescription_items
                   WHERE prescription_id = @0
                   ORDER BY product_id ASC`,
                  [rxId]
                );

                for (const item of rxItems || []) {
                  const productId = Number(item.product_id);
                  const qty = Number(item.quantity || 0);
                  const idemKey = `rx-counter-sale:${rxId}:${productId}`;
                  const dupMove = await mgr.query(
                    `SELECT TOP 1 movement_id FROM dbo.stock_movements WHERE idempotency_key = @0`,
                    [idemKey]
                  );
                  if (dupMove && dupMove.length > 0) continue;

                  const prodRows = await mgr.query(
                    `SELECT stock_quantity, product_name
                     FROM dbo.products WITH (UPDLOCK, ROWLOCK)
                     WHERE product_id = @0`,
                    [productId]
                  );
                  const stockBefore = Number(prodRows?.[0]?.stock_quantity || 0);
                  if (stockBefore < qty) {
                    logger.warn('PayOS counter prescription stock shortfall during webhook settlement', {
                      appointmentId,
                      rxId,
                      productId,
                      stockBefore,
                      qty,
                    });
                    continue;
                  }

                  const stockAfter = stockBefore - qty;
                  await mgr.query(
                    `INSERT INTO dbo.stock_movements (
                       product_id, movement_type, quantity_delta, defective_quantity_delta,
                       stock_before, stock_after, appointment_id, reference_type, reference_id,
                       idempotency_key, reason, created_by_user_id, created_at
                     )
                     VALUES (
                       @0, N'SALE', @1, 0,
                       @2, @3, @4, N'PRESCRIPTION_COUNTER', @5,
                       @6, N'Bán thuốc theo đơn qua PayOS VietQR tại quầy', @7, SYSDATETIME()
                     )`,
                    [productId, -qty, stockBefore, stockAfter, appointmentId, rxId, idemKey, actorId]
                  );

                  await mgr.query(
                    `UPDATE dbo.products
                     SET stock_quantity = @1, row_version = row_version + 1, updated_at = SYSDATETIME()
                     WHERE product_id = @0`,
                    [productId, stockAfter]
                  );
                }
              }
            }

            // 3. Nếu là giao dịch tại quầy (có operator_user_id hoặc thu đơn thuốc) -> UPSERT dbo.invoices
            const isCounterTx =
              rxRows.length > 0 || pendingRows.some((r) => Boolean(r.operator_user_id));
            if (isCounterTx && fallbackActorId) {
              const paidRxSumRows = await mgr.query(
                `SELECT ISNULL(SUM(pi.quantity * pi.unit_price_snapshot), 0) AS total_paid_rx
                 FROM dbo.prescriptions pr
                 JOIN dbo.prescription_items pi ON pi.prescription_id = pr.prescription_id
                 WHERE pr.appointment_id = @0 AND pr.counter_payment_status = N'PAID_AT_COUNTER'`,
                [appointmentId]
              );
              const invServiceTotal = Number(apt.final_total_amount || 0);
              const invRxTotal = Number(paidRxSumRows?.[0]?.total_paid_rx || 0);
              const invDiscount =
                Number(apt.voucher_discount_amount || 0) + Number(apt.emergency_discount_amount || 0);
              const invGrandTotal = invServiceTotal + invRxTotal;

              const existingInv = await mgr.query(
                `SELECT TOP 1 invoice_id FROM dbo.invoices WHERE appointment_id = @0`,
                [appointmentId]
              );
              const invNote = `Thanh toán VietQR PayOS tại quầy (Mã GD: ${refStr})`;

              if (existingInv && existingInv.length > 0) {
                await mgr.query(
                  `UPDATE dbo.invoices
                   SET service_total = @1,
                       prescription_total = @2,
                       discount_total = @3,
                       grand_total = @4,
                       issued_by_user_id = @5,
                       issued_at = SYSDATETIME(),
                       notes = @6
                   WHERE invoice_id = @0`,
                  [
                    Number(existingInv[0].invoice_id),
                    invServiceTotal,
                    invRxTotal,
                    invDiscount,
                    invGrandTotal,
                    fallbackActorId,
                    invNote,
                  ]
                );
              } else {
                await mgr.query(
                  `INSERT INTO dbo.invoices (
                     invoice_code, appointment_id, customer_id, service_total, prescription_total,
                     discount_total, grand_total, issued_by_user_id, issued_at, notes
                   )
                   VALUES (@0, @1, @2, @3, @4, @5, @6, @7, SYSDATETIME(), @8)`,
                  [
                    generateInvoiceCode(),
                    appointmentId,
                    Number(apt.customer_id),
                    invServiceTotal,
                    invRxTotal,
                    invDiscount,
                    invGrandTotal,
                    fallbackActorId,
                    invNote,
                  ]
                );
              }
            }
          }
        }

        const updatedApt = await mgr.query(
          `SELECT TOP 1 a.*, p.payment_id, p.payment_code
           FROM dbo.appointments a
           JOIN dbo.appointment_payments p ON a.appointment_id = p.appointment_id
           WHERE a.appointment_id = @0
           ORDER BY p.payment_id DESC`,
          [appointmentId]
        );
        return updatedApt?.[0] || null;
      }

      // Fallback: Thanh toán đơn hàng Shop Online
      await mgr.query(
        `UPDATE dbo.shop_orders
         SET payment_status = N'PAID',
             paid_at = ISNULL(paid_at, SYSDATETIME()),
             updated_at = SYSDATETIME()
         WHERE payment_transaction_ref IN (@0, @1)`,
        [orderCodeStr, refStr]
      );

      const updatedOrder = await mgr.query(
        `SELECT TOP 1 shop_order_id, order_code, customer_id, total_amount, payment_status, paid_at
         FROM dbo.shop_orders
         WHERE payment_transaction_ref IN (@0, @1)`,
        [orderCodeStr, refStr]
      );
      if (updatedOrder?.[0]) {
        await notificationRepository.notifyCustomerSafe(
          {
            customerId: Number(updatedOrder[0].customer_id),
            type: 'ORDER_PAID',
            title: `Thanh toán thành công đơn ${updatedOrder[0].order_code}`,
            content: `Đơn hàng đã thanh toán ${Math.round(Number(updatedOrder[0].total_amount || 0)).toLocaleString('vi-VN')}đ qua PayOS và chuyển sang chờ đóng gói.`,
            refType: 'SHOP_ORDER',
            refId: updatedOrder[0].order_code,
            dedupeByTypeAndRef: true,
          },
          mgr
        );
      }
      return updatedOrder && updatedOrder.length > 0 ? updatedOrder[0] : null;
    };

    if (typeof this.dataSource?.createQueryRunner === 'function') {
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction('SERIALIZABLE');
      try {
        const res = await run(queryRunner.manager);
        await queryRunner.commitTransaction();
        return res;
      } catch (err) {
        if (queryRunner.isTransactionActive) {
          try {
            await queryRunner.rollbackTransaction();
          } catch {
            /* already aborted */
          }
        }
        throw err;
      } finally {
        await queryRunner.release();
      }
    }
    return await run(this.dataSource);
  }

  async findShopOrderForPayos(shopOrderId) {
    const rows = await this.dataSource.query(
      `SELECT o.shop_order_id, o.order_code, o.customer_id, o.total_amount,
              o.order_status, o.payment_method, o.payment_status, o.payment_transaction_ref,
              c.user_id, u.full_name, u.email, u.phone_number
       FROM dbo.shop_orders o
       JOIN dbo.customers c ON o.customer_id = c.customer_id
       JOIN dbo.users u ON c.user_id = u.user_id
       WHERE o.shop_order_id = @0`,
      [Number(shopOrderId)]
    );
    return rows && rows.length > 0 ? rows[0] : null;
  }

  async attachPayosOrderCodeToShopOrder(shopOrderId, orderCode) {
    await this.dataSource.query(
      `UPDATE dbo.shop_orders
       SET payment_transaction_ref = @1,
           updated_at = SYSDATETIME()
       WHERE shop_order_id = @0`,
      [Number(shopOrderId), String(orderCode)]
    );
  }

  async findOrderById(orderId) {
    const rows = await this.dataSource.query(
      `SELECT shop_order_id, shop_order_id AS OrderID, customer_id, customer_id AS CustomerID,
              order_code, order_code AS OrderCode, total_amount, total_amount AS TotalAmount,
              order_status, order_status AS OrderStatus, payment_status, payment_transaction_ref
       FROM dbo.shop_orders WHERE shop_order_id = @0`,
      [Number(orderId)]
    );
    return rows[0] || null;
  }

  async hasSuccessfulPaymentForTarget({ appointmentId = null }) {
    if (!appointmentId) return false;
    const rows = await this.dataSource.query(
      `SELECT TOP (1) payment_id
       FROM dbo.appointment_payments
       WHERE appointment_id = @0
         AND transaction_direction = N'SERVICE_CHARGE'
         AND payment_tx_status = N'SUCCESS'`,
      [Number(appointmentId)]
    );
    return Array.isArray(rows) && rows.length > 0;
  }

  async syncAppointmentPaymentStatus(appointmentId) {
    await this.dataSource.query(
      `UPDATE dbo.appointments
       SET payment_status = N'PAID',
           paid_amount = final_total_amount,
           updated_at = SYSDATETIME()
       WHERE appointment_id = @0`,
      [Number(appointmentId)]
    );
  }

  async findPaymentById(paymentId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT p.payment_id, p.payment_id AS PaymentID,
              p.payment_code, p.payment_code AS PaymentCode,
              p.appointment_id, p.appointment_id AS AppointmentID,
              p.prescription_id, p.prescription_id AS PrescriptionID,
              a.customer_id, a.customer_id AS CustomerID,
              p.transaction_direction,
              p.payment_method, p.payment_method AS MethodCode, p.payment_method AS MethodName,
              p.amount, p.amount AS Amount,
              p.payment_tx_status, p.payment_tx_status AS PaymentStatus,
              p.gateway_transaction_ref,
              p.operator_user_id, p.operator_user_id AS ConfirmedByUserID,
              p.reason,
              p.paid_at, p.paid_at AS PaidAt,
              p.created_at, p.created_at AS CreatedAt
       FROM dbo.appointment_payments p
       INNER JOIN dbo.appointments a ON a.appointment_id = p.appointment_id
       WHERE p.payment_id = @0`,
      [Number(paymentId)]
    );
    return rows[0] || null;
  }

  async findPaymentsByCustomer(customerId, { page = 1, limit = 20 }) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
    const offset = (pageNum - 1) * limitNum;

    const countRows = await this.dataSource.query(
      `SELECT COUNT(1) AS total
       FROM dbo.appointment_payments p
       INNER JOIN dbo.appointments a ON a.appointment_id = p.appointment_id
       WHERE a.customer_id = @0`,
      [Number(customerId)]
    );
    const totalItems = Number(countRows?.[0]?.total || 0);

    const items = await this.dataSource.query(
      `SELECT p.payment_id, p.payment_id AS PaymentID,
              p.payment_code, p.payment_code AS PaymentCode,
              p.appointment_id, p.appointment_id AS AppointmentID,
              a.appointment_code,
              p.prescription_id, p.prescription_id AS PrescriptionID,
              a.customer_id, a.customer_id AS CustomerID,
              p.transaction_direction,
              p.payment_method, p.payment_method AS MethodCode, p.payment_method AS MethodName,
              p.amount, p.amount AS Amount,
              p.payment_tx_status, p.payment_tx_status AS PaymentStatus,
              p.gateway_transaction_ref,
              p.operator_user_id, p.operator_user_id AS ConfirmedByUserID,
              p.reason,
              p.paid_at, p.paid_at AS PaidAt,
              p.created_at, p.created_at AS CreatedAt
       FROM dbo.appointment_payments p
       INNER JOIN dbo.appointments a ON a.appointment_id = p.appointment_id
       WHERE a.customer_id = @0
       ORDER BY p.created_at DESC
       OFFSET @1 ROWS FETCH NEXT @2 ROWS ONLY`,
      [Number(customerId), offset, limitNum]
    );

    return { items, totalItems };
  }

  async markCashPaymentPaid(paymentId, confirmedByUserId) {
    await this.dataSource.query(
      `UPDATE dbo.appointment_payments
       SET payment_tx_status = N'SUCCESS',
           paid_at = SYSDATETIME(),
           operator_user_id = @1
       WHERE payment_id = @0`,
      [Number(paymentId), Number(confirmedByUserId)]
    );
    return await this.findPaymentById(paymentId);
  }

  async confirmCashPaymentAtomic(paymentId, confirmedByUserId) {
    const run = async (manager) => {
      const lockedRows = await manager.query(
        `SELECT payment_id, appointment_id, payment_tx_status, amount
         FROM dbo.appointment_payments WITH (UPDLOCK, HOLDLOCK)
         WHERE payment_id = @0`,
        [Number(paymentId)]
      );
      const payment = lockedRows[0];
      if (!payment) {
        throw new ApiError(404, 'Không tìm thấy giao dịch thanh toán', 'PAYMENT_NOT_FOUND');
      }
      if (payment.payment_tx_status === 'SUCCESS') {
        throw new ApiError(409, 'Giao dịch này đã được xác nhận thanh toán trước đó', 'ALREADY_PAID');
      }
      if (payment.payment_tx_status !== 'PENDING') {
        throw new ApiError(
          400,
          `Không thể xác nhận thu tiền cho giao dịch ở trạng thái "${payment.payment_tx_status}"`,
          'INVALID_PAYMENT_STATUS'
        );
      }

      const appRows = await manager.query(
        `SELECT appointment_status, payment_timing, final_total_amount
         FROM dbo.appointments WITH (UPDLOCK, HOLDLOCK)
         WHERE appointment_id = @0`,
        [Number(payment.appointment_id)]
      );
      const app = appRows[0];
      if (app && ['CANCELLED', 'HOLD_EXPIRED', 'NO_SHOW'].includes(app.appointment_status)) {
        throw new ApiError(
          400,
          'Không thể xác nhận thanh toán cho lịch hẹn đã hủy hoặc không đến',
          'INVALID_BOOKING_STATUS'
        );
      }

      await manager.query(
        `UPDATE dbo.appointment_payments
         SET payment_tx_status = N'SUCCESS',
             paid_at = SYSDATETIME(),
             operator_user_id = @1
         WHERE payment_id = @0 AND payment_tx_status = N'PENDING'`,
        [Number(paymentId), Number(confirmedByUserId)]
      );

      await manager.query(
        `UPDATE dbo.appointments
         SET payment_status = N'PAID',
             paid_amount = ISNULL(paid_amount, 0) + @1,
             appointment_status = CASE WHEN appointment_status = N'HOLDING' THEN N'CONFIRMED' ELSE appointment_status END,
             updated_at = SYSDATETIME()
         WHERE appointment_id = @0`,
        [Number(payment.appointment_id), Number(payment.amount)]
      );

      return await this.findPaymentById(paymentId, manager);
    };

    if (typeof this.dataSource?.createQueryRunner === 'function') {
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction('SERIALIZABLE');
      try {
        const res = await run(queryRunner.manager);
        await queryRunner.commitTransaction();
        return res;
      } catch (err) {
        if (queryRunner.isTransactionActive) {
          try { await queryRunner.rollbackTransaction(); } catch { /* already aborted */ }
        }
        throw err;
      } finally {
        await queryRunner.release();
      }
    }
    return await this.dataSource.transaction(run);
  }

  async findManagerAndAdminUserIds() {
    if (!this.dataSource || typeof this.dataSource.query !== 'function') return [];
    const rows = await this.dataSource.query(
      `SELECT u.user_id
       FROM dbo.users u
       INNER JOIN dbo.roles r ON r.role_id = u.role_id
       WHERE r.role_code IN (N'AD', N'QL') AND u.account_status = N'ACTIVE'`
    );
    return rows.map((r) => Number(r.user_id));
  }
}

const defaultPaymentRepository = new PaymentRepository();
export { defaultPaymentRepository, PaymentRepository };
export default defaultPaymentRepository;

