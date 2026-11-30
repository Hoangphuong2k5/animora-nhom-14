-- ============================================================================
-- ANIMORA v1.5 - DU LIEU TEST (chay SAU Animora_v1.5.sql)
-- - Tat ca ngay thang tinh theo ngay chay script (khong bao gio roi vao Chu Nhat)
-- - Mat khau moi tai khoan: Animora@123   |   OTP demo: 123456
-- - Chay lai nhieu lan an toan: neu da co du lieu test thi bo qua
-- - Du lieu di qua day du cac rang buoc, trigger, so cai kho cua schema
-- ============================================================================
USE AnimoraDB;
GO
IF EXISTS (SELECT 1 FROM dbo.users WHERE user_code = N'USR-T-ADMIN')
BEGIN
    PRINT N'Du lieu test da ton tai - bo qua.';
    SET NOEXEC ON;
END
GO

-- ---------------------------------------------------------------------------
-- HAM / THU TUC TRO GIUP (se xoa o cuoi script)
-- ---------------------------------------------------------------------------
CREATE OR ALTER FUNCTION dbo.fn_seed_workday (@offset INT) RETURNS DATE
AS
BEGIN
    DECLARE @d DATE = DATEADD(DAY, @offset, CAST(SYSDATETIME() AS DATE));
    IF DATEDIFF(DAY, '19000107', @d) % 7 = 0 SET @d = DATEADD(DAY, -1, @d); -- Chu Nhat -> lui 1 ngay
    RETURN @d;
END;
GO
CREATE OR ALTER FUNCTION dbo.fn_seed_dt (@d DATE, @t TIME(0)) RETURNS DATETIME2(0)
AS
BEGIN
    RETURN DATEADD(SECOND, DATEDIFF(SECOND, CAST('00:00:00' AS TIME(0)), @t), CAST(@d AS DATETIME2(0)));
END;
GO
CREATE OR ALTER FUNCTION dbo.fn_seed_uid (@user_code NVARCHAR(30)) RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT user_id FROM dbo.users WHERE user_code = @user_code);
END;
GO
CREATE OR ALTER FUNCTION dbo.fn_seed_staff (@staff_code NVARCHAR(30)) RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT user_id FROM dbo.staff_profiles WHERE staff_code = @staff_code);
END;
GO
CREATE OR ALTER FUNCTION dbo.fn_seed_cust (@user_code NVARCHAR(30)) RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT c.customer_id FROM dbo.customers c INNER JOIN dbo.users u ON u.user_id = c.user_id WHERE u.user_code = @user_code);
END;
GO
CREATE OR ALTER FUNCTION dbo.fn_seed_pet (@pet_code NVARCHAR(30)) RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT pet_id FROM dbo.pets WHERE pet_code = @pet_code);
END;
GO
CREATE OR ALTER FUNCTION dbo.fn_seed_apt (@code NVARCHAR(30)) RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT appointment_id FROM dbo.appointments WHERE appointment_code = @code);
END;
GO
CREATE OR ALTER FUNCTION dbo.fn_seed_prod (@sku NVARCHAR(60)) RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT product_id FROM dbo.products WHERE sku = @sku);
END;
GO

-- Tao 1 lich hen (+ toi da 2 dong dich vu noi tiep) dung gia trong bang service_prices
CREATE OR ALTER PROCEDURE dbo.usp_seed_appt
    @code NVARCHAR(30), @pet_code NVARCHAR(30), @channel NVARCHAR(15), @mode NVARCHAR(20),
    @offset INT, @start TIME(0), @timing NVARCHAR(15), @status NVARCHAR(25), @pay_status NVARCHAR(20),
    @creator NVARCHAR(30),
    @svc1 NVARCHAR(30), @staff1 NVARCHAR(30), @pref1 BIT = 0,
    @svc2 NVARCHAR(30) = NULL, @staff2 NVARCHAR(30) = NULL, @pref2 BIT = 0,
    @fee_pct INT = 0, @cancel_source NVARCHAR(35) = NULL, @cancel_reason NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @pet_id BIGINT, @cust BIGINT, @sp INT, @w DECIMAL(6,2);
    SELECT @pet_id = pet_id, @cust = customer_id, @sp = species_id, @w = weight_kg
    FROM dbo.pets WHERE pet_code = @pet_code;
    IF @pet_id IS NULL THROW 53001, N'Khong tim thay thu cung', 1;

    DECLARE @d DATE = dbo.fn_seed_workday(@offset);

    -- Dong 1
    DECLARE @id1 INT, @dur1 INT, @wb1 BIT, @kind1 NVARCHAR(15), @tier1 INT, @price1 DECIMAL(15,2);
    SELECT @id1 = service_id, @dur1 = duration_minutes, @wb1 = is_weight_based, @kind1 = service_kind
    FROM dbo.services WHERE service_code = @svc1;
    IF @wb1 = 1
        SELECT @tier1 = weight_tier_id FROM dbo.weight_tiers
        WHERE species_id = @sp AND @w >= min_weight_kg AND (max_weight_kg IS NULL OR @w < max_weight_kg);
    SELECT @price1 = price FROM dbo.service_prices
    WHERE service_id = @id1 AND species_id = @sp AND is_active = 1
      AND ((@wb1 = 1 AND weight_tier_id = @tier1) OR (@wb1 = 0 AND weight_tier_id IS NULL));
    IF @price1 IS NULL THROW 53002, N'Khong co gia cho dich vu 1', 1;

    -- Dong 2 (tuy chon)
    DECLARE @id2 INT, @dur2 INT, @wb2 BIT, @kind2 NVARCHAR(15), @tier2 INT, @price2 DECIMAL(15,2);
    IF @svc2 IS NOT NULL
    BEGIN
        SELECT @id2 = service_id, @dur2 = duration_minutes, @wb2 = is_weight_based, @kind2 = service_kind
        FROM dbo.services WHERE service_code = @svc2;
        IF @wb2 = 1
            SELECT @tier2 = weight_tier_id FROM dbo.weight_tiers
            WHERE species_id = @sp AND @w >= min_weight_kg AND (max_weight_kg IS NULL OR @w < max_weight_kg);
        SELECT @price2 = price FROM dbo.service_prices
        WHERE service_id = @id2 AND species_id = @sp AND is_active = 1
          AND ((@wb2 = 1 AND weight_tier_id = @tier2) OR (@wb2 = 0 AND weight_tier_id IS NULL));
        IF @price2 IS NULL THROW 53003, N'Khong co gia cho dich vu 2', 1;
    END

    DECLARE @sur1 DECIMAL(15,2) = CASE WHEN @pref1 = 1 THEN ROUND(@price1 * 0.10, 0) ELSE 0 END;
    DECLARE @sur2 DECIMAL(15,2) = CASE WHEN @pref2 = 1 AND @price2 IS NOT NULL THEN ROUND(@price2 * 0.10, 0) ELSE 0 END;
    DECLARE @e1 TIME(0) = DATEADD(MINUTE, @dur1, @start);
    DECLARE @e2 TIME(0) = CASE WHEN @svc2 IS NOT NULL THEN DATEADD(MINUTE, @dur2, @e1) END;
    DECLARE @end TIME(0) = ISNULL(@e2, @e1);

    DECLARE @sub DECIMAL(15,2) = @price1 + ISNULL(@price2, 0);
    DECLARE @sur DECIMAL(15,2) = @sur1 + @sur2;
    DECLARE @final DECIMAL(15,2) = @sub + @sur;
    DECLARE @paid DECIMAL(15,2) = CASE WHEN @pay_status IN (N'PAID', N'PARTIAL_FEE', N'REFUNDED') THEN @final ELSE 0 END;
    DECLARE @fee DECIMAL(15,2) = CASE WHEN @pay_status = N'PARTIAL_FEE' THEN ROUND(@final * @fee_pct / 100.0, 0) ELSE 0 END;
    DECLARE @refund DECIMAL(15,2) = CASE WHEN @pay_status = N'PARTIAL_FEE' THEN @final - @fee
                                         WHEN @pay_status = N'REFUNDED' THEN @final ELSE 0 END;
    DECLARE @sched DATETIME2(0) = dbo.fn_seed_dt(@d, @start);
    DECLARE @endat DATETIME2(0) = dbo.fn_seed_dt(@d, @end);
    DECLARE @past BIT = CASE WHEN @endat < SYSDATETIME() THEN 1 ELSE 0 END;
    DECLARE @lt BIGINT = dbo.fn_seed_staff(N'LT01');
    DECLARE @creator_id BIGINT = dbo.fn_seed_uid(@creator);

    INSERT INTO dbo.appointments (
        appointment_code, customer_id, pet_id, booking_channel, counter_mode, created_by_user_id,
        scheduled_date, start_time, end_time, scheduled_at, end_at, total_duration_minutes, hold_expires_at,
        appointment_status, payment_timing, payment_status,
        checked_in_at, checked_in_by_user_id, no_show_marked_at, booked_weight_kg,
        subtotal_amount, preferred_surcharge_total, final_total_amount, paid_amount, cancellation_fee, refunded_amount,
        cancelled_at, cancelled_by_user_id, cancel_source, cancel_reason, created_at, updated_at)
    VALUES (
        @code, @cust, @pet_id, @channel, @mode, @creator_id,
        @d, @start, @end, @sched, @endat, @dur1 + ISNULL(@dur2, 0),
        CASE WHEN @status = N'HOLDING' THEN DATEADD(MINUTE, 10, SYSDATETIME()) END,
        @status, @timing, @pay_status,
        CASE WHEN @status IN (N'CHECKED_IN', N'IN_PROGRESS', N'COMPLETED') THEN DATEADD(MINUTE, -5, @sched) END,
        CASE WHEN @status IN (N'CHECKED_IN', N'IN_PROGRESS', N'COMPLETED') THEN @lt END,
        CASE WHEN @status = N'NO_SHOW' THEN DATEADD(MINUTE, 15, @sched) END,
        CASE WHEN @wb1 = 1 OR ISNULL(@wb2, 0) = 1 THEN @w END,
        @sub, @sur, @final, @paid, @fee, @refund,
        CASE WHEN @status = N'CANCELLED' THEN DATEADD(HOUR, -2, @sched) END,
        CASE WHEN @status = N'CANCELLED' THEN @creator_id END,
        CASE WHEN @status = N'CANCELLED' THEN @cancel_source END,
        CASE WHEN @status = N'CANCELLED' THEN @cancel_reason END,
        CASE WHEN @past = 1 THEN DATEADD(DAY, -1, @sched) ELSE SYSDATETIME() END,
        CASE WHEN @past = 1 THEN @endat ELSE SYSDATETIME() END);

    DECLARE @aid BIGINT = SCOPE_IDENTITY();
    DECLARE @ist1 NVARCHAR(20) = CASE @status WHEN N'COMPLETED' THEN N'COMPLETED' WHEN N'IN_PROGRESS' THEN N'IN_PROGRESS' ELSE N'WAITING' END;
    DECLARE @ist2 NVARCHAR(20) = CASE @status WHEN N'COMPLETED' THEN N'COMPLETED' ELSE N'WAITING' END;

    INSERT INTO dbo.appointment_items (
        appointment_id, service_id, sequence_order, assigned_staff_user_id, is_preferred_staff, preferred_staff_surcharge,
        booked_weight_tier_id, base_price_snapshot, line_final_amount, item_start_time, item_end_time, duration_minutes,
        item_status, care_step_stage, started_at, completed_at, completion_idempotency_key)
    VALUES (
        @aid, @id1, 1, dbo.fn_seed_staff(@staff1), @pref1, @sur1,
        @tier1, @price1, @price1 + @sur1, @start, @e1, @dur1,
        @ist1,
        CASE WHEN @kind1 = N'CARE' THEN CASE @ist1 WHEN N'COMPLETED' THEN 4 WHEN N'IN_PROGRESS' THEN 2 END END,
        CASE WHEN @ist1 IN (N'COMPLETED', N'IN_PROGRESS') THEN dbo.fn_seed_dt(@d, @start) END,
        CASE WHEN @ist1 = N'COMPLETED' THEN dbo.fn_seed_dt(@d, @e1) END,
        CASE WHEN @ist1 = N'COMPLETED' THEN CONCAT(N'COMPLETE:', @code, N':1') END);

    IF @svc2 IS NOT NULL
        INSERT INTO dbo.appointment_items (
            appointment_id, service_id, sequence_order, assigned_staff_user_id, is_preferred_staff, preferred_staff_surcharge,
            booked_weight_tier_id, base_price_snapshot, line_final_amount, item_start_time, item_end_time, duration_minutes,
            item_status, care_step_stage, started_at, completed_at, completion_idempotency_key)
        VALUES (
            @aid, @id2, 2, dbo.fn_seed_staff(@staff2), @pref2, @sur2,
            @tier2, @price2, @price2 + @sur2, @e1, @e2, @dur2,
            @ist2,
            CASE WHEN @kind2 = N'CARE' AND @ist2 = N'COMPLETED' THEN 4 END,
            CASE WHEN @ist2 = N'COMPLETED' THEN dbo.fn_seed_dt(@d, @e1) END,
            CASE WHEN @ist2 = N'COMPLETED' THEN dbo.fn_seed_dt(@d, @e2) END,
            CASE WHEN @ist2 = N'COMPLETED' THEN CONCAT(N'COMPLETE:', @code, N':2') END);
END;
GO

