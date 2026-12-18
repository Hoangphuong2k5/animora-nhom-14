-- ============================================================================
-- ANIMORA - UNIQUE MEDIA ASSETS MIGRATION (IDEMPOTENT)
-- Replaces duplicate/NULL staff avatars, duplicate/broken product thumbnails,
-- and NULL pet avatars with unique local assets.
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

-- 1. Staff Avatars (BS, NVCS, LT, QL, AD)
UPDATE u
SET u.avatar_url = CASE
    WHEN sp.staff_code = N'BS01' OR u.user_code = N'USR-FE-BS01' THEN N'/assets/staff/staff-bs01-tuan-anh.jpg'
    WHEN sp.staff_code = N'BS02' OR u.user_code = N'USR-FE-BS02' THEN N'/assets/staff/staff-bs02-dinh-thuy.jpg'
    WHEN sp.staff_code = N'BS03' OR u.user_code = N'USR-FE-BS03' THEN N'/assets/staff/staff-bs03-phuoc-toan.jpg'
    WHEN sp.staff_code = N'BS-776712' OR u.email = N'bs1@animora.vn' THEN N'/assets/staff/staff-bs04-nguyen-tuan-anh.jpg'
    WHEN sp.staff_code = N'NVCS01' OR u.user_code = N'USR-FE-CS01' THEN N'/assets/staff/staff-nvcs01-dinh-thuy.jpg'
    WHEN sp.staff_code = N'NVCS02' OR u.user_code = N'USR-FE-CS02' THEN N'/assets/staff/staff-nvcs02-tuan-anh.jpg'
    WHEN sp.staff_code = N'LT01' OR u.user_code = N'USR-FE-LT01' THEN N'/assets/staff/staff-lt01-dinh-thuy.jpg'
    WHEN sp.staff_code = N'QL01' OR u.user_code = N'USR-FE-QL01' THEN N'/assets/staff/staff-ql01-manager.jpg'
    WHEN u.user_code = N'USR-FE-AD01' OR u.email = N'admin@animora.vn' THEN N'/assets/staff/staff-ad01-admin.jpg'
    ELSE u.avatar_url
END,
    u.updated_at = SYSDATETIME()
FROM dbo.users u
LEFT JOIN dbo.staff_profiles sp ON sp.user_id = u.user_id
WHERE (u.avatar_url IS NULL OR LTRIM(RTRIM(u.avatar_url)) = N'' OR u.avatar_url LIKE N'https://images.unsplash.com/%')
  AND (
    sp.staff_code IN (N'BS01', N'BS02', N'BS03', N'BS-776712', N'NVCS01', N'NVCS02', N'LT01', N'QL01')
    OR u.user_code IN (N'USR-FE-BS01', N'USR-FE-BS02', N'USR-FE-BS03', N'USR-FE-CS01', N'USR-FE-CS02', N'USR-FE-LT01', N'USR-FE-QL01', N'USR-FE-AD01')
    OR u.email IN (N'bs1@animora.vn', N'admin@animora.vn')
  );
GO

-- 2. Unique Product Thumbnails (12 Rx Medicines, 5 Vaccines, 7 Supplier Offerings)
UPDATE p
SET p.thumbnail_url = CASE p.product_code
    WHEN N'PRD-RX01'  THEN N'/assets/products/rx-synulox-250mg.png'
    WHEN N'PRD-RX02'  THEN N'/assets/products/rx-metacam-15ml.png'
    WHEN N'PRD-RX03'  THEN N'/assets/products/rx-prednisolone-5mg.png'
    WHEN N'PRD-RX04'  THEN N'/assets/products/rx-rilexine-300mg.png'
    WHEN N'PRD-RX05'  THEN N'/assets/products/rx-dexoryl-10g.png'
    WHEN N'PRD-RX06'  THEN N'/assets/products/rx-terramycin-eye.png'
    WHEN N'PRD-RX07'  THEN N'/assets/products/rx-apoquel-5-4mg.png'
    WHEN N'PRD-RX08'  THEN N'/assets/products/rx-drontal-plus.png'
    WHEN N'PRD-RX09'  THEN N'/assets/products/rx-broadline-cat.png'
    WHEN N'PRD-RX10'  THEN N'/assets/products/rx-pro-kolin-15ml.png'
    WHEN N'PRD-RX11'  THEN N'/assets/products/rx-nexgard-spectra.png'
    WHEN N'PRD-RX12'  THEN N'/assets/products/rx-baytril-50mg.png'
    WHEN N'PRD-VAC01' THEN N'/assets/products/vac-dog-7in1.png'
    WHEN N'PRD-VAC02' THEN N'/assets/products/vac-cat-4in1.png'
    WHEN N'PRD-VAC03' THEN N'/assets/products/vac-rabisin.png'
    WHEN N'PRD-VAC04' THEN N'/assets/products/vac-nobivac-kc.png'
    WHEN N'PRD-OFF01' THEN N'/assets/products/off-royal-urinary-cat.png'
    WHEN N'PRD-OFF02' THEN N'/assets/products/off-royal-gastro-dog.png'
    WHEN N'PRD-OFF03' THEN N'/assets/products/off-vemedim-antitick.png'
    WHEN N'PRD-OFF04' THEN N'/assets/products/off-vemedim-bioprob.png'
    WHEN N'PRD-OFF05' THEN N'/assets/products/off-petcare-backpack.png'
    WHEN N'PRD-OFF06' THEN N'/assets/products/off-petcare-feather-wand.png'
    WHEN N'PRD-OFF07' THEN N'/assets/products/off-vemedim-tobramycin.png'
    WHEN N'PRD-OFF08' THEN N'/assets/products/vac-feligen-5in1.png'
    ELSE p.thumbnail_url
END,
    p.updated_at = SYSDATETIME()
FROM dbo.products p
WHERE p.product_code IN (
    N'PRD-RX01', N'PRD-RX02', N'PRD-RX03', N'PRD-RX04', N'PRD-RX05', N'PRD-RX06',
    N'PRD-RX07', N'PRD-RX08', N'PRD-RX09', N'PRD-RX10', N'PRD-RX11', N'PRD-RX12',
    N'PRD-VAC01', N'PRD-VAC02', N'PRD-VAC03', N'PRD-VAC04',
    N'PRD-OFF01', N'PRD-OFF02', N'PRD-OFF03', N'PRD-OFF04', N'PRD-OFF05', N'PRD-OFF06', N'PRD-OFF07', N'PRD-OFF08'
);
GO

-- 3. Diverse Species-Specific Pet Avatars (only fills NULL/empty avatar_url)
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
GO

-- 4. Service Cover Thumbnails (8 dịch vụ — chỉ chạy khi đã có cột thumbnail_url)
IF COL_LENGTH(N'dbo.services', N'thumbnail_url') IS NOT NULL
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
    END,
        s.updated_at = SYSDATETIME()
    FROM dbo.services s
    WHERE (s.thumbnail_url IS NULL OR LTRIM(RTRIM(s.thumbnail_url)) = N'')
      AND s.service_code IN (
          N'SV-KHAM-TQ', N'SV-TIEM', N'SV-TAY-GIUN', N'SV-XN',
          N'SV-TAM', N'SV-CAT-TIA', N'SV-SPA', N'SV-TAI-MONG'
      );
END;
GO
