// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';

export class SupplierRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  /**
   * Tra cứu thông tin nhà cung cấp theo user_id
   */
  async findSupplierByUserId(userId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        s.supplier_id,
        s.user_id,
        s.supplier_code,
        s.supplier_name,
        s.contact_person,
        s.phone_number,
        s.email,
        s.address,
        s.tax_code,
        s.is_default_pharma,
        s.is_active,
        s.created_at,
        s.updated_at,
        u.full_name AS account_owner_name,
        u.account_status
      FROM dbo.suppliers s
      JOIN dbo.users u ON s.user_id = u.user_id
      WHERE s.user_id = @0
    `;
    const res = await mgr.query(query, [userId]);
    return res[0] || null;
  }

  /**
   * Tra cứu thông tin nhà cung cấp theo supplier_id
   */
  async findSupplierById(supplierId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        s.supplier_id,
        s.user_id,
        s.supplier_code,
        s.supplier_name,
        s.contact_person,
        s.phone_number,
        s.email,
        s.address,
        s.tax_code,
        s.is_default_pharma,
        s.is_active,
        s.created_at,
        s.updated_at
      FROM dbo.suppliers s
      WHERE s.supplier_id = @0
    `;
    const res = await mgr.query(query, [supplierId]);
    return res[0] || null;
  }

  /**
   * Cập nhật thông tin liên hệ nhà cung cấp
   */
  async updateSupplierProfile(supplierId, { contactPerson, phoneNumber, address, taxCode }, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      UPDATE dbo.suppliers
      SET contact_person = COALESCE(@0, contact_person),
          phone_number = COALESCE(@1, phone_number),
          address = COALESCE(@2, address),
          tax_code = COALESCE(@3, tax_code),
          updated_at = SYSDATETIME()
      WHERE supplier_id = @4
    `;
    await mgr.query(query, [contactPerson, phoneNumber, address, taxCode, supplierId]);
    return await this.findSupplierById(supplierId, mgr);
  }

  /**
   * Danh sách đơn đặt hàng PO gửi tới Nhà cung cấp này
   */
  async findPurchaseOrders({ supplierId, status, fromDate, toDate, limit = 50, offset = 0, manager = null }) {
    const mgr = manager || this.dataSource;
    const whereClauses = [`po.supplier_id = @0`];
    const params = [supplierId];
    let pIdx = 1;

    if (status) {
      whereClauses.push(`po.po_status = @${pIdx++}`);
      params.push(status);
    }

    if (fromDate) {
      whereClauses.push(`po.created_at >= @${pIdx++}`);
      params.push(fromDate);
    }

    if (toDate) {
      whereClauses.push(`po.created_at <= @${pIdx++}`);
      params.push(toDate);
    }

    const whereSql = whereClauses.join(' AND ');

    const query = `
      SELECT 
        po.po_id,
        po.po_code,
        po.supplier_id,
        po.created_by_ql_id,
        u.full_name AS created_by_ql_name,
        po.po_status,
        po.expected_delivery_date,
        po.total_amount,
        po.supplier_has_adjustment,
        po.supplier_note,
        po.ql_accepted_adjustment_by,
        po.ql_accepted_adjustment_at,
        po.sent_at,
        po.supplier_responded_at,
        po.shipped_at,
        po.received_at,
        po.stocked_at,
        po.notes,
        po.created_at,
        po.updated_at,
        (SELECT COUNT(*) FROM dbo.purchase_order_items poi WHERE poi.po_id = po.po_id) AS total_items
      FROM dbo.purchase_orders po
      LEFT JOIN dbo.users u ON po.created_by_ql_id = u.user_id
      WHERE ${whereSql}
      ORDER BY po.created_at DESC
      OFFSET ${Number(offset)} ROWS FETCH NEXT ${Number(limit)} ROWS ONLY
    `;

    return await mgr.query(query, params);
  }

  /**
   * Chi tiết đơn PO kèm danh sách sản phẩm và lịch sử trạng thái
   */
  async findPurchaseOrderById(poId, supplierId = null, manager = null) {
    const mgr = manager || this.dataSource;
    const whereClauses = [`po.po_id = @0`];
    const params = [poId];

    if (supplierId) {
      whereClauses.push(`po.supplier_id = @1`);
      params.push(supplierId);
    }

    const poQuery = `
      SELECT 
        po.po_id,
        po.po_code,
        po.supplier_id,
        s.supplier_name,
        s.supplier_code,
        po.created_by_ql_id,
        u.full_name AS created_by_ql_name,
        u.phone_number AS created_by_ql_phone,
        po.po_status,
        po.expected_delivery_date,
        po.total_amount,
        po.supplier_has_adjustment,
        po.supplier_note,
        po.ql_accepted_adjustment_by,
        po.ql_accepted_adjustment_at,
        po.sent_at,
        po.supplier_responded_at,
        po.shipped_at,
        po.received_at,
        po.stocked_at,
        po.notes,
        po.created_at,
        po.updated_at
      FROM dbo.purchase_orders po
      JOIN dbo.suppliers s ON po.supplier_id = s.supplier_id
      LEFT JOIN dbo.users u ON po.created_by_ql_id = u.user_id
      WHERE ${whereClauses.join(' AND ')}
    `;
    const poRes = await mgr.query(poQuery, params);
    const po = poRes[0] || null;
    if (!po) return null;

    // Lấy items
    const itemsQuery = `
      SELECT 
        poi.po_item_id,
        poi.po_id,
        poi.product_id,
        p.product_code,
        p.product_name,
        p.unit_name,
        poi.ordered_quantity,
        poi.supplier_confirmed_quantity,
        poi.received_good_quantity,
        poi.received_defective_quantity,
        poi.unit_cost,
        poi.line_total,
        poi.item_note
      FROM dbo.purchase_order_items poi
      JOIN dbo.products p ON poi.product_id = p.product_id
      WHERE poi.po_id = @0
      ORDER BY poi.po_item_id ASC
    `;
    const items = await mgr.query(itemsQuery, [poId]);

    // Lấy lịch sử trạng thái
    const historyQuery = `
      SELECT 
        posh.po_history_id,
        posh.po_id,
        posh.old_status,
        posh.new_status,
        posh.changed_by_user_id,
        u.full_name AS changed_by_name,
        posh.change_note,
        posh.changed_at
      FROM dbo.purchase_order_status_history posh
      LEFT JOIN dbo.users u ON posh.changed_by_user_id = u.user_id
      WHERE posh.po_id = @0
      ORDER BY posh.changed_at ASC
    `;
    const history = await mgr.query(historyQuery, [poId]);

    return {
      ...po,
      items,
      history,
    };
  }

  /**
   * Cập nhật phản hồi PO từ Nhà cung cấp
   */
  async updatePurchaseOrderResponse({
    poId,
    supplierId,
    supplierUserId,
    items,
    expectedDeliveryDate,
    supplierNote,
    hasAdjustment,
  }, manager = null) {
    const mgr = manager || this.dataSource;
    const newStatus = hasAdjustment ? 'SUPPLIER_ADJUSTED' : 'SUPPLIER_CONFIRMED';

    // 1. Cập nhật từng item
    for (const item of items) {
      await mgr.query(`
        UPDATE dbo.purchase_order_items
        SET supplier_confirmed_quantity = @0
        WHERE po_id = @1 AND product_id = @2
      `, [item.confirmedQuantity, poId, item.productId]);
    }

    // 2. Cập nhật purchase_orders
    const updatePoQuery = `
      UPDATE dbo.purchase_orders
      SET po_status = @0,
          supplier_has_adjustment = @1,
          expected_delivery_date = COALESCE(@2, expected_delivery_date),
          supplier_note = @3,
          supplier_responded_at = SYSDATETIME(),
          updated_at = SYSDATETIME()
      WHERE po_id = @4 AND supplier_id = @5
    `;
    await mgr.query(updatePoQuery, [
      newStatus,
      hasAdjustment ? 1 : 0,
      expectedDeliveryDate || null,
      supplierNote || null,
      poId,
      supplierId,
    ]);

    // 3. Ghi lịch sử trạng thái
    await mgr.query(`
      INSERT INTO dbo.purchase_order_status_history (
        po_id, old_status, new_status, changed_by_user_id, change_note, changed_at
      )
      VALUES (
        @0, N'SENT', @1, @2, @3, SYSDATETIME()
      )
    `, [
      poId,
      newStatus,
      supplierUserId,
      hasAdjustment
        ? `Nhà cung cấp phản hồi có điều chỉnh số lượng hoặc ngày giao: ${supplierNote || 'Không có ghi chú'}`
        : `Nhà cung cấp xác nhận đáp ứng đủ 100% số lượng đơn hàng: ${supplierNote || 'Đồng ý giao đúng hẹn'}`
    ]);

    return true;
  }

  /**
   * Xác nhận xuất kho & giao hàng (SHIPPING)
   */
  async shipPurchaseOrder({ poId, supplierId, supplierUserId, trackingNumber, shippingNote, oldStatus }, manager = null) {
    const mgr = manager || this.dataSource;

    const noteContent = trackingNumber 
      ? `Mã vận đơn: ${trackingNumber}. Ghi chú: ${shippingNote || 'Đang vận chuyển'}`
      : shippingNote || 'Nhà cung cấp đã xuất kho và đang giao hàng';

    await mgr.query(`
      UPDATE dbo.purchase_orders
      SET po_status = N'SHIPPING',
          shipped_at = SYSDATETIME(),
          notes = CASE WHEN notes IS NULL THEN @0 ELSE notes + N'; ' + @0 END,
          updated_at = SYSDATETIME()
      WHERE po_id = @1 AND supplier_id = @2
    `, [noteContent, poId, supplierId]);

    // Ghi lịch sử trạng thái
    await mgr.query(`
      INSERT INTO dbo.purchase_order_status_history (
        po_id, old_status, new_status, changed_by_user_id, change_note, changed_at
      )
      VALUES (
        @0, @1, N'SHIPPING', @2, @3, SYSDATETIME()
      )
    `, [poId, oldStatus, supplierUserId, noteContent]);

    return true;
  }

  /**
   * Danh mục sản phẩm trong kho Animora để NCC tham khảo
   */
  async findAvailableProducts({ search, limit = 50, offset = 0, manager = null }) {
    const mgr = manager || this.dataSource;
    const whereClauses = [`p.is_hidden = 0`];
    const params = [];
    let pIdx = 0;

    if (search) {
      whereClauses.push(`(p.product_name LIKE @${pIdx} OR p.product_code LIKE @${pIdx})`);
      params.push(`%${search}%`);
      pIdx++;
    }

    const query = `
      SELECT 
        p.product_id,
        p.product_code,
        p.product_name,
        p.product_category_id,
        c.category_name,
        p.brand,
        p.unit_name,
        p.product_type,
        p.unit_price,
        p.cost_price,
        p.stock_quantity
      FROM dbo.products p
      LEFT JOIN dbo.product_categories c ON p.product_category_id = c.product_category_id
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY p.product_name ASC
      OFFSET ${Number(offset)} ROWS FETCH NEXT ${Number(limit)} ROWS ONLY
    `;
    return await mgr.query(query, params);
  }

  /**
   * Thống kê hiệu suất và đơn hàng của Nhà cung cấp
   */
  async getSupplierStatistics(supplierId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        COUNT(*) AS total_pos,
        SUM(CASE WHEN po_status = 'SENT' THEN 1 ELSE 0 END) AS pending_response_count,
        SUM(CASE WHEN po_status IN ('SUPPLIER_CONFIRMED', 'SUPPLIER_ADJUSTED') THEN 1 ELSE 0 END) AS responded_count,
        SUM(CASE WHEN po_status = 'SHIPPING' THEN 1 ELSE 0 END) AS shipping_count,
        SUM(CASE WHEN po_status = 'STOCKED' THEN 1 ELSE 0 END) AS completed_count,
        SUM(CASE WHEN po_status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_count,
        COALESCE(SUM(CASE WHEN po_status = 'STOCKED' THEN total_amount ELSE 0 END), 0) AS total_revenue
      FROM dbo.purchase_orders
      WHERE supplier_id = @0
    `;
    const res = await mgr.query(query, [supplierId]);
    return res[0] || {
      total_pos: 0,
      pending_response_count: 0,
      responded_count: 0,
      shipping_count: 0,
      completed_count: 0,
      cancelled_count: 0,
      total_revenue: 0,
    };
  }
}

export const supplierRepository = new SupplierRepository();