-- Ghi 1 dong so cai kho + cap nhat ton (luon nhat quan stock_before/after)
CREATE OR ALTER PROCEDURE dbo.usp_seed_stock
    @sku NVARCHAR(60), @type NVARCHAR(25), @qty INT, @by NVARCHAR(30),
    @ago INT = 0, @doctor NVARCHAR(30) = NULL, @apt NVARCHAR(30) = NULL,
    @ref_type NVARCHAR(35) = N'MANUAL_ADJUSTMENT', @ref_id BIGINT = NULL,
    @idem NVARCHAR(120) = NULL, @reason NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @pid BIGINT, @before INT, @delta INT, @def INT = 0;
    SELECT @pid = product_id, @before = stock_quantity FROM dbo.products WITH (UPDLOCK, ROWLOCK) WHERE sku = @sku;
    IF @pid IS NULL THROW 53010, N'Khong tim thay san pham', 1;

    IF @type IN (N'IMPORT', N'SALE_RETURN') SET @delta = @qty;
    ELSE IF @type IN (N'SALE', N'USAGE') SET @delta = -@qty;
    ELSE IF @type = N'DEFECTIVE_RETURN' BEGIN SET @delta = 0; SET @def = @qty; END
    ELSE SET @delta = @qty; -- ADJUSTMENT: co dau

    INSERT INTO dbo.stock_movements (
        product_id, movement_type, quantity_delta, defective_quantity_delta, stock_before, stock_after,
        doctor_user_id, appointment_id, reference_type, reference_id, idempotency_key, reason, created_by_user_id, created_at)
    VALUES (
        @pid, @type, @delta, @def, @before, @before + @delta,
        CASE WHEN @doctor IS NOT NULL THEN dbo.fn_seed_staff(@doctor) END,
        CASE WHEN @apt IS NOT NULL THEN dbo.fn_seed_apt(@apt) END,
        @ref_type, @ref_id, @idem, @reason, dbo.fn_seed_uid(@by), DATEADD(DAY, -@ago, SYSDATETIME()));

    UPDATE dbo.products
    SET stock_quantity = stock_quantity + @delta,
        defective_quantity = defective_quantity + @def,
        updated_at = SYSDATETIME()
    WHERE product_id = @pid;
END;
GO

-- ---------------------------------------------------------------------------
-- DU LIEU CHINH (1 transaction, loi la rollback toan bo)
-- ---------------------------------------------------------------------------
SET XACT_ABORT ON;
BEGIN TRY
BEGIN TRANSACTION;

DECLARE @pwd NVARCHAR(500) = N'$2b$10$jrRHetFymX0tq95Rbv4yWeyTumU.qqyxvcN8IJAZYBAFYKfSh49J2'; -- bcrypt("Animora@123")

-- ===== 1. TAI KHOAN =====
INSERT INTO dbo.users (user_code, role_id, full_name, email, phone_number, password_hash, account_status, is_email_verified)
SELECT v.code, r.role_id, v.name, v.email, v.phone,
       CASE WHEN v.st = N'WALK_IN' THEN NULL ELSE @pwd END, v.st,
       CASE WHEN v.email IS NULL THEN 0 ELSE 1 END
FROM (VALUES
    (N'USR-T-ADMIN', N'AD',   N'Quản trị viên Animora',      N'admin@animora.test', N'0900000001', N'ACTIVE'),
    (N'USR-T-QL01',  N'QL',   N'Nguyễn Thị Quỳnh',           N'ql01@animora.test',  N'0900000002', N'ACTIVE'),
    (N'USR-T-BS01',  N'BS',   N'BS. Nguyễn Hoàng Long',      N'bs01@animora.test',  N'0900000003', N'ACTIVE'),
    (N'USR-T-BS02',  N'BS',   N'BS. Trần Thị Mai',           N'bs02@animora.test',  N'0900000004', N'ACTIVE'),
    (N'USR-T-NVCS01',N'NVCS', N'Lê Văn Tài',                 N'nvcs01@animora.test',N'0900000005', N'ACTIVE'),
    (N'USR-T-NVCS02',N'NVCS', N'Phạm Thị Hạnh',              N'nvcs02@animora.test',N'0900000006', N'ACTIVE'),
    (N'USR-T-LT01',  N'LT',   N'Đỗ Thu Trang',               N'lt01@animora.test',  N'0900000007', N'ACTIVE'),
    (N'USR-T-LT02',  N'LT',   N'Bùi Quốc Việt',              N'lt02@animora.test',  N'0900000008', N'ACTIVE'),
    (N'USR-T-SUP1',  N'SUP',  N'Công ty TNHH Dược Thú Y Việt Pet', N'sup1@animora.test', N'0902000001', N'ACTIVE'),
    (N'USR-T-SUP2',  N'SUP',  N'Công ty Pet Mart Distribution',    N'sup2@animora.test', N'0902000002', N'ACTIVE'),
    (N'USR-T-KH01',  N'KH',   N'Nguyễn Minh Anh',            N'kh01@animora.test',  N'0901000001', N'ACTIVE'),
    (N'USR-T-KH02',  N'KH',   N'Trần Quốc Bảo',              N'kh02@animora.test',  N'0901000002', N'ACTIVE'),
    (N'USR-T-KH03',  N'KH',   N'Lê Thu Hà',                  N'kh03@animora.test',  N'0901000003', N'ACTIVE'),
    (N'USR-T-KH04',  N'KH',   N'Phạm Văn Đức',               N'kh04@animora.test',  N'0901000004', N'ACTIVE'),
    (N'USR-T-KH05',  N'KH',   N'Võ Thị Lan (khách vãng lai)',NULL,                  N'0901000005', N'WALK_IN')
) v(code, role, name, email, phone, st)
INNER JOIN dbo.roles r ON r.role_code = v.role;

-- ===== 2. NHAN SU (luong khop salary_audit_logs ben duoi) =====
INSERT INTO dbo.staff_profiles (user_id, staff_code, staff_role, specialization, biography, hire_date, current_salary)
SELECT dbo.fn_seed_uid(v.uc), v.sc, v.role, v.spec, v.bio, v.hd, v.sal
FROM (VALUES
    (N'USR-T-QL01',   N'QL01',   N'QL',   NULL,                          N'Quản lý phòng khám',                    '2024-01-15', 25000000),
    (N'USR-T-BS01',   N'BS01',   N'BS',   N'Nội khoa chó mèo',           N'8 năm kinh nghiệm nội khoa thú nhỏ',     '2024-02-01', 20000000),
    (N'USR-T-BS02',   N'BS02',   N'BS',   N'Thú cưng nhỏ (thỏ, chuột)',  N'Chuyên thú cưng đặc biệt',               '2024-03-01', 19000000),
    (N'USR-T-NVCS01', N'NVCS01', N'NVCS', NULL,                          N'Nhân viên spa & grooming',               '2024-04-01', 10000000),
    (N'USR-T-NVCS02', N'NVCS02', N'NVCS', NULL,                          N'Nhân viên spa & grooming',               '2024-05-01',  9500000),
    (N'USR-T-LT01',   N'LT01',   N'LT',   NULL,                          N'Lễ tân ca chính',                        '2024-06-01',  9000000),
    (N'USR-T-LT02',   N'LT02',   N'LT',   NULL,                          N'Lễ tân',                                 '2024-07-01',  8500000)
) v(uc, sc, role, spec, bio, hd, sal);

INSERT INTO dbo.salary_audit_logs (target_user_id, old_salary, new_salary, reason, changed_by_user_id, created_at)
SELECT dbo.fn_seed_staff(v.sc), v.old_s, v.new_s, v.reason, dbo.fn_seed_staff(N'QL01'), DATEADD(DAY, -v.ago, SYSDATETIME())
FROM (VALUES
    (N'BS01',   18000000, 20000000, N'Tăng lương định kỳ', 60),
    (N'NVCS01',  9000000, 10000000, N'Đánh giá hiệu suất tốt', 45),
    (N'LT01',    8500000,  9000000, N'Điều chỉnh theo thâm niên', 30)
) v(sc, old_s, new_s, reason, ago);

-- ===== 3. NHA CUNG CAP =====
INSERT INTO dbo.suppliers (user_id, supplier_code, supplier_name, contact_person, phone_number, email, address, tax_code, is_default_pharma)
VALUES
 (dbo.fn_seed_uid(N'USR-T-SUP1'), N'SUP-VP', N'Công ty TNHH Dược Thú Y Việt Pet', N'Nguyễn Văn Dược', N'0902000001', N'sup1@animora.test', N'12 Nguyễn Văn Linh, Q.7, TP.HCM', N'0312345678', 1),
 (dbo.fn_seed_uid(N'USR-T-SUP2'), N'SUP-PM', N'Công ty Pet Mart Distribution',   N'Trần Thị Phân Phối', N'0902000002', N'sup2@animora.test', N'88 Lê Văn Việt, TP. Thủ Đức, TP.HCM', N'0398765432', 0);

-- ===== 4. KHACH HANG =====
INSERT INTO dbo.customers (user_id, is_walk_in, date_of_birth, gender, default_address, is_postpaid_locked, postpaid_locked_at, postpaid_lock_reason)
SELECT dbo.fn_seed_uid(v.uc), v.wi, v.dob, v.g, v.addr, v.lk,
       CASE WHEN v.lk = 1 THEN DATEADD(DAY, -30, SYSDATETIME()) END,
       CASE WHEN v.lk = 1 THEN N'Đạt 2 violation trong 90 ngày (Không đến + Hủy < 3 giờ)' END
FROM (VALUES
    (N'USR-T-KH01', 0, '1992-05-14', N'FEMALE', N'25 Lê Lợi, Q.1, TP.HCM', 0),
    (N'USR-T-KH02', 0, '1988-11-02', N'MALE',   N'101 Cách Mạng Tháng 8, Q.3, TP.HCM', 0),
    (N'USR-T-KH03', 0, '1995-03-21', N'FEMALE', N'7 Phạm Văn Đồng, TP. Thủ Đức', 0),
    (N'USR-T-KH04', 0, '1985-09-09', N'MALE',   N'45 Trần Hưng Đạo, Q.5, TP.HCM', 1),
    (N'USR-T-KH05', 1, NULL,         N'FEMALE', NULL, 0)
) v(uc, wi, dob, g, addr, lk);

INSERT INTO dbo.customer_addresses (customer_id, address_label, recipient_name, recipient_phone, address_line, ward, district, province, is_default)
VALUES
 (dbo.fn_seed_cust(N'USR-T-KH01'), N'Nhà riêng', N'Nguyễn Minh Anh', N'0901000001', N'25 Lê Lợi', N'Bến Nghé', N'Quận 1', N'TP. Hồ Chí Minh', 1),
 (dbo.fn_seed_cust(N'USR-T-KH01'), N'Công ty',   N'Nguyễn Minh Anh', N'0901000001', N'200 Điện Biên Phủ', N'Phường 7', N'Quận 3', N'TP. Hồ Chí Minh', 0),
 (dbo.fn_seed_cust(N'USR-T-KH02'), N'Nhà riêng', N'Trần Quốc Bảo',  N'0901000002', N'101 Cách Mạng Tháng 8', N'Phường 5', N'Quận 3', N'TP. Hồ Chí Minh', 1),
 (dbo.fn_seed_cust(N'USR-T-KH03'), N'Nhà riêng', N'Lê Thu Hà',      N'0901000003', N'7 Phạm Văn Đồng', N'Hiệp Bình Chánh', N'TP. Thủ Đức', N'TP. Hồ Chí Minh', 1);

-- ===== 5. THU CUNG =====
INSERT INTO dbo.pets (pet_code, customer_id, species_id, breed_id, pet_name, gender, birth_date, estimated_age_months,
                      coat_color, weight_kg, weight_source, allergies, special_behaviors, neutered_status,
                      medical_locked, medical_locked_by, medical_locked_at, created_by_user_id)
SELECT v.pc, dbo.fn_seed_cust(v.kh), s.species_id, b.breed_id, v.nm, v.g, v.bd, v.age, v.color, v.w, v.wsrc,
       v.alg, v.beh, v.neu, v.lk,
       CASE WHEN v.lk = 1 THEN dbo.fn_seed_staff(N'BS01') END,
       CASE WHEN v.lk = 1 THEN DATEADD(DAY, -28, SYSDATETIME()) END,
       dbo.fn_seed_uid(v.creator)
FROM (VALUES
    (N'PET-T-0001', N'USR-T-KH01', N'DOG',    N'Poodle',                       N'Bông',  N'FEMALE', '2022-03-10', 44, N'Trắng',  4.20, N'DOCTOR_VERIFIED',    N'Dị ứng thịt gà',   NULL,                 N'NEUTERED', 1, N'USR-T-KH01'),
    (N'PET-T-0002', N'USR-T-KH01', N'CAT',    N'Anh lông ngắn',                N'Mun',   N'MALE',   '2021-07-01', 64, N'Xám xanh',4.50, N'CUSTOMER_DECLARED',  NULL,                NULL,                 N'NEUTERED', 0, N'USR-T-KH01'),
    (N'PET-T-0003', N'USR-T-KH02', N'DOG',    N'Golden Retriever',             N'Lu',    N'MALE',   '2020-01-20', 82, N'Vàng',   28.00, N'DOCTOR_VERIFIED',    N'Dị ứng hải sản',   N'Sợ tiếng máy sấy',  N'INTACT',   1, N'USR-T-KH02'),
    (N'PET-T-0004', N'USR-T-KH03', N'RABBIT', N'Thỏ Hà Lan (Holland Lop)',     N'Mochi', N'FEMALE', '2023-02-15', 33, N'Nâu',     1.80, N'CUSTOMER_DECLARED',  NULL,                NULL,                 N'UNKNOWN',  0, N'USR-T-KH03'),
    (N'PET-T-0005', N'USR-T-KH03', N'RODENT', N'Hamster Bear',                 N'Hami',  N'MALE',   '2025-06-01', 17, N'Vàng nhạt',0.15,N'CUSTOMER_DECLARED',  NULL,                NULL,                 N'UNKNOWN',  0, N'USR-T-KH03'),
    (N'PET-T-0006', N'USR-T-KH04', N'CAT',    N'Ba Tư',                        N'Kiki',  N'FEMALE', '2022-09-09', 38, N'Trắng kem',3.60,N'CUSTOMER_DECLARED',  NULL,                N'Hay cắn khi cắt móng', N'INTACT', 0, N'USR-T-KH04'),
    (N'PET-T-0007', N'USR-T-KH02', N'DOG',    N'Corgi',                        N'Tom',   N'MALE',   '2019-04-04', 91, N'Vàng trắng',9.00,N'CUSTOMER_DECLARED', NULL,                NULL,                 N'NEUTERED', 0, N'USR-T-KH02'),
    (N'PET-T-0008', N'USR-T-KH05', N'DOG',    N'Chó lai',                      N'Cún',   N'MALE',   NULL,         24, N'Nâu đen',  4.80, N'RECEPTIONIST_DECLARED', NULL,             NULL,                 N'UNKNOWN',  0, N'USR-T-LT01')
) v(pc, kh, sp, breed, nm, g, bd, age, color, w, wsrc, alg, beh, neu, lk, creator)
INNER JOIN dbo.pet_species s ON s.species_code = v.sp
LEFT JOIN dbo.pet_breeds b ON b.species_id = s.species_id AND b.breed_name = v.breed;

