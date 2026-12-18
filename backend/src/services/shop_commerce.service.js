import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';
import ApiError from '../utils/ApiError.js';
import shopCommerceRepo from '../repositories/shop_commerce.repository.js';
import notificationRepo from '../repositories/notification.repository.js';
import logger from '../utils/logger.js';
import { getClientIp } from '../utils/traceContext.js';

const FREE_SHIPPING_THRESHOLD = 500000;
const STANDARD_SHIPPING_FEE = 30000;
const formatVnd = (amount) => `${Math.round(Number(amount || 0)).toLocaleString('vi-VN')}đ`;

function isSqlTriggerOrConstraintError(err) {
  const msg = String(err?.message || '');
  return (
    err?.number === 50000 ||
    msg.includes('trg_cart_items_enforce_rx') ||
    msg.includes('thuốc kê đơn') ||
    msg.includes('đơn thuốc') ||
    msg.includes('chỉ định') ||
    msg.includes('SEVERE') ||
    msg.includes('EXHAUSTED')
  );
}

export class ShopCommerceService {
  constructor(repo = shopCommerceRepo, dataSource = AppDataSource) {
    this.repo = repo;
    this.dataSource = dataSource;
  }

  async recordShopAudit(payload, manager = null) {
    if (typeof notificationRepo?.createAuditLog !== 'function') return;
    if (!manager && notificationRepo.dataSource?.isInitialized === false) return;
    try {
      await notificationRepo.createAuditLog(
        {
          audit_group: 'WAREHOUSE_SHOP_PO',
          ...payload,
        },
        manager
      );
    } catch (err) {
      logger.error('ShopCommerceService audit log failed', {
        message: err?.message,
        action: payload?.action_code || payload?.action,
      });
    }
  }

  async notifyCustomer(payload, manager = null) {
    if (typeof notificationRepo?.notifyCustomerSafe !== 'function') return;
    await notificationRepo.notifyCustomerSafe(payload, manager);
  }

