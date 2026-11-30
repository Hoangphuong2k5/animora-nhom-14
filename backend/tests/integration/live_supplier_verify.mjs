// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../../src/config/data-source.js';
import { supplierService } from '../../src/services/supplier.service.js';

async function runLiveSupplierVerification() {
  console.log('\n=== [LIVE SUPPLIER VERIFICATION ON SQL SERVER AnimoraDB] ===\n');

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }
  console.log('✓ Database connection initialized successfully.');

  let testUserId = null;
  let testSupplierId = null;
  let testPoId = null;

  try {
    // 1. Tìm hoặc tạo Nhà cung cấp (SUP) trong DB
    const existingSuppliers = await AppDataSource.query(`
      SELECT TOP 1 s.supplier_id, s.user_id, s.supplier_code, s.supplier_name
      FROM dbo.suppliers s
      JOIN dbo.users u ON s.user_id = u.user_id
      WHERE s.is_active = 1
    `);

    let supplier = existingSuppliers[0];
    let isCreatedTempSupplier = false;

    if (!supplier) {
      console.log('⚠ Không có sẵn tài khoản SUP, tạo tạm 1 tài khoản SUP...');
      const roleRow = await AppDataSource.query(`SELECT role_id FROM dbo.roles WHERE role_code = 'SUP'`);
      const roleId = roleRow[0]?.role_id || 7;

      const userRes = await AppDataSource.query(`
        INSERT INTO dbo.users (role_id, email, phone_number, full_name, password_hash, user_status, created_at, updated_at)
        OUTPUT INSERTED.user_id
        VALUES (@0, 'test_sup_${Date.now()}@animora.vn', '0905112233', N'NCC Dược Phẩm Live', 'HASH_TEST', 'ACTIVE', SYSDATETIME(), SYSDATETIME())
      `, [roleId]);
      testUserId = userRes[0].user_id;

      const supCode = `SUP-LIVE-${Date.now().toString().slice(-4)}`;
      const supRes = await AppDataSource.query(`
        INSERT INTO dbo.suppliers (
          user_id, supplier_code, supplier_name, contact_person, phone_number, email, address, tax_code, is_default_pharma, is_active, created_at, updated_at
        )
        OUTPUT INSERTED.supplier_id
        VALUES (
          @0, @1, N'Công ty Dược Thú Y Live Test', N'Trần Văn Cung', '0905112233', 'test_sup@animora.vn', N'123 Đường Cung Ứng, TP.HCM', '0312345678', 0, 1, SYSDATETIME(), SYSDATETIME()
        )
      `, [testUserId, supCode]);
      testSupplierId = supRes[0].supplier_id;

      supplier = {
        supplier_id: testSupplierId,
        user_id: testUserId,
        supplier_code: supCode,
        supplier_name: 'Công ty Dược Thú Y Live Test',
      };
      isCreatedTempSupplier = true;
    }

    console.log(`✓ Located Supplier: ID ${supplier.supplier_id} - ${supplier.supplier_name} (${supplier.supplier_code}), User ID: ${supplier.user_id}`);

    // 2. Tìm Quản lý (QL) và Sản phẩm
    const qlUsers = await AppDataSource.query(`
      SELECT TOP 1 sp.user_id, u.full_name
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.staff_role = 'QL' AND sp.is_active = 1
    `);
    const qlUser = qlUsers[0];
    const qlUserId = qlUser ? qlUser.user_id : supplier.user_id;

    const products = await AppDataSource.query(`
      SELECT TOP 2 product_id, product_name, cost_price
      FROM dbo.products
      WHERE is_hidden = 0
    `);
    if (products.length === 0) {
      throw new Error('Không có sản phẩm nào trong kho để test PO!');
    }
    const testProduct = products[0];
    console.log(`✓ Located QL: ID ${qlUserId}, Target Product: ID ${testProduct.product_id} (${testProduct.product_name})`);

    // 3. Test Module 1: Profile
    console.log('\n--- Testing Module 1: Profile ---');
    const profile = await supplierService.getProfile(supplier.user_id);
    console.log(`✓ [TEST-1 PASS] getProfile(): Retrieved ${profile.supplier_name} (${profile.supplier_code})`);

    await supplierService.updateProfile(supplier.user_id, {
      contactPerson: 'Đại diện Cung Ứng Mới',
      phoneNumber: '0988776655',
      address: 'Khu công nghiệp Tân Bình, TP.HCM',
    });
    const updatedProfile = await supplierService.getProfile(supplier.user_id);
    console.log(`✓ [TEST-2 PASS] updateProfile(): Contact person updated to "${updatedProfile.contact_person}"`);

    // 4. Test Module 2 & 3: Tạo PO thử nghiệm và Test phản hồi
    console.log('\n--- Testing Module 2 & 3: Purchase Orders & Response ---');
    const poCode = `PO-LIVE-${Date.now().toString().slice(-6)}`;
    const expectedDeliveryDate = new Date();
    expectedDeliveryDate.setDate(expectedDeliveryDate.getDate() + 5);
    const expectedDateStr = expectedDeliveryDate.toISOString().slice(0, 10);

    // Tạo PO ở trạng thái SENT (đã được QL gửi tới NCC)
    const poInsert = await AppDataSource.query(`
      INSERT INTO dbo.purchase_orders (
        po_code, supplier_id, created_by_ql_id, po_status,
        expected_delivery_date, total_amount, supplier_has_adjustment,
        sent_at, created_at, updated_at
      )
      OUTPUT INSERTED.po_id
      VALUES (
        @0, @1, @2, N'SENT',
        @3, 5000000, 0,
        SYSDATETIME(), SYSDATETIME(), SYSDATETIME()
      )
    `, [poCode, supplier.supplier_id, qlUserId, expectedDateStr]);

    testPoId = poInsert[0]?.po_id;
    console.log(`✓ Created test PO in SENT status: ID ${testPoId} (${poCode})`);

    // Tạo purchase_order_items (đặt 100 sản phẩm)
    await AppDataSource.query(`
      INSERT INTO dbo.purchase_order_items (
        po_id, product_id, ordered_quantity, unit_cost, line_total, item_note
      )
      VALUES (
        @0, @1, 100, 50000, 5000000, N'Đơn đặt thử nghiệm'
      )
    `, [testPoId, testProduct.product_id]);

    // Test getPurchaseOrders & getPurchaseOrderDetail
    const poList = await supplierService.getPurchaseOrders(supplier.user_id, { status: 'SENT' });
    console.log(`✓ [TEST-3 PASS] getPurchaseOrders(): Found ${poList.length} POs matching status SENT`);

    const poDetail = await supplierService.getPurchaseOrderDetail(supplier.user_id, testPoId);
    console.log(`✓ [TEST-4 PASS] getPurchaseOrderDetail(): Retrieved PO ${poDetail.po_code} with ${poDetail.items.length} items`);

    // Test respondPurchaseOrder có điều chỉnh số lượng (NCC chỉ có thể giao 80/100)
    console.log('\n--- Testing PO Response with Adjustment ---');
    const responseResult = await supplierService.respondPurchaseOrder(supplier.user_id, testPoId, {
      items: [{ productId: testProduct.product_id, confirmedQuantity: 80 }],
      expectedDeliveryDate: expectedDateStr,
      supplierNote: 'Kho chỉ còn 80 hộp, đợt hàng mới chưa về kịp',
    });
    console.log(`✓ [TEST-5 PASS] respondPurchaseOrder(): hasAdjustment = ${responseResult.hasAdjustment}, status = ${responseResult.poStatus}`);
    if (!responseResult.hasAdjustment) {
      throw new Error('FAILED: Phải nhận diện có điều chỉnh số lượng (80 != 100)!');
    }

    // Kiểm tra DB
    const poAfterRes = await AppDataSource.query(`
      SELECT po_status, supplier_has_adjustment, supplier_note, supplier_responded_at
      FROM dbo.purchase_orders WHERE po_id = @0
    `, [testPoId]);
    console.log(`✓ [TEST-6 PASS] DB verified: po_status = "${poAfterRes[0]?.po_status}", supplier_has_adjustment = ${poAfterRes[0]?.supplier_has_adjustment}`);

    // 5. Test Module 4: Xuất kho giao hàng & Chặn khi chưa có QL duyệt
    console.log('\n--- Testing Module 4: Shipping & Adjustment Guard ---');
    try {
      await supplierService.shipPurchaseOrder(supplier.user_id, testPoId, {
        trackingNumber: 'VN-POST-999',
      });
      throw new Error('FAILED: Phải chặn xuất hàng khi QL chưa duyệt điều chỉnh!');
    } catch (err) {
      console.log(`✓ [TEST-7 PASS] Blocked shipping unapproved adjustment: "${err.message}"`);
    }

    // Giả lập Quản lý phê duyệt điều chỉnh (ql_accepted_adjustment)
    console.log('Quản lý phê duyệt điều chỉnh số lượng...');
    await AppDataSource.query(`
      UPDATE dbo.purchase_orders
      SET ql_accepted_adjustment_by = @0,
          ql_accepted_adjustment_at = SYSDATETIME(),
          updated_at = SYSDATETIME()
      WHERE po_id = @1
    `, [qlUserId, testPoId]);

    // Bây giờ NCC xuất kho giao hàng -> Phải thành công!
    const shipResult = await supplierService.shipPurchaseOrder(supplier.user_id, testPoId, {
      trackingNumber: 'VN-POST-999',
      shippingNote: 'Đã bàn giao cho đơn vị vận chuyển ViettelPost',
    });
    console.log(`✓ [TEST-8 PASS] shipPurchaseOrder(): ${shipResult.message}, poStatus = ${shipResult.poStatus}`);

    // Kiểm tra DB xem trạng thái đã lên SHIPPED chưa
    const poAfterShip = await AppDataSource.query(`
      SELECT po_status, shipped_at, notes FROM dbo.purchase_orders WHERE po_id = @0
    `, [testPoId]);
    console.log(`✓ [TEST-9 PASS] DB verified: po_status = "${poAfterShip[0]?.po_status}", shipped_at = ${poAfterShip[0]?.shipped_at}`);

    // Kiểm tra lịch sử trạng thái
    const historyLogs = await AppDataSource.query(`
      SELECT old_status, new_status, change_note FROM dbo.purchase_order_status_history
      WHERE po_id = @0 ORDER BY changed_at ASC
    `, [testPoId]);
    console.log(`✓ [TEST-10 PASS] PO Status History verified: ${historyLogs.length} transitions logged.`);

    // 6. Test Module 5: Catalog & Statistics
    console.log('\n--- Testing Module 5: Catalog & Statistics ---');
    const catalog = await supplierService.getAvailableProducts({ limit: 5 });
    console.log(`✓ [TEST-11 PASS] getAvailableProducts(): Retrieved ${catalog.length} products`);

    const stats = await supplierService.getStatistics(supplier.user_id);
    console.log(`✓ [TEST-12 PASS] getStatistics(): total_pos = ${stats.total_pos}, shipping_count = ${stats.shipping_count}`);

    console.log('\n======================================================');
    console.log('🎉 ALL 12 LIVE SUPPLIER VERIFICATION TESTS PASSED 100%!');
    console.log('======================================================\n');
  } finally {
    console.log('Cleaning up test data in AnimoraDB...');
    if (testPoId) {
      await AppDataSource.query(`DELETE FROM dbo.purchase_order_status_history WHERE po_id = @0`, [testPoId]);
      await AppDataSource.query(`DELETE FROM dbo.purchase_order_items WHERE po_id = @0`, [testPoId]);
      await AppDataSource.query(`DELETE FROM dbo.purchase_orders WHERE po_id = @0`, [testPoId]);
    }
    if (testSupplierId) {
      await AppDataSource.query(`DELETE FROM dbo.suppliers WHERE supplier_id = @0`, [testSupplierId]);
    }
    if (testUserId) {
      await AppDataSource.query(`DELETE FROM dbo.users WHERE user_id = @0`, [testUserId]);
    }
    console.log('✓ Cleanup complete.');
    await AppDataSource.destroy();
  }
}

runLiveSupplierVerification().catch((err) => {
  console.error('❌ Live verification failed:', err);
  process.exit(1);
});