-- Thu cung da bi an (de test QL khoi phuc)
UPDATE dbo.pets
SET is_hidden = 1, hidden_reason = N'Đã gửi nuôi người thân, không còn chăm sóc',
    hidden_by_user_id = dbo.fn_seed_uid(N'USR-T-KH02'), hidden_at = DATEADD(DAY, -20, SYSDATETIME())
WHERE pet_code = N'PET-T-0007';

INSERT INTO dbo.pet_customer_notes (pet_id, content, created_by_user_id, created_at, is_confirmed_by_doctor, merged_target_field, confirmed_by_doctor_id, confirmed_at)
VALUES
 (dbo.fn_seed_pet(N'PET-T-0001'), N'Bé hay ngứa tai sau khi tắm, mong bác sĩ kiểm tra', dbo.fn_seed_uid(N'USR-T-KH01'), DATEADD(DAY, -3, SYSDATETIME()), 0, NULL, NULL, NULL),
 (dbo.fn_seed_pet(N'PET-T-0003'), N'Bé nôn sau khi ăn thức ăn có cá', dbo.fn_seed_uid(N'USR-T-KH02'), DATEADD(DAY, -27, SYSDATETIME()), 1, N'ALLERGY', dbo.fn_seed_staff(N'BS01'), DATEADD(DAY, -26, SYSDATETIME()));

-- ===== 6. VOUCHER =====
INSERT INTO dbo.vouchers (voucher_code, voucher_name, voucher_scope, discount_type, discount_value, max_discount_amount, min_order_amount,
                          is_emergency_comp, usage_limit, used_count, start_at, end_at, created_by_user_id)
VALUES
 (N'WELCOME10', N'Chào mừng - giảm 10%', N'ALL',     N'PERCENTAGE',   10, 50000, 100000, 0, 100, 0, DATEADD(DAY, -30, SYSDATETIME()), DATEADD(DAY, 60, SYSDATETIME()), dbo.fn_seed_staff(N'QL01')),
 (N'SHOP50K',   N'Shop giảm 50.000đ',    N'SHOP',    N'FIXED_AMOUNT', 50000, NULL, 300000, 0, 50, 1, DATEADD(DAY, -30, SYSDATETIME()), DATEADD(DAY, 60, SYSDATETIME()), dbo.fn_seed_staff(N'QL01')),
 (N'EMG15',     N'Bồi thường nghỉ đột xuất 15%', N'SERVICE', N'PERCENTAGE', 15, NULL, 0, 1, NULL, 0, DATEADD(DAY, -1, SYSDATETIME()), DATEADD(DAY, 90, SYSDATETIME()), dbo.fn_seed_staff(N'QL01'));

INSERT INTO dbo.user_vouchers (customer_id, voucher_id, voucher_status, saved_at, used_at)
SELECT dbo.fn_seed_cust(v.kh), vc.voucher_id, v.st, DATEADD(DAY, -10, SYSDATETIME()), CASE WHEN v.st = N'USED' THEN DATEADD(DAY, -8, SYSDATETIME()) END
FROM (VALUES
    (N'USR-T-KH01', N'WELCOME10', N'UNUSED'),
    (N'USR-T-KH03', N'WELCOME10', N'UNUSED'),
    (N'USR-T-KH02', N'SHOP50K',   N'USED'),
    (N'USR-T-KH02', N'EMG15',     N'UNUSED')
) v(kh, vc, st)
INNER JOIN dbo.vouchers vc ON vc.voucher_code = v.vc;

-- ===== 7. SAN PHAM / KHO CHUNG (ton = 0, so cai kho se cong ton) =====
INSERT INTO dbo.products (sku, product_code, product_category_id, product_name, brand, unit_name, product_type,
                          unit_price, cost_price, requires_prescription, target_species_codes, default_supplier_id,
                          lead_time_days, safety_stock_days, is_hidden)
SELECT v.sku, v.code, c.product_category_id, v.nm, v.brand, v.unit, v.ptype, v.price, v.cost, v.rx, v.sp, s.supplier_id, 3, 7, v.hid
FROM (VALUES
    (N'SKU-P01', N'P01', N'Thức ăn',           N'Hạt Royal Canin Poodle 1.5kg',          N'Royal Canin', N'Túi',  N'RETAIL',   285000, 210000, 0, N'DOG',                       N'SUP-PM', 0),
    (N'SKU-P02', N'P02', N'Thức ăn',           N'Pate Whiskas mèo 85g',                  N'Whiskas',     N'Gói',  N'RETAIL',    18000,  11000, 0, N'CAT',                       N'SUP-PM', 0),
    (N'SKU-P03', N'P03', N'Thức ăn',           N'Cỏ khô Timothy cho thỏ 500g',           N'Oxbow',       N'Túi',  N'RETAIL',    95000,  62000, 0, N'RABBIT,RODENT',             N'SUP-PM', 0),
    (N'SKU-P04', N'P04', N'Phụ kiện',          N'Vòng cổ nylon size M',                  N'Petmate',     N'Cái',  N'RETAIL',    65000,  30000, 0, NULL,                         N'SUP-PM', 0),
    (N'SKU-P05', N'P05', N'Chăm sóc & Vệ sinh',N'Sữa tắm thảo mộc 250ml',               N'Bio-Groom',   N'Chai', N'RETAIL',   120000,  70000, 0, N'DOG,CAT',                   N'SUP-PM', 0),
    (N'SKU-P06', N'P06', N'Phụ kiện',          N'Đồ chơi gặm xương (ngừng kinh doanh)',  N'Kong',        N'Cái',  N'RETAIL',    55000,  25000, 0, N'DOG',                       N'SUP-PM', 1),
    (N'SKU-M01', N'M01', N'Thuốc thú y',       N'Amoxicillin 250mg (hộp 20 viên)',       N'Vemedim',     N'Hộp',  N'MEDICINE',  85000,  52000, 1, N'DOG,CAT',                   N'SUP-VP', 0),
    (N'SKU-M02', N'M02', N'Thuốc thú y',       N'Prednisolone 5mg (hộp 30 viên)',        N'Vemedim',     N'Hộp',  N'MEDICINE',  70000,  40000, 1, N'DOG,CAT',                   N'SUP-VP', 0),
    (N'SKU-M03', N'M03', N'Thuốc thú y',       N'Meloxicam 1.5mg/ml 10ml',               N'Metacam',     N'Lọ',   N'MEDICINE', 130000,  90000, 1, N'DOG,CAT',                   N'SUP-VP', 0),
    (N'SKU-M04', N'M04', N'Thuốc thú y',       N'Enrofloxacin 2.5% 10ml',                N'Baytril',     N'Lọ',   N'MEDICINE',  95000,  60000, 1, N'DOG,CAT,RABBIT,RODENT',     N'SUP-VP', 0),
    (N'SKU-M05', N'M05', N'Thuốc thú y',       N'Nhỏ mắt Tobramycin 5ml',                N'Tobrex',      N'Lọ',   N'MEDICINE',  55000,  30000, 1, N'DOG,CAT',                   N'SUP-VP', 0),
    (N'SKU-M06', N'M06', N'Thuốc thú y',       N'Thuốc tẩy giun Drontal Plus',           N'Bayer',       N'Hộp',  N'MEDICINE',  60000,  38000, 1, N'DOG,CAT',                   N'SUP-VP', 0),
    (N'SKU-V01', N'V01', N'Vắc-xin',           N'Vắc-xin 5 bệnh chó (Vanguard Plus 5)',  N'Zoetis',      N'Liều', N'VACCINE',  220000, 150000, 1, N'DOG',                       N'SUP-VP', 0),
    (N'SKU-V02', N'V02', N'Vắc-xin',           N'Vắc-xin 4 bệnh mèo (Felocell 4)',       N'Zoetis',      N'Liều', N'VACCINE',  240000, 165000, 1, N'CAT',                       N'SUP-VP', 0)
) v(sku, code, cat, nm, brand, unit, ptype, price, cost, rx, sp, sup, hid)
INNER JOIN dbo.product_categories c ON c.category_name = v.cat
INNER JOIN dbo.suppliers s ON s.supplier_code = v.sup;

-- ===== 8. DON NHAP PO =====
INSERT INTO dbo.purchase_orders (po_code, supplier_id, created_by_ql_id, po_status, expected_delivery_date, supplier_has_adjustment, supplier_note,
                                 sent_at, supplier_responded_at, shipped_at, received_at, stocked_at, notes)
SELECT v.pc, s.supplier_id, dbo.fn_seed_staff(N'QL01'), v.st, CAST(DATEADD(DAY, v.exp, SYSDATETIME()) AS DATE), v.adj, v.snote,
       CASE WHEN v.sent IS NOT NULL THEN DATEADD(DAY, v.sent, SYSDATETIME()) END,
       CASE WHEN v.resp IS NOT NULL THEN DATEADD(DAY, v.resp, SYSDATETIME()) END,
       CASE WHEN v.shp  IS NOT NULL THEN DATEADD(DAY, v.shp,  SYSDATETIME()) END,
       CASE WHEN v.rcv  IS NOT NULL THEN DATEADD(DAY, v.rcv,  SYSDATETIME()) END,
       CASE WHEN v.stk  IS NOT NULL THEN DATEADD(DAY, v.stk,  SYSDATETIME()) END,
       v.note
FROM (VALUES
    (N'PO-T-0001', N'SUP-VP', N'STOCKED',           -28, 0, NULL,                       -30, -30, -29, -28, -28, N'Nhập thuốc & vắc-xin đợt đầu'),
    (N'PO-T-0002', N'SUP-PM', N'STOCKED',           -26, 0, NULL,                       -28, -28, -27, -27, -27, N'Nhập hàng Shop đợt đầu'),
    (N'PO-T-0003', N'SUP-VP', N'SHIPPING',            2, 0, NULL,                        -3,  -3,  -1, NULL, NULL, N'Đang giao thuốc tẩy giun (đã hết hàng)'),
    (N'PO-T-0004', N'SUP-VP', N'SUPPLIER_ADJUSTED',   5, 1, N'NCC chỉ còn 30 liều vắc-xin', -1, 0, NULL, NULL, NULL, N'Chờ QL chấp nhận số lượng NCC chỉnh'),
    (N'PO-T-0005', N'SUP-PM', N'DRAFT',               7, 0, NULL,                       NULL, NULL, NULL, NULL, NULL, N'Nháp bổ sung pate mèo')
) v(pc, sup, st, exp, adj, snote, sent, resp, shp, rcv, stk, note)
INNER JOIN dbo.suppliers s ON s.supplier_code = v.sup;

INSERT INTO dbo.purchase_order_items (po_id, product_id, ordered_quantity, supplier_confirmed_quantity,
                                      received_good_quantity, received_defective_quantity, unit_cost, line_total)
SELECT po.po_id, dbo.fn_seed_prod(v.sku), v.ord, v.conf, v.good, v.def, v.cost, v.ord * v.cost
FROM (VALUES
    (N'PO-T-0001', N'SKU-M01', 200, 200, 200, 0, 52000),
    (N'PO-T-0001', N'SKU-M02', 150, 150, 150, 0, 40000),
    (N'PO-T-0001', N'SKU-M03',  80,  80,  80, 0, 90000),
    (N'PO-T-0001', N'SKU-M04', 100, 100,  95, 5, 60000),
    (N'PO-T-0001', N'SKU-M05', 100, 100, 100, 0, 30000),
    (N'PO-T-0001', N'SKU-V01',  60,  60,  60, 0, 150000),
    (N'PO-T-0001', N'SKU-V02',  40,  40,  40, 0, 165000),
    (N'PO-T-0002', N'SKU-P01',  80,  80,  80, 0, 210000),
    (N'PO-T-0002', N'SKU-P02', 300, 300, 300, 0, 11000),
    (N'PO-T-0002', N'SKU-P03',  60,  60,  60, 0, 62000),
    (N'PO-T-0002', N'SKU-P04', 100, 100, 100, 0, 30000),
    (N'PO-T-0002', N'SKU-P05',  90,  90,  90, 0, 70000),
    (N'PO-T-0003', N'SKU-M06',  50,  50,   0, 0, 38000),
    (N'PO-T-0004', N'SKU-V01',  40,  30,   0, 0, 150000),
    (N'PO-T-0005', N'SKU-P02', 100, NULL,  0, 0, 11000)
) v(pc, sku, ord, conf, good, def, cost)
INNER JOIN dbo.purchase_orders po ON po.po_code = v.pc;

UPDATE po
SET total_amount = x.total
FROM dbo.purchase_orders po
INNER JOIN (SELECT po_id, SUM(line_total) AS total FROM dbo.purchase_order_items GROUP BY po_id) x ON x.po_id = po.po_id;

INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
SELECT po.po_id, v.old_s, v.new_s, CASE v.who WHEN N'QL' THEN dbo.fn_seed_staff(N'QL01') ELSE s.user_id END, v.note, DATEADD(DAY, v.ago, SYSDATETIME())
FROM (VALUES
    (N'PO-T-0001', NULL, N'DRAFT', N'QL', N'Tạo nháp', -31),
    (N'PO-T-0001', N'DRAFT', N'SENT', N'QL', N'Gửi NCC', -30),
    (N'PO-T-0001', N'SENT', N'SUPPLIER_CONFIRMED', N'SUP', N'NCC xác nhận', -30),
    (N'PO-T-0001', N'SUPPLIER_CONFIRMED', N'SHIPPING', N'SUP', N'NCC đang giao', -29),
    (N'PO-T-0001', N'SHIPPING', N'RECEIVED', N'QL', N'Đã nhận, kiểm đếm: 5 chai Enrofloxacin bể', -28),
    (N'PO-T-0001', N'RECEIVED', N'STOCKED', N'QL', N'Nhập kho phần đạt chuẩn', -28),
    (N'PO-T-0002', NULL, N'DRAFT', N'QL', N'Tạo nháp', -29),
    (N'PO-T-0002', N'DRAFT', N'SENT', N'QL', N'Gửi NCC', -28),
    (N'PO-T-0002', N'SENT', N'SUPPLIER_CONFIRMED', N'SUP', N'NCC xác nhận', -28),
    (N'PO-T-0002', N'SUPPLIER_CONFIRMED', N'SHIPPING', N'SUP', N'NCC đang giao', -27),
    (N'PO-T-0002', N'SHIPPING', N'RECEIVED', N'QL', N'Đã nhận đủ', -27),
    (N'PO-T-0002', N'RECEIVED', N'STOCKED', N'QL', N'Nhập kho', -27),
    (N'PO-T-0003', NULL, N'DRAFT', N'QL', N'Tạo từ đề xuất BS', -4),
    (N'PO-T-0003', N'DRAFT', N'SENT', N'QL', N'Gửi NCC', -3),
    (N'PO-T-0003', N'SENT', N'SUPPLIER_CONFIRMED', N'SUP', N'NCC xác nhận', -3),
    (N'PO-T-0003', N'SUPPLIER_CONFIRMED', N'SHIPPING', N'SUP', N'NCC đang giao', -1),
    (N'PO-T-0004', NULL, N'DRAFT', N'QL', N'Tạo nháp', -2),
    (N'PO-T-0004', N'DRAFT', N'SENT', N'QL', N'Gửi NCC', -1),
    (N'PO-T-0004', N'SENT', N'SUPPLIER_ADJUSTED', N'SUP', N'NCC chỉnh còn 30 liều', 0),
    (N'PO-T-0005', NULL, N'DRAFT', N'QL', N'Tạo nháp', 0)
) v(pc, old_s, new_s, who, note, ago)
INNER JOIN dbo.purchase_orders po ON po.po_code = v.pc
INNER JOIN dbo.suppliers s ON s.supplier_id = po.supplier_id;

-- Nhap kho tu PO da STOCKED
DECLARE @po1 BIGINT = (SELECT po_id FROM dbo.purchase_orders WHERE po_code = N'PO-T-0001');
DECLARE @po2 BIGINT = (SELECT po_id FROM dbo.purchase_orders WHERE po_code = N'PO-T-0002');

EXEC dbo.usp_seed_stock N'SKU-M01', N'IMPORT', 200, N'USR-T-QL01', 28, @ref_type = N'PURCHASE_ORDER', @ref_id = @po1, @idem = N'IMPORT:PO-T-0001:SKU-M01';
EXEC dbo.usp_seed_stock N'SKU-M02', N'IMPORT', 150, N'USR-T-QL01', 28, @ref_type = N'PURCHASE_ORDER', @ref_id = @po1, @idem = N'IMPORT:PO-T-0001:SKU-M02';
EXEC dbo.usp_seed_stock N'SKU-M03', N'IMPORT',  80, N'USR-T-QL01', 28, @ref_type = N'PURCHASE_ORDER', @ref_id = @po1, @idem = N'IMPORT:PO-T-0001:SKU-M03';
EXEC dbo.usp_seed_stock N'SKU-M04', N'IMPORT',  95, N'USR-T-QL01', 28, @ref_type = N'PURCHASE_ORDER', @ref_id = @po1, @idem = N'IMPORT:PO-T-0001:SKU-M04';
EXEC dbo.usp_seed_stock N'SKU-M04', N'DEFECTIVE_RETURN', 5, N'USR-T-QL01', 28, @ref_type = N'PURCHASE_ORDER', @ref_id = @po1, @idem = N'DEFECT:PO-T-0001:SKU-M04', @reason = N'5 chai bể khi giao hàng';
EXEC dbo.usp_seed_stock N'SKU-M05', N'IMPORT', 100, N'USR-T-QL01', 28, @ref_type = N'PURCHASE_ORDER', @ref_id = @po1, @idem = N'IMPORT:PO-T-0001:SKU-M05';
EXEC dbo.usp_seed_stock N'SKU-V01', N'IMPORT',  60, N'USR-T-QL01', 28, @ref_type = N'PURCHASE_ORDER', @ref_id = @po1, @idem = N'IMPORT:PO-T-0001:SKU-V01';
EXEC dbo.usp_seed_stock N'SKU-V02', N'IMPORT',  40, N'USR-T-QL01', 28, @ref_type = N'PURCHASE_ORDER', @ref_id = @po1, @idem = N'IMPORT:PO-T-0001:SKU-V02';
EXEC dbo.usp_seed_stock N'SKU-P01', N'IMPORT',  80, N'USR-T-QL01', 27, @ref_type = N'PURCHASE_ORDER', @ref_id = @po2, @idem = N'IMPORT:PO-T-0002:SKU-P01';
EXEC dbo.usp_seed_stock N'SKU-P02', N'IMPORT', 300, N'USR-T-QL01', 27, @ref_type = N'PURCHASE_ORDER', @ref_id = @po2, @idem = N'IMPORT:PO-T-0002:SKU-P02';
EXEC dbo.usp_seed_stock N'SKU-P03', N'IMPORT',  60, N'USR-T-QL01', 27, @ref_type = N'PURCHASE_ORDER', @ref_id = @po2, @idem = N'IMPORT:PO-T-0002:SKU-P03';
EXEC dbo.usp_seed_stock N'SKU-P04', N'IMPORT', 100, N'USR-T-QL01', 27, @ref_type = N'PURCHASE_ORDER', @ref_id = @po2, @idem = N'IMPORT:PO-T-0002:SKU-P04';
EXEC dbo.usp_seed_stock N'SKU-P05', N'IMPORT',  90, N'USR-T-QL01', 27, @ref_type = N'PURCHASE_ORDER', @ref_id = @po2, @idem = N'IMPORT:PO-T-0002:SKU-P05';
EXEC dbo.usp_seed_stock N'SKU-P02', N'ADJUSTMENT', -3, N'USR-T-QL01', 15, @reason = N'Hết hạn sử dụng 3 gói pate khi kiểm kê', @idem = N'ADJ:SKU-P02:EXPIRED';

-- ===== 9. LICH HEN (nghiep vu: Online/Quay, tra truoc/tra sau, huy, khong den, dang lam, giu cho...) =====
-- 9a. Lich da hoan thanh / huy / khong den (phuc vu dashboard & violation)
EXEC dbo.usp_seed_appt @code=N'APT-T-0001', @pet_code=N'PET-T-0001', @channel=N'ONLINE', @mode=N'NONE', @offset=-28, @start='09:00', @timing=N'PREPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-KH01', @svc1=N'SV-KHAM-TQ', @staff1=N'BS01', @svc2=N'SV-TIEM', @staff2=N'BS01';
EXEC dbo.usp_seed_appt @code=N'APT-T-0002', @pet_code=N'PET-T-0002', @channel=N'ONLINE', @mode=N'NONE', @offset=-25, @start='08:30', @timing=N'POSTPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-KH01', @svc1=N'SV-TAM', @staff1=N'NVCS01', @svc2=N'SV-TAI-MONG', @staff2=N'NVCS01';
EXEC dbo.usp_seed_appt @code=N'APT-T-0003', @pet_code=N'PET-T-0003', @channel=N'COUNTER', @mode=N'SCHEDULED', @offset=-21, @start='13:30', @timing=N'POSTPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-LT01', @svc1=N'SV-CAT-TIA', @staff1=N'NVCS02';
EXEC dbo.usp_seed_appt @code=N'APT-T-0004', @pet_code=N'PET-T-0004', @channel=N'ONLINE', @mode=N'NONE', @offset=-18, @start='10:00', @timing=N'PREPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-KH03', @svc1=N'SV-KHAM-TQ', @staff1=N'BS02', @pref1=1;
EXEC dbo.usp_seed_appt @code=N'APT-T-0005', @pet_code=N'PET-T-0005', @channel=N'ONLINE', @mode=N'NONE', @offset=-15, @start='14:00', @timing=N'PREPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-KH03', @svc1=N'SV-SPA', @staff1=N'NVCS01';
EXEC dbo.usp_seed_appt @code=N'APT-T-0006', @pet_code=N'PET-T-0006', @channel=N'ONLINE', @mode=N'NONE', @offset=-35, @start='08:00', @timing=N'POSTPAID', @status=N'NO_SHOW', @pay_status=N'UNPAID', @creator=N'USR-T-KH04', @svc1=N'SV-TAM', @staff1=N'NVCS02';
EXEC dbo.usp_seed_appt @code=N'APT-T-0007', @pet_code=N'PET-T-0006', @channel=N'ONLINE', @mode=N'NONE', @offset=-30, @start='15:00', @timing=N'POSTPAID', @status=N'CANCELLED', @pay_status=N'UNPAID', @creator=N'USR-T-KH04', @svc1=N'SV-TAI-MONG', @staff1=N'NVCS01', @cancel_source=N'CUSTOMER', @cancel_reason=N'Khách hủy gấp trước giờ hẹn dưới 3 giờ';
EXEC dbo.usp_seed_appt @code=N'APT-T-0008', @pet_code=N'PET-T-0001', @channel=N'ONLINE', @mode=N'NONE', @offset=-12, @start='16:00', @timing=N'PREPAID', @status=N'CANCELLED', @pay_status=N'PARTIAL_FEE', @creator=N'USR-T-KH01', @svc1=N'SV-SPA', @staff1=N'NVCS02', @fee_pct=30, @cancel_source=N'CUSTOMER', @cancel_reason=N'Hủy dưới 3 giờ - giữ 30%, hoàn 70%';
EXEC dbo.usp_seed_appt @code=N'APT-T-0009', @pet_code=N'PET-T-0002', @channel=N'ONLINE', @mode=N'NONE', @offset=-10, @start='09:00', @timing=N'PREPAID', @status=N'NO_SHOW', @pay_status=N'PARTIAL_FEE', @creator=N'USR-T-KH01', @svc1=N'SV-TAM', @staff1=N'NVCS01', @fee_pct=100;
EXEC dbo.usp_seed_appt @code=N'APT-T-0010', @pet_code=N'PET-T-0003', @channel=N'COUNTER', @mode=N'WALK_IN_NOW', @offset=-7, @start='10:30', @timing=N'PREPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-LT01', @svc1=N'SV-TAM', @staff1=N'NVCS01';
EXEC dbo.usp_seed_appt @code=N'APT-T-0011', @pet_code=N'PET-T-0008', @channel=N'COUNTER', @mode=N'WALK_IN_NOW', @offset=-6, @start='14:00', @timing=N'POSTPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-LT01', @svc1=N'SV-KHAM-TQ', @staff1=N'BS01';
EXEC dbo.usp_seed_appt @code=N'APT-T-0012', @pet_code=N'PET-T-0004', @channel=N'ONLINE', @mode=N'NONE', @offset=-5, @start='09:00', @timing=N'PREPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-KH03', @svc1=N'SV-TIEM', @staff1=N'BS02', @svc2=N'SV-TAY-GIUN', @staff2=N'BS02';
EXEC dbo.usp_seed_appt @code=N'APT-T-0013', @pet_code=N'PET-T-0008', @channel=N'COUNTER', @mode=N'SCHEDULED', @offset=-4, @start='15:00', @timing=N'POSTPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-LT01', @svc1=N'SV-TAM', @staff1=N'NVCS02';
EXEC dbo.usp_seed_appt @code=N'APT-T-0014', @pet_code=N'PET-T-0001', @channel=N'ONLINE', @mode=N'NONE', @offset=-3, @start='13:30', @timing=N'POSTPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-KH01', @svc1=N'SV-XN', @staff1=N'BS02';
EXEC dbo.usp_seed_appt @code=N'APT-T-0024', @pet_code=N'PET-T-0005', @channel=N'ONLINE', @mode=N'NONE', @offset=-20, @start='11:00', @timing=N'POSTPAID', @status=N'COMPLETED', @pay_status=N'PAID', @creator=N'USR-T-KH03', @svc1=N'SV-TAI-MONG', @staff1=N'NVCS02';