  async requireCustomer(userId, manager = null) {
    const customer = await this.repo.resolveCustomerByUserId(userId, manager);
    if (!customer) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng cho tài khoản này', 'CUSTOMER_NOT_FOUND');
    }
    return customer;
  }

  // ==================== CART ====================
  async getCart(userId) {
    const customer = await this.requireCustomer(userId);
    const items = await this.repo.getCartItemsByCustomer(customer.customer_id);
    const subtotal = items.reduce((sum, it) => sum + Number(it.line_total || 0), 0);
    return {
      customer_id: Number(customer.customer_id),
      items,
      total_items: items.reduce((sum, it) => sum + Number(it.quantity || 0), 0),
      subtotal,
    };
  }

  async addCartItem(userId, payload) {
    const customer = await this.requireCustomer(userId);
    const productId = Number(payload.productId ?? payload.product_id);
    const quantity = Number(payload.quantity ?? 1);
    const prescriptionItemId = payload.prescriptionItemId ?? payload.prescription_item_id ?? null;

    if (!Number.isInteger(productId) || productId <= 0) {
      throw new ApiError(400, 'productId không hợp lệ', 'INVALID_PRODUCT_ID');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new ApiError(400, 'Số lượng sản phẩm phải lớn hơn 0', 'INVALID_QUANTITY');
    }

    const product = await this.repo.findProductById(productId);
    if (!product || product.is_hidden) {
      throw new ApiError(404, 'Sản phẩm không tồn tại hoặc đã ngừng kinh doanh', 'PRODUCT_NOT_FOUND');
    }
    if (Number(product.stock_quantity) < quantity) {
      throw new ApiError(
        400,
        `Sản phẩm ${product.product_name} chỉ còn ${product.stock_quantity} trong kho`,
        'INSUFFICIENT_STOCK'
      );
    }

    if (Boolean(product.requires_prescription)) {
      if (!prescriptionItemId) {
        throw new ApiError(
          400,
          'Thuốc kê đơn yêu cầu mã đơn thuốc hợp lệ từ Sổ sức khỏe của bé (prescriptionItemId)',
          'RX_REQUIRED'
        );
      }
      const rxItem = await this.repo.findPrescriptionItemDetail(prescriptionItemId);
      if (!rxItem || Number(rxItem.customer_id) !== Number(customer.customer_id)) {
        throw new ApiError(403, 'Đơn thuốc không thuộc sở hữu tài khoản của bạn', 'RX_OWNER_MISMATCH');
      }
      if (Number(rxItem.product_id) !== productId) {
        throw new ApiError(400, 'Thuốc được chọn không khớp với dòng đơn thuốc kê đơn', 'RX_PRODUCT_MISMATCH');
      }
      if (String(rxItem.severity_level || '').toUpperCase() === 'SEVERE') {
        throw new ApiError(
          400,
          'Đơn thuốc bệnh nặng (SEVERE) không được tự mua online — vui lòng nhận trực tiếp tại phòng khám',
          'RX_SEVERE_BLOCKED'
        );
      }
      const rxStatus = String(rxItem.prescription_status || '').toUpperCase();
      const isExpired =
        rxItem.valid_until && dayjs(rxItem.valid_until).isBefore(dayjs().startOf('day'));
      if (
        rxStatus !== 'ISSUED' ||
        isExpired ||
        Number(rxItem.used_refills) >= Number(rxItem.max_refills)
      ) {
        throw new ApiError(400, 'Đơn thuốc đã hết lượt mua lại (EXHAUSTED) hoặc đã hết hạn', 'RX_EXHAUSTED');
      }
    }

    try {
      const saved = await this.repo.upsertCartItem({
        customerId: customer.customer_id,
        productId,
        quantity,
        prescriptionItemId,
      });
      return {
        cart_item_id: Number(saved.cart_item_id),
        cartItemId: Number(saved.cart_item_id),
        id: Number(saved.cart_item_id),
        product_id: Number(saved.product_id),
        prescription_item_id: saved.prescription_item_id ? Number(saved.prescription_item_id) : null,
        quantity: Number(saved.quantity),
      };
    } catch (err) {
      if (isSqlTriggerOrConstraintError(err)) {
        throw new ApiError(400, err.message || 'Vi phạm khóa thuốc kê đơn', 'RX_LOCK_VIOLATION');
      }
      throw err;
    }
  }

  async updateCartItem(userId, cartItemId, quantity) {
    const customer = await this.requireCustomer(userId);
    const qty = Number(quantity);
    if (!Number.isInteger(qty)) {
      throw new ApiError(400, 'Số lượng không hợp lệ', 'INVALID_QUANTITY');
    }
    if (qty <= 0) {
      await this.repo.deleteCartItem(cartItemId, customer.customer_id);
      return { deleted: true, cart_item_id: Number(cartItemId) };
    }
    const updated = await this.repo.updateCartItemQty(cartItemId, customer.customer_id, qty);
    if (!updated) {
      throw new ApiError(404, 'Không tìm thấy sản phẩm trong giỏ hàng', 'CART_ITEM_NOT_FOUND');
    }
    return {
      cart_item_id: Number(updated.cart_item_id),
      quantity: Number(updated.quantity),
    };
  }

  async removeCartItem(userId, cartItemId) {
    const customer = await this.requireCustomer(userId);
    const deleted = await this.repo.deleteCartItem(cartItemId, customer.customer_id);
    if (!deleted) {
      throw new ApiError(404, 'Không tìm thấy dòng sản phẩm trong giỏ hàng', 'CART_ITEM_NOT_FOUND');
    }
    return { deleted: true, cart_item_id: Number(cartItemId) };
  }

  async clearCart(userId) {
    const customer = await this.requireCustomer(userId);
    await this.repo.clearCartByCustomer(customer.customer_id);
    return { cleared: true };
  }

  // ==================== ORDERS ====================
  async createOrder(userId, payload) {
    const customer = await this.requireCustomer(userId);
    const deliveryRaw = String(payload.deliveryMethod ?? payload.delivery_method ?? 'EXTERNAL_SHIPPING').toUpperCase();
    const deliveryMethod = deliveryRaw === 'COUNTER_PICKUP' ? 'COUNTER_PICKUP' : 'EXTERNAL_SHIPPING';

    const payRaw = String(payload.paymentMethod ?? payload.payment_method ?? 'COD').toUpperCase();
    const paymentMethod =
      payRaw === 'BANKING_ONLINE' || payRaw === 'BANK' || payRaw === 'PAYOS'
        ? 'BANKING_ONLINE'
        : 'COD';

    const recipientName = String(
      payload.recipientName ?? payload.recipient_name ?? payload.customerName ?? customer.full_name ?? ''
    ).trim();
    const recipientPhone = String(
      payload.recipientPhone ?? payload.recipient_phone ?? payload.phone ?? customer.phone_number ?? ''
    ).trim();
    const shippingAddress =
      deliveryMethod === 'COUNTER_PICKUP'
        ? null
        : String(payload.shippingAddress ?? payload.shipping_address ?? payload.address ?? '').trim();

    if (!recipientName || !recipientPhone) {
      throw new ApiError(400, 'Vui lòng cung cấp tên và số điện thoại người nhận', 'MISSING_RECIPIENT');
    }
    if (deliveryMethod === 'EXTERNAL_SHIPPING' && !shippingAddress) {
      throw new ApiError(400, 'Vui lòng cung cấp địa chỉ giao hàng', 'MISSING_ADDRESS');
    }

    const voucherCode = (payload.voucherCode ?? payload.voucher_code ?? '').trim() || null;
    const customerNote = (payload.customerNote ?? payload.customer_note ?? payload.note ?? '').trim() || null;

    return await this.dataSource.transaction(async (manager) => {
      let requestedItems = Array.isArray(payload.items) && payload.items.length > 0 ? payload.items : null;
      if (!requestedItems) {
        const cartItems = await this.repo.getCartItemsByCustomer(customer.customer_id, manager);
        requestedItems = cartItems.map((ci) => ({
          productId: ci.product_id,
          quantity: ci.quantity,
          prescriptionItemId: ci.prescription_item_id,
        }));
      }
      if (!requestedItems || requestedItems.length === 0) {
        throw new ApiError(400, 'Giỏ hàng trống, không thể tạo đơn hàng', 'EMPTY_ORDER_ITEMS');
      }

      const resolvedItems = [];
      const rxIdsToIncrement = new Set();
      let subtotalAmount = 0;

      for (const rawItem of requestedItems) {
        const productId = Number(rawItem.productId ?? rawItem.product_id);
        const quantity = Number(rawItem.quantity ?? 1);
        const prescriptionItemId = rawItem.prescriptionItemId ?? rawItem.prescription_item_id ?? null;

        if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
          throw new ApiError(400, 'Thông tin sản phẩm trong đơn hàng không hợp lệ', 'INVALID_ORDER_ITEM');
        }

        const product = await this.repo.findProductById(productId, manager);
        if (!product || product.is_hidden) {
          throw new ApiError(404, `Sản phẩm #${productId} không tồn tại hoặc đã bị ẩn`, 'PRODUCT_NOT_FOUND');
        }
        if (Number(product.stock_quantity) < quantity) {
          throw new ApiError(
            400,
            `Sản phẩm "${product.product_name}" chỉ còn ${product.stock_quantity} sản phẩm trong kho`,
            'INSUFFICIENT_STOCK'
          );
        }

        let prescriptionId = null;
        if (Boolean(product.requires_prescription)) {
          if (!prescriptionItemId) {
            throw new ApiError(
              400,
              `Thuốc kê đơn "${product.product_name}" bắt buộc gắn đơn thuốc hợp lệ (prescriptionItemId)`,
              'RX_REQUIRED'
            );
          }
          const rxItem = await this.repo.findPrescriptionItemDetail(prescriptionItemId, manager);
          if (!rxItem || Number(rxItem.customer_id) !== Number(customer.customer_id)) {
            throw new ApiError(403, 'Đơn thuốc không thuộc khách hàng đặt mua', 'RX_OWNER_MISMATCH');
          }
          if (Number(rxItem.product_id) !== productId) {
            throw new ApiError(400, 'Thuốc không khớp với đơn thuốc được kê', 'RX_PRODUCT_MISMATCH');
          }
          if (String(rxItem.severity_level || '').toUpperCase() === 'SEVERE') {
            throw new ApiError(400, 'Không thể mua online thuốc thuộc đơn bệnh nặng (SEVERE)', 'RX_SEVERE_BLOCKED');
          }
          const rxStatus = String(rxItem.prescription_status || '').toUpperCase();
          const isExpired =
            rxItem.valid_until && dayjs(rxItem.valid_until).isBefore(dayjs().startOf('day'));
          if (
            rxStatus !== 'ISSUED' ||
            isExpired ||
            Number(rxItem.used_refills) >= Number(rxItem.max_refills)
          ) {
            throw new ApiError(400, 'Đơn thuốc đã hết lượt mua lại (EXHAUSTED) hoặc đã hết hạn', 'RX_EXHAUSTED');
          }
          prescriptionId = Number(rxItem.prescription_id);
          rxIdsToIncrement.add(prescriptionId);
        }

        const unitPrice = Number(product.unit_price);
        const lineTotal = unitPrice * quantity;
        subtotalAmount += lineTotal;

        resolvedItems.push({
          productId,
          prescriptionId,
          prescriptionItemId: prescriptionItemId ? Number(prescriptionItemId) : null,
          productNameSnapshot: product.product_name,
          skuSnapshot: product.sku,
          quantity,
          unitPrice,
          lineTotal,
        });
      }

      // Optional Voucher atomic validation & reservation
      let voucherId = null;
      let userVoucherId = null;
      let discountAmount = 0;

      if (voucherCode) {
        const voucher = await this.repo.findVoucherByCode(voucherCode, manager);
        if (!voucher || !voucher.is_active) {
          throw new ApiError(400, `Mã giảm giá "${voucherCode}" không tồn tại hoặc đang tạm khóa`, 'INVALID_VOUCHER');
        }
        const scope = String(voucher.voucher_scope || 'SHOP').toUpperCase();
        if (scope !== 'SHOP' && scope !== 'ALL') {
          throw new ApiError(400, 'Mã giảm giá này không áp dụng cho đơn hàng Cửa hàng', 'VOUCHER_SCOPE_MISMATCH');
        }
        const now = new Date();
        if (voucher.start_at && new Date(voucher.start_at) > now) {
          throw new ApiError(400, 'Mã giảm giá chưa đến thời gian áp dụng', 'VOUCHER_NOT_STARTED');
        }
        if (voucher.end_at && new Date(voucher.end_at) < now) {
          throw new ApiError(400, 'Mã giảm giá đã hết hạn', 'VOUCHER_EXPIRED');
        }
        if (voucher.usage_limit !== null && Number(voucher.used_count) >= Number(voucher.usage_limit)) {
          throw new ApiError(400, 'Mã giảm giá đã hết lượt sử dụng', 'VOUCHER_EXHAUSTED');
        }
        if (subtotalAmount < Number(voucher.min_order_amount || 0)) {
          throw new ApiError(
            400,
            `Đơn hàng tối thiểu ${Number(voucher.min_order_amount).toLocaleString('vi-VN')}đ để dùng mã này`,
            'VOUCHER_MIN_ORDER'
          );
        }

        const dType = String(voucher.discount_type || '').toUpperCase();
        if (dType === 'PERCENT' || dType === 'PERCENTAGE') {
          let calc = Math.round((subtotalAmount * Number(voucher.discount_value)) / 100);
          if (voucher.max_discount_amount !== null && voucher.max_discount_amount !== undefined) {
            calc = Math.min(calc, Number(voucher.max_discount_amount));
          }
          discountAmount = Math.min(subtotalAmount, calc);
        } else {
          discountAmount = Math.min(subtotalAmount, Math.round(Number(voucher.discount_value)));
        }

        const existingUv = await manager.query(
          `SELECT TOP 1 user_voucher_id, voucher_status FROM dbo.user_vouchers
           WHERE customer_id = @0 AND voucher_id = @1`,
          [Number(customer.customer_id), Number(voucher.voucher_id)]
        );

        // Voucher bồi thường nghỉ đột xuất PA2 (is_emergency_comp = 1): bắt buộc thuộc ví khách hàng được cấp
        if (Boolean(voucher.is_emergency_comp)) {
          if (!existingUv?.length) {
            throw new ApiError(
              403,
              'Mã voucher bồi thường này chỉ áp dụng cho khách hàng được cấp',
              'VOUCHER_OWNER_MISMATCH'
            );
          }
          if (String(existingUv[0].voucher_status || '').toUpperCase() !== 'UNUSED') {
            throw new ApiError(400, 'Bạn đã sử dụng mã giảm giá này trước đó', 'VOUCHER_ALREADY_USED');
          }
        } else if (
          existingUv?.length > 0 &&
          String(existingUv[0].voucher_status || '').toUpperCase() === 'USED'
        ) {
          throw new ApiError(400, 'Bạn đã sử dụng mã giảm giá này trước đó', 'VOUCHER_ALREADY_USED');
        }

        const updateRows = await manager.query(
          `UPDATE dbo.vouchers
           SET used_count = used_count + 1, row_version = row_version + 1
           OUTPUT INSERTED.voucher_id
           WHERE voucher_id = @0
             AND (usage_limit IS NULL OR used_count < usage_limit)`,
          [Number(voucher.voucher_id)]
        );
        if (!updateRows?.length) {
          throw new ApiError(409, 'Mã giảm giá vừa hết lượt sử dụng', 'VOUCHER_EXHAUSTED');
        }

        voucherId = Number(voucher.voucher_id);

        if (existingUv?.length > 0) {
          userVoucherId = Number(existingUv[0].user_voucher_id);
          await manager.query(
            `UPDATE dbo.user_vouchers SET voucher_status = N'USED', used_at = SYSDATETIME() WHERE user_voucher_id = @0`,
            [userVoucherId]
          );
        } else {
          const insertedUv = await manager.query(
            `INSERT INTO dbo.user_vouchers (customer_id, voucher_id, voucher_status, used_at)
             OUTPUT INSERTED.user_voucher_id
             VALUES (@0, @1, N'USED', SYSDATETIME())`,
            [Number(customer.customer_id), voucherId]
          );
          userVoucherId = insertedUv?.[0] ? Number(insertedUv[0].user_voucher_id) : null;
        }
      }

      // Tính phí vận chuyển tập trung tại Backend (chống client truyền shippingFee âm hoặc giả mạo)
      const shippingFee =
        deliveryMethod === 'COUNTER_PICKUP'
          ? 0
          : subtotalAmount >= FREE_SHIPPING_THRESHOLD
            ? 0
            : STANDARD_SHIPPING_FEE;
      const totalAmount = Math.max(0, subtotalAmount - discountAmount + shippingFee);

      const createdHeader = await this.repo.createShopOrderHeader(
        {
          customerId: customer.customer_id,
          deliveryMethod,
          recipientName,
          recipientPhone,
          shippingAddress,
          subtotalAmount,
          voucherId,
          userVoucherId,
          discountAmount,
          shippingFee,
          totalAmount,
          paymentMethod,
          paymentStatus: 'UNPAID',
          customerNote,
        },
        manager
      );

      const shopOrderId = Number(createdHeader.shop_order_id);
      for (const item of resolvedItems) {
        await this.repo.createShopOrderItem({ ...item, shopOrderId }, manager);
      }

      // Increment used_refills & mark EXHAUSTED on Rx prescriptions used
      for (const rxId of rxIdsToIncrement) {
        await manager.query(
          `UPDATE dbo.prescriptions
           SET used_refills = used_refills + 1,
               prescription_status = CASE WHEN used_refills + 1 >= max_refills THEN N'EXHAUSTED' ELSE prescription_status END,
               updated_at = SYSDATETIME()
           WHERE prescription_id = @0`,
          [rxId]
        );
      }

      // Clear purchased products from cart
      await this.repo.clearCartByCustomer(
        customer.customer_id,
        resolvedItems.map((i) => i.productId),
        manager
      );

      await this.recordShopAudit(
        {
          actor_user_id: Number(userId),
          actor_role: 'KH',
          action_code: 'SHOP_ORDER_CREATE',
          entity_name: 'shop_orders',
          entity_id: String(shopOrderId),
          new_values: {
            order_code: createdHeader.order_code,
            delivery_method: deliveryMethod,
            payment_method: paymentMethod,
            total_amount: totalAmount,
            item_count: resolvedItems.length,
          },
          reason: 'Khách hàng đặt đơn hàng Cửa hàng Animora',
        },
        manager
      );

      await this.notifyCustomer(
        {
          userId: Number(userId),
          type: 'ORDER_CREATED',
          title: `Đặt hàng thành công ${createdHeader.order_code}`,
          content: `${deliveryMethod === 'PICKUP' ? 'Nhận tại cửa hàng' : 'Giao tận nơi'} • Tổng ${formatVnd(totalAmount)} (${paymentMethod === 'BANKING_ONLINE' ? 'Chờ thanh toán PayOS' : 'COD'}).`,
          refType: 'SHOP_ORDER',
          refId: createdHeader.order_code,
        },
        manager
      );

      return await this.repo.findOrderById(shopOrderId, manager);
    });
  }

  async listOrders(user, query = {}) {
    const role = String(user.role_code || user.role || 'KH').toUpperCase();
    const isManager = role === 'QL' || role === 'AD';
    let customerId = null;
    if (!isManager) {
      const customer = await this.requireCustomer(user.id);
      customerId = customer.customer_id;
    } else if (query.customerId) {
      customerId = Number(query.customerId);
    }
    return await this.repo.listOrders({
      customerId,
      status: query.status || null,
      limit: query.limit ? Number(query.limit) : 50,
      offset: query.offset ? Number(query.offset) : 0,
    });
  }

  async getOrderDetail(user, orderId) {
    const order = await this.repo.findOrderById(orderId);
    if (!order) {
      throw new ApiError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
    }
    const role = String(user.role_code || user.role || 'KH').toUpperCase();
    if (role !== 'QL' && role !== 'AD') {
      const customer = await this.requireCustomer(user.id);
      if (Number(order.customer_id) !== Number(customer.customer_id)) {
        throw new ApiError(403, 'Bạn không có quyền xem đơn hàng này', 'FORBIDDEN');
      }
    }
    return order;
  }

  async cancelOrder(user, orderId, reason = '') {
    const role = String(user.role_code || user.role || 'KH').toUpperCase();
    const isManager = role === 'QL' || role === 'AD';

    return await this.dataSource.transaction(async (manager) => {
      const order = await this.repo.findOrderById(orderId, manager);
      if (!order) {
        throw new ApiError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (!isManager) {
        const customer = await this.requireCustomer(user.id, manager);
        if (Number(order.customer_id) !== Number(customer.customer_id)) {
          throw new ApiError(403, 'Bạn không có quyền hủy đơn hàng này', 'FORBIDDEN');
        }
      }
      const currentStatus = String(order.order_status).toUpperCase();
      if (!['PENDING', 'PACKING'].includes(currentStatus)) {
        throw new ApiError(
          400,
          `Không thể hủy đơn hàng đã chuyển sang trạng thái ${order.order_status} (chỉ hủy được khi PENDING hoặc PACKING)`,
          'ORDER_CANCEL_BLOCKED'
        );
      }

      await manager.query(
        `UPDATE dbo.shop_orders
         SET order_status = N'CANCELLED',
             payment_status = CASE WHEN payment_status = N'PAID' THEN N'REFUNDED' ELSE payment_status END,
             cancelled_at = SYSDATETIME(),
             cancel_reason = @1,
             updated_at = SYSDATETIME()
         WHERE shop_order_id = @0`,
        [Number(orderId), String(reason || 'Khách hàng hủy đơn').slice(0, 500)]
      );

      // If order was already PACKING (stock already deducted via SALE), restore stock with SALE_RETURN (+)
      if (currentStatus === 'PACKING') {
        for (const item of order.items || []) {
          const prodRows = await manager.query(
            `SELECT product_id, stock_quantity
             FROM dbo.products WITH (UPDLOCK, ROWLOCK)
             WHERE product_id = @0`,
            [Number(item.product_id)]
          );
          const prod = prodRows?.[0];
          if (!prod) continue;
          const stockBefore = Number(prod.stock_quantity);
          const stockAfter = stockBefore + Number(item.quantity);
          await manager.query(
            `UPDATE dbo.products SET stock_quantity = @1, updated_at = SYSDATETIME() WHERE product_id = @0`,
            [Number(item.product_id), stockAfter]
          );
          await manager.query(
            `INSERT INTO dbo.stock_movements (
               product_id, movement_type, quantity_delta, defective_quantity_delta,
               stock_before, stock_after, reference_type, reference_id,
               idempotency_key, reason, created_by_user_id
             )
             VALUES (@0, N'SALE_RETURN', @1, 0, @2, @3, N'SHOP_ORDER', @4, @5, @6, @7)`,
            [
              Number(item.product_id),
              Number(item.quantity),
              stockBefore,
              stockAfter,
              Number(orderId),
              `ORD-CANCEL-RETURN-${orderId}-${item.shop_order_item_id}`,
              `Hoàn kho hủy đơn ${order.order_code} sau khi đã đóng gói`,
              Number(user.id),
            ]
          );
        }
      }

      // Hoàn lại lượt tái cấp đơn thuốc điện tử (used_refills) nếu đơn hủy có gắn thuốc kê đơn
      const rxIdsToRevert = new Set(
        (order.items || [])
          .map((it) => Number(it.prescription_id))
          .filter((rxId) => Number.isInteger(rxId) && rxId > 0)
      );
      for (const rxId of rxIdsToRevert) {
        await manager.query(
          `UPDATE dbo.prescriptions
           SET used_refills = CASE WHEN used_refills > 0 THEN used_refills - 1 ELSE 0 END,
               prescription_status = CASE
                 WHEN prescription_status = N'EXHAUSTED'
                  AND (CASE WHEN used_refills > 0 THEN used_refills - 1 ELSE 0 END) < max_refills
                 THEN N'ISSUED'
                 ELSE prescription_status
               END,
               updated_at = SYSDATETIME()
           WHERE prescription_id = @0`,
          [rxId]
        );
      }

      // Revert voucher usage atomically
      if (order.voucher_id) {
        await manager.query(
          `UPDATE dbo.vouchers
           SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END,
               row_version = row_version + 1
           WHERE voucher_id = @0`,
          [Number(order.voucher_id)]
        );
      }
      if (order.user_voucher_id) {
        await manager.query(
          `UPDATE dbo.user_vouchers
           SET voucher_status = N'UNUSED', used_at = NULL
           WHERE user_voucher_id = @0`,
          [Number(order.user_voucher_id)]
        );
      }

      await manager.query(
        `INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (@0, @1, N'WAREHOUSE_SHOP_PO', N'SHOP_ORDER_CANCEL', N'dbo.shop_orders', @2, @3, @4, @5, @6, SYSDATETIME())`,
        [
          Number(user.id),
          isManager ? 'QL' : 'KH',
          String(orderId),
          JSON.stringify({ order_status: currentStatus, payment_status: order.payment_status }),
          JSON.stringify({
            order_status: 'CANCELLED',
            payment_status: order.payment_status === 'PAID' ? 'REFUNDED' : order.payment_status,
          }),
          String(reason || (isManager ? 'Quản lý hủy đơn' : 'Khách hàng hủy đơn')).slice(0, 500),
          getClientIp(),
        ]
      );

      await this.notifyCustomer(
        {
          customerId: Number(order.customer_id),
          severity: 'WARNING',
          type: 'ORDER_CANCELLED',
          title: `Đơn hàng ${order.order_code} đã bị hủy`,
          content: `${isManager ? 'Quản lý đã hủy đơn' : 'Bạn đã hủy đơn'}${reason ? ` · Lý do: ${String(reason).trim()}` : ''}${order.payment_status === 'PAID' ? ' · Đã ghi nhận hoàn tiền.' : '.'}`,
          refType: 'SHOP_ORDER',
          refId: order.order_code,
        },
        manager
      );

      return await this.repo.findOrderById(orderId, manager);
    });
  }

  async confirmReceiveOrder(user, orderId) {
    const customer = await this.requireCustomer(user.id);
    const order = await this.repo.findOrderById(orderId);
    if (!order) {
      throw new ApiError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
    }
    if (Number(order.customer_id) !== Number(customer.customer_id)) {
      throw new ApiError(403, 'Bạn không có quyền xác nhận đơn hàng này', 'FORBIDDEN');
    }
    const currStatus = String(order.order_status || '').toUpperCase();
    if (!['SHIPPING', 'DELIVERED'].includes(currStatus)) {
      throw new ApiError(
        400,
        'Chỉ có thể xác nhận đã nhận hàng khi đơn đang giao (SHIPPING) hoặc đã giao (DELIVERED)',
        'INVALID_ORDER_TRANSITION'
      );
    }

    await this.dataSource.query(
      `UPDATE dbo.shop_orders
       SET order_status = N'RECEIVED',
           delivered_at = COALESCE(delivered_at, SYSDATETIME()),
           received_at = SYSDATETIME(),
           payment_status = CASE WHEN payment_method = N'COD' THEN N'PAID' ELSE payment_status END,
           paid_at = CASE WHEN payment_method = N'COD' AND paid_at IS NULL THEN SYSDATETIME() ELSE paid_at END,
           updated_at = SYSDATETIME()
       WHERE shop_order_id = @0`,
      [Number(orderId)]
    );

    await this.recordShopAudit({
      actor_user_id: Number(user.id),
      actor_role: 'KH',
      action_code: 'SHOP_ORDER_RECEIVE',
      entity_name: 'shop_orders',
      entity_id: String(orderId),
      old_values: { order_status: currStatus },
      new_values: { order_status: 'RECEIVED' },
      reason: 'Khách hàng xác nhận đã nhận đơn hàng',
    });

    await this.notifyCustomer({
      userId: Number(user.id),
      type: 'ORDER_RECEIVED',
      title: `Hoàn tất đơn hàng ${order.order_code}`,
      content: 'Cảm ơn bạn đã mua sắm tại Animora! Bạn có thể đánh giá sản phẩm đã mua.',
      refType: 'SHOP_ORDER',
      refId: order.order_code,
      dedupeByTypeAndRef: true,
    });

    return await this.repo.findOrderById(orderId);
  }

  async packOrderByManager(managerUser, orderId) {
    return await this.dataSource.transaction(async (manager) => {
      const order = await this.repo.findOrderById(orderId, manager);
      if (!order) {
        throw new ApiError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      }
      if (String(order.order_status).toUpperCase() !== 'PENDING') {
        throw new ApiError(
          400,
          `Đơn hàng đang ở trạng thái ${order.order_status}, không thể đóng gói lại`,
          'INVALID_ORDER_TRANSITION'
        );
      }

      const paymentMethod = String(order.payment_method || '').toUpperCase();
      const paymentStatus = String(order.payment_status || '').toUpperCase();
      if (paymentMethod === 'BANKING_ONLINE' && paymentStatus !== 'PAID') {
        throw new ApiError(
          409,
          'Đơn hàng trả trước (PayOS / chuyển khoản) chưa hoàn tất thanh toán nên chưa thể đóng gói',
          'ORDER_PAYMENT_REQUIRED'
        );
      }

      for (const item of order.items) {
        const prodRows = await manager.query(
          `SELECT product_id, product_name, stock_quantity
           FROM dbo.products WITH (UPDLOCK, ROWLOCK)
           WHERE product_id = @0`,
          [Number(item.product_id)]
        );
        const prod = prodRows?.[0];
        if (!prod || Number(prod.stock_quantity) < Number(item.quantity)) {
          throw new ApiError(
            409,
            `Không đủ tồn kho để đóng gói sản phẩm "${prod?.product_name || item.product_name_snapshot}"`,
            'INSUFFICIENT_STOCK'
          );
        }

        const stockBefore = Number(prod.stock_quantity);
        const stockAfter = stockBefore - Number(item.quantity);

        await manager.query(
          `UPDATE dbo.products SET stock_quantity = @1, updated_at = SYSDATETIME() WHERE product_id = @0`,
          [Number(item.product_id), stockAfter]
        );

        await manager.query(
          `INSERT INTO dbo.stock_movements (
             product_id, movement_type, quantity_delta, defective_quantity_delta,
             stock_before, stock_after, reference_type, reference_id,
             idempotency_key, reason, created_by_user_id
           )
           VALUES (@0, N'SALE', @1, 0, @2, @3, N'SHOP_ORDER', @4, @5, @6, @7)`,
          [
            Number(item.product_id),
            -Number(item.quantity),
            stockBefore,
            stockAfter,
            Number(orderId),
            `SALE-ORD-${orderId}-ITEM-${item.shop_order_item_id}`,
            `Xuất kho đóng gói đơn ${order.order_code}`,
            Number(managerUser.id),
          ]
        );
      }

      await manager.query(
        `UPDATE dbo.shop_orders
         SET order_status = N'PACKING',
             packed_at = SYSDATETIME(),
             processed_by_user_id = @1,
             updated_at = SYSDATETIME()
         WHERE shop_order_id = @0;
         INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (@1, N'QL', N'WAREHOUSE_SHOP_PO', N'SHOP_ORDER_PACK', N'dbo.shop_orders', @2, N'{"order_status":"PENDING"}', N'{"order_status":"PACKING"}', @3, @4, SYSDATETIME());`,
        [Number(orderId), Number(managerUser.id), String(orderId), `Đóng gói và trừ tồn kho đơn ${order.order_code}`, getClientIp()]
      );

      await this.notifyCustomer(
        {
          customerId: Number(order.customer_id),
          type: 'ORDER_PACKING',
          title: `Đơn hàng ${order.order_code} đang được đóng gói`,
          content: 'Cửa hàng đã xác nhận và đang chuẩn bị sản phẩm cho bạn.',
          refType: 'SHOP_ORDER',
          refId: order.order_code,
        },
        manager
      );

      return await this.repo.findOrderById(orderId, manager);
    });
  }

  async updateOrderStatusByManager(managerUser, orderId, payload) {
    const nextStatus = String(
      payload.orderStatus ?? payload.order_status ?? payload.status ?? ''
    )
      .trim()
      .toUpperCase();
    const order = await this.repo.findOrderById(orderId);
    if (!order) {
      throw new ApiError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
    }

    const curr = String(order.order_status).toUpperCase();
    const validTransitions = {
      PENDING: ['CANCELLED'],
      PACKING: ['SHIPPING', 'CANCELLED'],
      SHIPPING: ['DELIVERED'],
      DELIVERED: ['RECEIVED'],
    };
    if (!validTransitions[curr]?.includes(nextStatus)) {
      throw new ApiError(
        400,
        `Chuyển trạng thái không hợp lệ: ${curr} -> ${nextStatus}`,
        'INVALID_ORDER_TRANSITION'
      );
    }

    if (nextStatus === 'CANCELLED') {
      return await this.cancelOrder(managerUser, orderId, payload.reason || 'Quản lý hủy đơn');
    }

    if (nextStatus === 'SHIPPING') {
      const carrierName = payload.externalCarrierName ?? payload.external_carrier_name ?? null;
      const trackCode = payload.trackingCode ?? payload.tracking_code ?? null;
      await this.dataSource.query(
        `UPDATE dbo.shop_orders
         SET order_status = N'SHIPPING',
             external_carrier_name = @1,
             tracking_code = @2,
             shipped_at = SYSDATETIME(),
             processed_by_user_id = @3,
             updated_at = SYSDATETIME()
         WHERE shop_order_id = @0;
         INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (@3, N'QL', N'WAREHOUSE_SHOP_PO', N'SHOP_ORDER_STATUS_UPDATE', N'dbo.shop_orders', @4, @5, N'{"order_status":"SHIPPING"}', N'Bàn giao đơn hàng sang vận chuyển', @6, SYSDATETIME());`,
        [
          Number(orderId),
          carrierName,
          trackCode,
          Number(managerUser.id),
          String(orderId),
          JSON.stringify({ order_status: curr }),
          getClientIp(),
        ]
      );
      await this.notifyCustomer({
        customerId: Number(order.customer_id),
        type: 'ORDER_SHIPPING',
        title: `Đơn hàng ${order.order_code} đang được giao`,
        content: `Đơn hàng đang trên đường giao${carrierName ? ` (${carrierName})` : ''}${trackCode ? ` · Mã vận đơn: ${trackCode}` : ''}.`,
        refType: 'SHOP_ORDER',
        refId: order.order_code,
      });
    } else if (nextStatus === 'DELIVERED') {
      await this.dataSource.query(
        `UPDATE dbo.shop_orders
         SET order_status = N'DELIVERED',
             delivered_at = SYSDATETIME(),
             payment_status = CASE WHEN payment_method = N'COD' THEN N'PAID' ELSE payment_status END,
             paid_at = CASE WHEN payment_method = N'COD' AND paid_at IS NULL THEN SYSDATETIME() ELSE paid_at END,
             processed_by_user_id = @1,
             updated_at = SYSDATETIME()
         WHERE shop_order_id = @0;
         INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (@1, N'QL', N'WAREHOUSE_SHOP_PO', N'SHOP_ORDER_STATUS_UPDATE', N'dbo.shop_orders', @2, @3, N'{"order_status":"DELIVERED"}', N'Xác nhận giao hàng thành công', @4, SYSDATETIME());`,
        [Number(orderId), Number(managerUser.id), String(orderId), JSON.stringify({ order_status: curr }), getClientIp()]
      );
      await this.notifyCustomer({
        customerId: Number(order.customer_id),
        type: 'ORDER_DELIVERED',
        title: `Đơn hàng ${order.order_code} đã giao thành công`,
        content: 'Vui lòng kiểm tra kiện hàng và bấm "Đã nhận hàng" hoặc gửi yêu cầu đổi trả nếu cần.',
        refType: 'SHOP_ORDER',
        refId: order.order_code,
      });
    } else if (nextStatus === 'RECEIVED') {
      await this.dataSource.query(
        `UPDATE dbo.shop_orders
         SET order_status = N'RECEIVED',
             received_at = SYSDATETIME(),
             payment_status = CASE WHEN payment_method = N'COD' THEN N'PAID' ELSE payment_status END,
             paid_at = CASE WHEN payment_method = N'COD' AND paid_at IS NULL THEN SYSDATETIME() ELSE paid_at END,
             processed_by_user_id = @1,
             updated_at = SYSDATETIME()
         WHERE shop_order_id = @0;
         INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (@1, N'QL', N'WAREHOUSE_SHOP_PO', N'SHOP_ORDER_STATUS_UPDATE', N'dbo.shop_orders', @2, @3, N'{"order_status":"RECEIVED"}', N'Xác nhận khách đã nhận hàng', @4, SYSDATETIME());`,
        [Number(orderId), Number(managerUser.id), String(orderId), JSON.stringify({ order_status: curr }), getClientIp()]
      );
      await this.notifyCustomer({
        customerId: Number(order.customer_id),
        type: 'ORDER_RECEIVED',
        title: `Hoàn tất đơn hàng ${order.order_code}`,
        content: 'Cảm ơn bạn đã mua sắm tại Animora! Bạn có thể đánh giá sản phẩm đã mua.',
        refType: 'SHOP_ORDER',
        refId: order.order_code,
        dedupeByTypeAndRef: true,
      });
    }

    return await this.repo.findOrderById(orderId);
  }

  // ==================== RETURNS ====================
  async createReturnRequest(user, payload) {
    const customer = await this.requireCustomer(user.id);
    const shopOrderId = Number(payload.shopOrderId ?? payload.shop_order_id);
    const reasonType = String(payload.reasonType ?? payload.reason_type ?? 'DEFECTIVE').toUpperCase();
    const reasonDetail = String(payload.reasonDetail ?? payload.reason_detail ?? '').trim();
    const items = Array.isArray(payload.items) ? payload.items : [];

    if (!['DEFECTIVE', 'WRONG_ITEM', 'CUSTOMER_CHANGE'].includes(reasonType)) {
      throw new ApiError(400, 'Loại lý do đổi trả không hợp lệ', 'INVALID_RETURN_REASON');
    }
    if (!reasonDetail || items.length === 0) {
      throw new ApiError(400, 'Vui lòng cung cấp lý do và ít nhất 1 sản phẩm đổi trả', 'INVALID_RETURN_PAYLOAD');
    }

    const order = await this.repo.findOrderById(shopOrderId);
    if (!order) {
      throw new ApiError(404, 'Không tìm thấy đơn hàng để đổi trả', 'ORDER_NOT_FOUND');
    }
    if (Number(order.customer_id) !== Number(customer.customer_id)) {
      throw new ApiError(403, 'Bạn không có quyền gửi yêu cầu đổi trả cho đơn hàng này', 'FORBIDDEN');
    }
    if (!['DELIVERED', 'RECEIVED'].includes(String(order.order_status).toUpperCase())) {
      throw new ApiError(
        400,
        'Chỉ được yêu cầu đổi trả với đơn hàng đã giao (DELIVERED/RECEIVED)',
        'RETURN_NOT_ELIGIBLE'
      );
    }

    const evidenceUrls = payload.evidenceUrls ?? payload.evidence_urls ?? null;
    const evidenceJson = Array.isArray(evidenceUrls) ? JSON.stringify(evidenceUrls) : null;
    const orderItemMap = new Map(order.items.map((it) => [Number(it.shop_order_item_id), it]));

    return await this.dataSource.transaction(async (manager) => {
      // Chống gửi trùng phiếu đổi trả đang chờ duyệt hoặc đã được duyệt cho cùng đơn hàng
      const existingReturns = await manager.query(
        `SELECT TOP 1 return_request_id, return_status
         FROM dbo.return_requests
         WHERE shop_order_id = @0
           AND return_status IN (N'PENDING', N'APPROVED', N'COMPLETED')`,
        [shopOrderId]
      );
      if (existingReturns?.length > 0) {
        throw new ApiError(
          409,
          'Đơn hàng này đã có phiếu yêu cầu đổi trả đang xử lý hoặc đã được duyệt trước đó',
          'RETURN_ALREADY_EXISTS'
        );
      }

      let totalRefund = 0;
      const preparedItems = [];
      for (const reqItem of items) {
        const oiId = Number(reqItem.shopOrderItemId ?? reqItem.shop_order_item_id);
        const qty = Number(reqItem.returnQuantity ?? reqItem.return_quantity ?? 1);
        const cond = String(reqItem.itemCondition ?? reqItem.item_condition ?? 'INTACT').toUpperCase();
        const orderItem = orderItemMap.get(oiId);
        if (!orderItem) {
          throw new ApiError(400, `Dòng sản phẩm #${oiId} không thuộc đơn hàng`, 'INVALID_ORDER_ITEM');
        }
        if (qty <= 0 || qty > Number(orderItem.quantity)) {
          throw new ApiError(400, 'Số lượng đổi trả vượt quá số lượng đã mua', 'INVALID_RETURN_QTY');
        }
        if (!['INTACT', 'DEFECTIVE'].includes(cond)) {
          throw new ApiError(400, 'Tình trạng hàng trả chỉ chấp nhận INTACT hoặc DEFECTIVE', 'INVALID_CONDITION');
        }
        const refundLine = Number(orderItem.unit_price) * qty;
        totalRefund += refundLine;
        preparedItems.push({ oiId, qty, cond, refundLine });
      }

      // Không hoàn vượt quá số tiền hàng thực tế khách đã thanh toán sau giảm giá voucher
      const paidGoodsAmount = Math.max(
        0,
        Number(order.total_amount ?? totalRefund) - Number(order.shipping_fee ?? 0)
      );
      if (order.total_amount !== undefined && order.total_amount !== null) {
        totalRefund = Math.min(totalRefund, paidGoodsAmount);
      }

      const retCode = `RET-${dayjs().format('YYYYMMDD')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const insertedReq = await manager.query(
        `INSERT INTO dbo.return_requests (
           return_code, shop_order_id, customer_id, reason_type, reason_detail,
           evidence_urls_json, refund_amount, return_status
         )
         OUTPUT INSERTED.return_request_id
         VALUES (@0, @1, @2, @3, @4, @5, @6, N'PENDING')`,
        [retCode, shopOrderId, Number(customer.customer_id), reasonType, reasonDetail, evidenceJson, totalRefund]
      );
      const returnRequestId = Number(insertedReq[0].return_request_id);

      for (const it of preparedItems) {
        await manager.query(
          `INSERT INTO dbo.return_request_items (
             return_request_id, shop_order_item_id, return_quantity, item_condition, refund_line_amount
           )
           VALUES (@0, @1, @2, @3, @4)`,
          [returnRequestId, it.oiId, it.qty, it.cond, it.refundLine]
        );
      }

      await this.recordShopAudit(
        {
          actor_user_id: Number(user.id),
          actor_role: 'KH',
          action_code: 'RETURN_REQUEST_CREATE',
          entity_name: 'return_requests',
          entity_id: String(returnRequestId),
          new_values: {
            shop_order_id: shopOrderId,
            reason_type: reasonType,
            refund_amount: totalRefund,
            item_count: preparedItems.length,
          },
          reason: reasonDetail,
        },
        manager
      );

      await this.notifyCustomer(
        {
          userId: Number(user.id),
          type: 'ORDER_RETURN_REQUESTED',
          title: `Đã tiếp nhận yêu cầu đổi trả ${retCode}`,
          content: `Đơn hàng ${order.order_code} · Dự kiến hoàn ${formatVnd(totalRefund)}. Quản lý sẽ xem xét và phản hồi sớm.`,
          refType: 'RETURN_REQUEST',
          refId: order.order_code,
        },
        manager
      );

      return await this.repo.findReturnRequestById(returnRequestId, manager);
    });
  }

  async listReturns(user, query = {}) {
    const role = String(user.role_code || user.role || 'KH').toUpperCase();
    const isManager = role === 'QL' || role === 'AD';
    let customerId = null;
    if (!isManager) {
      const customer = await this.requireCustomer(user.id);
      customerId = customer.customer_id;
    }
    return await this.repo.listReturns({ customerId, status: query.status || null });
  }

  async reviewReturnByManager(managerUser, returnRequestId, payload) {
    const decision = String(
      payload.returnStatus ?? payload.return_status ?? payload.decision ?? ''
    )
      .trim()
      .toUpperCase();
    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      throw new ApiError(400, 'Trạng thái duyệt chỉ chấp nhận APPROVED hoặc REJECTED', 'INVALID_RETURN_STATUS');
    }
    const rawDisposition = String(
      payload.stockDisposition ??
        payload.stock_disposition ??
        payload.defaultItemCondition ??
        ''
    )
      .trim()
      .toLowerCase();
    const dispositionCondition =
      rawDisposition === 'defective_writeoff' ||
      rawDisposition === 'defective_no_restock' ||
      rawDisposition === 'defective'
        ? 'DEFECTIVE'
        : rawDisposition === 'restock_sellable' || rawDisposition === 'intact'
          ? 'INTACT'
          : null;
    const exceptionReason = String(payload.exceptionReason ?? payload.exception_reason ?? '').trim() || null;
    const rawNote = String(payload.reviewNote ?? payload.review_note ?? '').trim() || null;
    const reviewNote = exceptionReason
      ? rawNote
        ? `${rawNote} [Ngoại lệ >7 ngày: ${exceptionReason}]`
        : `[Ngoại lệ >7 ngày: ${exceptionReason}]`
      : rawNote;
    const itemOverrides = new Map(
      (Array.isArray(payload.items) ? payload.items : []).map((it) => [
        Number(it.returnRequestItemId ?? it.return_request_item_id),
        String(it.itemCondition ?? it.item_condition ?? 'INTACT').toUpperCase(),
      ])
    );

    return await this.dataSource.transaction(async (manager) => {
      const retReq = await this.repo.findReturnRequestById(returnRequestId, manager);
      if (!retReq) {
        throw new ApiError(404, 'Không tìm thấy phiếu đổi trả', 'RETURN_NOT_FOUND');
      }
      if (String(retReq.return_status).toUpperCase() !== 'PENDING') {
        throw new ApiError(400, 'Phiếu đổi trả đã được xử lý trước đó', 'RETURN_ALREADY_REVIEWED');
      }

      if (decision === 'APPROVED') {
        const ordRows = await manager.query(
          `SELECT delivered_at, received_at, created_at, voucher_id, user_voucher_id
           FROM dbo.shop_orders WHERE shop_order_id = @0`,
          [Number(retReq.shop_order_id)]
        );
        const ordRow = ordRows?.[0] || {};
        const refDate = ordRow.delivered_at || ordRow.received_at || ordRow.created_at;
        if (refDate && dayjs().diff(dayjs(refDate), 'day') > 7 && (!exceptionReason || exceptionReason.length < 5)) {
          throw new ApiError(
            400,
            'Đơn hàng đã giao quá 7 ngày — Quản lý bắt buộc nhập lý do ngoại lệ (exceptionReason tối thiểu 5 ký tự) để duyệt đổi trả',
            'RETURN_OVER_7_DAYS_REQUIRES_EXCEPTION'
          );
        }
        for (const item of retReq.items) {
          const finalCond =
            itemOverrides.get(Number(item.return_request_item_id)) ||
            dispositionCondition ||
            item.item_condition;
          if (finalCond !== item.item_condition) {
            await manager.query(
              `UPDATE dbo.return_request_items SET item_condition = @1 WHERE return_request_item_id = @0`,
              [Number(item.return_request_item_id), finalCond]
            );
          }

          const prodRows = await manager.query(
            `SELECT product_id, stock_quantity, defective_quantity
             FROM dbo.products WITH (UPDLOCK, ROWLOCK)
             WHERE product_id = @0`,
            [Number(item.product_id)]
          );
          const prod = prodRows?.[0];
          const stockBefore = Number(prod.stock_quantity);

          if (finalCond === 'INTACT') {
            const stockAfter = stockBefore + Number(item.return_quantity);
            await manager.query(
              `UPDATE dbo.products SET stock_quantity = @1, updated_at = SYSDATETIME() WHERE product_id = @0`,
              [Number(item.product_id), stockAfter]
            );
            await manager.query(
              `INSERT INTO dbo.stock_movements (
                 product_id, movement_type, quantity_delta, defective_quantity_delta,
                 stock_before, stock_after, reference_type, reference_id,
                 idempotency_key, reason, created_by_user_id
               )
               VALUES (@0, N'SALE_RETURN', @1, 0, @2, @3, N'RETURN_REQUEST', @4, @5, @6, @7)`,
              [
                Number(item.product_id),
                Number(item.return_quantity),
                stockBefore,
                stockAfter,
                Number(returnRequestId),
                `RET-INTACT-${returnRequestId}-${item.return_request_item_id}`,
                reviewNote || `Hoàn kho nguyên vẹn phiếu ${retReq.return_code}`,
                Number(managerUser.id),
              ]
            );
          } else {
            await manager.query(
              `UPDATE dbo.products SET defective_quantity = defective_quantity + @1, updated_at = SYSDATETIME() WHERE product_id = @0`,
              [Number(item.product_id), Number(item.return_quantity)]
            );
            await manager.query(
              `INSERT INTO dbo.stock_movements (
                 product_id, movement_type, quantity_delta, defective_quantity_delta,
                 stock_before, stock_after, reference_type, reference_id,
                 idempotency_key, reason, created_by_user_id
               )
               VALUES (@0, N'DEFECTIVE_RETURN', 0, @1, @2, @2, N'RETURN_REQUEST', @3, @4, @5, @6)`,
              [
                Number(item.product_id),
                Number(item.return_quantity),
                stockBefore,
                Number(returnRequestId),
                `RET-DEF-${returnRequestId}-${item.return_request_item_id}`,
                reviewNote || `Ghi nhận hàng lỗi phiếu ${retReq.return_code}`,
                Number(managerUser.id),
              ]
            );
          }
        }

        await manager.query(
          `UPDATE dbo.shop_orders
           SET order_status = N'RETURNED',
               payment_status = CASE WHEN payment_status = N'PAID' THEN N'REFUNDED' ELSE payment_status END,
               updated_at = SYSDATETIME()
           WHERE shop_order_id = @0`,
          [Number(retReq.shop_order_id)]
        );

        // Hoàn lại lượt sử dụng Voucher cho đơn hàng đổi trả thành công (Phan_tich_nghiep_vu.md Mục 6.3)
        if (ordRow.voucher_id) {
          await manager.query(
            `UPDATE dbo.vouchers
             SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END,
                 row_version = row_version + 1
             WHERE voucher_id = @0`,
            [Number(ordRow.voucher_id)]
          );
        }
        if (ordRow.user_voucher_id) {
          await manager.query(
            `UPDATE dbo.user_vouchers
             SET voucher_status = N'UNUSED', used_at = NULL
             WHERE user_voucher_id = @0`,
            [Number(ordRow.user_voucher_id)]
          );
        }
      }

      await manager.query(
        `UPDATE dbo.return_requests
         SET return_status = @1, reviewed_by_user_id = @2, reviewed_at = SYSDATETIME(),
             review_note = @3, updated_at = SYSDATETIME()
         WHERE return_request_id = @0;
         INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (@2, N'QL', N'WAREHOUSE_SHOP_PO', N'RETURN_REVIEW', N'dbo.return_requests', @4, N'{"return_status":"PENDING"}', @5, @3, @6, SYSDATETIME());`,
        [
          Number(returnRequestId),
          decision,
          Number(managerUser.id),
          reviewNote,
          String(returnRequestId),
          JSON.stringify({
            return_status: decision,
            stock_disposition: dispositionCondition || 'ITEM_DEFAULT',
          }),
          getClientIp(),
        ]
      );

      await this.notifyCustomer(
        {
          customerId: Number(retReq.customer_id),
          severity: decision === 'APPROVED' ? 'INFO' : 'WARNING',
          type: decision === 'APPROVED' ? 'ORDER_RETURN_APPROVED' : 'ORDER_RETURN_REJECTED',
          title:
            decision === 'APPROVED'
              ? `Yêu cầu đổi trả đơn ${retReq.order_code} đã được duyệt`
              : `Yêu cầu đổi trả đơn ${retReq.order_code} bị từ chối`,
          content:
            decision === 'APPROVED'
              ? `Phiếu ${retReq.return_code} đã được phê duyệt (${formatVnd(retReq.refund_amount)}).${reviewNote ? ` Ghi chú: ${reviewNote}` : ''}`
              : `Phiếu ${retReq.return_code} chưa đạt điều kiện đổi trả.${reviewNote ? ` Lý do: ${reviewNote}` : ''}`,
          refType: 'SHOP_ORDER',
          refId: retReq.order_code,
        },
        manager
      );

      return await this.repo.findReturnRequestById(returnRequestId, manager);
    });
  }

  // ==================== REVIEWS ====================
  async createProductReview(user, payload) {
    const customer = await this.requireCustomer(user.id);
    const rawItemId = Number(payload.shopOrderItemId ?? payload.shop_order_item_id);
    const rawOrderId = Number(payload.shopOrderId ?? payload.shop_order_id);
    const rawProductId = Number(payload.productId ?? payload.product_id);
    const rating = Number(payload.rating);
    const comment = String(payload.comment ?? '').trim() || null;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ApiError(400, 'Số sao đánh giá phải từ 1 đến 5', 'INVALID_RATING');
    }

    let itemRows = [];
    if (Number.isInteger(rawItemId) && rawItemId > 0) {
      itemRows = await this.dataSource.query(
        `SELECT oi.shop_order_item_id, oi.product_id, o.customer_id, o.order_status
         FROM dbo.shop_order_items oi
         INNER JOIN dbo.shop_orders o ON o.shop_order_id = oi.shop_order_id
         WHERE oi.shop_order_item_id = @0`,
        [rawItemId]
      );
    } else if (
      Number.isInteger(rawOrderId) &&
      rawOrderId > 0 &&
      Number.isInteger(rawProductId) &&
      rawProductId > 0
    ) {
      itemRows = await this.dataSource.query(
        `SELECT TOP 1 oi.shop_order_item_id, oi.product_id, o.customer_id, o.order_status
         FROM dbo.shop_order_items oi
         INNER JOIN dbo.shop_orders o ON o.shop_order_id = oi.shop_order_id
         WHERE oi.shop_order_id = @0 AND oi.product_id = @1
         ORDER BY oi.shop_order_item_id ASC`,
        [rawOrderId, rawProductId]
      );
    }

    const item = itemRows?.[0];
    if (!item) {
      throw new ApiError(404, 'Không tìm thấy sản phẩm đã mua', 'ORDER_ITEM_NOT_FOUND');
    }
    const shopOrderItemId = Number(item.shop_order_item_id);
    if (Number(item.customer_id) !== Number(customer.customer_id)) {
      throw new ApiError(403, 'Bạn chỉ được đánh giá sản phẩm trong đơn hàng của chính mình', 'FORBIDDEN');
    }
    if (!['DELIVERED', 'RECEIVED'].includes(String(item.order_status).toUpperCase())) {
      throw new ApiError(400, 'Chỉ được đánh giá sau khi đơn hàng đã giao thành công', 'REVIEW_NOT_ELIGIBLE');
    }

    const dup = await this.dataSource.query(
      `SELECT TOP 1 product_review_id FROM dbo.product_reviews WHERE shop_order_item_id = @0`,
      [shopOrderItemId]
    );
    if (dup?.length > 0) {
      throw new ApiError(409, 'Bạn đã đánh giá sản phẩm này trước đó', 'REVIEW_ALREADY_EXISTS');
    }

    const inserted = await this.dataSource.query(
      `INSERT INTO dbo.product_reviews (shop_order_item_id, product_id, customer_id, rating, comment, review_status)
       OUTPUT INSERTED.*
       VALUES (@0, @1, @2, @3, @4, N'PUBLISHED')`,
      [shopOrderItemId, Number(item.product_id), Number(customer.customer_id), rating, comment]
    );
    const row = inserted[0];
    await this.recordShopAudit({
      actor_user_id: Number(user.id),
      actor_role: 'KH',
      action_code: 'PRODUCT_REVIEW_CREATE',
      entity_name: 'product_reviews',
      entity_id: String(row.product_review_id),
      new_values: { product_id: Number(item.product_id), rating },
      reason: 'Khách hàng gửi đánh giá sản phẩm',
    });
    return {
      ...row,
      id: Number(row.product_review_id),
      review_id: Number(row.product_review_id),
      product_review_id: Number(row.product_review_id),
    };
  }

  async createServiceReview(user, payload) {
    const customer = await this.requireCustomer(user.id);
    const appointmentId = Number(payload.appointmentId ?? payload.appointment_id);
    const rating = Number(payload.rating);
    const comment = String(payload.comment ?? '').trim() || null;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ApiError(400, 'Số sao đánh giá phải từ 1 đến 5', 'INVALID_RATING');
    }

    const aptRows = await this.dataSource.query(
      `SELECT a.appointment_id, a.customer_id, a.appointment_status,
              (SELECT TOP 1 assigned_staff_user_id FROM dbo.appointment_items ai WHERE ai.appointment_id = a.appointment_id ORDER BY ai.sequence_order ASC) AS staff_user_id
       FROM dbo.appointments a
       WHERE a.appointment_id = @0`,
      [appointmentId]
    );
    const apt = aptRows?.[0];
    if (!apt) {
      throw new ApiError(404, 'Không tìm thấy lịch hẹn để đánh giá', 'APPOINTMENT_NOT_FOUND');
    }
    if (Number(apt.customer_id) !== Number(customer.customer_id)) {
      throw new ApiError(403, 'Bạn chỉ được đánh giá lịch hẹn của chính mình', 'FORBIDDEN');
    }
    if (String(apt.appointment_status).toUpperCase() !== 'COMPLETED') {
      throw new ApiError(400, 'Chỉ được đánh giá sau khi lịch hẹn đã hoàn thành (COMPLETED)', 'REVIEW_NOT_ELIGIBLE');
    }

    const dup = await this.dataSource.query(
      `SELECT TOP 1 review_id FROM dbo.service_reviews WHERE appointment_id = @0`,
      [appointmentId]
    );
    if (dup?.length > 0) {
      throw new ApiError(409, 'Lịch hẹn này đã được đánh giá trước đó', 'REVIEW_ALREADY_EXISTS');
    }

    const inserted = await this.dataSource.query(
      `INSERT INTO dbo.service_reviews (appointment_id, customer_id, staff_user_id, rating, comment, review_status)
       OUTPUT INSERTED.*
       VALUES (@0, @1, @2, @3, @4, N'PUBLISHED')`,
      [
        appointmentId,
        Number(customer.customer_id),
        apt.staff_user_id ? Number(apt.staff_user_id) : null,
        rating,
        comment,
      ]
    );
    const row = inserted[0];
    await this.recordShopAudit({
      audit_group: 'BOOKING_POS',
      actor_user_id: Number(user.id),
      actor_role: 'KH',
      action_code: 'SERVICE_REVIEW_CREATE',
      entity_name: 'service_reviews',
      entity_id: String(row.review_id),
      new_values: { appointment_id: appointmentId, rating },
      reason: 'Khách hàng gửi đánh giá dịch vụ sau hoàn thành',
    });
    return {
      ...row,
      id: Number(row.review_id),
      review_id: Number(row.review_id),
    };
  }

  async moderateReviewByManager(managerUser, reviewId, payload) {
    const nextStatus = String(payload.reviewStatus ?? payload.review_status ?? '').toUpperCase();
    if (!['PUBLISHED', 'HIDDEN'].includes(nextStatus)) {
      throw new ApiError(400, 'Trạng thái kiểm duyệt phải là PUBLISHED hoặc HIDDEN', 'INVALID_REVIEW_STATUS');
    }
    const reviewType = String(payload.reviewType ?? payload.review_type ?? '').toLowerCase();
    const reason = String(payload.reason ?? '').trim() || null;

    if (reviewType !== 'service') {
      const prodUpdated = await this.dataSource.query(
        `UPDATE dbo.product_reviews
         SET review_status = @1, moderated_by_user_id = @2, moderated_at = SYSDATETIME()
         OUTPUT INSERTED.*
         WHERE product_review_id = @0`,
        [Number(reviewId), nextStatus, Number(managerUser.id)]
      );
      if (prodUpdated?.length > 0) {
        await notificationRepo
          .createAuditLog({
            audit_group: 'WAREHOUSE_SHOP_PO',
            actor_user_id: managerUser.id,
            actor_role_code: managerUser.role_code || managerUser.role,
            action_code: 'MODERATE_PRODUCT_REVIEW',
            entity_name: 'product_reviews',
            entity_id: String(reviewId),
            new_values_json: { review_status: nextStatus },
            reason,
          })
          .catch(() => {});
        return prodUpdated[0];
      }
    }

    const svcUpdated = await this.dataSource.query(
      `UPDATE dbo.service_reviews
       SET review_status = @1, moderated_by_user_id = @2, moderated_at = SYSDATETIME()
       OUTPUT INSERTED.*
       WHERE review_id = @0`,
      [Number(reviewId), nextStatus, Number(managerUser.id)]
    );
    if (svcUpdated?.length > 0) {
      await notificationRepo
        .createAuditLog({
          audit_group: 'CLINICAL_CARE',
          actor_user_id: managerUser.id,
          actor_role_code: managerUser.role_code || managerUser.role,
          action_code: 'MODERATE_SERVICE_REVIEW',
          entity_name: 'service_reviews',
          entity_id: String(reviewId),
          new_values_json: { review_status: nextStatus },
          reason,
        })
        .catch(() => {});
      return svcUpdated[0];
    }

    throw new ApiError(404, 'Không tìm thấy đánh giá cần kiểm duyệt', 'REVIEW_NOT_FOUND');
  }

  async getProductReviews(productId) {
    return await this.repo.findPublishedProductReviews(productId);
  }
}

export const shopCommerceService = new ShopCommerceService();
export default shopCommerceService;
