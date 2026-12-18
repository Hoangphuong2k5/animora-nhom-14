// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';
import ApiError from '../utils/ApiError.js';
import { getClientIp } from '../utils/traceContext.js';
import { resolveDefaultSupplierThumbnail } from '../utils/defaultMedia.js';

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
   * Tra cứu thông tin nhà cung cấp theo supplier_id (khớp đủ field như findSupplierByUserId)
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
        s.updated_at,
        u.full_name AS account_owner_name,
        u.account_status
      FROM dbo.suppliers s
      LEFT JOIN dbo.users u ON s.user_id = u.user_id
      WHERE s.supplier_id = @0
    `;
    const res = await mgr.query(query, [supplierId]);
    return res[0] || null;
  }

  /**
   * Cập nhật thông tin liên hệ nhà cung cấp + ghi Audit Log
   */
  async updateSupplierProfile(supplierId, { contactPerson, phoneNumber, address, taxCode }, manager = null) {
    const mgr = manager || this.dataSource;
    const before = await this.findSupplierById(supplierId, mgr);
    const nextContact = contactPerson !== undefined ? (contactPerson || null) : before?.contact_person ?? null;
    const nextPhone = phoneNumber !== undefined ? (phoneNumber || null) : before?.phone_number ?? null;
    const nextAddress = address !== undefined ? (address || null) : before?.address ?? null;
    const nextTaxCode = taxCode !== undefined ? (taxCode || null) : before?.tax_code ?? null;

    const query = `
      UPDATE dbo.suppliers
      SET contact_person = @0,
          phone_number = @1,
          address = @2,
          tax_code = @3,
          updated_at = SYSDATETIME()
      WHERE supplier_id = @4
    `;
    await mgr.query(query, [nextContact, nextPhone, nextAddress, nextTaxCode, supplierId]);
    const after = await this.findSupplierById(supplierId, mgr);

    if (after?.user_id) {
      await mgr.query(
        `INSERT INTO dbo.system_audit_logs (
           actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
           old_values, new_values, reason, ip_address, created_at
         )
         VALUES (
           @0, N'SUP', N'WAREHOUSE_SHOP_PO', N'SUPPLIER_UPDATE_PROFILE', N'dbo.suppliers', @1,
           @2, @3, N'NCC cập nhật hồ sơ liên hệ / kho xuất hàng', @4, SYSDATETIME()
         )`,
        [
          Number(after.user_id),
          String(supplierId),
          before
            ? JSON.stringify({
                contact_person: before.contact_person ?? null,
                phone_number: before.phone_number ?? null,
                address: before.address ?? null,
                tax_code: before.tax_code ?? null,
              })
            : null,
          JSON.stringify({
            contact_person: after.contact_person ?? null,
            phone_number: after.phone_number ?? null,
            address: after.address ?? null,
            tax_code: after.tax_code ?? null,
          }),
          getClientIp(),
        ]
      );
    }

    return after;
  }

  /**
   * Danh sách đơn đặt hàng PO gửi tới Nhà cung cấp này (gộp sẵn items & history tránh N+1 / 429)
   */
  async findPurchaseOrders({ supplierId = null, excludeDraft = false, status, fromDate, toDate, limit = 50, offset = 0, manager = null }) {
    const mgr = manager || this.dataSource;
    const supplierIdParam = supplierId !== null && supplierId !== undefined ? Number(supplierId) : null;
    const excludeDraftParam = excludeDraft ? 1 : 0;
    const statusParam = status ? String(status).trim() : null;
    const fromDateParam = fromDate || null;
    const toDateParam = toDate || null;
    const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
    const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 50)));

    const query = `
      SELECT 
        po.po_id,
        po.po_code,
        po.supplier_id,
        s.supplier_name,
        s.supplier_code,
        po.created_by_ql_id,
        u.full_name AS created_by_ql_name,
        po.po_status,
        CONVERT(VARCHAR(10), po.expected_delivery_date, 23) AS expected_delivery_date,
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
      JOIN dbo.suppliers s ON po.supplier_id = s.supplier_id
      LEFT JOIN dbo.users u ON po.created_by_ql_id = u.user_id
      WHERE (@0 IS NULL OR po.supplier_id = @0)
        AND (@1 = 0 OR po.po_status <> N'DRAFT')
        AND (@2 IS NULL OR po.po_status = @2)
        AND (@3 IS NULL OR po.created_at >= @3)
        AND (@4 IS NULL OR po.created_at <= @4)
      ORDER BY po.created_at DESC
      OFFSET CAST(@5 AS INT) ROWS FETCH NEXT CAST(@6 AS INT) ROWS ONLY
    `;

    const rows = await mgr.query(query, [
      supplierIdParam,
      excludeDraftParam,
      statusParam,
      fromDateParam,
      toDateParam,
      safeOffset,
      safeLimit,
    ]);
    if (!rows || !rows.length) return [];

    const poIds = rows.map((r) => Number(r.po_id)).filter((id) => Number.isFinite(id));
    if (poIds.length > 0) {
      const idList = poIds.join(',');
      const [allItems, allHistory] = await Promise.all([
        mgr.query(
          `SELECT
             poi.po_item_id,
             poi.po_id,
             poi.product_id,
             p.product_code,
             p.sku,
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
           INNER JOIN STRING_SPLIT(@0, ',') ids ON poi.po_id = TRY_CAST(ids.value AS BIGINT)
           JOIN dbo.products p ON poi.product_id = p.product_id
           ORDER BY poi.po_item_id ASC`,
          [idList]
        ),
        mgr.query(
          `SELECT
             posh.po_history_id,
             posh.po_id,
             posh.old_status,
             posh.new_status,
             posh.changed_by_user_id,
             u.full_name AS changed_by_name,
             r.role_code AS changed_by_role,
             posh.change_note,
             posh.changed_at
           FROM dbo.purchase_order_status_history posh
           INNER JOIN STRING_SPLIT(@0, ',') ids ON posh.po_id = TRY_CAST(ids.value AS BIGINT)
           LEFT JOIN dbo.users u ON posh.changed_by_user_id = u.user_id
           LEFT JOIN dbo.roles r ON u.role_id = r.role_id
           ORDER BY posh.changed_at ASC, posh.po_history_id ASC`,
          [idList]
        ),
      ]);

      const itemsByPo = new Map();
      for (const it of allItems || []) {
        const key = Number(it.po_id);
        if (!itemsByPo.has(key)) itemsByPo.set(key, []);
        itemsByPo.get(key).push(it);
      }

      const historyByPo = new Map();
      for (const h of allHistory || []) {
        const key = Number(h.po_id);
        if (!historyByPo.has(key)) historyByPo.set(key, []);
        historyByPo.get(key).push(h);
      }

      for (const row of rows) {
        const key = Number(row.po_id);
        row.items = itemsByPo.get(key) || [];
        row.history = historyByPo.get(key) || [];
      }
    }

    return rows;
  }

  /**
   * Chi tiết đơn PO kèm danh sách sản phẩm và lịch sử trạng thái
   */
  async findPurchaseOrderById(poId, supplierId = null, manager = null, { excludeDraft = false } = {}) {
    const mgr = manager || this.dataSource;
    const supplierIdParam = supplierId ? Number(supplierId) : null;
    const excludeDraftParam = excludeDraft ? 1 : 0;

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
        CONVERT(VARCHAR(10), po.expected_delivery_date, 23) AS expected_delivery_date,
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
      WHERE po.po_id = @0
        AND (@1 IS NULL OR po.supplier_id = @1)
        AND (@2 = 0 OR po.po_status <> N'DRAFT')
    `;
    const poRes = await mgr.query(poQuery, [poId, supplierIdParam, excludeDraftParam]);
    const po = poRes[0] || null;
    if (!po) return null;

    // Lấy items
    const itemsQuery = `
      SELECT 
        poi.po_item_id,
        poi.po_id,
        poi.product_id,
        p.product_code,
        p.sku,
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
        r.role_code AS changed_by_role,
        posh.change_note,
        posh.changed_at
      FROM dbo.purchase_order_status_history posh
      LEFT JOIN dbo.users u ON posh.changed_by_user_id = u.user_id
      LEFT JOIN dbo.roles r ON u.role_id = r.role_id
      WHERE posh.po_id = @0
      ORDER BY posh.changed_at ASC, posh.po_history_id ASC
    `;
    const history = await mgr.query(historyQuery, [poId]);

    return {
      ...po,
      items,
      history,
    };
  }

  /**
   * Cập nhật phản hồi PO từ Nhà cung cấp + ghi lịch sử & Audit Log
   */
  async updatePurchaseOrderResponse({
    poId,
    supplierId,
    supplierUserId,
    items,
    expectedDeliveryDate,
    supplierNote,
    hasAdjustment,
    isRejected = false,
  }, manager = null) {
    const mgr = manager || this.dataSource;
    const newStatus = isRejected
      ? 'SUPPLIER_REJECTED'
      : hasAdjustment
        ? 'SUPPLIER_ADJUSTED'
        : 'SUPPLIER_CONFIRMED';

    const updatePoQuery = `
      UPDATE dbo.purchase_orders
      SET po_status = @0,
          supplier_has_adjustment = @1,
          expected_delivery_date = COALESCE(@2, expected_delivery_date),
          supplier_note = @3,
          supplier_responded_at = SYSDATETIME(),
          updated_at = SYSDATETIME(), row_version = row_version + 1
      OUTPUT INSERTED.po_id
      WHERE po_id = @4 AND supplier_id = @5 AND po_status = N'SENT'
    `;
    const updated = await mgr.query(updatePoQuery, [
      newStatus,
      hasAdjustment ? 1 : 0,
      expectedDeliveryDate || null,
      supplierNote || null,
      poId,
      supplierId,
    ]);
    if (!updated.length) throw new ApiError(409, 'Trạng thái PO đã thay đổi', 'PO_STATUS_CHANGED');

    for (const item of items) {
      await mgr.query(`
        UPDATE dbo.purchase_order_items
        SET supplier_confirmed_quantity = @0, line_total = unit_cost * CAST(@0 AS int)
        WHERE po_id = @1 AND product_id = @2
      `, [item.confirmedQuantity, poId, item.productId]);
    }
    await mgr.query(`
      UPDATE dbo.purchase_orders SET total_amount = (
        SELECT SUM(line_total) FROM dbo.purchase_order_items WHERE po_id = @0
      ) WHERE po_id = @0
    `, [poId]);

    const historyNote = isRejected
      ? `Nhà cung cấp từ chối đơn đặt hàng: ${supplierNote || 'Không thể đáp ứng đơn hàng'}`
      : hasAdjustment
        ? `Nhà cung cấp xác nhận kèm điều chỉnh số lượng hoặc ngày giao: ${supplierNote || 'Không có ghi chú'}`
        : `Nhà cung cấp xác nhận đáp ứng đủ 100% số lượng đơn hàng: ${supplierNote || 'Đồng ý giao đúng hẹn'}`;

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
      historyNote,
    ]);

    // 4. Ghi Audit Log hệ thống
    const auditAction = isRejected
      ? 'SUPPLIER_REJECT_PO'
      : hasAdjustment
        ? 'SUPPLIER_ADJUST_PO'
        : 'SUPPLIER_CONFIRM_PO';
    await mgr.query(
      `INSERT INTO dbo.system_audit_logs (
         actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
         old_values, new_values, reason, ip_address, created_at
       )
       VALUES (
         @0, N'SUP', N'WAREHOUSE_SHOP_PO', @1, N'dbo.purchase_orders', @2,
         N'{"po_status":"SENT"}', @3, @4, @5, SYSDATETIME()
       )`,
      [
        Number(supplierUserId),
        auditAction,
        String(poId),
        JSON.stringify({
          po_status: newStatus,
          supplier_id: Number(supplierId),
          has_adjustment: Boolean(hasAdjustment),
          expected_delivery_date: expectedDeliveryDate || null,
          items,
        }),
        historyNote,
        getClientIp(),
      ]
    );

    return true;
  }

  /**
   * Xác nhận xuất kho & giao hàng (SHIPPING) + ghi lịch sử & Audit Log
   */
  async shipPurchaseOrder({ poId, supplierId, supplierUserId, trackingNumber, shippingNote, oldStatus }, manager = null) {
    const mgr = manager || this.dataSource;

    const noteContent = trackingNumber 
      ? `Mã vận đơn: ${trackingNumber}. Ghi chú: ${shippingNote || 'Đang vận chuyển'}`
      : shippingNote || (oldStatus === 'PARTIALLY_STOCKED'
        ? 'Nhà cung cấp xuất kho giao bù phần còn thiếu tới Animora'
        : 'Nhà cung cấp đã xuất kho và đang giao hàng');

    const updated = await mgr.query(`
      UPDATE dbo.purchase_orders
      SET po_status = N'SHIPPING',
          shipped_at = SYSDATETIME(),
          notes = LEFT(CONCAT(notes + N'; ', @0), 1000),
          updated_at = SYSDATETIME(), row_version = row_version + 1
      OUTPUT INSERTED.po_id
      WHERE po_id = @1 AND supplier_id = @2 AND po_status = @3
        AND (po_status <> N'SUPPLIER_ADJUSTED' OR ql_accepted_adjustment_at IS NOT NULL)
    `, [noteContent.slice(0, 1000), poId, supplierId, oldStatus]);
    if (!updated.length) throw new ApiError(409, 'Trạng thái PO đã thay đổi hoặc chưa duyệt điều chỉnh', 'PO_STATUS_CHANGED');

    // Ghi lịch sử trạng thái
    await mgr.query(`
      INSERT INTO dbo.purchase_order_status_history (
        po_id, old_status, new_status, changed_by_user_id, change_note, changed_at
      )
      VALUES (
        @0, @1, N'SHIPPING', @2, @3, SYSDATETIME()
      )
    `, [poId, oldStatus, supplierUserId, noteContent]);

    // Ghi Audit Log hệ thống
    const auditAction =
      oldStatus === 'PARTIALLY_STOCKED' ? 'SUPPLIER_SHIP_BACKORDER_PO' : 'SUPPLIER_SHIP_PO';
    await mgr.query(
      `INSERT INTO dbo.system_audit_logs (
         actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
         old_values, new_values, reason, ip_address, created_at
       )
       VALUES (
         @0, N'SUP', N'WAREHOUSE_SHOP_PO', @1, N'dbo.purchase_orders', @2,
         @3, @4, @5, @6, SYSDATETIME()
       )`,
      [
        Number(supplierUserId),
        auditAction,
        String(poId),
        JSON.stringify({ po_status: oldStatus }),
        JSON.stringify({
          po_status: 'SHIPPING',
          supplier_id: Number(supplierId),
          tracking_number: trackingNumber || null,
        }),
        noteContent,
        getClientIp(),
      ]
    );

    return true;
  }

  /**
   * Danh mục sản phẩm trong kho Animora để NCC tham khảo
   */
  async findAvailableProducts({ supplierId = null, search, limit = 50, offset = 0, manager = null }) {
    const mgr = manager || this.dataSource;
    const supplierIdParam = supplierId !== null && supplierId !== undefined ? Number(supplierId) : null;
    const searchParam = search && String(search).trim() ? `%${String(search).trim()}%` : null;
    const safeOffset = Math.max(0, Math.trunc(Number(offset) || 0));
    const safeLimit = Math.min(500, Math.max(1, Math.trunc(Number(limit) || 50)));

    const query = `
      SELECT 
        p.product_id,
        p.product_code,
        p.sku,
        p.product_name,
        p.product_category_id,
        c.category_name,
        p.brand,
        p.unit_name,
        p.product_type,
        p.description,
        p.thumbnail_url,
        p.unit_price,
        p.cost_price,
        p.stock_quantity,
        p.min_stock_threshold,
        p.default_supplier_id,
        p.is_hidden,
        p.in_clinic_catalog,
        p.requires_prescription,
        p.target_species_codes,
        ISNULL(sci.available_stock, 0) AS available_stock,
        ISNULL(sci.supplier_unit_cost, ISNULL(p.cost_price, ROUND(p.unit_price * 0.65, 0))) AS supplier_unit_cost,
        ISNULL(sci.lead_time_days, p.lead_time_days) AS lead_time_days,
        ISNULL(sci.supply_status, N'AVAILABLE') AS supply_status,
        sci.supplier_note,
        sci.updated_at AS catalog_updated_at
      FROM dbo.products p
      LEFT JOIN dbo.product_categories c ON p.product_category_id = c.product_category_id
      LEFT JOIN dbo.supplier_catalog_items sci ON sci.supplier_id = p.default_supplier_id AND sci.product_id = p.product_id
      WHERE (@0 IS NULL OR p.default_supplier_id = @0)
        AND (@1 IS NULL OR p.product_name LIKE @1 OR p.product_code LIKE @1 OR p.sku LIKE @1)
      ORDER BY p.in_clinic_catalog ASC, p.product_name ASC
      OFFSET CAST(@2 AS INT) ROWS FETCH NEXT CAST(@3 AS INT) ROWS ONLY
    `;
    return await mgr.query(query, [supplierIdParam, searchParam, safeOffset, safeLimit]);
  }

  /**
   * Tra cứu 1 sản phẩm thuộc danh mục cung ứng của NCC
   */
  async findSupplierProductById(supplierId, productId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `SELECT
         p.product_id,
         p.product_code,
         p.sku,
         p.product_name,
         p.product_category_id,
         c.category_name,
         p.brand,
         p.unit_name,
         p.product_type,
         p.description,
         p.thumbnail_url,
         p.unit_price,
         p.cost_price,
         p.stock_quantity,
         p.min_stock_threshold,
         p.default_supplier_id,
         p.is_hidden,
         p.in_clinic_catalog,
         p.requires_prescription,
         p.target_species_codes,
         sci.supplier_catalog_id,
         ISNULL(sci.available_stock, 0) AS available_stock,
         ISNULL(sci.supplier_unit_cost, ISNULL(p.cost_price, ROUND(p.unit_price * 0.65, 0))) AS supplier_unit_cost,
         ISNULL(sci.lead_time_days, p.lead_time_days) AS lead_time_days,
         ISNULL(sci.supply_status, N'AVAILABLE') AS supply_status,
         sci.supplier_note,
         sci.updated_at AS catalog_updated_at
       FROM dbo.products p
       LEFT JOIN dbo.product_categories c ON p.product_category_id = c.product_category_id
       LEFT JOIN dbo.supplier_catalog_items sci ON sci.supplier_id = @0 AND sci.product_id = p.product_id
       WHERE p.product_id = @1 AND p.default_supplier_id = @0`,
      [Number(supplierId), Number(productId)]
    );
    return rows?.[0] || null;
  }

  /**
   * SUP khai báo mặt hàng cung ứng mới (in_clinic_catalog = 0, is_hidden = 1, stock_quantity = 0)
   * Chờ Quản lý Animora chọn thêm vào kho hoặc lên PO đặt nhập.
   */
  async createSupplierCatalogProduct({ supplierId, payload, userId }, manager = null) {
    const mgr = manager || this.dataSource;
    const productName = String(payload.productName || '').trim();
    const lowerName = productName.toLowerCase();
    const catKey = String(payload.categoryKey || 'food').toLowerCase();

    const categories = await mgr.query(
      `SELECT product_category_id, category_name FROM dbo.product_categories WHERE is_active = 1 ORDER BY product_category_id ASC`
    );
    const findCat = (pred) => categories.find((c) => pred(String(c.category_name || '').toLowerCase()));
    let matched = null;
    if (catKey === 'medicine') {
      const isVac = lowerName.includes('vắc-xin') || lowerName.includes('vaccine') || lowerName.includes('vac-xin');
      matched = isVac
        ? findCat((n) => n.includes('vắc-xin') || n.includes('vaccine')) || findCat((n) => n.includes('thuốc'))
        : findCat((n) => n.includes('thuốc')) || findCat((n) => n.includes('vắc-xin'));
    } else if (catKey === 'hygiene' || catKey === 'care') {
      matched = findCat((n) => n.includes('chăm sóc') || n.includes('vệ sinh'));
    } else if (catKey === 'accessories' || catKey === 'toys') {
      matched = findCat((n) => n.includes('phụ kiện') || n.includes('đồ chơi'));
    } else {
      matched = findCat((n) => n.includes('thức ăn')) || findCat((n) => n.includes('dinh dưỡng'));
    }
    const productCategoryId = Number(matched?.product_category_id || categories?.[0]?.product_category_id || 1);

    const productType =
      catKey === 'medicine'
        ? lowerName.includes('vắc-xin') || lowerName.includes('vaccine') || lowerName.includes('vac-xin')
          ? 'VACCINE'
          : 'MEDICINE'
        : 'RETAIL';
    const isPharma = productType === 'MEDICINE' || productType === 'VACCINE';
    const requiresPrescription = isPharma ? 1 : 0;

    const supplierUnitCost = Math.max(1000, Number(payload.supplierUnitCost));
    // Giá bán lẻ gợi ý tạm (+45%, làm tròn nghìn) để Quản lý xem & tự chỉnh khi thêm vào kho
    const suggestedRetailPrice = Math.ceil((supplierUnitCost * 1.45) / 1000) * 1000;
    const availableStock = Math.max(0, Math.trunc(Number(payload.availableStock)));
    const leadTimeDays = Math.min(30, Math.max(1, Math.trunc(Number(payload.leadTimeDays))));
    let supplyStatus = String(payload.supplyStatus || 'AVAILABLE').toUpperCase();
    if (availableStock === 0 && supplyStatus === 'AVAILABLE') {
      supplyStatus = 'LOW_STOCK';
    }

    const unitName = String(payload.unitName || 'Đơn vị chuẩn').trim() || 'Đơn vị chuẩn';
    const brand = payload.brand ? String(payload.brand).trim() : null;
    const description =
      payload.description?.trim() || 'Sản phẩm chào hàng mới từ Nhà cung cấp Animora.';
    const targetSpeciesCodes = String(payload.targetSpeciesCodes || 'DOG,CAT').trim() || 'DOG,CAT';
    const minStockThreshold = isPharma ? 5 : 3;

    const stamp = Date.now().toString().slice(-6);
    const rand = Math.floor(100 + Math.random() * 900);
    const sku = `SKU-SUP-${stamp}${rand}`;
    const productCode = `SUP-${stamp}${rand}`;
    const thumbnailUrl =
      (payload.thumbnailUrl && String(payload.thumbnailUrl).trim()) ||
      resolveDefaultSupplierThumbnail({ productType, categoryKey: catKey, productName });

    const insRows = await mgr.query(
      `INSERT INTO dbo.products (
         sku, product_code, product_category_id, product_name, brand, unit_name, product_type,
         description, thumbnail_url, unit_price, cost_price, requires_prescription, target_species_codes,
         stock_quantity, defective_quantity, default_supplier_id, lead_time_days, safety_stock_days,
         min_stock_threshold, is_hidden, in_clinic_catalog, created_at, updated_at
       )
       OUTPUT INSERTED.product_id
       VALUES (
         @0, @1, @2, @3, @4, @5, @6,
         @7, @8, @9, @10, @11, @12,
         0, 0, @13, @14, 7,
         @15, 1, 0, SYSDATETIME(), SYSDATETIME()
       )`,
      [
        sku,
        productCode,
        productCategoryId,
        productName,
        brand,
        unitName,
        productType,
        description,
        thumbnailUrl,
        suggestedRetailPrice,
        supplierUnitCost,
        requiresPrescription,
        targetSpeciesCodes,
        Number(supplierId),
        leadTimeDays,
        minStockThreshold,
      ]
    );
    const newProductId = Number(insRows?.[0]?.product_id);

    await mgr.query(
      `INSERT INTO dbo.supplier_catalog_items (
         supplier_id, product_id, available_stock, supplier_unit_cost, lead_time_days,
         supply_status, supplier_note, updated_by_user_id, created_at, updated_at
       )
       VALUES (@0, @1, @2, @3, @4, @5, @6, @7, SYSDATETIME(), SYSDATETIME())`,
      [
        Number(supplierId),
        newProductId,
        availableStock,
        supplierUnitCost,
        leadTimeDays,
        supplyStatus,
        payload.supplierNote?.trim() || 'Sản phẩm chào hàng mới từ NCC',
        Number(userId),
      ]
    );

    await mgr.query(
      `INSERT INTO dbo.system_audit_logs (
         actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
         old_values, new_values, reason, ip_address, created_at
       )
       VALUES (
         @0, N'SUP', N'WAREHOUSE_SHOP_PO', N'SUPPLIER_CREATE_CATALOG_PRODUCT', N'dbo.products', @1,
         NULL, @2, N'NCC khai báo sản phẩm cung ứng mới (chờ Animora nhập kho)', @3, SYSDATETIME()
       )`,
      [
        Number(userId),
        String(newProductId),
        JSON.stringify({
          supplier_id: Number(supplierId),
          sku,
          product_name: productName,
          supplier_unit_cost: supplierUnitCost,
          available_stock: availableStock,
          lead_time_days: leadTimeDays,
          supply_status: supplyStatus,
          in_clinic_catalog: false,
        }),
        getClientIp(),
      ]
    );

    return await this.findSupplierProductById(supplierId, newProductId, mgr);
  }

  /**
   * SUP cập nhật tồn sẵn có, đơn giá nhập, lead time & trạng thái cung ứng (đồng bộ sang products + Audit Log)
   */
  async upsertSupplierCatalogItem(
    {
      supplierId,
      productId,
      availableStock,
      supplierUnitCost,
      leadTimeDays,
      supplyStatus,
      supplierNote = null,
      userId,
      oldValues = null,
    },
    manager = null
  ) {
    const mgr = manager || this.dataSource;
    const existing = await mgr.query(
      `SELECT supplier_catalog_id FROM dbo.supplier_catalog_items WHERE supplier_id = @0 AND product_id = @1`,
      [Number(supplierId), Number(productId)]
    );

    if (existing && existing.length > 0) {
      await mgr.query(
        `UPDATE dbo.supplier_catalog_items
         SET available_stock = @0,
             supplier_unit_cost = @1,
             lead_time_days = @2,
             supply_status = @3,
             supplier_note = @4,
             updated_by_user_id = @5,
             updated_at = SYSDATETIME()
         WHERE supplier_id = @6 AND product_id = @7`,
        [
          Number(availableStock),
          Number(supplierUnitCost),
          Number(leadTimeDays),
          String(supplyStatus).toUpperCase(),
          supplierNote || null,
          Number(userId),
          Number(supplierId),
          Number(productId),
        ]
      );
    } else {
      await mgr.query(
        `INSERT INTO dbo.supplier_catalog_items (
           supplier_id, product_id, available_stock, supplier_unit_cost,
           lead_time_days, supply_status, supplier_note, updated_by_user_id, created_at, updated_at
         )
         VALUES (@0, @1, @2, @3, @4, @5, @6, @7, SYSDATETIME(), SYSDATETIME())`,
        [
          Number(supplierId),
          Number(productId),
          Number(availableStock),
          Number(supplierUnitCost),
          Number(leadTimeDays),
          String(supplyStatus).toUpperCase(),
          supplierNote || null,
          Number(userId),
        ]
      );
    }

    // Đồng bộ giá nhập & lead_time về bảng products để báo cáo & PO nhất quán
    await mgr.query(
      `UPDATE dbo.products
       SET cost_price = @0,
           lead_time_days = @1,
           updated_at = SYSDATETIME()
       WHERE product_id = @2 AND default_supplier_id = @3`,
      [Number(supplierUnitCost), Number(leadTimeDays), Number(productId), Number(supplierId)]
    );

    await mgr.query(
      `INSERT INTO dbo.system_audit_logs (
         actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id,
         old_values, new_values, reason, ip_address, created_at
       )
       VALUES (
         @0, N'SUP', N'WAREHOUSE_SHOP_PO', N'SUPPLIER_UPDATE_CATALOG', N'dbo.supplier_catalog_items', @1,
         @2, @3, @4, @5, SYSDATETIME()
       )`,
      [
        Number(userId),
        `${supplierId}:${productId}`,
        oldValues ? JSON.stringify(oldValues) : null,
        JSON.stringify({
          available_stock: Number(availableStock),
          supplier_unit_cost: Number(supplierUnitCost),
          lead_time_days: Number(leadTimeDays),
          supply_status: String(supplyStatus).toUpperCase(),
          supplier_note: supplierNote || null,
        }),
        supplierNote || 'NCC cập nhật tồn sẵn có, giá nhập và thời gian giao hàng',
        getClientIp(),
      ]
    );

    return await this.findSupplierProductById(supplierId, productId, mgr);
  }

  /**
   * Thống kê hiệu suất và đơn hàng của Nhà cung cấp (loại trừ DRAFT; doanh số tính theo hàng Đạt chuẩn thực nhận)
   */
  async getSupplierStatistics(supplierId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        COUNT(*) AS total_pos,
        COALESCE(SUM(CASE WHEN po.po_status = N'SENT' THEN 1 ELSE 0 END), 0) AS pending_response_count,
        COALESCE(SUM(CASE WHEN po.po_status IN (N'SUPPLIER_CONFIRMED', N'SUPPLIER_ADJUSTED') THEN 1 ELSE 0 END), 0) AS responded_count,
        COALESCE(SUM(CASE WHEN po.po_status = N'SHIPPING' THEN 1 ELSE 0 END), 0) AS shipping_count,
        COALESCE(SUM(CASE WHEN po.po_status = N'RECEIVED' THEN 1 ELSE 0 END), 0) AS received_count,
        COALESCE(SUM(CASE WHEN po.po_status = N'PARTIALLY_STOCKED' THEN 1 ELSE 0 END), 0) AS partially_stocked_count,
        COALESCE(SUM(CASE WHEN po.po_status IN (N'STOCKED', N'CLOSED_SHORT') THEN 1 ELSE 0 END), 0) AS completed_count,
        COALESCE(SUM(CASE WHEN po.po_status = N'CLOSED_SHORT' THEN 1 ELSE 0 END), 0) AS closed_short_count,
        COALESCE(SUM(CASE WHEN po.po_status = N'SUPPLIER_REJECTED' THEN 1 ELSE 0 END), 0) AS rejected_count,
        COALESCE(SUM(CASE WHEN po.po_status IN (N'CANCELLED', N'SUPPLIER_REJECTED') THEN 1 ELSE 0 END), 0) AS cancelled_count,
        COALESCE(SUM(
          CASE
            WHEN po.po_status IN (N'STOCKED', N'PARTIALLY_STOCKED', N'CLOSED_SHORT')
            THEN COALESCE(item_agg.accepted_value, 0)
            ELSE 0
          END
        ), 0) AS total_revenue
      FROM dbo.purchase_orders po
      LEFT JOIN (
        SELECT
          po_id,
          SUM(CAST(received_good_quantity AS DECIMAL(15, 2)) * unit_cost) AS accepted_value
        FROM dbo.purchase_order_items
        GROUP BY po_id
      ) item_agg ON item_agg.po_id = po.po_id
      WHERE po.supplier_id = @0
        AND po.po_status <> N'DRAFT'
    `;
    const res = await mgr.query(query, [supplierId]);
    const row = res?.[0] || {};
    return {
      total_pos: Number(row.total_pos || 0),
      pending_response_count: Number(row.pending_response_count || 0),
      responded_count: Number(row.responded_count || 0),
      shipping_count: Number(row.shipping_count || 0),
      received_count: Number(row.received_count || 0),
      partially_stocked_count: Number(row.partially_stocked_count || 0),
      completed_count: Number(row.completed_count || 0),
      closed_short_count: Number(row.closed_short_count || 0),
      rejected_count: Number(row.rejected_count || 0),
      cancelled_count: Number(row.cancelled_count || 0),
      total_revenue: Number(row.total_revenue || 0),
    };
  }
}

export const supplierRepository = new SupplierRepository();