-- 9b. Lich hom nay & sap toi (de test check-in, doi 30p, giu cho 10 phut)
EXEC dbo.usp_seed_appt @code=N'APT-T-0015', @pet_code=N'PET-T-0001', @channel=N'ONLINE', @mode=N'NONE', @offset=0, @start='09:00', @timing=N'PREPAID', @status=N'IN_PROGRESS', @pay_status=N'PAID', @creator=N'USR-T-KH01', @svc1=N'SV-CAT-TIA', @staff1=N'NVCS01';
EXEC dbo.usp_seed_appt @code=N'APT-T-0016', @pet_code=N'PET-T-0003', @channel=N'COUNTER', @mode=N'SCHEDULED', @offset=0, @start='13:00', @timing=N'POSTPAID', @status=N'CONFIRMED', @pay_status=N'UNPAID', @creator=N'USR-T-LT01', @svc1=N'SV-KHAM-TQ', @staff1=N'BS01';
EXEC dbo.usp_seed_appt @code=N'APT-T-0017', @pet_code=N'PET-T-0004', @channel=N'ONLINE', @mode=N'NONE', @offset=1, @start='10:00', @timing=N'PREPAID', @status=N'HOLDING', @pay_status=N'UNPAID', @creator=N'USR-T-KH03', @svc1=N'SV-SPA', @staff1=N'NVCS02';
EXEC dbo.usp_seed_appt @code=N'APT-T-0018', @pet_code=N'PET-T-0002', @channel=N'ONLINE', @mode=N'NONE', @offset=2, @start='09:00', @timing=N'POSTPAID', @status=N'CONFIRMED', @pay_status=N'UNPAID', @creator=N'USR-T-KH01', @svc1=N'SV-TAM', @staff1=N'NVCS01', @pref1=1;
EXEC dbo.usp_seed_appt @code=N'APT-T-0019', @pet_code=N'PET-T-0005', @channel=N'ONLINE', @mode=N'NONE', @offset=3, @start='09:00', @timing=N'PREPAID', @status=N'CONFIRMED', @pay_status=N'PAID', @creator=N'USR-T-KH03', @svc1=N'SV-KHAM-TQ', @staff1=N'BS02';

-- 9c. Kich ban BS02 nghi dot xuat ngay (+4)
EXEC dbo.usp_seed_appt @code=N'APT-T-0020', @pet_code=N'PET-T-0004', @channel=N'ONLINE', @mode=N'NONE', @offset=4, @start='09:00', @timing=N'POSTPAID', @status=N'CONFIRMED', @pay_status=N'UNPAID', @creator=N'USR-T-KH03', @svc1=N'SV-KHAM-TQ', @staff1=N'BS01';
EXEC dbo.usp_seed_appt @code=N'APT-T-0021', @pet_code=N'PET-T-0003', @channel=N'ONLINE', @mode=N'NONE', @offset=4, @start='09:00', @timing=N'PREPAID', @status=N'NEEDS_REASSIGNMENT', @pay_status=N'PAID', @creator=N'USR-T-KH02', @svc1=N'SV-TIEM', @staff1=N'BS02', @pref1=1;
EXEC dbo.usp_seed_appt @code=N'APT-T-0022', @pet_code=N'PET-T-0001', @channel=N'ONLINE', @mode=N'NONE', @offset=4, @start='10:00', @timing=N'PREPAID', @status=N'CONFIRMED', @pay_status=N'PAID', @creator=N'USR-T-KH01', @svc1=N'SV-KHAM-TQ', @staff1=N'BS01', @pref1=1;
EXEC dbo.usp_seed_appt @code=N'APT-T-0023', @pet_code=N'PET-T-0005', @channel=N'ONLINE', @mode=N'NONE', @offset=4, @start='10:30', @timing=N'PREPAID', @status=N'CANCELLED', @pay_status=N'REFUNDED', @creator=N'USR-T-KH03', @svc1=N'SV-KHAM-TQ', @staff1=N'BS02', @cancel_source=N'EMERGENCY_LEAVE', @cancel_reason=N'BS nghỉ đột xuất, không có người thay - hủy hoàn 100%';

-- PA1 cho APT-T-0022: doi sang BS01, hoan phu phi +10% va giam them 15%
UPDATE ai
SET is_preferred_surcharge_waived = 1,
    emergency_discount_amount = ROUND(ai.base_price_snapshot * 0.15, 0),
    line_final_amount = ai.base_price_snapshot - ROUND(ai.base_price_snapshot * 0.15, 0)
FROM dbo.appointment_items ai
WHERE ai.appointment_id = dbo.fn_seed_apt(N'APT-T-0022');

UPDATE a
SET emergency_discount_amount = ROUND(a.subtotal_amount * 0.15, 0),
    refunded_amount = a.preferred_surcharge_total + ROUND(a.subtotal_amount * 0.15, 0),
    final_total_amount = a.subtotal_amount - ROUND(a.subtotal_amount * 0.15, 0)
FROM dbo.appointments a
WHERE a.appointment_id = dbo.fn_seed_apt(N'APT-T-0022');

-- Can thuc te tai quay (khong ghi de khoa y te BS)
UPDATE dbo.appointments
SET counter_actual_weight_kg = 28.60, counter_weighed_by = dbo.fn_seed_staff(N'LT01'), counter_weighed_at = scheduled_at
WHERE appointment_code = N'APT-T-0010';

DECLARE @a13 BIGINT = dbo.fn_seed_apt(N'APT-T-0013');
DECLARE @t13 INT = (SELECT TOP 1 wt.weight_tier_id FROM dbo.weight_tiers wt
                    INNER JOIN dbo.pet_species s ON s.species_id = wt.species_id
                    WHERE s.species_code = N'DOG' AND 6.2 >= wt.min_weight_kg AND (wt.max_weight_kg IS NULL OR 6.2 < wt.max_weight_kg));
DECLARE @p13 DECIMAL(15,2) = (SELECT sp.price FROM dbo.service_prices sp
                              INNER JOIN dbo.services sv ON sv.service_id = sp.service_id
                              INNER JOIN dbo.pet_species s ON s.species_id = sp.species_id
                              WHERE sv.service_code = N'SV-TAM' AND s.species_code = N'DOG' AND sp.weight_tier_id = @t13 AND sp.is_active = 1);
UPDATE dbo.appointment_items
SET adjusted_weight_tier_id = @t13, adjusted_base_price = @p13, line_final_amount = @p13
WHERE appointment_id = @a13 AND sequence_order = 1;
UPDATE dbo.appointments
SET counter_actual_weight_kg = 6.20, counter_weighed_by = dbo.fn_seed_staff(N'LT01'), counter_weighed_at = scheduled_at,
    weight_adjustment_delta = @p13 - subtotal_amount, final_total_amount = @p13, paid_amount = @p13
WHERE appointment_id = @a13;

-- Hoan tac Khong den (APT-T-0024): LT hoan tac, violation bi vo hieu
UPDATE dbo.appointments
SET no_show_marked_at = DATEADD(MINUTE, 15, scheduled_at),
    no_show_reverted_at = DATEADD(MINUTE, 120, scheduled_at),
    no_show_reverted_by = dbo.fn_seed_staff(N'LT01'),
    no_show_revert_reason = N'Khách báo kẹt xe, đã đến muộn và được phục vụ'
WHERE appointment_code = N'APT-T-0024';

-- ===== 10. VIOLATION (KH04 bi khoa tra sau; KH01 co 1; KH03 co 1 da hoan tac) =====
INSERT INTO dbo.customer_violations (customer_id, appointment_id, violation_type, occurred_at)
SELECT a.customer_id, a.appointment_id, v.t, COALESCE(a.no_show_marked_at, a.cancelled_at)
FROM (VALUES (N'APT-T-0006', N'NO_SHOW'), (N'APT-T-0007', N'LATE_CANCEL_POSTPAID'), (N'APT-T-0009', N'NO_SHOW')) v(c, t)
INNER JOIN dbo.appointments a ON a.appointment_code = v.c;

INSERT INTO dbo.customer_violations (customer_id, appointment_id, violation_type, occurred_at, is_reverted, reverted_by_user_id, reverted_at, revert_reason)
SELECT a.customer_id, a.appointment_id, N'NO_SHOW', a.no_show_marked_at, 1, a.no_show_reverted_by, a.no_show_reverted_at, a.no_show_revert_reason
FROM dbo.appointments a WHERE a.appointment_code = N'APT-T-0024';

-- ===== 11. KHAM SOAP, DON THUOC, LICH SUC KHOE =====
INSERT INTO dbo.medical_records (record_code, pet_id, appointment_id, doctor_user_id, visit_date, actual_weight_kg, temperature_c,
                                 subjective_symptoms, objective_findings, assessment_diagnosis, severity_level, plan_treatment,
                                 doctor_advice, care_notes_for_staff, follow_up_date)
SELECT v.rc, a.pet_id, a.appointment_id, dbo.fn_seed_staff(v.bs), a.scheduled_date, v.w, v.t, v.s, v.o, v.a, v.sev, v.p, v.adv, v.care, DATEADD(DAY, v.fu, a.scheduled_date)
FROM (VALUES
    (N'EMR-T-0001', N'APT-T-0001', N'BS01', 4.20, 38.6, N'Bỏ ăn 2 ngày, nôn nhẹ', N'Bụng căng nhẹ, niêm mạc hồng', N'Viêm dạ dày nhẹ', N'MILD', N'Kháng sinh 5 ngày, ăn cháo loãng', N'Tránh thức ăn chứa gà; tái khám sau 7 ngày', N'Dị ứng thịt gà - không dùng sản phẩm chiết xuất gà', 7),
    (N'EMR-T-0002', N'APT-T-0004', N'BS02', 1.80, 38.9, N'Khám tổng quát định kỳ', N'Răng và tai bình thường', N'Khỏe mạnh', N'MILD', N'Bổ sung cỏ khô, theo dõi cân nặng', N'Cho ăn cỏ Timothy hằng ngày', NULL, 30),
    (N'EMR-T-0003', N'APT-T-0011', N'BS01', 4.80, 39.2, N'Ngứa, rụng lông mảng', N'Viêm da mủ lan rộng, có vảy', N'Viêm da nặng (nghi nấm + nhiễm khuẩn)', N'SEVERE', N'Điều trị 14 ngày, cách ly', N'Không tắm trong 7 ngày đầu', N'Da đang viêm - tránh tắm bằng sữa tắm mạnh', 14),
    (N'EMR-T-0004', N'APT-T-0012', N'BS02', 1.80, 38.8, N'Tiêm phòng & tẩy giun định kỳ', N'Bình thường', N'Đủ điều kiện tiêm phòng', N'MILD', N'Tiêm + tẩy giun', N'Theo dõi 24 giờ sau tiêm', NULL, 90)
) v(rc, ac, bs, w, t, s, o, a, sev, p, adv, care, fu)
INNER JOIN dbo.appointments a ON a.appointment_code = v.ac;

INSERT INTO dbo.prescriptions (prescription_code, medical_record_id, appointment_id, pet_id, customer_id, doctor_user_id, prescribed_date,
                               severity_level, max_refills, used_refills, valid_until, notes)
SELECT v.pc, mr.medical_record_id, mr.appointment_id, mr.pet_id, a.customer_id, mr.doctor_user_id, mr.visit_date,
       mr.severity_level, v.mx, v.used, DATEADD(DAY, 30, mr.visit_date), v.note
FROM (VALUES
    (N'RX-T-0001', N'EMR-T-0001', 2, 1, N'Uống sau ăn, đủ liệu trình'),
    (N'RX-T-0002', N'EMR-T-0002', 1, 0, N'Chỉ dùng khi có triệu chứng'),
    (N'RX-T-0003', N'EMR-T-0003', 0, 0, N'Ca bệnh nặng - không cấp lượt mua lại')
) v(pc, rc, mx, used, note)
INNER JOIN dbo.medical_records mr ON mr.record_code = v.rc
INNER JOIN dbo.appointments a ON a.appointment_id = mr.appointment_id;

INSERT INTO dbo.prescription_items (prescription_id, product_id, quantity, dosage, frequency, duration_days, usage_instructions, unit_price_snapshot, species_mismatch_ack)
SELECT rx.prescription_id, p.product_id, v.q, v.dose, v.freq, v.dur, v.ins, p.unit_price, v.ack
FROM (VALUES
    (N'RX-T-0001', N'SKU-M01', 2, N'1 viên/lần', N'2 lần/ngày', 5, N'Uống sau ăn', 0),
    (N'RX-T-0001', N'SKU-M03', 1, N'0.2 ml/kg', N'1 lần/ngày', 3, N'Trộn vào thức ăn', 0),
    (N'RX-T-0002', N'SKU-M04', 1, N'0.2 ml', N'1 lần/ngày', 5, N'Nhỏ trực tiếp vào miệng', 0),
    (N'RX-T-0002', N'SKU-M01', 1, N'1/4 viên', N'1 lần/ngày', 3, N'BS xác nhận cảnh báo khác loài', 1),
    (N'RX-T-0003', N'SKU-M02', 1, N'1/2 viên', N'2 lần/ngày', 14, N'Uống sau ăn', 0),
    (N'RX-T-0003', N'SKU-M05', 1, N'1-2 giọt', N'3 lần/ngày', 7, N'Nhỏ mắt', 0)
) v(pc, sku, q, dose, freq, dur, ins, ack)
INNER JOIN dbo.prescriptions rx ON rx.prescription_code = v.pc
INNER JOIN dbo.products p ON p.sku = v.sku;

INSERT INTO dbo.pet_health_schedules (pet_id, medical_record_id, schedule_type, title, performed_date, next_due_date, reminder_status, created_by_user_id)
SELECT mr.pet_id, mr.medical_record_id, v.t, v.title, mr.visit_date, DATEADD(DAY, v.due, mr.visit_date), v.st, mr.doctor_user_id
FROM (VALUES
    (N'EMR-T-0001', N'VACCINATION', N'Vắc-xin 5 bệnh (mũi nhắc lại)', 365, N'PENDING'),
    (N'EMR-T-0001', N'FOLLOW_UP',   N'Tái khám viêm dạ dày',           7,   N'COMPLETED'),
    (N'EMR-T-0003', N'FOLLOW_UP',   N'Tái khám viêm da',               14,  N'PENDING'),
    (N'EMR-T-0004', N'DEWORMING',   N'Tẩy giun định kỳ',               90,  N'PENDING'),
    (N'EMR-T-0004', N'VACCINATION', N'Tiêm phòng thỏ định kỳ',         365, N'PENDING')
) v(rc, t, title, due, st)
INNER JOIN dbo.medical_records mr ON mr.record_code = v.rc;

