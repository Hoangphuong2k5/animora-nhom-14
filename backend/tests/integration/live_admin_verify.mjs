// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../../src/config/data-source.js';
import adminService from '../../src/services/admin.service.js';

async function runLiveAdminVerification() {
  console.log('\n=== [LIVE ADMIN VERIFICATION ON SQL SERVER AnimoraDB] ===\n');

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }
  console.log('✓ Database connection initialized successfully.');

  let createdUserIds = [];

  try {
    // 1. Tìm tài khoản Admin có sẵn trong DB
    const adminUsers = await AppDataSource.query(`
      SELECT TOP 1 u.user_id, u.full_name, r.role_code
      FROM dbo.users u
      JOIN dbo.roles r ON u.role_id = r.role_id
      WHERE r.role_code = 'AD'
    `);
    const adminId = adminUsers[0]?.user_id || 1;
    console.log(`✓ Located Admin user ID: ${adminId} (${adminUsers[0]?.full_name || 'Admin'})`);

    // 2. Kiểm tra danh sách người dùng phân trang & tìm kiếm
    console.log('\n--- 1. Testing User Listing & Pagination ---');
    const userList = await adminService.getUsers({ limit: 10, offset: 0 });
    console.log(`✓ Fetched user list. Total: ${userList.total}, Count in page: ${userList.users.length}`);
    if (userList.users.length > 0) {
      console.log(`  Sample: [${userList.users[0].role_code}] ${userList.users[0].full_name} (${userList.users[0].email || 'No email'}) - Status: ${userList.users[0].account_status}`);
    }

    // 3. Kiểm tra Chặn Admin tự khóa tài khoản chính mình (Self-Lock Guard)
    console.log('\n--- 2. Testing Self-Lock Guard ---');
    try {
      await adminService.updateUserStatus(
        adminId,
        { accountStatus: 'LOCKED', reason: 'Admin tự khóa mình' },
        adminId
      );
      console.error('✗ FAILED: Self-lock guard did not block self-locking!');
      process.exit(1);
    } catch (err) {
      console.log(`✓ SUCCESS: Blocked self-lock with error: "${err.message}"`);
    }

    // 4. Kiểm tra Tạo tài khoản Bác sĩ thú y (BS) kèm Profile trong dbo.staff_profiles
    console.log('\n--- 3. Testing Create Doctor User with Staff Profile ---');
    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const testDoctorData = {
      fullName: `BS Test Tự Động ${randSuffix}`,
      email: `bstest_${randSuffix}@animora.vn`,
      phoneNumber: `0987${randSuffix.toString().padStart(6, '0')}`.slice(0, 10),
      password: 'DoctorPassword123!',
      roleCode: 'BS',
      specialization: 'Chẩn đoán hình ảnh & Siêu âm',
      currentSalary: 22000000,
    };

    const newDoctor = await adminService.createUser(testDoctorData, adminId);
    createdUserIds.push(newDoctor.user_id);
    console.log(`✓ Created Doctor: ID ${newDoctor.user_id}, Code: ${newDoctor.user_code}, Staff Code: ${newDoctor.staff_code}, Role: ${newDoctor.role_code}`);

    // 5. Kiểm tra Tạo tài khoản Nhà cung cấp (SUP) kèm Profile trong dbo.suppliers
    console.log('\n--- 4. Testing Create Supplier User with Supplier Profile ---');
    const testSupData = {
      fullName: `NCC Dược Phẩm ${randSuffix}`,
      email: `supplier_${randSuffix}@animora.vn`,
      phoneNumber: `0977${randSuffix.toString().padStart(6, '0')}`.slice(0, 10),
      password: 'SupplierPassword123!',
      roleCode: 'SUP',
      supplierName: `Công Ty Cổ Phần Dược Thú Y ${randSuffix}`,
    };

    const newSupplier = await adminService.createUser(testSupData, adminId);
    createdUserIds.push(newSupplier.user_id);
    console.log(`✓ Created Supplier: ID ${newSupplier.user_id}, Supplier Code: ${newSupplier.supplier_code}, Supplier Name: ${newSupplier.supplier_name}`);

    // 6. Kiểm tra Khóa và Mở khóa tài khoản (LOCKED <-> ACTIVE)
    console.log('\n--- 5. Testing Lock and Unlock User Status ---');
    const lockedUser = await adminService.updateUserStatus(
      newDoctor.user_id,
      { accountStatus: 'LOCKED', reason: 'Tạm dừng công tác để kiểm tra bằng cấp' },
      adminId
    );
    console.log(`✓ Updated status to LOCKED: User ID ${lockedUser.user_id}, Status: ${lockedUser.account_status}`);

    const unlockedUser = await adminService.updateUserStatus(
      newDoctor.user_id,
      { accountStatus: 'ACTIVE', reason: 'Đã hoàn tất xác minh bằng cấp' },
      adminId
    );
    console.log(`✓ Restored status to ACTIVE: User ID ${unlockedUser.user_id}, Status: ${unlockedUser.account_status}`);

    // 7. Kiểm tra Hệ thống Audit Logs (5 Nhóm v1.5)
    console.log('\n--- 6. Testing Immutable System Audit Logs ---');
    const auditLogs = await adminService.getAuditLogs({
      auditGroup: 'HR_ADMIN',
      limit: 5,
    });
    console.log(`✓ Fetched HR_ADMIN audit logs. Total matching: ${auditLogs.total}, Returned: ${auditLogs.logs.length}`);
    if (auditLogs.logs.length > 0) {
      const latest = auditLogs.logs[0];
      console.log(`  Latest Log: [${latest.audit_group}] Action: ${latest.action_type} on Entity: ${latest.entity_name} (${latest.entity_id}) - Reason: ${latest.reason}`);
    }

    // 8. Kiểm tra Quản trị Tham số Hệ thống (System Settings)
    console.log('\n--- 7. Testing System Settings Upsert ---');
    const testSettingKey = 'TEST_ADMIN_SETTING_VERIFY';
    const testSettingValue = `${Date.now()}`;
    const settingResult = await adminService.updateSetting(
      testSettingKey,
      { settingValue: testSettingValue, description: 'Kiểm thử tham số cấu hình tự động của Admin' },
      adminId
    );
    console.log(`✓ Upserted System Setting: [${settingResult.setting_key}] = ${settingResult.setting_value}`);

    const allSettings = await adminService.getSettings();
    console.log(`✓ Total system settings in system: ${allSettings.length}`);

    // 9. Dọn dẹp dữ liệu test (Chú ý: system_audit_logs là Append-only theo trigger trg_system_audit_logs_append_only)
    console.log('\n--- 8. Cleanup Test Artifacts ---');
    for (const uid of createdUserIds) {
      await AppDataSource.query('DELETE FROM dbo.staff_profiles WHERE user_id = @0', [uid]);
      await AppDataSource.query('DELETE FROM dbo.suppliers WHERE user_id = @0', [uid]);
      await AppDataSource.query('DELETE FROM dbo.customers WHERE user_id = @0', [uid]);
      await AppDataSource.query('DELETE FROM dbo.users WHERE user_id = @0', [uid]);
      console.log(`  Cleaned up user ID: ${uid}`);
    }
    await AppDataSource.query('DELETE FROM dbo.system_settings WHERE setting_key = @0', [testSettingKey]);
    console.log(`  Cleaned up test setting: ${testSettingKey}`);

    console.log('\n======================================================');
    console.log('✓ ALL LIVE ADMIN INTEGRATION VERIFICATIONS PASSED 100%');
    console.log('======================================================\n');
  } catch (error) {
    console.error('✗ Integration Verification Error:', error);
    process.exit(1);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

runLiveAdminVerification();
