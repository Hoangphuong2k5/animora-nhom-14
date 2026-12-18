-- ============================================================================
-- ANIMORA v2.1 - IDEMPOTENT SCHEMA MIGRATION (SAFE ON EXISTING POPULATED DB)
-- ============================================================================
-- Chạy an toàn nhiều lần trên AnimoraDB đang có dữ liệu mà KHÔNG cần DROP DB.
-- Ví dụ thực thi (Windows PowerShell):
--   sqlcmd -S localhost -d AnimoraDB -E -C -b -f 65001 -i "backend\database\migrations\2026_12_sync_v2_1_idempotent.sql"
-- ============================================================================

SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;

IF DB_ID(N'AnimoraDB') IS NOT NULL
BEGIN
    USE AnimoraDB;
END;
GO

SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

-- 1a. Thêm cột shift_kind trên dbo.extra_shifts (phân biệt EXTRA_SHIFT vs TEMP_LOCK)
IF OBJECT_ID(N'dbo.extra_shifts', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.extra_shifts', N'shift_kind') IS NULL
    BEGIN
        ALTER TABLE dbo.extra_shifts
        ADD shift_kind NVARCHAR(20) NOT NULL
            CONSTRAINT df_extra_shifts_shift_kind DEFAULT N'EXTRA_SHIFT';
        PRINT N'[MIGRATION] Added column dbo.extra_shifts.shift_kind (default EXTRA_SHIFT).';
    END
    ELSE
    BEGIN
        PRINT N'[MIGRATION] Column dbo.extra_shifts.shift_kind already exists — skipped.';
    END;
END;
GO

-- 1b. Thêm ràng buộc CHECK ck_extra_shifts_kind (tách batch sau GO để SQL Server nhận diện cột mới)
IF OBJECT_ID(N'dbo.extra_shifts', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.extra_shifts', N'shift_kind') IS NOT NULL
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = N'ck_extra_shifts_kind'
          AND parent_object_id = OBJECT_ID(N'dbo.extra_shifts')
    )
    BEGIN
        ALTER TABLE dbo.extra_shifts
        ADD CONSTRAINT ck_extra_shifts_kind CHECK (shift_kind IN (N'EXTRA_SHIFT', N'TEMP_LOCK'));
        PRINT N'[MIGRATION] Added constraint ck_extra_shifts_kind on dbo.extra_shifts.';
    END
    ELSE
    BEGIN
        PRINT N'[MIGRATION] Constraint ck_extra_shifts_kind already exists — skipped.';
    END;
END;
GO

-- 2. Lưu Người trực quầy thay thế cho Nghỉ đột xuất Lễ tân (LT) trên dbo.leave_requests
IF OBJECT_ID(N'dbo.leave_requests', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.leave_requests', N'replacement_staff_note') IS NULL
    BEGIN
        ALTER TABLE dbo.leave_requests
        ADD replacement_staff_note NVARCHAR(255) NULL;
        PRINT N'[MIGRATION] Added column dbo.leave_requests.replacement_staff_note.';
    END
    ELSE
    BEGIN
        PRINT N'[MIGRATION] Column dbo.leave_requests.replacement_staff_note already exists — skipped.';
    END;
END;
GO

-- 3a. Thêm cột original_price trên dbo.products (giá niêm yết hỗ trợ khuyến mãi "Săn ưu đãi")
IF OBJECT_ID(N'dbo.products', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.products', N'original_price') IS NULL
    BEGIN
        ALTER TABLE dbo.products
        ADD original_price DECIMAL(15,2) NULL;
        PRINT N'[MIGRATION] Added column dbo.products.original_price.';
    END
    ELSE
    BEGIN
        PRINT N'[MIGRATION] Column dbo.products.original_price already exists — skipped.';
    END;
END;
GO

-- 3b. Cập nhật CHECK ck_products_prices & seed giá gốc 5 sản phẩm RETAIL (tách batch sau GO)
IF OBJECT_ID(N'dbo.products', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.products', N'original_price') IS NOT NULL
BEGIN
    IF EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = N'ck_products_prices'
          AND parent_object_id = OBJECT_ID(N'dbo.products')
          AND definition NOT LIKE N'%original_price%'
    )
    BEGIN
        ALTER TABLE dbo.products DROP CONSTRAINT ck_products_prices;
    END;

    IF NOT EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = N'ck_products_prices'
          AND parent_object_id = OBJECT_ID(N'dbo.products')
    )
    BEGIN
        ALTER TABLE dbo.products
        ADD CONSTRAINT ck_products_prices CHECK (
            unit_price >= 0
            AND (original_price IS NULL OR original_price >= 0)
            AND (cost_price IS NULL OR cost_price >= 0)
        );
        PRINT N'[MIGRATION] Updated constraint ck_products_prices on dbo.products.';
    END;

    UPDATE p
    SET p.original_price = CASE p.product_code
        WHEN N'PRD-001' THEN CAST(390000 AS DECIMAL(15,2))
        WHEN N'PRD-003' THEN CAST(210000 AS DECIMAL(15,2))
        WHEN N'PRD-006' THEN CAST(245000 AS DECIMAL(15,2))
        WHEN N'PRD-010' THEN CAST(160000 AS DECIMAL(15,2))
        WHEN N'PRD-014' THEN CAST(415000 AS DECIMAL(15,2))
        ELSE p.original_price
    END
    FROM dbo.products p
    WHERE p.original_price IS NULL
      AND p.product_code IN (N'PRD-001', N'PRD-003', N'PRD-006', N'PRD-010', N'PRD-014');
END;
GO

-- 4a. Thêm cột thumbnail_url trên dbo.services (ảnh cover 16:9 trên Trang chủ & /dich-vu)
IF OBJECT_ID(N'dbo.services', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.services', N'thumbnail_url') IS NULL
    BEGIN
        ALTER TABLE dbo.services
        ADD thumbnail_url NVARCHAR(500) NULL;
        PRINT N'[MIGRATION] Added column dbo.services.thumbnail_url.';
    END
    ELSE
    BEGIN
        PRINT N'[MIGRATION] Column dbo.services.thumbnail_url already exists — skipped.';
    END;
END;
GO

-- 4b. Seed đường dẫn 8 ảnh dịch vụ (chỉ điền khi NULL hoặc trống)
IF OBJECT_ID(N'dbo.services', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.services', N'thumbnail_url') IS NOT NULL
BEGIN
    UPDATE s
    SET s.thumbnail_url = CASE s.service_code
        WHEN N'SV-KHAM-TQ'  THEN N'/assets/services/kham-tong-quat.jpg'
        WHEN N'SV-TIEM'     THEN N'/assets/services/tiem-phong-vaccine.jpg'
        WHEN N'SV-TAY-GIUN' THEN N'/assets/services/tay-giun-dinh-ky.jpg'
        WHEN N'SV-XN'       THEN N'/assets/services/sieu-am-xet-nghiem.jpg'
        WHEN N'SV-TAM'      THEN N'/assets/services/tam-ve-sinh.jpg'
        WHEN N'SV-CAT-TIA'  THEN N'/assets/services/cat-tia-tao-kieu.jpg'
        WHEN N'SV-SPA'      THEN N'/assets/services/spa-tam.jpg'
        WHEN N'SV-TAI-MONG' THEN N'/assets/services/ve-sinh-tai-mong.jpg'
        ELSE s.thumbnail_url
    END
    FROM dbo.services s
    WHERE (s.thumbnail_url IS NULL OR LTRIM(RTRIM(s.thumbnail_url)) = N'')
      AND s.service_code IN (
          N'SV-KHAM-TQ', N'SV-TIEM', N'SV-TAY-GIUN', N'SV-XN',
          N'SV-TAM', N'SV-CAT-TIA', N'SV-SPA', N'SV-TAI-MONG'
      );
END;
GO

-- 5. Mở rộng CHECK ck_leave_requests_reason_group (tách Nghỉ luân phiên / Nghỉ ốm / Không lương / Đột xuất)
IF OBJECT_ID(N'dbo.leave_requests', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.leave_requests', N'leave_reason_group') IS NOT NULL
BEGIN
    IF EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = N'ck_leave_requests_reason_group'
          AND parent_object_id = OBJECT_ID(N'dbo.leave_requests')
          AND definition NOT LIKE N'%ROTATIONAL%'
    )
    BEGIN
        ALTER TABLE dbo.leave_requests DROP CONSTRAINT ck_leave_requests_reason_group;
    END;

    IF NOT EXISTS (
        SELECT 1
        FROM sys.check_constraints
        WHERE name = N'ck_leave_requests_reason_group'
          AND parent_object_id = OBJECT_ID(N'dbo.leave_requests')
    )
    BEGIN
        ALTER TABLE dbo.leave_requests
        ADD CONSTRAINT ck_leave_requests_reason_group CHECK (
            leave_reason_group IN (N'ROTATIONAL', N'SICK', N'UNPAID', N'SICK_UNPAID', N'EMERGENCY')
        );
        PRINT N'[MIGRATION] Updated constraint ck_leave_requests_reason_group on dbo.leave_requests.';
    END;
END;
GO

-- 6. Đồng bộ role_code = 'BS' cho tài khoản BS. Nguyễn Tuấn Anh (BS-776712 / bs1@animora.vn) nếu bị gán nhầm 'KH'
IF OBJECT_ID(N'dbo.users', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.staff_profiles', N'U') IS NOT NULL
BEGIN
    UPDATE u
    SET u.role_id = r_bs.role_id,
        u.updated_at = SYSDATETIME()
    FROM dbo.users u
    INNER JOIN dbo.staff_profiles sp ON sp.user_id = u.user_id
    INNER JOIN dbo.roles r_bs ON r_bs.role_code = N'BS'
    WHERE (sp.staff_code = N'BS-776712' OR u.email = N'bs1@animora.vn')
      AND sp.staff_role = N'BS'
      AND u.role_id <> r_bs.role_id;
END;
GO

-- 7. Bổ sung 5 khóa thông tin phòng khám (clinic.*) để đủ 28 tham số chuẩn trong dbo.system_settings
IF OBJECT_ID(N'dbo.system_settings', N'U') IS NOT NULL
BEGIN
    INSERT INTO dbo.system_settings (setting_key, setting_value, description)
    SELECT v.k, v.val, v.d
    FROM (VALUES
        (N'clinic.name',           N'Trung tâm Thú y & Spa Đa loài Animora', N'Tên trung tâm / phòng khám hiển thị toàn Website'),
        (N'clinic.contact_person', N'Phan Thị Đình Thùy',                    N'Người phụ trách CSKH phòng khám'),
        (N'clinic.hotline',        N'0337 203 332',                          N'Đường dây nóng CSKH phòng khám (10 số VN)'),
        (N'clinic.support_email',  N'phanthidinhthuy6@gmail.com',            N'Email hỗ trợ khách hàng chính thức'),
        (N'clinic.address',        N'Tòa nhà FPT Complex, Nam Kỳ Khởi Nghĩa, Khu đô thị FPT City, Ngũ Hành Sơn, Đà Nẵng, Vietnam', N'Địa chỉ cơ sở phòng khám chính')
    ) v(k, val, d)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.system_settings s WHERE s.setting_key = v.k);
END;
GO

PRINT N'[MIGRATION] Animora v2.1 idempotent migration completed successfully.';
GO