-- ===== 12. NHAT KY CAN NANG =====
INSERT INTO dbo.pet_weight_logs (pet_id, appointment_id, weight_kg, measurement_source, recorded_by_user_id, recorded_by_role, note, recorded_at)
SELECT p.pet_id, NULL, p.weight_kg, N'INITIAL_DECLARED', p.created_by_user_id,
       CASE WHEN p.pet_code = N'PET-T-0008' THEN N'LT' ELSE N'KH' END, N'Khai báo khi tạo hồ sơ', p.created_at
FROM dbo.pets p WHERE p.pet_code LIKE N'PET-T-%';

INSERT INTO dbo.pet_weight_logs (pet_id, appointment_id, weight_kg, measurement_source, recorded_by_user_id, recorded_by_role, note, recorded_at)
SELECT mr.pet_id, mr.appointment_id, mr.actual_weight_kg, N'SOAP_EXAM', mr.doctor_user_id, N'BS', N'Cân khi khám SOAP', a.scheduled_at
FROM dbo.medical_records mr INNER JOIN dbo.appointments a ON a.appointment_id = mr.appointment_id
WHERE mr.actual_weight_kg IS NOT NULL;

INSERT INTO dbo.pet_weight_logs (pet_id, appointment_id, weight_kg, measurement_source, recorded_by_user_id, recorded_by_role, note, recorded_at)
SELECT a.pet_id, a.appointment_id, a.counter_actual_weight_kg, N'COUNTER_WEIGHING', a.counter_weighed_by, N'LT', N'Cân thực tế tại quầy', a.counter_weighed_at
FROM dbo.appointments a WHERE a.counter_actual_weight_kg IS NOT NULL;

INSERT INTO dbo.pet_weight_logs (pet_id, appointment_id, weight_kg, measurement_source, recorded_by_user_id, recorded_by_role, note, recorded_at)
VALUES (dbo.fn_seed_pet(N'PET-T-0003'), NULL, 28.00, N'DOCTOR_UPDATE', dbo.fn_seed_staff(N'BS01'), N'BS', N'BS xác thực cân nặng', DATEADD(DAY, -28, SYSDATETIME()));

-- ===== 13. NHAT KY TIEN TRINH 4 BUOC NVCS =====
INSERT INTO dbo.appointment_care_step_logs (appointment_item_id, step_stage, step_label, pet_condition_note, recorded_by_user_id, recorded_at)
SELECT ai.appointment_item_id, st.s, st.l, st.n, ai.assigned_staff_user_id,
       DATEADD(MINUTE, (st.s - 1) * 10, dbo.fn_seed_dt(a.scheduled_date, ai.item_start_time))
FROM dbo.appointment_items ai
INNER JOIN dbo.appointments a ON a.appointment_id = ai.appointment_id
INNER JOIN dbo.services sv ON sv.service_id = ai.service_id AND sv.service_kind = N'CARE'
INNER JOIN (VALUES
    (1, N'Tiếp nhận',            N'Kiểm tra lông, da, tai/móng; bé hợp tác'),
    (2, N'Đang thực hiện',       N'Thực hiện dịch vụ theo yêu cầu'),
    (3, N'Hoàn thiện',           N'Sấy khô, chải tạo kiểu, kiểm tra cuối'),
    (4, N'Hoàn tất & bàn giao',  N'Bé khỏe, đã bàn giao cho chủ')
) st(s, l, n) ON st.s <= ISNULL(ai.care_step_stage, 0)
WHERE a.appointment_code LIKE N'APT-T-%' AND ai.item_status IN (N'COMPLETED', N'IN_PROGRESS');

-- ===== 14. THANH TOAN & HOA DON =====
-- Thu tien don thuoc gan lich hen tai quay (APT-T-0011)
DECLARE @a11 BIGINT = dbo.fn_seed_apt(N'APT-T-0011');
DECLARE @rx3 BIGINT = (SELECT prescription_id FROM dbo.prescriptions WHERE prescription_code = N'RX-T-0003');
DECLARE @rx3_total DECIMAL(15,2) = (SELECT SUM(quantity * unit_price_snapshot) FROM dbo.prescription_items WHERE prescription_id = @rx3);

INSERT INTO dbo.appointment_payments (payment_code, appointment_id, prescription_id, transaction_direction, payment_method, amount, payment_tx_status,
                                      idempotency_key, operator_user_id, paid_at)
VALUES (N'PAY-APT-T-0011-RX', @a11, @rx3, N'PRESCRIPTION_COUNTER_SALE', N'CASH', @rx3_total, N'SUCCESS', N'RXPAY:APT-T-0011:RX-T-0003',
        dbo.fn_seed_staff(N'LT01'), (SELECT scheduled_at FROM dbo.appointments WHERE appointment_id = @a11));

UPDATE dbo.prescriptions
SET counter_payment_status = N'PAID_AT_COUNTER', counter_paid_at = (SELECT scheduled_at FROM dbo.appointments WHERE appointment_id = @a11),
    counter_paid_by = dbo.fn_seed_staff(N'LT01')
WHERE prescription_id = @rx3;

EXEC dbo.usp_seed_stock N'SKU-M02', N'SALE', 1, N'USR-T-LT01', @apt = N'APT-T-0011', @ref_type = N'PRESCRIPTION_COUNTER', @ref_id = @rx3, @idem = N'RXSALE:APT-T-0011:SKU-M02';
EXEC dbo.usp_seed_stock N'SKU-M05', N'SALE', 1, N'USR-T-LT01', @apt = N'APT-T-0011', @ref_type = N'PRESCRIPTION_COUNTER', @ref_id = @rx3, @idem = N'RXSALE:APT-T-0011:SKU-M05';

-- Xuat dung thuoc tai phong kham (BS ghi, tru kho chung)
EXEC dbo.usp_seed_stock N'SKU-V01', N'USAGE', 1, N'USR-T-BS01', 28, @doctor = N'BS01', @apt = N'APT-T-0001', @ref_type = N'APPOINTMENT', @idem = N'USAGE:APT-T-0001:SKU-V01';
EXEC dbo.usp_seed_stock N'SKU-M04', N'USAGE', 1, N'USR-T-BS02', 5,  @doctor = N'BS02', @apt = N'APT-T-0012', @ref_type = N'APPOINTMENT', @idem = N'USAGE:APT-T-0012:SKU-M04';
EXEC dbo.usp_seed_stock N'SKU-M01', N'USAGE', 1, N'USR-T-BS01', 6,  @doctor = N'BS01', @apt = N'APT-T-0011', @ref_type = N'APPOINTMENT', @idem = N'USAGE:APT-T-0011:SKU-M01';

-- Thanh toan dich vu cho moi lich da thu tien (online: VNPAY/PAYOS, quay: tien mat)
INSERT INTO dbo.appointment_payments (payment_code, appointment_id, transaction_direction, payment_method, amount, payment_tx_status,
                                      gateway_transaction_ref, idempotency_key, operator_user_id, paid_at)
SELECT CONCAT(N'PAY-', a.appointment_code, N'-1'), a.appointment_id, N'SERVICE_CHARGE',
       CASE WHEN a.payment_timing = N'POSTPAID' OR a.booking_channel = N'COUNTER' THEN N'CASH'
            WHEN a.appointment_id % 2 = 0 THEN N'VNPAY' ELSE N'PAYOS' END,
       a.paid_amount, N'SUCCESS',
       CASE WHEN a.payment_timing = N'PREPAID' AND a.booking_channel = N'ONLINE' THEN CONCAT(N'TXN', a.appointment_code) END,
       CONCAT(N'PAY:', a.appointment_code),
       CASE WHEN a.payment_timing = N'POSTPAID' OR a.booking_channel = N'COUNTER' THEN dbo.fn_seed_staff(N'LT01') END,
       DATEADD(MINUTE, -30, a.scheduled_at)
FROM dbo.appointments a
WHERE a.appointment_code LIKE N'APT-T-%' AND a.paid_amount > 0;

INSERT INTO dbo.appointment_payments (payment_code, appointment_id, transaction_direction, payment_method, amount, payment_tx_status,
                                      idempotency_key, operator_user_id, reason, paid_at)
SELECT CONCAT(N'PAY-', a.appointment_code, N'-R'), a.appointment_id, N'REFUND',
       CASE WHEN a.appointment_id % 2 = 0 THEN N'VNPAY' ELSE N'PAYOS' END,
       a.refunded_amount, N'SUCCESS', CONCAT(N'REFUND:', a.appointment_code), dbo.fn_seed_staff(N'LT01'),
       N'Hoàn tiền theo quy định hủy lịch / điều phối nghỉ đột xuất', COALESCE(a.cancelled_at, a.no_show_marked_at, a.scheduled_at)
FROM dbo.appointments a
WHERE a.appointment_code LIKE N'APT-T-%' AND a.refunded_amount > 0;

-- Dang cho thanh toan (giu cho 10 phut)
INSERT INTO dbo.appointment_payments (payment_code, appointment_id, transaction_direction, payment_method, amount, payment_tx_status, idempotency_key)
SELECT N'PAY-APT-T-0017-1', a.appointment_id, N'SERVICE_CHARGE', N'VNPAY', a.final_total_amount, N'PENDING', N'PAY:APT-T-0017'
FROM dbo.appointments a WHERE a.appointment_code = N'APT-T-0017';

-- Hoa don xuat tai quay cho cac lich tra sau da thu tien
INSERT INTO dbo.invoices (invoice_code, appointment_id, customer_id, service_total, prescription_total, discount_total, grand_total, issued_by_user_id, issued_at)
SELECT CONCAT(N'INV-', FORMAT(a.scheduled_date, 'yyyyMMdd'), N'-', RIGHT(CONCAT(N'0000', CAST(ROW_NUMBER() OVER (ORDER BY a.appointment_id) AS NVARCHAR(10))), 4)),
       a.appointment_id, a.customer_id, a.final_total_amount, ISNULL(rx.total, 0), a.voucher_discount_amount + a.emergency_discount_amount,
       a.final_total_amount + ISNULL(rx.total, 0), dbo.fn_seed_staff(N'LT01'), a.end_at
FROM dbo.appointments a
LEFT JOIN (SELECT appointment_id, SUM(amount) AS total FROM dbo.appointment_payments
           WHERE transaction_direction = N'PRESCRIPTION_COUNTER_SALE' AND payment_tx_status = N'SUCCESS' GROUP BY appointment_id) rx
       ON rx.appointment_id = a.appointment_id
WHERE a.appointment_code LIKE N'APT-T-%' AND a.payment_timing = N'POSTPAID' AND a.appointment_status = N'COMPLETED' AND a.payment_status = N'PAID';

-- ===== 15. DANH GIA DICH VU =====
INSERT INTO dbo.service_reviews (appointment_id, customer_id, staff_user_id, rating, comment, is_reported, reported_by_user_id, report_reason)
SELECT a.appointment_id, a.customer_id, dbo.fn_seed_staff(v.staff), v.r, v.c, v.rep,
       CASE WHEN v.rep = 1 THEN dbo.fn_seed_staff(v.staff) END, v.rr
FROM (VALUES
    (N'APT-T-0002', N'NVCS01', 5, N'Bé sạch thơm, nhân viên rất nhẹ nhàng', 0, NULL),
    (N'APT-T-0004', N'BS02',   4, N'Bác sĩ tận tâm, chờ hơi lâu', 0, NULL),
    (N'APT-T-0005', N'NVCS01', 1, N'Dịch vụ tệ (lời lẽ xúc phạm nhân viên)', 1, N'Đánh giá chứa lời lẽ xúc phạm, đề nghị QL xem xét'),
    (N'APT-T-0012', N'BS02',   5, N'Rất hài lòng, thỏ không bị stress', 0, NULL)
) v(ac, staff, r, c, rep, rr)
INNER JOIN dbo.appointments a ON a.appointment_code = v.ac;

-- ===== 16. NGHI PHEP & NGHI DOT XUAT =====
INSERT INTO dbo.clinic_holidays (holiday_date, holiday_name, note)
VALUES ('2027-01-01', N'Tết Dương lịch', N'Phòng khám đóng cửa'),
       ('2027-04-30', N'Ngày Giải phóng miền Nam', N'Phòng khám đóng cửa'),
       ('2027-05-01', N'Quốc tế Lao động', N'Phòng khám đóng cửa'),
       ('2027-09-02', N'Quốc khánh', N'Phòng khám đóng cửa');

INSERT INTO dbo.extra_shifts (staff_user_id, work_date, start_time, end_time, reason, created_by_user_id)
VALUES (dbo.fn_seed_staff(N'NVCS01'), dbo.fn_seed_workday(10), '08:00', '12:00', N'Dự kiến đông khách cuối tuần', dbo.fn_seed_staff(N'QL01'));

INSERT INTO dbo.leave_requests (staff_user_id, staff_role, leave_date, leave_category, leave_reason_group, reason_detail, is_over_quota_unpaid,
                                blocks_booking_slots, leave_status, affected_appointments_count, review_note, created_by_user_id, reviewed_by_user_id, reviewed_at)
SELECT dbo.fn_seed_staff(v.sc), v.role, dbo.fn_seed_workday(v.[off]), v.cat, v.grp, v.detail, v.ovr,
       CASE WHEN v.role = N'LT' THEN 0 ELSE 1 END, v.st, v.aff, v.note,
       CASE WHEN v.cat = N'EMERGENCY' THEN dbo.fn_seed_staff(N'QL01') ELSE dbo.fn_seed_staff(v.sc) END,
       CASE WHEN v.st IN (N'APPROVED', N'REJECTED') THEN dbo.fn_seed_staff(N'QL01') END,
       CASE WHEN v.st IN (N'APPROVED', N'REJECTED') THEN SYSDATETIME() END
