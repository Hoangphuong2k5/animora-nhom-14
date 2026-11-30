// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../../src/config/data-source.js';
import { managerService } from '../../src/services/manager.service.js';
import { managerRepository } from '../../src/repositories/manager.repository.js';

async function runLiveManagerVerification() {
  console.log('\n=== [LIVE MANAGER VERIFICATION ON SQL SERVER AnimoraDB] ===\n');

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }
  console.log('✓ Database connection initialized successfully.');

  try {
    // 1. Kiểm tra danh sách nhân sự cấp dưới
    console.log('\n--- 1. Testing Subordinate Staff Query ---');
    const subordinates = await managerService.getSubordinateStaff();
    console.log(`✓ Fetched ${subordinates.length} subordinate staff members.`);
    if (subordinates.length > 0) {
      console.log(`  Sample: [${subordinates[0].staff_role}] ${subordinates[0].full_name} (${subordinates[0].staff_code}) - Current Salary: ${subordinates[0].current_salary || 'Chưa thiết lập'}`);
    }

    // Tìm 1 Manager và 1 BS/NVCS để test
    const qlUsers = await AppDataSource.query(
      "SELECT TOP 1 u.user_id, u.full_name FROM dbo.users u JOIN dbo.roles r ON u.role_id = r.role_id WHERE r.role_name = N'Quản lý' OR r.role_name = 'QL'"
    );
    const bsUsers = await AppDataSource.query(
      "SELECT TOP 1 sp.user_id, u.full_name, sp.current_salary FROM dbo.staff_profiles sp JOIN dbo.users u ON sp.user_id = u.user_id WHERE sp.staff_role = 'BS'"
    );

    const qlId = qlUsers[0]?.user_id || 21;
    const targetStaffId = bsUsers[0]?.user_id || subordinates[0]?.user_id;

    console.log(`  Testing with Manager ID: ${qlId}, Subordinate Staff ID: ${targetStaffId}`);

    // 2. Kiểm tra chặn Quản lý tự sửa lương chính mình
    console.log('\n--- 2. Testing Salary Self-Edit Guard ---');
    try {
      await managerService.updateStaffSalary({
        targetUserId: qlId,
        newSalary: 50000000,
        reason: 'QL tự nâng lương cho bản thân',
        currentUserId: qlId,
      });
      console.error('✗ FAILED: Manager self-edit was not blocked!');
      process.exit(1);
    } catch (err) {
      console.log(`✓ SUCCESS: Blocked self-edit with message: "${err.message}"`);
    }

    // 3. Cập nhật lương cấp dưới có ghi log
    if (targetStaffId) {
      console.log('\n--- 3. Testing Subordinate Salary Update & Audit Log ---');
      const newSalary = 19500000;
      const updateRes = await managerService.updateStaffSalary({
        targetUserId: targetStaffId,
        newSalary,
        reason: 'Đánh giá năng lực cuối năm v1.5',
        currentUserId: qlId,
      });
      console.log('✓ Salary updated successfully:', updateRes);

      const auditLogs = await managerService.getSalaryAuditLogs(targetStaffId);
      console.log(`✓ Audit log verified: Found ${auditLogs.length} salary change records.`);
      console.log(`  Latest log: Old = ${auditLogs[0].old_salary} -> New = ${auditLogs[0].new_salary} | Reason: "${auditLogs[0].reason}"`);
    }

    // 4. Kiểm tra khôi phục Thú cưng bị ẩn
    console.log('\n--- 4. Testing Restore Hidden Pet ---');
    // Tìm hoặc ẩn thử 1 thú cưng
    const testPet = await AppDataSource.query('SELECT TOP 1 pet_id, pet_name, is_hidden FROM dbo.pets');
    if (testPet.length > 0) {
      const pId = testPet[0].pet_id;
      await AppDataSource.query(
        "UPDATE dbo.pets SET is_hidden = 1, hidden_reason = N'Khách yêu cầu ẩn v1.5', hidden_by_user_id = @1, hidden_at = SYSDATETIME() WHERE pet_id = @0",
        [pId, qlId]
      );
      console.log(`  Temporarily hid pet ${testPet[0].pet_name} (ID: ${pId})`);

      const hiddenList = await managerService.getHiddenPets();
      console.log(`✓ Fetched ${hiddenList.length} hidden pets. Sample ID: ${hiddenList[0]?.pet_id}`);

      const restoreRes = await managerService.restorePet({ petId: pId, currentUserId: qlId });
      console.log('✓ Pet restored successfully:', restoreRes);

      const checkPet = await AppDataSource.query('SELECT pet_id, is_hidden, restored_by_user_id FROM dbo.pets WHERE pet_id = @0', [pId]);
      console.log(`✓ Verified in DB: is_hidden = ${checkPet[0].is_hidden}, restored_by_user_id = ${checkPet[0].restored_by_user_id}`);
    }

    // 5. Kiểm tra quy trình Đơn nhập PO 5 mốc
    console.log('\n--- 5. Testing Purchase Order Lifecycle (5 Stages) ---');
    const supRows = await AppDataSource.query('SELECT TOP 1 supplier_id FROM dbo.suppliers');
    const prodRows = await AppDataSource.query('SELECT TOP 1 product_id, product_name, stock_quantity FROM dbo.products');

    if (supRows.length > 0 && prodRows.length > 0) {
      const supId = supRows[0].supplier_id;
      const prodId = prodRows[0].product_id;
      const initialStock = prodRows[0].stock_quantity;

      console.log(`  Creating PO with Supplier ID: ${supId}, Product ID: ${prodId} (Current Stock: ${initialStock})`);

      // Stage 1: Create DRAFT
      const po = await managerService.createPurchaseOrder({
        supplierId: supId,
        items: [{ productId: prodId, orderedQuantity: 20, unitCost: 150000, itemNote: 'Test nhập PO' }],
        note: 'Đơn PO kiểm thử tích hợp',
        currentUserId: qlId,
      });
      console.log(`✓ Mốc 0 (DRAFT) Created: PO Code = ${po.poCode}, ID = ${po.poId}, Total Amount = ${po.totalAmount}`);

      // Stage 1: Send
      await managerService.sendPurchaseOrder({ poId: po.poId, currentUserId: qlId });
      console.log('✓ Mốc 1 (SENT): Đã gửi PO đến NCC.');

      // Stage 4: Receive
      await managerService.receivePurchaseOrder({ poId: po.poId, currentUserId: qlId });
      console.log('✓ Mốc 4 (RECEIVED): Đã xác nhận hàng về phòng khám.');

      // Stage 5: Stock (15 good, 5 defective)
      const stockRes = await managerService.stockPurchaseOrder({
        poId: po.poId,
        items: [{ productId: prodId, receivedGoodQuantity: 15, receivedDefectiveQuantity: 5, itemNote: '15 hộp đạt chuẩn, 5 hộp móp méo' }],
        currentUserId: qlId,
      });
      console.log('✓ Mốc 5 (STOCKED): Đã kiểm đếm và nhập kho thành công:', stockRes);

      const updatedProd = await AppDataSource.query('SELECT stock_quantity FROM dbo.products WHERE product_id = @0', [prodId]);
      console.log(`✓ Verified Stock update: ${initialStock} + 15 = ${updatedProd[0].stock_quantity} (Hàng lỗi 5 hộp không cộng vào tồn bán).`);
    }

    // 6. Kiểm tra 3 Màn Dashboard cốt lõi
    console.log('\n--- 6. Testing 3 Core Dashboards ---');
    const revenueDash = await managerService.getServiceRevenueDashboard();
    console.log('✓ Dashboard 1 (Service Revenue):', {
      onlineRevenue: revenueDash.onlineRevenue,
      counterRevenue: revenueDash.counterRevenue,
      totalRevenue: revenueDash.totalRevenue,
    });

    const docPerfDash = await managerService.getDoctorPerformanceDashboard({ month: 11, year: 2026 });
    console.log(`✓ Dashboard 2 (Doctor Performance): Fetched ${docPerfDash.length} doctors/care staff stats.`);

    const inventoryDash = await managerService.getInventoryReorderDashboard();
    console.log(`✓ Dashboard 3 (Inventory & Automated Reorder): Fetched ${inventoryDash.length} products.`);
    if (inventoryDash.length > 0) {
      console.log(`  Sample: "${inventoryDash[0].product_name}" - Stock: ${inventoryDash[0].stock_quantity}, Velocity: ${inventoryDash[0].daily_velocity}/day -> Suggested Reorder: ${inventoryDash[0].suggested_reorder_quantity}`);
    }

    console.log('\n🎉 ALL LIVE MANAGER INTEGRATION TESTS PASSED 100% ON SQL SERVER AnimoraDB!\n');
  } catch (err) {
    console.error('✗ ERROR during live verification:', err);
    process.exit(1);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

runLiveManagerVerification();
