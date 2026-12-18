import crypto from 'crypto';
import dayjs from 'dayjs';
import { AppDataSource } from '../config/data-source.js';

function genCode(prefix) {
  const d = dayjs().format('YYYYMMDD');
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${d}-${rnd}`;
}

/**
 * ShopCommerceRepository — 100% SQL Server 2022 (`Animora.sql`):
 * `dbo.cart_items`, `dbo.shop_orders`, `dbo.shop_order_items`,
 * `dbo.return_requests`, `dbo.return_request_items`,
 * `dbo.product_reviews`, `dbo.service_reviews`, `dbo.stock_movements`,
 * `dbo.vouchers`, `dbo.user_vouchers`, `dbo.prescriptions`, `dbo.prescription_items`.
 */
export class ShopCommerceRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  async resolveCustomerByUserId(userId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT c.customer_id, c.user_id, c.is_walk_in, c.is_postpaid_locked,
              u.full_name, u.phone_number, u.email
       FROM dbo.customers c
       INNER JOIN dbo.users u ON u.user_id = c.user_id
       WHERE c.user_id = @0`,
      [Number(userId)]
    );
    return rows?.[0] || null;
  }

  // ==================== CART ====================
  async getCartItemsByCustomer(customerId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT ci.cart_item_id, ci.customer_id, ci.product_id, ci.prescription_item_id,
              ci.quantity, ci.added_at, ci.updated_at,
              p.sku, p.product_code, p.product_name, p.brand, p.unit_name,
              p.product_type, p.thumbnail_url, p.unit_price, p.requires_prescription,
              p.stock_quantity, p.is_hidden,
              pi.prescription_id, pr.prescription_code, pr.severity_level, pr.max_refills, pr.used_refills
       FROM dbo.cart_items ci
       INNER JOIN dbo.products p ON p.product_id = ci.product_id
       LEFT JOIN dbo.prescription_items pi ON pi.prescription_item_id = ci.prescription_item_id
       LEFT JOIN dbo.prescriptions pr ON pr.prescription_id = pi.prescription_id
       WHERE ci.customer_id = @0
       ORDER BY ci.cart_item_id DESC`,
      [Number(customerId)]
    );
    return rows.map((r) => ({
      cart_item_id: Number(r.cart_item_id),
      cartItemId: Number(r.cart_item_id),
      id: Number(r.cart_item_id),
      customer_id: Number(r.customer_id),
      product_id: Number(r.product_id),
      productId: Number(r.product_id),
      prescription_item_id: r.prescription_item_id ? Number(r.prescription_item_id) : null,
      prescriptionItemId: r.prescription_item_id ? Number(r.prescription_item_id) : null,
      prescription_id: r.prescription_id ? Number(r.prescription_id) : null,
      prescription_code: r.prescription_code || null,
      quantity: Number(r.quantity),
      sku: r.sku,
      product_code: r.product_code,
      product_name: r.product_name,
      brand: r.brand,
      unit_name: r.unit_name,
      product_type: r.product_type,
      thumbnail_url: r.thumbnail_url,
      unit_price: Number(r.unit_price),
      line_total: Number(r.unit_price) * Number(r.quantity),
      requires_prescription: Boolean(r.requires_prescription),
      stock_quantity: Number(r.stock_quantity),
      is_hidden: Boolean(r.is_hidden),
      added_at: r.added_at,
      updated_at: r.updated_at,
    }));
  }

  async findProductById(productId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT * FROM dbo.products WHERE product_id = @0`,
      [Number(productId)]
    );
    return rows?.[0] || null;
  }

  async upsertCartItem({ customerId, productId, quantity, prescriptionItemId = null }, manager = null) {
    const runner = manager || this.dataSource;
    const existing = await runner.query(
      `SELECT cart_item_id, quantity FROM dbo.cart_items
       WHERE customer_id = @0 AND product_id = @1
         AND ((@2 IS NULL AND prescription_item_id IS NULL) OR prescription_item_id = @2)`,
      [Number(customerId), Number(productId), prescriptionItemId ? Number(prescriptionItemId) : null]
    );

    if (existing?.length > 0) {
      const targetId = Number(existing[0].cart_item_id);
      const nextQty = Number(existing[0].quantity) + Number(quantity);
      await runner.query(
        `UPDATE dbo.cart_items
         SET quantity = @1, updated_at = SYSDATETIME()
         WHERE cart_item_id = @0`,
        [targetId, nextQty]
      );
      const rows = await runner.query(
        `SELECT * FROM dbo.cart_items WHERE cart_item_id = @0`,
        [targetId]
      );
      return rows?.[0];
    }

    const inserted = await runner.query(
      `INSERT INTO dbo.cart_items (customer_id, product_id, prescription_item_id, quantity)
       VALUES (@0, @1, @2, @3);
       SELECT SCOPE_IDENTITY() AS cart_item_id;`,
      [Number(customerId), Number(productId), prescriptionItemId ? Number(prescriptionItemId) : null, Number(quantity)]
    );
    const newId = Number(inserted?.[0]?.cart_item_id);
    const rows = await runner.query(
      `SELECT * FROM dbo.cart_items WHERE cart_item_id = @0`,
      [newId]
    );
    return rows?.[0];
  }

  async updateCartItemQty(cartItemId, customerId, quantity, manager = null) {
    const runner = manager || this.dataSource;
    const existing = await runner.query(
      `SELECT cart_item_id FROM dbo.cart_items WHERE cart_item_id = @0 AND customer_id = @1`,
      [Number(cartItemId), Number(customerId)]
    );
    if (!existing?.length) return null;
    await runner.query(
      `UPDATE dbo.cart_items
       SET quantity = @2, updated_at = SYSDATETIME()
       WHERE cart_item_id = @0 AND customer_id = @1`,
      [Number(cartItemId), Number(customerId), Number(quantity)]
    );
    const rows = await runner.query(
      `SELECT * FROM dbo.cart_items WHERE cart_item_id = @0`,
      [Number(cartItemId)]
    );
    return rows?.[0] || null;
  }

  async deleteCartItem(cartItemId, customerId, manager = null) {
    const runner = manager || this.dataSource;
    const existing = await runner.query(
      `SELECT cart_item_id FROM dbo.cart_items WHERE cart_item_id = @0 AND customer_id = @1`,
      [Number(cartItemId), Number(customerId)]
    );
    if (!existing?.length) return 0;
    await runner.query(
      `DELETE FROM dbo.cart_items WHERE cart_item_id = @0 AND customer_id = @1`,
      [Number(cartItemId), Number(customerId)]
    );
    return 1;
  }

  async clearCartByCustomer(customerId, productIds = null, manager = null) {
    const runner = manager || this.dataSource;
    if (Array.isArray(productIds) && productIds.length > 0) {
      const cleanIds = [...new Set(productIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
      if (cleanIds.length === 0) return;
      await runner.query(
        `DELETE FROM dbo.cart_items
         WHERE customer_id = @0
           AND product_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@1) j)`,
        [Number(customerId), JSON.stringify(cleanIds)]
      );
      return;
    }
    await runner.query(`DELETE FROM dbo.cart_items WHERE customer_id = @0`, [Number(customerId)]);
  }

  // ==================== ORDERS ====================
  async findPrescriptionItemDetail(prescriptionItemId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT pi.prescription_item_id, pi.prescription_id, pi.product_id, pi.quantity AS prescribed_qty,
              pr.prescription_code, pr.customer_id, pr.severity_level, pr.max_refills,
              pr.used_refills, pr.prescription_status, pr.valid_until
       FROM dbo.prescription_items pi
       INNER JOIN dbo.prescriptions pr ON pr.prescription_id = pi.prescription_id
       WHERE pi.prescription_item_id = @0`,
      [Number(prescriptionItemId)]
    );
    return rows?.[0] || null;
  }

  async findVoucherByCode(voucherCode, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT * FROM dbo.vouchers WHERE UPPER(voucher_code) = UPPER(@0)`,
      [String(voucherCode).trim()]
    );
    return rows?.[0] || null;
  }

  async createShopOrderHeader(data, manager) {
    const orderCode = genCode('ORD');
    const rows = await manager.query(
      `INSERT INTO dbo.shop_orders (
         order_code, customer_id, delivery_method, recipient_name, recipient_phone,
         shipping_address, subtotal_amount, voucher_id, user_voucher_id,
         discount_amount, shipping_fee, total_amount, payment_method, payment_status,
         order_status, customer_note
       )
       OUTPUT INSERTED.*
       VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, N'PENDING', @14)`,
      [
        orderCode,
        Number(data.customerId),
        data.deliveryMethod,
        data.recipientName,
        data.recipientPhone,
        data.shippingAddress || null,
        Number(data.subtotalAmount),
        data.voucherId ? Number(data.voucherId) : null,
        data.userVoucherId ? Number(data.userVoucherId) : null,
        Number(data.discountAmount || 0),
        Number(data.shippingFee || 0),
        Number(data.totalAmount),
        data.paymentMethod,
        data.paymentStatus || 'UNPAID',
        data.customerNote || null,
      ]
    );
    return rows?.[0];
  }

  async createShopOrderItem(item, manager) {
    const rows = await manager.query(
      `INSERT INTO dbo.shop_order_items (
         shop_order_id, product_id, prescription_id, prescription_item_id,
         product_name_snapshot, sku_snapshot, quantity, unit_price, line_total
       )
       OUTPUT INSERTED.*
       VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8)`,
      [
        Number(item.shopOrderId),
        Number(item.productId),
        item.prescriptionId ? Number(item.prescriptionId) : null,
        item.prescriptionItemId ? Number(item.prescriptionItemId) : null,
        item.productNameSnapshot,
        item.skuSnapshot,
        Number(item.quantity),
        Number(item.unitPrice),
        Number(item.lineTotal),
      ]
    );
    return rows?.[0];
  }

  async findOrderById(orderId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT o.*, u.full_name AS customer_name, u.email AS customer_email, u.phone_number AS customer_phone,
              v.voucher_code
       FROM dbo.shop_orders o
       INNER JOIN dbo.customers c ON c.customer_id = o.customer_id
       INNER JOIN dbo.users u ON u.user_id = c.user_id
       LEFT JOIN dbo.vouchers v ON v.voucher_id = o.voucher_id
       WHERE o.shop_order_id = @0`,
      [Number(orderId)]
    );
    if (!rows?.length) return null;
    const order = rows[0];
    const items = await runner.query(
      `SELECT oi.*, p.thumbnail_url, p.brand, p.unit_name, p.requires_prescription,
              pr.product_review_id, pr.rating AS review_rating, pr.comment AS review_comment,
              pr.review_status AS review_status, pr.created_at AS review_created_at
       FROM dbo.shop_order_items oi
       LEFT JOIN dbo.products p ON p.product_id = oi.product_id
       LEFT JOIN dbo.product_reviews pr ON pr.shop_order_item_id = oi.shop_order_item_id
       WHERE oi.shop_order_id = @0
       ORDER BY oi.shop_order_item_id ASC`,
      [Number(orderId)]
    );
    const returns = await runner.query(
      `SELECT * FROM dbo.return_requests WHERE shop_order_id = @0 ORDER BY return_request_id DESC`,
      [Number(orderId)]
    );
    const mappedItems = items.map((it) => ({
      ...it,
      shop_order_item_id: Number(it.shop_order_item_id),
      shopOrderItemId: Number(it.shop_order_item_id),
      product_id: Number(it.product_id),
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
      line_total: Number(it.line_total),
      requires_prescription: Boolean(it.requires_prescription),
      review: it.product_review_id
        ? {
            product_review_id: Number(it.product_review_id),
            shop_order_item_id: Number(it.shop_order_item_id),
            product_id: Number(it.product_id),
            rating: Number(it.review_rating),
            comment: it.review_comment ?? null,
            review_status: it.review_status ?? 'PUBLISHED',
            created_at: it.review_created_at ?? null,
          }
        : null,
    }));
    return {
      ...order,
      id: Number(order.shop_order_id),
      shop_order_id: Number(order.shop_order_id),
      shopOrderId: Number(order.shop_order_id),
      customer_id: Number(order.customer_id),
      subtotal_amount: Number(order.subtotal_amount),
      discount_amount: Number(order.discount_amount),
      shipping_fee: Number(order.shipping_fee),
      total_amount: Number(order.total_amount),
      items: mappedItems,
      reviews: mappedItems.map((it) => it.review).filter(Boolean),
      returns: returns || [],
    };
  }

  async listOrders({ customerId = null, status = null, limit = 50, offset = 0 } = {}, manager = null) {
    const runner = manager || this.dataSource;
    const customerIdParam =
      customerId !== null && customerId !== undefined ? Number(customerId) : null;
    const statusParam = status ? String(status).trim().toUpperCase() : null;
    const lim = Math.max(1, Math.min(Number(limit) || 50, 200));
    const off = Math.max(0, Number(offset) || 0);

    const rows = await runner.query(
      `SELECT o.*, u.full_name AS customer_name, u.email AS customer_email, u.phone_number AS customer_phone,
              v.voucher_code
       FROM dbo.shop_orders o
       INNER JOIN dbo.customers c ON c.customer_id = o.customer_id
       INNER JOIN dbo.users u ON u.user_id = c.user_id
       LEFT JOIN dbo.vouchers v ON v.voucher_id = o.voucher_id
       WHERE (@0 IS NULL OR o.customer_id = @0)
         AND (@1 IS NULL OR o.order_status = @1)
       ORDER BY o.created_at DESC, o.shop_order_id DESC
       OFFSET CAST(@2 AS INT) ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY`,
      [customerIdParam, statusParam, off, lim]
    );

    if (!rows.length) return [];
    const orderIds = [...new Set(rows.map((r) => Number(r.shop_order_id)).filter((n) => Number.isInteger(n) && n > 0))];
    const allItems =
      orderIds.length > 0
        ? await runner.query(
            `SELECT oi.*, p.thumbnail_url, p.brand, p.unit_name, p.requires_prescription,
                    pr.product_review_id, pr.rating AS review_rating, pr.comment AS review_comment,
                    pr.review_status AS review_status, pr.created_at AS review_created_at
             FROM dbo.shop_order_items oi
             LEFT JOIN dbo.products p ON p.product_id = oi.product_id
             LEFT JOIN dbo.product_reviews pr ON pr.shop_order_item_id = oi.shop_order_item_id
             WHERE oi.shop_order_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
             ORDER BY oi.shop_order_item_id ASC`,
            [JSON.stringify(orderIds)]
          )
        : [];

    const itemMap = new Map();
    for (const it of allItems) {
      const oid = Number(it.shop_order_id);
      if (!itemMap.has(oid)) itemMap.set(oid, []);
      itemMap.get(oid).push({
        ...it,
        shop_order_item_id: Number(it.shop_order_item_id),
        shopOrderItemId: Number(it.shop_order_item_id),
        product_id: Number(it.product_id),
        product_name: it.product_name_snapshot || it.product_name || null,
        quantity: Number(it.quantity),
        unit_price: Number(it.unit_price),
        line_total: Number(it.line_total),
        requires_prescription: Boolean(it.requires_prescription),
        review: it.product_review_id
          ? {
              product_review_id: Number(it.product_review_id),
              shop_order_item_id: Number(it.shop_order_item_id),
              product_id: Number(it.product_id),
              rating: Number(it.review_rating),
              comment: it.review_comment ?? null,
              review_status: it.review_status ?? 'PUBLISHED',
              created_at: it.review_created_at ?? null,
            }
          : null,
      });
    }

    return rows.map((order) => {
      const orderItems = itemMap.get(Number(order.shop_order_id)) || [];
      return {
        ...order,
        id: Number(order.shop_order_id),
        shop_order_id: Number(order.shop_order_id),
        shopOrderId: Number(order.shop_order_id),
        customer_id: Number(order.customer_id),
        subtotal_amount: Number(order.subtotal_amount),
        discount_amount: Number(order.discount_amount),
        shipping_fee: Number(order.shipping_fee),
        total_amount: Number(order.total_amount),
        items: orderItems,
        reviews: orderItems.map((it) => it.review).filter(Boolean),
      };
    });
  }

  // ==================== RETURNS ====================
  async findReturnRequestById(returnRequestId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT rr.*, o.order_code, o.order_status, o.payment_status, u.full_name AS customer_name
       FROM dbo.return_requests rr
       INNER JOIN dbo.shop_orders o ON o.shop_order_id = rr.shop_order_id
       INNER JOIN dbo.customers c ON c.customer_id = rr.customer_id
       INNER JOIN dbo.users u ON u.user_id = c.user_id
       WHERE rr.return_request_id = @0`,
      [Number(returnRequestId)]
    );
    if (!rows?.length) return null;
    const reqRow = rows[0];
    const items = await runner.query(
      `SELECT rri.*, oi.product_id, oi.product_name_snapshot, oi.sku_snapshot, oi.unit_price, oi.quantity AS ordered_quantity
       FROM dbo.return_request_items rri
       INNER JOIN dbo.shop_order_items oi ON oi.shop_order_item_id = rri.shop_order_item_id
       WHERE rri.return_request_id = @0
       ORDER BY rri.return_request_item_id ASC`,
      [Number(returnRequestId)]
    );
    return {
      ...reqRow,
      id: Number(reqRow.return_request_id),
      return_request_id: Number(reqRow.return_request_id),
      returnRequestId: Number(reqRow.return_request_id),
      refund_amount: Number(reqRow.refund_amount),
      items: items.map((it) => ({
        ...it,
        return_request_item_id: Number(it.return_request_item_id),
        returnRequestItemId: Number(it.return_request_item_id),
        shop_order_item_id: Number(it.shop_order_item_id),
        product_id: Number(it.product_id),
        return_quantity: Number(it.return_quantity),
        refund_line_amount: Number(it.refund_line_amount),
      })),
    };
  }

  async listReturns({ customerId = null, status = null } = {}, manager = null) {
    const runner = manager || this.dataSource;
    const customerIdParam =
      customerId !== null && customerId !== undefined ? Number(customerId) : null;
    const statusParam = status ? String(status).trim().toUpperCase() : null;

    const rows = await runner.query(
      `SELECT rr.*, o.order_code, o.recipient_phone, u.full_name AS customer_name, u.phone_number AS customer_phone
       FROM dbo.return_requests rr
       INNER JOIN dbo.shop_orders o ON o.shop_order_id = rr.shop_order_id
       INNER JOIN dbo.customers c ON c.customer_id = rr.customer_id
       INNER JOIN dbo.users u ON u.user_id = c.user_id
       WHERE (@0 IS NULL OR rr.customer_id = @0)
         AND (@1 IS NULL OR rr.return_status = @1)
       ORDER BY rr.created_at DESC`,
      [customerIdParam, statusParam]
    );
    if (!rows.length) return [];

    const reqIds = [...new Set(rows.map((r) => Number(r.return_request_id)).filter((n) => Number.isInteger(n) && n > 0))];
    const allItems =
      reqIds.length > 0
        ? await runner.query(
            `SELECT rri.*, oi.product_id, oi.product_name_snapshot, oi.sku_snapshot, oi.unit_price, oi.quantity AS ordered_quantity
             FROM dbo.return_request_items rri
             INNER JOIN dbo.shop_order_items oi ON oi.shop_order_item_id = rri.shop_order_item_id
             WHERE rri.return_request_id IN (SELECT TRY_CAST(j.[value] AS BIGINT) FROM OPENJSON(@0) j)
             ORDER BY rri.return_request_item_id ASC`,
            [JSON.stringify(reqIds)]
          )
        : [];
    const itemsByReq = new Map();
    for (const it of allItems) {
      const rid = Number(it.return_request_id);
      if (!itemsByReq.has(rid)) itemsByReq.set(rid, []);
      itemsByReq.get(rid).push({
        ...it,
        return_request_item_id: Number(it.return_request_item_id),
        returnRequestItemId: Number(it.return_request_item_id),
        shop_order_item_id: Number(it.shop_order_item_id),
        product_id: Number(it.product_id),
        return_quantity: Number(it.return_quantity),
        refund_line_amount: Number(it.refund_line_amount),
      });
    }

    return rows.map((r) => {
      const rid = Number(r.return_request_id);
      const reqItems = itemsByReq.get(rid) || [];
      const summaryProductName =
        reqItems
          .map((it) =>
            it.product_name_snapshot
              ? `${it.product_name_snapshot} (x${it.return_quantity})`
              : null
          )
          .filter(Boolean)
          .join(', ') || null;
      return {
        ...r,
        id: rid,
        return_request_id: rid,
        refund_amount: Number(r.refund_amount),
        customer_phone: r.customer_phone || r.recipient_phone || '',
        product_name: summaryProductName,
        items: reqItems,
      };
    });
  }

  // ==================== REVIEWS ====================
  async findPublishedProductReviews(productId, manager = null) {
    const runner = manager || this.dataSource;
    const rows = await runner.query(
      `SELECT pr.product_review_id, pr.shop_order_item_id, pr.product_id, pr.customer_id,
              pr.rating, pr.comment, pr.review_status, pr.created_at,
              u.full_name AS customer_name
       FROM dbo.product_reviews pr
       INNER JOIN dbo.customers c ON c.customer_id = pr.customer_id
       INNER JOIN dbo.users u ON u.user_id = c.user_id
       WHERE pr.product_id = @0 AND pr.review_status = N'PUBLISHED'
       ORDER BY pr.created_at DESC`,
      [Number(productId)]
    );
    return rows.map((r) => ({
      product_review_id: Number(r.product_review_id),
      review_id: Number(r.product_review_id),
      id: Number(r.product_review_id),
      product_id: Number(r.product_id),
      rating: Number(r.rating),
      comment: r.comment,
      author: r.customer_name,
      customer_name: r.customer_name,
      review_status: r.review_status,
      created_at: r.created_at,
    }));
  }
}

export const shopCommerceRepository = new ShopCommerceRepository();
export default shopCommerceRepository;
