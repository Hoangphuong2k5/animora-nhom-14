-- ============================================================================
-- ANIMORA - AnimoraDB (SQL Server 2022 - v2.1) - File khoi tao hoan chinh
-- 57 bang theo thu tu 8 tang DAG, 6 Views, 6 Triggers, 28 tham so, Master Seed & FE Seed
-- ============================================================================
USE master;
GO
IF DB_ID(N'AnimoraDB') IS NOT NULL
BEGIN
    ALTER DATABASE AnimoraDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE AnimoraDB;
END;
GO
CREATE DATABASE AnimoraDB COLLATE Vietnamese_100_CI_AS;
GO
USE AnimoraDB;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO


-- ======================== TANG 1 (6 bang) ========================

-- [Tầng 1] 1. Danh mục 7 vai trò chuẩn v1.5
CREATE TABLE dbo.roles (
    role_id     INT IDENTITY(1,1) NOT NULL,
    role_code   NVARCHAR(10)      NOT NULL,
    role_name   NVARCHAR(100)     NOT NULL,
    description NVARCHAR(300)     NULL,
    created_at  DATETIME2(0)      NOT NULL CONSTRAINT df_roles_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_roles PRIMARY KEY (role_id),
    CONSTRAINT uq_roles_code UNIQUE (role_code),
    CONSTRAINT ck_roles_code CHECK (role_code IN (N'KH', N'BS', N'NVCS', N'LT', N'QL', N'AD', N'SUP'))
);


-- [Tầng 1] 2. Danh mục quyền chi tiết (kiểm tra tại Backend RBAC)
CREATE TABLE dbo.permissions (
    permission_id   INT IDENTITY(1,1) NOT NULL,
    permission_code NVARCHAR(100)     NOT NULL,
    permission_name NVARCHAR(150)     NOT NULL,
    module_name     NVARCHAR(50)      NOT NULL,
    description     NVARCHAR(500)     NULL,
    CONSTRAINT pk_permissions PRIMARY KEY (permission_id),
    CONSTRAINT uq_permissions_code UNIQUE (permission_code)
);


-- [Tầng 1] 1. Danh mục Loài thú cưng (Cố định đúng 4 loài chuẩn v1.5)
CREATE TABLE dbo.pet_species (
    species_id   INT IDENTITY(1,1) NOT NULL,
    species_code NVARCHAR(20)      NOT NULL,
    species_name NVARCHAR(50)      NOT NULL,
    is_active    BIT               NOT NULL CONSTRAINT df_pet_species_active DEFAULT 1,
    CONSTRAINT pk_pet_species PRIMARY KEY (species_id),
    CONSTRAINT uq_pet_species_code UNIQUE (species_code),
    CONSTRAINT uq_pet_species_name UNIQUE (species_name),
    CONSTRAINT ck_pet_species_allowed_four CHECK (species_code IN (N'DOG', N'CAT', N'RODENT', N'RABBIT'))
);


-- [Tầng 1] 1. Danh mục Dịch vụ
CREATE TABLE dbo.service_categories (
    service_category_id INT IDENTITY(1,1) NOT NULL,
    category_name       NVARCHAR(150)     NOT NULL,
    description         NVARCHAR(500)     NULL,
    is_active           BIT               NOT NULL CONSTRAINT df_service_categories_active DEFAULT 1,
    CONSTRAINT pk_service_categories PRIMARY KEY (service_category_id),
    CONSTRAINT uq_service_categories_name UNIQUE (category_name)
);


-- [Tầng 1] 1. Danh mục Sản phẩm & Thuốc (1 Kho chung duy nhất)
CREATE TABLE dbo.product_categories (
    product_category_id INT IDENTITY(1,1) NOT NULL,
    category_name       NVARCHAR(150)     NOT NULL,
    description         NVARCHAR(500)     NULL,
    is_active           BIT               NOT NULL CONSTRAINT df_product_categories_active DEFAULT 1,
    CONSTRAINT pk_product_categories PRIMARY KEY (product_category_id),
    CONSTRAINT uq_product_categories_name UNIQUE (category_name)
);


-- [Tầng 1] 1. Ngày nghỉ lễ đóng cửa toàn trung tâm
CREATE TABLE dbo.clinic_holidays (
    holiday_id         INT IDENTITY(1,1) NOT NULL,
    holiday_date       DATE              NOT NULL,
    holiday_name       NVARCHAR(150)     NOT NULL,
    note               NVARCHAR(500)     NULL,
    is_active          BIT               NOT NULL CONSTRAINT df_clinic_holidays_active DEFAULT 1,
    created_at         DATETIME2(0)      NOT NULL CONSTRAINT df_clinic_holidays_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_clinic_holidays PRIMARY KEY (holiday_id),
    CONSTRAINT uq_clinic_holidays_date UNIQUE (holiday_date)
);



-- ======================== TANG 2 (5 bang) ========================

-- [Tầng 2] 3. Bảng gán quyền theo vai trò
CREATE TABLE dbo.role_permissions (
    role_id       INT          NOT NULL,
    permission_id INT          NOT NULL,
    created_at    DATETIME2(0) NOT NULL CONSTRAINT df_role_permissions_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_role_permissions PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_role_permissions_roles FOREIGN KEY (role_id) REFERENCES dbo.roles(role_id),
    CONSTRAINT fk_role_permissions_permissions FOREIGN KEY (permission_id) REFERENCES dbo.permissions(permission_id)
);


-- [Tầng 2] 4. Bảng tài khoản người dùng trung tâm (mỗi người 01 tài khoản riêng)
CREATE TABLE dbo.users (
    user_id               BIGINT IDENTITY(1,1) NOT NULL,
    user_code             NVARCHAR(30)         NOT NULL, -- VD: USR-20261122-0001
    role_id               INT                  NOT NULL,
    full_name             NVARCHAR(150)        NOT NULL,
    email                 NVARCHAR(255)        NULL,
    phone_number          NVARCHAR(15)         NULL,     -- Chuẩn hóa 10 chữ số VN cho KH
    password_hash         NVARCHAR(500)        NULL,     -- NULL khi status = WALK_IN
    avatar_url            NVARCHAR(1000)       NULL,
    account_status        NVARCHAR(20)         NOT NULL CONSTRAINT df_users_status DEFAULT N'ACTIVE',
    is_email_verified     BIT                  NOT NULL CONSTRAINT df_users_email_verified DEFAULT 0,
    failed_login_attempts INT                  NOT NULL CONSTRAINT df_users_failed_login DEFAULT 0,
    locked_until          DATETIME2(0)         NULL,
    last_login_at         DATETIME2(0)         NULL,
    row_version           INT                  NOT NULL CONSTRAINT df_users_row_version DEFAULT 1,
    created_by_user_id    BIGINT               NULL,
    created_at            DATETIME2(0)         NOT NULL CONSTRAINT df_users_created_at DEFAULT SYSDATETIME(),
    updated_at            DATETIME2(0)         NOT NULL CONSTRAINT df_users_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_users PRIMARY KEY (user_id),
    CONSTRAINT uq_users_code UNIQUE (user_code),
    CONSTRAINT fk_users_roles FOREIGN KEY (role_id) REFERENCES dbo.roles(role_id),
    CONSTRAINT fk_users_created_by FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_users_status CHECK (account_status IN (N'WALK_IN', N'PENDING_OTP', N'ACTIVE', N'LOCKED', N'INACTIVE')),
    CONSTRAINT ck_users_contact CHECK (email IS NOT NULL OR phone_number IS NOT NULL),
    CONSTRAINT ck_users_failed_login CHECK (failed_login_attempts >= 0),
    CONSTRAINT ck_users_walkin_password CHECK (account_status = N'WALK_IN' OR password_hash IS NOT NULL OR account_status = N'PENDING_OTP')
);

CREATE UNIQUE INDEX ux_users_email ON dbo.users(email) WHERE email IS NOT NULL;

CREATE UNIQUE INDEX ux_users_phone_number ON dbo.users(phone_number) WHERE phone_number IS NOT NULL;

CREATE INDEX ix_users_role_status ON dbo.users(role_id, account_status);


-- [Tầng 2] 2. Danh mục Giống thú cưng theo 4 loài
CREATE TABLE dbo.pet_breeds (
    breed_id   INT IDENTITY(1,1) NOT NULL,
    species_id INT               NOT NULL,
    breed_name NVARCHAR(120)     NOT NULL,
    is_active  BIT               NOT NULL CONSTRAINT df_pet_breeds_active DEFAULT 1,
    CONSTRAINT pk_pet_breeds PRIMARY KEY (breed_id),
    CONSTRAINT fk_pet_breeds_species FOREIGN KEY (species_id) REFERENCES dbo.pet_species(species_id),
    CONSTRAINT uq_pet_breeds_species_name UNIQUE (species_id, breed_name)
);


-- [Tầng 2] 3. Hạng cân cố định theo loài (3-4 hạng/loài, không tính từng kg)
CREATE TABLE dbo.weight_tiers (
    weight_tier_id INT IDENTITY(1,1) NOT NULL,
    species_id     INT               NOT NULL,
    tier_name      NVARCHAR(80)      NOT NULL, -- VD: Nhỏ (< 5kg), Trung bình (5-15kg), Lớn (15-30kg), Rất lớn (> 30kg)
    min_weight_kg  DECIMAL(6,2)      NOT NULL, -- Bao gồm (>=)
    max_weight_kg  DECIMAL(6,2)      NULL,     -- Không giới hạn trên nếu NULL (VD: > 30kg)
    sort_order     TINYINT           NOT NULL,
    is_active      BIT               NOT NULL CONSTRAINT df_weight_tiers_active DEFAULT 1,
    CONSTRAINT pk_weight_tiers PRIMARY KEY (weight_tier_id),
    CONSTRAINT fk_weight_tiers_species FOREIGN KEY (species_id) REFERENCES dbo.pet_species(species_id),
    CONSTRAINT uq_weight_tiers_species_order UNIQUE (species_id, sort_order),
    CONSTRAINT ck_weight_tiers_range CHECK (
        min_weight_kg >= 0 AND (max_weight_kg IS NULL OR max_weight_kg > min_weight_kg)
    )
);


-- [Tầng 2] 2. Bảng Dịch vụ gốc (phân loại MEDICAL -> BS | CARE -> NVCS, có cờ theo hạng cân)
CREATE TABLE dbo.services (
    service_id          INT IDENTITY(1,1) NOT NULL,
    service_category_id INT               NOT NULL,
    service_code        NVARCHAR(30)      NOT NULL,
    service_name        NVARCHAR(200)     NOT NULL,
    description         NVARCHAR(2000)    NULL,
    thumbnail_url       NVARCHAR(500)     NULL,
    service_kind        NVARCHAR(15)      NOT NULL, -- MEDICAL (BS) | CARE (NVCS)
    is_weight_based     BIT               NOT NULL CONSTRAINT df_services_weight_based DEFAULT 0,
    duration_minutes    INT               NOT NULL,
    is_active           BIT               NOT NULL CONSTRAINT df_services_active DEFAULT 1,
    row_version         INT               NOT NULL CONSTRAINT df_services_row_version DEFAULT 1,
    updated_by_user_id  BIGINT            NULL,
    created_at          DATETIME2(0)      NOT NULL CONSTRAINT df_services_created_at DEFAULT SYSDATETIME(),
    updated_at          DATETIME2(0)      NOT NULL CONSTRAINT df_services_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_services PRIMARY KEY (service_id),
    CONSTRAINT uq_services_code UNIQUE (service_code),
    CONSTRAINT fk_services_categories FOREIGN KEY (service_category_id) REFERENCES dbo.service_categories(service_category_id),
    CONSTRAINT fk_services_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_services_kind CHECK (service_kind IN (N'MEDICAL', N'CARE')),
    CONSTRAINT ck_services_duration CHECK (duration_minutes > 0 AND duration_minutes <= 240)
);

CREATE INDEX ix_services_kind_active ON dbo.services(service_kind, is_active);



-- ======================== TANG 3 (11 bang) ========================

-- [Tầng 3] 5. Liên kết đăng nhập Google OAuth2
CREATE TABLE dbo.user_oauth_accounts (
    oauth_id         BIGINT IDENTITY(1,1) NOT NULL,
    user_id          BIGINT               NOT NULL,
    provider         NVARCHAR(20)         NOT NULL CONSTRAINT df_oauth_provider DEFAULT N'GOOGLE',
    provider_user_id NVARCHAR(150)        NOT NULL,
    provider_email   NVARCHAR(255)        NOT NULL,
    linked_at        DATETIME2(0)         NOT NULL CONSTRAINT df_oauth_linked_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_user_oauth_accounts PRIMARY KEY (oauth_id),
    CONSTRAINT fk_oauth_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT uq_oauth_provider_user UNIQUE (provider, provider_user_id),
    CONSTRAINT ck_oauth_provider CHECK (provider IN (N'GOOGLE'))
);


-- [Tầng 3] 6. Mã xác thực OTP (Đăng ký, Nâng cấp khách vãng lai, Quên mật khẩu)
CREATE TABLE dbo.otp_verifications (
    otp_id         BIGINT IDENTITY(1,1) NOT NULL,
    user_id        BIGINT               NULL,
    target_contact NVARCHAR(255)        NOT NULL, -- SĐT hoặc Email
    otp_code_hash  NVARCHAR(255)        NOT NULL,
    purpose        NVARCHAR(30)         NOT NULL,
    attempt_count  INT                  NOT NULL CONSTRAINT df_otp_attempts DEFAULT 0,
    is_used        BIT                  NOT NULL CONSTRAINT df_otp_is_used DEFAULT 0,
    expires_at     DATETIME2(0)         NOT NULL,
    created_at     DATETIME2(0)         NOT NULL CONSTRAINT df_otp_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_otp_verifications PRIMARY KEY (otp_id),
    CONSTRAINT fk_otp_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_otp_purpose CHECK (purpose IN (N'REGISTER', N'UPGRADE_WALKIN', N'RESET_PASSWORD')),
    CONSTRAINT ck_otp_attempts CHECK (attempt_count >= 0)
);

CREATE INDEX ix_otp_target_purpose ON dbo.otp_verifications(target_contact, purpose, expires_at DESC);


-- [Tầng 3] 7. Phiên đăng nhập & Refresh Token
CREATE TABLE dbo.user_sessions (
    session_id         UNIQUEIDENTIFIER NOT NULL CONSTRAINT df_user_sessions_id DEFAULT NEWID(),
    user_id            BIGINT           NOT NULL,
    refresh_token_hash NVARCHAR(500)    NOT NULL,
    device_info        NVARCHAR(300)    NULL,
    ip_address         NVARCHAR(45)     NULL,
    last_active_at     DATETIME2(0)     NOT NULL CONSTRAINT df_user_sessions_last_active DEFAULT SYSDATETIME(),
    expires_at         DATETIME2(0)     NOT NULL,
    revoked_at         DATETIME2(0)     NULL,
    revoke_reason      NVARCHAR(50)     NULL,
    created_at         DATETIME2(0)     NOT NULL CONSTRAINT df_user_sessions_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_user_sessions PRIMARY KEY (session_id),
    CONSTRAINT uq_user_sessions_token UNIQUE (refresh_token_hash),
    CONSTRAINT fk_user_sessions_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_user_sessions_expiry CHECK (expires_at > created_at),
    CONSTRAINT ck_user_sessions_revoke CHECK (
        (revoked_at IS NULL AND revoke_reason IS NULL)
        OR (revoked_at IS NOT NULL AND revoke_reason IS NOT NULL)
    )
);

CREATE INDEX ix_user_sessions_active ON dbo.user_sessions(user_id, expires_at) WHERE revoked_at IS NULL;


-- [Tầng 3] 8. Hồ sơ Khách hàng (Vãng lai + Web + Cơ chế khóa/mở quyền Trả sau)
CREATE TABLE dbo.customers (
    customer_id          BIGINT IDENTITY(1,1) NOT NULL,
    user_id              BIGINT               NOT NULL,
    is_walk_in           BIT                  NOT NULL CONSTRAINT df_customers_is_walk_in DEFAULT 0,
    upgraded_to_web_at   DATETIME2(0)         NULL,
    date_of_birth        DATE                 NULL,
    gender               NVARCHAR(20)         NULL,
    default_address      NVARCHAR(500)        NULL,
    -- Quản lý khóa/mở quyền Trả sau (Module 3 v1.5)
    is_postpaid_locked   BIT                  NOT NULL CONSTRAINT df_customers_postpaid_locked DEFAULT 0,
    postpaid_locked_at   DATETIME2(0)         NULL,
    postpaid_lock_reason NVARCHAR(300)        NULL,
    violation_reset_at   DATETIME2(0)         NULL, -- Ghi NOW khi hoàn thành 2 ca prepaid+paid sau lúc khóa
    created_at           DATETIME2(0)         NOT NULL CONSTRAINT df_customers_created_at DEFAULT SYSDATETIME(),
    updated_at           DATETIME2(0)         NOT NULL CONSTRAINT df_customers_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_customers PRIMARY KEY (customer_id),
    CONSTRAINT uq_customers_user UNIQUE (user_id),
    CONSTRAINT fk_customers_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_customers_gender CHECK (gender IS NULL OR gender IN (N'MALE', N'FEMALE', N'OTHER')),
    CONSTRAINT ck_customers_lock_consistency CHECK (
        (is_postpaid_locked = 0) OR (is_postpaid_locked = 1 AND postpaid_locked_at IS NOT NULL)
    )
);


-- [Tầng 3] 10. Hồ sơ Nhân sự nội bộ (BS, NVCS, LT, QL — 100% Full-time)
CREATE TABLE dbo.staff_profiles (
    staff_id             BIGINT IDENTITY(1,1) NOT NULL,
    user_id              BIGINT               NOT NULL,
    staff_code           NVARCHAR(30)         NOT NULL, -- Tie-breaker cho thuật toán tự gán nhân sự
    staff_role           NVARCHAR(10)         NOT NULL,
    employment_type      NVARCHAR(20)         NOT NULL CONSTRAINT df_staff_employment_type DEFAULT N'FULL_TIME',
    specialization       NVARCHAR(200)        NULL,     -- Chủ yếu dùng cho BS
    license_number       NVARCHAR(50)         NULL,     -- Số CCHN Thú y (bắt buộc cho BS, đã xác minh thủ công ngoài hệ thống)
    license_verified     BIT                  NOT NULL CONSTRAINT df_staff_license_verified DEFAULT 0,
    biography            NVARCHAR(2000)       NULL,
    hire_date            DATE                 NULL,
    current_salary       DECIMAL(15,2)        NULL,     -- QL xem/sửa cho BS, NVCS, LT (cấm sửa mình)
    is_active            BIT                  NOT NULL CONSTRAINT df_staff_is_active DEFAULT 1,
    created_at           DATETIME2(0)         NOT NULL CONSTRAINT df_staff_created_at DEFAULT SYSDATETIME(),
    updated_at           DATETIME2(0)         NOT NULL CONSTRAINT df_staff_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_staff_profiles PRIMARY KEY (staff_id),
    CONSTRAINT uq_staff_profiles_user UNIQUE (user_id),
    CONSTRAINT uq_staff_profiles_code UNIQUE (staff_code),
    CONSTRAINT fk_staff_profiles_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_staff_profiles_role CHECK (staff_role IN (N'BS', N'NVCS', N'LT', N'QL')),
    CONSTRAINT ck_staff_profiles_fulltime CHECK (employment_type = N'FULL_TIME'),
    CONSTRAINT ck_staff_profiles_salary CHECK (current_salary IS NULL OR current_salary >= 0)
);

CREATE INDEX ix_staff_profiles_role_active ON dbo.staff_profiles(staff_role, is_active, staff_code);


-- [Tầng 3] 12. Hồ sơ Nhà cung cấp (SUP)
CREATE TABLE dbo.suppliers (
    supplier_id      BIGINT IDENTITY(1,1) NOT NULL,
    user_id          BIGINT               NOT NULL,
    supplier_code    NVARCHAR(30)         NOT NULL,
    supplier_name    NVARCHAR(200)        NOT NULL,
    contact_person   NVARCHAR(150)        NULL,
    phone_number     NVARCHAR(20)         NULL,
    email            NVARCHAR(255)        NULL,
    address          NVARCHAR(500)        NULL,
    tax_code         NVARCHAR(50)         NULL,
    is_default_pharma BIT                 NOT NULL CONSTRAINT df_suppliers_default_pharma DEFAULT 0,
    is_active        BIT                  NOT NULL CONSTRAINT df_suppliers_is_active DEFAULT 1,
    created_at       DATETIME2(0)         NOT NULL CONSTRAINT df_suppliers_created_at DEFAULT SYSDATETIME(),
    updated_at       DATETIME2(0)         NOT NULL CONSTRAINT df_suppliers_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_suppliers PRIMARY KEY (supplier_id),
    CONSTRAINT uq_suppliers_user UNIQUE (user_id),
    CONSTRAINT uq_suppliers_code UNIQUE (supplier_code),
    CONSTRAINT fk_suppliers_users FOREIGN KEY (user_id) REFERENCES dbo.users(user_id)
);

CREATE UNIQUE INDEX ux_suppliers_default_pharma ON dbo.suppliers(is_default_pharma) WHERE is_default_pharma = 1;


-- [Tầng 3] 13. Cấu hình tham số hệ thống
CREATE TABLE dbo.system_settings (
    setting_id         INT IDENTITY(1,1) NOT NULL,
    setting_key        NVARCHAR(150)     NOT NULL,
    setting_value      NVARCHAR(MAX)     NOT NULL,
    description        NVARCHAR(1000)    NULL,
    updated_by_user_id BIGINT            NULL,
    updated_at         DATETIME2(0)      NOT NULL CONSTRAINT df_system_settings_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_system_settings PRIMARY KEY (setting_id),
    CONSTRAINT uq_system_settings_key UNIQUE (setting_key),
    CONSTRAINT fk_system_settings_users FOREIGN KEY (updated_by_user_id) REFERENCES dbo.users(user_id)
);


-- [Tầng 3] 14. Nhật ký Kiểm toán Toàn hệ thống (Append-only — phủ đủ 5 nhóm v1.5)
CREATE TABLE dbo.system_audit_logs (
    audit_log_id  BIGINT IDENTITY(1,1) NOT NULL,
    actor_user_id BIGINT               NULL,     -- NULL chỉ khi tiến trình hệ thống (Cron) tự chạy
    actor_role    NVARCHAR(20)         NOT NULL, -- KH, BS, NVCS, LT, QL, AD, SUP, SYSTEM
    audit_group   NVARCHAR(30)         NOT NULL, -- PROFILE, BOOKING_POS, CLINICAL_CARE, WAREHOUSE_SHOP_PO, HR_ADMIN
    action_type   NVARCHAR(80)         NOT NULL,
    entity_name   NVARCHAR(100)        NOT NULL,
    entity_id     NVARCHAR(100)        NOT NULL,
    old_values    NVARCHAR(MAX)        NULL,     -- JSON snapshot trước thay đổi
    new_values    NVARCHAR(MAX)        NULL,     -- JSON snapshot sau thay đổi
    reason        NVARCHAR(1000)       NULL,
    ip_address    NVARCHAR(45)         NULL,
    created_at    DATETIME2(0)         NOT NULL CONSTRAINT df_system_audit_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_system_audit_logs PRIMARY KEY (audit_log_id),
    CONSTRAINT fk_system_audit_actor FOREIGN KEY (actor_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_system_audit_group CHECK (
        audit_group IN (N'PROFILE', N'BOOKING_POS', N'CLINICAL_CARE', N'WAREHOUSE_SHOP_PO', N'HR_ADMIN')
    ),
    CONSTRAINT ck_system_audit_old_json CHECK (old_values IS NULL OR ISJSON(old_values) = 1),
    CONSTRAINT ck_system_audit_new_json CHECK (new_values IS NULL OR ISJSON(new_values) = 1)
);

CREATE INDEX ix_system_audit_entity ON dbo.system_audit_logs(entity_name, entity_id, created_at DESC);

CREATE INDEX ix_system_audit_actor ON dbo.system_audit_logs(actor_user_id, created_at DESC) WHERE actor_user_id IS NOT NULL;

CREATE INDEX ix_system_audit_group_date ON dbo.system_audit_logs(audit_group, created_at DESC);


-- [Tầng 3] 15. Hệ thống Thông báo nội bộ & Khách hàng
CREATE TABLE dbo.system_notifications (
    notification_id    BIGINT IDENTITY(1,1) NOT NULL,
    recipient_user_id  BIGINT               NOT NULL,
    severity           NVARCHAR(15)         NOT NULL CONSTRAINT df_notifications_severity DEFAULT N'INFO',
    notification_type  NVARCHAR(60)         NOT NULL, -- VD: LT_COUNTER_EMPTY, EMERGENCY_LEAVE, STOCK_OUT_ALERT
    title              NVARCHAR(250)        NOT NULL,
    content            NVARCHAR(1500)       NOT NULL,
    reference_type     NVARCHAR(50)         NULL,
    reference_id       NVARCHAR(50)         NULL,
    is_read            BIT                  NOT NULL CONSTRAINT df_notifications_is_read DEFAULT 0,
    read_at            DATETIME2(0)         NULL,
    created_at         DATETIME2(0)         NOT NULL CONSTRAINT df_notifications_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_system_notifications PRIMARY KEY (notification_id),
    CONSTRAINT fk_notifications_recipient FOREIGN KEY (recipient_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_notifications_severity CHECK (severity IN (N'INFO', N'WARNING', N'URGENT'))
);

CREATE INDEX ix_notifications_recipient_unread
    ON dbo.system_notifications(recipient_user_id, is_read, created_at DESC);


-- [Tầng 3] 11. Nhật ký sửa lương nhân sự (Append-only, chặn cứng QL tự sửa lương mình)
CREATE TABLE dbo.salary_audit_logs (
    salary_log_id      BIGINT IDENTITY(1,1) NOT NULL,
    target_user_id     BIGINT               NOT NULL,
    old_salary         DECIMAL(15,2)        NULL,
    new_salary         DECIMAL(15,2)        NOT NULL,
    reason             NVARCHAR(500)        NOT NULL,
    changed_by_user_id BIGINT               NOT NULL,
    created_at         DATETIME2(0)         NOT NULL CONSTRAINT df_salary_audit_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_salary_audit_logs PRIMARY KEY (salary_log_id),
    CONSTRAINT fk_salary_audit_target FOREIGN KEY (target_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_salary_audit_actor FOREIGN KEY (changed_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_salary_audit_no_self_edit CHECK (target_user_id <> changed_by_user_id),
    CONSTRAINT ck_salary_audit_amounts CHECK ((old_salary IS NULL OR old_salary >= 0) AND new_salary >= 0)
);

CREATE INDEX ix_salary_audit_target ON dbo.salary_audit_logs(target_user_id, created_at DESC);


-- [Tầng 3] 4. Bảng giá Dịch vụ theo Loài × Hạng cân (hỗ trợ cả giá cố định theo loài & giá theo cân)
CREATE TABLE dbo.service_prices (
    service_price_id   INT IDENTITY(1,1) NOT NULL,
    service_id         INT               NOT NULL,
    species_id         INT               NOT NULL,
    weight_tier_id     INT               NULL,     -- NULL nếu services.is_weight_based = 0
    price              DECIMAL(15,2)     NOT NULL,
    is_active          BIT               NOT NULL CONSTRAINT df_service_prices_active DEFAULT 1,
    updated_by_user_id BIGINT            NULL,
    updated_at         DATETIME2(0)      NOT NULL CONSTRAINT df_service_prices_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_service_prices PRIMARY KEY (service_price_id),
    CONSTRAINT fk_service_prices_services FOREIGN KEY (service_id) REFERENCES dbo.services(service_id),
    CONSTRAINT fk_service_prices_species FOREIGN KEY (species_id) REFERENCES dbo.pet_species(species_id),
    CONSTRAINT fk_service_prices_tiers FOREIGN KEY (weight_tier_id) REFERENCES dbo.weight_tiers(weight_tier_id),
    CONSTRAINT fk_service_prices_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_service_prices_price CHECK (price >= 0)
);

CREATE UNIQUE INDEX ux_service_prices_fixed
    ON dbo.service_prices(service_id, species_id)
    WHERE weight_tier_id IS NULL AND is_active = 1;

CREATE UNIQUE INDEX ux_service_prices_weighted
    ON dbo.service_prices(service_id, species_id, weight_tier_id)
    WHERE weight_tier_id IS NOT NULL AND is_active = 1;



-- ======================== TANG 4 (10 bang) ========================

-- [Tầng 4] 9. Sổ địa chỉ giao hàng Shop của Khách hàng
CREATE TABLE dbo.customer_addresses (
    address_id      BIGINT IDENTITY(1,1) NOT NULL,
    customer_id     BIGINT               NOT NULL,
    address_label   NVARCHAR(50)         NULL,
    recipient_name  NVARCHAR(150)        NOT NULL,
    recipient_phone NVARCHAR(15)         NOT NULL,
    address_line    NVARCHAR(500)        NOT NULL,
    ward            NVARCHAR(150)        NULL,
    district        NVARCHAR(150)        NULL,
    province        NVARCHAR(150)        NOT NULL,
    is_default      BIT                  NOT NULL CONSTRAINT df_customer_addresses_default DEFAULT 0,
    is_active       BIT                  NOT NULL CONSTRAINT df_customer_addresses_active DEFAULT 1,
    created_at      DATETIME2(0)         NOT NULL CONSTRAINT df_customer_addresses_created_at DEFAULT SYSDATETIME(),
    updated_at      DATETIME2(0)         NOT NULL CONSTRAINT df_customer_addresses_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_customer_addresses PRIMARY KEY (address_id),
    CONSTRAINT fk_customer_addresses_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id)
);

CREATE UNIQUE INDEX ux_customer_addresses_default
    ON dbo.customer_addresses(customer_id)
    WHERE is_default = 1 AND is_active = 1;


-- [Tầng 4] 3. Hồ sơ Thú cưng (4 trường y tế + Khóa medical_locked + Ẩn mềm & Khôi phục QL)
CREATE TABLE dbo.pets (
    pet_id                BIGINT IDENTITY(1,1) NOT NULL,
    pet_code              NVARCHAR(30)         NOT NULL, -- VD: PET-20261122-0001
    customer_id           BIGINT               NOT NULL,
    species_id            INT                  NOT NULL,
    breed_id              INT                  NULL,
    custom_breed_name     NVARCHAR(120)        NULL,
    pet_name              NVARCHAR(120)        NOT NULL,
    gender                NVARCHAR(15)         NOT NULL CONSTRAINT df_pets_gender DEFAULT N'UNKNOWN',
    birth_date            DATE                 NULL,
    estimated_age_months  INT                  NULL,
    coat_color            NVARCHAR(100)        NULL,
    avatar_url            NVARCHAR(1000)       NULL,

    -- 4 trường y tế trọng yếu (KH/LT khai ban đầu -> BS cập nhật & bật medical_locked = 1)
    weight_kg             DECIMAL(6,2)         NULL,
    weight_source         NVARCHAR(30)         NOT NULL CONSTRAINT df_pets_weight_source DEFAULT N'CUSTOMER_DECLARED',
    allergies             NVARCHAR(MAX)        NULL,
    special_behaviors     NVARCHAR(MAX)        NULL,     -- VD: Sợ tiếng máy sấy
    neutered_status       NVARCHAR(20)         NOT NULL CONSTRAINT df_pets_neutered DEFAULT N'UNKNOWN',
    medical_locked        BIT                  NOT NULL CONSTRAINT df_pets_medical_locked DEFAULT 0,
    medical_locked_by     BIGINT               NULL,     -- BS cập nhật/khóa
    medical_locked_at     DATETIME2(0)         NULL,

    -- Xóa mềm: Ẩn thú cưng (chỉ KH) & Khôi phục thú cưng (chỉ QL)
    is_hidden             BIT                  NOT NULL CONSTRAINT df_pets_is_hidden DEFAULT 0,
    hidden_reason         NVARCHAR(500)        NULL,
    hidden_by_user_id     BIGINT               NULL,
    hidden_at             DATETIME2(0)         NULL,
    restored_by_user_id   BIGINT               NULL,
    restored_at           DATETIME2(0)         NULL,

    row_version           INT                  NOT NULL CONSTRAINT df_pets_row_version DEFAULT 1,
    created_by_user_id    BIGINT               NOT NULL,
    created_at            DATETIME2(0)         NOT NULL CONSTRAINT df_pets_created_at DEFAULT SYSDATETIME(),
    updated_at            DATETIME2(0)         NOT NULL CONSTRAINT df_pets_updated_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_pets PRIMARY KEY (pet_id),
    CONSTRAINT uq_pets_code UNIQUE (pet_code),
    CONSTRAINT fk_pets_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_pets_species FOREIGN KEY (species_id) REFERENCES dbo.pet_species(species_id),
    CONSTRAINT fk_pets_breeds FOREIGN KEY (breed_id) REFERENCES dbo.pet_breeds(breed_id),
    CONSTRAINT fk_pets_locked_by FOREIGN KEY (medical_locked_by) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_pets_hidden_by FOREIGN KEY (hidden_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_pets_restored_by FOREIGN KEY (restored_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_pets_created_by FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_pets_gender CHECK (gender IN (N'MALE', N'FEMALE', N'UNKNOWN')),
    CONSTRAINT ck_pets_weight CHECK (weight_kg IS NULL OR weight_kg > 0),
    CONSTRAINT ck_pets_age CHECK (estimated_age_months IS NULL OR estimated_age_months >= 0),
    CONSTRAINT ck_pets_weight_source CHECK (
        weight_source IN (N'CUSTOMER_DECLARED', N'RECEPTIONIST_DECLARED', N'DOCTOR_VERIFIED')
    ),
    CONSTRAINT ck_pets_neutered CHECK (neutered_status IN (N'NEUTERED', N'INTACT', N'UNKNOWN')),
    CONSTRAINT ck_pets_medical_lock_consistency CHECK (
        (medical_locked = 0) OR (medical_locked = 1 AND medical_locked_by IS NOT NULL AND medical_locked_at IS NOT NULL)
    ),
    CONSTRAINT ck_pets_hidden_consistency CHECK (
        (is_hidden = 0) OR (is_hidden = 1 AND hidden_reason IS NOT NULL AND hidden_by_user_id IS NOT NULL AND hidden_at IS NOT NULL)
    )
);

CREATE INDEX ix_pets_customer_active ON dbo.pets(customer_id, is_hidden);

CREATE INDEX ix_pets_species ON dbo.pets(species_id) WHERE is_hidden = 0;


-- [Tầng 4] 4. Ghi chú bổ sung từ khách hàng (customerNotes — Append-only đối với KH, BS xác nhận 1-click)
CREATE TABLE dbo.pet_customer_notes (
    customer_note_id       BIGINT IDENTITY(1,1) NOT NULL,
    pet_id                 BIGINT               NOT NULL,
    content                NVARCHAR(1000)       NOT NULL,
    created_by_user_id     BIGINT               NOT NULL, -- KH thêm dòng mới
    created_at             DATETIME2(0)         NOT NULL CONSTRAINT df_pet_customer_notes_created_at DEFAULT SYSDATETIME(),
    -- Xác nhận 1-click của BS hợp nhất vào trường Dị ứng hoặc Hành vi chính thức
    is_confirmed_by_doctor BIT                  NOT NULL CONSTRAINT df_pet_customer_notes_confirmed DEFAULT 0,
    merged_target_field    NVARCHAR(20)         NULL,     -- ALLERGY | BEHAVIOR
    confirmed_by_doctor_id BIGINT               NULL,
    confirmed_at           DATETIME2(0)         NULL,
    CONSTRAINT pk_pet_customer_notes PRIMARY KEY (customer_note_id),
    CONSTRAINT fk_pet_notes_pets FOREIGN KEY (pet_id) REFERENCES dbo.pets(pet_id),
    CONSTRAINT fk_pet_notes_creator FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_pet_notes_doctor FOREIGN KEY (confirmed_by_doctor_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_pet_notes_target CHECK (
        merged_target_field IS NULL OR merged_target_field IN (N'ALLERGY', N'BEHAVIOR')
    ),
    CONSTRAINT ck_pet_notes_confirm_consistency CHECK (
        (is_confirmed_by_doctor = 0 AND confirmed_by_doctor_id IS NULL AND confirmed_at IS NULL)
        OR (is_confirmed_by_doctor = 1 AND merged_target_field IS NOT NULL AND confirmed_by_doctor_id IS NOT NULL AND confirmed_at IS NOT NULL)
    )
);

CREATE INDEX ix_pet_customer_notes_pet ON dbo.pet_customer_notes(pet_id, created_at DESC);


-- [Tầng 4] 2. Bảng Sản phẩm / SKU Kho chung (Thuốc, Vắc-xin, Thức ăn, Đồ uống, Phụ kiện)
CREATE TABLE dbo.products (
    product_id            BIGINT IDENTITY(1,1) NOT NULL,
    sku                   NVARCHAR(60)         NOT NULL,
    product_code          NVARCHAR(40)         NOT NULL,
    product_category_id   INT                  NOT NULL,
    product_name          NVARCHAR(250)        NOT NULL,
    brand                 NVARCHAR(150)        NULL,
    unit_name             NVARCHAR(50)         NOT NULL, -- Viên, Hộp, Lọ, Túi, Gói...
    product_type          NVARCHAR(20)         NOT NULL, -- RETAIL | MEDICINE | VACCINE
    description           NVARCHAR(MAX)        NULL,
    thumbnail_url         NVARCHAR(1000)       NULL,
    unit_price            DECIMAL(15,2)        NOT NULL,
    original_price        DECIMAL(15,2)        NULL,
    cost_price            DECIMAL(15,2)        NULL,

    -- Khóa thuốc kê đơn & Cảnh báo khác loài (4 loài chuẩn)
    requires_prescription BIT                  NOT NULL CONSTRAINT df_products_rx DEFAULT 0,
    target_species_codes  NVARCHAR(100)        NULL,     -- VD: 'DOG,CAT' (phục vụ cảnh báo khác loài khi BS kê đơn)

    -- Tồn kho chung & Sổ theo dõi hàng lỗi riêng biệt
    stock_quantity        INT                  NOT NULL CONSTRAINT df_products_stock DEFAULT 0,
    defective_quantity    INT                  NOT NULL CONSTRAINT df_products_defective DEFAULT 0, -- Tuyệt đối không cộng vào tồn bán
    default_supplier_id   BIGINT               NULL,     -- Mỗi sản phẩm có 01 NCC mặc định
    lead_time_days        INT                  NOT NULL CONSTRAINT df_products_lead_days DEFAULT 3,   -- Ngày giao (công thức gợi ý nhập)
    safety_stock_days     INT                  NOT NULL CONSTRAINT df_products_safety_days DEFAULT 7, -- Ngày dự trữ (công thức gợi ý nhập)
    min_stock_threshold   INT                  NOT NULL CONSTRAINT df_products_min_stock DEFAULT 3,   -- Ngưỡng tồn sàn tối thiểu (Thuốc/VX 5, Retail 3)

    is_hidden             BIT                  NOT NULL CONSTRAINT df_products_hidden DEFAULT 0, -- Ẩn khi ngừng KD, bảo toàn lịch sử
    in_clinic_catalog     BIT                  NOT NULL CONSTRAINT df_products_in_clinic_catalog DEFAULT 1, -- 1 = Đã có trong kho Animora; 0 = SP chào hàng mới từ NCC
    row_version           INT                  NOT NULL CONSTRAINT df_products_row_version DEFAULT 1,
    created_at            DATETIME2(0)         NOT NULL CONSTRAINT df_products_created_at DEFAULT SYSDATETIME(),
    updated_at            DATETIME2(0)         NOT NULL CONSTRAINT df_products_updated_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_products PRIMARY KEY (product_id),
    CONSTRAINT uq_products_sku UNIQUE (sku),
    CONSTRAINT uq_products_code UNIQUE (product_code),
    CONSTRAINT fk_products_categories FOREIGN KEY (product_category_id) REFERENCES dbo.product_categories(product_category_id),
    CONSTRAINT fk_products_supplier FOREIGN KEY (default_supplier_id) REFERENCES dbo.suppliers(supplier_id),
    CONSTRAINT ck_products_type CHECK (product_type IN (N'RETAIL', N'MEDICINE', N'VACCINE')),
    CONSTRAINT ck_products_prices CHECK (unit_price >= 0 AND (original_price IS NULL OR original_price >= 0) AND (cost_price IS NULL OR cost_price >= 0)),
    CONSTRAINT ck_products_quantities CHECK (stock_quantity >= 0 AND defective_quantity >= 0),
    CONSTRAINT ck_products_replenish CHECK (lead_time_days >= 0 AND safety_stock_days >= 0 AND min_stock_threshold >= 0)
);

CREATE INDEX ix_products_category_visible ON dbo.products(product_category_id, is_hidden, stock_quantity);

CREATE INDEX ix_products_rx_visible ON dbo.products(requires_prescription, is_hidden);


-- [Tầng 4] 2b. Danh mục Cung ứng của Nhà cung cấp (SUP quản lý tồn sẵn có, đơn giá nhập, lead time & trạng thái)
CREATE TABLE dbo.supplier_catalog_items (
    supplier_catalog_id BIGINT IDENTITY(1,1) NOT NULL,
    supplier_id         BIGINT               NOT NULL,
    product_id          BIGINT               NOT NULL,
    available_stock     INT                  NOT NULL CONSTRAINT df_sup_cat_stock DEFAULT 100,
    supplier_unit_cost  DECIMAL(15,2)        NOT NULL,
    lead_time_days      INT                  NOT NULL CONSTRAINT df_sup_cat_lead DEFAULT 3,
    supply_status       NVARCHAR(20)         NOT NULL CONSTRAINT df_sup_cat_status DEFAULT N'AVAILABLE', -- AVAILABLE | LOW_STOCK | DISCONTINUED
    supplier_note       NVARCHAR(500)        NULL,
    updated_by_user_id  BIGINT               NULL,
    created_at          DATETIME2(0)         NOT NULL CONSTRAINT df_sup_cat_created DEFAULT SYSDATETIME(),
    updated_at          DATETIME2(0)         NOT NULL CONSTRAINT df_sup_cat_updated DEFAULT SYSDATETIME(),

    CONSTRAINT pk_supplier_catalog_items PRIMARY KEY (supplier_catalog_id),
    CONSTRAINT uq_supplier_catalog_pair UNIQUE (supplier_id, product_id),
    CONSTRAINT fk_sup_cat_supplier FOREIGN KEY (supplier_id) REFERENCES dbo.suppliers(supplier_id),
    CONSTRAINT fk_sup_cat_product FOREIGN KEY (product_id) REFERENCES dbo.products(product_id),
    CONSTRAINT fk_sup_cat_updater FOREIGN KEY (updated_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_sup_cat_stock CHECK (available_stock >= 0),
    CONSTRAINT ck_sup_cat_cost CHECK (supplier_unit_cost >= 0),
    CONSTRAINT ck_sup_cat_lead CHECK (lead_time_days BETWEEN 1 AND 30),
    CONSTRAINT ck_sup_cat_status CHECK (supply_status IN (N'AVAILABLE', N'LOW_STOCK', N'DISCONTINUED'))
);

CREATE INDEX ix_supplier_catalog_supplier ON dbo.supplier_catalog_items(supplier_id, supply_status);
CREATE INDEX ix_supplier_catalog_product ON dbo.supplier_catalog_items(product_id);


-- [Tầng 4] 3. Voucher khuyến mãi & bồi thường (áp dụng chung cho Dịch vụ và Shop)
CREATE TABLE dbo.vouchers (
    voucher_id            BIGINT IDENTITY(1,1) NOT NULL,
    voucher_code          NVARCHAR(40)         NOT NULL,
    voucher_name          NVARCHAR(150)        NOT NULL,
    voucher_scope         NVARCHAR(20)         NOT NULL CONSTRAINT df_vouchers_scope DEFAULT N'ALL', -- ALL | SERVICE | SHOP
    discount_type         NVARCHAR(20)         NOT NULL, -- PERCENTAGE | FIXED_AMOUNT
    discount_value        DECIMAL(15,2)        NOT NULL,
    max_discount_amount   DECIMAL(15,2)        NULL,
    min_order_amount      DECIMAL(15,2)        NOT NULL CONSTRAINT df_vouchers_min_order DEFAULT 0,
    is_emergency_comp     BIT                  NOT NULL CONSTRAINT df_vouchers_emerg DEFAULT 0, -- Đánh dấu Voucher 15% bồi thường nghỉ đột xuất
    usage_limit           INT                  NULL,     -- NULL = không giới hạn
    used_count            INT                  NOT NULL CONSTRAINT df_vouchers_used_count DEFAULT 0,
    start_at              DATETIME2(0)         NOT NULL,
    end_at                DATETIME2(0)         NOT NULL,
    is_active             BIT                  NOT NULL CONSTRAINT df_vouchers_active DEFAULT 1,
    row_version           INT                  NOT NULL CONSTRAINT df_vouchers_row_version DEFAULT 1,
    created_by_user_id    BIGINT               NOT NULL,
    created_at            DATETIME2(0)         NOT NULL CONSTRAINT df_vouchers_created_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_vouchers PRIMARY KEY (voucher_id),
    CONSTRAINT uq_vouchers_code UNIQUE (voucher_code),
    CONSTRAINT fk_vouchers_creator FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_vouchers_scope CHECK (voucher_scope IN (N'ALL', N'SERVICE', N'SHOP')),
    CONSTRAINT ck_vouchers_type CHECK (discount_type IN (N'PERCENTAGE', N'FIXED_AMOUNT')),
    CONSTRAINT ck_vouchers_value CHECK (
        discount_value > 0 AND (discount_type <> N'PERCENTAGE' OR discount_value <= 100)
    ),
    CONSTRAINT ck_vouchers_amounts CHECK (
        (max_discount_amount IS NULL OR max_discount_amount >= 0) AND min_order_amount >= 0
    ),
    CONSTRAINT ck_vouchers_dates CHECK (end_at > start_at),
    CONSTRAINT ck_vouchers_usage CHECK (
        used_count >= 0 AND (usage_limit IS NULL OR (usage_limit > 0 AND used_count <= usage_limit))
    )
);


-- [Tầng 4] 4. Ví Voucher cấp cho từng Khách hàng
CREATE TABLE dbo.user_vouchers (
    user_voucher_id BIGINT IDENTITY(1,1) NOT NULL,
    customer_id     BIGINT               NOT NULL,
    voucher_id      BIGINT               NOT NULL,
    voucher_status  NVARCHAR(20)         NOT NULL CONSTRAINT df_user_vouchers_status DEFAULT N'UNUSED',
    saved_at        DATETIME2(0)         NOT NULL CONSTRAINT df_user_vouchers_saved_at DEFAULT SYSDATETIME(),
    used_at         DATETIME2(0)         NULL,
    CONSTRAINT pk_user_vouchers PRIMARY KEY (user_voucher_id),
    CONSTRAINT fk_user_vouchers_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_user_vouchers_vouchers FOREIGN KEY (voucher_id) REFERENCES dbo.vouchers(voucher_id),
    CONSTRAINT ck_user_vouchers_status CHECK (voucher_status IN (N'UNUSED', N'USED', N'EXPIRED'))
);

CREATE INDEX ix_user_vouchers_customer ON dbo.user_vouchers(customer_id, voucher_status);


-- [Tầng 4] 2. Ca bổ sung khi quá đông & Khóa slot tạm (do QL tạo tay cho ngày/khung giờ cụ thể)
CREATE TABLE dbo.extra_shifts (
    extra_shift_id     BIGINT IDENTITY(1,1) NOT NULL,
    staff_user_id      BIGINT               NOT NULL,
    work_date          DATE                 NOT NULL,
    start_time         TIME(0)              NOT NULL,
    end_time           TIME(0)              NOT NULL,
    shift_kind         NVARCHAR(20)         NOT NULL CONSTRAINT df_extra_shifts_shift_kind DEFAULT N'EXTRA_SHIFT', -- EXTRA_SHIFT | TEMP_LOCK
    reason             NVARCHAR(500)        NOT NULL,
    created_by_user_id BIGINT               NOT NULL, -- QL tạo
    created_at         DATETIME2(0)         NOT NULL CONSTRAINT df_extra_shifts_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_extra_shifts PRIMARY KEY (extra_shift_id),
    CONSTRAINT fk_extra_shifts_staff FOREIGN KEY (staff_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_extra_shifts_creator FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_extra_shifts_time CHECK (end_time > start_time),
    CONSTRAINT ck_extra_shifts_kind CHECK (shift_kind IN (N'EXTRA_SHIFT', N'TEMP_LOCK'))
);

CREATE INDEX ix_extra_shifts_staff_date ON dbo.extra_shifts(staff_user_id, work_date);


-- [Tầng 4] 3. Đơn nghỉ phép nguyên ngày & Nghỉ đột xuất (BS, NVCS, LT — chặn QL/AD ở tầng nghiệp vụ)
CREATE TABLE dbo.leave_requests (
    leave_request_id            BIGINT IDENTITY(1,1) NOT NULL,
    staff_user_id               BIGINT               NOT NULL,
    staff_role                  NVARCHAR(10)         NOT NULL, -- BS | NVCS | LT
    leave_date                  DATE                 NOT NULL, -- Nghỉ nguyên ngày (chặn Chủ Nhật)
    leave_category              NVARCHAR(15)         NOT NULL, -- PLANNED | EMERGENCY
    leave_reason_group          NVARCHAR(20)         NOT NULL, -- ROTATIONAL | SICK | UNPAID | SICK_UNPAID | EMERGENCY
    reason_detail               NVARCHAR(500)        NOT NULL,
    is_over_quota_unpaid        BIT                  NOT NULL CONSTRAINT df_leave_over_quota DEFAULT 0, -- =1 nếu đột xuất vượt 4 ngày/tháng
    blocks_booking_slots        BIT                  NOT NULL CONSTRAINT df_leave_blocks_slots DEFAULT 1, -- =0 cho LT, =1 cho BS/NVCS
    leave_status                NVARCHAR(20)         NOT NULL CONSTRAINT df_leave_status DEFAULT N'PENDING',
    affected_appointments_count INT                  NOT NULL CONSTRAINT df_leave_affected_cnt DEFAULT 0,
    review_note                 NVARCHAR(500)        NULL,
    replacement_staff_note      NVARCHAR(255)        NULL, -- Người trực quầy thay thế khi LT nghỉ đột xuất
    created_by_user_id          BIGINT               NOT NULL, -- NV tự tạo hoặc QL tạo nghỉ đột xuất
    reviewed_by_user_id         BIGINT               NULL,
    reviewed_at                 DATETIME2(0)         NULL,
    row_version                 INT                  NOT NULL CONSTRAINT df_leave_row_version DEFAULT 1,
    created_at                  DATETIME2(0)         NOT NULL CONSTRAINT df_leave_created_at DEFAULT SYSDATETIME(),
    updated_at                  DATETIME2(0)         NOT NULL CONSTRAINT df_leave_updated_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_leave_requests PRIMARY KEY (leave_request_id),
    CONSTRAINT fk_leave_requests_staff FOREIGN KEY (staff_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_leave_requests_creator FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_leave_requests_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_leave_requests_role CHECK (staff_role IN (N'BS', N'NVCS', N'LT')),
    CONSTRAINT ck_leave_requests_category CHECK (leave_category IN (N'PLANNED', N'EMERGENCY')),
    CONSTRAINT ck_leave_requests_reason_group CHECK (leave_reason_group IN (N'ROTATIONAL', N'SICK', N'UNPAID', N'SICK_UNPAID', N'EMERGENCY')),
    CONSTRAINT ck_leave_requests_status CHECK (leave_status IN (N'PENDING', N'APPROVED', N'REJECTED', N'CANCELLED')),
    CONSTRAINT ck_leave_requests_lt_no_block CHECK (staff_role <> N'LT' OR blocks_booking_slots = 0),
    CONSTRAINT ck_leave_requests_over_quota CHECK (is_over_quota_unpaid = 0 OR leave_category = N'EMERGENCY'),
    CONSTRAINT ck_leave_requests_affected_cnt CHECK (affected_appointments_count >= 0)
);

CREATE UNIQUE INDEX ux_leave_requests_active_date
    ON dbo.leave_requests(staff_user_id, leave_date)
    WHERE leave_status IN (N'PENDING', N'APPROVED');

CREATE INDEX ix_leave_requests_date_category
    ON dbo.leave_requests(leave_date, leave_category, leave_status);


-- [Tầng 4] 13. Đơn nhập hàng Nhà cung cấp (Thanh tiến trình 5 mốc: QL <-> SUP)
CREATE TABLE dbo.purchase_orders (
    po_id                         BIGINT IDENTITY(1,1) NOT NULL,
    po_code                       NVARCHAR(30)         NOT NULL, -- VD: PO-20261122-0001
    supplier_id                   BIGINT               NOT NULL,
    created_by_ql_id              BIGINT               NOT NULL,
    po_status                     NVARCHAR(25)         NOT NULL CONSTRAINT df_purchase_orders_status DEFAULT N'DRAFT',
    expected_delivery_date        DATE                 NULL,
    total_amount                  DECIMAL(15,2)        NOT NULL CONSTRAINT df_purchase_orders_total DEFAULT 0,
    supplier_has_adjustment       BIT                  NOT NULL CONSTRAINT df_po_supplier_adj DEFAULT 0,
    supplier_note                 NVARCHAR(1000)       NULL,
    ql_accepted_adjustment_by     BIGINT               NULL,     -- Bắt buộc QL chấp nhận nếu NCC chỉnh SL
    ql_accepted_adjustment_at     DATETIME2(0)         NULL,
    sent_at                       DATETIME2(0)         NULL,     -- Mốc 1
    supplier_responded_at         DATETIME2(0)         NULL,     -- Mốc 2
    shipped_at                    DATETIME2(0)         NULL,     -- Mốc 3 [SUP]
    received_at                   DATETIME2(0)         NULL,     -- Mốc 4 [QL]
    stocked_at                    DATETIME2(0)         NULL,     -- Mốc 5 [QL]
    short_delivery_resolution     NVARCHAR(25)         NULL,     -- WAIT_REMAINING | CLOSED_SHORT
    notes                         NVARCHAR(1000)       NULL,
    row_version                   INT                  NOT NULL CONSTRAINT df_po_row_version DEFAULT 1,
    created_at                    DATETIME2(0)         NOT NULL CONSTRAINT df_po_created_at DEFAULT SYSDATETIME(),
    updated_at                    DATETIME2(0)         NOT NULL CONSTRAINT df_po_updated_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_purchase_orders PRIMARY KEY (po_id),
    CONSTRAINT uq_purchase_orders_code UNIQUE (po_code),
    CONSTRAINT fk_po_suppliers FOREIGN KEY (supplier_id) REFERENCES dbo.suppliers(supplier_id),
    CONSTRAINT fk_po_creator FOREIGN KEY (created_by_ql_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_po_ql_accept FOREIGN KEY (ql_accepted_adjustment_by) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_po_status CHECK (
        po_status IN (
            N'DRAFT', N'SENT', N'SUPPLIER_CONFIRMED', N'SUPPLIER_ADJUSTED', N'SUPPLIER_REJECTED',
            N'SHIPPING', N'RECEIVED', N'PARTIALLY_STOCKED', N'STOCKED', N'CLOSED_SHORT', N'CANCELLED'
        )
    ),
    CONSTRAINT ck_po_total CHECK (total_amount >= 0),
    CONSTRAINT ck_po_short_resolution CHECK (
        short_delivery_resolution IS NULL OR short_delivery_resolution IN (N'WAIT_REMAINING', N'CLOSED_SHORT')
    )
);

CREATE INDEX ix_purchase_orders_supplier_status ON dbo.purchase_orders(supplier_id, po_status, created_at DESC);


-- [Tầng 4] 1. Phiên hội thoại AI Chat của Khách hàng
CREATE TABLE dbo.ai_conversations (
    conversation_id BIGINT IDENTITY(1,1) NOT NULL,
    customer_id     BIGINT               NOT NULL,
    pet_id          BIGINT               NULL,
    title           NVARCHAR(200)        NULL,
    started_at      DATETIME2(0)         NOT NULL CONSTRAINT df_ai_conversations_started_at DEFAULT SYSDATETIME(),
    updated_at      DATETIME2(0)         NOT NULL CONSTRAINT df_ai_conversations_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_ai_conversations PRIMARY KEY (conversation_id),
    CONSTRAINT fk_ai_conversations_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_ai_conversations_pets FOREIGN KEY (pet_id) REFERENCES dbo.pets(pet_id)
);

CREATE INDEX ix_ai_conversations_customer ON dbo.ai_conversations(customer_id, updated_at DESC);



-- ======================== TANG 5 (5 bang) ========================

-- [Tầng 5] 5. Bảng Lịch hẹn chính (Online & POS dùng chung 1 bộ máy, tách 2 trường trạng thái)
CREATE TABLE dbo.appointments (
    appointment_id            BIGINT IDENTITY(1,1) NOT NULL,
    appointment_code          NVARCHAR(30)         NOT NULL, -- VD: APT-20261122-0001
    customer_id               BIGINT               NOT NULL,
    pet_id                    BIGINT               NOT NULL, -- 1 thú cưng / lịch hẹn

    -- Kênh & chế độ đặt lịch
    booking_channel           NVARCHAR(15)         NOT NULL, -- ONLINE | COUNTER
    counter_mode              NVARCHAR(20)         NOT NULL CONSTRAINT df_appointments_counter_mode DEFAULT N'NONE',
    created_by_user_id        BIGINT               NOT NULL, -- KH hoặc LT

    -- Thời gian hẹn (khóa gọn 1 buổi, cấm tràn 12:00-13:00 và quá 17:00)
    scheduled_date            DATE                 NOT NULL, -- Ngày địa phương UTC+7
    start_time                TIME(0)              NOT NULL,
    end_time                  TIME(0)              NOT NULL,
    scheduled_at              DATETIME2(0)         NOT NULL,
    end_at                    DATETIME2(0)         NOT NULL,
    total_duration_minutes    INT                  NOT NULL,
    hold_expires_at           DATETIME2(0)         NULL,     -- +10 phút cho Online trả trước

    -- 2 trường trạng thái tách biệt độc lập (Checklist 3.2 v1.5)
    appointment_status        NVARCHAR(25)         NOT NULL,
    payment_timing            NVARCHAR(15)         NOT NULL, -- PREPAID | POSTPAID
    payment_status            NVARCHAR(20)         NOT NULL CONSTRAINT df_appointments_payment_status DEFAULT N'UNPAID',

    -- Check-in, Dời trễ +30p (tối đa 1 lần/đơn) & Hoàn tác Không đến (chỉ LT)
    checked_in_at             DATETIME2(0)         NULL,
    checked_in_by_user_id     BIGINT               NULL,
    delayed_30m_count         INT                  NOT NULL CONSTRAINT df_appointments_delayed_count DEFAULT 0,
    delayed_30m_at            DATETIME2(0)         NULL,
    delayed_30m_by_user_id    BIGINT               NULL,
    reschedule_count          INT                  NOT NULL CONSTRAINT df_appointments_reschedule_count DEFAULT 0,
    no_show_marked_at         DATETIME2(0)         NULL,
    no_show_reverted_at       DATETIME2(0)         NULL,
    no_show_reverted_by       BIGINT               NULL,
    no_show_revert_reason     NVARCHAR(500)        NULL,

    -- Cân thực tế tại quầy LT (cho dịch vụ chăm sóc theo cân; không ghi đè khóa y tế BS)
    booked_weight_kg          DECIMAL(6,2)         NULL,
    counter_actual_weight_kg  DECIMAL(6,2)         NULL,
    counter_weighed_by        BIGINT               NULL,
    counter_weighed_at        DATETIME2(0)         NULL,

    -- Tài chính chụp lúc đặt & điều chỉnh phát sinh
    subtotal_amount           DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_subtotal DEFAULT 0,
    preferred_surcharge_total DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_surcharge DEFAULT 0,
    voucher_id                BIGINT               NULL,
    user_voucher_id           BIGINT               NULL,
    voucher_discount_amount   DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_voucher_disc DEFAULT 0,
    emergency_discount_amount DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_emerg_disc DEFAULT 0,
    weight_adjustment_delta   DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_weight_delta DEFAULT 0, -- Có thể âm/dương
    final_total_amount        DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_final_total DEFAULT 0,
    paid_amount               DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_paid DEFAULT 0,
    cancellation_fee          DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_cancel_fee DEFAULT 0,
    refunded_amount           DECIMAL(15,2)        NOT NULL CONSTRAINT df_appointments_refunded DEFAULT 0,

    -- Thông tin hủy lịch
    cancelled_at              DATETIME2(0)         NULL,
    cancelled_by_user_id      BIGINT               NULL,
    cancel_source             NVARCHAR(35)         NULL,
    cancel_reason             NVARCHAR(500)        NULL,

    customer_note             NVARCHAR(1000)       NULL,
    internal_note             NVARCHAR(1000)       NULL,
    row_version               INT                  NOT NULL CONSTRAINT df_appointments_row_version DEFAULT 1,
    created_at                DATETIME2(0)         NOT NULL CONSTRAINT df_appointments_created_at DEFAULT SYSDATETIME(),
    updated_at                DATETIME2(0)         NOT NULL CONSTRAINT df_appointments_updated_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_appointments PRIMARY KEY (appointment_id),
    CONSTRAINT uq_appointments_code UNIQUE (appointment_code),
    CONSTRAINT fk_appointments_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_appointments_pets FOREIGN KEY (pet_id) REFERENCES dbo.pets(pet_id),
    CONSTRAINT fk_appointments_created_by FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_appointments_checked_in_by FOREIGN KEY (checked_in_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_appointments_delayed_by FOREIGN KEY (delayed_30m_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_appointments_reverted_by FOREIGN KEY (no_show_reverted_by) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_appointments_weighed_by FOREIGN KEY (counter_weighed_by) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_appointments_vouchers FOREIGN KEY (voucher_id) REFERENCES dbo.vouchers(voucher_id),
    CONSTRAINT fk_appointments_user_vouchers FOREIGN KEY (user_voucher_id) REFERENCES dbo.user_vouchers(user_voucher_id),
    CONSTRAINT fk_appointments_cancelled_by FOREIGN KEY (cancelled_by_user_id) REFERENCES dbo.users(user_id),

    CONSTRAINT ck_appointments_channel CHECK (booking_channel IN (N'ONLINE', N'COUNTER')),
    CONSTRAINT ck_appointments_counter_mode CHECK (
        (booking_channel = N'ONLINE' AND counter_mode = N'NONE')
        OR (booking_channel = N'COUNTER' AND counter_mode IN (N'WALK_IN_NOW', N'SCHEDULED'))
    ),
    CONSTRAINT ck_appointments_status CHECK (
        appointment_status IN (
            N'HOLDING', N'CONFIRMED', N'CHECKED_IN', N'IN_PROGRESS', N'COMPLETED',
            N'HOLD_EXPIRED', N'CANCELLED', N'NO_SHOW', N'NEEDS_REASSIGNMENT'
        )
    ),
    CONSTRAINT ck_appointments_payment_timing CHECK (payment_timing IN (N'PREPAID', N'POSTPAID')),
    CONSTRAINT ck_appointments_payment_status CHECK (
        payment_status IN (N'UNPAID', N'PAID', N'PARTIAL_FEE', N'REFUNDED')
    ),
    CONSTRAINT ck_appointments_working_hours CHECK (
        start_time >= '08:00:00' AND end_time <= '17:00:00' AND end_time > start_time
        AND NOT (start_time < '13:00:00' AND end_time > '12:00:00')
    ),
    CONSTRAINT ck_appointments_time_order CHECK (end_at > scheduled_at AND total_duration_minutes > 0),
    CONSTRAINT ck_appointments_delayed_max_1 CHECK (delayed_30m_count BETWEEN 0 AND 1),
    CONSTRAINT ck_appointments_walkin_no_noshow CHECK (
        NOT (counter_mode = N'WALK_IN_NOW' AND appointment_status = N'NO_SHOW')
    ),
    CONSTRAINT ck_appointments_weights CHECK (
        (booked_weight_kg IS NULL OR booked_weight_kg > 0)
        AND (counter_actual_weight_kg IS NULL OR counter_actual_weight_kg > 0)
    ),
    CONSTRAINT ck_appointments_money CHECK (
        subtotal_amount >= 0 AND preferred_surcharge_total >= 0 AND voucher_discount_amount >= 0
        AND emergency_discount_amount >= 0 AND final_total_amount >= 0 AND paid_amount >= 0
        AND cancellation_fee >= 0 AND refunded_amount >= 0
    ),
    CONSTRAINT ck_appointments_cancel_source CHECK (
        cancel_source IS NULL OR cancel_source IN (
            N'CUSTOMER', N'COUNTER_LT', N'PET_HIDDEN', N'PRICE_REJECTED_AT_COUNTER',
            N'EMERGENCY_LEAVE', N'SYSTEM_EXPIRED'
        )
    )
);

CREATE INDEX ix_appointments_customer_date ON dbo.appointments(customer_id, scheduled_at DESC);

CREATE INDEX ix_appointments_pet_status ON dbo.appointments(pet_id, appointment_status, scheduled_at);

CREATE INDEX ix_appointments_date_status ON dbo.appointments(scheduled_date, appointment_status, start_time);

CREATE INDEX ix_appointments_hold_expiry
    ON dbo.appointments(hold_expires_at)
    WHERE appointment_status = N'HOLDING' AND hold_expires_at IS NOT NULL;

CREATE INDEX ix_appointments_noshow_scan
    ON dbo.appointments(scheduled_at, counter_mode)
    WHERE appointment_status = N'CONFIRMED';


-- [Tầng 5] 14. Chi tiết dòng sản phẩm Đơn nhập PO (tách SL đạt chuẩn & SL hàng lỗi)
CREATE TABLE dbo.purchase_order_items (
    po_item_id                  BIGINT IDENTITY(1,1) NOT NULL,
    po_id                       BIGINT               NOT NULL,
    product_id                  BIGINT               NOT NULL,
    ordered_quantity            INT                  NOT NULL,
    supplier_confirmed_quantity INT                  NULL, -- SL NCC xác nhận/chỉnh sửa
    received_good_quantity      INT                  NOT NULL CONSTRAINT df_po_items_good_qty DEFAULT 0,      -- Cộng IMPORT (+)
    received_defective_quantity INT                  NOT NULL CONSTRAINT df_po_items_defective_qty DEFAULT 0, -- Ghi DEFECTIVE_RETURN (0 tồn bán)
    unit_cost                   DECIMAL(15,2)        NOT NULL,
    line_total                  DECIMAL(15,2)        NOT NULL,
    item_note                   NVARCHAR(500)        NULL,
    CONSTRAINT pk_purchase_order_items PRIMARY KEY (po_item_id),
    CONSTRAINT fk_po_items_po FOREIGN KEY (po_id) REFERENCES dbo.purchase_orders(po_id),
    CONSTRAINT fk_po_items_products FOREIGN KEY (product_id) REFERENCES dbo.products(product_id),
    CONSTRAINT uq_po_items_po_product UNIQUE (po_id, product_id),
    CONSTRAINT ck_po_items_quantities CHECK (
        ordered_quantity > 0
        AND (supplier_confirmed_quantity IS NULL OR supplier_confirmed_quantity >= 0)
        AND received_good_quantity >= 0
        AND received_defective_quantity >= 0
    ),
    CONSTRAINT ck_po_items_cost CHECK (unit_cost >= 0 AND line_total >= 0)
);


-- [Tầng 5] 15. Lịch sử chuyển mốc trạng thái PO (truy vết QL & SUP)
CREATE TABLE dbo.purchase_order_status_history (
    po_history_id      BIGINT IDENTITY(1,1) NOT NULL,
    po_id              BIGINT               NOT NULL,
    old_status         NVARCHAR(25)         NULL,
    new_status         NVARCHAR(25)         NOT NULL,
    changed_by_user_id BIGINT               NOT NULL,
    change_note        NVARCHAR(1000)       NULL,
    changed_at         DATETIME2(0)         NOT NULL CONSTRAINT df_po_history_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_purchase_order_status_history PRIMARY KEY (po_history_id),
    CONSTRAINT fk_po_history_po FOREIGN KEY (po_id) REFERENCES dbo.purchase_orders(po_id),
    CONSTRAINT fk_po_history_actor FOREIGN KEY (changed_by_user_id) REFERENCES dbo.users(user_id)
);

CREATE INDEX ix_po_status_history_po ON dbo.purchase_order_status_history(po_id, changed_at DESC);


-- [Tầng 5] 11. 3 Loại Đề xuất Kho của Bác sĩ lên Quản lý (BS không tự xóa sản phẩm)
CREATE TABLE dbo.warehouse_proposals (
    proposal_id           BIGINT IDENTITY(1,1) NOT NULL,
    proposal_code         NVARCHAR(30)         NOT NULL, -- VD: PRP-20261122-0001
    proposal_type         NVARCHAR(20)         NOT NULL, -- RESTOCK | NEW_DRUG | DISCONTINUE
    product_id            BIGINT               NULL,     -- NULL khi NEW_DRUG chưa tạo SKU
    proposed_product_name NVARCHAR(250)        NULL,     -- Dùng cho NEW_DRUG
    proposed_unit_name    NVARCHAR(50)         NULL,
    proposed_quantity     INT                  NULL,     -- Gợi ý SL bổ sung
    suggested_supplier_id BIGINT               NULL,
    reason                NVARCHAR(1000)       NOT NULL,
    proposal_status       NVARCHAR(20)         NOT NULL CONSTRAINT df_warehouse_proposals_status DEFAULT N'PENDING',
    proposed_by_doctor_id BIGINT               NOT NULL,
    reviewed_by_ql_id     BIGINT               NULL,
    reviewed_at           DATETIME2(0)         NULL,
    review_note           NVARCHAR(1000)       NULL,
    linked_po_id          BIGINT               NULL,     -- Nút 1-click "Tạo PO NCC" sau khi QL duyệt
    created_at            DATETIME2(0)         NOT NULL CONSTRAINT df_warehouse_proposals_created_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_warehouse_proposals PRIMARY KEY (proposal_id),
    CONSTRAINT uq_warehouse_proposals_code UNIQUE (proposal_code),
    CONSTRAINT fk_proposals_products FOREIGN KEY (product_id) REFERENCES dbo.products(product_id),
    CONSTRAINT fk_proposals_suppliers FOREIGN KEY (suggested_supplier_id) REFERENCES dbo.suppliers(supplier_id),
    CONSTRAINT fk_proposals_doctor FOREIGN KEY (proposed_by_doctor_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_proposals_ql FOREIGN KEY (reviewed_by_ql_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_proposals_po FOREIGN KEY (linked_po_id) REFERENCES dbo.purchase_orders(po_id),
    CONSTRAINT ck_proposals_type CHECK (proposal_type IN (N'RESTOCK', N'NEW_DRUG', N'DISCONTINUE')),
    CONSTRAINT ck_proposals_status CHECK (proposal_status IN (N'PENDING', N'APPROVED', N'REJECTED')),
    CONSTRAINT ck_proposals_target CHECK (
        (proposal_type = N'NEW_DRUG' AND proposed_product_name IS NOT NULL)
        OR (proposal_type IN (N'RESTOCK', N'DISCONTINUE') AND product_id IS NOT NULL)
    ),
    CONSTRAINT ck_proposals_qty CHECK (proposed_quantity IS NULL OR proposed_quantity > 0)
);

CREATE INDEX ix_warehouse_proposals_status ON dbo.warehouse_proposals(proposal_status, created_at DESC);


-- [Tầng 5] 2. Tin nhắn hội thoại AI Chat
CREATE TABLE dbo.ai_messages (
    message_id      BIGINT IDENTITY(1,1) NOT NULL,
    conversation_id BIGINT               NOT NULL,
    sender_role     NVARCHAR(20)         NOT NULL, -- CUSTOMER | ASSISTANT
    content         NVARCHAR(MAX)        NOT NULL,
    created_at      DATETIME2(0)         NOT NULL CONSTRAINT df_ai_messages_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_ai_messages PRIMARY KEY (message_id),
    CONSTRAINT fk_ai_messages_conversations FOREIGN KEY (conversation_id) REFERENCES dbo.ai_conversations(conversation_id),
    CONSTRAINT ck_ai_messages_role CHECK (sender_role IN (N'CUSTOMER', N'ASSISTANT'))
);

CREATE INDEX ix_ai_messages_conv ON dbo.ai_messages(conversation_id, created_at ASC);



-- ======================== TANG 6 (8 bang) ========================

-- [Tầng 6] 6. Chi tiết từng dòng dịch vụ nối tiếp trong lịch hẹn (chọn đích danh +10%, tiến độ & idempotency)
CREATE TABLE dbo.appointment_items (
    appointment_item_id          BIGINT IDENTITY(1,1) NOT NULL,
    appointment_id               BIGINT               NOT NULL,
    service_id                   INT                  NOT NULL,
    sequence_order               TINYINT              NOT NULL,
    assigned_staff_user_id       BIGINT               NOT NULL, -- BS hoặc NVCS

    -- Chọn đích danh (+10%) & Bồi thường nghỉ đột xuất PA1
    is_preferred_staff           BIT                  NOT NULL CONSTRAINT df_apt_items_preferred DEFAULT 0,
    preferred_staff_surcharge    DECIMAL(15,2)        NOT NULL CONSTRAINT df_apt_items_surcharge DEFAULT 0,
    is_preferred_surcharge_waived BIT                 NOT NULL CONSTRAINT df_apt_items_surcharge_waived DEFAULT 0,
    emergency_discount_amount    DECIMAL(15,2)        NOT NULL CONSTRAINT df_apt_items_emerg_disc DEFAULT 0,

    -- Giá chụp lúc đặt & điều chỉnh theo cân thực tế tại quầy
    booked_weight_tier_id        INT                  NULL,
    base_price_snapshot          DECIMAL(15,2)        NOT NULL,
    adjusted_weight_tier_id      INT                  NULL,
    adjusted_base_price          DECIMAL(15,2)        NULL,
    line_final_amount            DECIMAL(15,2)        NOT NULL,

    -- Khung giờ nối tiếp trong buổi & tiến độ thực hiện
    item_start_time              TIME(0)              NOT NULL,
    item_end_time                TIME(0)              NOT NULL,
    duration_minutes             INT                  NOT NULL,
    item_status                  NVARCHAR(20)         NOT NULL CONSTRAINT df_apt_items_status DEFAULT N'WAITING',
    care_step_stage              TINYINT              NULL,     -- 1..4 cho dịch vụ CARE (NVCS)
    started_at                   DATETIME2(0)         NULL,
    completed_at                 DATETIME2(0)         NULL,
    completion_idempotency_key   NVARCHAR(120)        NULL,     -- Chống hoàn thành trùng ca & xuất kho trùng
    cancelled_reason             NVARCHAR(300)        NULL,     -- VD: Khách từ chối giá cân mới cho riêng dòng này
    staff_notes                  NVARCHAR(1000)       NULL,

    CONSTRAINT pk_appointment_items PRIMARY KEY (appointment_item_id),
    CONSTRAINT uq_appointment_items_seq UNIQUE (appointment_id, sequence_order),
    CONSTRAINT fk_apt_items_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_apt_items_services FOREIGN KEY (service_id) REFERENCES dbo.services(service_id),
    CONSTRAINT fk_apt_items_staff FOREIGN KEY (assigned_staff_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_apt_items_booked_tier FOREIGN KEY (booked_weight_tier_id) REFERENCES dbo.weight_tiers(weight_tier_id),
    CONSTRAINT fk_apt_items_adjusted_tier FOREIGN KEY (adjusted_weight_tier_id) REFERENCES dbo.weight_tiers(weight_tier_id),

    CONSTRAINT ck_apt_items_time CHECK (
        item_start_time >= '08:00:00' AND item_end_time <= '17:00:00' AND item_end_time > item_start_time
        AND NOT (item_start_time < '13:00:00' AND item_end_time > '12:00:00')
    ),
    CONSTRAINT ck_apt_items_duration CHECK (duration_minutes > 0),
    CONSTRAINT ck_apt_items_status CHECK (item_status IN (N'WAITING', N'IN_PROGRESS', N'COMPLETED', N'CANCELLED')),
    CONSTRAINT ck_apt_items_care_stage CHECK (care_step_stage IS NULL OR care_step_stage BETWEEN 1 AND 4),
    CONSTRAINT ck_apt_items_money CHECK (
        base_price_snapshot >= 0 AND preferred_staff_surcharge >= 0 AND emergency_discount_amount >= 0
        AND (adjusted_base_price IS NULL OR adjusted_base_price >= 0) AND line_final_amount >= 0
    ),
    CONSTRAINT ck_apt_items_preferred_surcharge CHECK (
        is_preferred_staff = 1 OR preferred_staff_surcharge = 0
    )
);

CREATE INDEX ix_apt_items_staff_schedule ON dbo.appointment_items(assigned_staff_user_id, item_status);

CREATE UNIQUE INDEX ux_apt_items_completion_idempotency
    ON dbo.appointment_items(completion_idempotency_key)
    WHERE completion_idempotency_key IS NOT NULL;


-- [Tầng 6] 7. Nhật ký tiến trình 4 bước chăm sóc của NVCS
CREATE TABLE dbo.appointment_care_step_logs (
    care_step_log_id    BIGINT IDENTITY(1,1) NOT NULL,
    appointment_item_id BIGINT               NOT NULL,
    step_stage          TINYINT              NOT NULL, -- 1: Tiếp nhận | 2: Đang làm | 3: Hoàn thiện | 4: Bàn giao
    step_label          NVARCHAR(100)        NOT NULL,
    pet_condition_note  NVARCHAR(1000)       NULL,     -- Tình trạng lông, da, tai/móng, tâm lý bé
    recorded_by_user_id BIGINT               NOT NULL,
    recorded_at         DATETIME2(0)         NOT NULL CONSTRAINT df_care_step_logs_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_appointment_care_step_logs PRIMARY KEY (care_step_log_id),
    CONSTRAINT fk_care_step_logs_item FOREIGN KEY (appointment_item_id) REFERENCES dbo.appointment_items(appointment_item_id),
    CONSTRAINT fk_care_step_logs_staff FOREIGN KEY (recorded_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_care_step_logs_stage CHECK (step_stage BETWEEN 1 AND 4)
);

CREATE INDEX ix_care_step_logs_item ON dbo.appointment_care_step_logs(appointment_item_id, step_stage);


-- [Tầng 6] 16. Sổ theo dõi Vi phạm của Khách hàng (phục vụ Khóa/Mở quyền Trả sau & Hoàn tác No-show)
-- (Lưu ý: Tạo ở Tầng 6 sau khi đã có bảng dbo.appointments)
CREATE TABLE dbo.customer_violations (
    violation_id        BIGINT IDENTITY(1,1) NOT NULL,
    customer_id         BIGINT               NOT NULL,
    appointment_id      BIGINT               NOT NULL,
    violation_type      NVARCHAR(30)         NOT NULL, -- LATE_CANCEL_POSTPAID | NO_SHOW
    occurred_at         DATETIME2(0)         NOT NULL CONSTRAINT df_customer_violations_occurred_at DEFAULT SYSDATETIME(),
    is_reverted         BIT                  NOT NULL CONSTRAINT df_customer_violations_reverted DEFAULT 0,
    reverted_by_user_id BIGINT               NULL,
    reverted_at         DATETIME2(0)         NULL,
    revert_reason       NVARCHAR(500)        NULL,
    CONSTRAINT pk_customer_violations PRIMARY KEY (violation_id),
    CONSTRAINT fk_violations_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_violations_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_violations_reverted_by FOREIGN KEY (reverted_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_violations_type CHECK (violation_type IN (N'LATE_CANCEL_POSTPAID', N'NO_SHOW')),
    CONSTRAINT ck_violations_revert_consistency CHECK (
        (is_reverted = 0 AND reverted_by_user_id IS NULL AND reverted_at IS NULL)
        OR (is_reverted = 1 AND reverted_by_user_id IS NOT NULL AND reverted_at IS NOT NULL AND revert_reason IS NOT NULL)
    )
);

CREATE UNIQUE INDEX ux_violations_active_per_appointment
    ON dbo.customer_violations(appointment_id)
    WHERE is_reverted = 0;

CREATE INDEX ix_violations_customer_window
    ON dbo.customer_violations(customer_id, occurred_at DESC)
    WHERE is_reverted = 0;


-- [Tầng 6] 5. Lịch sử Cân nặng thú cưng (Phân tách cân y tế BS và cân thực tế tại quầy LT)
CREATE TABLE dbo.pet_weight_logs (
    weight_log_id      BIGINT IDENTITY(1,1) NOT NULL,
    pet_id             BIGINT               NOT NULL,
    appointment_id     BIGINT               NULL,     -- Có giá trị khi cân qua SOAP hoặc cân tại quầy LT
    weight_kg          DECIMAL(6,2)         NOT NULL,
    measurement_source NVARCHAR(30)         NOT NULL,
    recorded_by_user_id BIGINT              NOT NULL,
    recorded_by_role   NVARCHAR(10)         NOT NULL,
    note               NVARCHAR(500)        NULL,
    recorded_at        DATETIME2(0)         NOT NULL CONSTRAINT df_pet_weight_logs_recorded_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_pet_weight_logs PRIMARY KEY (weight_log_id),
    CONSTRAINT fk_weight_logs_pets FOREIGN KEY (pet_id) REFERENCES dbo.pets(pet_id),
    CONSTRAINT fk_weight_logs_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_weight_logs_users FOREIGN KEY (recorded_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_weight_logs_weight CHECK (weight_kg > 0),
    CONSTRAINT ck_weight_logs_source CHECK (
        measurement_source IN (N'INITIAL_DECLARED', N'DOCTOR_UPDATE', N'SOAP_EXAM', N'COUNTER_WEIGHING')
    )
);

CREATE INDEX ix_pet_weight_logs_pet ON dbo.pet_weight_logs(pet_id, recorded_at DESC);


-- [Tầng 6] 6. Phiếu khám lâm sàng SOAP (Tự sinh Sổ sức khỏe & Lưu ý y khoa cho NVCS)
CREATE TABLE dbo.medical_records (
    medical_record_id   BIGINT IDENTITY(1,1) NOT NULL,
    record_code         NVARCHAR(30)         NOT NULL, -- VD: EMR-20261122-0001
    pet_id              BIGINT               NOT NULL,
    appointment_id      BIGINT               NOT NULL, -- Gắn 1-1 với lịch hẹn khám
    doctor_user_id      BIGINT               NOT NULL,
    visit_date          DATE                 NOT NULL, -- Ngày địa phương UTC+7 (tránh lệch 00:00–06:59)

    -- Khám thực thể & 4 phần SOAP
    actual_weight_kg    DECIMAL(6,2)         NULL,
    temperature_c       DECIMAL(4,1)         NULL,
    subjective_symptoms NVARCHAR(MAX)        NULL,     -- S: Triệu chứng khách khai
    objective_findings  NVARCHAR(MAX)        NULL,     -- O: Khám lâm sàng
    assessment_diagnosis NVARCHAR(MAX)       NOT NULL, -- A: Chẩn đoán
    severity_level      NVARCHAR(10)         NOT NULL CONSTRAINT df_medical_records_severity DEFAULT N'MILD',
    plan_treatment      NVARCHAR(MAX)        NULL,     -- P: Phác đồ điều trị
    doctor_advice       NVARCHAR(MAX)        NULL,     -- Lời dặn khách hàng
    care_notes_for_staff NVARCHAR(1000)      NULL,     -- Hiển thị tại khung "Lưu ý Y khoa từ BS" cho NVCS
    follow_up_date      DATE                 NULL,

    created_at          DATETIME2(0)         NOT NULL CONSTRAINT df_medical_records_created_at DEFAULT SYSDATETIME(),
    updated_at          DATETIME2(0)         NOT NULL CONSTRAINT df_medical_records_updated_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_medical_records PRIMARY KEY (medical_record_id),
    CONSTRAINT uq_medical_records_code UNIQUE (record_code),
    CONSTRAINT uq_medical_records_appointment UNIQUE (appointment_id),
    CONSTRAINT fk_medical_records_pets FOREIGN KEY (pet_id) REFERENCES dbo.pets(pet_id),
    CONSTRAINT fk_medical_records_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_medical_records_doctor FOREIGN KEY (doctor_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_medical_records_weight CHECK (actual_weight_kg IS NULL OR actual_weight_kg > 0),
    CONSTRAINT ck_medical_records_temp CHECK (temperature_c IS NULL OR temperature_c BETWEEN 30.0 AND 45.0),
    CONSTRAINT ck_medical_records_severity CHECK (severity_level IN (N'MILD', N'SEVERE'))
);

CREATE INDEX ix_medical_records_pet_date ON dbo.medical_records(pet_id, visit_date DESC);


-- [Tầng 6] 7. Lịch tiêm phòng, tẩy giun & tái khám (Sinh từ SOAP / Sổ sức khỏe)
CREATE TABLE dbo.pet_health_schedules (
    health_schedule_id BIGINT IDENTITY(1,1) NOT NULL,
    pet_id             BIGINT               NOT NULL,
    medical_record_id  BIGINT               NULL,
    schedule_type      NVARCHAR(20)         NOT NULL, -- VACCINATION | DEWORMING | FOLLOW_UP
    title              NVARCHAR(200)        NOT NULL,
    performed_date     DATE                 NULL,
    next_due_date      DATE                 NULL,
    reminder_status    NVARCHAR(20)         NOT NULL CONSTRAINT df_health_schedules_status DEFAULT N'PENDING',
    notes              NVARCHAR(1000)       NULL,
    created_by_user_id BIGINT               NOT NULL,
    created_at         DATETIME2(0)         NOT NULL CONSTRAINT df_health_schedules_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_pet_health_schedules PRIMARY KEY (health_schedule_id),
    CONSTRAINT fk_health_schedules_pets FOREIGN KEY (pet_id) REFERENCES dbo.pets(pet_id),
    CONSTRAINT fk_health_schedules_emr FOREIGN KEY (medical_record_id) REFERENCES dbo.medical_records(medical_record_id),
    CONSTRAINT fk_health_schedules_creator FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_health_schedules_type CHECK (schedule_type IN (N'VACCINATION', N'DEWORMING', N'FOLLOW_UP')),
    CONSTRAINT ck_health_schedules_status CHECK (reminder_status IN (N'PENDING', N'SENT', N'COMPLETED', N'CANCELLED'))
);

CREATE INDEX ix_pet_health_schedules_due ON dbo.pet_health_schedules(pet_id, next_due_date);


-- [Tầng 6] 4. Bảng điều phối ca ảnh hưởng do Nghỉ đột xuất (tự chuyển / PA1 / PA2 / Hủy hoàn 100%)
CREATE TABLE dbo.emergency_leave_reassignments (
    reassignment_id         BIGINT IDENTITY(1,1) NOT NULL,
    leave_request_id        BIGINT               NOT NULL,
    appointment_id          BIGINT               NOT NULL,
    appointment_item_id     BIGINT               NOT NULL,
    original_staff_user_id  BIGINT               NOT NULL,
    is_preferred_staff      BIT                  NOT NULL,
    resolution_option       NVARCHAR(35)         NOT NULL CONSTRAINT df_emerg_reassign_option DEFAULT N'PENDING_DECISION',
    replacement_staff_id    BIGINT               NULL,
    compensation_voucher_id BIGINT               NULL,     -- Voucher 15% (PA2 / dời lịch)
    waived_surcharge_amount DECIMAL(15,2)        NOT NULL CONSTRAINT df_emerg_waived_surcharge DEFAULT 0, -- Hoàn/hủy +10% (PA1)
    extra_discount_amount   DECIMAL(15,2)        NOT NULL CONSTRAINT df_emerg_extra_disc DEFAULT 0,       -- Giảm thêm 15% (PA1)
    customer_deadline_at    DATETIME2(0)         NULL,     -- Mốc 24h chờ phản hồi trước khi áp mặc định
    handled_by_user_id      BIGINT               NULL,
    handled_at              DATETIME2(0)         NULL,
    notes                   NVARCHAR(1000)       NULL,
    created_at              DATETIME2(0)         NOT NULL CONSTRAINT df_emerg_reassign_created_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_emergency_leave_reassignments PRIMARY KEY (reassignment_id),
    CONSTRAINT fk_emerg_reassign_leave FOREIGN KEY (leave_request_id) REFERENCES dbo.leave_requests(leave_request_id),
    CONSTRAINT fk_emerg_reassign_apt FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_emerg_reassign_item FOREIGN KEY (appointment_item_id) REFERENCES dbo.appointment_items(appointment_item_id),
    CONSTRAINT fk_emerg_reassign_orig_staff FOREIGN KEY (original_staff_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_emerg_reassign_new_staff FOREIGN KEY (replacement_staff_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_emerg_reassign_voucher FOREIGN KEY (compensation_voucher_id) REFERENCES dbo.vouchers(voucher_id),
    CONSTRAINT fk_emerg_reassign_handler FOREIGN KEY (handled_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_emerg_reassign_option CHECK (
        resolution_option IN (
            N'PENDING_DECISION', N'AUTO_REASSIGNED', N'PA1_REPLACE_STAFF',
            N'PA2_RESCHEDULE_VOUCHER', N'CANCELLED_FULL_REFUND'
        )
    ),
    CONSTRAINT ck_emerg_reassign_amounts CHECK (waived_surcharge_amount >= 0 AND extra_discount_amount >= 0)
);

CREATE INDEX ix_emerg_reassign_leave ON dbo.emergency_leave_reassignments(leave_request_id, resolution_option);


-- [Tầng 6] 10. Đánh giá Dịch vụ & Báo cáo đánh giá vi phạm gửi QL
CREATE TABLE dbo.service_reviews (
    review_id            BIGINT IDENTITY(1,1) NOT NULL,
    appointment_id       BIGINT               NOT NULL,
    customer_id          BIGINT               NOT NULL,
    staff_user_id        BIGINT               NULL,
    rating               TINYINT              NOT NULL,
    comment              NVARCHAR(2000)       NULL,
    review_status        NVARCHAR(20)         NOT NULL CONSTRAINT df_service_reviews_status DEFAULT N'PUBLISHED',
    is_reported          BIT                  NOT NULL CONSTRAINT df_service_reviews_reported DEFAULT 0,
    reported_by_user_id  BIGINT               NULL, -- BS/NVCS báo cáo đánh giá vi phạm gửi QL
    report_reason        NVARCHAR(500)        NULL,
    moderated_by_user_id BIGINT               NULL, -- QL xử lý
    moderated_at         DATETIME2(0)         NULL,
    created_at           DATETIME2(0)         NOT NULL CONSTRAINT df_service_reviews_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_service_reviews PRIMARY KEY (review_id),
    CONSTRAINT uq_service_reviews_appointment UNIQUE (appointment_id),
    CONSTRAINT fk_service_reviews_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_service_reviews_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_service_reviews_staff FOREIGN KEY (staff_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_service_reviews_reporter FOREIGN KEY (reported_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_service_reviews_moderator FOREIGN KEY (moderated_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_service_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT ck_service_reviews_status CHECK (review_status IN (N'PUBLISHED', N'HIDDEN'))
);



-- ======================== TANG 7 (7 bang) ========================

-- [Tầng 7] 8. Đơn thuốc điện tử (Bước 2 sau SOAP — liên kết bệnh án cùng lịch/cùng ngày UTC+7)
CREATE TABLE dbo.prescriptions (
    prescription_id        BIGINT IDENTITY(1,1) NOT NULL,
    prescription_code      NVARCHAR(30)         NOT NULL, -- VD: RX-20261122-0001
    medical_record_id      BIGINT               NOT NULL,
    appointment_id         BIGINT               NOT NULL,
    pet_id                 BIGINT               NOT NULL,
    customer_id            BIGINT               NOT NULL,
    doctor_user_id         BIGINT               NOT NULL,
    prescribed_date        DATE                 NOT NULL, -- Ngày địa phương UTC+7
    severity_level         NVARCHAR(10)         NOT NULL, -- Kế thừa từ SOAP: MILD | SEVERE
    max_refills            INT                  NOT NULL CONSTRAINT df_prescriptions_max_refills DEFAULT 0,
    used_refills           INT                  NOT NULL CONSTRAINT df_prescriptions_used_refills DEFAULT 0,
    valid_until            DATE                 NULL,
    prescription_status    NVARCHAR(20)         NOT NULL CONSTRAINT df_prescriptions_status DEFAULT N'ISSUED',
    -- Hỗ trợ thu tiền đơn thuốc gắn lịch hẹn ngay tại quầy LT
    counter_payment_status NVARCHAR(20)         NOT NULL CONSTRAINT df_prescriptions_counter_pay DEFAULT N'NONE',
    counter_paid_at        DATETIME2(0)         NULL,
    counter_paid_by        BIGINT               NULL,
    notes                  NVARCHAR(1500)       NULL,
    created_at             DATETIME2(0)         NOT NULL CONSTRAINT df_prescriptions_created_at DEFAULT SYSDATETIME(),
    updated_at             DATETIME2(0)         NOT NULL CONSTRAINT df_prescriptions_updated_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_prescriptions PRIMARY KEY (prescription_id),
    CONSTRAINT uq_prescriptions_code UNIQUE (prescription_code),
    CONSTRAINT fk_prescriptions_emr FOREIGN KEY (medical_record_id) REFERENCES dbo.medical_records(medical_record_id),
    CONSTRAINT fk_prescriptions_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_prescriptions_pets FOREIGN KEY (pet_id) REFERENCES dbo.pets(pet_id),
    CONSTRAINT fk_prescriptions_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_prescriptions_doctor FOREIGN KEY (doctor_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_prescriptions_counter_by FOREIGN KEY (counter_paid_by) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_prescriptions_severity CHECK (severity_level IN (N'MILD', N'SEVERE')),
    CONSTRAINT ck_prescriptions_severe_zero_refill CHECK (severity_level <> N'SEVERE' OR max_refills = 0),
    CONSTRAINT ck_prescriptions_refills CHECK (max_refills >= 0 AND used_refills >= 0 AND used_refills <= max_refills),
    CONSTRAINT ck_prescriptions_status CHECK (prescription_status IN (N'DRAFT', N'ISSUED', N'EXHAUSTED', N'EXPIRED', N'CANCELLED')),
    CONSTRAINT ck_prescriptions_counter_pay CHECK (counter_payment_status IN (N'NONE', N'PAID_AT_COUNTER'))
);

CREATE INDEX ix_prescriptions_customer_pet ON dbo.prescriptions(customer_id, pet_id, prescribed_date DESC);

CREATE INDEX ix_prescriptions_appointment ON dbo.prescriptions(appointment_id);


-- [Tầng 7] 9. Chi tiết dòng thuốc trong Đơn thuốc (đọc tồn Kho chung)
CREATE TABLE dbo.prescription_items (
    prescription_item_id BIGINT IDENTITY(1,1) NOT NULL,
    prescription_id      BIGINT               NOT NULL,
    product_id           BIGINT               NOT NULL,
    quantity             INT                  NOT NULL,
    dosage               NVARCHAR(200)        NOT NULL,
    frequency            NVARCHAR(200)        NULL,
    duration_days        INT                  NULL,
    usage_instructions   NVARCHAR(1000)       NULL,
    unit_price_snapshot  DECIMAL(15,2)        NOT NULL,
    species_mismatch_ack BIT                  NOT NULL CONSTRAINT df_rx_items_species_ack DEFAULT 0,
    CONSTRAINT pk_prescription_items PRIMARY KEY (prescription_item_id),
    CONSTRAINT fk_rx_items_prescriptions FOREIGN KEY (prescription_id) REFERENCES dbo.prescriptions(prescription_id),
    CONSTRAINT fk_rx_items_products FOREIGN KEY (product_id) REFERENCES dbo.products(product_id),
    CONSTRAINT uq_rx_items_rx_product UNIQUE (prescription_id, product_id),
    CONSTRAINT ck_rx_items_qty CHECK (quantity > 0),
    CONSTRAINT ck_rx_items_duration CHECK (duration_days IS NULL OR duration_days > 0),
    CONSTRAINT ck_rx_items_price CHECK (unit_price_snapshot >= 0)
);


-- [Tầng 7] 8. Giao dịch Thanh toán / Hoàn tiền / Bù chênh lệch & Thu đơn thuốc gắn lịch hẹn
CREATE TABLE dbo.appointment_payments (
    payment_id              BIGINT IDENTITY(1,1) NOT NULL,
    payment_code            NVARCHAR(40)         NOT NULL,
    appointment_id          BIGINT               NOT NULL,
    prescription_id         BIGINT               NULL, -- Có giá trị khi LT thu tiền đơn thuốc BS kê theo ca này
    transaction_direction   NVARCHAR(30)         NOT NULL,
    payment_method          NVARCHAR(25)         NOT NULL,
    amount                  DECIMAL(15,2)        NOT NULL,
    payment_tx_status       NVARCHAR(20)         NOT NULL CONSTRAINT df_apt_payments_status DEFAULT N'PENDING',
    gateway_transaction_ref NVARCHAR(150)        NULL,
    idempotency_key         NVARCHAR(120)        NULL,
    operator_user_id        BIGINT               NULL, -- LT thực hiện tại quầy; NULL nếu khách tự thanh toán Online
    reason                  NVARCHAR(500)        NULL, -- Bắt buộc khi hoàn/bù tiền thủ công
    paid_at                 DATETIME2(0)         NULL,
    created_at              DATETIME2(0)         NOT NULL CONSTRAINT df_apt_payments_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_appointment_payments PRIMARY KEY (payment_id),
    CONSTRAINT uq_appointment_payments_code UNIQUE (payment_code),
    CONSTRAINT fk_apt_payments_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_apt_payments_prescriptions FOREIGN KEY (prescription_id) REFERENCES dbo.prescriptions(prescription_id),
    CONSTRAINT fk_apt_payments_operator FOREIGN KEY (operator_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_apt_payments_direction CHECK (
        transaction_direction IN (N'SERVICE_CHARGE', N'WEIGHT_TOPUP', N'REFUND', N'PRESCRIPTION_COUNTER_SALE')
    ),
    CONSTRAINT ck_apt_payments_method CHECK (
        payment_method IN (N'CASH', N'BANK_TRANSFER', N'VNPAY', N'PAYOS')
    ),
    CONSTRAINT ck_apt_payments_status CHECK (
        payment_tx_status IN (N'PENDING', N'SUCCESS', N'FAILED', N'CANCELLED')
    ),
    CONSTRAINT ck_apt_payments_amount CHECK (amount > 0),
    CONSTRAINT ck_apt_payments_rx_link CHECK (
        transaction_direction <> N'PRESCRIPTION_COUNTER_SALE' OR prescription_id IS NOT NULL
    )
);

CREATE INDEX ix_apt_payments_appointment ON dbo.appointment_payments(appointment_id, created_at DESC);

CREATE UNIQUE INDEX ux_apt_payments_idempotency
    ON dbo.appointment_payments(idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX ux_apt_payments_gateway_ref
    ON dbo.appointment_payments(payment_method, gateway_transaction_ref)
    WHERE gateway_transaction_ref IS NOT NULL;


-- [Tầng 7] 9. Hóa đơn xuất tại quầy Lễ tân (gồm dịch vụ + đơn thuốc gắn lịch hẹn nếu có)
CREATE TABLE dbo.invoices (
    invoice_id         BIGINT IDENTITY(1,1) NOT NULL,
    invoice_code       NVARCHAR(40)         NOT NULL, -- VD: INV-20261122-0001
    appointment_id     BIGINT               NOT NULL,
    customer_id        BIGINT               NOT NULL,
    service_total      DECIMAL(15,2)        NOT NULL,
    prescription_total DECIMAL(15,2)        NOT NULL CONSTRAINT df_invoices_rx_total DEFAULT 0,
    discount_total     DECIMAL(15,2)        NOT NULL CONSTRAINT df_invoices_discount DEFAULT 0,
    grand_total        DECIMAL(15,2)        NOT NULL,
    issued_by_user_id  BIGINT               NOT NULL, -- LT xuất hóa đơn
    issued_at          DATETIME2(0)         NOT NULL CONSTRAINT df_invoices_issued_at DEFAULT SYSDATETIME(),
    notes              NVARCHAR(500)        NULL,
    CONSTRAINT pk_invoices PRIMARY KEY (invoice_id),
    CONSTRAINT uq_invoices_code UNIQUE (invoice_code),
    CONSTRAINT uq_invoices_appointment UNIQUE (appointment_id),
    CONSTRAINT fk_invoices_appointments FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_invoices_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_invoices_issuer FOREIGN KEY (issued_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_invoices_amounts CHECK (
        service_total >= 0 AND prescription_total >= 0 AND discount_total >= 0 AND grand_total >= 0
    )
);


-- [Tầng 7] 5. Giỏ hàng Shop Online (liên kết prescription_item_id cho thuốc kê đơn)
CREATE TABLE dbo.cart_items (
    cart_item_id         BIGINT IDENTITY(1,1) NOT NULL,
    customer_id          BIGINT               NOT NULL,
    product_id           BIGINT               NOT NULL,
    prescription_item_id BIGINT               NULL, -- Bắt buộc có giá trị nếu products.requires_prescription = 1
    quantity             INT                  NOT NULL,
    added_at             DATETIME2(0)         NOT NULL CONSTRAINT df_cart_items_added_at DEFAULT SYSDATETIME(),
    updated_at           DATETIME2(0)         NOT NULL CONSTRAINT df_cart_items_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_cart_items PRIMARY KEY (cart_item_id),
    CONSTRAINT fk_cart_items_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_cart_items_products FOREIGN KEY (product_id) REFERENCES dbo.products(product_id),
    CONSTRAINT fk_cart_items_rx_items FOREIGN KEY (prescription_item_id) REFERENCES dbo.prescription_items(prescription_item_id),
    CONSTRAINT ck_cart_items_qty CHECK (quantity > 0)
);

CREATE INDEX ix_cart_items_customer ON dbo.cart_items(customer_id);


-- [Tầng 7] 6. Đơn hàng Shop Online (COD / Banking; giao ĐVVC ngoài hoặc nhận tại quầy)
CREATE TABLE dbo.shop_orders (
    shop_order_id           BIGINT IDENTITY(1,1) NOT NULL,
    order_code              NVARCHAR(30)         NOT NULL, -- VD: ORD-20261122-0001
    customer_id             BIGINT               NOT NULL,
    delivery_method         NVARCHAR(25)         NOT NULL, -- EXTERNAL_SHIPPING | COUNTER_PICKUP
    recipient_name          NVARCHAR(150)        NOT NULL,
    recipient_phone         NVARCHAR(15)         NOT NULL,
    shipping_address        NVARCHAR(500)        NULL,     -- NULL nếu nhận tại quầy
    external_carrier_name   NVARCHAR(100)        NULL,     -- ĐVVC ngoài (QL cập nhật thủ công)
    tracking_code           NVARCHAR(100)        NULL,

    subtotal_amount         DECIMAL(15,2)        NOT NULL,
    voucher_id              BIGINT               NULL,
    user_voucher_id         BIGINT               NULL,
    discount_amount         DECIMAL(15,2)        NOT NULL CONSTRAINT df_shop_orders_discount DEFAULT 0,
    shipping_fee            DECIMAL(15,2)        NOT NULL CONSTRAINT df_shop_orders_shipping DEFAULT 0,
    total_amount            DECIMAL(15,2)        NOT NULL,

    payment_method          NVARCHAR(25)         NOT NULL, -- COD | BANKING_ONLINE
    payment_status          NVARCHAR(20)         NOT NULL CONSTRAINT df_shop_orders_pay_status DEFAULT N'UNPAID',
    payment_transaction_ref NVARCHAR(150)        NULL,
    paid_at                 DATETIME2(0)         NULL,

    order_status            NVARCHAR(20)         NOT NULL CONSTRAINT df_shop_orders_status DEFAULT N'PENDING',
    packed_at               DATETIME2(0)         NULL,     -- Mốc trừ kho SALE (-)
    shipped_at              DATETIME2(0)         NULL,
    delivered_at            DATETIME2(0)         NULL,
    received_at             DATETIME2(0)         NULL,
    cancelled_at            DATETIME2(0)         NULL,
    cancel_reason           NVARCHAR(500)        NULL,
    customer_note           NVARCHAR(1000)       NULL,
    processed_by_user_id    BIGINT               NULL,     -- QL cập nhật trạng thái đơn
    row_version             INT                  NOT NULL CONSTRAINT df_shop_orders_row_version DEFAULT 1,
    created_at              DATETIME2(0)         NOT NULL CONSTRAINT df_shop_orders_created_at DEFAULT SYSDATETIME(),
    updated_at              DATETIME2(0)         NOT NULL CONSTRAINT df_shop_orders_updated_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_shop_orders PRIMARY KEY (shop_order_id),
    CONSTRAINT uq_shop_orders_code UNIQUE (order_code),
    CONSTRAINT fk_shop_orders_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_shop_orders_vouchers FOREIGN KEY (voucher_id) REFERENCES dbo.vouchers(voucher_id),
    CONSTRAINT fk_shop_orders_user_vouchers FOREIGN KEY (user_voucher_id) REFERENCES dbo.user_vouchers(user_voucher_id),
    CONSTRAINT fk_shop_orders_processor FOREIGN KEY (processed_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_shop_orders_delivery CHECK (delivery_method IN (N'EXTERNAL_SHIPPING', N'COUNTER_PICKUP')),
    CONSTRAINT ck_shop_orders_pay_method CHECK (payment_method IN (N'COD', N'BANKING_ONLINE')),
    CONSTRAINT ck_shop_orders_pay_status CHECK (payment_status IN (N'UNPAID', N'PAID', N'PARTIALLY_REFUNDED', N'REFUNDED')),
    CONSTRAINT ck_shop_orders_status CHECK (
        order_status IN (N'PENDING', N'PACKING', N'SHIPPING', N'DELIVERED', N'RECEIVED', N'CANCELLED', N'RETURNED')
    ),
    CONSTRAINT ck_shop_orders_amounts CHECK (
        subtotal_amount >= 0 AND discount_amount >= 0 AND shipping_fee >= 0 AND total_amount >= 0
        AND discount_amount <= subtotal_amount
        AND total_amount = subtotal_amount - discount_amount + shipping_fee
    )
);

CREATE INDEX ix_shop_orders_customer_date ON dbo.shop_orders(customer_id, created_at DESC);

CREATE INDEX ix_shop_orders_status_date ON dbo.shop_orders(order_status, created_at DESC);


-- [Tầng 7] 7. Chi tiết dòng sản phẩm Đơn hàng Shop
CREATE TABLE dbo.shop_order_items (
    shop_order_item_id    BIGINT IDENTITY(1,1) NOT NULL,
    shop_order_id         BIGINT               NOT NULL,
    product_id            BIGINT               NOT NULL,
    prescription_id       BIGINT               NULL, -- Bắt buộc nếu là thuốc kê đơn (mua từ Sổ sức khỏe)
    prescription_item_id  BIGINT               NULL,
    product_name_snapshot NVARCHAR(250)        NOT NULL,
    sku_snapshot          NVARCHAR(60)         NOT NULL,
    quantity              INT                  NOT NULL,
    unit_price            DECIMAL(15,2)        NOT NULL,
    line_total            DECIMAL(15,2)        NOT NULL,
    CONSTRAINT pk_shop_order_items PRIMARY KEY (shop_order_item_id),
    CONSTRAINT fk_order_items_orders FOREIGN KEY (shop_order_id) REFERENCES dbo.shop_orders(shop_order_id),
    CONSTRAINT fk_order_items_products FOREIGN KEY (product_id) REFERENCES dbo.products(product_id),
    CONSTRAINT fk_order_items_rx FOREIGN KEY (prescription_id) REFERENCES dbo.prescriptions(prescription_id),
    CONSTRAINT fk_order_items_rx_item FOREIGN KEY (prescription_item_id) REFERENCES dbo.prescription_items(prescription_item_id),
    CONSTRAINT ck_order_items_qty CHECK (quantity > 0),
    CONSTRAINT ck_order_items_money CHECK (unit_price >= 0 AND line_total = quantity * unit_price)
);

CREATE INDEX ix_shop_order_items_order ON dbo.shop_order_items(shop_order_id);

CREATE INDEX ix_shop_order_items_product ON dbo.shop_order_items(product_id);



-- ======================== TANG 8 (4 bang) ========================

-- [Tầng 8] 8. Yêu cầu Đổi / Trả hàng đơn Shop
CREATE TABLE dbo.return_requests (
    return_request_id    BIGINT IDENTITY(1,1) NOT NULL,
    return_code          NVARCHAR(30)         NOT NULL,
    shop_order_id        BIGINT               NOT NULL,
    customer_id          BIGINT               NOT NULL,
    reason_type          NVARCHAR(25)         NOT NULL, -- DEFECTIVE | WRONG_ITEM | CUSTOMER_CHANGE
    reason_detail        NVARCHAR(1000)       NOT NULL,
    evidence_urls_json   NVARCHAR(MAX)        NULL,
    refund_amount        DECIMAL(15,2)        NOT NULL CONSTRAINT df_return_requests_refund DEFAULT 0,
    return_status        NVARCHAR(25)         NOT NULL CONSTRAINT df_return_requests_status DEFAULT N'PENDING',
    reviewed_by_user_id  BIGINT               NULL,     -- QL duyệt & phân loại hoàn kho
    reviewed_at          DATETIME2(0)         NULL,
    review_note          NVARCHAR(1000)       NULL,
    created_at           DATETIME2(0)         NOT NULL CONSTRAINT df_return_requests_created_at DEFAULT SYSDATETIME(),
    updated_at           DATETIME2(0)         NOT NULL CONSTRAINT df_return_requests_updated_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_return_requests PRIMARY KEY (return_request_id),
    CONSTRAINT uq_return_requests_code UNIQUE (return_code),
    CONSTRAINT fk_return_requests_order FOREIGN KEY (shop_order_id) REFERENCES dbo.shop_orders(shop_order_id),
    CONSTRAINT fk_return_requests_customer FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_return_requests_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_return_requests_reason CHECK (reason_type IN (N'DEFECTIVE', N'WRONG_ITEM', N'CUSTOMER_CHANGE')),
    CONSTRAINT ck_return_requests_status CHECK (return_status IN (N'PENDING', N'APPROVED', N'REJECTED', N'COMPLETED')),
    CONSTRAINT ck_return_requests_refund CHECK (refund_amount >= 0),
    CONSTRAINT ck_return_requests_json CHECK (evidence_urls_json IS NULL OR ISJSON(evidence_urls_json) = 1)
);


-- [Tầng 8] 9. Chi tiết sản phẩm Đổi / Trả (tách INTACT -> Hoàn bán + vs DEFECTIVE -> Trả hàng lỗi 0 tồn bán)
CREATE TABLE dbo.return_request_items (
    return_request_item_id BIGINT IDENTITY(1,1) NOT NULL,
    return_request_id      BIGINT               NOT NULL,
    shop_order_item_id     BIGINT               NOT NULL,
    return_quantity        INT                  NOT NULL,
    item_condition         NVARCHAR(20)         NOT NULL, -- INTACT (còn nguyên vẹn) | DEFECTIVE (lỗi/hư/bể vỡ)
    refund_line_amount     DECIMAL(15,2)        NOT NULL CONSTRAINT df_return_items_refund DEFAULT 0,
    CONSTRAINT pk_return_request_items PRIMARY KEY (return_request_item_id),
    CONSTRAINT fk_return_items_req FOREIGN KEY (return_request_id) REFERENCES dbo.return_requests(return_request_id),
    CONSTRAINT fk_return_items_order_item FOREIGN KEY (shop_order_item_id) REFERENCES dbo.shop_order_items(shop_order_item_id),
    CONSTRAINT uq_return_items_req_order_item UNIQUE (return_request_id, shop_order_item_id),
    CONSTRAINT ck_return_items_qty CHECK (return_quantity > 0),
    CONSTRAINT ck_return_items_condition CHECK (item_condition IN (N'INTACT', N'DEFECTIVE')),
    CONSTRAINT ck_return_items_refund CHECK (refund_line_amount >= 0)
);


-- [Tầng 8] 10. Đánh giá Sản phẩm Shop
CREATE TABLE dbo.product_reviews (
    product_review_id    BIGINT IDENTITY(1,1) NOT NULL,
    shop_order_item_id   BIGINT               NOT NULL,
    product_id           BIGINT               NOT NULL,
    customer_id          BIGINT               NOT NULL,
    rating               TINYINT              NOT NULL,
    comment              NVARCHAR(2000)       NULL,
    review_status        NVARCHAR(20)         NOT NULL CONSTRAINT df_product_reviews_status DEFAULT N'PUBLISHED',
    moderated_by_user_id BIGINT               NULL,
    moderated_at         DATETIME2(0)         NULL,
    created_at           DATETIME2(0)         NOT NULL CONSTRAINT df_product_reviews_created_at DEFAULT SYSDATETIME(),
    CONSTRAINT pk_product_reviews PRIMARY KEY (product_review_id),
    CONSTRAINT uq_product_reviews_order_item UNIQUE (shop_order_item_id),
    CONSTRAINT fk_product_reviews_order_item FOREIGN KEY (shop_order_item_id) REFERENCES dbo.shop_order_items(shop_order_item_id),
    CONSTRAINT fk_product_reviews_products FOREIGN KEY (product_id) REFERENCES dbo.products(product_id),
    CONSTRAINT fk_product_reviews_customers FOREIGN KEY (customer_id) REFERENCES dbo.customers(customer_id),
    CONSTRAINT fk_product_reviews_moderator FOREIGN KEY (moderated_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_product_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT ck_product_reviews_status CHECK (review_status IN (N'PUBLISHED', N'HIDDEN'))
);


-- [Tầng 8] 12. Sổ cái Kho chung (Append-only — Chỉ thêm, tuyệt đối không sửa/xóa; 6 loại giao dịch v1.5)
CREATE TABLE dbo.stock_movements (
    movement_id              BIGINT IDENTITY(1,1) NOT NULL,
    product_id               BIGINT               NOT NULL,
    movement_type            NVARCHAR(25)         NOT NULL,
    quantity_delta           INT                  NOT NULL, -- Tác động lên tồn bán products.stock_quantity (DEFECTIVE_RETURN = 0)
    defective_quantity_delta INT                  NOT NULL CONSTRAINT df_stock_movements_def_delta DEFAULT 0,
    stock_before             INT                  NOT NULL,
    stock_after              INT                  NOT NULL,
    doctor_user_id           BIGINT               NULL,     -- Bắt buộc với USAGE -> lọc "Thuốc tôi đã dùng" & thống kê theo BS
    appointment_id           BIGINT               NULL,     -- Bắt buộc với USAGE; gắn kèm nếu bán đơn thuốc tại quầy
    reference_type           NVARCHAR(35)         NOT NULL,
    reference_id             BIGINT               NULL,
    idempotency_key          NVARCHAR(120)        NULL,     -- Chống xuất đúp cùng thuốc/ca hoặc nhập kho lặp
    reason                   NVARCHAR(500)        NULL,     -- Bắt buộc với ADJUSTMENT & DEFECTIVE_RETURN
    created_by_user_id       BIGINT               NOT NULL,
    created_at               DATETIME2(0)         NOT NULL CONSTRAINT df_stock_movements_created_at DEFAULT SYSDATETIME(),

    CONSTRAINT pk_stock_movements PRIMARY KEY (movement_id),
    CONSTRAINT fk_stock_movements_products FOREIGN KEY (product_id) REFERENCES dbo.products(product_id),
    CONSTRAINT fk_stock_movements_doctor FOREIGN KEY (doctor_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT fk_stock_movements_apt FOREIGN KEY (appointment_id) REFERENCES dbo.appointments(appointment_id),
    CONSTRAINT fk_stock_movements_creator FOREIGN KEY (created_by_user_id) REFERENCES dbo.users(user_id),
    CONSTRAINT ck_stock_movements_type CHECK (
        movement_type IN (N'IMPORT', N'SALE', N'USAGE', N'SALE_RETURN', N'DEFECTIVE_RETURN', N'ADJUSTMENT')
    ),
    CONSTRAINT ck_stock_movements_direction CHECK (
        (movement_type IN (N'IMPORT', N'SALE_RETURN') AND quantity_delta > 0 AND defective_quantity_delta = 0)
        OR (movement_type IN (N'SALE', N'USAGE') AND quantity_delta < 0 AND defective_quantity_delta = 0)
        OR (movement_type = N'DEFECTIVE_RETURN' AND quantity_delta = 0 AND defective_quantity_delta > 0 AND reason IS NOT NULL)
        OR (movement_type = N'ADJUSTMENT' AND quantity_delta <> 0 AND defective_quantity_delta = 0 AND reason IS NOT NULL)
    ),
    CONSTRAINT ck_stock_movements_usage_doctor CHECK (
        movement_type <> N'USAGE' OR (doctor_user_id IS NOT NULL AND appointment_id IS NOT NULL)
    ),
    CONSTRAINT ck_stock_movements_balance CHECK (
        stock_before >= 0 AND stock_after >= 0 AND stock_after = stock_before + quantity_delta
    ),
    CONSTRAINT ck_stock_movements_ref_type CHECK (
        reference_type IN (
            N'PURCHASE_ORDER', N'SHOP_ORDER', N'APPOINTMENT', N'PRESCRIPTION_COUNTER',
            N'RETURN_REQUEST', N'MANUAL_ADJUSTMENT'
        )
    )
);

CREATE INDEX ix_stock_movements_product_date ON dbo.stock_movements(product_id, created_at DESC);

CREATE INDEX ix_stock_movements_doctor_usage
    ON dbo.stock_movements(doctor_user_id, created_at DESC)
    WHERE movement_type = N'USAGE';

CREATE UNIQUE INDEX ux_stock_movements_idempotency
    ON dbo.stock_movements(idempotency_key)
    WHERE idempotency_key IS NOT NULL;



-- ======================== VIEWS ========================
GO

CREATE OR ALTER VIEW dbo.vw_active_pets AS
SELECT
    p.pet_id,
    p.pet_code,
    p.customer_id,
    p.species_id,
    s.species_code,
    s.species_name,
    p.breed_id,
    b.breed_name,
    p.custom_breed_name,
    p.pet_name,
    p.gender,
    p.birth_date,
    p.estimated_age_months,
    p.weight_kg,
    p.weight_source,
    p.allergies,
    p.special_behaviors,
    p.neutered_status,
    p.medical_locked,
    p.avatar_url,
    p.created_at,
    p.updated_at
FROM dbo.pets p
INNER JOIN dbo.pet_species s ON s.species_id = p.species_id
LEFT JOIN dbo.pet_breeds b ON b.breed_id = p.breed_id
WHERE p.is_hidden = 0;
GO

CREATE OR ALTER VIEW dbo.vw_dashboard_service_revenue AS
SELECT
    a.scheduled_date,
    a.booking_channel,
    COUNT(*)                                                                  AS total_appointments,
    SUM(CASE WHEN a.appointment_status = N'COMPLETED' THEN 1 ELSE 0 END)      AS completed_appointments,
    SUM(CASE WHEN a.appointment_status = N'CANCELLED' THEN 1 ELSE 0 END)      AS cancelled_appointments,
    SUM(CASE WHEN a.appointment_status = N'NO_SHOW'   THEN 1 ELSE 0 END)      AS no_show_appointments,
    SUM(CASE WHEN a.appointment_status = N'COMPLETED' AND a.payment_status = N'PAID'
             THEN a.final_total_amount ELSE 0 END)                            AS completed_service_revenue,
    SUM(a.cancellation_fee)                                                   AS cancellation_fee_revenue,
    SUM(a.refunded_amount)                                                    AS total_refunded_amount,
    SUM(CASE WHEN a.appointment_status = N'COMPLETED' AND a.payment_status = N'PAID'
             THEN a.final_total_amount ELSE 0 END) + SUM(a.cancellation_fee)  AS net_recognized_revenue
FROM dbo.appointments a
GROUP BY a.scheduled_date, a.booking_channel;
GO

CREATE OR ALTER VIEW dbo.vw_dashboard_doctor_performance AS
SELECT
    a.scheduled_date,
    sp.staff_code,
    u.user_id                                                                 AS staff_user_id,
    u.full_name                                                               AS staff_name,
    sp.staff_role,
    COUNT(ai.appointment_item_id)                                             AS total_assigned_lines,
    SUM(CASE WHEN ai.item_status = N'COMPLETED' THEN 1 ELSE 0 END)            AS completed_lines,
    SUM(CASE WHEN ai.is_preferred_staff = 1 AND ai.item_status = N'COMPLETED'
             THEN 1 ELSE 0 END)                                               AS preferred_completed_lines,
    SUM(CASE WHEN ai.item_status = N'COMPLETED' THEN ai.duration_minutes ELSE 0 END) AS completed_minutes,
    SUM(CASE WHEN ai.item_status = N'COMPLETED' THEN ai.line_final_amount ELSE 0 END) AS completed_service_value
FROM dbo.appointment_items ai
INNER JOIN dbo.appointments a  ON a.appointment_id = ai.appointment_id
INNER JOIN dbo.users u         ON u.user_id = ai.assigned_staff_user_id
INNER JOIN dbo.staff_profiles sp ON sp.user_id = u.user_id
WHERE sp.staff_role IN (N'BS', N'NVCS')
GROUP BY a.scheduled_date, sp.staff_code, u.user_id, u.full_name, sp.staff_role;
GO

CREATE OR ALTER VIEW dbo.vw_warehouse_reorder_suggestions AS
WITH PeriodConsumption AS (
    SELECT
        sm.product_id,
        SUM(CASE WHEN sm.movement_type = N'SALE'  THEN ABS(sm.quantity_delta) ELSE 0 END) AS sold_qty_30d,
        SUM(CASE WHEN sm.movement_type = N'USAGE' THEN ABS(sm.quantity_delta) ELSE 0 END) AS used_qty_30d,
        COUNT(DISTINCT CASE WHEN sm.stock_before > 0 OR sm.stock_after > 0
                            THEN CAST(sm.created_at AS DATE) END) AS active_movement_in_stock_days
    FROM dbo.stock_movements sm
    WHERE sm.created_at >= DATEADD(DAY, -30, SYSDATETIME())
    GROUP BY sm.product_id
),
PendingIncomingPO AS (
    SELECT
        poi.product_id,
        SUM(
            CASE
                WHEN ISNULL(poi.supplier_confirmed_quantity, poi.ordered_quantity)
                     - ISNULL(poi.received_good_quantity, 0)
                     - ISNULL(poi.received_defective_quantity, 0) > 0
                THEN ISNULL(poi.supplier_confirmed_quantity, poi.ordered_quantity)
                     - ISNULL(poi.received_good_quantity, 0)
                     - ISNULL(poi.received_defective_quantity, 0)
                ELSE 0
            END
        ) AS incoming_po_qty
    FROM dbo.purchase_order_items poi
    INNER JOIN dbo.purchase_orders po ON po.po_id = poi.po_id
    WHERE po.po_status IN (N'SENT', N'SUPPLIER_CONFIRMED', N'SUPPLIER_ADJUSTED', N'SHIPPING', N'RECEIVED', N'PARTIALLY_STOCKED')
    GROUP BY poi.product_id
),
ApprovedProposals AS (
    SELECT
        wp.product_id,
        SUM(ISNULL(wp.proposed_quantity, 0)) AS approved_proposal_qty
    FROM dbo.warehouse_proposals wp
    WHERE wp.proposal_type = N'RESTOCK'
      AND wp.proposal_status = N'APPROVED'
      AND wp.linked_po_id IS NULL
      AND wp.product_id IS NOT NULL
    GROUP BY wp.product_id
),
Calculated AS (
    SELECT
        p.product_id,
        p.sku,
        p.product_code,
        p.product_name,
        p.product_type,
        p.requires_prescription,
        p.stock_quantity,
        p.defective_quantity,
        p.min_stock_threshold,
        ISNULL(sci.lead_time_days, p.lead_time_days)                   AS lead_time_days,
        p.safety_stock_days,
        p.default_supplier_id,
        s.supplier_name,
        ISNULL(s.is_active, 0)                                         AS supplier_is_active,
        ISNULL(sci.available_stock, 0)                                 AS supplier_available_stock,
        ISNULL(sci.supplier_unit_cost, ISNULL(p.cost_price, ROUND(p.unit_price * 0.65, 0))) AS supplier_unit_cost,
        ISNULL(sci.supply_status, N'AVAILABLE')                        AS supply_status,
        ISNULL(pc.sold_qty_30d, 0)                                     AS sold_qty_30d,
        ISNULL(pc.used_qty_30d, 0)                                     AS used_qty_30d,
        ISNULL(pc.sold_qty_30d, 0) + ISNULL(pc.used_qty_30d, 0)        AS total_consumption_30d,
        CASE
            WHEN p.stock_quantity > 0 THEN 30
            WHEN ISNULL(pc.active_movement_in_stock_days, 0) > 0 THEN pc.active_movement_in_stock_days
            ELSE 1
        END                                                            AS in_stock_days_30d,
        ISNULL(po.incoming_po_qty, 0)                                  AS incoming_po_qty,
        ISNULL(ap.approved_proposal_qty, 0)                            AS approved_proposal_qty
    FROM dbo.products p
    LEFT JOIN dbo.suppliers s ON s.supplier_id = p.default_supplier_id
    LEFT JOIN dbo.supplier_catalog_items sci ON sci.supplier_id = p.default_supplier_id AND sci.product_id = p.product_id
    LEFT JOIN PeriodConsumption pc ON pc.product_id = p.product_id
    LEFT JOIN PendingIncomingPO po ON po.product_id = p.product_id
    LEFT JOIN ApprovedProposals ap ON ap.product_id = p.product_id
    WHERE p.is_hidden = 0
      AND p.in_clinic_catalog = 1
),
TargetCalc AS (
    SELECT
        c.*,
        CAST(c.total_consumption_30d * 1.0 / c.in_stock_days_30d AS DECIMAL(10,2)) AS daily_velocity,
        CAST(CEILING((c.total_consumption_30d * 1.0 / c.in_stock_days_30d) * (c.lead_time_days + c.safety_stock_days)) AS INT) AS velocity_target_stock
    FROM Calculated c
),
FormulaCalc AS (
    SELECT
        t.*,
        CASE WHEN t.velocity_target_stock >= t.min_stock_threshold THEN t.velocity_target_stock ELSE t.min_stock_threshold END AS target_stock,
        CASE
            WHEN (CASE WHEN t.velocity_target_stock >= t.min_stock_threshold THEN t.velocity_target_stock ELSE t.min_stock_threshold END)
                 - t.stock_quantity - t.incoming_po_qty > 0
            THEN (CASE WHEN t.velocity_target_stock >= t.min_stock_threshold THEN t.velocity_target_stock ELSE t.min_stock_threshold END)
                 - t.stock_quantity - t.incoming_po_qty
            ELSE 0
        END AS formula_suggested_qty
    FROM TargetCalc t
)
SELECT
    f.product_id,
    f.sku,
    f.product_code,
    f.product_name,
    f.product_type,
    f.requires_prescription,
    f.stock_quantity,
    f.defective_quantity,
    f.min_stock_threshold,
    f.lead_time_days,
    f.safety_stock_days,
    f.default_supplier_id,
    f.supplier_name,
    f.supplier_is_active,
    f.supplier_available_stock,
    f.supplier_unit_cost,
    f.supply_status,
    f.sold_qty_30d,
    f.used_qty_30d,
    f.total_consumption_30d,
    f.in_stock_days_30d,
    f.incoming_po_qty,
    f.approved_proposal_qty,
    f.daily_velocity,
    f.target_stock,
    f.formula_suggested_qty,
    CASE
        WHEN f.formula_suggested_qty >= f.approved_proposal_qty THEN f.formula_suggested_qty
        ELSE f.approved_proposal_qty
    END AS suggested_reorder_qty
FROM FormulaCalc f;
GO

CREATE OR ALTER VIEW dbo.vw_dashboard_inventory_restock_suggestion AS
SELECT * FROM dbo.vw_warehouse_reorder_suggestions;
GO

CREATE OR ALTER VIEW dbo.vw_warehouse_usage_by_doctor AS
SELECT
    p.product_id,
    p.sku,
    p.product_name,
    p.stock_quantity            AS common_stock_quantity,
    u.user_id                   AS doctor_user_id,
    sp.staff_code               AS doctor_code,
    u.full_name                 AS doctor_name,
    COUNT(sm.movement_id)       AS usage_transactions,
    SUM(ABS(sm.quantity_delta)) AS total_quantity_used,
    MAX(sm.created_at)          AS last_used_at
FROM dbo.stock_movements sm
INNER JOIN dbo.products p        ON p.product_id = sm.product_id
INNER JOIN dbo.users u           ON u.user_id = sm.doctor_user_id
INNER JOIN dbo.staff_profiles sp ON sp.user_id = u.user_id
WHERE sm.movement_type = N'USAGE'
GROUP BY p.product_id, p.sku, p.product_name, p.stock_quantity, u.user_id, sp.staff_code, u.full_name;
GO


-- ======================== TRIGGERS ========================

GO
CREATE OR ALTER TRIGGER dbo.trg_stock_movements_append_only
ON dbo.stock_movements
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 52001, N'Sổ cái kho (stock_movements) chỉ cho phép thêm mới, không được sửa hoặc xóa.', 1;
END;

GO
CREATE OR ALTER TRIGGER dbo.trg_salary_audit_logs_append_only
ON dbo.salary_audit_logs
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 52002, N'Nhật ký sửa lương (salary_audit_logs) chỉ cho phép thêm mới, không được sửa hoặc xóa.', 1;
END;

GO
CREATE OR ALTER TRIGGER dbo.trg_system_audit_logs_append_only
ON dbo.system_audit_logs
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    THROW 52003, N'Nhật ký kiểm toán (system_audit_logs) chỉ cho phép thêm mới, không được sửa hoặc xóa.', 1;
END;

GO
CREATE OR ALTER TRIGGER dbo.trg_appointments_no_sunday
ON dbo.appointments
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted
        WHERE DATEDIFF(DAY, '19000107', scheduled_date) % 7 = 0
    )
        THROW 52004, N'Phòng khám nghỉ cố định Chủ Nhật; không thể tạo hoặc dời lịch hẹn vào Chủ Nhật.', 1;
END;

GO
CREATE OR ALTER TRIGGER dbo.trg_leave_requests_no_sunday
ON dbo.leave_requests
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted
        WHERE DATEDIFF(DAY, '19000107', leave_date) % 7 = 0
    )
        THROW 52005, N'Chủ Nhật là ngày nghỉ cố định; không được tạo đơn nghỉ phép hoặc nghỉ đột xuất vào Chủ Nhật.', 1;
END;

GO
CREATE OR ALTER TRIGGER dbo.trg_cart_items_enforce_rx
ON dbo.cart_items
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.products p ON p.product_id = i.product_id
        WHERE p.requires_prescription = 1 AND i.prescription_item_id IS NULL
    )
        THROW 52006, N'Sản phẩm thuộc danh mục Thuốc kê đơn bắt buộc phải mua qua Đơn thuốc trong Sổ sức khỏe.', 1;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        INNER JOIN dbo.prescription_items pi ON pi.prescription_item_id = i.prescription_item_id
        WHERE pi.product_id <> i.product_id
    )
        THROW 52007, N'Sản phẩm trong giỏ hàng không khớp với thuốc trong đơn thuốc đã chọn.', 1;
END;

GO


-- ============================================================================
-- MASTER SEED (idempotent — chạy lại nhiều lần không tạo trùng)
-- Dữ liệu mẫu 30 ngày cho Dashboard KHÔNG nằm ở đây: tạo bằng seed script chạy
-- đúng luồng nghiệp vụ ở tầng Backend (tránh lệch tồn kho / doanh thu).
-- ============================================================================
SET NOCOUNT ON;
GO

-- 1. Bảy vai trò
INSERT INTO dbo.roles (role_code, role_name, description)
SELECT v.c, v.n, v.d
FROM (VALUES
    (N'KH',   N'Khách hàng',        N'Khách nuôi thú cưng: đặt lịch, mua Shop, xem sổ sức khỏe'),
    (N'BS',   N'Bác sĩ thú y',      N'Khám SOAP, kê đơn điện tử, khóa 4 trường y tế, xuất dùng thuốc'),
    (N'NVCS', N'Nhân viên chăm sóc',N'Thực hiện dịch vụ chăm sóc (tiến trình 4 bước)'),
    (N'LT',   N'Lễ tân',            N'Vận hành quầy: check-in, dời 30p, thu tiền, hóa đơn, cân thực tế'),
    (N'QL',   N'Quản lý',           N'Điều phối nhân sự, duyệt nghỉ, kho/Shop/PO, sửa lương cấp dưới, dashboard'),
    (N'AD',   N'Admin',             N'Quản lý tài khoản, phân quyền, cấu hình, xem Audit Log'),
    (N'SUP',  N'Nhà cung cấp',      N'Xem/xác nhận/chỉnh đơn nhập của mình, cập nhật Đang giao')
) v(c, n, d)
WHERE NOT EXISTS (SELECT 1 FROM dbo.roles r WHERE r.role_code = v.c);
GO

-- 2. Quyền chi tiết (khớp 16 hàng Ma trận RBAC, Phần II.2 tài liệu nghiệp vụ)
INSERT INTO dbo.permissions (permission_code, permission_name, module_name)
SELECT v.c, v.n, v.m
FROM (VALUES
    (N'PET.CREATE',              N'Tạo hồ sơ thú cưng',                         N'PET'),
    (N'PET.VIEW',                N'Xem hồ sơ thú cưng',                         N'PET'),
    (N'PET.MEDICAL_UPDATE',      N'Cập nhật 4 trường y tế',                     N'PET'),
    (N'PET.COUNTER_WEIGH',       N'Nhập cân thực tế tính giá dịch vụ',          N'PET'),
    (N'PET.HIDE',                N'Ẩn thú cưng',                                N'PET'),
    (N'PET.RESTORE',             N'Khôi phục thú cưng đã ẩn',                   N'PET'),
    (N'PET.HIDE_LOG_VIEW',       N'Xem log ẩn/khôi phục thú cưng',              N'PET'),
    (N'APPT.CREATE',             N'Đặt lịch hẹn',                               N'APPOINTMENT'),
    (N'APPT.CANCEL_RESCHEDULE',  N'Hủy / đổi lịch hẹn',                         N'APPOINTMENT'),
    (N'COUNTER.CHECKIN',         N'Check-in, Dời 30p, Hoàn tác Không đến',      N'COUNTER'),
    (N'COUNTER.PAYMENT',         N'Thu tiền dịch vụ & đơn thuốc, hoàn/bù, hóa đơn', N'COUNTER'),
    (N'CARE.PROGRESS_UPDATE',    N'Cập nhật tiến độ dịch vụ',                   N'EXECUTION'),
    (N'MEDICAL.RX_WRITE',        N'Khám SOAP & kê đơn thuốc điện tử',           N'MEDICAL'),
    (N'MEDICAL.RECORD_VIEW',     N'Xem sổ sức khỏe / đơn thuốc',                N'MEDICAL'),
    (N'SHOP.PURCHASE',           N'Mua hàng Shop',                              N'WAREHOUSE_SHOP'),
    (N'WAREHOUSE.MANAGE',        N'Quản lý Shop, kho, đơn nhập PO',             N'WAREHOUSE_SHOP'),
    (N'WAREHOUSE.VIEW',          N'Xem tồn kho thuốc',                          N'WAREHOUSE_SHOP'),
    (N'WAREHOUSE.RX_COUNTER_SALE', N'Thu đơn thuốc theo ca tại quầy',           N'WAREHOUSE_SHOP'),
    (N'PO.SUPPLIER_UPDATE',      N'NCC xác nhận/chỉnh/đang giao đơn của mình',  N'WAREHOUSE_SHOP'),
    (N'HR.LEAVE_REQUEST',        N'Xin nghỉ phép',                              N'HR'),
    (N'HR.LEAVE_APPROVE',        N'Duyệt nghỉ phép & tạo nghỉ đột xuất',        N'HR'),
    (N'HR.SALARY_EDIT',          N'Sửa lương cấp dưới (BS/NVCS/LT, cấm sửa mình)', N'ADMIN'),
    (N'DASHBOARD.VIEW',          N'Xem dashboard thống kê',                     N'ADMIN'),
    (N'SYSTEM.ACCOUNT_MANAGE',   N'Quản lý tài khoản & phân quyền',             N'SYSTEM')
) v(c, n, m)
WHERE NOT EXISTS (SELECT 1 FROM dbo.permissions p WHERE p.permission_code = v.c);
GO

INSERT INTO dbo.role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM (VALUES
    (N'KH',N'PET.CREATE'),(N'KH',N'PET.VIEW'),(N'KH',N'PET.MEDICAL_UPDATE'),(N'KH',N'PET.HIDE'),
    (N'KH',N'APPT.CREATE'),(N'KH',N'APPT.CANCEL_RESCHEDULE'),(N'KH',N'MEDICAL.RECORD_VIEW'),(N'KH',N'SHOP.PURCHASE'),
    (N'BS',N'PET.VIEW'),(N'BS',N'PET.MEDICAL_UPDATE'),(N'BS',N'PET.COUNTER_WEIGH'),
    (N'BS',N'CARE.PROGRESS_UPDATE'),(N'BS',N'MEDICAL.RX_WRITE'),(N'BS',N'WAREHOUSE.VIEW'),(N'BS',N'HR.LEAVE_REQUEST'),
    (N'NVCS',N'PET.VIEW'),(N'NVCS',N'CARE.PROGRESS_UPDATE'),(N'NVCS',N'HR.LEAVE_REQUEST'),
    (N'LT',N'PET.CREATE'),(N'LT',N'PET.VIEW'),(N'LT',N'PET.COUNTER_WEIGH'),
    (N'LT',N'APPT.CREATE'),(N'LT',N'APPT.CANCEL_RESCHEDULE'),
    (N'LT',N'COUNTER.CHECKIN'),(N'LT',N'COUNTER.PAYMENT'),
    (N'LT',N'MEDICAL.RECORD_VIEW'),(N'LT',N'WAREHOUSE.RX_COUNTER_SALE'),(N'LT',N'HR.LEAVE_REQUEST'),
    (N'QL',N'PET.VIEW'),(N'QL',N'PET.RESTORE'),(N'QL',N'APPT.CANCEL_RESCHEDULE'),
    (N'QL',N'MEDICAL.RECORD_VIEW'),(N'QL',N'WAREHOUSE.MANAGE'),(N'QL',N'HR.LEAVE_APPROVE'),
    (N'QL',N'HR.SALARY_EDIT'),(N'QL',N'DASHBOARD.VIEW'),
    (N'AD',N'PET.VIEW'),(N'AD',N'PET.HIDE_LOG_VIEW'),(N'AD',N'MEDICAL.RECORD_VIEW'),
    (N'AD',N'WAREHOUSE.VIEW'),(N'AD',N'DASHBOARD.VIEW'),(N'AD',N'SYSTEM.ACCOUNT_MANAGE'),
    (N'SUP',N'PO.SUPPLIER_UPDATE')
) m(role_code, permission_code)
INNER JOIN dbo.roles r       ON r.role_code = m.role_code
INNER JOIN dbo.permissions p ON p.permission_code = m.permission_code
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.role_permissions rp
    WHERE rp.role_id = r.role_id AND rp.permission_id = p.permission_id
);
GO

-- 3. Bốn loài chuẩn & giống
INSERT INTO dbo.pet_species (species_code, species_name)
SELECT v.c, v.n
FROM (VALUES (N'DOG', N'Chó'), (N'CAT', N'Mèo'), (N'RODENT', N'Chuột'), (N'RABBIT', N'Thỏ')) v(c, n)
WHERE NOT EXISTS (SELECT 1 FROM dbo.pet_species s WHERE s.species_code = v.c);
GO

INSERT INTO dbo.pet_breeds (species_id, breed_name)
SELECT s.species_id, v.b
FROM (VALUES
    (N'DOG',N'Poodle'),(N'DOG',N'Corgi'),(N'DOG',N'Golden Retriever'),(N'DOG',N'Husky'),
    (N'DOG',N'Pomeranian'),(N'DOG',N'Chihuahua'),(N'DOG',N'Phú Quốc'),(N'DOG',N'Chó lai'),
    (N'CAT',N'Anh lông ngắn'),(N'CAT',N'Ba Tư'),(N'CAT',N'Munchkin'),(N'CAT',N'Maine Coon'),
    (N'CAT',N'Xiêm'),(N'CAT',N'Mèo ta/lai'),
    (N'RODENT',N'Hamster Bear'),(N'RODENT',N'Hamster Robo'),(N'RODENT',N'Hamster Winter White'),
    (N'RODENT',N'Chuột lang (Guinea Pig)'),
    (N'RABBIT',N'Thỏ Hà Lan (Holland Lop)'),(N'RABBIT',N'Thỏ sư tử (Lionhead)'),
    (N'RABBIT',N'Thỏ Minirex'),(N'RABBIT',N'Thỏ ta')
) v(sc, b)
INNER JOIN dbo.pet_species s ON s.species_code = v.sc
WHERE NOT EXISTS (SELECT 1 FROM dbo.pet_breeds x WHERE x.species_id = s.species_id AND x.breed_name = v.b);
GO

-- 4. Hạng cân cố định theo loài (min bao gồm, max không bao gồm)
INSERT INTO dbo.weight_tiers (species_id, tier_name, min_weight_kg, max_weight_kg, sort_order)
SELECT s.species_id, v.t, v.mn, v.mx, v.o
FROM (VALUES
    (N'DOG',   N'Nhỏ (< 5kg)',           0.00,  5.00, 1),
    (N'DOG',   N'Trung bình (5–15kg)',   5.00, 15.00, 2),
    (N'DOG',   N'Lớn (15–30kg)',        15.00, 30.00, 3),
    (N'DOG',   N'Rất lớn (≥ 30kg)',     30.00,  NULL, 4),
    (N'CAT',   N'Nhỏ (< 3kg)',           0.00,  3.00, 1),
    (N'CAT',   N'Trung bình (3–5kg)',    3.00,  5.00, 2),
    (N'CAT',   N'Lớn (≥ 5kg)',           5.00,  NULL, 3),
    (N'RODENT',N'Nhỏ (< 0.3kg)',         0.00,  0.30, 1),
    (N'RODENT',N'Trung bình (0.3–0.8kg)',0.30,  0.80, 2),
    (N'RODENT',N'Lớn (≥ 0.8kg)',         0.80,  NULL, 3),
    (N'RABBIT',N'Nhỏ (< 1.5kg)',         0.00,  1.50, 1),
    (N'RABBIT',N'Trung bình (1.5–3kg)',  1.50,  3.00, 2),
    (N'RABBIT',N'Lớn (≥ 3kg)',           3.00,  NULL, 3)
) v(sc, t, mn, mx, o)
INNER JOIN dbo.pet_species s ON s.species_code = v.sc
WHERE NOT EXISTS (SELECT 1 FROM dbo.weight_tiers w WHERE w.species_id = s.species_id AND w.sort_order = v.o);
GO

-- 5. Danh mục & dịch vụ
INSERT INTO dbo.service_categories (category_name, description)
SELECT v.n, v.d
FROM (VALUES
    (N'Khám lâm sàng',  N'Dịch vụ do Bác sĩ thực hiện (MEDICAL)'),
    (N'Chăm sóc & Spa', N'Dịch vụ do Nhân viên chăm sóc thực hiện (CARE)')
) v(n, d)
WHERE NOT EXISTS (SELECT 1 FROM dbo.service_categories c WHERE c.category_name = v.n);
GO

INSERT INTO dbo.services (service_category_id, service_code, service_name, thumbnail_url, service_kind, is_weight_based, duration_minutes)
SELECT c.service_category_id, v.code, v.name, v.img, v.kind, v.wb, v.dur
FROM (VALUES
    (N'Khám lâm sàng',  N'SV-KHAM-TQ',  N'Khám tổng quát',              N'/assets/services/kham-tong-quat.jpg',      N'MEDICAL', 0, 30),
    (N'Khám lâm sàng',  N'SV-TIEM',     N'Tiêm phòng vắc-xin',          N'/assets/services/tiem-phong-vaccine.jpg',  N'MEDICAL', 1, 20),
    (N'Khám lâm sàng',  N'SV-TAY-GIUN', N'Tẩy giun nội/ngoại ký sinh',  N'/assets/services/tay-giun-dinh-ky.jpg',    N'MEDICAL', 1, 15),
    (N'Khám lâm sàng',  N'SV-XN',       N'Siêu âm / Xét nghiệm cơ bản', N'/assets/services/sieu-am-xet-nghiem.jpg',  N'MEDICAL', 0, 45),
    (N'Chăm sóc & Spa', N'SV-TAM',      N'Tắm vệ sinh',                 N'/assets/services/tam-ve-sinh.jpg',         N'CARE',    1, 60),
    (N'Chăm sóc & Spa', N'SV-CAT-TIA',  N'Cắt tỉa tạo kiểu',            N'/assets/services/cat-tia-tao-kieu.jpg',    N'CARE',    1, 90),
    (N'Chăm sóc & Spa', N'SV-SPA',      N'Spa thảo mộc & Massage',      N'/assets/services/spa-tam.jpg',             N'CARE',    0, 60),
    (N'Chăm sóc & Spa', N'SV-TAI-MONG', N'Vệ sinh tai – cắt móng',      N'/assets/services/ve-sinh-tai-mong.jpg',    N'CARE',    0, 30)
) v(cat, code, name, img, kind, wb, dur)
INNER JOIN dbo.service_categories c ON c.category_name = v.cat
WHERE NOT EXISTS (SELECT 1 FROM dbo.services s WHERE s.service_code = v.code);
GO

-- 6. Bảng giá MẪU (QL chỉnh lại trên hệ thống): giá gốc × hệ số loài × hệ số hạng cân
DECLARE @base TABLE (service_code NVARCHAR(30), base_price DECIMAL(15,2));
INSERT INTO @base VALUES
    (N'SV-KHAM-TQ',150000),(N'SV-TIEM',250000),(N'SV-TAY-GIUN',80000),(N'SV-XN',300000),
    (N'SV-TAM',150000),(N'SV-CAT-TIA',250000),(N'SV-SPA',350000),(N'SV-TAI-MONG',80000);
DECLARE @factor TABLE (species_code NVARCHAR(20), f DECIMAL(4,2));
INSERT INTO @factor VALUES (N'DOG',1.00),(N'CAT',0.90),(N'RODENT',0.50),(N'RABBIT',0.70);

-- 6a. Dịch vụ giá cố định theo loài (weight_tier_id = NULL)
INSERT INTO dbo.service_prices (service_id, species_id, weight_tier_id, price)
SELECT s.service_id, sp.species_id, NULL,
       CAST(ROUND(b.base_price * f.f / 1000.0, 0) * 1000 AS DECIMAL(15,2))
FROM dbo.services s
INNER JOIN @base b         ON b.service_code = s.service_code
CROSS JOIN dbo.pet_species sp
INNER JOIN @factor f       ON f.species_code = sp.species_code
WHERE s.is_weight_based = 0
  AND NOT EXISTS (SELECT 1 FROM dbo.service_prices x
                  WHERE x.service_id = s.service_id AND x.species_id = sp.species_id
                    AND x.weight_tier_id IS NULL AND x.is_active = 1);

-- 6b. Dịch vụ tính theo hạng cân
INSERT INTO dbo.service_prices (service_id, species_id, weight_tier_id, price)
SELECT s.service_id, wt.species_id, wt.weight_tier_id,
       CAST(ROUND(b.base_price * f.f *
            (CASE wt.sort_order WHEN 1 THEN 1.0 WHEN 2 THEN 1.3 WHEN 3 THEN 1.6 ELSE 2.0 END)
            / 1000.0, 0) * 1000 AS DECIMAL(15,2))
FROM dbo.services s
INNER JOIN @base b         ON b.service_code = s.service_code
INNER JOIN dbo.weight_tiers wt ON 1 = 1
INNER JOIN dbo.pet_species sp  ON sp.species_id = wt.species_id
INNER JOIN @factor f       ON f.species_code = sp.species_code
WHERE s.is_weight_based = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.service_prices x
                  WHERE x.service_id = s.service_id AND x.species_id = wt.species_id
                    AND x.weight_tier_id = wt.weight_tier_id AND x.is_active = 1);
GO

-- 7. Danh mục sản phẩm
INSERT INTO dbo.product_categories (category_name, description)
SELECT v.n, v.d
FROM (VALUES
    (N'Thức ăn',                N'Thức ăn cho 4 loài'),
    (N'Đồ uống & Dinh dưỡng',   N'Đồ uống, thực phẩm bổ sung'),
    (N'Phụ kiện',               N'Phụ kiện thú cưng'),
    (N'Chăm sóc & Vệ sinh',     N'Sản phẩm chăm sóc, vệ sinh'),
    (N'Thuốc thú y',            N'Thuốc kê đơn (requires_prescription = 1)'),
    (N'Vắc-xin',                N'Vắc-xin (requires_prescription = 1)')
) v(n, d)
WHERE NOT EXISTS (SELECT 1 FROM dbo.product_categories c WHERE c.category_name = v.n);
GO

-- 8. 28 tham số cấu hình hệ thống (23 hằng số nghiệp vụ + 5 thông tin phòng khám clinic.*)
INSERT INTO dbo.system_settings (setting_key, setting_value, description)
SELECT v.k, v.val, v.d
FROM (VALUES
    (N'clinic.name',                               N'Trung tâm Thú y & Spa Đa loài Animora', N'Tên trung tâm / phòng khám hiển thị toàn Website'),
    (N'clinic.contact_person',                     N'Phan Thị Đình Thùy',                    N'Người phụ trách CSKH phòng khám'),
    (N'clinic.hotline',                            N'0337 203 332',                          N'Đường dây nóng CSKH phòng khám (10 số VN)'),
    (N'clinic.support_email',                      N'phanthidinhthuy6@gmail.com',            N'Email hỗ trợ khách hàng chính thức'),
    (N'clinic.address',                            N'Tòa nhà FPT Complex, Nam Kỳ Khởi Nghĩa, Khu đô thị FPT City, Ngũ Hành Sơn, Đà Nẵng, Vietnam', N'Địa chỉ cơ sở phòng khám chính'),
    (N'clinic.work_start_time',                    N'08:00', N'Giờ mở cửa (T2–T7)'),
    (N'clinic.work_end_time',                      N'17:00', N'Giờ đóng cửa (T2–T7, Chủ Nhật nghỉ cố định)'),
    (N'clinic.lunch_start_time',                   N'12:00', N'Bắt đầu nghỉ trưa'),
    (N'clinic.lunch_end_time',                     N'13:00', N'Kết thúc nghỉ trưa'),
    (N'booking.online_min_lead_hours',             N'3',     N'Đặt trước tối thiểu kênh Online (giờ)'),
    (N'booking.prepaid_hold_minutes',              N'10',    N'Giữ chỗ thanh toán Online (phút)'),
    (N'booking.preferred_staff_surcharge_pct',     N'10',    N'Phụ phí chọn đích danh (%)'),
    (N'booking.late_cancel_threshold_hours',       N'3',     N'Mốc phạt hủy lịch (giờ)'),
    (N'booking.late_cancel_fee_pct',               N'30',    N'Tỷ lệ giữ phí hủy < 3 giờ với đơn trả trước (%)'),
    (N'booking.checkin_grace_minutes',             N'15',    N'Ân hạn check-in (phút)'),
    (N'booking.counter_delay_minutes',             N'30',    N'Số phút dời trễ tại quầy'),
    (N'booking.counter_delay_max_count',           N'1',     N'Số lần dời tối đa / đơn'),
    (N'violation.lock_threshold_count',            N'2',     N'Số violation để khóa Trả sau'),
    (N'violation.window_days',                     N'90',    N'Cửa sổ đếm violation (ngày)'),
    (N'violation.unlock_prepaid_completed_count',  N'2',     N'Số ca trả trước PAID để mở khóa & reset'),
    (N'leave.monthly_quota_days',                  N'4',     N'Quỹ nghỉ phép nguyên ngày / tháng'),
    (N'leave.planned_min_lead_days',               N'2',     N'Gửi đơn nghỉ thường trước tối thiểu (ngày)'),
    (N'leave.emergency_compensation_pct',          N'15',    N'Mức giảm / Voucher bồi thường nghỉ đột xuất (%)'),
    (N'leave.emergency_customer_timeout_hours',    N'24',    N'Thời hạn chờ khách phản hồi PA1/PA2 (giờ)'),
    (N'inventory.reorder_default_period_days',     N'14',    N'Kỳ phân tích tốc độ tiêu thụ mặc định (ngày: 7 | 14 | 30)'),
    (N'inventory.reorder_default_reserve_days',    N'7',     N'Số ngày dự trữ an toàn mặc định cho Gợi ý nhập kho (ngày)'),
    (N'inventory.default_min_stock_rx',            N'5',     N'Ngưỡng tồn sàn tối thiểu mặc định cho Thuốc & Vắc-xin'),
    (N'inventory.default_min_stock_retail',        N'3',     N'Ngưỡng tồn sàn tối thiểu mặc định cho Hàng bán lẻ Shop')
) v(k, val, d)
WHERE NOT EXISTS (SELECT 1 FROM dbo.system_settings s WHERE s.setting_key = v.k);
GO

PRINT N'Animora v1.5: tao CSDL va Master Seed hoan tat.';
GO

-- ============================================================================
-- === CLEANED SEED DATA FROM FE (MERGED INTO Animora.sql) ===
-- ============================================================================
-- ============================================================================
-- ANIMORA v1.5 - CLEANED & IDEMPOTENT SEED DATA FROM FRONTEND MOCKS
-- Target DB : AnimoraDB (SQL Server 2022, COLLATE Vietnamese_100_CI_AS)
-- Mapping   : WAVE1_FE_SQL_MAPPING.md (56 tables, 8 DAG tiers)
--
-- EXECUTION ORDER (Windows PowerShell 5.1, Windows Integrated Auth):
--   1. sqlcmd -S localhost -E -C -b -f 65001 -i "backend\database\Animora.sql"
--   2. sqlcmd -S localhost -E -C -b -f 65001 -i "backend\database\Animora_CleanedSeed_FE.sql"
--   (Animora_CleanedSeed_FE.sql is saved with UTF-8 BOM [EF BB BF]; -f 65001 is
--    required for BOM-less Animora.sql and recommended on both commands.
--    Re-run step 2 anytime: 100% idempotent, 0 errors, identical row counts.)
--
-- NOTE: Do NOT mix with Animora_v1.5_TestData.sql in the same DB because
--       ux_suppliers_default_pharma permits at most ONE is_default_pharma = 1.
--
-- ============================================================================
-- SEEDED TEST LOGIN ACCOUNTS (ALL 7 ROLES + WALK-IN)
-- Password hashing: bcryptjs (10 salt rounds), verified with bcrypt.compare()
-- ----------------------------------------------------------------------------
-- Role  | User Code    | Email                      | Phone      | Password
-- ------|--------------|----------------------------|------------|-------------
-- AD    | USR-FE-AD01  | admin@animora.vn           | 0900000001 | Admin@123
-- QL    | USR-FE-QL01  | manager@animora.vn         | 0908888999 | Manager@123
-- BS    | USR-FE-BS01  | vet@animora.vn             | 0912345678 | Vet@123
-- BS    | USR-FE-BS02  | vet.thuy@animora.vn        | 0977889900 | Vet@123
-- BS    | USR-FE-BS03  | vet.phuong@animora.vn      | 0905667889 | Vet@123
-- NVCS  | USR-FE-CS01  | spa@animora.vn             | 0938765432 | Spa@123
-- NVCS  | USR-FE-CS02  | care2@animora.vn           | 0934556778 | Spa@123
-- LT    | USR-FE-LT01  | receptionist@animora.vn    | 0909112334 | Reception@123
-- SUP   | USR-FE-SUP01 | supplier@animora.vn        | 0902822445 | Supplier@123
-- SUP   | USR-FE-SUP02 | supply@vemedim.vn          | 0902910112 | Supplier@123
-- SUP   | USR-FE-SUP03 | orders@petcare-acc.vn      | 0903772889 | Supplier@123
-- KH    | USR-FE-KH01  | user@animora.vn            | 0901000001 | Customer@123
-- KH    | USR-FE-KH02  | phanthidinhthuy6@gmail.com | 0337203332 | Customer@123
-- KH    | USR-FE-KH03  | minhanh@animora.vn         | 0901234567 | Customer@123
-- KH    | USR-FE-KH04  | tuan.hoangvan@yahoo.com    | 0988776655 | Customer@123
-- KH    | USR-FE-KH05  | linhle.thaothao@gmail.com  | 0912348899 | Customer@123  [LOCKED]
-- KH    | USR-FE-KH06  | quocbao.do@outlook.com     | 0933445566 | Customer@123
-- KH    | USR-FE-KH07  | dangquocminh@gmail.com     | 0988123990 | Customer@123  [POSTPAID_LOCKED]
-- KH    | USR-FE-KH08  | anhtuan.tran@gmail.com     | 0903112233 | Customer@123
-- KH    | USR-FE-KH09  | thaomy.nguyen@gmail.com    | 0918334455 | Customer@123
-- KH    | USR-FE-KH10  | hoanglong.le@gmail.com     | 0932778899 | Customer@123
-- KH    | USR-FE-KH11  | bichngoc.vu@gmail.com      | 0987654321 | Customer@123
-- KH    | USR-FE-KH12  | haidang.pham@gmail.com     | 0971223344 | Customer@123
-- KH    | USR-FE-KH13  | maikhanh.do@gmail.com      | 0944556677 | Customer@123
-- KH    | USR-FE-KH14  | minhquan.tran@gmail.com    | 0903456789 | Customer@123
-- KH    | USR-FE-KH15  | minhchau.le@gmail.com      | 0905112244 | Customer@123
-- KH    | USR-FE-KH16  | hoangnam.vu@gmail.com      | 0905112255 | Customer@123
-- KH    | USR-FE-KH17  | baongoc.pham@gmail.com     | 0905112266 | Customer@123
-- KH    | USR-FE-KH18  | hoaianh.le@gmail.com       | 0905112277 | Customer@123
-- KH    | USR-FE-KH19  | giabao.hoang@gmail.com     | 0905112288 | Customer@123
-- KH    | USR-FE-KH20  | thanhhang.pham@gmail.com   | 0905112299 | Customer@123
-- KH    | USR-FE-KH21..30 | (booking web customers) | 09xxxxxxxx | Customer@123
-- KH    | USR-FE-KH31  | thaonhi.duong@gmail.com    | 0988990112 | Customer@123
-- WALKIN| USR-FE-WI01..03, WI05..06 | NULL (Walk-in guests) | 09xxxxxxxx | NULL (no login)
-- ============================================================================

USE AnimoraDB;
GO

SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

-- ============================================================================
-- TEMPORARY HELPER FUNCTIONS & PROCEDURES (dropped cleanly at end of script)
-- ============================================================================

CREATE OR ALTER FUNCTION dbo.fn_fe_workday (@offset INT)
RETURNS DATE
AS
BEGIN
    DECLARE @today DATE = CAST(SWITCHOFFSET(SYSDATETIMEOFFSET(), '+07:00') AS DATE);
    DECLARE @d DATE = DATEADD(DAY, @offset, @today);
    DECLARE @step INT = CASE WHEN @offset > 0 THEN 1 ELSE -1 END;
    DECLARE @guard INT = 0;

    WHILE @guard < 14 AND (
        DATEDIFF(DAY, '19000107', @d) % 7 = 0
        OR EXISTS (SELECT 1 FROM dbo.clinic_holidays h WHERE h.holiday_date = @d AND h.is_active = 1)
    )
    BEGIN
        SET @d = DATEADD(DAY, @step, @d);
        SET @guard = @guard + 1;
    END

    RETURN @d;
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_fe_dt (@d DATE, @t TIME(0))
RETURNS DATETIME2(0)
AS
BEGIN
    RETURN DATEADD(SECOND, DATEDIFF(SECOND, CAST('00:00:00' AS TIME(0)), @t), CAST(@d AS DATETIME2(0)));
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_fe_uid (@user_code NVARCHAR(30))
RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT user_id FROM dbo.users WHERE user_code = @user_code);
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_fe_staff (@staff_code NVARCHAR(30))
RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT user_id FROM dbo.staff_profiles WHERE staff_code = @staff_code);
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_fe_cust (@user_code NVARCHAR(30))
RETURNS BIGINT
AS
BEGIN
    RETURN (
        SELECT c.customer_id
        FROM dbo.customers c
        INNER JOIN dbo.users u ON u.user_id = c.user_id
        WHERE u.user_code = @user_code
    );
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_fe_pet (@pet_code NVARCHAR(30))
RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT pet_id FROM dbo.pets WHERE pet_code = @pet_code);
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_fe_apt (@code NVARCHAR(30))
RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT appointment_id FROM dbo.appointments WHERE appointment_code = @code);
END;
GO

CREATE OR ALTER FUNCTION dbo.fn_fe_prod (@sku NVARCHAR(60))
RETURNS BIGINT
AS
BEGIN
    RETURN (SELECT product_id FROM dbo.products WHERE sku = @sku);
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_fe_seed_appt
    @code              NVARCHAR(30),
    @pet_code          NVARCHAR(30),
    @channel           NVARCHAR(15),
    @mode              NVARCHAR(20),
    @offset            INT,
    @start             TIME(0),
    @timing            NVARCHAR(15),
    @status            NVARCHAR(25),
    @pay_status        NVARCHAR(20),
    @creator           NVARCHAR(30),
    @svc1              NVARCHAR(30),
    @staff1            NVARCHAR(30),
    @pref1             BIT           = 0,
    @svc2              NVARCHAR(30)  = NULL,
    @staff2            NVARCHAR(30)  = NULL,
    @pref2             BIT           = 0,
    @fee_pct           INT           = 0,
    @cancel_source     NVARCHAR(35)  = NULL,
    @cancel_reason     NVARCHAR(500) = NULL,
    @counter_weight_kg DECIMAL(6,2)  = NULL,
    @customer_note     NVARCHAR(1000)= NULL,
    @internal_note     NVARCHAR(1000)= NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @apt_id BIGINT = (SELECT appointment_id FROM dbo.appointments WHERE appointment_code = @code);
    IF @apt_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM dbo.appointment_items WHERE appointment_id = @apt_id AND sequence_order = 1)
       AND (@svc2 IS NULL OR EXISTS (SELECT 1 FROM dbo.appointment_items WHERE appointment_id = @apt_id AND sequence_order = 2))
        RETURN;

    DECLARE @pet_id BIGINT, @cust BIGINT, @sp INT, @w DECIMAL(6,2);
    SELECT @pet_id = pet_id, @cust = customer_id, @sp = species_id, @w = weight_kg
    FROM dbo.pets
    WHERE pet_code = @pet_code;

    IF @pet_id IS NULL
        THROW 53101, N'Khong tim thay thu cung de seed lich hen.', 1;

    DECLARE @d DATE;
    IF @apt_id IS NOT NULL
        SELECT @d = scheduled_date FROM dbo.appointments WHERE appointment_id = @apt_id;
    ELSE
        SET @d = dbo.fn_fe_workday(@offset);
    DECLARE @now DATETIME2(0) = DATEADD(HOUR, 7, SYSUTCDATETIME());

    -- Item 1 lookup against Master Seed services / weight_tiers / service_prices
    DECLARE @id1 INT, @dur1 INT, @wb1 BIT, @kind1 NVARCHAR(15), @tier1 INT, @price1 DECIMAL(15,2);
    SELECT @id1 = service_id, @dur1 = duration_minutes, @wb1 = is_weight_based, @kind1 = service_kind
    FROM dbo.services
    WHERE service_code = @svc1;

    IF @wb1 = 1
        SELECT @tier1 = weight_tier_id
        FROM dbo.weight_tiers
        WHERE species_id = @sp AND @w >= min_weight_kg AND (max_weight_kg IS NULL OR @w < max_weight_kg);

    SELECT @price1 = price
    FROM dbo.service_prices
    WHERE service_id = @id1 AND species_id = @sp AND is_active = 1
      AND ((@wb1 = 1 AND weight_tier_id = @tier1) OR (@wb1 = 0 AND weight_tier_id IS NULL));

    IF @price1 IS NULL
        THROW 53102, N'Khong tim thay gia dich vu 1 trong service_prices.', 1;

    -- Counter weighing adjustment (only on item 1 when @counter_weight_kg provided)
    DECLARE @adj_tier1 INT = NULL, @adj_price1 DECIMAL(15,2) = NULL, @w_delta DECIMAL(15,2) = 0;
    IF @counter_weight_kg IS NOT NULL AND @wb1 = 1
    BEGIN
        SELECT @adj_tier1 = weight_tier_id
        FROM dbo.weight_tiers
        WHERE species_id = @sp AND @counter_weight_kg >= min_weight_kg
          AND (max_weight_kg IS NULL OR @counter_weight_kg < max_weight_kg);

        SELECT @adj_price1 = price
        FROM dbo.service_prices
        WHERE service_id = @id1 AND species_id = @sp AND is_active = 1 AND weight_tier_id = @adj_tier1;

        IF @adj_price1 IS NOT NULL
            SET @w_delta = @adj_price1 - @price1;
    END

    -- Item 2 lookup (optional sequential item)
    DECLARE @id2 INT = NULL, @dur2 INT = 0, @wb2 BIT = 0, @kind2 NVARCHAR(15) = NULL, @tier2 INT = NULL, @price2 DECIMAL(15,2) = NULL;
    IF @svc2 IS NOT NULL
    BEGIN
        SELECT @id2 = service_id, @dur2 = duration_minutes, @wb2 = is_weight_based, @kind2 = service_kind
        FROM dbo.services
        WHERE service_code = @svc2;

        IF @wb2 = 1
            SELECT @tier2 = weight_tier_id
            FROM dbo.weight_tiers
            WHERE species_id = @sp AND @w >= min_weight_kg AND (max_weight_kg IS NULL OR @w < max_weight_kg);

        SELECT @price2 = price
        FROM dbo.service_prices
        WHERE service_id = @id2 AND species_id = @sp AND is_active = 1
          AND ((@wb2 = 1 AND weight_tier_id = @tier2) OR (@wb2 = 0 AND weight_tier_id IS NULL));

        IF @price2 IS NULL
            THROW 53103, N'Khong tim thay gia dich vu 2 trong service_prices.', 1;
    END

    DECLARE @sur1 DECIMAL(15,2) = CASE WHEN @pref1 = 1 THEN ROUND(@price1 * 0.10, 0) ELSE 0 END;
    DECLARE @sur2 DECIMAL(15,2) = CASE WHEN @pref2 = 1 AND @price2 IS NOT NULL THEN ROUND(@price2 * 0.10, 0) ELSE 0 END;
    DECLARE @e1 TIME(0) = DATEADD(MINUTE, @dur1, @start);
    DECLARE @e2 TIME(0) = CASE WHEN @svc2 IS NOT NULL THEN DATEADD(MINUTE, @dur2, @e1) ELSE NULL END;
    DECLARE @end TIME(0) = ISNULL(@e2, @e1);

    DECLARE @sub DECIMAL(15,2) = @price1 + ISNULL(@price2, 0);
    DECLARE @sur DECIMAL(15,2) = @sur1 + @sur2;
    DECLARE @final DECIMAL(15,2) = @sub + @sur + @w_delta;
    DECLARE @paid DECIMAL(15,2) = CASE WHEN @pay_status IN (N'PAID', N'PARTIAL_FEE', N'REFUNDED') THEN @final ELSE 0 END;
    DECLARE @fee DECIMAL(15,2) = CASE WHEN @pay_status = N'PARTIAL_FEE' THEN ROUND(@final * @fee_pct / 100.0, 0) ELSE 0 END;
    DECLARE @refund DECIMAL(15,2) = CASE
        WHEN @pay_status = N'PARTIAL_FEE' THEN @final - @fee
        WHEN @pay_status = N'REFUNDED'    THEN @final
        ELSE 0
    END;

    DECLARE @sched DATETIME2(0) = dbo.fn_fe_dt(@d, @start);
    DECLARE @endat DATETIME2(0) = dbo.fn_fe_dt(@d, @end);
    DECLARE @lt BIGINT = dbo.fn_fe_staff(N'LT01');
    DECLARE @creator_id BIGINT = dbo.fn_fe_uid(@creator);

    IF @apt_id IS NULL
    BEGIN
        INSERT INTO dbo.appointments (
            appointment_code, customer_id, pet_id, booking_channel, counter_mode, created_by_user_id,
            scheduled_date, start_time, end_time, scheduled_at, end_at, total_duration_minutes, hold_expires_at,
            appointment_status, payment_timing, payment_status,
            checked_in_at, checked_in_by_user_id, no_show_marked_at,
            booked_weight_kg, counter_actual_weight_kg, counter_weighed_by, counter_weighed_at,
            subtotal_amount, preferred_surcharge_total, weight_adjustment_delta, final_total_amount,
            paid_amount, cancellation_fee, refunded_amount,
            cancelled_at, cancelled_by_user_id, cancel_source, cancel_reason,
            customer_note, internal_note
        )
        VALUES (
            @code, @cust, @pet_id, @channel, @mode, @creator_id,
            @d, @start, @end, @sched, @endat, @dur1 + ISNULL(@dur2, 0),
            CASE WHEN @status = N'HOLDING' THEN DATEADD(MINUTE, 10, @now) ELSE NULL END,
            @status, @timing, @pay_status,
            CASE WHEN @status IN (N'CHECKED_IN', N'IN_PROGRESS', N'COMPLETED') THEN DATEADD(MINUTE, -5, @sched) ELSE NULL END,
            CASE WHEN @status IN (N'CHECKED_IN', N'IN_PROGRESS', N'COMPLETED') THEN @lt ELSE NULL END,
            CASE WHEN @status = N'NO_SHOW' THEN DATEADD(MINUTE, 20, @sched) ELSE NULL END,
            @w,
            @counter_weight_kg,
            CASE WHEN @counter_weight_kg IS NOT NULL THEN @lt ELSE NULL END,
            CASE WHEN @counter_weight_kg IS NOT NULL THEN DATEADD(MINUTE, -3, @sched) ELSE NULL END,
            @sub, @sur, @w_delta, @final,
            @paid, @fee, @refund,
            CASE WHEN @status = N'CANCELLED' THEN DATEADD(HOUR, -2, @sched) ELSE NULL END,
            CASE WHEN @status = N'CANCELLED' THEN @creator_id ELSE NULL END,
            @cancel_source, @cancel_reason,
            @customer_note, @internal_note
        );

        SET @apt_id = SCOPE_IDENTITY();
    END

    DECLARE @item_st NVARCHAR(20) = CASE
        WHEN @status = N'COMPLETED'   THEN N'COMPLETED'
        WHEN @status = N'IN_PROGRESS' THEN N'IN_PROGRESS'
        WHEN @status = N'CANCELLED'   THEN N'CANCELLED'
        ELSE N'WAITING'
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.appointment_items WHERE appointment_id = @apt_id AND sequence_order = 1)
    BEGIN
        INSERT INTO dbo.appointment_items (
            appointment_id, service_id, sequence_order, assigned_staff_user_id,
            is_preferred_staff, preferred_staff_surcharge, booked_weight_tier_id, base_price_snapshot,
            adjusted_weight_tier_id, adjusted_base_price, line_final_amount,
            item_start_time, item_end_time, duration_minutes, item_status, care_step_stage,
            started_at, completed_at, completion_idempotency_key
        )
        VALUES (
            @apt_id, @id1, 1, dbo.fn_fe_staff(@staff1),
            @pref1, @sur1, @tier1, @price1,
            @adj_tier1, @adj_price1, @price1 + @sur1 + @w_delta,
            @start, @e1, @dur1, @item_st,
            CASE
                WHEN @kind1 = N'CARE' AND @status = N'COMPLETED'   THEN 4
                WHEN @kind1 = N'CARE' AND @status = N'IN_PROGRESS' THEN 2
                WHEN @kind1 = N'CARE' AND @status = N'CHECKED_IN'  THEN 1
                ELSE NULL
            END,
            CASE WHEN @item_st IN (N'IN_PROGRESS', N'COMPLETED') THEN @sched ELSE NULL END,
            CASE WHEN @item_st = N'COMPLETED' THEN dbo.fn_fe_dt(@d, @e1) ELSE NULL END,
            CASE WHEN @item_st = N'COMPLETED' THEN CONCAT(@code, N'-ITEM-1') ELSE NULL END
        );
    END

    IF @svc2 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.appointment_items WHERE appointment_id = @apt_id AND sequence_order = 2)
    BEGIN
        INSERT INTO dbo.appointment_items (
            appointment_id, service_id, sequence_order, assigned_staff_user_id,
            is_preferred_staff, preferred_staff_surcharge, booked_weight_tier_id, base_price_snapshot,
            line_final_amount, item_start_time, item_end_time, duration_minutes, item_status, care_step_stage,
            started_at, completed_at, completion_idempotency_key
        )
        VALUES (
            @apt_id, @id2, 2, dbo.fn_fe_staff(@staff2),
            @pref2, @sur2, @tier2, @price2,
            @price2 + @sur2, @e1, @e2, @dur2, @item_st,
            CASE
                WHEN @kind2 = N'CARE' AND @status = N'COMPLETED'   THEN 4
                WHEN @kind2 = N'CARE' AND @status = N'IN_PROGRESS' THEN 2
                WHEN @kind2 = N'CARE' AND @status = N'CHECKED_IN'  THEN 1
                ELSE NULL
            END,
            CASE WHEN @item_st IN (N'IN_PROGRESS', N'COMPLETED') THEN dbo.fn_fe_dt(@d, @e1) ELSE NULL END,
            CASE WHEN @item_st = N'COMPLETED' THEN @endat ELSE NULL END,
            CASE WHEN @item_st = N'COMPLETED' THEN CONCAT(@code, N'-ITEM-2') ELSE NULL END
        );
    END
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_fe_seed_stock
    @sku       NVARCHAR(60),
    @type      NVARCHAR(25),
    @qty_delta INT,
    @def_delta INT,
    @ref_type  NVARCHAR(35),
    @ref_id    BIGINT,
    @doc_user  BIGINT,
    @apt_id    BIGINT,
    @actor     BIGINT,
    @reason    NVARCHAR(500),
    @idem      NVARCHAR(120),
    @at        DATETIME2(0)
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM dbo.stock_movements WHERE idempotency_key = @idem)
        RETURN;

    DECLARE @pid BIGINT, @before INT;
    SELECT @pid = product_id, @before = stock_quantity
    FROM dbo.products
    WHERE sku = @sku;

    IF @pid IS NULL
        THROW 53104, N'Khong tim thay san pham theo SKU khi ghi so cai kho.', 1;

    DECLARE @after INT = @before + @qty_delta;
    IF @after < 0
        THROW 53105, N'Ton kho sau bien dong bi am.', 1;

    INSERT INTO dbo.stock_movements (
        product_id, movement_type, quantity_delta, defective_quantity_delta,
        stock_before, stock_after, doctor_user_id, appointment_id,
        reference_type, reference_id, idempotency_key, reason, created_by_user_id, created_at
    )
    VALUES (
        @pid, @type, @qty_delta, @def_delta,
        @before, @after, @doc_user, @apt_id,
        @ref_type, @ref_id, @idem, @reason, @actor, @at
    );

    UPDATE dbo.products
    SET stock_quantity     = @after,
        defective_quantity = defective_quantity + @def_delta,
        updated_at         = @at
    WHERE product_id = @pid;
END;
GO

-- ============================================================================
-- MAIN SEED TRANSACTION (DAG TIER 1 -> TIER 8)
-- ============================================================================
SET XACT_ABORT ON;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @now DATETIME2(0) = DATEADD(HOUR, 7, SYSUTCDATETIME());

    -- Verified bcryptjs (10 salt rounds) hashes matching backend/src/services/auth.service.js
    DECLARE @pwd_ad   NVARCHAR(500) = N'$2a$10$AvvxAn3bZi7m0KbT7p7rzOyQOkqoJVG5BE5A44hhcIgOdgvkecSRG'; -- Admin@123
    DECLARE @pwd_ql   NVARCHAR(500) = N'$2a$10$4OxT57.IMlGpnshlWngG4.hLn0hh0duwrApRKAqdcXtmYYUOxvDRG'; -- Manager@123
    DECLARE @pwd_bs   NVARCHAR(500) = N'$2a$10$Th7HZWWdm95f/boaBwyw6eaQqPUJa.J9q/w.qGpZDLXShYzs2UFQe'; -- Vet@123
    DECLARE @pwd_cs   NVARCHAR(500) = N'$2a$10$o1haibmC4QzFs1av.EBpm.pqD3fSODhS8.W00G/Q943HwvgTB4V6O'; -- Spa@123
    DECLARE @pwd_lt   NVARCHAR(500) = N'$2a$10$sv9UhnPyVULKso9KuW9VIOt/ekEkiJxws3gkJzFQTiSJURb9yxt9S'; -- Reception@123
    DECLARE @pwd_sup  NVARCHAR(500) = N'$2a$10$AZuN71vbIaJiARKFn7uRaOIX.X4vEmBsenitnu/g6grV.NtRoxKyi'; -- Supplier@123
    DECLARE @pwd_kh   NVARCHAR(500) = N'$2a$10$W5aTnMmFG56fc16H4Mdjhu98zAwx.X5JXQFEmIar8rBpG4qln3142'; -- Customer@123

    -- ========================================================================
    -- TIER 1: clinic_holidays (Master Seed handles roles, permissions, species, categories)
    -- ========================================================================
    INSERT INTO dbo.clinic_holidays (holiday_date, holiday_name, note)
    SELECT v.d, v.n, v.note
    FROM (VALUES
        (CAST('2026-12-25' AS DATE), N'Lễ Giáng Sinh & Khử khuẩn định kỳ', N'Đóng cửa toàn trung tâm theo lịch định kỳ cuối năm'),
        (CAST('2027-01-01' AS DATE), N'Tết Dương lịch 2027',               N'Nghỉ lễ quốc gia'),
        (CAST('2027-02-06' AS DATE), N'Nghỉ Tết Nguyên Đán (29 Tết)',      N'Nghỉ lễ cổ truyền'),
        (CAST('2027-02-08' AS DATE), N'Mùng 2 Tết Nguyên Đán',             N'Nghỉ lễ cổ truyền (tránh Chủ Nhật 07/02)'),
        (CAST('2027-04-30' AS DATE), N'Ngày Giải phóng miền Nam',          N'Nghỉ lễ quốc gia'),
        (CAST('2027-05-01' AS DATE), N'Ngày Quốc tế Lao động',             N'Nghỉ lễ quốc gia'),
        (CAST('2027-09-02' AS DATE), N'Quốc khánh 2/9',                    N'Nghỉ lễ quốc gia')
    ) v(d, n, note)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.clinic_holidays ch WHERE ch.holiday_date = v.d);

    -- ========================================================================
    -- TIER 2: users & pet_breeds (FE additions)
    -- ========================================================================
    INSERT INTO dbo.users (
        user_code, role_id, full_name, email, phone_number, password_hash, avatar_url, account_status, is_email_verified
    )
    SELECT
        v.uc, r.role_id, v.fn, v.em, v.ph, v.pw, v.av, v.st,
        CASE WHEN v.st = N'WALK_IN' THEN 0 ELSE 1 END
    FROM (VALUES
        -- Admin & Manager
        (N'USR-FE-AD01',  N'AD',   N'Animora Administrator',             N'admin@animora.vn',          N'0900000001', @pwd_ad,  N'/assets/staff/staff-ad01-admin.jpg',           N'ACTIVE'),
        (N'USR-FE-QL01',  N'QL',   N'Animora Manager',                   N'manager@animora.vn',        N'0908888999', @pwd_ql,  N'/assets/staff/staff-ql01-manager.jpg',         N'ACTIVE'),
        -- 4 Doctors (BS)
        (N'USR-FE-BS01',      N'BS',   N'BS. Nguyễn Văn Tuấn Anh',           N'vet@animora.vn',            N'0912345678', @pwd_bs,  N'/assets/staff/staff-bs01-tuan-anh.jpg',        N'ACTIVE'),
        (N'USR-FE-BS02',      N'BS',   N'BS. Phan Thị Đình Thùy',            N'vet.thuy@animora.vn',       N'0977889900', @pwd_bs,  N'/assets/staff/staff-bs02-dinh-thuy.jpg',       N'ACTIVE'),
        (N'USR-FE-BS03',      N'BS',   N'BS. Ngô Phước Toàn',                N'vet.phuong@animora.vn',     N'0905667889', @pwd_bs,  N'/assets/staff/staff-bs03-phuoc-toan.jpg',      N'ACTIVE'),
        (N'USR-20261130-5583',N'BS',   N'BS. Nguyễn Tuấn Anh',               N'bs1@animora.vn',            N'0905123123', @pwd_bs,  N'/assets/staff/staff-bs04-nguyen-tuan-anh.jpg', N'ACTIVE'),
        -- 2 Care Staff (NVCS) - keeps Phan Thị Đình Thùy exclusively on staff role
        (N'USR-FE-CS01',  N'NVCS', N'Phan Thị Đình Thùy',                N'spa@animora.vn',            N'0938765432', @pwd_cs,  N'/assets/staff/staff-nvcs01-dinh-thuy.jpg',     N'ACTIVE'),
        (N'USR-FE-CS02',  N'NVCS', N'Nguyễn Văn Tuấn Anh',               N'care2@animora.vn',          N'0934556778', @pwd_cs,  N'/assets/staff/staff-nvcs02-tuan-anh.jpg',      N'ACTIVE'),
        -- 1 Receptionist (LT) - phone normalized to 0909112334 avoiding 0987654321 collision
        (N'USR-FE-LT01',  N'LT',   N'LT. Phan Thị Đình Thùy',            N'receptionist@animora.vn',   N'0909112334', @pwd_lt,  N'/assets/staff/staff-lt01-dinh-thuy.jpg',       N'ACTIVE'),
        -- 3 Suppliers (SUP) - 10-digit VN phone numbers
        (N'USR-FE-SUP01', N'SUP',  N'Công ty TNHH Royal Canin Việt Nam', N'supplier@animora.vn',       N'0902822445', @pwd_sup, NULL,                                            N'ACTIVE'),
        (N'USR-FE-SUP02', N'SUP',  N'Công ty CP Dược Thú Y Vemedim',     N'supply@vemedim.vn',         N'0902910112', @pwd_sup, NULL,                                            N'ACTIVE'),
        (N'USR-FE-SUP03', N'SUP',  N'Petcare Accessories Co.',           N'orders@petcare-acc.vn',     N'0903772889', @pwd_sup, NULL,                                            N'ACTIVE'),
        -- Web Customers (KH)
        (N'USR-FE-KH01',  N'KH',   N'Phan Thị Đình Thùy',                N'user@animora.vn',           N'0901000001', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH02',  N'KH',   N'Phan Thị Đình Thùy',                N'phanthidinhthuy6@gmail.com',N'0337203332', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH03',  N'KH',   N'Nguyễn Minh Anh',                   N'minhanh@animora.vn',        N'0901234567', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH04',  N'KH',   N'Hoàng Văn Tuấn',                    N'tuan.hoangvan@yahoo.com',   N'0988776655', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH05',  N'KH',   N'Lê Thị Thảo Linh',                  N'linhle.thaothao@gmail.com', N'0912348899', @pwd_kh,  NULL,                                            N'LOCKED'),
        (N'USR-FE-KH06',  N'KH',   N'Đỗ Quốc Bảo',                       N'quocbao.do@outlook.com',    N'0933445566', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH07',  N'KH',   N'Đặng Quốc Minh',                    N'dangquocminh@gmail.com',    N'0988123990', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH08',  N'KH',   N'Trần Anh Tuấn',                     N'anhtuan.tran@gmail.com',    N'0903112233', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH09',  N'KH',   N'Nguyễn Thảo My',                    N'thaomy.nguyen@gmail.com',   N'0918334455', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH10',  N'KH',   N'Lê Hoàng Long',                     N'hoanglong.le@gmail.com',    N'0932778899', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH11',  N'KH',   N'Vũ Bích Ngọc',                      N'bichngoc.vu@gmail.com',     N'0987654321', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH12',  N'KH',   N'Phạm Hải Đăng',                     N'haidang.pham@gmail.com',    N'0971223344', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH13',  N'KH',   N'Đỗ Mai Khanh',                      N'maikhanh.do@gmail.com',     N'0944556677', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH14',  N'KH',   N'Trần Minh Quân',                    N'minhquan.tran@gmail.com',   N'0903456789', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH15',  N'KH',   N'Lê Minh Châu',                      N'minhchau.le@gmail.com',     N'0905112244', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH16',  N'KH',   N'Vũ Hoàng Nam',                      N'hoangnam.vu@gmail.com',     N'0905112255', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH17',  N'KH',   N'Phạm Bảo Ngọc',                     N'baongoc.pham@gmail.com',    N'0905112266', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH18',  N'KH',   N'Lê Hoài Anh',                       N'hoaianh.le@gmail.com',      N'0905112277', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH19',  N'KH',   N'Hoàng Gia Bảo',                     N'giabao.hoang@gmail.com',    N'0905112288', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH20',  N'KH',   N'Phạm Thanh Hằng',                   N'thanhhang.pham@gmail.com',  N'0905112299', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH21',  N'KH',   N'Nguyễn Minh Khôi',                  N'minhkhoi@gmail.com',        N'0909203332', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH22',  N'KH',   N'Trần Thảo Vy',                      N'thaovy.tran@gmail.com',     N'0938411229', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH23',  N'KH',   N'Lê Hoàng Gia',                      N'hoanggia.le@gmail.com',     N'0912888456', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH24',  N'KH',   N'Phạm Hữu Đạt',                      N'huudat.pham@gmail.com',     N'0977223891', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH25',  N'KH',   N'Trần Quốc Bảo',                     N'quocbao.tran@gmail.com',    N'0918234562', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH26',  N'KH',   N'Lê Ngọc Hân',                       N'ngochan.le@gmail.com',      N'0937890123', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH27',  N'KH',   N'Huỳnh Bảo Ngọc',                    N'baongoc.huynh@gmail.com',   N'0908554332', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH28',  N'KH',   N'Nguyễn Phương Linh',                N'phuonglinh.nguyen@gmail.com',N'0904331882',@pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH29',  N'KH',   N'Phạm Bảo Châu',                     N'baochau.pham@gmail.com',    N'0975440219', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH30',  N'KH',   N'Hoàng Minh Quân',                   N'minhquan.hoang@gmail.com',  N'0907518264', @pwd_kh,  NULL,                                            N'ACTIVE'),
        (N'USR-FE-KH31',  N'KH',   N'Dương Thảo Nhi',                    N'thaonhi.duong@gmail.com',   N'0988990112', @pwd_kh,  NULL,                                            N'ACTIVE'),
        -- Walk-in Customers (WALK_IN, password_hash = NULL, email = NULL)
        (N'USR-FE-WI01',  N'KH',   N'Cô Nguyễn Thị Bạch Tuyết',          NULL,                         N'0915888999', NULL,     NULL,                                            N'WALK_IN'),
        (N'USR-FE-WI02',  N'KH',   N'Chú Lê Văn Hòa',                    NULL,                         N'0984111222', NULL,     NULL,                                            N'WALK_IN'),
        (N'USR-FE-WI03',  N'KH',   N'Võ Thanh Trúc',                     NULL,                         N'0982667889', NULL,     NULL,                                            N'WALK_IN'),
        (N'USR-FE-WI05',  N'KH',   N'Lê Minh Tú',                        NULL,                         N'0916774520', NULL,     NULL,                                            N'WALK_IN'),
        (N'USR-FE-WI06',  N'KH',   N'Trần Gia Huy',                      NULL,                         N'0939612408', NULL,     NULL,                                            N'WALK_IN')
    ) v(uc, rc, fn, em, ph, pw, av, st)
    INNER JOIN dbo.roles r ON r.role_code = v.rc
    WHERE NOT EXISTS (SELECT 1 FROM dbo.users u WHERE u.user_code = v.uc)
      AND (v.em IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.users u WHERE u.email = v.em))
      AND (v.ph IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.users u WHERE u.phone_number = v.ph));

    -- Additional FE breeds missing from Animora.sql Master Seed (idempotent)
    INSERT INTO dbo.pet_breeds (species_id, breed_name)
    SELECT s.species_id, v.b
    FROM (VALUES
        (N'DOG',    N'Shiba Inu'),
        (N'DOG',    N'Samoyed'),
        (N'DOG',    N'Bull Pháp'),
        (N'DOG',    N'Pug'),
        (N'CAT',    N'Scottish Fold'),
        (N'CAT',    N'Mèo Mỹ lông ngắn'),
        (N'CAT',    N'Ragdoll'),
        (N'RODENT', N'Hamster Syrian'),
        (N'RABBIT', N'Thỏ Mini Lop')
    ) v(sc, b)
    INNER JOIN dbo.pet_species s ON s.species_code = v.sc
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.pet_breeds pb WHERE pb.species_id = s.species_id AND pb.breed_name = v.b
    );

    -- ========================================================================
    -- TIER 3: staff_profiles, salary_audit_logs, suppliers, customers,
    --         system_notifications, system_audit_logs
    -- ========================================================================
    INSERT INTO dbo.staff_profiles (
        user_id, staff_code, staff_role, employment_type, specialization, license_number, license_verified, biography, hire_date, current_salary
    )
    SELECT
        u.user_id, v.sc, v.sr, N'FULL_TIME', v.spec, v.lic, v.lic_v, v.bio, v.hd, v.sal
    FROM (VALUES
        (N'USR-FE-QL01', N'QL01',   N'QL',   N'Quản lý vận hành phòng khám', NULL, CAST(0 AS BIT),
         N'Điều phối nhân sự, kho thuốc, đơn nhập PO và giám sát chất lượng dịch vụ Animora.', CAST('2026-01-05' AS DATE), NULL),
        (N'USR-FE-BS01', N'BS01',   N'BS',   N'Nội khoa & Da liễu (CCHN-TY-79-002488)', N'CCHN-TY-79-002488', CAST(1 AS BIT),
         N'Bác sĩ thú y chính phụ trách khám tổng quát, chẩn đoán lâm sàng và điều trị nội khoa.', CAST('2026-01-02' AS DATE), CAST(18500000 AS DECIMAL(15,2))),
        (N'USR-FE-BS02', N'BS02',   N'BS',   N'Tiêm phòng & Thú nhỏ (CCHN-TY-79-003112)', N'CCHN-TY-79-003112', CAST(1 AS BIT),
         N'Chuyên sâu phác đồ tiêm chủng, ký sinh trùng và chăm sóc thỏ/chuột cảnh.', CAST('2026-01-08' AS DATE), CAST(17000000 AS DECIMAL(15,2))),
        (N'USR-FE-BS03', N'BS03',   N'BS',   N'Ngoại khoa & Chẩn đoán hình ảnh (CCHN-TY-79-002945)', N'CCHN-TY-79-002945', CAST(1 AS BIT),
         N'Bác sĩ phụ trách siêu âm, xét nghiệm lâm sàng và chăm sóc nha khoa.', CAST('2026-01-12' AS DATE), CAST(17500000 AS DECIMAL(15,2))),
        (N'USR-20261130-5583', N'BS-776712', N'BS', N'Ngoại khoa (CCHN-YY-149-234)', N'CCHN-YY-149-234', CAST(1 AS BIT),
         N'Bác sĩ thú y tận tâm với quy trình Fear-Free cho Chó, Mèo, Chuột và Thỏ.', CAST('2026-01-18' AS DATE), CAST(16500000 AS DECIMAL(15,2))),
        (N'USR-FE-CS01', N'NVCS01', N'NVCS', N'Spa thảo mộc & Chăm sóc da lông', NULL, CAST(0 AS BIT),
         N'Chuyên viên chăm sóc thú cưng kinh nghiệm 5 năm, chuyên tắm trị liệu và gỡ rối.', CAST('2026-01-10' AS DATE), CAST(10500000 AS DECIMAL(15,2))),
        (N'USR-FE-CS02', N'NVCS02', N'NVCS', N'Cắt tỉa tạo kiểu & Vệ sinh', NULL, CAST(0 AS BIT),
         N'Chuyên viên tạo kiểu lông Poodle/Corgi/Samoyed và chăm sóc bé nhạy cảm.', CAST('2026-01-15' AS DATE), CAST(10000000 AS DECIMAL(15,2))),
        (N'USR-FE-LT01', N'LT01',   N'LT',   N'Điều phối quầy Lễ tân & Thu ngân', NULL, CAST(0 AS BIT),
         N'Phụ trách tiếp đón, check-in, cân thực tế và xuất hóa đơn thanh toán.', CAST('2026-01-06' AS DATE), CAST(9500000 AS DECIMAL(15,2)))
    ) v(uc, sc, sr, spec, lic, lic_v, bio, hd, sal)
    INNER JOIN dbo.users u ON u.user_code = v.uc
    WHERE NOT EXISTS (SELECT 1 FROM dbo.staff_profiles sp WHERE sp.staff_code = v.sc);

    -- Salary audit log (sal-log-1: QL01 adjusted BS01 from 17.5M -> 18.5M)
    DECLARE @ql01 BIGINT = dbo.fn_fe_uid(N'USR-FE-QL01');
    DECLARE @ad01 BIGINT = dbo.fn_fe_uid(N'USR-FE-AD01');
    DECLARE @bs01 BIGINT = dbo.fn_fe_uid(N'USR-FE-BS01');
    DECLARE @bs02 BIGINT = dbo.fn_fe_uid(N'USR-FE-BS02');
    DECLARE @bs03 BIGINT = dbo.fn_fe_uid(N'USR-FE-BS03');
    DECLARE @bs04 BIGINT = dbo.fn_fe_uid(N'USR-20261130-5583');
    DECLARE @cs01 BIGINT = dbo.fn_fe_uid(N'USR-FE-CS01');
    DECLARE @cs02 BIGINT = dbo.fn_fe_uid(N'USR-FE-CS02');
    DECLARE @lt01 BIGINT = dbo.fn_fe_uid(N'USR-FE-LT01');

    IF NOT EXISTS (
        SELECT 1 FROM dbo.salary_audit_logs
        WHERE target_user_id = @bs01 AND new_salary = 18500000 AND changed_by_user_id = @ql01
    )
    BEGIN
        INSERT INTO dbo.salary_audit_logs (target_user_id, old_salary, new_salary, reason, changed_by_user_id, created_at)
        VALUES (
            @bs01, 17500000, 18500000,
            N'Điều chỉnh bậc lương định kỳ Q4/2026 theo đánh giá chuyên môn',
            @ql01, DATEADD(DAY, -26, @now)
        );
    END

    -- Suppliers (at most ONE is_default_pharma = 1 globally -> SUP-VMD)
    DECLARE @has_def_pharma BIT = CASE WHEN EXISTS (SELECT 1 FROM dbo.suppliers WHERE is_default_pharma = 1) THEN 1 ELSE 0 END;

    INSERT INTO dbo.suppliers (
        user_id, supplier_code, supplier_name, contact_person, phone_number, email, address, tax_code, is_default_pharma
    )
    SELECT
        u.user_id, v.sc, v.sn, v.cp, v.ph, v.em, v.addr, v.tax,
        CASE WHEN v.sc = N'SUP-VMD' AND @has_def_pharma = 0 THEN 1 ELSE 0 END
    FROM (VALUES
        (N'USR-FE-SUP01', N'SUP-ROYAL',   N'Công ty TNHH Royal Canin Việt Nam', N'Lê Minh Tuấn',
         N'0902822445', N'b2b.vn@royalcanin.com', N'KCN Tân Bình, Quận Tân Phú, TP.HCM',      N'0312001122'),
        (N'USR-FE-SUP02', N'SUP-VMD',     N'Công ty CP Dược Thú Y Vemedim',     N'Nguyễn Thị Phương Mai',
         N'0902910112', N'supply@vemedim.vn',     N'Tòa nhà Mê Linh Point, Quận 1, TP.HCM',     N'1800154321'),
        (N'USR-FE-SUP03', N'SUP-PETCARE', N'Petcare Accessories Co.',           N'Trần Anh Khoa',
         N'0903772889', N'orders@petcare-acc.vn', N'Keangnam Landmark 72, Cầu Giấy, Hà Nội',    N'0109887766')
    ) v(uc, sc, sn, cp, ph, em, addr, tax)
    INNER JOIN dbo.users u ON u.user_code = v.uc
    WHERE NOT EXISTS (SELECT 1 FROM dbo.suppliers s WHERE s.supplier_code = v.sc);

    -- Customers (Web + LOCKED + POSTPAID_LOCKED + WALK_IN)
    INSERT INTO dbo.customers (
        user_id, is_walk_in, gender, default_address,
        is_postpaid_locked, postpaid_locked_at, postpaid_lock_reason
    )
    SELECT
        u.user_id,
        CASE WHEN u.account_status = N'WALK_IN' THEN 1 ELSE 0 END,
        v.gender,
        v.addr,
        CASE WHEN u.user_code = N'USR-FE-KH07' THEN 1 ELSE 0 END,
        CASE WHEN u.user_code = N'USR-FE-KH07' THEN DATEADD(DAY, -5, @now) ELSE NULL END,
        CASE WHEN u.user_code = N'USR-FE-KH07'
             THEN N'Chạm mốc 2 vi phạm trong 90 ngày (Hủy muộn trả sau & Không đến quá 15 phút).'
             ELSE NULL END
    FROM dbo.users u
    INNER JOIN dbo.roles r ON r.role_id = u.role_id
    LEFT JOIN (VALUES
        (N'USR-FE-KH01', N'FEMALE', N'45 Lê Lợi, Phường Bến Nghé, Quận 1, TP.HCM'),
        (N'USR-FE-KH02', N'FEMALE', N'128 Nguyễn Trãi, Phường Bến Thành, Quận 1, TP.HCM'),
        (N'USR-FE-KH03', N'FEMALE', N'22 Hai Bà Trưng, Quận 1, TP.HCM'),
        (N'USR-FE-KH04', N'MALE',   N'89 Võ Văn Tần, Quận 3, TP.HCM'),
        (N'USR-FE-KH05', N'FEMALE', N'14 Phan Xích Long, Quận Phú Nhuận, TP.HCM'),
        (N'USR-FE-KH06', N'MALE',   N'72 Điện Biên Phủ, Quận Bình Thạnh, TP.HCM'),
        (N'USR-FE-KH07', N'MALE',   N'305 Cách Mạng Tháng 8, Quận 10, TP.HCM'),
        (N'USR-FE-KH08', N'MALE',   N'18 Trần Hưng Đạo, Quận 1, TP.HCM'),
        (N'USR-FE-KH09', N'FEMALE', N'56 Nguyễn Thị Minh Khai, Quận 3, TP.HCM'),
        (N'USR-FE-KH10', N'MALE',   N'99 Pasteur, Quận 1, TP.HCM'),
        (N'USR-FE-KH11', N'FEMALE', N'112 Lý Tự Trọng, Quận 1, TP.HCM'),
        (N'USR-FE-KH12', N'MALE',   N'210 Cộng Hòa, Quận Tân Bình, TP.HCM'),
        (N'USR-FE-KH13', N'FEMALE', N'77 Trường Chinh, Quận Tân Bình, TP.HCM')
    ) v(uc, gender, addr) ON v.uc = u.user_code
    WHERE r.role_code = N'KH'
      AND NOT EXISTS (SELECT 1 FROM dbo.customers c WHERE c.user_id = u.user_id);

    -- System notifications (SEED_NOTIFICATIONS + DEFAULT_MANAGER_NOTIFICATIONS) — per-row idempotent
    INSERT INTO dbo.system_notifications (
        recipient_user_id, severity, notification_type, title, content, reference_type, reference_id, is_read
    )
    SELECT v.uid, v.sev, v.ntype, v.title, v.cnt, v.rtype, v.rid, v.isread
    FROM (VALUES
        (@bs01, N'INFO',    N'NEW_BOOKING',      N'Lịch hẹn mới cần xác nhận',
         N'Khách Vũ Bích Ngọc vừa đặt khám sức khỏe cho bé Chibi vào ngày mai.', N'FE_SEED', N'notif-01', 0),
        (@bs01, N'WARNING', N'BOOKING_CHANGED',  N'Yêu cầu đổi giờ hẹn từ khách',
         N'Khách Trần Anh Tuấn xin dời lịch bé Rocky sang 15:30 cùng ngày.',     N'FE_SEED', N'notif-02', 0),
        (@bs01, N'INFO',    N'SHIFT_RESULT',     N'Đã duyệt đơn xin nghỉ phép',
         N'Manager đã phê duyệt đơn xin nghỉ phép ngày hành chính của bạn.',     N'FE_SEED', N'notif-03', 1),
        (@cs01, N'INFO',    N'NEW_BOOKING',      N'Lịch hẹn Spa mới cần tiếp nhận',
         N'Khách Trần Anh Tuấn vừa đặt vệ sinh toàn diện cho bé Bơ.',            N'FE_SEED', N'notif-spa-01', 0),
        (@cs02, N'INFO',    N'NEW_BOOKING',      N'Lịch hẹn Spa mới được gán',
         N'Khách Trần Anh Tuấn vừa đặt Gói Spa Tắm & Dưỡng cho bé Rocky.',       N'FE_SEED', N'notif-pt-01', 0),
        (@ql01, N'URGENT',  N'EMERGENCY_LEAVE',  N'Đơn nghỉ đột xuất cần điều phối',
         N'Có 2 lịch hẹn chọn đích danh (+10%) đang ở trạng thái Cần điều phối.', N'FE_SEED', N'm-notif-1', 0),
        (@ql01, N'WARNING', N'RESTOCK_PROPOSAL', N'Đề xuất nhập bổ sung thuốc từ BS',
         N'BS. Nguyễn Văn Tuấn Anh đề xuất nhập thêm Meloxicam Oral Suspension 15ml.',  N'FE_SEED', N'm-notif-2', 0)
    ) v(uid, sev, ntype, title, cnt, rtype, rid, isread)
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.system_notifications sn
        WHERE sn.recipient_user_id = v.uid
          AND sn.notification_type = v.ntype
          AND sn.title = v.title
    );

    -- System audit logs (valid audit_group + ISJSON = 1) — per-row idempotent
    INSERT INTO dbo.system_audit_logs (
        actor_user_id, actor_role, audit_group, action_type, entity_name, entity_id, old_values, new_values, reason
    )
    SELECT v.actor, v.arole, v.agrp, v.act, v.ename, v.eid, v.oldv, v.newv, v.rsn
    FROM (VALUES
        (@ad01, N'AD', N'HR_ADMIN',      N'LOCK_CUSTOMER_ACCOUNT', N'fe_seed_marker', N'seed-aud-1',
         N'{"status":"ACTIVE"}', N'{"status":"LOCKED"}',
         N'Tài khoản tạo nhiều đơn đặt lịch ảo liên tiếp gây ảnh hưởng lịch bác sĩ'),
        (@ql01, N'QL', N'HR_ADMIN',      N'SALARY_ADJUSTMENT',     N'staff_profiles', N'BS01',
         N'{"current_salary":17500000}', N'{"current_salary":18500000}',
         N'Điều chỉnh bậc lương định kỳ Q4/2026 theo đánh giá chuyên môn'),
        (@lt01, N'LT', N'BOOKING_POS',   N'WALK_IN_ONBOARD',       N'customers',      N'USR-FE-WI01',
         NULL, N'{"is_walk_in":true,"phone":"0915888999"}',
         N'Tạo hồ sơ khách vãng lai tại quầy kèm bé Lu'),
        (@bs01, N'BS', N'CLINICAL_CARE', N'MEDICAL_LOCK_PET',      N'pets',           N'PET-FE-0001',
         N'{"medical_locked":0}', N'{"medical_locked":1}',
         N'Khóa 4 trường y tế sau khi thăm khám lâm sàng')
    ) v(actor, arole, agrp, act, ename, eid, oldv, newv, rsn)
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.system_audit_logs sal
        WHERE sal.actor_user_id = v.actor
          AND sal.action_type = v.act
          AND sal.entity_name = v.ename
          AND sal.entity_id = v.eid
    );

    -- ========================================================================
    -- TIER 4: customer_addresses, pets, pet_customer_notes, products, vouchers,
    --         user_vouchers, extra_shifts, leave_requests, purchase_orders, ai_conversations
    -- ========================================================================
    INSERT INTO dbo.customer_addresses (
        customer_id, address_label, recipient_name, recipient_phone, address_line, ward, district, province, is_default
    )
    SELECT
        dbo.fn_fe_cust(v.uc), v.lbl, u.full_name, u.phone_number, v.line, v.ward, v.dist, N'TP. Hồ Chí Minh', 1
    FROM (VALUES
        (N'USR-FE-KH01', N'Nhà riêng', N'45 Lê Lợi',          N'Phường Bến Nghé',  N'Quận 1'),
        (N'USR-FE-KH02', N'Nhà riêng', N'128 Nguyễn Trãi',    N'Phường Bến Thành', N'Quận 1'),
        (N'USR-FE-KH03', N'Văn phòng', N'22 Hai Bà Trưng',    N'Phường Bến Nghé',  N'Quận 1'),
        (N'USR-FE-KH04', N'Nhà riêng', N'89 Võ Văn Tần',      N'Phường Võ Thị Sáu',N'Quận 3'),
        (N'USR-FE-KH06', N'Nhà riêng', N'72 Điện Biên Phủ',   N'Phường 17',        N'Quận Bình Thạnh'),
        (N'USR-FE-KH07', N'Nhà riêng', N'305 Cách Mạng Tháng 8', N'Phường 12',     N'Quận 10')
    ) v(uc, lbl, line, ward, dist)
    INNER JOIN dbo.users u ON u.user_code = v.uc
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.customer_addresses ca
        WHERE ca.customer_id = dbo.fn_fe_cust(v.uc) AND ca.is_default = 1 AND ca.is_active = 1
    );

    -- Pets (4 canonical species, zero microchip, valid medical_locked & is_hidden consistency)
    INSERT INTO dbo.pets (
        pet_code, customer_id, species_id, breed_id, pet_name, gender, birth_date, coat_color,
        weight_kg, weight_source, allergies, special_behaviors, neutered_status,
        medical_locked, medical_locked_by, medical_locked_at,
        is_hidden, hidden_reason, hidden_by_user_id, hidden_at,
        created_by_user_id
    )
    SELECT
        v.pc,
        dbo.fn_fe_cust(v.uc),
        sp.species_id,
        pb.breed_id,
        v.pname,
        v.gen,
        v.dob,
        v.coat,
        v.w,
        v.ws,
        v.alg,
        v.beh,
        v.neu,
        v.ml,
        CASE WHEN v.ml = 1 THEN @bs01 ELSE NULL END,
        CASE WHEN v.ml = 1 THEN DATEADD(DAY, -10, @now) ELSE NULL END,
        v.hid,
        CASE WHEN v.hid = 1 THEN v.hreason ELSE NULL END,
        CASE WHEN v.hid = 1 THEN dbo.fn_fe_uid(v.uc) ELSE NULL END,
        CASE WHEN v.hid = 1 THEN DATEADD(DAY, -18, @now) ELSE NULL END,
        dbo.fn_fe_uid(v.uc)
    FROM (VALUES
        -- petProfilesData.ts (6 pets)
        (N'PET-FE-0001', N'USR-FE-KH01', N'CAT',    N'Scottish Fold',          N'Mây Mây',    N'FEMALE', CAST('2024-03-14' AS DATE), N'Trắng kem ánh xám bạc',
         CAST(3.80 AS DECIMAL(6,2)),  N'DOCTOR_VERIFIED',      N'Dị ứng hải sản có vỏ (tôm, cua)',          N'Hiền lành, hơi sợ tiếng máy sấy lớn', N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0002', N'USR-FE-KH14', N'DOG',    N'Golden Retriever',       N'Bơ',         N'MALE',   CAST('2024-09-20' AS DATE), N'Vàng mật ong óng ả',
         CAST(24.50 AS DECIMAL(6,2)), N'DOCTOR_VERIFIED',      N'Không có',                                   N'Thân thiện, dễ hợp tác khi khám',    N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0003', N'USR-FE-KH15', N'RABBIT', N'Thỏ Hà Lan (Holland Lop)', N'Bông Gòn', N'FEMALE', CAST('2025-06-10' AS DATE), N'Trắng tuyết pha kem',
         CAST(1.60 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Nhạy cảm với cỏ linh lăng khô nhiều bụi',   N'Dễ giật mình khi bế đột ngột',       N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0004', N'USR-FE-KH16', N'RODENT', N'Hamster Syrian',         N'Hạt Dẻ',     N'MALE',   CAST('2025-09-05' AS DATE), N'Nâu hạt dẻ bụng trắng',
         CAST(0.14 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Hoạt động mạnh vào buổi tối',        N'INTACT',   0, 0, NULL),
        (N'PET-FE-0005', N'USR-FE-KH17', N'RABBIT', N'Thỏ Mini Lop',           N'Mây Trắng',  N'MALE',   CAST('2025-02-18' AS DATE), N'Trắng sữa viền tai xám',
         CAST(1.40 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Nhút nhát với người lạ',             N'INTACT',   0, 0, NULL),
        (N'PET-FE-0006', N'USR-FE-KH18', N'DOG',    N'Poodle',                 N'Mochi',      N'FEMALE', CAST('2025-05-12' AS DATE), N'Nâu mơ (Apricot)',
         CAST(4.20 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Dị ứng đạm thịt bò',                         N'Nhạy cảm khi cắt móng',              N'NEUTERED', 0, 0, NULL),

        -- customersData.ts + receptionist/types.ts pets
        (N'PET-FE-0007', N'USR-FE-KH02', N'DOG',    N'Corgi',                  N'Bơ',         N'MALE',   CAST('2024-02-10' AS DATE), N'Vàng trắng',
         CAST(11.20 AS DECIMAL(6,2)), N'DOCTOR_VERIFIED',      N'Không có',                                   N'Hoạt bát, thích được khen thưởng',   N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0008', N'USR-FE-KH02', N'CAT',    N'Anh lông ngắn',          N'Sữa',        N'FEMALE', CAST('2024-07-01' AS DATE), N'Xám xanh',
         CAST(4.30 AS DECIMAL(6,2)),  N'DOCTOR_VERIFIED',      N'Không có',                                   N'Trầm tính, sợ tiếng ồn lớn',         N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0009', N'USR-FE-KH03', N'CAT',    N'Ba Tư',                  N'Miu Miu',    N'FEMALE', CAST('2024-05-15' AS DATE), N'Trắng muốt',
         CAST(4.20 AS DECIMAL(6,2)),  N'DOCTOR_VERIFIED',      N'Nhạy cảm sữa tắm hương liệu nồng',          N'Ưa sạch sẽ, dễ chải lông',           N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0010', N'USR-FE-KH03', N'CAT',    N'Anh lông ngắn',          N'Cà Phê',     N'MALE',   CAST('2023-08-12' AS DATE), N'Nâu socola',
         CAST(4.90 AS DECIMAL(6,2)),  N'DOCTOR_VERIFIED',      N'Không có',                                   N'Ít vận động',                        N'NEUTERED', 1, 1, N'Chuyển bé sang nuôi tại nhà ông bà ngoại ở quê'),
        (N'PET-FE-0011', N'USR-FE-KH04', N'DOG',    N'Golden Retriever',       N'Rex',        N'MALE',   CAST('2022-04-20' AS DATE), N'Vàng sẫm',
         CAST(26.40 AS DECIMAL(6,2)), N'DOCTOR_VERIFIED',      N'Dị ứng thức ăn chứa bắp',                    N'Thân thiện, dễ dắt đi khám',         N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0012', N'USR-FE-KH04', N'DOG',    N'Poodle',                 N'Max',        N'MALE',   CAST('2023-11-05' AS DATE), N'Nâu đỏ',
         CAST(4.10 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Năng động',                          N'INTACT',   0, 0, NULL),
        (N'PET-FE-0013', N'USR-FE-KH04', N'CAT',    N'Mèo ta/lai',             N'Lulu',       N'FEMALE', CAST('2022-01-15' AS DATE), N'Mướp xám',
         CAST(3.90 AS DECIMAL(6,2)),  N'DOCTOR_VERIFIED',      N'Không có',                                   N'Sợ người lạ',                        N'NEUTERED', 1, 1, N'Chủ nuôi đã tặng bé cho người thân chăm sóc'),
        (N'PET-FE-0014', N'USR-FE-KH05', N'DOG',    N'Pug',                    N'Mít',        N'MALE',   CAST('2024-06-11' AS DATE), N'Vàng kem mặt đen',
         CAST(7.40 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Khó thở khi trời nóng',                      N'Ham ăn',                             N'INTACT',   0, 0, NULL),
        (N'PET-FE-0015', N'USR-FE-KH06', N'DOG',    N'Shiba Inu',              N'Kuro',       N'MALE',   CAST('2024-01-19' AS DATE), N'Đen vàng',
         CAST(10.50 AS DECIMAL(6,2)), N'CUSTOMER_DECLARED',    N'Không có',                                   N'Khá cảnh giác khi cắt móng',         N'INTACT',   0, 0, NULL),
        (N'PET-FE-0016', N'USR-FE-KH06', N'DOG',    N'Samoyed',                N'Shiro',      N'MALE',   CAST('2023-09-09' AS DATE), N'Trắng tuyết',
         CAST(21.00 AS DECIMAL(6,2)), N'CUSTOMER_DECLARED',    N'Dễ nóng da nếu không sấy khô',               N'Vui vẻ, thích chạy nhảy',            N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0017', N'USR-FE-KH07', N'DOG',    N'Bull Pháp',              N'Rocky',      N'MALE',   CAST('2024-04-04' AS DATE), N'Vện bò sữa',
         CAST(12.00 AS DECIMAL(6,2)), N'CUSTOMER_DECLARED',    N'Nhạy cảm thời tiết nóng',                    N'Thích nằm điều hòa',                 N'INTACT',   0, 0, NULL),
        (N'PET-FE-0018', N'USR-FE-KH07', N'RABBIT', N'Thỏ Hà Lan (Holland Lop)', N'Kem',      N'FEMALE', CAST('2025-07-01' AS DATE), N'Trắng kem',
         CAST(1.80 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Hiền',                               N'INTACT',   0, 0, NULL),

        -- Expert SEED_OWNERS pets (own-001..006)
        (N'PET-FE-0019', N'USR-FE-KH08', N'DOG',    N'Corgi',                  N'Bơ',         N'MALE',   CAST('2023-05-10' AS DATE), N'Vàng trắng',
         CAST(11.80 AS DECIMAL(6,2)), N'DOCTOR_VERIFIED',      N'Dị ứng nhẹ thịt gà công nghiệp',             N'Hơi sợ tiếng máy sấy công suất cao', N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0020', N'USR-FE-KH08', N'DOG',    N'Pomeranian',             N'Rocky',      N'MALE',   CAST('2024-12-01' AS DATE), N'Cam vàng',
         CAST(2.80 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Nhạy cảm tiếng động lớn',            N'INTACT',   0, 0, NULL),
        (N'PET-FE-0021', N'USR-FE-KH09', N'CAT',    N'Ragdoll',                N'Bánh Bao',   N'FEMALE', CAST('2024-02-22' AS DATE), N'Trắng xám',
         CAST(5.10 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Rất hiền, thích được chải lông',     N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0022', N'USR-FE-KH10', N'DOG',    N'Poodle',                 N'Kẹo Kéo',    N'FEMALE', CAST('2025-03-10' AS DATE), N'Trắng kem',
         CAST(3.50 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Quấn chủ',                           N'INTACT',   0, 0, NULL),
        (N'PET-FE-0023', N'USR-FE-KH11', N'RABBIT', N'Thỏ Mini Lop',           N'Chibi',      N'FEMALE', CAST('2025-04-18' AS DATE), N'Nâu xám',
         CAST(1.60 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Dễ giật mình',                       N'INTACT',   0, 0, NULL),
        (N'PET-FE-0024', N'USR-FE-KH12', N'DOG',    N'Golden Retriever',       N'Bắp',        N'MALE',   CAST('2022-11-11' AS DATE), N'Vàng óng',
         CAST(29.50 AS DECIMAL(6,2)), N'DOCTOR_VERIFIED',      N'Không có',                                   N'Thân thiện',                         N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0025', N'USR-FE-KH13', N'CAT',    N'Ba Tư',                  N'Lili',       N'FEMALE', CAST('2023-06-30' AS DATE), N'Trắng',
         CAST(3.90 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Nhút nhát',                          N'NEUTERED', 0, 0, NULL),

        -- Bookings Web & Walk-in pets (DL-2026-1001..1017 & receptionist walk-ins)
        (N'PET-FE-0026', N'USR-FE-KH21', N'DOG',    N'Golden Retriever',       N'Bơ',         N'MALE',   CAST('2024-08-01' AS DATE), N'Vàng',
         CAST(14.50 AS DECIMAL(6,2)), N'CUSTOMER_DECLARED',    N'Không có',                                   N'Dễ tính',                            N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0027', N'USR-FE-KH22', N'CAT',    N'Anh lông ngắn',          N'Miu',        N'FEMALE', CAST('2025-04-01' AS DATE), N'Xám trắng',
         CAST(4.20 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Sợ nước',                            N'INTACT',   0, 0, NULL),
        (N'PET-FE-0028', N'USR-FE-KH23', N'DOG',    N'Shiba Inu',              N'Kuro',       N'MALE',   CAST('2026-01-15' AS DATE), N'Vàng cam',
         CAST(8.20 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Hiếu động',                          N'INTACT',   0, 0, NULL),
        (N'PET-FE-0029', N'USR-FE-KH24', N'DOG',    N'Poodle',                 N'Max',        N'MALE',   CAST('2023-10-10' AS DATE), N'Nâu',
         CAST(7.80 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Thân thiện',                         N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0030', N'USR-FE-KH25', N'DOG',    N'Corgi',                  N'Mực',        N'MALE',   CAST('2023-07-07' AS DATE), N'Tricolor',
         CAST(11.50 AS DECIMAL(6,2)), N'DOCTOR_VERIFIED',      N'Không có',                                   N'Hợp tác tốt',                        N'NEUTERED', 1, 0, NULL),
        (N'PET-FE-0031', N'USR-FE-KH26', N'CAT',    N'Ba Tư',                  N'Sữa',        N'FEMALE', CAST('2024-09-09' AS DATE), N'Trắng kem',
         CAST(4.50 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Trầm tính',                          N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0032', N'USR-FE-KH27', N'CAT',    N'Munchkin',               N'Momo',       N'FEMALE', CAST('2026-03-10' AS DATE), N'Vàng kem',
         CAST(3.10 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Ngoan',                              N'INTACT',   0, 0, NULL),
        (N'PET-FE-0033', N'USR-FE-KH28', N'DOG',    N'Poodle',                 N'Milo',       N'MALE',   CAST('2024-11-11' AS DATE), N'Nâu socola',
         CAST(6.20 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Thân thiện',                         N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0034', N'USR-FE-KH29', N'DOG',    N'Corgi',                  N'Bắp',        N'MALE',   CAST('2023-11-12' AS DATE), N'Vàng trắng',
         CAST(11.20 AS DECIMAL(6,2)), N'CUSTOMER_DECLARED',    N'Không có',                                   N'Vui vẻ',                             N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0035', N'USR-FE-KH30', N'CAT',    N'Mèo Mỹ lông ngắn',       N'Na',         N'FEMALE', CAST('2025-11-01' AS DATE), N'Vằn xám',
         CAST(3.80 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Ngoan',                              N'INTACT',   0, 0, NULL),
        -- Walk-in pets
        (N'PET-FE-0036', N'USR-FE-WI01', N'DOG',    N'Poodle',                 N'Lu',         N'MALE',   CAST('2023-03-15' AS DATE), N'Trắng kem',
         CAST(4.50 AS DECIMAL(6,2)),  N'RECEPTIONIST_DECLARED',N'Không có',                                   N'Nhạy cảm tiếng máy sấy',             N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0037', N'USR-FE-WI02', N'CAT',    N'Mèo ta/lai',             N'Mướp',       N'MALE',   CAST('2022-08-20' AS DATE), N'Mướp vằn',
         CAST(3.80 AS DECIMAL(6,2)),  N'RECEPTIONIST_DECLARED',N'Không có',                                   N'Khá nhát khi ra ngoài',              N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0038', N'USR-FE-WI03', N'DOG',    N'Samoyed',                N'Bông Gòn',   N'FEMALE', CAST('2024-05-20' AS DATE), N'Trắng tuyết',
         CAST(13.50 AS DECIMAL(6,2)), N'RECEPTIONIST_DECLARED',N'Không có',                                   N'Thích chải lông',                    N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0039', N'USR-FE-KH31', N'RODENT', N'Hamster Bear',           N'Bánh Quy',   N'MALE',   CAST('2026-05-25' AS DATE), N'Vàng nâu',
         CAST(0.15 AS DECIMAL(6,2)),  N'CUSTOMER_DECLARED',    N'Không có',                                   N'Nhanh nhẹn',                         N'INTACT',   0, 0, NULL),
        (N'PET-FE-0040', N'USR-FE-WI05', N'CAT',    N'Anh lông ngắn',          N'Bơ Sữa',     N'FEMALE', CAST('2025-05-10' AS DATE), N'Bicolor',
         CAST(4.60 AS DECIMAL(6,2)),  N'RECEPTIONIST_DECLARED',N'Không có',                                   N'Hiền lành',                          N'NEUTERED', 0, 0, NULL),
        (N'PET-FE-0041', N'USR-FE-WI06', N'RABBIT', N'Thỏ Hà Lan (Holland Lop)', N'Tuyết Nhung', N'FEMALE', CAST('2025-11-15' AS DATE), N'Trắng muốt',
         CAST(2.10 AS DECIMAL(6,2)),  N'RECEPTIONIST_DECLARED',N'Không có',                                   N'Ngoan khi bế',                       N'INTACT',   0, 0, NULL)
    ) v(pc, uc, spc, brd, pname, gen, dob, coat, w, ws, alg, beh, neu, ml, hid, hreason)
    INNER JOIN dbo.pet_species sp ON sp.species_code = v.spc
    LEFT JOIN dbo.pet_breeds pb ON pb.species_id = sp.species_id AND pb.breed_name = v.brd
    WHERE NOT EXISTS (SELECT 1 FROM dbo.pets p WHERE p.pet_code = v.pc);

    -- Gán avatar đa dạng theo 4 loài cho thú cưng chưa có ảnh đại diện (đồng bộ 2026_12_unique_media_assets.sql)
    ;WITH RankedPets AS (
        SELECT
            p.pet_id,
            ps.species_code,
            ROW_NUMBER() OVER (PARTITION BY ps.species_code ORDER BY p.pet_id ASC) - 1 AS rn
        FROM dbo.pets p
        INNER JOIN dbo.pet_species ps ON ps.species_id = p.species_id
        WHERE p.avatar_url IS NULL OR LTRIM(RTRIM(p.avatar_url)) = N''
    )
    UPDATE p
    SET p.avatar_url = CASE rp.species_code
        WHEN N'DOG' THEN
            CASE rp.rn % 21
                WHEN 0  THEN N'/assets/images/hero_golden_retriever_1793177482877.jpg'
                WHEN 1  THEN N'/assets/images/pet_spa_grooming_1793177484004.jpg'
                WHEN 2  THEN N'/assets/images/adopt_french_bulldog_1793177483032.jpg'
                WHEN 3  THEN N'/assets/images/hero_apricot_puppy_1793180428505.jpg'
                WHEN 4  THEN N'/assets/adoption/dau-dau-1.jpg'
                WHEN 5  THEN N'/assets/adoption/mat-mat-1.jpg'
                WHEN 6  THEN N'/assets/adoption/kem-bo-1.jpg'
                WHEN 7  THEN N'/assets/adoption/bong-xu-1.jpg'
                WHEN 8  THEN N'/assets/adoption/dau-dau-2.jpg'
                WHEN 9  THEN N'/assets/adoption/mat-mat-2.jpg'
                WHEN 10 THEN N'/assets/adoption/kem-bo-2.jpg'
                WHEN 11 THEN N'/assets/adoption/bong-xu-2.jpg'
                WHEN 12 THEN N'/assets/adoption/dau-dau-3.jpg'
                WHEN 13 THEN N'/assets/adoption/mat-mat-3.jpg'
                WHEN 14 THEN N'/assets/adoption/kem-bo-3.jpg'
                WHEN 15 THEN N'/assets/adoption/bong-xu-3.jpg'
                WHEN 16 THEN N'/assets/adoption/dau-dau-4.jpg'
                WHEN 17 THEN N'/assets/adoption/mat-mat-4.jpg'
                WHEN 18 THEN N'/assets/adoption/kem-bo-4.jpg'
                WHEN 19 THEN N'/assets/adoption/bong-xu-4.jpg'
                ELSE         N'/assets/images/waving_dog_asset_1793188269999.jpg'
            END
        WHEN N'CAT' THEN
            CASE rp.rn % 16
                WHEN 0  THEN N'/assets/images/about_fluffy_cat_1793177483392.jpg'
                WHEN 1  THEN N'/assets/images/auth_login_ragdoll.jpg'
                WHEN 2  THEN N'/assets/adoption/bup-be-1.jpg'
                WHEN 3  THEN N'/assets/adoption/me-den-1.jpg'
                WHEN 4  THEN N'/assets/adoption/cam-mat-1.jpg'
                WHEN 5  THEN N'/assets/images/tabby_waving_kitten_1793182648115.jpg'
                WHEN 6  THEN N'/assets/adoption/bup-be-2.jpg'
                WHEN 7  THEN N'/assets/adoption/me-den-2.jpg'
                WHEN 8  THEN N'/assets/adoption/cam-mat-2.jpg'
                WHEN 9  THEN N'/assets/adoption/bup-be-3.jpg'
                WHEN 10 THEN N'/assets/adoption/me-den-3.jpg'
                WHEN 11 THEN N'/assets/adoption/cam-mat-3.jpg'
                WHEN 12 THEN N'/assets/adoption/bup-be-4.jpg'
                WHEN 13 THEN N'/assets/adoption/me-den-4.jpg'
                WHEN 14 THEN N'/assets/adoption/cam-mat-4.jpg'
                ELSE         N'/assets/images/peek_kitten_highres_1793182882613.jpg'
            END
        WHEN N'RABBIT' THEN
            CASE rp.rn % 5
                WHEN 0 THEN N'/assets/adoption/tuyet-nhung-1.jpg'
                WHEN 1 THEN N'/assets/aistudio/shop_promo_bunny.jpg'
                WHEN 2 THEN N'/assets/adoption/tuyet-nhung-2.jpg'
                WHEN 3 THEN N'/assets/adoption/tuyet-nhung-3.jpg'
                ELSE        N'/assets/adoption/tuyet-nhung-4.jpg'
            END
        ELSE
            CASE rp.rn % 5
                WHEN 0 THEN N'/assets/adoption/banh-quy-1.jpg'
                WHEN 1 THEN N'/assets/aistudio/shop_promo_hamster_centered.jpg'
                WHEN 2 THEN N'/assets/adoption/banh-quy-2.jpg'
                WHEN 3 THEN N'/assets/adoption/banh-quy-3.jpg'
                ELSE        N'/assets/adoption/banh-quy-4.jpg'
            END
    END,
        p.updated_at = SYSDATETIME()
    FROM dbo.pets p
    INNER JOIN RankedPets rp ON rp.pet_id = p.pet_id;

    -- Pet customer notes (cn-01, cn-02) — per-row idempotent
    INSERT INTO dbo.pet_customer_notes (pet_id, content, created_by_user_id)
    SELECT v.pid, v.cnt, v.uid
    FROM (VALUES
        (dbo.fn_fe_pet(N'PET-FE-0019'), N'Dạo này bé có vẻ ngứa tai bên phải nhẹ, hay lắc đầu buổi tối.',       dbo.fn_fe_uid(N'USR-FE-KH08')),
        (dbo.fn_fe_pet(N'PET-FE-0022'), N'Bé mới chuyển sang ăn hạt vị cá hồi, nhờ bác sĩ kiểm tra tiêu hóa.', dbo.fn_fe_uid(N'USR-FE-KH10'))
    ) v(pid, cnt, uid)
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.pet_customer_notes pcn
        WHERE pcn.pet_id = v.pid AND pcn.content = v.cnt
    );

    -- Products (29 clean SKUs from SHOP_PRODUCTS; prod-16 turtle/reptile UVB lamp DROPPED; stock starts at 0 and driven by stock_movements)
    DECLARE @sup_royal   BIGINT = (SELECT supplier_id FROM dbo.suppliers WHERE supplier_code = N'SUP-ROYAL');
    DECLARE @sup_vmd     BIGINT = (SELECT supplier_id FROM dbo.suppliers WHERE supplier_code = N'SUP-VMD');
    DECLARE @sup_petcare BIGINT = (SELECT supplier_id FROM dbo.suppliers WHERE supplier_code = N'SUP-PETCARE');

    INSERT INTO dbo.products (
        sku, product_code, product_category_id, product_name, brand, unit_name, product_type,
        description, thumbnail_url, unit_price, original_price, cost_price, requires_prescription, target_species_codes,
        stock_quantity, defective_quantity, default_supplier_id
    )
    SELECT
        v.sku, v.pcode, pc.product_category_id, v.pname, v.brand, v.unit, v.ptype,
        v.descr, v.img, v.price, v.orig_price, v.cost, v.rx, v.species,
        0, 0, v.sup_id
    FROM (VALUES
        -- 13 Retail products (prod-1..4, prod-6..12, prod-14..15)
        (N'SKU-PROD-01', N'PRD-001', N'Thức ăn',              N'Hạt NutriPet hữu cơ đa loài (2kg)',
         N'NutriPet Organic', N'Túi',  N'RETAIL',   N'Hạt dinh dưỡng hữu cơ cân bằng cho chó và mèo.', N'/assets/products/nutripet-organic-2kg.png',
         CAST(320000 AS DECIMAL(15,2)), CAST(390000 AS DECIMAL(15,2)), CAST(210000 AS DECIMAL(15,2)), 0, N'DOG,CAT', @sup_royal),
        (N'SKU-PROD-02', N'PRD-002', N'Thức ăn',              N'Hạt cá hồi hữu cơ Animora Royal cho mèo (1.5kg)',
         N'Animora Royal',    N'Túi',  N'RETAIL',   N'Hạt cá hồi Bắc Âu giúp giảm búi lông tự nhiên cho mèo.', N'/assets/products/royal-salmon-cat.png',
         CAST(295000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(195000 AS DECIMAL(15,2)), 0, N'CAT', @sup_royal),
        (N'SKU-PROD-03', N'PRD-003', N'Thức ăn',              N'Pate tươi gà và bí đỏ Animora Fresh (400g)',
         N'Animora Royal',    N'Hộp',  N'RETAIL',   N'Pate nấu chậm giàu độ ẩm cho chó và mèo.', N'/assets/products/pate-pumpkin-chicken.png',
         CAST(170000 AS DECIMAL(15,2)), CAST(210000 AS DECIMAL(15,2)), CAST(110000 AS DECIMAL(15,2)), 0, N'DOG,CAT', @sup_royal),
        (N'SKU-PROD-04', N'PRD-004', N'Thức ăn',              N'Cỏ Timothy sấy lạnh Meadow Pure cho thỏ và bọ ú (1kg)',
         N'Meadow Pure',      N'Túi',  N'RETAIL',   N'Cỏ Timothy tự nhiên sàng lọc bụi mịn cho thỏ và chuột lang.', N'/assets/products/timothy-hay-rabbit.png',
         CAST(165000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(105000 AS DECIMAL(15,2)), 0, N'RABBIT,RODENT', @sup_royal),
        (N'SKU-PROD-06', N'PRD-006', N'Chăm sóc & Vệ sinh',   N'Sữa tắm thảo mộc yến mạch và oải hương Botanica Spa (500ml)',
         N'Botanica Spa',     N'Chai', N'RETAIL',   N'Công thức pH 6.8 dịu nhẹ không cay mắt.', N'/assets/products/shampoo-oatmeal-lavender.png',
         CAST(185000 AS DECIMAL(15,2)), CAST(245000 AS DECIMAL(15,2)), CAST(115000 AS DECIMAL(15,2)), 0, N'DOG,CAT,RABBIT,RODENT', @sup_petcare),
        (N'SKU-PROD-07', N'PRD-007', N'Đồ uống & Dinh dưỡng', N'Dầu cá hồi Na Uy tinh khiết Norse Vital giàu Omega-3 (250ml)',
         N'Norse Vital',      N'Chai', N'RETAIL',   N'Ép lạnh 100% giàu EPA/DHA giảm rụng lông.', N'/assets/products/salmon-oil-omega.png',
         CAST(245000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(160000 AS DECIMAL(15,2)), 0, N'DOG,CAT', @sup_royal),
        (N'SKU-PROD-08', N'PRD-008', N'Đồ uống & Dinh dưỡng', N'Men vi sinh tiêu hóa VetBio Care 6 tỷ lợi khuẩn (Hộp 30 gói)',
         N'VetBio Care',      N'Hộp',  N'RETAIL',   N'Bổ sung 6 chủng lợi khuẩn sống và chất xơ hòa tan FOS.', N'/assets/products/probiotic-digest.png',
         CAST(215000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(140000 AS DECIMAL(15,2)), 0, N'DOG,CAT,RABBIT,RODENT', @sup_vmd),
        (N'SKU-PROD-09', N'PRD-009', N'Chăm sóc & Vệ sinh',   N'Dung dịch vệ sinh tai và mắt chiết xuất cúc La Mã (120ml)',
         N'Botanica Spa',     N'Chai', N'RETAIL',   N'Dung dịch thảo mộc không cồn làm sạch tai mắt.', N'/assets/products/ear-eye-cleanser.png',
         CAST(140000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(90000 AS DECIMAL(15,2)),  0, N'DOG,CAT,RABBIT,RODENT', @sup_petcare),
        (N'SKU-PROD-10', N'PRD-010', N'Phụ kiện',             N'Bóng dây thừng cotton và cao su tự nhiên làm sạch răng',
         N'PawPlay Studio',   N'Quả',  N'RETAIL',   N'Bóng cao su tự nhiên kết hợp dây thừng cotton chải răng.', N'/assets/products/rope-chew-ball.png',
         CAST(125000 AS DECIMAL(15,2)), CAST(160000 AS DECIMAL(15,2)), CAST(75000 AS DECIMAL(15,2)),  0, N'DOG', @sup_petcare),
        (N'SKU-PROD-11', N'PRD-011', N'Phụ kiện',             N'Tháp trụ cào móng gỗ sồi và nhà nghỉ ấm áp cho mèo',
         N'PawPlay Studio',   N'Bộ',   N'RETAIL',   N'Tháp cào móng gỗ sồi quấn thừng sisal tự nhiên 6mm.', N'/assets/products/cat-tree-oak.png',
         CAST(697000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(420000 AS DECIMAL(15,2)), 0, N'CAT', @sup_petcare),
        (N'SKU-PROD-12', N'PRD-012', N'Phụ kiện',             N'Vòng chạy gỗ bạch dương tĩnh âm cho hamster và sóc bay (22cm)',
         N'Meadow Pure',      N'Chiếc',N'RETAIL',   N'Vòng chạy trục bi kép siêu êm bảo vệ cột sống hamster.', N'/assets/products/silent-wood-wheel.png',
         CAST(155000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(95000 AS DECIMAL(15,2)),  0, N'RODENT', @sup_petcare),
        (N'SKU-PROD-14', N'PRD-014', N'Phụ kiện',             N'Bộ bát đôi gốm sứ kháng khuẩn kèm kệ gỗ tre nghiêng 15 độ',
         N'Animora Home',     N'Bộ',   N'RETAIL',   N'Kệ tre nghiêng 15 độ công thái học kèm 2 bát sứ 400ml.', N'/assets/products/ceramic-double-bowl.png',
         CAST(290000 AS DECIMAL(15,2)), CAST(415000 AS DECIMAL(15,2)), CAST(185000 AS DECIMAL(15,2)), 0, N'DOG,CAT,RABBIT,RODENT', @sup_petcare),
        (N'SKU-PROD-15', N'PRD-015', N'Phụ kiện',             N'Bộ dây dắt và yếm ngực da mềm lót đệm thoáng khí Animora',
         N'Animora Home',     N'Bộ',   N'RETAIL',   N'Yếm chữ Y phân tán lực kéo kèm dây dắt 1.5m.', N'/assets/products/leather-harness-set.png',
         CAST(340000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(185000 AS DECIMAL(15,2)), 0, N'DOG,CAT', @sup_petcare),

        -- 12 Prescription Medicines (prod-rx-01..12)
        (N'SKU-RX-01',  N'PRD-RX01', N'Thuốc thú y', N'Amoxicillin Clavulanate (Synulox 250mg)',
         N'VetBio Care', N'Viên',    N'MEDICINE', N'Kháng sinh phổ rộng điều trị nhiễm khuẩn hô hấp, da và tiết niệu.', N'/assets/products/rx-synulox-250mg.png',
         CAST(18000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(12000 AS DECIMAL(15,2)),  1, N'DOG,CAT', @sup_vmd),
        (N'SKU-RX-02',  N'PRD-RX02', N'Thuốc thú y', N'Meloxicam Oral Suspension 1.5mg/ml (Metacam)',
         N'VetBio Care', N'Lọ 15ml', N'MEDICINE', N'Kháng viêm giảm đau không steroid (NSAID) cho thú nhỏ.', N'/assets/products/rx-metacam-15ml.png',
         CAST(320000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(115000 AS DECIMAL(15,2)), 1, N'DOG,CAT', @sup_vmd),
        (N'SKU-RX-03',  N'PRD-RX03', N'Thuốc thú y', N'Prednisolone 5mg',
         N'VetBio Care', N'Viên',    N'MEDICINE', N'Thuốc kháng viêm corticoid kiểm soát dị ứng và viêm cấp.', N'/assets/products/rx-prednisolone-5mg.png',
         CAST(4500 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(2500 AS DECIMAL(15,2)),   1, N'DOG,CAT,RABBIT,RODENT', @sup_vmd),
        (N'SKU-RX-04',  N'PRD-RX04', N'Thuốc thú y', N'Cefalexin 300mg (Rilexine)',
         N'VetBio Care', N'Viên',    N'MEDICINE', N'Kháng sinh thế hệ mới điều trị viêm da mủ, nhiễm khuẩn mô mềm.', N'/assets/products/rx-rilexine-300mg.png',
         CAST(24000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(15000 AS DECIMAL(15,2)),  1, N'DOG,CAT', @sup_vmd),
        (N'SKU-RX-05',  N'PRD-RX05', N'Thuốc thú y', N'Thuốc nhỏ tai Dexoryl (Gentamicin + Dexamethasone)',
         N'VetBio Care', N'Lọ 10g',  N'MEDICINE', N'Đặc trị viêm ống tai ngoài do vi khuẩn, nấm men và ve tai.', N'/assets/products/rx-dexoryl-10g.png',
         CAST(210000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(135000 AS DECIMAL(15,2)), 1, N'DOG,CAT', @sup_vmd),
        (N'SKU-RX-06',  N'PRD-RX06', N'Thuốc thú y', N'Thuốc mỡ tra mắt Terramycin Oxytetracycline',
         N'VetBio Care', N'Tuýp',    N'MEDICINE', N'Thuốc mỡ kháng sinh tra mắt điều trị viêm kết mạc.', N'/assets/products/rx-terramycin-eye.png',
         CAST(165000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(105000 AS DECIMAL(15,2)), 1, N'DOG,CAT,RABBIT,RODENT', @sup_vmd),
        (N'SKU-RX-07',  N'PRD-RX07', N'Thuốc thú y', N'Apoquel 5.4mg (Oclacitinib) Chống ngứa dị ứng',
         N'VetBio Care', N'Viên',    N'MEDICINE', N'Kiểm soát ngứa nhanh do viêm da dị ứng ở chó.', N'/assets/products/rx-apoquel-5-4mg.png',
         CAST(52000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(35000 AS DECIMAL(15,2)),  1, N'DOG', @sup_vmd),
        (N'SKU-RX-08',  N'PRD-RX08', N'Thuốc thú y', N'Tẩy nội ký sinh Drontal Plus Flavour',
         N'VetBio Care', N'Viên',    N'MEDICINE', N'Tẩy sạch giun đũa, giun móc, giun tóc và sán dây cho chó.', N'/assets/products/rx-drontal-plus.png',
         CAST(48000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(30000 AS DECIMAL(15,2)),  1, N'DOG', @sup_vmd),
        (N'SKU-RX-09',  N'PRD-RX09', N'Thuốc thú y', N'Tẩy giun sán Broadline cho mèo (0.9ml)',
         N'VetBio Care', N'Ống',     N'MEDICINE', N'Phòng và trị nội/ngoại ký sinh toàn diện cho mèo.', N'/assets/products/rx-broadline-cat.png',
         CAST(245000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(160000 AS DECIMAL(15,2)), 1, N'CAT', @sup_vmd),
        (N'SKU-RX-10',  N'PRD-RX10', N'Thuốc thú y', N'Men vi sinh hỗ trợ tiêu hóa Pro-Kolin Advanced 15ml',
         N'VetBio Care', N'Tuýp',    N'MEDICINE', N'Cân bằng hệ vi sinh đường ruột, cầm tiêu chảy cấp.', N'/assets/products/rx-pro-kolin-15ml.png',
         CAST(285000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(185000 AS DECIMAL(15,2)), 1, N'DOG,CAT,RABBIT,RODENT', @sup_vmd),
        (N'SKU-RX-11',  N'PRD-RX11', N'Thuốc thú y', N'NexGard Spectra (Afoxolaner + Milbemycin Oxime 7.5-15kg)',
         N'VetBio Care', N'Viên',    N'MEDICINE', N'Viên nhai phòng trị ve, bọ chét và giun tim cho chó 7.5-15kg.', N'/assets/products/rx-nexgard-spectra.png',
         CAST(295000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(195000 AS DECIMAL(15,2)), 1, N'DOG', @sup_vmd),
        (N'SKU-RX-12',  N'PRD-RX12', N'Thuốc thú y', N'Enrofloxacin 50mg (Baytril)',
         N'VetBio Care', N'Viên',    N'MEDICINE', N'Kháng sinh Fluoroquinolone điều trị nhiễm khuẩn nặng.', N'/assets/products/rx-baytril-50mg.png',
         CAST(15000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(9500 AS DECIMAL(15,2)),   1, N'DOG,CAT,RABBIT,RODENT', @sup_vmd),

        -- 4 Prescription Vaccines (prod-vac-01..04)
        (N'SKU-VAC-01', N'PRD-VAC01', N'Vắc-xin', N'Vắc-xin 7 bệnh cho chó (Vanguard Plus 5/CV-L)',
         N'Zoetis Vet',      N'Liều', N'VACCINE', N'Vắc-xin phòng 7 bệnh truyền nhiễm nguy hiểm ở chó.', N'/assets/products/vac-dog-7in1.png',
         CAST(280000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(180000 AS DECIMAL(15,2)), 1, N'DOG', @sup_vmd),
        (N'SKU-VAC-02', N'PRD-VAC02', N'Vắc-xin', N'Vắc-xin 4 bệnh cho mèo (Felocell 4)',
         N'Zoetis Vet',      N'Liều', N'VACCINE', N'Vắc-xin phòng 4 bệnh truyền nhiễm phổ biến ở mèo.', N'/assets/products/vac-cat-4in1.png',
         CAST(260000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(165000 AS DECIMAL(15,2)), 1, N'CAT', @sup_vmd),
        (N'SKU-VAC-03', N'PRD-VAC03', N'Vắc-xin', N'Vắc-xin phòng bệnh Dại (Rabisin)',
         N'Boehringer Vet',  N'Liều', N'VACCINE', N'Vắc-xin vô hoạt phòng bệnh Dại hằng năm cho chó mèo.', N'/assets/products/vac-rabisin.png',
         CAST(180000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(110000 AS DECIMAL(15,2)), 1, N'DOG,CAT', @sup_vmd),
        (N'SKU-VAC-04', N'PRD-VAC04', N'Vắc-xin', N'Vắc-xin phòng ho cũi chó (Nobivac KC)',
         N'MSD Animal Health',N'Liều',N'VACCINE', N'Vắc-xin nhỏ mũi phòng ho cũi chó Bordetella & CPi.', N'/assets/products/vac-nobivac-kc.png',
         CAST(240000 AS DECIMAL(15,2)), CAST(NULL AS DECIMAL(15,2)), CAST(150000 AS DECIMAL(15,2)), 1, N'DOG', @sup_vmd)
    ) v(sku, pcode, cat_name, pname, brand, unit, ptype, descr, img, price, orig_price, cost, rx, species, sup_id)
    INNER JOIN dbo.product_categories pc ON pc.category_name = v.cat_name
    WHERE NOT EXISTS (SELECT 1 FROM dbo.products p WHERE p.sku = v.sku);

    -- Cập nhật tồn sàn tối thiểu & lead_time chuẩn theo loại sản phẩm và NCC
    UPDATE dbo.products
    SET min_stock_threshold = CASE WHEN product_type IN (N'MEDICINE', N'VACCINE') THEN 5 ELSE 3 END,
        lead_time_days = CASE
            WHEN default_supplier_id = @sup_vmd THEN 2
            WHEN default_supplier_id = @sup_petcare THEN 4
            ELSE 3
        END;

    -- 8 Sản phẩm chào hàng mới từ 3 NCC (in_clinic_catalog = 0: đã có ở NCC nhưng chưa nhập vào kho Animora)
    INSERT INTO dbo.products (
        sku, product_code, product_category_id, product_name, brand, unit_name, product_type,
        description, thumbnail_url, unit_price, cost_price, requires_prescription, target_species_codes,
        stock_quantity, default_supplier_id, lead_time_days, safety_stock_days, min_stock_threshold,
        is_hidden, in_clinic_catalog
    )
    SELECT
        v.sku, v.pcode, pc.product_category_id, v.pname, v.brand, v.unit, v.ptype,
        v.descr, v.img, v.price, v.cost, v.rx, v.species,
        0, v.sup_id, v.lead_days, 7, CASE WHEN v.ptype IN (N'MEDICINE', N'VACCINE') THEN 5 ELSE 3 END,
        1, 0
    FROM (VALUES
        (N'SKU-OFF-01', N'PRD-OFF01', N'Thức ăn',            N'Hạt Royal Canin Urinary S/O cho mèo (1.5kg)',
         N'Royal Canin', N'Túi 1.5kg', N'RETAIL',   N'Thức ăn hạt hỗ trợ tan sỏi tiết niệu cho mèo trưởng thành (chào hàng NCC).', N'/assets/products/off-royal-urinary-cat.png',
         CAST(440000 AS DECIMAL(15,2)), CAST(310000 AS DECIMAL(15,2)), 1, N'CAT', @sup_royal, 3),
        (N'SKU-OFF-02', N'PRD-OFF02', N'Thức ăn',            N'Hạt Royal Canin Gastro Intestinal cho chó (2kg)',
         N'Royal Canin', N'Túi 2kg',   N'RETAIL',   N'Thức ăn hạt hỗ trợ tiêu hóa chuyên biệt cho chó (chào hàng NCC).', N'/assets/products/off-royal-gastro-dog.png',
         CAST(540000 AS DECIMAL(15,2)), CAST(390000 AS DECIMAL(15,2)), 1, N'DOG', @sup_royal, 3),
        (N'SKU-OFF-03', N'PRD-OFF03', N'Chăm sóc & Vệ sinh', N'Dung dịch nhỏ gáy Vemedim Anti-Tick (Hộp 3 ống)',
         N'Vemedim',     N'Hộp 3 ống', N'RETAIL',   N'Dung dịch nhỏ gáy phòng ve rận, bọ chét cho chó mèo (chào hàng NCC).', N'/assets/products/off-vemedim-antitick.png',
         CAST(220000 AS DECIMAL(15,2)), CAST(145000 AS DECIMAL(15,2)), 0, N'DOG,CAT', @sup_vmd, 2),
        (N'SKU-OFF-04', N'PRD-OFF04', N'Chăm sóc & Vệ sinh', N'Men vi sinh Vemedim Bio-Prob cho thú cưng (Hộp 20 gói)',
         N'Vemedim',     N'Hộp 20 gói',N'RETAIL',   N'Men vi sinh cân bằng hệ tiêu hóa cho chó, mèo, thỏ (chào hàng NCC).', N'/assets/products/off-vemedim-bioprob.png',
         CAST(175000 AS DECIMAL(15,2)), CAST(110000 AS DECIMAL(15,2)), 0, N'DOG,CAT,RABBIT', @sup_vmd, 2),
        (N'SKU-OFF-05', N'PRD-OFF05', N'Phụ kiện',           N'Balo phi hành gia vận chuyển thú cưng thoáng khí',
         N'Petcare',     N'Chiếc',     N'RETAIL',   N'Balo vận chuyển chó mèo nhỏ, thỏ có cửa lưới thoáng khí (chào hàng NCC).', N'/assets/products/off-petcare-backpack.png',
         CAST(395000 AS DECIMAL(15,2)), CAST(260000 AS DECIMAL(15,2)), 0, N'DOG,CAT,RABBIT', @sup_petcare, 4),
        (N'SKU-OFF-06', N'PRD-OFF06', N'Phụ kiện',           N'Cần câu lông vũ tương tác tự động cho mèo',
         N'Petcare',     N'Bộ',        N'RETAIL',   N'Đồ chơi cần câu lông vũ tự động kích thích vận động cho mèo (chào hàng NCC).', N'/assets/products/off-petcare-feather-wand.png',
         CAST(155000 AS DECIMAL(15,2)), CAST(95000 AS DECIMAL(15,2)),  0, N'CAT', @sup_petcare, 4),
        (N'SKU-OFF-07', N'PRD-OFF07', N'Thuốc thú y',        N'Thuốc nhỏ mắt Tobramycin Vet 5ml (Vemedim)',
         N'Vemedim',     N'Lọ 5ml',    N'MEDICINE', N'Thuốc nhỏ mắt kháng khuẩn chuyên dụng thú y cần đơn BS (chào hàng NCC).', N'/assets/products/off-vemedim-tobramycin.png',
         CAST(115000 AS DECIMAL(15,2)), CAST(68000 AS DECIMAL(15,2)),  1, N'DOG,CAT', @sup_vmd, 2),
        (N'SKU-OFF-08', N'PRD-OFF08', N'Vắc-xin',            N'Vắc-xin 5 bệnh mèo Feligen CRP/R (Lọ 1 liều)',
         N'Virbac',      N'Liều',      N'VACCINE',  N'Vắc-xin phòng 5 bệnh truyền nhiễm cho mèo (chào hàng NCC).', N'/assets/products/vac-feligen-5in1.png',
         CAST(280000 AS DECIMAL(15,2)), CAST(185000 AS DECIMAL(15,2)), 1, N'CAT', @sup_vmd, 2)
    ) v(sku, pcode, cat_name, pname, brand, unit, ptype, descr, img, price, cost, rx, species, sup_id, lead_days)
    INNER JOIN dbo.product_categories pc ON pc.category_name = v.cat_name
    WHERE NOT EXISTS (SELECT 1 FROM dbo.products p WHERE p.sku = v.sku);

    -- Danh mục cung ứng NCC (dbo.supplier_catalog_items) cho đủ SKU kho & SP chào hàng mới
    INSERT INTO dbo.supplier_catalog_items (
        supplier_id, product_id, available_stock, supplier_unit_cost, lead_time_days, supply_status, supplier_note
    )
    SELECT
        p.default_supplier_id,
        p.product_id,
        CASE
            WHEN p.sku = N'SKU-PROD-11' THEN 12
            WHEN p.sku = N'SKU-VAC-04'  THEN 15
            WHEN p.product_type IN (N'MEDICINE', N'VACCINE') THEN 150
            ELSE 80
        END,
        ISNULL(p.cost_price, ROUND(p.unit_price * 0.65, 0)),
        p.lead_time_days,
        CASE
            WHEN p.sku IN (N'SKU-PROD-11', N'SKU-VAC-04') THEN N'LOW_STOCK'
            ELSE N'AVAILABLE'
        END,
        N'Danh mục cung ứng tiêu chuẩn Animora'
    FROM dbo.products p
    WHERE p.default_supplier_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM dbo.supplier_catalog_items sci
          WHERE sci.supplier_id = p.default_supplier_id AND sci.product_id = p.product_id
      );

    -- Vouchers (11 clean vouchers from INITIAL_SHOP_VOUCHERS; EXPIRED2025 dropped)
    INSERT INTO dbo.vouchers (
        voucher_code, voucher_name, voucher_scope, discount_type, discount_value,
        max_discount_amount, min_order_amount, is_emergency_comp,
        usage_limit, used_count, start_at, end_at, is_active, created_by_user_id
    )
    SELECT
        v.code, v.vname, v.scope, v.dtype, v.dval, v.maxd, v.mino, v.emg,
        v.ulim, v.ucnt, v.s_at, v.e_at, v.act, @ql01
    FROM (VALUES
        (N'ANIMORA10',       N'Toàn bộ sản phẩm Shop Animora (-10%)',
         N'SHOP',    N'PERCENTAGE',   CAST(10 AS DECIMAL(15,2)),     CAST(150000 AS DECIMAL(15,2)), CAST(0 AS DECIMAL(15,2)),      0, 500, 18, CAST('2026-01-01 00:00:00' AS DATETIME2(0)), CAST('2026-12-31 23:59:59' AS DATETIME2(0)), 1),
        (N'ANIMORA50K',      N'Giảm 50.000đ đơn Shop từ 200.000đ',
         N'SHOP',    N'FIXED_AMOUNT', CAST(50000 AS DECIMAL(15,2)),  NULL,                          CAST(200000 AS DECIMAL(15,2)), 0, 300, 35, CAST('2026-01-01 00:00:00' AS DATETIME2(0)), CAST('2026-12-31 23:59:59' AS DATETIME2(0)), 1),
        (N'WELCOME20',       N'Khách hàng mới mua sản phẩm Shop (-20%)',
         N'SHOP',    N'PERCENTAGE',   CAST(20 AS DECIMAL(15,2)),     CAST(100000 AS DECIMAL(15,2)), CAST(0 AS DECIMAL(15,2)),      0, 200, 24, CAST('2026-01-01 00:00:00' AS DATETIME2(0)), CAST('2026-12-31 23:59:59' AS DATETIME2(0)), 1),
        (N'PETLOVE30K',      N'Giảm 30.000đ Thức ăn & Phụ kiện',
         N'SHOP',    N'FIXED_AMOUNT', CAST(30000 AS DECIMAL(15,2)),  NULL,                          CAST(0 AS DECIMAL(15,2)),      0, 250, 12, CAST('2026-01-01 00:00:00' AS DATETIME2(0)), CAST('2026-12-31 23:59:59' AS DATETIME2(0)), 1),
        (N'ANIMORA_SHOP15',  N'Đơn hàng Shop từ 300.000đ (-15%)',
         N'SHOP',    N'PERCENTAGE',   CAST(15 AS DECIMAL(15,2)),     CAST(100000 AS DECIMAL(15,2)), CAST(300000 AS DECIMAL(15,2)), 0, 100, 42, CAST('2026-11-01 00:00:00' AS DATETIME2(0)), CAST('2026-12-31 23:59:59' AS DATETIME2(0)), 1),
        (N'SPA_CARE15',      N'Dịch vụ Spa, Tắm & Cắt tỉa lông (-15%)',
         N'SERVICE', N'PERCENTAGE',   CAST(15 AS DECIMAL(15,2)),     CAST(100000 AS DECIMAL(15,2)), CAST(250000 AS DECIMAL(15,2)), 0, 150, 14, CAST('2026-01-01 00:00:00' AS DATETIME2(0)), CAST('2026-12-31 23:59:59' AS DATETIME2(0)), 1),
        (N'ANIMORA_ALL20',   N'Ưu đãi thành viên toàn hệ thống (-20%)',
         N'ALL',     N'PERCENTAGE',   CAST(20 AS DECIMAL(15,2)),     CAST(120000 AS DECIMAL(15,2)), CAST(300000 AS DECIMAL(15,2)), 0, 120,  9, CAST('2026-01-01 00:00:00' AS DATETIME2(0)), CAST('2026-12-31 23:59:59' AS DATETIME2(0)), 1),
        (N'ANIMORA15-1012',  N'Voucher đền bù 15% Nghỉ đột xuất (PA2)',
         N'ALL',     N'PERCENTAGE',   CAST(15 AS DECIMAL(15,2)),     NULL,                          CAST(0 AS DECIMAL(15,2)),      1,   1,  0, CAST('2026-11-10 00:00:00' AS DATETIME2(0)), CAST('2026-12-31 23:59:59' AS DATETIME2(0)), 1),
        (N'VACCINE_CARE20',  N'Gói tiêm phòng & chăm sóc y tế (-20%)',
         N'SERVICE', N'PERCENTAGE',   CAST(20 AS DECIMAL(15,2)),     CAST(150000 AS DECIMAL(15,2)), CAST(400000 AS DECIMAL(15,2)), 0,  50, 50, CAST('2026-10-15 00:00:00' AS DATETIME2(0)), CAST('2026-11-15 23:59:59' AS DATETIME2(0)), 0),
        (N'FLASH_SALE_1111', N'Flash Sale 11.11 Cửa hàng (-25%)',
         N'SHOP',    N'PERCENTAGE',   CAST(25 AS DECIMAL(15,2)),     CAST(200000 AS DECIMAL(15,2)), CAST(500000 AS DECIMAL(15,2)), 0, 300,  0, CAST('2026-11-11 00:00:00' AS DATETIME2(0)), CAST('2026-11-12 23:59:59' AS DATETIME2(0)), 0),
        (N'SUMMER_PET26',    N'Đơn hàng Shop mùa hè (-10%)',
         N'SHOP',    N'PERCENTAGE',   CAST(10 AS DECIMAL(15,2)),     CAST(80000 AS DECIMAL(15,2)),  CAST(200000 AS DECIMAL(15,2)), 0, 150, 64, CAST('2026-08-01 00:00:00' AS DATETIME2(0)), CAST('2026-08-31 23:59:59' AS DATETIME2(0)), 0)
    ) v(code, vname, scope, dtype, dval, maxd, mino, emg, ulim, ucnt, s_at, e_at, act)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.vouchers x WHERE x.voucher_code = v.code);

    -- User vouchers wallet (PA2 voucher for Nguyễn Minh Anh + sample saved vouchers)
    INSERT INTO dbo.user_vouchers (customer_id, voucher_id, voucher_status, used_at)
    SELECT
        dbo.fn_fe_cust(v.uc), vr.voucher_id, v.st,
        CASE WHEN v.st = N'USED' THEN DATEADD(DAY, -3, @now) ELSE NULL END
    FROM (VALUES
        (N'USR-FE-KH03', N'ANIMORA15-1012', N'UNUSED'),
        (N'USR-FE-KH02', N'ANIMORA10',      N'USED'),
        (N'USR-FE-KH03', N'SPA_CARE15',     N'USED'),
        (N'USR-FE-KH01', N'WELCOME20',      N'UNUSED')
    ) v(uc, vcode, st)
    INNER JOIN dbo.vouchers vr ON vr.voucher_code = v.vcode
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.user_vouchers uv
        WHERE uv.customer_id = dbo.fn_fe_cust(v.uc) AND uv.voucher_id = vr.voucher_id
    );

    -- Extra shifts (non-Sunday, within 08:00-17:00, outside 12:00-13:00 lunch; cross-day idempotent by semantic key)
    DECLARE @ex_d1 DATE = dbo.fn_fe_workday(2);
    DECLARE @ex_d2 DATE = dbo.fn_fe_workday(4);

    IF NOT EXISTS (
        SELECT 1 FROM dbo.extra_shifts
        WHERE staff_user_id = @cs01 AND reason = N'Tăng cường ca chiều cao điểm Spa giữa tuần'
    )
    BEGIN
        INSERT INTO dbo.extra_shifts (staff_user_id, work_date, start_time, end_time, reason, created_by_user_id)
        VALUES (@cs01, @ex_d1, '13:00:00', '15:00:00', N'Tăng cường ca chiều cao điểm Spa giữa tuần', @ql01);
    END

    IF NOT EXISTS (
        SELECT 1 FROM dbo.extra_shifts
        WHERE staff_user_id = @bs03 AND reason = N'Ca khám bổ sung tiêm phòng cuối tuần'
    )
    BEGIN
        INSERT INTO dbo.extra_shifts (staff_user_id, work_date, start_time, end_time, reason, created_by_user_id)
        VALUES (@bs03, @ex_d2, '15:00:00', '16:30:00', N'Ca khám bổ sung tiêm phòng cuối tuần', @ql01);
    END

    -- Leave requests (non-Sunday via fn_fe_workday, rq-6 12-shift legacy dropped, LT blocks_booking_slots = 0; cross-day idempotent)
    DECLARE @lv_emg1 DATE = dbo.fn_fe_workday(1); -- matches DL-2026-1001 & DL-2026-1002 tomorrowIso!
    DECLARE @lv_plan1 DATE = dbo.fn_fe_workday(5);
    DECLARE @lv_plan2 DATE = dbo.fn_fe_workday(3);
    DECLARE @lv_lt1   DATE = dbo.fn_fe_workday(-4);

    INSERT INTO dbo.leave_requests (
        staff_user_id, staff_role, leave_date, leave_category, leave_reason_group,
        reason_detail, blocks_booking_slots, leave_status, affected_appointments_count,
        review_note, created_by_user_id, reviewed_by_user_id, reviewed_at
    )
    SELECT v.uid, v.srole, v.ldate, v.cat, v.rgrp, v.det, v.blk, v.st, v.aff, v.rnote, v.cby, v.rby, v.rat
    FROM (VALUES
        (@bs01, N'BS',   @lv_emg1,  N'EMERGENCY', N'EMERGENCY',   N'Bác sĩ sốt cao đột xuất (đã xác minh video call)', 1, N'APPROVED', 1, N'Khóa slot & tạo điều phối PA1/PA2', @ql01, @ql01, @now),
        (@cs01, N'NVCS', @lv_emg1,  N'EMERGENCY', N'EMERGENCY',   N'Gia đình có việc khẩn cấp (đã xác minh video call)', 1, N'APPROVED', 1, N'Khóa slot & tạo điều phối PA1/PA2', @ql01, @ql01, @now),
        (@bs02, N'BS',   @lv_plan1, N'PLANNED',   N'ROTATIONAL',  N'Khám sức khỏe định kỳ cá nhân (trừ quỹ 4 ngày/tháng)', 1, N'PENDING',  0, NULL, @bs02, NULL, NULL),
        (@cs02, N'NVCS', @lv_plan2, N'PLANNED',   N'SICK_UNPAID', N'Việc gia đình đột xuất đã báo trước >= 2 ngày', 1, N'PENDING',  0, NULL, @cs02, NULL, NULL),
        (@lt01, N'LT',   @lv_lt1,   N'PLANNED',   N'ROTATIONAL',  N'Nghỉ luân phiên định kỳ (QL trực quầy thay)', 0, N'APPROVED', 0, N'Lễ tân nghỉ không khóa slot khám/chăm sóc', @lt01, @ql01, DATEADD(DAY, -6, @now))
    ) v(uid, srole, ldate, cat, rgrp, det, blk, st, aff, rnote, cby, rby, rat)
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.leave_requests lr
        WHERE lr.staff_user_id = v.uid
          AND lr.leave_category = v.cat
          AND lr.leave_reason_group = v.rgrp
          AND lr.reason_detail = v.det
    )
      AND NOT EXISTS (
          SELECT 1 FROM dbo.leave_requests lr2
          WHERE lr2.staff_user_id = v.uid
            AND lr2.leave_date = v.ldate
            AND lr2.leave_status IN (N'PENDING', N'APPROVED')
      );

    -- Purchase orders (3 STOCKED opening POs shifted to -35..-33d strictly before ORD-FE-REV* -28..-18d + PO-202611-001..004)
    INSERT INTO dbo.purchase_orders (
        po_code, supplier_id, created_by_ql_id, po_status, expected_delivery_date,
        sent_at, supplier_responded_at, shipped_at, received_at, stocked_at, notes
    )
    SELECT v.code, v.sup, @ql01, v.st, v.expd, v.s_at, v.r_at, v.sh_at, v.rc_at, v.sk_at, v.note
    FROM (VALUES
        (N'PO-202611-000',  @sup_royal,   N'STOCKED',            CAST(DATEADD(DAY,-35,@now) AS DATE), DATEADD(DAY,-38,@now), DATEADD(DAY,-37,@now), DATEADD(DAY,-36,@now), DATEADD(DAY,-35,@now), DATEADD(DAY,-35,@now), N'Đơn nhập đầu kỳ nhóm Thức ăn & Dinh dưỡng'),
        (N'PO-202611-000M', @sup_vmd,     N'STOCKED',            CAST(DATEADD(DAY,-34,@now) AS DATE), DATEADD(DAY,-37,@now), DATEADD(DAY,-36,@now), DATEADD(DAY,-35,@now), DATEADD(DAY,-34,@now), DATEADD(DAY,-34,@now), N'Đơn nhập đầu kỳ Thuốc kê đơn & Vắc-xin'),
        (N'PO-202611-000P', @sup_petcare, N'STOCKED',            CAST(DATEADD(DAY,-33,@now) AS DATE), DATEADD(DAY,-36,@now), DATEADD(DAY,-35,@now), DATEADD(DAY,-34,@now), DATEADD(DAY,-33,@now), DATEADD(DAY,-33,@now), N'Đơn nhập đầu kỳ Phụ kiện & Chăm sóc'),
        (N'PO-202611-001',  @sup_royal,   N'SHIPPING',           dbo.fn_fe_workday(2),      DATEADD(DAY,-9,@now),  DATEADD(DAY,-8,@now),  DATEADD(DAY,-3,@now),  NULL,                  NULL,                  N'Đơn nhập đa dòng thức ăn định kỳ tuần 4'),
        (N'PO-202611-002',  @sup_vmd,     N'SUPPLIER_CONFIRMED', dbo.fn_fe_workday(3),      DATEADD(DAY,-7,@now),  DATEADD(DAY,-6,@now),  NULL,                  NULL,                  NULL,                  N'Đơn nhập bổ sung thuốc giảm đau thú y'),
        (N'PO-202611-003',  @sup_petcare, N'SENT',               dbo.fn_fe_workday(4),      DATEADD(DAY,-5,@now),  NULL,                  NULL,                  NULL,                  NULL,                  N'Đơn nhập dây dắt & tháp cào móng cho mèo'),
        (N'PO-202611-004',  @sup_vmd,     N'DRAFT',              dbo.fn_fe_workday(6),      NULL,                  NULL,                  NULL,                  NULL,                  NULL,                  N'Bản nháp dự trù thuốc kháng sinh cho tháng 12')
    ) v(code, sup, st, expd, s_at, r_at, sh_at, rc_at, sk_at, note)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.purchase_orders po WHERE po.po_code = v.code);

    -- AI Conversation (sample thread for demo customer)
    IF NOT EXISTS (SELECT 1 FROM dbo.ai_conversations WHERE customer_id = dbo.fn_fe_cust(N'USR-FE-KH01'))
    BEGIN
        INSERT INTO dbo.ai_conversations (customer_id, pet_id, title)
        VALUES (dbo.fn_fe_cust(N'USR-FE-KH01'), dbo.fn_fe_pet(N'PET-FE-0001'), N'Tư vấn dinh dưỡng & chăm sóc lông cho bé Mây Mây');
    END

    -- ========================================================================
    -- TIER 5: purchase_order_items, purchase_order_status_history,
    --         warehouse_proposals, appointments, ai_messages
    -- ========================================================================
    INSERT INTO dbo.purchase_order_items (
        po_id, product_id, ordered_quantity, supplier_confirmed_quantity,
        received_good_quantity, received_defective_quantity, unit_cost, line_total
    )
    SELECT
        po.po_id, p.product_id, v.qty, v.conf, v.good, 0, p.cost_price, CAST(v.qty * p.cost_price AS DECIMAL(15,2))
    FROM (VALUES
        -- PO-202611-000 (initial opening stock matching subsequent sales/adjustments)
        (N'PO-202611-000',  N'SKU-PROD-01', 35, 35, 35),
        (N'PO-202611-000',  N'SKU-PROD-02', 24, 24, 24),
        (N'PO-202611-000',  N'SKU-PROD-03', 35, 35, 35),
        (N'PO-202611-000',  N'SKU-PROD-04', 41, 41, 41),
        (N'PO-202611-000',  N'SKU-PROD-07', 25, 25, 25),
        -- PO-202611-000M (initial Rx & Vaccine stock)
        (N'PO-202611-000M', N'SKU-PROD-08', 44, 44, 44),
        (N'PO-202611-000M', N'SKU-RX-01',   464,464,464),
        (N'PO-202611-000M', N'SKU-RX-02',   93, 93, 93),
        (N'PO-202611-000M', N'SKU-RX-03',   620,620,620),
        (N'PO-202611-000M', N'SKU-RX-04',   310,310,310),
        (N'PO-202611-000M', N'SKU-RX-05',   95, 95, 95),
        (N'PO-202611-000M', N'SKU-RX-06',   140,140,140),
        (N'PO-202611-000M', N'SKU-RX-07',   280,280,280),
        (N'PO-202611-000M', N'SKU-RX-08',   520,520,520),
        (N'PO-202611-000M', N'SKU-RX-09',   120,120,120),
        (N'PO-202611-000M', N'SKU-RX-10',   75, 75, 75),
        (N'PO-202611-000M', N'SKU-RX-11',   90, 90, 90),
        (N'PO-202611-000M', N'SKU-RX-12',   360,360,360),
        (N'PO-202611-000M', N'SKU-VAC-01',  45, 45, 45),
        (N'PO-202611-000M', N'SKU-VAC-02',  32, 32, 32),
        (N'PO-202611-000M', N'SKU-VAC-03',  60, 60, 60),
        (N'PO-202611-000M', N'SKU-VAC-04',  18, 18, 18),
        -- PO-202611-000P (initial Accessories & Care stock)
        (N'PO-202611-000P', N'SKU-PROD-06', 35, 35, 35),
        (N'PO-202611-000P', N'SKU-PROD-09', 27, 27, 27),
        (N'PO-202611-000P', N'SKU-PROD-10', 30, 30, 30),
        (N'PO-202611-000P', N'SKU-PROD-11',  4,  4,  4),
        (N'PO-202611-000P', N'SKU-PROD-12', 21, 21, 21),
        (N'PO-202611-000P', N'SKU-PROD-14', 18, 18, 18),
        (N'PO-202611-000P', N'SKU-PROD-15',  3,  3,  3),
        -- Active FE POs (PO-202611-001..004)
        (N'PO-202611-001',  N'SKU-PROD-01', 20, 20,  0),
        (N'PO-202611-001',  N'SKU-PROD-02', 15, 15,  0),
        (N'PO-202611-002',  N'SKU-RX-02',   20, 20,  0),
        (N'PO-202611-003',  N'SKU-PROD-15', 15, NULL,0),
        (N'PO-202611-003',  N'SKU-PROD-11',  8, NULL,0),
        (N'PO-202611-004',  N'SKU-RX-01',  100, NULL,0)
    ) v(pcode, sku, qty, conf, good)
    INNER JOIN dbo.purchase_orders po ON po.po_code = v.pcode
    INNER JOIN dbo.products p ON p.sku = v.sku
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.purchase_order_items poi
        WHERE poi.po_id = po.po_id AND poi.product_id = p.product_id
    );

    -- Reconcile purchase_orders.total_amount = SUM(purchase_order_items.line_total)
    UPDATE po
    SET po.total_amount = agg.calc_total
    FROM dbo.purchase_orders po
    INNER JOIN (
        SELECT po_id, SUM(line_total) AS calc_total
        FROM dbo.purchase_order_items
        GROUP BY po_id
    ) agg ON agg.po_id = po.po_id
    WHERE po.total_amount <> agg.calc_total;

    -- PO status history (PO-202611-001..004) — per-row idempotent
    DECLARE @sup1_uid BIGINT = dbo.fn_fe_uid(N'USR-FE-SUP01');
    DECLARE @sup2_uid BIGINT = dbo.fn_fe_uid(N'USR-FE-SUP02');

    INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note)
    SELECT po.po_id, v.old_s, v.new_s, v.actor, v.note
    FROM (VALUES
        (N'PO-202611-001', N'DRAFT',              N'SENT',               @ql01,     N'Gửi 2 mặt hàng tới Royal Canin Việt Nam'),
        (N'PO-202611-001', N'SENT',               N'SUPPLIER_CONFIRMED', @sup1_uid, N'NCC xác nhận đủ số lượng'),
        (N'PO-202611-001', N'SUPPLIER_CONFIRMED', N'SHIPPING',           @sup1_uid, N'NCC xuất giao hàng'),
        (N'PO-202611-002', N'DRAFT',              N'SENT',               @ql01,     N'Gửi đơn nhập thuốc giảm đau tới Vemedim'),
        (N'PO-202611-002', N'SENT',               N'SUPPLIER_CONFIRMED', @sup2_uid, N'NCC xác nhận đủ số lượng'),
        (N'PO-202611-003', N'DRAFT',              N'SENT',               @ql01,     N'Gửi 2 mặt hàng tới Petcare Accessories Co.'),
        (N'PO-202611-004', NULL,                  N'DRAFT',              @ql01,     N'Tạo đơn nháp nội bộ')
    ) v(pcode, old_s, new_s, actor, note)
    INNER JOIN dbo.purchase_orders po ON po.po_code = v.pcode
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.purchase_order_status_history h
        WHERE h.po_id = po.po_id
          AND ((h.old_status IS NULL AND v.old_s IS NULL) OR h.old_status = v.old_s)
          AND h.new_status = v.new_s
    );

    -- Warehouse proposal (mbr-seed-01)
    IF NOT EXISTS (SELECT 1 FROM dbo.warehouse_proposals WHERE proposal_code = N'PRP-FE-0001')
    BEGIN
        INSERT INTO dbo.warehouse_proposals (
            proposal_code, proposal_type, product_id, proposed_quantity, suggested_supplier_id,
            reason, proposal_status, proposed_by_doctor_id
        )
        VALUES (
            N'PRP-FE-0001', N'RESTOCK', dbo.fn_fe_prod(N'SKU-RX-02'), 10, @sup_vmd,
            N'Nhu cầu giảm đau sau phẫu thuật tăng cao trong tuần, đề xuất Quản lý nhập bổ sung thêm vào Kho thuốc chung.',
            N'PENDING', @bs01
        );
    END

    -- AI messages — per-row idempotent
    DECLARE @ai_conv_id BIGINT = (SELECT TOP 1 conversation_id FROM dbo.ai_conversations WHERE customer_id = dbo.fn_fe_cust(N'USR-FE-KH01'));
    IF @ai_conv_id IS NOT NULL
    BEGIN
        INSERT INTO dbo.ai_messages (conversation_id, sender_role, content)
        SELECT @ai_conv_id, v.srole, v.cnt
        FROM (VALUES
            (N'CUSTOMER',  N'Bé Mây Mây (Scottish Fold 3.8kg) bị dị ứng hải sản, mình nên chọn hạt nào cho bé?'),
            (N'ASSISTANT', N'Bé nên tránh các dòng thức ăn chứa tôm/cua và có thể dùng Hạt NutriPet hữu cơ đa loài (gà + cá hồi tinh lọc) hoặc đặt lịch khám dinh dưỡng với Bác sĩ thú y Animora để kiểm tra thêm.')
        ) v(srole, cnt)
        WHERE NOT EXISTS (
            SELECT 1 FROM dbo.ai_messages am
            WHERE am.conversation_id = @ai_conv_id
              AND am.sender_role = v.srole
              AND am.content = v.cnt
        );
    END

    -- Appointments (DL-2026-1001..1017 + past completed appointments for prescriptions & reviews)
    -- Strictly non-Sunday, 08:00-12:00 / 13:00-17:00, no 12:00-13:00 overlap, no out-of-scope huan-luyen
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1001', N'PET-FE-0026', N'ONLINE',  N'NONE',        1, '09:00:00', N'PREPAID',  N'NEEDS_REASSIGNMENT', N'PAID',        N'USR-FE-KH21', N'SV-KHAM-TQ', N'BS01',   1, NULL, NULL, 0, 0, NULL, NULL, NULL, NULL, N'BS01 nghỉ đột xuất — chờ khách chọn PA1/PA2';
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1002', N'PET-FE-0027', N'ONLINE',  N'NONE',        1, '14:00:00', N'PREPAID',  N'NEEDS_REASSIGNMENT', N'PAID',        N'USR-FE-KH22', N'SV-CAT-TIA', N'NVCS01', 1, NULL, NULL, 0, 0, NULL, NULL, NULL, NULL, N'NVCS01 nghỉ đột xuất — quá hạn 24h sẵn sàng áp mặc định';
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1003', N'PET-FE-0028', N'ONLINE',  N'NONE',        2, '10:00:00', N'PREPAID',  N'HOLDING',            N'UNPAID',      N'USR-FE-KH23', N'SV-TIEM',    N'BS02',   0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1004', N'PET-FE-0029', N'ONLINE',  N'NONE',        1, '13:30:00', N'PREPAID',  N'CONFIRMED',          N'PAID',        N'USR-FE-KH24', N'SV-KHAM-TQ', N'BS03',   1, N'SV-CAT-TIA', N'NVCS02', 0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1005', N'PET-FE-0015', N'COUNTER', N'SCHEDULED',   0, '11:00:00', N'POSTPAID', N'CONFIRMED',          N'UNPAID',      N'USR-FE-LT01', N'SV-XN',      N'BS03',   0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1006', N'PET-FE-0038', N'COUNTER', N'WALK_IN_NOW', 0, '09:30:00', N'POSTPAID', N'IN_PROGRESS',        N'UNPAID',      N'USR-FE-LT01', N'SV-CAT-TIA', N'NVCS02', 0, NULL, NULL, 0, 0, NULL, NULL, 16.20, N'Cân thực tế tại quầy tăng từ 13.5kg lên 16.2kg — khách đồng ý giá mới';
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1007', N'PET-FE-0039', N'ONLINE',  N'NONE',        0, '10:00:00', N'PREPAID',  N'CHECKED_IN',         N'PAID',        N'USR-FE-KH31', N'SV-KHAM-TQ', N'BS01',   0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1008', N'PET-FE-0030', N'ONLINE',  N'NONE',       -1, '10:00:00', N'PREPAID',  N'COMPLETED',          N'PAID',        N'USR-FE-KH25', N'SV-KHAM-TQ', N'BS01',   0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1009', N'PET-FE-0031', N'ONLINE',  N'NONE',       -2, '15:00:00', N'PREPAID',  N'CANCELLED',          N'PARTIAL_FEE', N'USR-FE-KH26', N'SV-TAM',     N'NVCS01', 0, NULL, NULL, 0, 30, N'CUSTOMER', N'Khách hủy trong vòng < 3 giờ — giữ 30%, hoàn 70%';
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1010', N'PET-FE-0017', N'ONLINE',  N'NONE',       -2, '08:30:00', N'POSTPAID', N'NO_SHOW',            N'UNPAID',      N'USR-FE-KH07', N'SV-KHAM-TQ', N'BS02',   0, NULL, NULL, 0,  0, NULL, N'Quá 15 phút ân hạn chưa Check-in (+1 Violation)';
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1011', N'PET-FE-0017', N'ONLINE',  N'NONE',       -6, '14:00:00', N'POSTPAID', N'CANCELLED',          N'UNPAID',      N'USR-FE-KH07', N'SV-TAM',     N'NVCS02', 0, NULL, NULL, 0,  0, N'CUSTOMER', N'Khách hủy đơn trả sau trong vòng < 3 giờ (+1 Violation)';
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1012', N'PET-FE-0032', N'ONLINE',  N'NONE',       -4, '15:00:00', N'PREPAID',  N'CANCELLED',          N'REFUNDED',    N'USR-FE-KH27', N'SV-TIEM',    N'BS02',   0, NULL, NULL, 0,  0, N'CUSTOMER', N'Khách hủy trước >= 3 giờ — hoàn 100% tiền đã trả';
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1013', N'PET-FE-0033', N'COUNTER', N'WALK_IN_NOW', 0, '14:00:00', N'POSTPAID', N'CHECKED_IN',         N'UNPAID',      N'USR-FE-LT01', N'SV-KHAM-TQ', N'BS01',   0, N'SV-TAM', N'NVCS01', 0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1014', N'PET-FE-0040', N'COUNTER', N'WALK_IN_NOW', 0, '13:30:00', N'POSTPAID', N'IN_PROGRESS',        N'UNPAID',      N'USR-FE-LT01', N'SV-TAM',     N'NVCS01', 0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1015', N'PET-FE-0041', N'COUNTER', N'WALK_IN_NOW', 0, '11:00:00', N'POSTPAID', N'COMPLETED',          N'UNPAID',      N'USR-FE-LT01', N'SV-TIEM',    N'BS02',   0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1016', N'PET-FE-0034', N'ONLINE',  N'NONE',        0, '08:30:00', N'PREPAID',  N'COMPLETED',          N'PAID',        N'USR-FE-KH29', N'SV-KHAM-TQ', N'BS01',   0;
    EXEC dbo.usp_fe_seed_appt N'DL-2026-1017', N'PET-FE-0035', N'ONLINE',  N'NONE',        0, '15:30:00', N'PREPAID',  N'CONFIRMED',          N'PAID',        N'USR-FE-KH30', N'SV-TIEM',    N'BS02',   0;

    -- Past COMPLETED appointments supporting SEED_PRESCRIPTIONS (RX-2024-0988, 1015, 1044) & SEED_REVIEWS
    EXEC dbo.usp_fe_seed_appt N'APT-FE-RX1',  N'PET-FE-0019', N'ONLINE', N'NONE', -14, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH08', N'SV-KHAM-TQ', N'BS01',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-RX2',  N'PET-FE-0024', N'ONLINE', N'NONE', -30, '10:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH12', N'SV-KHAM-TQ', N'BS01',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-RX3',  N'PET-FE-0009', N'ONLINE', N'NONE', -20, '14:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH03', N'SV-KHAM-TQ', N'BS01',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV4', N'PET-FE-0022', N'ONLINE', N'NONE',  -5, '10:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH10', N'SV-CAT-TIA', N'NVCS01', 1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV5', N'PET-FE-0024', N'ONLINE', N'NONE',  -3, '14:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH12', N'SV-TAM',     N'NVCS02', 0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV6', N'PET-FE-0007', N'ONLINE', N'NONE',  -7, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH02', N'SV-KHAM-TQ', N'BS02',   0;

    -- Additional COMPLETED appointments so every Vet & Care Staff has 6-7 verified reviews (5-10 range)
    -- BS01 (+5 -> 9 total)
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV101', N'PET-FE-0001', N'ONLINE', N'NONE',  -8, '08:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH01', N'SV-KHAM-TQ',  N'BS01',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV102', N'PET-FE-0011', N'ONLINE', N'NONE', -11, '10:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH04', N'SV-XN',       N'BS01',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV103', N'PET-FE-0002', N'ONLINE', N'NONE', -17, '15:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH14', N'SV-TIEM',     N'BS01',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV104', N'PET-FE-0006', N'ONLINE', N'NONE', -21, '13:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH18', N'SV-KHAM-TQ',  N'BS01',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV105', N'PET-FE-0008', N'ONLINE', N'NONE', -25, '09:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH02', N'SV-TAY-GIUN', N'BS01',   0;
    -- BS02 (+7 -> 8 total)
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV201', N'PET-FE-0003', N'ONLINE', N'NONE',  -4, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH15', N'SV-KHAM-TQ',  N'BS02',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV202', N'PET-FE-0004', N'ONLINE', N'NONE',  -6, '10:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH16', N'SV-KHAM-TQ',  N'BS02',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV203', N'PET-FE-0005', N'ONLINE', N'NONE',  -9, '14:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH17', N'SV-TAY-GIUN', N'BS02',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV204', N'PET-FE-0008', N'ONLINE', N'NONE', -12, '08:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH02', N'SV-TIEM',     N'BS02',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV205', N'PET-FE-0018', N'ONLINE', N'NONE', -16, '15:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH07', N'SV-KHAM-TQ',  N'BS02',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV206', N'PET-FE-0012', N'ONLINE', N'NONE', -21, '10:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH04', N'SV-TIEM',     N'BS02',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV207', N'PET-FE-0001', N'ONLINE', N'NONE', -25, '14:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH01', N'SV-KHAM-TQ',  N'BS02',   1;
    -- BS03 (+9 -> 9 total)
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV301', N'PET-FE-0006', N'ONLINE', N'NONE',  -4, '10:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH18', N'SV-XN',       N'BS03',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV302', N'PET-FE-0011', N'ONLINE', N'NONE',  -7, '13:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH04', N'SV-XN',       N'BS03',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV303', N'PET-FE-0015', N'ONLINE', N'NONE', -10, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH06', N'SV-KHAM-TQ',  N'BS03',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV304', N'PET-FE-0016', N'ONLINE', N'NONE', -13, '14:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH06', N'SV-XN',       N'BS03',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV305', N'PET-FE-0001', N'ONLINE', N'NONE', -18, '09:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH01', N'SV-KHAM-TQ',  N'BS03',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV306', N'PET-FE-0002', N'ONLINE', N'NONE', -22, '15:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH14', N'SV-XN',       N'BS03',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV307', N'PET-FE-0009', N'ONLINE', N'NONE', -26, '10:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH03', N'SV-KHAM-TQ',  N'BS03',   0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV308', N'PET-FE-0007', N'ONLINE', N'NONE', -27, '14:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH02', N'SV-TIEM',     N'BS03',   1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV309', N'PET-FE-0012', N'ONLINE', N'NONE', -29, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH04', N'SV-XN',       N'BS03',   0;
    -- BS-776712 (+4 -> 4 total)
    EXEC dbo.usp_fe_seed_appt N'APT-BS4-REV01', N'PET-FE-0001', N'ONLINE', N'NONE', -18, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH01', N'SV-KHAM-TQ',  N'BS-776712', 1;
    EXEC dbo.usp_fe_seed_appt N'APT-BS4-REV02', N'PET-FE-0009', N'ONLINE', N'NONE', -12, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH03', N'SV-XN',       N'BS-776712', 1;
    EXEC dbo.usp_fe_seed_appt N'APT-BS4-REV03', N'PET-FE-0011', N'ONLINE', N'NONE',  -7, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH04', N'SV-KHAM-TQ',  N'BS-776712', 1;
    EXEC dbo.usp_fe_seed_appt N'APT-BS4-REV04', N'PET-FE-0014', N'ONLINE', N'NONE',  -4, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH05', N'SV-TIEM',     N'BS-776712', 1;
    -- NVCS01 (+6 -> 7 total)
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV401', N'PET-FE-0006', N'ONLINE', N'NONE',  -4, '13:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH18', N'SV-SPA',      N'NVCS01', 1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV402', N'PET-FE-0009', N'ONLINE', N'NONE',  -8, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH03', N'SV-TAM',      N'NVCS01', 1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV403', N'PET-FE-0001', N'ONLINE', N'NONE', -11, '14:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH01', N'SV-TAI-MONG', N'NVCS01', 0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV404', N'PET-FE-0016', N'ONLINE', N'NONE', -15, '08:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH06', N'SV-TAM',      N'NVCS01', 0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV405', N'PET-FE-0003', N'ONLINE', N'NONE', -19, '15:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH15', N'SV-TAI-MONG', N'NVCS01', 0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV406', N'PET-FE-0012', N'ONLINE', N'NONE', -24, '09:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH04', N'SV-CAT-TIA',  N'NVCS01', 1;
    -- NVCS02 (+5 -> 6 total)
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV501', N'PET-FE-0007', N'ONLINE', N'NONE',  -5, '08:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH02', N'SV-CAT-TIA',  N'NVCS02', 1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV502', N'PET-FE-0015', N'ONLINE', N'NONE',  -9, '13:30:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH06', N'SV-TAI-MONG', N'NVCS02', 0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV503', N'PET-FE-0002', N'ONLINE', N'NONE', -13, '09:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH14', N'SV-SPA',      N'NVCS02', 1;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV504', N'PET-FE-0011', N'ONLINE', N'NONE', -17, '14:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH04', N'SV-TAM',      N'NVCS02', 0;
    EXEC dbo.usp_fe_seed_appt N'APT-FE-REV505', N'PET-FE-0008', N'ONLINE', N'NONE', -23, '10:00:00', N'PREPAID', N'COMPLETED', N'PAID', N'USR-FE-KH02', N'SV-SPA',      N'NVCS02', 0;

    -- ========================================================================
    -- TIER 6: appointment_care_step_logs, customer_violations, pet_weight_logs,
    --         medical_records, pet_health_schedules, emergency_leave_reassignments, service_reviews
    -- ========================================================================
    -- Care step logs for DL-2026-1006 & DL-2026-1014 — per-row idempotent
    DECLARE @item_1006 BIGINT = (SELECT appointment_item_id FROM dbo.appointment_items WHERE appointment_id = dbo.fn_fe_apt(N'DL-2026-1006') AND sequence_order = 1);
    DECLARE @item_1014 BIGINT = (SELECT appointment_item_id FROM dbo.appointment_items WHERE appointment_id = dbo.fn_fe_apt(N'DL-2026-1014') AND sequence_order = 1);

    INSERT INTO dbo.appointment_care_step_logs (appointment_item_id, step_stage, step_label, pet_condition_note, recorded_by_user_id)
    SELECT v.item_id, v.stage, v.lbl, v.note, v.actor
    FROM (VALUES
        (@item_1006, 1, N'Tiếp nhận', N'Đã tiếp nhận bé & xác nhận cân thực tế 16.2 kg', @lt01),
        (@item_1006, 2, N'Đang làm',  N'Đang tắm thảo mộc & gỡ rối lông',                @cs02),
        (@item_1014, 1, N'Tiếp nhận', N'Tiếp nhận bé Bơ Sữa tại quầy',                    @lt01),
        (@item_1014, 2, N'Đang làm',  N'Đang chải gỡ rối & tắm thảo mộc',                 @cs01)
    ) v(item_id, stage, lbl, note, actor)
    WHERE v.item_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM dbo.appointment_care_step_logs l
          WHERE l.appointment_item_id = v.item_id AND l.step_stage = v.stage
      );

    -- Customer violations (2 active violations for Đặng Quốc Minh -> is_postpaid_locked = 1)
    INSERT INTO dbo.customer_violations (customer_id, appointment_id, violation_type, occurred_at)
    SELECT dbo.fn_fe_cust(N'USR-FE-KH07'), dbo.fn_fe_apt(v.acode), v.vtype, DATEADD(DAY, v.d_off, @now)
    FROM (VALUES
        (N'DL-2026-1010', N'NO_SHOW',              -2),
        (N'DL-2026-1011', N'LATE_CANCEL_POSTPAID', -6)
    ) v(acode, vtype, d_off)
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.customer_violations cv
        WHERE cv.appointment_id = dbo.fn_fe_apt(v.acode) AND cv.is_reverted = 0
    );

    -- Pet weight logs (cleaned timeline + counter weighing) — per-row idempotent
    INSERT INTO dbo.pet_weight_logs (pet_id, appointment_id, weight_kg, measurement_source, recorded_by_user_id, recorded_by_role, note, recorded_at)
    SELECT v.pid, v.aid, v.w, v.src, v.uid, v.urole, v.note, v.rat
    FROM (VALUES
        (dbo.fn_fe_pet(N'PET-FE-0001'), NULL,                              CAST(3.40  AS DECIMAL(6,2)), N'INITIAL_DECLARED', dbo.fn_fe_uid(N'USR-FE-KH01'), N'KH', N'Khai báo ban đầu',                  DATEADD(DAY,-90,@now)),
        (dbo.fn_fe_pet(N'PET-FE-0001'), NULL,                              CAST(3.60  AS DECIMAL(6,2)), N'DOCTOR_UPDATE',    @bs01,                           N'BS', N'Kiểm tra định kỳ',                  DATEADD(DAY,-30,@now)),
        (dbo.fn_fe_pet(N'PET-FE-0001'), NULL,                              CAST(3.80  AS DECIMAL(6,2)), N'DOCTOR_UPDATE',    @bs01,                           N'BS', N'Khóa cân nặng y tế',                DATEADD(DAY,-3,@now)),
        (dbo.fn_fe_pet(N'PET-FE-0019'), NULL,                              CAST(11.20 AS DECIMAL(6,2)), N'INITIAL_DECLARED', dbo.fn_fe_uid(N'USR-FE-KH08'), N'KH', N'Khai báo ban đầu',                  DATEADD(DAY,-60,@now)),
        (dbo.fn_fe_pet(N'PET-FE-0019'), dbo.fn_fe_apt(N'APT-FE-RX1'),      CAST(11.80 AS DECIMAL(6,2)), N'SOAP_EXAM',        @bs01,                           N'BS', N'Cân đo khi khám tai',               DATEADD(DAY,-14,@now)),
        (dbo.fn_fe_pet(N'PET-FE-0038'), dbo.fn_fe_apt(N'DL-2026-1006'),   CAST(16.20 AS DECIMAL(6,2)), N'COUNTER_WEIGHING', @lt01,                           N'LT', N'Cân thực tế tại quầy tăng hạng cân', @now)
    ) v(pid, aid, w, src, uid, urole, note, rat)
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.pet_weight_logs pwl
        WHERE pwl.pet_id = v.pid
          AND pwl.measurement_source = v.src
          AND pwl.weight_kg = v.w
          AND ISNULL(pwl.note, N'') = ISNULL(v.note, N'')
    );

    -- Medical records (SOAP) — 1-1 with completed vet appointments
    INSERT INTO dbo.medical_records (
        record_code, pet_id, appointment_id, doctor_user_id, visit_date,
        actual_weight_kg, temperature_c, subjective_symptoms, objective_findings,
        assessment_diagnosis, severity_level, plan_treatment, doctor_advice,
        care_notes_for_staff, follow_up_date
    )
    SELECT
        v.rcode, dbo.fn_fe_pet(v.pcode), dbo.fn_fe_apt(v.acode), @bs01, dbo.fn_fe_workday(v.voff),
        v.w, v.temp, v.s, v.o, v.a, v.sev, v.p, v.adv, v.cnote, v.fup
    FROM (VALUES
        (N'EMR-FE-0001', N'PET-FE-0030', N'DL-2026-1008', -1, CAST(11.50 AS DECIMAL(6,2)), CAST(38.5 AS DECIMAL(4,1)),
         N'Đau khớp nhẹ sau vận động mạnh', N'Khớp gối hơi sưng, niêm mạc hồng',
         N'Viêm khớp nhẹ cấp tính', N'MILD', N'Kháng viêm giảm đau Meloxicam 5 ngày', N'Hạn chế nhảy cao 1 tuần',
         N'Tránh bế xốc phần thân sau khi tắm', dbo.fn_fe_workday(6)),
        (N'EMR-FE-0002', N'PET-FE-0019', N'APT-FE-RX1', -14, CAST(11.80 AS DECIMAL(6,2)), CAST(38.6 AS DECIMAL(4,1)),
         N'Gãi tai dữ dội, lắc đầu liên tục, dịch nâu đọng vành tai.', N'Ống tai ngoài sung huyết, nhiều dịch nâu',
         N'Viêm ống tai ngoài cấp tính do nấm men Malassezia', N'MILD', N'Vệ sinh tai trước khi nhỏ Dexoryl + giảm đau Meloxicam',
         N'Nếu sau 10 ngày tai còn đỏ hoặc có dịch hôi cần tái khám ngay.',
         N'Vệ sinh tai nhẹ nhàng bằng dung dịch chuyên dụng, tránh nước vào ống tai', dbo.fn_fe_workday(1)),
        (N'EMR-FE-0003', N'PET-FE-0024', N'APT-FE-RX2', -30, CAST(29.50 AS DECIMAL(6,2)), CAST(39.6 AS DECIMAL(4,1)),
         N'Ho khạc nhiều, sốt, bỏ ăn', N'Phổi ran ẩm, hạch dưới hàm sưng',
         N'Nhiễm khuẩn hô hấp trên diện rộng', N'SEVERE', N'Kháng sinh Synulox 14 ngày theo dõi sát',
         N'Bệnh nặng, tuyệt đối không tự ý mua lại thuốc mà phải khám lại trực tiếp.',
         N'Cần giữ ấm, không tắm nước lạnh trong thời gian điều trị', dbo.fn_fe_workday(3)),
        (N'EMR-FE-0004', N'PET-FE-0009', N'APT-FE-RX3', -20, CAST(4.20 AS DECIMAL(6,2)), CAST(38.4 AS DECIMAL(4,1)),
         N'Đi phân lỏng sau khi đổi loại hạt mới', N'Nhu động ruột tăng nhẹ, không mất nước',
         N'Rối loạn hệ vi sinh đường ruột sau đổi thức ăn', N'MILD', N'Men vi sinh Pro-Kolin 7 ngày',
         N'Chuyển đổi hạt từ từ trong 5-7 ngày.', N'Theo dõi tình trạng phân', NULL)
    ) v(rcode, pcode, acode, voff, w, temp, s, o, a, sev, p, adv, cnote, fup)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.medical_records mr WHERE mr.record_code = v.rcode);

    -- Pet health schedules (VACCINATION / DEWORMING / FOLLOW_UP only; care-107 microchip stripped; spa excluded) — per-row idempotent
    INSERT INTO dbo.pet_health_schedules (
        pet_id, medical_record_id, schedule_type, title, performed_date, next_due_date, reminder_status, notes, created_by_user_id
    )
    SELECT v.pid, NULL, v.stype, v.title, v.pdate, v.ndate, v.rst, v.notes, v.cby
    FROM (VALUES
        (dbo.fn_fe_pet(N'PET-FE-0001'), N'VACCINATION', N'Vắc-xin 4 bệnh ở mèo (FVRCP mũi nhắc)',
         DATEADD(DAY,-356,CAST(@now AS DATE)), DATEADD(DAY,9,CAST(@now AS DATE)), N'PENDING',
         N'Theo dõi nhiệt độ 24h sau tiêm, bé ăn ngủ tốt.', @bs01),
        (dbo.fn_fe_pet(N'PET-FE-0001'), N'DEWORMING',   N'Tẩy giun & nhỏ gáy nội ngoại ký sinh Revolution',
         DATEADD(DAY,-24,CAST(@now AS DATE)), DATEADD(DAY,66,CAST(@now AS DATE)), N'COMPLETED',
         N'Nhỏ gáy định kỳ mỗi quý, lông mượt không rụng.', @bs01),
        (dbo.fn_fe_pet(N'PET-FE-0001'), N'FOLLOW_UP',   N'Khám sức khỏe đầu đời',
         CAST('2024-06-18' AS DATE), NULL, N'COMPLETED',
         N'Khám tổng quát định kỳ phát triển khỏe mạnh (đã làm sạch dữ liệu ngoài phạm vi).', @bs01),
        (dbo.fn_fe_pet(N'PET-FE-0002'), N'VACCINATION', N'Vắc-xin phòng Ho cũi chó (Bordetella)',
         DATEADD(DAY,-371,CAST(@now AS DATE)), DATEADD(DAY,-6,CAST(@now AS DATE)), N'PENDING',
         N'Mũi nhắc hàng năm cần đặt lịch tiêm sớm.', @bs02),
        (dbo.fn_fe_pet(N'PET-FE-0003'), N'FOLLOW_UP',   N'Kiểm tra & mài răng cửa định kỳ cho thỏ',
         DATEADD(DAY,-76,CAST(@now AS DATE)), DATEADD(DAY,14,CAST(@now AS DATE)), N'PENDING',
         N'Răng hàm mọc đều, khuyến nghị ăn thêm cỏ Timothy.', @bs02),
        (dbo.fn_fe_pet(N'PET-FE-0006'), N'DEWORMING',   N'Tẩy giun tim định kỳ Heartgard Plus',
         DATEADD(DAY,-25,CAST(@now AS DATE)), DATEADD(DAY,5,CAST(@now AS DATE)), N'PENDING',
         N'Nhắc lịch uống viên tiếp theo vào tuần tới.', @bs01)
    ) v(pid, stype, title, pdate, ndate, rst, notes, cby)
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.pet_health_schedules phs
        WHERE phs.pet_id = v.pid
          AND phs.schedule_type = v.stype
          AND phs.title = v.title
    );

    -- Emergency leave reassignments for DL-2026-1001 & DL-2026-1002
    DECLARE @lr_bs01 BIGINT = (SELECT TOP 1 leave_request_id FROM dbo.leave_requests WHERE staff_user_id = @bs01 AND leave_category = N'EMERGENCY');
    DECLARE @lr_cs01 BIGINT = (SELECT TOP 1 leave_request_id FROM dbo.leave_requests WHERE staff_user_id = @cs01 AND leave_category = N'EMERGENCY');

    IF @lr_bs01 IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.emergency_leave_reassignments WHERE appointment_id = dbo.fn_fe_apt(N'DL-2026-1001')
    )
    BEGIN
        INSERT INTO dbo.emergency_leave_reassignments (
            leave_request_id, appointment_id, appointment_item_id, original_staff_user_id,
            is_preferred_staff, resolution_option, customer_deadline_at, notes
        )
        SELECT
            @lr_bs01, a.appointment_id, ai.appointment_item_id, @bs01,
            1, N'PENDING_DECISION', DATEADD(HOUR, 18, @now),
            N'Đơn chọn đích danh (+10%) — liên hệ khách chọn PA1 hoặc PA2'
        FROM dbo.appointments a
        INNER JOIN dbo.appointment_items ai ON ai.appointment_id = a.appointment_id AND ai.sequence_order = 1
        WHERE a.appointment_code = N'DL-2026-1001';
    END

    IF @lr_cs01 IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.emergency_leave_reassignments WHERE appointment_id = dbo.fn_fe_apt(N'DL-2026-1002')
    )
    BEGIN
        INSERT INTO dbo.emergency_leave_reassignments (
            leave_request_id, appointment_id, appointment_item_id, original_staff_user_id,
            is_preferred_staff, resolution_option, customer_deadline_at, notes
        )
        SELECT
            @lr_cs01, a.appointment_id, ai.appointment_item_id, @cs01,
            1, N'PENDING_DECISION', DATEADD(HOUR, -2, @now),
            N'Quá hạn 24h phản hồi — sẵn sàng áp phương án mặc định'
        FROM dbo.appointments a
        INNER JOIN dbo.appointment_items ai ON ai.appointment_id = a.appointment_id AND ai.sequence_order = 1
        WHERE a.appointment_code = N'DL-2026-1002';
    END

    -- Service reviews (1-1 with distinct COMPLETED appointments)
    INSERT INTO dbo.service_reviews (appointment_id, customer_id, staff_user_id, rating, comment)
    SELECT a.appointment_id, a.customer_id, v.staff_uid, v.rating, v.cmt
    FROM (VALUES
        (N'APT-FE-RX1',   @bs01, 5, N'Bác sĩ cực kỳ ân cần, giải thích kỹ nguyên nhân nấm tai của bé Corgi. Nhỏ thuốc 3 ngày bé đã hết gãi!'),
        (N'APT-FE-RX3',   @bs01, 5, N'Phòng khám sạch sẽ, bác sĩ tư vấn dinh dưỡng chi tiết giúp mèo nhà mình không bị thừa cân nữa.'),
        (N'APT-FE-RX2',   @bs01, 4, N'Bác sĩ khám kỹ, kê đơn rõ ràng, bé phục hồi nhanh.'),
        (N'APT-FE-REV4',  @cs01, 5, N'Chị Thùy cắt mặt tròn Teddy cho bé Poodle nhà mình siêu xinh, thơm phức suốt cả tuần!'),
        (N'APT-FE-REV5',  @cs02, 5, N'Anh Tuấn Anh tắm thảo mộc cho bé Golden rất chu đáo, cập nhật tình trạng rõ ràng!'),
        (N'APT-FE-REV6',  @bs02, 5, N'Bác sĩ nhẹ nhàng, bé Bơ không sợ khi kiểm tra tổng quát.'),
        (N'DL-2026-1016', @bs01, 5, N'Quy trình check-in và thanh toán rất nhanh chóng, chuyên nghiệp.'),
        -- BS01 (+5 -> 9 total)
        (N'APT-FE-REV101', @bs01, 5, N'Bác sĩ khám rất kỹ, hướng dẫn chế độ ăn cho bé Mây Mây bị dị ứng hải sản cực kỳ dễ hiểu.'),
        (N'APT-FE-REV102', @bs01, 5, N'Kết quả xét nghiệm có nhanh, bác sĩ giải thích từng chỉ số rõ ràng, mình rất yên tâm.'),
        (N'APT-FE-REV103', @bs01, 4, N'Tiêm nhẹ tay, bé không khóc. Cuối tuần hơi đông nhưng dịch vụ rất chu đáo.'),
        (N'APT-FE-REV104', @bs01, 5, N'Bác sĩ kiểm tra da liễu cho bé Mochi rất kỹ, chỉ định đúng thuốc nên bé hết ngứa nhanh.'),
        (N'APT-FE-REV105', @bs01, 5, N'Tẩy giun nhanh gọn, bác sĩ cân đo và lưu sổ sức khỏe điện tử rất đầy đủ.'),
        -- BS02 (+7 -> 8 total)
        (N'APT-FE-REV201', @bs02, 5, N'Bác sĩ am hiểu thỏ cảnh, bế bé Bông Gòn rất dịu dàng nên bé không hề bị hoảng.'),
        (N'APT-FE-REV202', @bs02, 5, N'Ít phòng khám nhận khám chuột hamster kỹ như vậy, bác sĩ kiểm tra răng và lông rất chu đáo!'),
        (N'APT-FE-REV203', @bs02, 4, N'Phác đồ tẩy giun rõ ràng, nhắc lịch hẹn mũi tiếp theo trên sổ sức khỏe điện tử rất tiện.'),
        (N'APT-FE-REV204', @bs02, 5, N'Bé Sữa rất sợ người lạ nhưng bác sĩ trấn an khéo lắm, tiêm xong còn theo dõi phản ứng kỹ càng.'),
        (N'APT-FE-REV205', @bs02, 5, N'Tư vấn dinh dưỡng cỏ khô cho thỏ cực kỳ có tâm, bé Kem ăn khỏe hơn hẳn sau 1 tuần.'),
        (N'APT-FE-REV206', @bs02, 5, N'Vắc-xin có nguồn gốc rõ ràng, cập nhật ngay vào sổ tiêm điện tử. Sẽ quay lại đều đặn!'),
        (N'APT-FE-REV207', @bs02, 5, N'Bé Mây Mây hơi nhát nhưng bác sĩ khám nhẹ nhàng, giải thích lịch tiêm nhắc rất rõ ràng.'),
        -- BS03 (+9 -> 9 total)
        (N'APT-FE-REV301', @bs03, 5, N'Bác sĩ siêu âm nhẹ nhàng, phân tích hình ảnh chẩn đoán rất dễ hiểu cho chủ nuôi.'),
        (N'APT-FE-REV302', @bs03, 5, N'Chuyên môn ngoại khoa và chẩn đoán hình ảnh rất vững, tư vấn phương án điều trị hợp lý.'),
        (N'APT-FE-REV303', @bs03, 5, N'Bé Shiba khá khó tính nhưng bác sĩ tiếp cận rất chuyên nghiệp, khám tổng quát nhanh gọn.'),
        (N'APT-FE-REV304', @bs03, 4, N'Thiết bị siêu âm hiện đại, kết quả chính xác. Bác sĩ dặn dò chăm sóc hậu khám rất kỹ.'),
        (N'APT-FE-REV305', @bs03, 5, N'Kiểm tra răng miệng và nội khoa cho bé Mây Mây rất tỉ mỉ, ghi chú đầy đủ trên hồ sơ online.'),
        (N'APT-FE-REV306', @bs03, 5, N'Rất hài lòng với sự tận tâm của bác sĩ, giải đáp mọi thắc mắc về khớp cho chó Golden lớn.'),
        (N'APT-FE-REV307', @bs03, 5, N'Bác sĩ thân thiện, nhẹ tay và rất kiên nhẫn với mèo nhạy cảm. Rất đáng tin cậy!'),
        (N'APT-FE-REV308', @bs03, 5, N'Khám và tư vấn phòng bệnh cho bé Corgi cực kỳ chi tiết, thái độ vui vẻ chuyên nghiệp.'),
        (N'APT-FE-REV309', @bs03, 5, N'Chẩn đoán hình ảnh rất chuẩn, theo dõi sát sao giúp bé Max hồi phục nhanh chóng.'),
        -- BS-776712 (+4 -> 4 total)
        (N'APT-BS4-REV01', @bs04, 5, N'Bác sĩ Tuấn Anh tư vấn ngoại khoa rất tận tâm, giải thích cặn kẽ từng bước chăm sóc sau tiểu phẫu cho bé.'),
        (N'APT-BS4-REV02', @bs04, 5, N'Thao tác nhẹ nhàng chuẩn Fear-Free, bé không hề bị hoảng khi siêu âm kiểm tra ổ bụng.'),
        (N'APT-BS4-REV03', @bs04, 4, N'Bác sĩ khám kỹ vết thương và kê phác đồ phục hồi rõ ràng, bé ăn uống bình thường trở lại rất nhanh.'),
        (N'APT-BS4-REV04', @bs04, 5, N'Kiểm tra tiền tiêm và tiêm phòng rất êm tay, bác sĩ hướng dẫn theo dõi tại nhà cực kỳ chu đáo.'),
        -- NVCS01 (+6 -> 7 total)
        (N'APT-FE-REV401', @cs01, 5, N'Spa thảo mộc thơm dịu, lông bé Mochi bông mềm mà không bị kích ứng da chút nào.'),
        (N'APT-FE-REV402', @cs01, 5, N'Rất ưng vì chuyên viên nhớ rõ bé Miu Miu nhạy cảm mùi hương, chọn sữa tắm dịu nhẹ riêng.'),
        (N'APT-FE-REV403', @cs01, 5, N'Vệ sinh tai và cắt móng nhẹ nhàng, có cập nhật từng bước chăm sóc để chủ yên tâm.'),
        (N'APT-FE-REV404', @cs01, 4, N'Lông Samoyed dày nhưng chuyên viên sấy khô tới tận chân lông, gỡ rối cực kỹ!'),
        (N'APT-FE-REV405', @cs01, 5, N'Cắt móng và chải lông cho bé thỏ rất cẩn thận, bé ngoan suốt buổi luôn.'),
        (N'APT-FE-REV406', @cs01, 5, N'Tạo kiểu gọn gàng đúng yêu cầu, chăm sóc bé rất nhẹ nhàng và chu đáo.'),
        -- NVCS02 (+5 -> 6 total)
        (N'APT-FE-REV501', @cs02, 5, N'Cắt tỉa mông đào cho bé Corgi siêu cưng, lông mượt và sạch thơm cả tuần!'),
        (N'APT-FE-REV502', @cs02, 4, N'Bé Shiba vốn rất khó chịu khi cắt móng nhưng anh xử lý cực khéo, không bị trầy xước gì.'),
        (N'APT-FE-REV503', @cs02, 5, N'Chó lớn gần 25kg mà anh tắm và massage rất có tâm, bé về nhà ngủ ngon lành.'),
        (N'APT-FE-REV504', @cs02, 5, N'Tắm sạch, khử mùi tốt, kiểm tra kẽ chân và tai kỹ lưỡng trước khi bàn giao.'),
        (N'APT-FE-REV505', @cs02, 5, N'Sấy êm không làm bé mèo hoảng, thái độ phục vụ nhiệt tình, chắc chắn quay lại!')
    ) v(acode, staff_uid, rating, cmt)
    INNER JOIN dbo.appointments a ON a.appointment_code = v.acode
    WHERE NOT EXISTS (SELECT 1 FROM dbo.service_reviews sr WHERE sr.appointment_id = a.appointment_id);

    -- ========================================================================
    -- TIER 7: prescriptions, prescription_items, appointment_payments,
    --         invoices, shop_orders, shop_order_items
    -- ========================================================================
    INSERT INTO dbo.prescriptions (
        prescription_code, medical_record_id, appointment_id, pet_id, customer_id,
        doctor_user_id, prescribed_date, severity_level, max_refills, used_refills,
        valid_until, prescription_status, counter_payment_status, counter_paid_at, counter_paid_by, notes
    )
    SELECT
        v.rxcode, mr.medical_record_id, mr.appointment_id, mr.pet_id, a.customer_id,
        mr.doctor_user_id, mr.visit_date, v.sev, v.maxr, v.usedr,
        DATEADD(DAY, 30, mr.visit_date), v.pst, v.cpay,
        CASE WHEN v.cpay = N'PAID_AT_COUNTER' THEN DATEADD(HOUR, 1, mr.created_at) ELSE NULL END,
        CASE WHEN v.cpay = N'PAID_AT_COUNTER' THEN @lt01 ELSE NULL END,
        v.note
    FROM (VALUES
        (N'RX-FE-0001',   N'EMR-FE-0001', N'MILD',   0, 0, N'ISSUED',    N'PAID_AT_COUNTER', N'Đã thu tiền đơn thuốc ngay tại quầy Lễ tân.'),
        (N'RX-2024-0988', N'EMR-FE-0002', N'MILD',   2, 1, N'ISSUED',    N'NONE',            N'Nếu sau 10 ngày tai còn đỏ cần tái khám ngay.'),
        (N'RX-2024-1015', N'EMR-FE-0003', N'SEVERE', 0, 0, N'ISSUED',    N'NONE',            N'Bệnh nặng, tuyệt đối không tự ý mua lại mà phải khám lại trực tiếp.'),
        (N'RX-2024-1044', N'EMR-FE-0004', N'MILD',   1, 1, N'EXHAUSTED', N'NONE',            N'Đã dùng hết 1 lượt mua lại.')
    ) v(rxcode, emrcode, sev, maxr, usedr, pst, cpay, note)
    INNER JOIN dbo.medical_records mr ON mr.record_code = v.emrcode
    INNER JOIN dbo.appointments a ON a.appointment_id = mr.appointment_id
    WHERE NOT EXISTS (SELECT 1 FROM dbo.prescriptions rx WHERE rx.prescription_code = v.rxcode);

    -- Prescription items (unit_price_snapshot = dbo.products.unit_price)
    INSERT INTO dbo.prescription_items (
        prescription_id, product_id, quantity, dosage, frequency, duration_days, usage_instructions, unit_price_snapshot
    )
    SELECT rx.prescription_id, p.product_id, v.qty, v.dos, v.freq, v.days, v.instr, p.unit_price
    FROM (VALUES
        (N'RX-FE-0001',   N'SKU-RX-02',  2, N'1.0 ml hỗn dịch uống',  N'1 lần/ngày',  5, N'Uống sau ăn sáng giảm đau kháng viêm'),
        (N'RX-2024-0988', N'SKU-RX-05',  1, N'Nhỏ 4 giọt mỗi tai',     N'2 lần/ngày', 10, N'Nhỏ sau khi vệ sinh tai sạch và khô ráo'),
        (N'RX-2024-0988', N'SKU-RX-02',  1, N'0.8 ml hỗn dịch uống',  N'1 lần/ngày',  5, N'Uống sau ăn sáng giảm đau sưng'),
        (N'RX-2024-1015', N'SKU-RX-01', 28, N'1.5 viên',               N'2 lần/ngày', 14, N'Uống cách 12 tiếng sau khi ăn'),
        (N'RX-2024-1044', N'SKU-RX-10',  1, N'2 ml dạng paste',        N'2 lần/ngày',  7, N'Bơm trực tiếp hoặc trộn cùng pate')
    ) v(rxcode, sku, qty, dos, freq, days, instr)
    INNER JOIN dbo.prescriptions rx ON rx.prescription_code = v.rxcode
    INNER JOIN dbo.products p ON p.sku = v.sku
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.prescription_items rxi
        WHERE rxi.prescription_id = rx.prescription_id AND rxi.product_id = p.product_id
    );

    -- Appointment payments (100% PAYOS for online, CASH/BANK_TRANSFER for counter; 0 VNPAY)
    -- Service charge payments for all PAID/PARTIAL_FEE/REFUNDED appointments
    INSERT INTO dbo.appointment_payments (
        payment_code, appointment_id, prescription_id, transaction_direction, payment_method,
        amount, payment_tx_status, gateway_transaction_ref, idempotency_key, operator_user_id, reason, paid_at
    )
    SELECT
        CONCAT(N'PAY-SVC-', a.appointment_code),
        a.appointment_id,
        NULL,
        N'SERVICE_CHARGE',
        N'PAYOS',
        a.paid_amount,
        N'SUCCESS',
        CONCAT(N'PAYOS-', a.appointment_code),
        CONCAT(N'IDEM-SVC-', a.appointment_code),
        NULL,
        N'Thanh toán dịch vụ Online qua PayOS VietQR',
        a.created_at
    FROM dbo.appointments a
    WHERE a.paid_amount > 0
      AND NOT EXISTS (
          SELECT 1 FROM dbo.appointment_payments ap WHERE ap.payment_code = CONCAT(N'PAY-SVC-', a.appointment_code)
      );

    -- Refund payments for PARTIAL_FEE (DL-2026-1009) & REFUNDED (DL-2026-1012)
    INSERT INTO dbo.appointment_payments (
        payment_code, appointment_id, prescription_id, transaction_direction, payment_method,
        amount, payment_tx_status, gateway_transaction_ref, idempotency_key, operator_user_id, reason, paid_at
    )
    SELECT
        CONCAT(N'PAY-REF-', a.appointment_code),
        a.appointment_id,
        NULL,
        N'REFUND',
        N'PAYOS',
        a.refunded_amount,
        N'SUCCESS',
        CONCAT(N'PAYOS-REF-', a.appointment_code),
        CONCAT(N'IDEM-REF-', a.appointment_code),
        @lt01,
        ISNULL(a.cancel_reason, N'Hoàn tiền hủy lịch hẹn theo chính sách'),
        ISNULL(a.cancelled_at, @now)
    FROM dbo.appointments a
    WHERE a.refunded_amount > 0
      AND NOT EXISTS (
          SELECT 1 FROM dbo.appointment_payments ap WHERE ap.payment_code = CONCAT(N'PAY-REF-', a.appointment_code)
      );

    -- Counter prescription payment for DL-2026-1008 (RX-FE-0001)
    DECLARE @rx_1008_total DECIMAL(15,2) = (
        SELECT SUM(rxi.quantity * rxi.unit_price_snapshot)
        FROM dbo.prescription_items rxi
        INNER JOIN dbo.prescriptions rx ON rx.prescription_id = rxi.prescription_id
        WHERE rx.prescription_code = N'RX-FE-0001'
    );
    IF NOT EXISTS (SELECT 1 FROM dbo.appointment_payments WHERE payment_code = N'PAY-RX-DL-2026-1008')
    BEGIN
        INSERT INTO dbo.appointment_payments (
            payment_code, appointment_id, prescription_id, transaction_direction, payment_method,
            amount, payment_tx_status, idempotency_key, operator_user_id, reason, paid_at
        )
        SELECT
            N'PAY-RX-DL-2026-1008', rx.appointment_id, rx.prescription_id, N'PRESCRIPTION_COUNTER_SALE',
            N'CASH', @rx_1008_total, N'SUCCESS', N'IDEM-RX-DL-2026-1008', @lt01,
            N'Thu tiền đơn thuốc kê gắn lịch hẹn tại quầy Lễ tân', rx.counter_paid_at
        FROM dbo.prescriptions rx
        WHERE rx.prescription_code = N'RX-FE-0001';
    END

    -- Invoices (INV-2026-8812 for DL-2026-1008, INV-2026-8901 for DL-2026-1016)
    IF NOT EXISTS (SELECT 1 FROM dbo.invoices WHERE invoice_code = N'INV-2026-8812')
    BEGIN
        INSERT INTO dbo.invoices (
            invoice_code, appointment_id, customer_id, service_total, prescription_total, discount_total, grand_total, issued_by_user_id, notes
        )
        SELECT
            N'INV-2026-8812', a.appointment_id, a.customer_id,
            a.final_total_amount, @rx_1008_total, 0, a.final_total_amount + @rx_1008_total,
            @lt01, N'Hóa đơn dịch vụ + đơn thuốc RX-FE-0001 thu tại quầy'
        FROM dbo.appointments a
        WHERE a.appointment_code = N'DL-2026-1008';
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.invoices WHERE invoice_code = N'INV-2026-8901')
    BEGIN
        INSERT INTO dbo.invoices (
            invoice_code, appointment_id, customer_id, service_total, prescription_total, discount_total, grand_total, issued_by_user_id, notes
        )
        SELECT
            N'INV-2026-8901', a.appointment_id, a.customer_id,
            a.final_total_amount, 0, 0, a.final_total_amount,
            @lt01, N'Hóa đơn dịch vụ khám tổng quát đã thanh toán Online'
        FROM dbo.appointments a
        WHERE a.appointment_code = N'DL-2026-1016';
    END

    -- Shop orders (ORD-94821, ORD-94822, ORD-94819 + ORD-FE-REV1..6 for verified product_reviews)
    -- Amounts strictly satisfy: subtotal = SUM(line_total), total = subtotal - discount + shipping
    INSERT INTO dbo.shop_orders (
        order_code, customer_id, delivery_method, recipient_name, recipient_phone, shipping_address,
        external_carrier_name, tracking_code,
        subtotal_amount, discount_amount, shipping_fee, total_amount,
        payment_method, payment_status, order_status,
        packed_at, shipped_at, delivered_at, received_at, processed_by_user_id
    )
    SELECT
        v.ocode, dbo.fn_fe_cust(v.uc), v.deliv, u.full_name, u.phone_number, v.addr,
        v.carrier, v.trk,
        v.sub, 0, v.ship, v.sub + v.ship,
        v.pmeth, v.pstat, v.ostat,
        v.pk_at, v.sh_at, v.dl_at, v.rc_at,
        CASE WHEN v.ostat <> N'PENDING' THEN @ql01 ELSE NULL END
    FROM (VALUES
        (N'ORD-94821', N'USR-FE-KH02', N'EXTERNAL_SHIPPING', N'128 Nguyễn Trãi, Phường Bến Thành, Quận 1, TP.HCM',
         N'Giao Hàng Nhanh', N'GHN-94821', CAST(615000 AS DECIMAL(15,2)), CAST(0 AS DECIMAL(15,2)),
         N'COD', N'UNPAID', N'SHIPPING', DATEADD(DAY,-4,@now), DATEADD(DAY,-3,@now), NULL, NULL),
        (N'ORD-94822', N'USR-FE-KH03', N'COUNTER_PICKUP',    NULL,
         NULL, NULL, CAST(825000 AS DECIMAL(15,2)), CAST(0 AS DECIMAL(15,2)),
         N'BANKING_ONLINE', N'PAID', N'PENDING', NULL, NULL, NULL, NULL),
        (N'ORD-94819', N'USR-FE-KH04', N'EXTERNAL_SHIPPING', N'89 Võ Văn Tần, Quận 3, TP.HCM',
         N'Giao Hàng Tiết Kiệm', N'GHTK-94819', CAST(525000 AS DECIMAL(15,2)), CAST(0 AS DECIMAL(15,2)),
         N'COD', N'PAID', N'RECEIVED', DATEADD(DAY,-6,@now), DATEADD(DAY,-5,@now), DATEADD(DAY,-4,@now), DATEADD(DAY,-4,@now)),
        (N'ORD-FE-REV1', N'USR-FE-KH01', N'EXTERNAL_SHIPPING', N'45 Lê Lợi, Quận 1, TP.HCM',
         N'Giao Hàng Nhanh', N'GHN-REV1', CAST(320000 AS DECIMAL(15,2)), CAST(30000 AS DECIMAL(15,2)),
         N'BANKING_ONLINE', N'PAID', N'RECEIVED', DATEADD(DAY,-20,@now), DATEADD(DAY,-19,@now), DATEADD(DAY,-18,@now), DATEADD(DAY,-18,@now)),
        (N'ORD-FE-REV2', N'USR-FE-KH14', N'EXTERNAL_SHIPPING', N'12 Nguyễn Huệ, Quận 1, TP.HCM',
         N'Giao Hàng Nhanh', N'GHN-REV2', CAST(640000 AS DECIMAL(15,2)), CAST(0 AS DECIMAL(15,2)),
         N'BANKING_ONLINE', N'PAID', N'RECEIVED', DATEADD(DAY,-25,@now), DATEADD(DAY,-24,@now), DATEADD(DAY,-23,@now), DATEADD(DAY,-23,@now)),
        (N'ORD-FE-REV3', N'USR-FE-KH18', N'EXTERNAL_SHIPPING', N'88 Lê Văn Sỹ, Quận 3, TP.HCM',
         N'Giao Hàng Nhanh', N'GHN-REV3', CAST(960000 AS DECIMAL(15,2)), CAST(0 AS DECIMAL(15,2)),
         N'COD', N'PAID', N'RECEIVED', DATEADD(DAY,-28,@now), DATEADD(DAY,-27,@now), DATEADD(DAY,-26,@now), DATEADD(DAY,-26,@now)),
        (N'ORD-FE-REV4', N'USR-FE-KH20', N'EXTERNAL_SHIPPING', N'50 Trần Quang Khải, Quận 1, TP.HCM',
         N'Giao Hàng Tiết Kiệm', N'GHTK-REV4', CAST(295000 AS DECIMAL(15,2)), CAST(30000 AS DECIMAL(15,2)),
         N'BANKING_ONLINE', N'PAID', N'RECEIVED', DATEADD(DAY,-22,@now), DATEADD(DAY,-21,@now), DATEADD(DAY,-20,@now), DATEADD(DAY,-20,@now)),
        (N'ORD-FE-REV5', N'USR-FE-KH15', N'EXTERNAL_SHIPPING', N'101 Nguyễn Du, Quận 1, TP.HCM',
         N'Giao Hàng Nhanh', N'GHN-REV5', CAST(165000 AS DECIMAL(15,2)), CAST(30000 AS DECIMAL(15,2)),
         N'COD', N'PAID', N'RECEIVED', DATEADD(DAY,-18,@now), DATEADD(DAY,-17,@now), DATEADD(DAY,-16,@now), DATEADD(DAY,-16,@now)),
        (N'ORD-FE-REV6', N'USR-FE-KH19', N'EXTERNAL_SHIPPING', N'19 Đinh Tiên Hoàng, Quận 1, TP.HCM',
         N'Giao Hàng Nhanh', N'GHN-REV6', CAST(185000 AS DECIMAL(15,2)), CAST(30000 AS DECIMAL(15,2)),
         N'BANKING_ONLINE', N'PAID', N'RECEIVED', DATEADD(DAY,-21,@now), DATEADD(DAY,-20,@now), DATEADD(DAY,-19,@now), DATEADD(DAY,-19,@now))
    ) v(ocode, uc, deliv, addr, carrier, trk, sub, ship, pmeth, pstat, ostat, pk_at, sh_at, dl_at, rc_at)
    INNER JOIN dbo.users u ON u.user_code = v.uc
    WHERE NOT EXISTS (SELECT 1 FROM dbo.shop_orders so WHERE so.order_code = v.ocode);

    INSERT INTO dbo.shop_order_items (
        shop_order_id, product_id, product_name_snapshot, sku_snapshot, quantity, unit_price, line_total
    )
    SELECT
        so.shop_order_id, p.product_id, p.product_name, p.sku, v.qty, p.unit_price, CAST(v.qty * p.unit_price AS DECIMAL(15,2))
    FROM (VALUES
        (N'ORD-94821',   N'SKU-PROD-01', 1),
        (N'ORD-94821',   N'SKU-PROD-02', 1),
        (N'ORD-94822',   N'SKU-PROD-01', 2),
        (N'ORD-94822',   N'SKU-PROD-06', 1),
        (N'ORD-94819',   N'SKU-PROD-03', 2),
        (N'ORD-94819',   N'SKU-PROD-06', 1),
        (N'ORD-FE-REV1', N'SKU-PROD-01', 1),
        (N'ORD-FE-REV2', N'SKU-PROD-01', 2),
        (N'ORD-FE-REV3', N'SKU-PROD-01', 3),
        (N'ORD-FE-REV4', N'SKU-PROD-02', 1),
        (N'ORD-FE-REV5', N'SKU-PROD-04', 1),
        (N'ORD-FE-REV6', N'SKU-PROD-06', 1)
    ) v(ocode, sku, qty)
    INNER JOIN dbo.shop_orders so ON so.order_code = v.ocode
    INNER JOIN dbo.products p ON p.sku = v.sku
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.shop_order_items soi
        WHERE soi.shop_order_id = so.shop_order_id AND soi.product_id = p.product_id
    );

    -- ========================================================================
    -- TIER 8: return_requests, return_request_items, product_reviews, stock_movements
    -- ========================================================================
    -- Return requests (RET-2026-001 DEFECTIVE + RET-2026-002 INTACT attached to RECEIVED ORD-94819)
    IF NOT EXISTS (SELECT 1 FROM dbo.return_requests WHERE return_code = N'RET-2026-001')
    BEGIN
        INSERT INTO dbo.return_requests (
            return_code, shop_order_id, customer_id, reason_type, reason_detail,
            refund_amount, return_status, reviewed_by_user_id, reviewed_at, review_note
        )
        SELECT
            N'RET-2026-001', so.shop_order_id, so.customer_id, N'DEFECTIVE',
            N'Vòi bơm chai sữa tắm bị nứt nhẹ trong quá trình vận chuyển.',
            CAST(185000 AS DECIMAL(15,2)), N'APPROVED', @ql01, DATEADD(DAY,-2,@now),
            N'Xác nhận hàng lỗi vận chuyển — ghi nhận vào sổ hàng lỗi (không cộng tồn bán)'
        FROM dbo.shop_orders so
        WHERE so.order_code = N'ORD-94819';
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.return_requests WHERE return_code = N'RET-2026-002')
    BEGIN
        INSERT INTO dbo.return_requests (
            return_code, shop_order_id, customer_id, reason_type, reason_detail,
            refund_amount, return_status, reviewed_by_user_id, reviewed_at, review_note
        )
        SELECT
            N'RET-2026-002', so.shop_order_id, so.customer_id, N'CUSTOMER_CHANGE',
            N'Đặt dư số lượng Pate tươi so với nhu cầu, hàng còn nguyên tem niêm phong.',
            CAST(340000 AS DECIMAL(15,2)), N'APPROVED', @ql01, DATEADD(DAY,-2,@now),
            N'Hàng còn nguyên vẹn — nhập hoàn bán lại vào kho chung (+2)'
        FROM dbo.shop_orders so
        WHERE so.order_code = N'ORD-94819';
    END

    INSERT INTO dbo.return_request_items (return_request_id, shop_order_item_id, return_quantity, item_condition, refund_line_amount)
    SELECT rr.return_request_id, soi.shop_order_item_id, v.qty, v.cond, soi.line_total
    FROM (VALUES
        (N'RET-2026-001', N'ORD-94819', N'SKU-PROD-06', 1, N'DEFECTIVE'),
        (N'RET-2026-002', N'ORD-94819', N'SKU-PROD-03', 2, N'INTACT')
    ) v(rcode, ocode, sku, qty, cond)
    INNER JOIN dbo.return_requests rr ON rr.return_code = v.rcode
    INNER JOIN dbo.shop_orders so ON so.order_code = v.ocode
    INNER JOIN dbo.shop_order_items soi ON soi.shop_order_id = so.shop_order_id AND soi.sku_snapshot = v.sku
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.return_request_items rri
        WHERE rri.return_request_id = rr.return_request_id AND rri.shop_order_item_id = soi.shop_order_item_id
    );

    -- Product reviews (6 reviews from PRODUCT_REVIEWS, each linked to real shop_order_item_id)
    INSERT INTO dbo.product_reviews (shop_order_item_id, product_id, customer_id, rating, comment)
    SELECT soi.shop_order_item_id, soi.product_id, so.customer_id, v.stars, v.cmt
    FROM (VALUES
        (N'ORD-FE-REV1', 5, N'Hạt thơm mùi cá hồi tự nhiên, bé Mây Mây ăn sạch bát và đi vệ sinh rất đẹp.'),
        (N'ORD-FE-REV2', 5, N'Sau hơn 1 tháng lông bé Bơ bóng mượt hẳn, đỡ rụng lông khi giao mùa.'),
        (N'ORD-FE-REV3', 4, N'Kích thước viên hạt vừa miệng các bé Poodle nhỏ, túi có khóa zip rất kín.'),
        (N'ORD-FE-REV4', 5, N'Dòng Animora Royal hạn chế búi lông cực tốt cho mèo Anh lông ngắn.'),
        (N'ORD-FE-REV5', 5, N'Cỏ Timothy rất xanh, cọng dài giòn và hầu như không có vụn bụi.'),
        (N'ORD-FE-REV6', 5, N'Mùi oải hương rất thư giãn như vừa đi spa về, da bé không hề bị khô.')
    ) v(ocode, stars, cmt)
    INNER JOIN dbo.shop_orders so ON so.order_code = v.ocode
    INNER JOIN dbo.shop_order_items soi ON soi.shop_order_id = so.shop_order_id
    WHERE NOT EXISTS (SELECT 1 FROM dbo.product_reviews pr WHERE pr.shop_order_item_id = soi.shop_order_item_id);

    -- ========================================================================
    -- STOCK MOVEMENTS LEDGER REPLAY (100% consistent with products.stock_quantity
    -- & products.defective_quantity, zero chronological inversions)
    -- ========================================================================
    DECLARE @po_000  BIGINT = (SELECT po_id FROM dbo.purchase_orders WHERE po_code = N'PO-202611-000');
    DECLARE @po_000m BIGINT = (SELECT po_id FROM dbo.purchase_orders WHERE po_code = N'PO-202611-000M');
    DECLARE @po_000p BIGINT = (SELECT po_id FROM dbo.purchase_orders WHERE po_code = N'PO-202611-000P');

    -- 1. Opening IMPORT for all 29 products from PO-202611-000 / 000M / 000P
    DECLARE @imp_sku NVARCHAR(60), @imp_qty INT, @imp_po BIGINT, @imp_at DATETIME2(0), @imp_idem NVARCHAR(120);
    DECLARE cur_imp CURSOR LOCAL FAST_FORWARD FOR
        SELECT p.sku, poi.received_good_quantity, po.po_id, po.stocked_at, CONCAT(N'IMP-', po.po_code, N'-', p.sku)
        FROM dbo.purchase_order_items poi
        INNER JOIN dbo.purchase_orders po ON po.po_id = poi.po_id
        INNER JOIN dbo.products p ON p.product_id = poi.product_id
        WHERE po.po_status = N'STOCKED' AND poi.received_good_quantity > 0
        ORDER BY po.po_id, p.product_id;

    OPEN cur_imp;
    FETCH NEXT FROM cur_imp INTO @imp_sku, @imp_qty, @imp_po, @imp_at, @imp_idem;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC dbo.usp_fe_seed_stock
            @sku = @imp_sku, @type = N'IMPORT', @qty_delta = @imp_qty, @def_delta = 0,
            @ref_type = N'PURCHASE_ORDER', @ref_id = @imp_po, @doc_user = NULL, @apt_id = NULL,
            @actor = @ql01, @reason = N'Nhập kho đạt chuẩn theo đơn nhập hàng PO',
            @idem = @imp_idem, @at = @imp_at;
        FETCH NEXT FROM cur_imp INTO @imp_sku, @imp_qty, @imp_po, @imp_at, @imp_idem;
    END
    CLOSE cur_imp;
    DEALLOCATE cur_imp;

    -- 2. SALE movements for all packed/shipped/received shop_orders (ORD-94822 is PENDING -> not deducted!)
    DECLARE @ord_id BIGINT, @ord_code NVARCHAR(30), @ord_sku NVARCHAR(60), @ord_qty INT, @ord_at DATETIME2(0), @ord_idem NVARCHAR(120);
    DECLARE cur_sale CURSOR LOCAL FAST_FORWARD FOR
        SELECT so.shop_order_id, so.order_code, soi.sku_snapshot, -soi.quantity, ISNULL(so.packed_at, @now),
               CONCAT(N'SALE-', so.order_code, N'-', soi.sku_snapshot)
        FROM dbo.shop_orders so
        INNER JOIN dbo.shop_order_items soi ON soi.shop_order_id = so.shop_order_id
        WHERE so.order_status IN (N'PACKING', N'SHIPPING', N'DELIVERED', N'RECEIVED')
        ORDER BY ISNULL(so.packed_at, so.created_at), so.shop_order_id, soi.shop_order_item_id;

    OPEN cur_sale;
    FETCH NEXT FROM cur_sale INTO @ord_id, @ord_code, @ord_sku, @ord_qty, @ord_at, @ord_idem;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC dbo.usp_fe_seed_stock
            @sku = @ord_sku, @type = N'SALE', @qty_delta = @ord_qty, @def_delta = 0,
            @ref_type = N'SHOP_ORDER', @ref_id = @ord_id, @doc_user = NULL, @apt_id = NULL,
            @actor = @ql01, @reason = N'Đóng gói & xuất kho bán đơn hàng Shop',
            @idem = @ord_idem, @at = @ord_at;
        FETCH NEXT FROM cur_sale INTO @ord_id, @ord_code, @ord_sku, @ord_qty, @ord_at, @ord_idem;
    END
    CLOSE cur_sale;
    DEALLOCATE cur_sale;

    -- 3. USAGE movements (doctor clinical usage) + Counter Prescription SALE (DL-2026-1008)
    DECLARE @apt_1008 BIGINT = dbo.fn_fe_apt(N'DL-2026-1008');
    DECLARE @apt_1004 BIGINT = dbo.fn_fe_apt(N'DL-2026-1004');
    DECLARE @rx_fe_1  BIGINT = (SELECT prescription_id FROM dbo.prescriptions WHERE prescription_code = N'RX-FE-0001');
    DECLARE @dt_u1 DATETIME2(0) = DATEADD(DAY, -2, @now);
    DECLARE @dt_u2 DATETIME2(0) = DATEADD(DAY, -1, @now);
    DECLARE @dt_s1 DATETIME2(0) = DATEADD(HOUR, 1, @dt_u2);

    EXEC dbo.usp_fe_seed_stock
        N'SKU-RX-01', N'USAGE', -14, 0, N'APPOINTMENT', @apt_1008, @bs01, @apt_1008, @bs01,
        N'Xuất dùng trực tiếp tại phòng khám (trừ Kho thuốc chung)', N'USAGE-DL-2026-1008-RX01', @dt_u1;

    EXEC dbo.usp_fe_seed_stock
        N'SKU-RX-02', N'USAGE', -6, 0, N'APPOINTMENT', @apt_1004, @bs02, @apt_1004, @bs02,
        N'Xuất dùng kháng viêm sau tiểu phẫu (trừ Kho thuốc chung)', N'USAGE-DL-2026-1004-RX02', @dt_u2;

    EXEC dbo.usp_fe_seed_stock
        N'SKU-RX-02', N'SALE', -2, 0, N'PRESCRIPTION_COUNTER', @rx_fe_1, NULL, @apt_1008, @lt01,
        N'Thu tiền đơn thuốc kê gắn lịch hẹn tại quầy Lễ tân', N'SALE-RX-DL-2026-1008-RX02', @dt_s1;

    -- 4. Return stock movements (SALE_RETURN +2 for RET-2026-002 INTACT; DEFECTIVE_RETURN +1 for RET-2026-001 DEFECTIVE)
    DECLARE @ret1_id BIGINT = (SELECT return_request_id FROM dbo.return_requests WHERE return_code = N'RET-2026-001');
    DECLARE @ret2_id BIGINT = (SELECT return_request_id FROM dbo.return_requests WHERE return_code = N'RET-2026-002');
    DECLARE @dt_ret DATETIME2(0) = DATEADD(DAY, -2, @now);
    DECLARE @dt_adj DATETIME2(0) = DATEADD(DAY, -1, @now);

    EXEC dbo.usp_fe_seed_stock
        N'SKU-PROD-03', N'SALE_RETURN', 2, 0, N'RETURN_REQUEST', @ret2_id, NULL, NULL, @ql01,
        N'Khách trả hàng còn nguyên vẹn RET-2026-002 (Hoàn bán +2)', N'RET-SALE-2026-002-PROD03', @dt_ret;

    EXEC dbo.usp_fe_seed_stock
        N'SKU-PROD-06', N'DEFECTIVE_RETURN', 0, 1, N'RETURN_REQUEST', @ret1_id, NULL, NULL, @ql01,
        N'Vòi bơm nứt vỡ khi vận chuyển RET-2026-001 — ghi nhận Hàng lỗi (không cộng tồn bán)', N'RET-DEF-2026-001-PROD06', @dt_ret;

    -- 5. Manual stock adjustment (ADJ-202611-01 on SKU-PROD-06: -1)
    EXEC dbo.usp_fe_seed_stock
        N'SKU-PROD-06', N'ADJUSTMENT', -1, 0, N'MANUAL_ADJUSTMENT', NULL, NULL, NULL, @ql01,
        N'Kiểm kê cuối tuần: phát hiện 1 chai vỡ vòi bơm khi sắp xếp kho (ADJ-202611-01)', N'ADJ-202611-01-PROD06', @dt_adj;

    COMMIT TRANSACTION;
    PRINT N'Animora_CleanedSeed_FE: chen du lieu sach tu FE thanh cong (8 tang DAG, idempotent).';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

-- ============================================================================
-- CLEANUP TEMPORARY HELPER PROCEDURES & FUNCTIONS
-- ============================================================================
DROP PROCEDURE IF EXISTS dbo.usp_fe_seed_appt;
DROP PROCEDURE IF EXISTS dbo.usp_fe_seed_stock;
DROP FUNCTION  IF EXISTS dbo.fn_fe_workday;
DROP FUNCTION  IF EXISTS dbo.fn_fe_dt;
DROP FUNCTION  IF EXISTS dbo.fn_fe_uid;
DROP FUNCTION  IF EXISTS dbo.fn_fe_staff;
DROP FUNCTION  IF EXISTS dbo.fn_fe_cust;
DROP FUNCTION  IF EXISTS dbo.fn_fe_pet;
DROP FUNCTION  IF EXISTS dbo.fn_fe_apt;
DROP FUNCTION  IF EXISTS dbo.fn_fe_prod;
GO