FROM (VALUES
    (N'BS01',   N'BS',   8,  N'PLANNED',   N'ROTATIONAL', N'Việc gia đình',                    0, N'PENDING',   0, NULL),
    (N'NVCS02', N'NVCS', 6,  N'PLANNED',   N'ROTATIONAL', N'Khám sức khỏe định kỳ',            0, N'APPROVED',  0, N'Đồng ý, ca tự gán đã chuyển cho NVCS01'),
    (N'LT02',   N'LT',   7,  N'PLANNED',   N'ROTATIONAL', N'Đi đám cưới người thân',            0, N'PENDING',   0, NULL),
    (N'NVCS01', N'NVCS', 9,  N'PLANNED',   N'SICK_UNPAID',N'Xin nghỉ ốm (đã tự hủy)',          0, N'CANCELLED', 0, NULL),
    (N'NVCS01', N'NVCS', 12, N'PLANNED',   N'ROTATIONAL', N'Nghỉ trùng đợt cao điểm',          0, N'REJECTED',  0, N'Từ chối: thiếu nhân sự cuối tuần'),
    (N'NVCS01', N'NVCS', -9, N'EMERGENCY', N'EMERGENCY',  N'Người nhà nhập viện gấp',           1, N'APPROVED',  0, N'Vượt hạn mức 4 ngày/tháng - nghỉ không lương'),
    (N'BS02',   N'BS',   4,  N'EMERGENCY', N'EMERGENCY',  N'BS02 ốm đột xuất, gọi báo QL',      0, N'APPROVED',  4, N'Đã tạo điều phối ca ảnh hưởng')
) v(sc, role, [off], cat, grp, detail, ovr, st, aff, note);

INSERT INTO dbo.emergency_leave_reassignments (leave_request_id, appointment_id, appointment_item_id, original_staff_user_id, is_preferred_staff,
                                               resolution_option, replacement_staff_id, waived_surcharge_amount, extra_discount_amount,
                                               customer_deadline_at, handled_by_user_id, handled_at, notes)
SELECT lr.leave_request_id, a.appointment_id, ai.appointment_item_id, dbo.fn_seed_staff(N'BS02'), ai.is_preferred_staff,
       v.opt, v.repl, ai.preferred_staff_surcharge * v.wv, ISNULL(ai.emergency_discount_amount, 0) * v.wv,
       v.dl, v.hdl, v.hat, v.note
FROM (VALUES
    (N'APT-T-0020', N'AUTO_REASSIGNED',       dbo.fn_seed_staff(N'BS01'), 0, NULL,                                  dbo.fn_seed_staff(N'QL01'), SYSDATETIME(), N'Lịch tự gán - hệ thống chuyển BS01 (ít ca nhất)'),
    (N'APT-T-0021', N'PENDING_DECISION',      NULL,                       0, DATEADD(HOUR, 24, SYSDATETIME()),      NULL,                       NULL,          N'Lịch đích danh - chờ khách chọn PA1/PA2 (hạn 24h)'),
    (N'APT-T-0022', N'PA1_REPLACE_STAFF',     dbo.fn_seed_staff(N'BS01'), 1, NULL,                                  dbo.fn_seed_staff(N'QL01'), SYSDATETIME(), N'PA1: đổi BS01, hoàn phụ phí +10% và giảm thêm 15%'),
    (N'APT-T-0023', N'CANCELLED_FULL_REFUND', NULL,                       0, NULL,                                  dbo.fn_seed_staff(N'QL01'), SYSDATETIME(), N'Không có người thay - hủy hoàn 100%, 0 violation')
) v(ac, opt, repl, wv, dl, hdl, hat, note)
INNER JOIN dbo.appointments a ON a.appointment_code = v.ac
INNER JOIN dbo.appointment_items ai ON ai.appointment_id = a.appointment_id AND ai.sequence_order = 1
INNER JOIN dbo.leave_requests lr ON lr.staff_user_id = dbo.fn_seed_staff(N'BS02') AND lr.leave_category = N'EMERGENCY' AND lr.leave_status = N'APPROVED';

-- Doi nhan su thuc te theo ket qua dieu phoi
UPDATE ai SET assigned_staff_user_id = dbo.fn_seed_staff(N'BS01')
FROM dbo.appointment_items ai WHERE ai.appointment_id = dbo.fn_seed_apt(N'APT-T-0020');

-- ===== 17. DE XUAT KHO CUA BAC SI =====
INSERT INTO dbo.warehouse_proposals (proposal_code, proposal_type, product_id, proposed_product_name, proposed_unit_name, proposed_quantity,
                                     suggested_supplier_id, reason, proposal_status, proposed_by_doctor_id, reviewed_by_ql_id, reviewed_at, review_note, linked_po_id)
SELECT v.pc, v.t, dbo.fn_seed_prod(v.sku), v.nm, v.unit, v.q, s.supplier_id, v.reason, v.st, dbo.fn_seed_staff(v.bs),
       CASE WHEN v.st <> N'PENDING' THEN dbo.fn_seed_staff(N'QL01') END,
       CASE WHEN v.st <> N'PENDING' THEN DATEADD(DAY, -2, SYSDATETIME()) END, v.note,
       CASE WHEN v.po IS NOT NULL THEN (SELECT po_id FROM dbo.purchase_orders WHERE po_code = v.po) END
FROM (VALUES
    (N'PRP-T-0001', N'RESTOCK',     N'SKU-M06', NULL, NULL, 50, N'SUP-VP', N'Thuốc tẩy giun đã hết hàng', N'APPROVED', N'BS01', N'Đã tạo PO-T-0003', N'PO-T-0003'),
    (N'PRP-T-0002', N'NEW_DRUG',    NULL, N'Cytopoint 10mg', N'Lọ', 10, N'SUP-VP', N'Điều trị viêm da dị ứng mạn tính', N'PENDING', N'BS02', NULL, NULL),
    (N'PRP-T-0003', N'DISCONTINUE', N'SKU-P06', NULL, NULL, NULL, NULL, N'Ít bán, hàng tồn lâu', N'APPROVED', N'BS01', N'Đã ẩn khỏi Shop', NULL),
    (N'PRP-T-0004', N'RESTOCK',     N'SKU-V01', NULL, NULL, 40, N'SUP-VP', N'Vắc-xin dùng nhanh, sắp hết', N'PENDING', N'BS01', NULL, NULL)
) v(pc, t, sku, nm, unit, q, sup, reason, st, bs, note, po)
LEFT JOIN dbo.suppliers s ON s.supplier_code = v.sup;

-- ===== 18. SHOP =====
-- Cac don hang (tong tien khop: total = subtotal - discount + shipping)
INSERT INTO dbo.shop_orders (order_code, customer_id, delivery_method, recipient_name, recipient_phone, shipping_address, external_carrier_name, tracking_code,
                             subtotal_amount, voucher_id, user_voucher_id, discount_amount, shipping_fee, total_amount,
                             payment_method, payment_status, paid_at, order_status, packed_at, shipped_at, delivered_at, received_at, cancelled_at, cancel_reason,
                             processed_by_user_id, created_at)
SELECT v.oc, dbo.fn_seed_cust(v.kh), v.dm, v.rn, v.rp, v.addr, v.carrier, v.trk,
       v.sub, vc.voucher_id, uv.user_voucher_id, v.disc, v.ship, v.sub - v.disc + v.ship,
       v.pm, v.ps, CASE WHEN v.ps <> N'UNPAID' THEN DATEADD(DAY, -v.ago, SYSDATETIME()) END, v.os,
       CASE WHEN v.os IN (N'PACKING', N'SHIPPING', N'DELIVERED', N'RECEIVED', N'RETURNED', N'CANCELLED') THEN DATEADD(DAY, -v.ago, SYSDATETIME()) END,
       CASE WHEN v.os IN (N'SHIPPING', N'DELIVERED', N'RECEIVED', N'RETURNED') THEN DATEADD(DAY, -v.ago + 1, SYSDATETIME()) END,
       CASE WHEN v.os IN (N'DELIVERED', N'RECEIVED', N'RETURNED') THEN DATEADD(DAY, -v.ago + 2, SYSDATETIME()) END,
       CASE WHEN v.os IN (N'RECEIVED', N'RETURNED') THEN DATEADD(DAY, -v.ago + 2, SYSDATETIME()) END,
       CASE WHEN v.os = N'CANCELLED' THEN DATEADD(DAY, -v.ago, SYSDATETIME()) END,
       CASE WHEN v.os = N'CANCELLED' THEN N'Khách đổi ý, hủy trước khi giao' END,
       CASE WHEN v.os <> N'PENDING' THEN dbo.fn_seed_staff(N'QL01') END,
       DATEADD(DAY, -v.ago, SYSDATETIME())
FROM (VALUES
    (N'ORD-T-0001', N'USR-T-KH01', N'EXTERNAL_SHIPPING', N'Nguyễn Minh Anh', N'0901000001', N'25 Lê Lợi, Q.1, TP.HCM', N'Giao Hàng Nhanh', N'GHN0001', 155000, NULL, 0, 25000, N'COD', N'PAID', N'RECEIVED', 14),
    (N'ORD-T-0002', N'USR-T-KH02', N'EXTERNAL_SHIPPING', N'Trần Quốc Bảo', N'0901000002', N'101 Cách Mạng Tháng 8, Q.3, TP.HCM', N'Viettel Post', N'VTP0002', 570000, N'SHOP50K', 50000, 30000, N'BANKING_ONLINE', N'PAID', N'PACKING', 8),
    (N'ORD-T-0003', N'USR-T-KH03', N'COUNTER_PICKUP',   N'Lê Thu Hà',     N'0901000003', NULL, NULL, NULL, 310000, NULL, 0, 0, N'COD', N'UNPAID', N'PENDING', 1),
    (N'ORD-T-0004', N'USR-T-KH01', N'EXTERNAL_SHIPPING', N'Nguyễn Minh Anh', N'0901000001', N'25 Lê Lợi, Q.1, TP.HCM', NULL, NULL, 240000, NULL, 0, 25000, N'BANKING_ONLINE', N'REFUNDED', N'CANCELLED', 10),
    (N'ORD-T-0005', N'USR-T-KH02', N'EXTERNAL_SHIPPING', N'Trần Quốc Bảo', N'0901000002', N'101 Cách Mạng Tháng 8, Q.3, TP.HCM', N'Giao Hàng Nhanh', N'GHN0005', 405000, NULL, 0, 25000, N'COD', N'PARTIALLY_REFUNDED', N'RETURNED', 12),
    (N'ORD-T-0006', N'USR-T-KH01', N'EXTERNAL_SHIPPING', N'Nguyễn Minh Anh', N'0901000001', N'25 Lê Lợi, Q.1, TP.HCM', N'Giao Hàng Nhanh', N'GHN0006', 85000, NULL, 0, 25000, N'COD', N'UNPAID', N'SHIPPING', 2)
) v(oc, kh, dm, rn, rp, addr, carrier, trk, sub, vcode, disc, ship, pm, ps, os, ago)
LEFT JOIN dbo.vouchers vc ON vc.voucher_code = v.vcode
LEFT JOIN dbo.user_vouchers uv ON uv.voucher_id = vc.voucher_id AND uv.customer_id = dbo.fn_seed_cust(v.kh);

INSERT INTO dbo.shop_order_items (shop_order_id, product_id, prescription_id, prescription_item_id, product_name_snapshot, sku_snapshot, quantity, unit_price, line_total)
SELECT o.shop_order_id, p.product_id,
       CASE WHEN v.rx = 1 THEN (SELECT prescription_id FROM dbo.prescriptions WHERE prescription_code = N'RX-T-0001') END,
       CASE WHEN v.rx = 1 THEN (SELECT pi.prescription_item_id FROM dbo.prescription_items pi
                                 INNER JOIN dbo.prescriptions r ON r.prescription_id = pi.prescription_id AND r.prescription_code = N'RX-T-0001'
                                 WHERE pi.product_id = p.product_id) END,
       p.product_name, p.sku, v.q, p.unit_price, v.q * p.unit_price
FROM (VALUES
    (N'ORD-T-0001', N'SKU-P02', 5, 0), (N'ORD-T-0001', N'SKU-P04', 1, 0),
    (N'ORD-T-0002', N'SKU-P01', 2, 0),
    (N'ORD-T-0003', N'SKU-P03', 2, 0), (N'ORD-T-0003', N'SKU-P05', 1, 0),
    (N'ORD-T-0004', N'SKU-P05', 2, 0),
    (N'ORD-T-0005', N'SKU-P03', 3, 0), (N'ORD-T-0005', N'SKU-P05', 1, 0),
    (N'ORD-T-0006', N'SKU-M01', 1, 1)
) v(oc, sku, q, rx)
INNER JOIN dbo.shop_orders o ON o.order_code = v.oc
INNER JOIN dbo.products p ON p.sku = v.sku;

-- So cai kho theo luong don Shop
DECLARE @o1 BIGINT = (SELECT shop_order_id FROM dbo.shop_orders WHERE order_code = N'ORD-T-0001');
DECLARE @o2 BIGINT = (SELECT shop_order_id FROM dbo.shop_orders WHERE order_code = N'ORD-T-0002');
DECLARE @o4 BIGINT = (SELECT shop_order_id FROM dbo.shop_orders WHERE order_code = N'ORD-T-0004');
DECLARE @o5 BIGINT = (SELECT shop_order_id FROM dbo.shop_orders WHERE order_code = N'ORD-T-0005');
DECLARE @o6 BIGINT = (SELECT shop_order_id FROM dbo.shop_orders WHERE order_code = N'ORD-T-0006');

