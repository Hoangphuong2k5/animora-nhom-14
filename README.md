<div align="center">

# 🐾 ANIMORA

**Nền tảng Quản lý Phòng khám Thú y, Chăm sóc Thú cưng & Cửa hàng Trực tuyến**

Đặt lịch Khám & Spa · Sổ Sức Khỏe Điện tử & Kê đơn · Vận hành Quầy Lễ tân · Cửa hàng & Kho thuốc chung · Cổng Nhà cung cấp · Trợ lý AI

![Next.js](https://img.shields.io/badge/Next.js-16.4_App_Router-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-ESM-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)
![SQL Server](https://img.shields.io/badge/SQL_Server-2022-CC2927?logo=microsoftsqlserver&logoColor=white)
![TypeORM](https://img.shields.io/badge/TypeORM-0.3-E83524)

*Dự án Mock OJT – **DN26_CPL – Group 14** · Fullstack SQL Server*

</div>

---

## 📑 Mục lục

- [Giới thiệu](#-giới-thiệu)
- [Tính năng chính](#-tính-năng-chính)
- [7 vai trò trong hệ thống](#-7-vai-trò-trong-hệ-thống)
- [Quy tắc nghiệp vụ cốt lõi](#-quy-tắc-nghiệp-vụ-cốt-lõi)
- [Công nghệ sử dụng](#-công-nghệ-sử-dụng)
- [Cấu trúc dự án](#-cấu-trúc-dự-án)
- [Bắt đầu nhanh](#-bắt-đầu-nhanh)
- [Tài khoản kiểm thử 7 vai trò](#-tài-khoản-kiểm-thử-7-vai-trò)
- [Scripts](#-scripts)
- [Quy chuẩn kỹ thuật & Làm việc nhóm](#-quy-chuẩn-kỹ-thuật--làm-việc-nhóm)
- [Nhóm thực hiện](#-nhóm-thực-hiện)
- [Tài liệu liên quan](#-tài-liệu-liên-quan)

---

## 📖 Giới thiệu

**Animora** là hệ sinh thái quản lý phòng khám thú y, dịch vụ chăm sóc/spa và cửa hàng vật phẩm dành riêng cho **4 loài thú cưng chuẩn** (**Chó, Mèo, Chuột, Thỏ**), hỗ trợ khép kín cả kênh trực tuyến lẫn vận hành tại quầy:

- 🗓️ **Đặt lịch Online & Quầy Lễ tân:** Dùng chung 1 bộ máy đặt lịch, tự động phân bổ nhân sự rảnh, chọn đích danh (`+10%`), bảng giá theo `Loài × Hạng cân sinh học`.
- 📒 **Hồ sơ Thú cưng & Sổ Sức Khỏe Điện tử:** Khám lâm sàng SOAP, khóa 4 trường y tế bởi Bác sĩ, kê đơn thuốc điện tử, nhắc lịch tiêm phòng/tẩy giun động theo `UTC+7` và xuất PDF.
- 🛒 **Cửa hàng & 01 Kho thuốc chung:** Mua sắm thức ăn/phụ kiện/thuốc kê đơn (khóa chặt bằng Trigger SQL), sổ cái kho chỉ thêm 6 loại giao dịch, gợi ý nhập kho & đơn nhập hàng (PO) 5 mốc kết nối trực tiếp Cổng Nhà cung cấp.
- 💳 **Thanh toán & Xác thực thực tế:** **PayOS** (kèm Webhook), Chuyển khoản, Tiền mặt/COD; xác thực **100% HttpOnly Cookie JWT** + **Google OAuth 2.0**.
- 🤖 **Trợ lý AI Tư vấn (Gemini / Vertex AI):** Mở cho cả Khách vãng lai & Khách hàng đăng nhập (`Hybrid Dialog`), giải đáp chăm sóc 4 loài thú cưng, tra cứu giá theo cân & tồn kho Shop, gắn nút deep-link trực tiếp tới Đặt lịch / Cửa hàng.

---

## ✨ Tính năng chính

| Nhóm tính năng | Mô tả |
| :--- | :--- |
| **Xác thực & Tài khoản** | Đăng ký/đăng nhập (Email hoặc SĐT), **Google OAuth 2.0**, **HttpOnly Cookie JWT** tự gia hạn (`410 Gone`), quản lý hồ sơ & địa chỉ nhận hàng |
| **Hồ sơ Thú cưng & Y tế** | 4 loài chuẩn (`DOG, CAT, RODENT, RABBIT`), khóa 4 trường y tế (`medical_locked`), ghi chú bổ sung từ khách (`1-click` BS xác nhận), ẩn/khôi phục có Audit Log, xuất Sổ sức khỏe PDF |
| **Đặt lịch & Thực hiện** | Đặt lịch nhiều dịch vụ nối tiếp trong 1 buổi, giữ chỗ Online `10 phút`, phân bổ nhân sự ít ca nhất, ảnh cover `16:9` trên `/dich-vu` & Trang chủ, gộp ca nối tiếp cùng chuyên viên + Hoàn thành 1 chạm kèm ghi chú bàn giao (NVCS), khám 2 bước SOAP → Kê đơn (BS), chặn hoàn tất ca khi còn nợ thu bù cân |
| **Vận hành Quầy Lễ tân** | Tiếp nhận & nâng cấp khách vãng lai lên tài khoản Web, đặt lịch Làm ngay/Hẹn giờ, **`Check-in & Cân thực tế`**, Dời `30 phút` (tối đa 1 lần), đánh dấu/hoàn tác Không đến, **`Thu bù cân` / `Hoàn chênh lệch`** tại tab `Chờ thu tiền` *(chỉ nhận ca đã `Hoàn thành`)*, thu tiền & xuất hóa đơn |
| **Thanh toán & Voucher** | **PayOS** (+ Webhook & kiểm tra kết nối thật `payos-health`), Chuyển khoản, Tiền mặt/COD; Voucher 3 phạm vi (`SHOP`, `SERVICE`, `ALL`) & tự phát hành Voucher đền bù Nghỉ đột xuất `15%` (PA2) khóa theo SĐT |
| **Kho chung, Shop & PO** | 01 Kho chung (`dbo.products`, kèm giá gốc `original_price` cho mục **Săn ưu đãi** trên `/cua-hang`), sổ cái `dbo.stock_movements` 6 loại tách riêng `Hàng lỗi`, duyệt 3 loại đề xuất kho BS, đơn nhập PO 5 mốc & giao bù (Backorder) trên Cổng Nhà cung cấp |
| **Nhân sự, Lịch trực & Lương** | Lịch Full-time `T2–T7` (`08:00–17:00`, nghỉ trưa `12:00–13:00`, CN nghỉ), tách bạch **Nghỉ luân phiên (`4 ngày/tháng`)** vs **Nghỉ ốm / Không lương (không trừ quỹ tháng)**, Nghỉ đột xuất (PA1/PA2), sửa lương cấp dưới có Audit Log (chặn tự sửa lương mình) |
| **Dashboard, Tài chính & Quản trị** | Dashboard Điều hành (`/manager`) & Quản trị (`/admin` chỉ xem vận hành), Báo cáo Dòng tiền 4 tab (CSV/PDF), Quản lý Tài khoản 7 role, Cấu hình 28 tham số hệ thống, Bảng giá & ảnh dịch vụ & Tìm kiếm nhanh `Ctrl+K` |

---

## 👥 7 vai trò trong hệ thống

| Mã Role | Vai trò | Cổng truy cập | Trách nhiệm chính |
| :---: | :--- | :--- | :--- |
| **KH** | Khách hàng | `/` | Tạo/ẩn thú cưng, đặt/hủy/đổi lịch, thanh toán PayOS/COD, mua Shop & thuốc theo đơn, xem sổ sức khỏe, chat AI |
| **BS** | Bác sĩ thú y | `/expert` | Khám SOAP, kê đơn thuốc điện tử, làm chủ & khóa 4 trường y tế, ghi xuất dùng thuốc, gửi đề xuất kho & xin nghỉ phép |
| **NVCS** | Nhân viên chăm sóc | `/expert` | Thực hiện toàn bộ dịch vụ chăm sóc/spa (gộp ca cùng chuyên viên, hoàn thành + bàn giao), xem hồ sơ & lưu ý y khoa từ BS, xin nghỉ phép |
| **LT** | Lễ tân | `/receptionist` | Tiếp nhận/nâng cấp khách vãng lai, đặt lịch tại quầy, check-in & cân thực tế, dời 30p, hoàn tác không đến, thu bù cân / hoàn chênh lệch, thu tiền dịch vụ & đơn thuốc ca, xuất hóa đơn, xin nghỉ gọn nhẹ |
| **QL** | Quản lý | `/manager` | Điều phối nhân sự & lịch trực, duyệt nghỉ & tạo nghỉ đột xuất (PA1/PA2), khôi phục thú cưng đã ẩn, quản lý Shop *(gồm giá gốc `original_price`)* / Kho / Đổi trả / PO / Voucher, sửa lương cấp dưới, xem Dashboard & Tài chính |
| **AD** | Quản trị viên | `/admin` | Quản lý tài khoản & phân quyền 7 role, khóa/mở tài khoản Web, cấu hình 28 tham số hệ thống, bảng giá & ảnh dịch vụ & PayOS (`payos-health`), giám sát vận hành chỉ xem & Audit Log toàn hệ thống |
| **SUP** | Nhà cung cấp | `/supplier` | Xác nhận/từ chối (kèm lý do) đơn nhập PO, cập nhật trạng thái `"Đang giao"` (kể cả đợt giao bù), quản lý danh mục & tồn kho cung ứng riêng |

---

## 📋 Quy tắc nghiệp vụ cốt lõi

- **Khung giờ làm việc:** `T2–T7`, `08:00–17:00`, nghỉ trưa cố định `12:00–13:00`, Chủ Nhật nghỉ cố định (không tăng ca, không đổi ca).
- **Đặt lịch, Hủy lịch & Vi phạm Trả sau:**
  - Đặt Online trước tối thiểu **`3 giờ`**; giữ chỗ thanh toán Online **`10 phút`**; chọn đích danh nhân sự cộng **`+10%`**.
  - Hủy trước `≥ 3 giờ`: miễn phí (`REFUNDED` 100%). Hủy `< 3 giờ`: Trả trước giữ **`30%`** (hoàn `70%`); Trả sau `0đ + 1 violation`.
  - Ân hạn Check-in **`15 phút`** (LT có thể Dời `+30 phút` tối đa 1 lần/đơn); quá 15 phút tự chuyển **`Không đến`** (Trả trước mất `100%`, Trả sau `+1 violation`).
  - Đạt **`2 violation`** trong cửa sổ **`90 ngày`** → tự khóa quyền Trả sau; tự mở lại & reset sau khi hoàn thành **`2 ca Trả trước (PAID)`**.
- **Nghỉ phép & Nghỉ đột xuất:** Tách bạch **`Nghỉ luân phiên` (`4 ngày/tháng`)** vs **`Nghỉ ốm` / `Nghỉ không lương` (không trừ quỹ tháng)**. Nghỉ đột xuất lịch đích danh hỗ trợ **PA1** (đổi NV, hủy/hoàn `+10%` & giảm thêm `15%`) hoặc **PA2** (dời ngày + Voucher `15%`).
- **Thuốc kê đơn & Kho chung:** Thuốc kê đơn bị khóa mua tự do ngoài Shop (chỉ mua qua đơn BS hoặc thu tại quầy theo ca). Hàng lỗi/vỡ ghi nhận riêng `DEFECTIVE_RETURN` (`0` vào tồn bán).

> Chi tiết đầy đủ toàn bộ quy tắc nghiệp vụ, ma trận RBAC, 3 sơ đồ luồng Mermaid và bảng Edge Cases xem tại [Phan_tich_nghiep_vu.md](./Phan_tich_nghiep_vu.md).

---

## 🛠 Công nghệ sử dụng

### Front-End (`frontend/`)

| Thành phần | Công nghệ |
| :--- | :--- |
| Framework & UI | Next.js `16.4.6` (App Router) · React `19.3.0` + React Compiler · TypeScript `5` |
| Styling & Font | Tailwind CSS `4` · `tw-animate-css` · `Baloo 2` & `Nunito` (`next/font`) |
| UI & Components | `@base-ui/react`, `shadcn`, `lucide-react`, `cmdk`, `sonner`, `next-themes` |
| State, Form & i18n | `@tanstack/react-query`, `zustand`, `axios`, `react-hook-form`, `zod`, `i18next` (`vi`/`en`) |

### Back-End (`backend/`)

| Thành phần | Công nghệ |
| :--- | :--- |
| Runtime & Framework | Node.js (ESM `"type": "module"`) · Express `4.21.2` |
| CSDL & ORM | Microsoft SQL Server 2022 (`mssql`) · TypeORM `0.3.20` (`EntitySchema`) |
| Bảo mật & Validation | `jsonwebtoken` (HttpOnly Cookie), `bcryptjs`, `google-auth-library`, `helmet`, `cors`, `joi` |
| Tích hợp & Cron | `@payos/node` (PayOS VietQR), `@google/generative-ai` (Gemini AI), `nodemailer`, `node-cron`, `opossum` |
| Kiểm thử | `jest` `30` + `supertest` (BE) · `tsx --test` (FE) |

---

## 📁 Cấu trúc dự án

```text
Nhom 14/
├── backend/                     # Node.js Express + TypeORM (ESM)
│   ├── database/
│   │   └── Animora.sql          # File SQL duy nhất: DROP/CREATE + 57 bảng + 6 Views + 6 Triggers + Seed sạch
│   ├── src/
│   │   ├── config/              # environment.js, cors.js, data-source.js
│   │   ├── entities/            # TypeORM EntitySchema ánh xạ AnimoraDB
│   │   ├── repositories/        # Truy vấn SQL Server & Transactions
│   │   ├── services/            # Logic nghiệp vụ & phân bổ
│   │   ├── providers/           # PayOS VietQR, Google OAuth, Gemini AI, Email
│   │   ├── controllers/         # Xử lý HTTP request/response
│   │   ├── validators/          # Joi validation schemas
│   │   ├── middlewares/         # verifyToken, authorizeRoles, validate, errorHandler
│   │   ├── routes/v1/           # Toàn bộ REST API /api/v1/*
│   │   ├── jobs/                # Cronjob hết hạn giữ chỗ / quá hạn ân hạn / nhắc lịch
│   │   └── utils/               # ApiError, apiResponse, asyncHandler, constants
│   ├── tests/                   # Jest unit & integration tests (Supertest + Unit)
│   └── .env.example
├── frontend/                    # Next.js 16 App Router (TypeScript)
│   ├── src/
│   │   ├── app/
│   │   ├── (auth)/          # Đăng nhập, Đăng ký, Đặt lại mật khẩu
│   │   │   ├── (user)/          # Storefront, Đặt lịch, Lịch hẹn, Cửa hàng, Hồ sơ thú cưng, Đơn hàng
│   │   │   ├── admin/           # Cổng Quản trị viên (/admin/*)
│   │   │   ├── manager/         # Cổng Quản lý vận hành (/manager/*)
│   │   │   ├── expert/          # Cổng Bác sĩ & NV Chăm sóc (/expert/*)
│   │   │   ├── receptionist/    # Cổng Lễ tân (/receptionist/*)
│   │   │   ├── supplier/        # Cổng Nhà cung cấp (/supplier/*)
│   │   │   └── payment-result/  # Trang kết quả thanh toán PayOS VietQR
│   │   ├── components/          # UI theo domain (admin, manager, expert, receptionist, supplier, booking, shop, pet, dev)
│   │   ├── contexts/            # AuthContext, CartContext, ThemeContext, LanguageContext
│   │   ├── hooks/               # Custom hooks đồng bộ API live
│   │   ├── services/animora/    # API clients gọi /api/v1 (credentials: 'include')
│   │   ├── types/               # TypeScript DTO & Domain interfaces
│   │   └── utils/               # Pure business policies & unit tests (*.test.ts)
│   └── .env.example
├── Phan_tich_nghiep_vu.md       # Tài liệu Phân tích Nghiệp vụ Tổng thể (Bản Final)
└── README.md
```

### Luồng xử lý Request (Back-End)

```text
Next.js Proxy (/api/v1) → Route → Middleware (Auth → RBAC Role → Joi Validate) → Controller → Service → Repository → SQL Server (AnimoraDB)
                                                                                                 └──► Providers (PayOS, Google OAuth, Gemini AI, Mail)
```

---

## 🚀 Bắt đầu nhanh

### Yêu cầu môi trường

- **Node.js** `v20+` (khuyến nghị `v24 LTS`)
- **Microsoft SQL Server 2022** (Local / Express / Docker) + công cụ `sqlcmd` hoặc SSMS

### 1. Khởi tạo Cơ sở dữ liệu (`AnimoraDB`)

Chạy **duy nhất 1 lệnh** với file [backend/database/Animora.sql](./backend/database/Animora.sql) (script tự `DROP`/`CREATE` sạch DB nếu đã tồn tại, tạo 57 bảng + 6 Views + 6 Triggers + Master Seed 28 tham số & dữ liệu kiểm thử 7 vai trò kèm đầy đủ media/avatar; nếu DB đã có sẵn và chỉ cần đồng bộ nâng cấp không mất dữ liệu thì chạy `backend\database\migrations\2026_12_sync_v2_1_idempotent.sql` và `backend\database\migrations\2026_12_unique_media_assets.sql`):

```powershell
# Windows Authentication
sqlcmd -S localhost -E -C -b -f 65001 -i "backend\database\Animora.sql"

# Hoặc dùng tài khoản SQL (sa)
sqlcmd -S localhost -U sa -P "<MAT_KHAU_SA>" -C -b -f 65001 -i "backend\database\Animora.sql"
```

### 2. Chạy Back-End (`http://localhost:5000`)

```powershell
cd backend
copy .env.example .env
# Điền thông tin kết nối SQL Server (DB_HOST, DB_USER, DB_PASSWORD, DB_NAME=AnimoraDB),
# JWT secrets, Google OAuth và PayOS vào file .env
npm install
npm run dev
```

Kiểm tra nhanh kết nối DB: mở `http://localhost:5000/api/v1/health` → trả về `"database": "connected"`.

### 3. Chạy Front-End (`http://localhost:3000`)

```powershell
cd frontend
copy .env.example .env.local
```

Cấu hình tối thiểu trong `frontend/.env.local` (dùng Next.js Same-Origin Proxy để truyền HttpOnly Cookie JWT mượt mà):

```env
BACKEND_API_ORIGIN=http://localhost:5000
NEXT_PUBLIC_SERVER_API=/api/v1
NEXT_PUBLIC_GOOGLE_CLIENT_ID=<GOOGLE_OAUTH_CLIENT_ID>
```

Cài đặt và chạy server:

```powershell
npm install
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000) trên trình duyệt.

> [!IMPORTANT]
> Tuyệt đối không commit `backend/.env` hoặc `frontend/.env.local` lên Git. Đảm bảo `CORS_ORIGINS` ở Backend có chứa `http://localhost:3000`.

---

## 🔑 Tài khoản kiểm thử 7 vai trò

Dữ liệu khởi tạo trong `backend/database/Animora.sql` cung cấp sẵn tài khoản kiểm thử đầy đủ 7 vai trò (ở môi trường `development`, có sẵn nút **Dev Mode** ở góc dưới bên phải để đăng nhập nhanh 1-click qua API thật `POST /api/v1/auth/login`):

| Vai trò | Email đăng nhập | Mật khẩu | Cổng mặc định |
| :---: | :--- | :--- | :--- |
| **Admin (`AD`)** | `admin@animora.vn` | `Admin@123` | `/admin` |
| **Quản lý (`QL`)** | `manager@animora.vn` | `Manager@123` | `/manager` |
| **Bác sĩ (`BS`)** | `vet.thuy@animora.vn` *(hoặc `vet@animora.vn`, `vet.phuong@animora.vn`)* | `Vet@123` | `/expert` |
| **NV Chăm sóc (`NVCS`)** | `spa@animora.vn` *(hoặc `care2@animora.vn`)* | `Spa@123` | `/expert` |
| **Lễ tân (`LT`)** | `receptionist@animora.vn` | `Reception@123` | `/receptionist` |
| **Nhà cung cấp (`SUP`)** | `supplier@animora.vn` | `Supplier@123` | `/supplier` |
| **Khách hàng (`KH`)** | `user@animora.vn` | `Customer@123` | `/` |

---

## 📜 Scripts

### Back-End (`backend/`)

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run dev` | Chạy API server môi trường development (`nodemon`, port `5000`) |
| `npm start` | Chạy API server môi trường production |
| `npm test` | Chạy toàn bộ unit tests (Jest + Supertest với ESM) |

### Front-End (`frontend/`)

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run dev` | Chạy Next.js dev server (port `3000`) |
| `npx tsc --noEmit` | Kiểm tra toàn bộ kiểu TypeScript (**bắt buộc 0 lỗi trước khi commit**) |
| `npm run lint` | Kiểm tra ESLint |
| `npm run build` | Build production bundle |
| `npm start` | Chạy bản production đã build |

---

## 🤝 Quy chuẩn kỹ thuật & Làm việc nhóm

- **API Response Envelope chuẩn:**
  ```jsonc
  // Thành công
  { "success": true, "message": "...", "data": { ... }, "meta": { "page": 1, "limit": 10, "totalItems": 48, "totalPages": 5 } }

  // Thất bại
  { "success": false, "message": "...", "errorCode": "ERROR_CODE", "errors": null }
  ```
- **Định dạng ngày giờ & tiền tệ:** Nội bộ lưu chuẩn ISO `YYYY-MM-DD` (múi giờ địa phương `UTC+7`), hiển thị người dùng chuẩn `dd-MM-yyyy` / `dd-MM-yyyy HH:mm`; tiền tệ VND `DECIMAL(15,2)`.
- **Phân tách tầng rõ ràng:** FE tách logic thuần vào `src/utils/`, side-effects vào `src/hooks/`, API client vào `src/services/animora/`; BE theo kiến trúc `Route → Middleware → Controller → Service → Repository → SQL Server`.
- **GitFlow & Commit:** Chuẩn [Conventional Commits](https://www.conventionalcommits.org); luôn chạy pass `npm test` (BE), `npx tsc --noEmit` & `npm run lint` (FE) trước khi tạo Pull Request; cấm commit `.env`, `.env.local`, `node_modules/`.

---

## 👨‍💻 Nhóm thực hiện

**DN26_CPL – Group 14**

| Phần | Thành viên |
| :--- | :--- |
| **Back-End** | Toàn, Phương, Hoàng |
| **Front-End** | Thùy, Tuấn Anh |

---

## 📚 Tài liệu liên quan

- [Phan_tich_nghiep_vu.md](./Phan_tich_nghiep_vu.md) – Tài liệu Phân tích Nghiệp vụ Tổng thể (Bản Final, kèm 3 sơ đồ Mermaid)
- [backend/database/Animora.sql](./backend/database/Animora.sql) – Script khởi tạo toàn bộ CSDL SQL Server 2022 (`AnimoraDB`, 57 bảng + Seed sạch 28 tham số)
- [backend/database/migrations/2026_12_sync_v2_1_idempotent.sql](./backend/database/migrations/2026_12_sync_v2_1_idempotent.sql) – Script migration chạy an toàn nhiều lần trên `AnimoraDB` sẵn có
- [backend/database/migrations/2026_12_unique_media_assets.sql](./backend/database/migrations/2026_12_unique_media_assets.sql) – Script đồng bộ ảnh đại diện thú cưng, nhân sự, dịch vụ & sản phẩm (idempotent)
- [Next.js Documentation](https://nextjs.org/docs) · [TypeORM Documentation](https://typeorm.io) · [PayOS Developer Docs](https://payos.vn/docs)