EXEC dbo.usp_seed_stock N'SKU-P02', N'SALE', 5, N'USR-T-QL01', 14, @ref_type = N'SHOP_ORDER', @ref_id = @o1, @idem = N'SALE:ORD-T-0001:SKU-P02';
EXEC dbo.usp_seed_stock N'SKU-P04', N'SALE', 1, N'USR-T-QL01', 14, @ref_type = N'SHOP_ORDER', @ref_id = @o1, @idem = N'SALE:ORD-T-0001:SKU-P04';
EXEC dbo.usp_seed_stock N'SKU-P01', N'SALE', 2, N'USR-T-QL01', 8, @ref_type = N'SHOP_ORDER', @ref_id = @o2, @idem = N'SALE:ORD-T-0002:SKU-P01';
EXEC dbo.usp_seed_stock N'SKU-P05', N'SALE', 2, N'USR-T-QL01', 10, @ref_type = N'SHOP_ORDER', @ref_id = @o4, @idem = N'SALE:ORD-T-0004:SKU-P05';
EXEC dbo.usp_seed_stock N'SKU-P05', N'SALE_RETURN', 2, N'USR-T-QL01', 10, @ref_type = N'SHOP_ORDER', @ref_id = @o4, @idem = N'SALERET:ORD-T-0004:SKU-P05', @reason = N'Hủy đơn trước khi giao - hoàn bán';
EXEC dbo.usp_seed_stock N'SKU-P03', N'SALE', 3, N'USR-T-QL01', 12, @ref_type = N'SHOP_ORDER', @ref_id = @o5, @idem = N'SALE:ORD-T-0005:SKU-P03';
EXEC dbo.usp_seed_stock N'SKU-P05', N'SALE', 1, N'USR-T-QL01', 12, @ref_type = N'SHOP_ORDER', @ref_id = @o5, @idem = N'SALE:ORD-T-0005:SKU-P05';
EXEC dbo.usp_seed_stock N'SKU-M01', N'SALE', 1, N'USR-T-QL01', 2, @ref_type = N'SHOP_ORDER', @ref_id = @o6, @idem = N'SALE:ORD-T-0006:SKU-M01';

-- Doi tra don ORD-T-0005: 1 hang nguyen ven (hoan ban) + 1 hang loi (khong cong ton ban)
INSERT INTO dbo.return_requests (return_code, shop_order_id, customer_id, reason_type, reason_detail, refund_amount, return_status,
                                 reviewed_by_user_id, reviewed_at, review_note)
VALUES (N'RET-T-0001', @o5, dbo.fn_seed_cust(N'USR-T-KH02'), N'DEFECTIVE', N'Chai sữa tắm bị rò rỉ, 1 túi cỏ khô khách đổi ý', 215000, N'COMPLETED',
        dbo.fn_seed_staff(N'QL01'), DATEADD(DAY, -9, SYSDATETIME()), N'Duyệt: cỏ nguyên vẹn hoàn bán, chai rò rỉ ghi hàng lỗi');

INSERT INTO dbo.return_request_items (return_request_id, shop_order_item_id, return_quantity, item_condition, refund_line_amount)
SELECT rr.return_request_id, soi.shop_order_item_id, 1, v.cond, v.amt
FROM (VALUES (N'SKU-P03', N'INTACT', 95000), (N'SKU-P05', N'DEFECTIVE', 120000)) v(sku, cond, amt)
INNER JOIN dbo.return_requests rr ON rr.return_code = N'RET-T-0001'
INNER JOIN dbo.shop_order_items soi ON soi.shop_order_id = @o5 AND soi.sku_snapshot = v.sku;

DECLARE @ret1 BIGINT = (SELECT return_request_id FROM dbo.return_requests WHERE return_code = N'RET-T-0001');
EXEC dbo.usp_seed_stock N'SKU-P03', N'SALE_RETURN', 1, N'USR-T-QL01', 9, @ref_type = N'RETURN_REQUEST', @ref_id = @ret1, @idem = N'SALERET:RET-T-0001:SKU-P03';
EXEC dbo.usp_seed_stock N'SKU-P05', N'DEFECTIVE_RETURN', 1, N'USR-T-QL01', 9, @ref_type = N'RETURN_REQUEST', @ref_id = @ret1, @idem = N'DEFECT:RET-T-0001:SKU-P05', @reason = N'Chai sữa tắm rò rỉ - hàng lỗi';

-- Don mua thuoc theo don: dung 1 luot tai cap (RX-T-0001: used_refills = 1 / max 2 da khai bao o tren)
-- Gio hang (thuoc ke don bat buoc gan prescription_item_id - trigger kiem tra)
INSERT INTO dbo.cart_items (customer_id, product_id, prescription_item_id, quantity)
SELECT dbo.fn_seed_cust(N'USR-T-KH01'), p.product_id, pi.prescription_item_id, v.q
FROM (VALUES (N'SKU-P02', 3, 0), (N'SKU-M03', 1, 1)) v(sku, q, rx)
INNER JOIN dbo.products p ON p.sku = v.sku
LEFT JOIN dbo.prescription_items pi ON v.rx = 1 AND pi.product_id = p.product_id
     AND pi.prescription_id = (SELECT prescription_id FROM dbo.prescriptions WHERE prescription_code = N'RX-T-0001');

INSERT INTO dbo.product_reviews (shop_order_item_id, product_id, customer_id, rating, comment)
SELECT soi.shop_order_item_id, soi.product_id, o.customer_id, 5, N'Mèo nhà mình rất thích, giao hàng nhanh'
FROM dbo.shop_order_items soi INNER JOIN dbo.shop_orders o ON o.shop_order_id = soi.shop_order_id
WHERE o.order_code = N'ORD-T-0001' AND soi.sku_snapshot = N'SKU-P02';

-- ===== 19. TAI KHOAN PHU TRO, THONG BAO, AUDIT, AI CHAT =====
INSERT INTO dbo.user_oauth_accounts (user_id, provider, provider_user_id, provider_email)
VALUES (dbo.fn_seed_uid(N'USR-T-KH01'), N'GOOGLE', N'google-sub-kh01', N'kh01@animora.test');

INSERT INTO dbo.user_sessions (user_id, refresh_token_hash, device_info, ip_address, expires_at)
VALUES (dbo.fn_seed_uid(N'USR-T-KH01'), CONVERT(NVARCHAR(500), HASHBYTES('SHA2_256', N'refresh-token-demo-kh01'), 2), N'Chrome / Windows', N'127.0.0.1', DATEADD(DAY, 30, SYSDATETIME()));

-- OTP demo nang cap khach vang lai (ma 123456)
INSERT INTO dbo.otp_verifications (user_id, target_contact, otp_code_hash, purpose, expires_at)
VALUES (dbo.fn_seed_uid(N'USR-T-KH05'), N'0901000005', CONVERT(NVARCHAR(255), HASHBYTES('SHA2_256', N'123456'), 2), N'UPGRADE_WALKIN', DATEADD(MINUTE, 5, SYSDATETIME()));

INSERT INTO dbo.system_notifications (recipient_user_id, severity, notification_type, title, content, reference_type, reference_id)
VALUES
 (dbo.fn_seed_staff(N'QL01'), N'URGENT',  N'EMERGENCY_LEAVE',   N'BS02 nghỉ đột xuất', N'BS02 nghỉ đột xuất ngày làm việc tới: có 4 ca ảnh hưởng cần điều phối', N'leave_requests', N'0'),
 (dbo.fn_seed_staff(N'QL01'), N'WARNING', N'STOCK_OUT_ALERT',   N'Hết thuốc tẩy giun Drontal Plus', N'Tồn kho = 0, PO-T-0003 đang giao', N'products', CAST(dbo.fn_seed_prod(N'SKU-M06') AS NVARCHAR(50))),
 (dbo.fn_seed_staff(N'QL01'), N'WARNING', N'LT_COUNTER_EMPTY',  N'Trống quầy lễ tân', N'Trống quầy — cần bố trí người trực thay (LT02 xin nghỉ)', N'leave_requests', N'0'),
 (dbo.fn_seed_uid(N'USR-T-KH04'), N'WARNING', N'POSTPAID_LOCKED', N'Quyền thanh toán sau đã bị khóa', N'Bạn có 2 vi phạm trong 90 ngày. Hoàn thành 2 ca trả trước để mở lại.', N'customers', N'0'),
 (dbo.fn_seed_uid(N'USR-T-KH01'), N'INFO',    N'BOOKING_REMINDER', N'Nhắc lịch hẹn', N'Bé Bông đang được thực hiện dịch vụ cắt tỉa tạo kiểu', N'appointments', CAST(dbo.fn_seed_apt(N'APT-T-0015') AS NVARCHAR(50)));

INSERT INTO dbo.system_audit_logs (actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id, old_values, new_values, reason)
VALUES
 (dbo.fn_seed_staff(N'BS01'), N'BS', N'PROFILE', N'MEDICAL_FIELDS_UPDATED', N'pets', N'PET-T-0003', N'{"weight_kg":26.5,"medical_locked":false}', N'{"weight_kg":28.0,"medical_locked":true}', N'BS cân và khóa 4 trường y tế'),
 (dbo.fn_seed_uid(N'USR-T-KH02'), N'KH', N'PROFILE', N'PET_HIDDEN', N'pets', N'PET-T-0007', N'{"is_hidden":false}', N'{"is_hidden":true}', N'Đã gửi nuôi người thân'),
 (dbo.fn_seed_staff(N'LT01'), N'LT', N'BOOKING_POS', N'NO_SHOW_REVERTED', N'appointments', N'APT-T-0024', N'{"appointment_status":"NO_SHOW"}', N'{"appointment_status":"COMPLETED"}', N'Khách báo kẹt xe, đã đến muộn'),
 (dbo.fn_seed_staff(N'LT01'), N'LT', N'BOOKING_POS', N'WEIGHT_PRICE_ADJUSTED', N'appointments', N'APT-T-0013', N'{"weight_kg":4.8}', N'{"weight_kg":6.2}', N'Cân thực tế tại quầy, khách đồng ý giá mới'),
 (dbo.fn_seed_staff(N'BS01'), N'BS', N'CLINICAL_CARE', N'SOAP_AND_RX_ISSUED', N'medical_records', N'EMR-T-0003', NULL, N'{"severity":"SEVERE","max_refills":0}', NULL),
 (dbo.fn_seed_staff(N'QL01'), N'QL', N'WAREHOUSE_SHOP_PO', N'PO_STOCKED', N'purchase_orders', N'PO-T-0001', N'{"po_status":"RECEIVED"}', N'{"po_status":"STOCKED","defective_qty":5}', N'Nhập kho phần đạt chuẩn'),
 (dbo.fn_seed_staff(N'QL01'), N'QL', N'HR_ADMIN', N'SALARY_UPDATED', N'staff_profiles', N'BS01', N'{"salary":18000000}', N'{"salary":20000000}', N'Tăng lương định kỳ'),
 (dbo.fn_seed_staff(N'QL01'), N'QL', N'HR_ADMIN', N'EMERGENCY_LEAVE_CREATED', N'leave_requests', N'BS02', NULL, N'{"leave_category":"EMERGENCY","affected":4}', N'BS02 ốm đột xuất'),
 (NULL, N'SYSTEM', N'PROFILE', N'POSTPAID_LOCKED', N'customers', N'USR-T-KH04', N'{"violation_count":1}', N'{"violation_count":2,"is_postpaid_locked":true}', N'Đạt ngưỡng 2 violation / 90 ngày');

INSERT INTO dbo.ai_conversations (customer_id, pet_id, title)
VALUES (dbo.fn_seed_cust(N'USR-T-KH01'), dbo.fn_seed_pet(N'PET-T-0001'), N'Bé Bông bỏ ăn');
INSERT INTO dbo.ai_messages (conversation_id, sender_role, content)
SELECT c.conversation_id, v.r, v.t
FROM (VALUES
    (N'CUSTOMER',  N'Bé Poodle nhà mình bỏ ăn 2 ngày thì có sao không?'),
    (N'ASSISTANT', N'Bỏ ăn trên 24 giờ ở chó nhỏ cần được thăm khám. Bạn nên đặt lịch khám tổng quát để bác sĩ kiểm tra bé.')
) v(r, t)
INNER JOIN dbo.ai_conversations c ON c.title = N'Bé Bông bỏ ăn';

-- ===== 20. KIEM TRA NHAT QUAN SAU KHI NAP =====
-- Ton kho phai bang tong quantity_delta cua so cai
IF EXISTS (
    SELECT 1 FROM dbo.products p
    WHERE p.stock_quantity <> ISNULL((SELECT SUM(quantity_delta) FROM dbo.stock_movements m WHERE m.product_id = p.product_id), 0)
       OR p.defective_quantity <> ISNULL((SELECT SUM(defective_quantity_delta) FROM dbo.stock_movements m WHERE m.product_id = p.product_id), 0))
    THROW 53099, N'Ton kho khong khop so cai kho', 1;

COMMIT TRANSACTION;
PRINT N'Nap du lieu test thanh cong.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    PRINT N'LOI nap du lieu test - da rollback: ' + ERROR_MESSAGE();
    THROW;
END CATCH;
GO

-- ---------------------------------------------------------------------------
-- DON DEP HAM / THU TUC TRO GIUP
-- ---------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS dbo.usp_seed_appt;
DROP PROCEDURE IF EXISTS dbo.usp_seed_stock;
DROP FUNCTION IF EXISTS dbo.fn_seed_workday;
DROP FUNCTION IF EXISTS dbo.fn_seed_dt;
DROP FUNCTION IF EXISTS dbo.fn_seed_uid;
DROP FUNCTION IF EXISTS dbo.fn_seed_staff;
DROP FUNCTION IF EXISTS dbo.fn_seed_cust;
DROP FUNCTION IF EXISTS dbo.fn_seed_pet;
DROP FUNCTION IF EXISTS dbo.fn_seed_apt;
DROP FUNCTION IF EXISTS dbo.fn_seed_prod;
GO
SET NOEXEC OFF;
GO
