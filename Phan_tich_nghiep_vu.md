# Animora – Tài liệu Phân tích Nghiệp vụ Tổng thể 

> **Hệ thống:** Animora – Nền tảng Quản lý Phòng khám Thú y, Chăm sóc Thú cưng & Cửa hàng Trực tuyến  
> **Trạng thái tài liệu:** **Bản Final (Chính thức)** · Cập nhật: `16/12/2026`  
> **Kiến trúc triển khai:** Frontend (`Next.js / TypeScript`) ↔ REST API `/api/v1` (`Node.js Express / TypeORM`) ↔ `SQL Server 2022` (`AnimoraDB` — 57 bảng, 6 Views, 6 Triggers, `28` tham số hệ thống)  
> **Phạm vi phân quyền:** Đồng bộ đầy đủ **7 vai trò** (`KH`, `BS`, `NVCS`, `LT`, `QL`, `AD`, `SUP`) và **4 loài thú cưng chuẩn** (`Chó`, `Mèo`, `Chuột`, `Thỏ`).

---

## Bảng tra nhanh "Con số vàng" (Quick Reference)

| Thông số nghiệp vụ | Giá trị áp dụng | Ghi chú vận hành |
| --- | --- | --- |
| **Giờ làm việc** | `T2–T7`, `08:00–17:00` | Chủ Nhật nghỉ cố định; nhân sự Full-time, không tăng ca, không đổi ca |
| **Giờ nghỉ trưa** | `12:00–13:00` | Khóa slot cố định toàn hệ thống, gắn nhãn `"Nghỉ trưa"` |
| **Phạm vi loài** | `4 loài`: Chó, Mèo, Chuột, Thỏ | Chặn loài khác ngay từ tầng dữ liệu (`dbo.pet_species`) và giao diện |
| **Đặt trước Online tối thiểu** | `≥ 3 giờ` | Kênh tại quầy (Lễ tân) không bị giới hạn 3 giờ |
| **Giữ chỗ thanh toán Online** | `10 phút` | Áp dụng cho đơn Online trả trước; quá hạn tự động nhả slot (`0 violation`) |
| **Phụ phí chọn đích danh** | `+10%` giá dòng dịch vụ | Áp dụng cho cả Bác sĩ & NV Chăm sóc (`is_preferred_staff = true`) |
| **Mốc phạt hủy lịch** | `< 3 giờ` trước giờ hẹn | Trả trước giữ `30%` (hoàn `70%`); Trả sau `0đ + 1 violation` |
| **Ân hạn Check-in** | `15 phút` sau giờ hẹn | Quá 15 phút chưa Check-in & chưa Dời 30p → tự chuyển `Không đến` |
| **Dời trễ tại quầy** | `+30 phút`, tối đa `1 lần/đơn` | Trong 15 phút ân hạn; cấm tràn `12:00–13:00` hoặc quá `17:00` |
| **Khóa quyền Trả sau** | `2 violation` / cửa sổ `90 ngày` | Đếm vi phạm sau `MAX(now - 90 ngày, violation_reset_at)` |
| **Mở khóa quyền Trả sau** | `2 ca trả trước` đã `paid` | Hoàn thành sau mốc bị khóa → ghi `violation_reset_at`, reset đếm về `0` |
| **Quỹ nghỉ tháng** | `4 ngày/tháng` *(Nghỉ luân phiên)* | BS/NVCS xin Nghỉ luân phiên trước `≥ 2 ngày`; **Nghỉ ốm / Nghỉ không lương không trừ quỹ tháng**; LT chọn ngày tương lai (từ ngày mai); ô lý do tùy chọn; chặn Chủ Nhật |
| **Bồi thường Nghỉ đột xuất** | Giảm `15%` hoặc Voucher `15%` | Đích danh PA1: hủy/hoàn `+10%` & giảm thêm `15%` giá dịch vụ |

---

## Mục lục

- [Phần I. Phạm vi Hệ thống](#phần-i-phạm-vi-hệ-thống)
- [Phần II. Bản đồ 7 Vai trò & Ma trận Phân quyền (RBAC)](#phần-ii-bản-đồ-7-vai-trò--ma-trận-phân-quyền-rbac)
- [Phần III. Nghiệp vụ Cốt lõi theo 6 Module](#phần-iii-nghiệp-vụ-cốt-lõi-theo-6-module)
  - [Module 1. Hồ sơ Thú cưng, Khóa Dữ liệu Y tế & Sổ Sức Khỏe](#module-1-hồ-sơ-thú-cưng-khóa-dữ-liệu-y-tế--sổ-sức-khỏe)
  - [Module 2. Đặt lịch, Bảng giá, Thanh toán & Thực hiện Dịch vụ](#module-2-đặt-lịch-bảng-giá-thanh-toán--thực-hiện-dịch-vụ)
  - [Module 3. Hủy lịch, Ân hạn 15 phút, Dời 30 phút, Không đến & Violation](#module-3-hủy-lịch-ân-hạn-15-phút-dời-30-phút-không-đến--violation)
  - [Module 4. Vận hành Quầy Lễ tân & Điều chỉnh Giá theo Cân](#module-4-vận-hành-quầy-lễ-tân--điều-chỉnh-giá-theo-cân)
  - [Module 5. Lịch làm việc, Nghỉ phép, Nghỉ đột xuất, Nhân sự & Khách hàng](#module-5-lịch-làm-việc-nghỉ-phép-nghỉ-đột-xuất-nhân-sự--khách-hàng)
  - [Module 6. Kho thuốc chung, Shop trực tuyến & Nhập hàng Nhà cung cấp](#module-6-kho-thuốc-chung-shop-trực-tuyến--nhập-hàng-nhà-cung-cấp)
- [Phần IV. Quản trị, Kiểm toán, Thống kê & Kiến trúc Hoàn chỉnh](#phần-iv-quản-trị-kiểm-toán-thống-kê--kiến-trúc-hoàn-chỉnh)
  - [1. Quản lý Lương & Nhật ký Kiểm toán (Audit Log)](#1-quản-lý-lương--nhật-ký-kiểm-toán-audit-log)
  - [2. Thống kê Tài chính, Voucher, Dashboard Điều hành & Cài đặt Hệ thống](#2-thống-kê-tài-chính-voucher-dashboard-điều-hành--cài-đặt-hệ-thống)
  - [3. Kiến trúc Tích hợp Hoàn chỉnh & Hạn chế Đã biết](#3-kiến-trúc-tích-hợp-hoàn-chỉnh--hạn-chế-đã-biết)

---

## Phần I. Phạm vi Hệ thống

| Trong phạm vi triển khai | Ngoài phạm vi hệ thống |
| --- | --- |
| • Khám & chăm sóc sức khỏe thú y (Phiếu khám SOAP + Đơn thuốc điện tử) | • Nhận nuôi thú cưng và vai trò Trạm cứu hộ |
| • Dịch vụ chăm sóc & làm đẹp (tắm, cắt tỉa, spa thảo mộc, vệ sinh) | • Lưu trú qua đêm (24/7) hoặc huấn luyện thú cưng |
| • Cửa hàng trực tuyến (thức ăn, đồ uống, phụ kiện, thuốc kê đơn qua đơn BS) | • Mã vi mạch (`microchip`) của thú cưng |
| • Thanh toán trực tuyến (`PayOS VietQR` / Chuyển khoản) và `COD` / tiền mặt tại quầy; giao qua đơn vị vận chuyển ngoài hoặc nhận tại quầy | • Vai trò Shipper giao hàng riêng (Quản lý cập nhật trạng thái đơn Shop) |
| • 01 Kho thuốc chung, sổ cái lịch sử kho chỉ thêm, đề xuất kho BS, đơn nhập hàng (PO) 5 mốc & cổng Nhà cung cấp (`SUP`) | • Kệ/hộp thuốc riêng từng bác sĩ, theo dõi hạn sử dụng theo lô, công nợ NCC |
| • Vận hành quầy Lễ tân (đặt lịch tại quầy, tiếp nhận khách vãng lai, check-in, cân thực tế, thu dịch vụ & đơn thuốc theo ca, xuất hóa đơn) | • Bán lẻ thức ăn/phụ kiện Shop trực tiếp tại quầy Lễ tân |
| • Lịch làm việc Full-time cố định (`T2–T7`), nghỉ phép thường & nghỉ đột xuất (PA1/PA2) | • Nhân sự Part-time, đổi ca, tăng ca; luồng xin nghỉ trên web cho QL/AD |
| • Trợ lý AI tư vấn thông minh (Gemini / Vertex AI, mở cho Khách vãng lai & Khách hàng, deep-link đặt lịch & Shop) | • Combo dịch vụ giá riêng (giỏ dịch vụ cộng dồn từng dòng, áp voucher nếu có) |
| • Quản lý lương cơ bản có Audit Log, quản trị tài khoản 7 role, cấu hình 28 tham số hệ thống, Dashboard Điều hành & Tài chính | • Tự tính bảng lương cuối tháng (kế toán làm ngoài hệ thống); duyệt bằng cấp BS trực tuyến (AD xác minh thủ công khi cấp tài khoản) |
| • Phục vụ đúng **4 loài chuẩn:** Chó (`DOG`), Mèo (`CAT`), Chuột (`RODENT`), Thỏ (`RABBIT`) | • Các loài vật nuôi ngoài 4 loài chuẩn trên |

---

## Phần II. Bản đồ 7 Vai trò & Ma trận Phân quyền (RBAC)

> [!IMPORTANT]
> **Nguyên tắc bảo mật & truy vết:** Mỗi người dùng sử dụng **01 tài khoản định danh riêng** (Lễ tân không bao giờ đăng nhập bằng tài khoản của khách hàng). Mọi quyền hạn được xác thực bằng **HttpOnly Cookie JWT** và kiểm tra bắt buộc ở tầng **Backend API (`verifyToken` + `authorizeRoles`)**, không chỉ ẩn nút trên giao diện.

### 2.1. Mô tả 7 vai trò

| Mã Role | Đối tượng | Trách nhiệm chính |
| --- | --- | --- |
| **KH** | Khách nuôi thú cưng | Đăng ký/đăng nhập (Email/SĐT hoặc Google OAuth 2.0), tạo/ẩn thú cưng, đặt/hủy/đổi lịch, thanh toán PayOS/COD, mua hàng Shop, xem sổ sức khỏe & mua thuốc theo đơn, nhận thông báo trạng thái đơn/lịch realtime, dùng Trợ lý AI |
| **BS** | Bác sĩ thú y | Khám lâm sàng (SOAP), kê đơn thuốc điện tử, làm chủ & khóa 4 trường y tế thú cưng, xác nhận ghi chú bổ sung từ khách, ghi xuất dùng thuốc tại phòng khám, gửi đề xuất kho & xin nghỉ phép |
| **NVCS** | Nhân viên chăm sóc | Thực hiện toàn bộ dịch vụ chăm sóc & spa (gộp ca liên tiếp cùng chuyên viên, Hoàn thành 1 chạm kèm ghi chú & tình trạng bàn giao), xem hồ sơ thú cưng & lưu ý y khoa từ BS, xin nghỉ phép |
| **LT** | Lễ tân | Tiếp nhận khách vãng lai & nâng cấp lên tài khoản Web, đặt/hủy/đổi lịch tại quầy, check-in (kèm cân thực tế), dời 30 phút, đánh dấu/hoàn tác Không đến, thu tiền dịch vụ & đơn thuốc gắn lịch hẹn, xử lý ca đã hoàn thành cần thu bù / hoàn chênh lệch tại tab `Chờ thu tiền`, xuất hóa đơn, xin nghỉ gọn nhẹ |
| **QL** | Quản lý phòng khám | Điều phối nhân sự & lịch trực, duyệt nghỉ & tạo nghỉ đột xuất (PA1/PA2), khôi phục thú cưng đã ẩn, quản trị Shop *(giá gốc khuyến mãi)* / Kho / Đổi trả / Đơn nhập PO & Voucher, sửa lương cấp dưới, xem Dashboard điều hành & Báo cáo Tài chính |
| **AD** | Quản trị viên (Admin) | Quản lý tài khoản & phân quyền 7 vai trò, khóa/mở tài khoản Web, cấu hình 28 tham số hệ thống, bảng giá & ảnh dịch vụ (`4 loài × hạng cân`) & kiểm tra kết nối cổng PayOS thật, giám sát dữ liệu vận hành ở chế độ chỉ xem & kiểm toán Audit Log toàn hệ thống |
| **SUP** | Nhà cung cấp | Xem/xác nhận hoặc từ chối (kèm lý do) đơn nhập hàng của chính mình, cập nhật trạng thái `"Đang giao"` (kể cả các đợt giao bù), quản lý danh mục hàng hóa, số lượng sẵn có & đơn giá cung ứng riêng |

### 2.2. Ma trận Phân quyền tổng hợp (RBAC)

*(Ký hiệu: `✅` Được phép · `👁️` Chỉ xem · `⚠️` Có điều kiện / giới hạn · `❌` Không được phép)*

| Nhóm | Chức năng | KH | BS | NVCS | LT | QL | AD | SUP |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Thú cưng** | Tạo hồ sơ thú cưng | ✅ | ❌ | ❌ | ⚠️ *(vãng lai)* | ❌ | ❌ | ❌ |
| **Thú cưng** | Xem hồ sơ thú cưng | ⚠️ *(của mình)* | ✅ | 👁️ | ✅ | 👁️ | 👁️ | ❌ |
| **Thú cưng** | Cập nhật 4 trường y tế *(cân, dị ứng, hành vi, triệt sản)* | ⚠️ *(khai ban đầu)* | ✅ *(rồi khóa)* | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Thú cưng** | Nhập cân thực tế tại quầy tính giá dịch vụ | ❌ | ✅ *(qua SOAP)* | ❌ | ✅ *(trên lịch hẹn)* | ❌ | ❌ | ❌ |
| **Thú cưng** | Ẩn thú cưng / Khôi phục thú cưng đã ẩn | ✅ *(Ẩn)* | ❌ | ❌ | ❌ | ✅ *(Khôi phục)* | 👁️ *(Log)* | ❌ |
| **Lịch hẹn** | Đặt lịch hẹn | ✅ | ❌ | ❌ | ✅ *(tại quầy)* | ❌ | ❌ | ❌ |
| **Lịch hẹn** | Hủy / Đổi lịch hẹn | ⚠️ *(của mình)* | ❌ | ❌ | ✅ *(tại quầy)* | ⚠️ *(điều phối đột xuất)* | ❌ | ❌ |
| **Quầy Lễ tân** | Check-in, Dời 30p, Hoàn tác Không đến | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Quầy Lễ tân** | Thu tiền dịch vụ & đơn thuốc theo ca, thu bù / hoàn chênh lệch cân nặng, xuất hóa đơn | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Thực hiện** | Cập nhật tiến độ dịch vụ (`Chờ → Đang làm → Hoàn thành`) | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Dịch vụ** | Cấu hình bảng giá & danh mục dịch vụ (`4 loài × hạng cân`) | 👁️ | 👁️ | 👁️ | 👁️ | 👁️ *(`/manager/bookings`)* | ✅ *(`/admin/settings`)* | ❌ |
| **Y khoa** | Sổ sức khỏe & Kê đơn thuốc điện tử | 👁️ | ✅ | ❌ | 👁️ *(đơn thuốc thu tiền)* | 👁️ | 👁️ | ❌ |
| **Kho/Shop** | Mua hàng Shop / Quản lý Shop, kho, đơn nhập hàng | ✅ *(Mua)* | 👁️ *(Tồn thuốc)* | ❌ | ⚠️ *(thu đơn thuốc ca)* | ✅ *(Nhận & Nhập kho)* | 👁️ | ⚠️ *(Đơn & danh mục riêng)* |
| **Voucher** | Quản lý & Áp dụng mã giảm giá / Voucher PA2 15% | ✅ *(Áp dụng)* | ❌ | ❌ | ⚠️ *(Áp hộ KH tại quầy)* | ✅ *(Tạo/Sửa/Bật-Tắt)* | 👁️ *(Kèm Audit Log)* | ❌ |
| **Nhân sự** | Nghỉ phép thường & Nghỉ đột xuất | ❌ | ✅ *(Xin)* | ✅ *(Xin)* | ✅ *(Xin gọn nhẹ)* | ✅ *(Duyệt & Tạo đột xuất)* | ❌ | ❌ |
| **Quản trị** | Sửa lương nhân sự | ❌ | ❌ | ❌ | ❌ | ⚠️ *(BS/NVCS/LT, cấm sửa mình)* | ❌ | ❌ |
| **Quản trị** | Dashboard thống kê & Báo cáo Tài chính | ❌ | ❌ | ❌ | ❌ | ✅ | 👁️ | ❌ |
| **Hệ thống** | Quản lý tài khoản, phân quyền & 28 tham số hệ thống | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |

### 2.3. Ranh giới quyền trọng yếu giữa các vai trò vận hành

| Cặp vai trò | Được phép thực hiện | Tuyệt đối không thực hiện |
| --- | --- | --- |
| **LT vs. QL** | **LT** độc quyền thao tác quầy: Check-in & Cân thực tế (không ghi đè khóa y tế BS), Dời 30p, Hoàn tác Không đến, Thu tiền dịch vụ & đơn thuốc gắn lịch hẹn, Thu bù / Hoàn chênh lệch cân nặng (`Chờ thu tiền`), Xuất hóa đơn.<br>**QL** chỉ xem lịch hẹn & bảng giá/dịch vụ, điều phối đổi nhân sự khi nghỉ đột xuất, duyệt nghỉ, quản lý Shop *(gồm giá gốc `original_price`)* / Kho / PO / Voucher, khôi phục thú cưng, sửa lương cấp dưới. | **LT** không kê đơn/sửa sổ sức khỏe, không bán lẻ phụ kiện Shop tại quầy, không ghi phiếu thu/chi thủ công ngoài ca (đã bỏ Sổ quỹ tay), không quản lý kho, không xem dashboard, không duyệt nghỉ, không gỡ khóa trả sau, không khôi phục thú cưng, không xóa dữ liệu.<br>**QL** không Check-in/thu tiền thay LT, không thêm/sửa/xóa/bật-tắt bảng giá dịch vụ, không tự sửa lương chính mình, không gửi đơn nghỉ qua web. |
| **BS vs. NVCS** | **BS** làm chủ 4 trường y tế (khóa `medical_locked = true` + xác nhận ghi chú KH 1-click), khám 2 bước (SOAP → Kê đơn), xem kho thuốc chung & ghi xuất dùng, gửi đề xuất kho lên QL.<br>**NVCS** (Full-time, duy trì `≥ 2` nhân sự, thực hiện mọi dịch vụ chăm sóc) thao tác luồng trực quan (`Chờ → Đang làm → Hoàn thành`, hỗ trợ gộp ca liên tiếp cùng chuyên viên & Hoàn thành 1 chạm kèm ghi chú bàn giao), xem hồ sơ thú cưng + khung **"Lưu ý Y khoa từ BS"** + cân/giá tại quầy LT. | **Cả BS & NVCS** đều không tạo mới/xóa/ẩn thú cưng, không thu tiền, không tự ý đổi giờ hẹn hay đơn phương hủy ca của khách (sự cố chỉ dùng **"Báo Quản lý điều phối – Nghỉ đột xuất"**).<br>**NVCS** bị chặn tuyệt đối Sổ sức khỏe, Kê đơn thuốc và Kho thuốc. |

---

## Phần III. Nghiệp vụ Cốt lõi theo 6 Module

### Module 1. Hồ sơ Thú cưng, Khóa Dữ liệu Y tế & Sổ Sức Khỏe

#### 1.1. Quy tắc quản lý Hồ sơ & Khóa 4 trường y tế

- **Phạm vi loài chuẩn:** Hệ thống chỉ tiếp nhận **4 loài** (`Chó`, `Mèo`, `Chuột`, `Thỏ`) khớp danh mục `dbo.pet_species` & `dbo.pet_breeds`; từ chối mọi loài khác. Toàn bộ luồng đặt lịch chỉ truy vấn thú cưng đang hoạt động (`is_hidden = 0`).
- **Hồ sơ khách vãng lai:** Lễ tân tạo hồ sơ thú cưng nhanh tại quầy; cân nặng và dị ứng gắn nguồn `"Khách tự khai"` (`CUSTOMER_DECLARED`), Bác sĩ xác thực & khóa y tế sau khi thăm khám.
- **Thú con lớn nhanh / thay đổi cân nặng:** Khách đưa thú cưng đến để Bác sĩ cân lại (hoặc Lễ tân cân thực tế tại quầy đối với dịch vụ chăm sóc theo cân); đơn giá tự động tính lại theo hạng cân mới (xem [Module 4](#module-4-vận-hành-quầy-lễ-tân--điều-chỉnh-giá-theo-cân)).

| Trường dữ liệu | Khởi tạo ban đầu | Chủ sở hữu & Cơ chế khóa | Audit Log |
| --- | --- | --- | --- |
| **4 trường y tế:** `Cân nặng`, `Dị ứng`, `Hành vi đặc biệt` *(vd: sợ máy sấy)*, `Tình trạng triệt sản` | KH khai khi tạo hồ sơ (hoặc LT khai giúp khách vãng lai) | **BS** cập nhật trực tiếp hoặc khi lưu Phiếu khám SOAP → bật `medical_locked = true`, khóa không cho KH tự sửa đè | Ghi đầy đủ: giá trị cũ → mới, mã BS, nguồn cập nhật, thời điểm |
| **Ghi chú bổ sung từ khách (`pet_customer_notes`)** | KH chỉ được thêm dòng ghi chú mới có timestamp *(không sửa/xóa dòng cũ)* | **BS** bấm xác nhận 1-click để hợp nhất vào trường `Dị ứng` hoặc `Hành vi` chính thức *(chống trùng lặp, gắn mã BS & thời điểm)* | Ghi đầy đủ vào nhật ký y tế & Audit Log |

> [!WARNING]
> **Quy tắc Ẩn thú cưng (Xóa mềm — chỉ KH thực hiện, kèm lý do cá nhân):**
> - Toàn bộ lịch sử khám, sổ sức khỏe, hóa đơn và thống kê được **bảo toàn tuyệt đối**; thú cưng chỉ bị ẩn khỏi danh sách đặt lịch của khách (`is_hidden = 1`). **QL** có quyền khôi phục kèm lý do và Audit Log.
> - **Chặn cứng ẩn** nếu thú cưng đang có lịch hẹn ở trạng thái `Đã đến` (`CHECKED_IN`) hoặc `Đang làm` (`IN_PROGRESS`), hoặc còn hóa đơn dịch vụ chưa thu tiền.
> - Với các lịch hẹn sắp tới (`Giữ chỗ` / `Đã xác nhận`), thao tác ẩn thú cưng được xử lý như **khách chủ động hủy lịch** → áp dụng đúng chính sách phạt `< 3 giờ` & `violation` tại [Module 3](#module-3-hủy-lịch-ân-hạn-15-phút-dời-30-phút-không-đến--violation) và hiển thị hộp thoại cảnh báo rõ số tiền giữ lại / vi phạm trước khi xác nhận.

#### 1.2. Quản lý Hồ sơ Thú cưng & Sổ Sức Khỏe Liên Cổng (`/manager/pets` ↔ `/admin/pets` ↔ 6 Role)

- **Dữ liệu tập trung 1 nguồn (`dbo.pets` + `dbo.medical_records` + `dbo.pet_weight_history`):** Tổng hợp realtime thú cưng của cả khách Tài khoản Web và khách vãng lai Quầy Lễ tân; gắn nhãn rõ nguồn tạo hồ sơ.
- **Đối chiếu minh bạch 3 nguồn cân nặng:** Đặt song song *(1) Khách khai ban đầu*, *(2) BS xác thực & khóa y tế (`medical_locked = true`)*, *(3) Cân thực tế quầy LT gần nhất* (kèm lịch sử 6 lần cân gần nhất) — đảm bảo cân đo tính giá tại quầy LT **không bao giờ ghi đè** khóa y tế của Bác sĩ.
- **Khôi phục thú cưng ẩn (QL độc quyền):** Nút **`Khôi phục thú cưng`** chỉ khả dụng với **Quản lý** và bị chặn 2 lớp với **Admin (`mode="readonly"`)**. Modal xác nhận hiển thị lý do KH đã ẩn, bắt buộc nhập lý do khôi phục `≥ 5 ký tự` và ghi Audit Log bất biến.
- **Sổ Sức Khỏe 5 Tab, Nhắc lịch động UTC+7 & Xuất PDF:**
  - Đầu trang hiển thị **4 thẻ KPI bấm lọc nhanh** (*Tổng thú cưng · Khóa 4 trường y tế BS · Tiêm phòng & Tẩy giun quá hạn/sắp tới ≤ 30N · Cần chú ý vận hành*), bộ lọc đa chiều và bảng phân trang **5 dòng/trang**.
  - Tính hạn Tiêm phòng & Tẩy giun động theo ngày địa phương (`UTC+7`): `Quá hạn X ngày / Còn X ngày / Đã hoàn thành`.
  - **Drawer Chi tiết 5 Tab:** *(1) Tổng quan & 4 trường y tế + 3 nguồn cân + Ghi chú KH*, *(2) Tiêm chủng & Tẩy giun*, *(3) Bệnh án SOAP & Đơn thuốc điện tử* (kèm mức độ bệnh `Nhẹ / Nặng — khóa 0 lượt mua lại` & số lượt tái cấp), *(4) Lịch hẹn & Dịch vụ riêng của bé*, *(5) Nhật ký Audit Y tế & Ẩn/Khôi phục*.
  - Hỗ trợ **Xuất Sổ Sức Khỏe (PDF bản in A4)** và **Deep-link 2 chiều** giữa `Customers ↔ Pets ↔ Bookings`.

| Mã Edge Case | Tình huống thực tế Hồ sơ Thú cưng & Sổ Sức Khỏe | Cách hệ thống xử lý |
| :---: | --- | --- |
| `EC-PET-01` | KH ẩn thú cưng rồi sau đó QL thực hiện khôi phục | API `POST /api/v1/manager/pets/:id/restore` cập nhật `is_hidden = 0` trên `dbo.pets`, ghi Audit Log và bé hiển thị lại ngay ở cổng KH, LT và Đặt lịch. |
| `EC-PET-02` | LT tạo bé vãng lai tại quầy, sau đó nâng cấp khách vãng lai lên Tài khoản Web | Nâng cấp trực tiếp trên cùng `customer_id`, giữ nguyên 100% thú cưng, bệnh án và lịch sử mà không tạo bản ghi trùng. |
| `EC-PET-03` | 2 chủ nuôi khác nhau đặt trùng tên thú cưng (*"Mochi"*), chủ A đang có ca `Đang làm`, chủ B muốn ẩn bé mình | Kiểm tra ràng buộc theo đúng `pet_id` và `customer_id` trong SQL Server — không bao giờ chặn nhầm chủ B. |
| `EC-PET-04` | Bé đã được BS khóa y tế (`medical_locked = true`), sau đó LT cân thực tế tại quầy Spa | Cân tại quầy chỉ lưu trên `appointment_items` / `pet_weight_history` (nguồn `COUNTER_WEIGH`) để tính giá, **không ghi đè** cân y tế BS khóa. |
| `EC-PET-05` | KH thêm ghi chú mới nhưng BS chưa bấm xác nhận 1-click | Hiển thị nhãn **`Chờ BS xác nhận`** và đếm vào KPI *Cần chú ý*, không tự trộn vào trường `Dị ứng / Hành vi chính thức` cho tới khi BS xác nhận. |
| `EC-PET-06` | Admin (`mode="readonly"`) truy cập `/admin/pets` hoặc gọi API khôi phục | Ẩn nút trên UI và Backend chặn `403 FORBIDDEN`; Admin xem đủ 5 tab Sổ sức khỏe, Xuất PDF và Audit Log. |
| `EC-PET-07` | QL bấm Khôi phục nhưng để trống lý do hoặc nhập `< 5 ký tự` | Chặn xác nhận, báo lỗi inline và focus ô lý do cho tới khi hợp lệ. |
| `EC-PET-08` | Cố gửi loài ngoài 4 loài chuẩn (`DOG, CAT, RODENT, RABBIT`) qua API | Ràng buộc `CHECK` & FK trên `dbo.pet_species` từ chối ngay ở tầng Validator & Database. |
| `EC-PET-09` | Mũi tiêm phòng quá ngày hẹn theo giờ địa phương `UTC+7` | Hệ thống tính động theo ngày thực tế `UTC+7`, tự chuyển trạng thái **`Quá hạn X ngày`** và đưa vào nhóm nhắc tiêm. |
| `EC-PET-10` | Trình duyệt chặn cửa sổ popup khi bấm `Xuất Sổ Sức Khỏe (PDF)` | Hiển thị thông báo hướng dẫn cho phép popup thay vì báo thành công giả. |

---

### Module 2. Đặt lịch, Bảng giá, Thanh toán & Thực hiện Dịch vụ

Kênh **Online** và kênh **Tại quầy (Quầy Lễ tân)** dùng chung **01 bộ máy đặt lịch** trên Backend (cùng lịch làm việc nhân sự, cùng thuật toán tự gán, cùng khóa chống trùng slot trong 1 database transaction). Trên `/dat-lich`, hệ thống mặc định kích hoạt thú cưng đầu tiên ở mục `Chọn bé cưng` và tự chọn sẵn dịch vụ khi đi qua liên kết `?service=<slug>` từ Trang Dịch vụ hoặc Trợ lý AI.

#### 2.1. Sơ đồ vòng đời Trạng thái Lịch hẹn & Thanh toán (tách 2 trường độc lập)

```mermaid
flowchart LR
    A["Tạo lịch hẹn"] -->|"Online Trả trước"| B["PENDING_PAYMENT (Giữ chỗ 10p)"]
    A -->|"Online Trả sau / Quầy Hẹn giờ"| C["CONFIRMED (Đã xác nhận)"]
    A -->|"Tại quầy Làm ngay"| D["CHECKED_IN (Đã đến)"]

    B -->|"Thanh toán PayOS thành công (paid)"| C
    B -->|"Quá 10p chưa thanh toán (unpaid)"| E["HOLD_EXPIRED (Hết hạn giữ chỗ · 0 violation)"]

    C -->|"LT Check-in tại quầy"| D
    C -->|"KH/LT Hủy lịch"| F["CANCELLED (Đã hủy)"]
    C -->|"Quá 15p ân hạn chưa Check-in"| G["NO_SHOW (Không đến)"]
    C -->|"Nhân sự nghỉ đột xuất"| H["NEEDS_COORDINATION (Cần điều phối 24h)"]

    G -->|"LT Hoàn tác Không đến (có lý do)"| D
    H -->|"PA1 Đổi nhân sự / PA2 Dời lịch"| C
    H -->|"Hủy miễn phí (refunded · 0 violation)"| F

    D -->|"BS/NVCS bắt đầu ca"| I["IN_PROGRESS (Đang làm)"]
    I -->|"Hoàn tất toàn bộ dòng dịch vụ"| J["COMPLETED (Hoàn thành)"]
```

| Trường trạng thái | Các giá trị chuẩn (đồng bộ SQL Server, Backend & Frontend) |
| --- | --- |
| **`appointment_status`** | Chính: `PENDING_PAYMENT` *(Giữ chỗ)* → `CONFIRMED` *(Đã xác nhận)* → `CHECKED_IN` *(Đã đến)* → `IN_PROGRESS` *(Đang làm)* → `COMPLETED` *(Hoàn thành)*<br>Phụ: `HOLD_EXPIRED` *(Hết hạn giữ chỗ)*, `CANCELLED` *(Đã hủy)*, `NO_SHOW` *(Không đến)*, `NEEDS_COORDINATION` *(Cần điều phối)* |
| **`payment_status`** | `UNPAID` *(Chưa thanh toán)* · `PAID` *(Đã thanh toán)* · `PARTIAL_FEE` *(Thu phí hủy / Hoàn một phần)* · `REFUNDED` *(Đã hoàn đủ)* |
| **Tiến độ dòng dịch vụ (`item_status`)** | `WAITING` *(Chờ)* → `IN_PROGRESS` *(Đang làm)* → `COMPLETED` *(Hoàn thành)* *(hỗ trợ gộp ca liên tiếp cùng chuyên viên & Hoàn thành 1 chạm `completeCareTask` với `care_step_stage = 4` idempotent trong 1 SQL transaction)* |

#### 2.2. So sánh 2 kênh đặt lịch

| Tiêu chí | Kênh Online (KH tự đặt) | Kênh Tại quầy (LT đặt giúp) |
| --- | --- | --- |
| Tài khoản khách | Bắt buộc đăng nhập | Không bắt buộc (chỉ cần Tên & SĐT 10 số) |
| Giữ chỗ 10 phút | Có *(chỉ đơn trả trước online)* | Không |
| Đặt trước tối thiểu | **Tối thiểu `3 giờ`** | Không *(làm ngay hoặc hẹn trong vòng 3 giờ)* |
| Trạng thái lịch ban đầu | `PENDING_PAYMENT` *(trả trước)* hoặc `CONFIRMED` *(trả sau)* | `CONFIRMED` *(Hẹn giờ)* hoặc `CHECKED_IN` *(Làm ngay)* |
| Phương thức thanh toán | Trả trước Online *(PayOS / Chuyển khoản)* hoặc Trả sau tiền mặt tại quầy *(không có tiền mặt nộp trước trên Online)* | Chọn tách bạch thời điểm (*Trả trước ngay* / *Trả sau khi làm*) và phương thức (*Tiền mặt* / *Chuyển khoản*); hóa đơn PDF bỏ nhãn "Thu sau" |
| Khi hết nhân sự rảnh | Ẩn khung giờ / không hiển thị bộ đếm nhân sự nếu không còn người rảnh | Chặn chọn khung giờ hết nhân sự rảnh |

#### 2.3. Quy tắc Bảng giá (`4 loài × hạng cân sinh học`) & Tự gán Nhân sự

- **2 danh mục dịch vụ chuẩn:** **Khám lâm sàng (`MEDICAL`)** và **Chăm sóc & Spa (`CARE`)**.
- **Cấu trúc hạng cân sinh học (`dbo.weight_tiers`):** Dịch vụ có cờ `is_weight_based = 1` *(tắm, cắt tỉa, tiêm phòng, tẩy giun)* tính giá theo ma trận `Loài × Hạng cân` *(min bao gồm, max không bao gồm)*; dịch vụ `is_weight_based = 0` *(khám tổng quát, siêu âm/xét nghiệm, spa thảo mộc, vệ sinh tai–móng)* cố định theo loài và không đổi theo cân nặng:

| Loài chuẩn | Các hạng cân áp dụng (`dbo.weight_tiers`) |
| --- | --- |
| **Chó (`DOG`)** | `Nhỏ (< 5kg)` · `Trung bình (5–15kg)` · `Lớn (15–30kg)` · `Rất lớn (≥ 30kg)` |
| **Mèo (`CAT`)** | `Nhỏ (< 3kg)` · `Trung bình (3–5kg)` · `Lớn (≥ 5kg)` |
| **Chuột (`RODENT`)** | `Nhỏ (< 0.3kg)` · `Trung bình (0.3–0.8kg)` · `Lớn (≥ 0.8kg)` |
| **Thỏ (`RABBIT`)** | `Nhỏ (< 1.5kg)` · `Trung bình (1.5–3kg)` · `Lớn (≥ 3kg)` |

- **Chọn đích danh nhân sự:** Khách được chọn đích danh **BS hoặc NVCS** mong muốn, cộng phụ phí **`+10%`** giá dòng dịch vụ đó (`is_preferred_staff = true`).
- **Bảo toàn giá chụp (`snapshot`):** Đơn giá tại thời điểm đặt được lưu cố định trên `appointment_items`; đổi giờ giữ nguyên giá cũ; Admin cập nhật bảng giá chỉ áp dụng cho đơn đặt mới hoặc khi cân thực tế đổi hạng cân tại quầy. **Đổi dịch vụ** được xử lý như hủy lịch cũ và đặt mới (khách tự đổi `< 3 giờ` áp quy tắc phạt hủy `< 3 giờ`; đổi qua LT tại quầy khi nhân sự còn slot được miễn phạt có Audit Log).
- **Thuật toán tự gán nhân sự:** Xếp các dòng dịch vụ trong cùng lịch hẹn (1 thú cưng/lần) nối tiếp gọn trong 1 buổi, chặn nghỉ trưa `12:00–13:00`, chặn vượt `17:00`, chặn Chủ Nhật (bảo vệ bằng Trigger `trg_appointments_no_sunday`). Mỗi dòng chọn nhân sự rảnh cùng chuyên môn có **ít ca nhất trong ngày, hòa thì theo mã nhân viên**, đồng thời tránh nhân sự đang có đơn nghỉ phép `APPROVED` / `PENDING` (hold) hoặc khung `Khóa slot tạm`.
- **Thu bù cân / Hoàn chênh lệch & Check-in:** Khi cân thực tế tại quầy làm thay đổi hạng cân, các giao dịch `WEIGHT_TOPUP` (thu bù) và `REFUND` (hoàn chênh lệch) gắn trực tiếp với lịch hẹn trên tab **`Chờ thu tiền`** (Tiền mặt hoặc Chuyển khoản/PayOS + Audit Log). Tab `Chờ thu tiền` chỉ hiển thị và đếm KPI với các ca đã **`Hoàn thành`** (`COMPLETED`) nhưng còn số dư/đơn thuốc/hoàn chênh lệch chưa tất toán. Cổng BS/NVCS hiển thị rõ trạng thái **`Đang chờ check-in`** trước giờ làm và **chặn bấm `Hoàn thành` ca nếu đơn vẫn còn phần thu bù cân chưa thanh toán**.

#### 2.4. Thực hiện Dịch vụ & Đồng bộ 2 chiều (`LT ↔ NVCS / BS ↔ QL`)

| Khía cạnh | Dịch vụ Chăm sóc (NVCS) | Khám lâm sàng (BS) |
| --- | --- | --- |
| **Quy trình thực hiện** | **Luồng trực quan (`Chờ → Đang làm → Hoàn thành`) & Gộp ca cùng chuyên viên:**<br>1. *Gộp ca liên hoàn:* Các dòng dịch vụ nối tiếp cùng 1 NVCS/BS trong cùng lịch hẹn được gộp hiển thị & xử lý đồng thời trong 1 SQL transaction (`mergeConsecutiveSameStaffAppointments`).<br>2. *Hoàn thành 1 chạm (`completeCareTask`):* Khi ca đang thực hiện (`IN_PROGRESS`), NVCS bấm **`Hoàn thành dịch vụ`** và chọn nhanh qua **Dropdown ghi chú & tình trạng bàn giao** *(chọn `'Khác'` mới mở ô nhập tự do; đồng thời vẫn lưu log bước chuẩn 1..4 vào `appointment_care_step_logs` và chặn hoàn tất nếu còn nợ thu bù cân)*. | **Quy trình 2 bước** *(mở khi ca chuyển `Đang làm`)*:<br>1. *Phiếu khám SOAP (`dbo.medical_records`):* cân nặng thực tế, nhiệt độ, triệu chứng, chẩn đoán, mức độ bệnh (`MILD` / `SEVERE`), lời dặn, lịch tái khám/tiêm/tẩy giun → tự sinh Sổ sức khỏe + đồng bộ cân & khóa `medical_locked = true` theo ngày địa phương `UTC+7`.<br>2. *Kê đơn thuốc điện tử (`dbo.prescriptions`):* tự liên kết bệnh án cùng lịch/cùng ngày; chọn nhanh liều/cách dùng/số lượng chẵn theo dạng thuốc *(viên, tuýp bôi, ống uống)*; đọc tồn **Kho chung** realtime (ẩn ngừng KD, ưu tiên `stock > 0`, chặn phát hành khi hết hàng, cảnh báo khác loài, bệnh nặng khóa `0` lượt mua lại). |
| **Đồng bộ LT & Trả sau** | Trước khi check-in hiển thị rõ **`Đang chờ check-in`**; khi LT bấm **`Check-in & Cân thực tế`** (`CHECKED_IN`) → cổng NVCS hiển thị `"Đã check-in tại quầy"` kèm cân thực tế & giá điều chỉnh. Nếu có `WEIGHT_TOPUP` chưa thu, bắt buộc LT thu bù trước khi NVCS hoàn tất. Với đơn trả sau, NVCS hoàn tất (`Hoàn thành`) trước thì ca mới chuyển qua tab **`Chờ thu tiền`** để mời khách ra quầy LT thanh toán. | Trước khi check-in hiển thị rõ **`Đang chờ check-in`**; khi LT bấm **`Check-in & Cân thực tế`** (`CHECKED_IN`) → cổng BS hiển thị `"Đã check-in tại quầy"`. Với đơn trả sau, BS hoàn tất ca khám & kê đơn trước thì ca mới chuyển qua tab **`Chờ thu tiền`** để mời khách thanh toán dịch vụ *(và đơn thuốc nếu lấy tại quầy)* tại quầy LT. |
| **Sự cố đột xuất** | Không tự hủy/đổi giờ ca khách; chỉ báo QL xử lý qua luồng **Nghỉ đột xuất**. | Không tự hủy/đổi giờ ca khách; sự cố chỉ báo QL xử lý qua luồng **Nghỉ đột xuất**. |

#### 2.5. Quản lý Lịch hẹn & Dịch vụ liên cổng (`/manager/bookings` ↔ `/admin/bookings`)

- **3 Tab chuẩn & Bộ lọc 2 tầng:** *(1) Danh sách Lịch hẹn*, *(2) Bảng giá & Dịch vụ* *(QL & AD tra cứu chỉ xem; quyền cấu hình thuộc AD tại `/admin/settings`)*, *(3) Nhật ký Audit Log bất biến*. Bộ lọc tách 2 tầng: nhóm trạng thái vận hành + lọc chi tiết theo Kênh, Chọn đích danh `+10%`, Biến động cân, Dịch vụ, Chuyên viên, Ngày hẹn và 4 trạng thái `payment_status`.
- **Chuyển trạng thái tự động theo thời gian thực:** Hết `10 phút` giữ chỗ Online trả trước → `HOLD_EXPIRED`; quá `15 phút` ân hạn chưa Check-in & chưa Dời 30p (trừ `walk_in_now`) → tự động chuyển `NO_SHOW` (nhả slot, giữ `100%` nếu trả trước đã `paid` hoặc `+1 violation` nếu trả sau, ghi Audit Log; LT vẫn có quyền `Hoàn tác Không đến`).
- **Drawer 360° & Điều phối Nghỉ đột xuất:** Hiển thị đầy đủ kênh đặt, danh sách `appointment_items`, bảng tách giá `+10%`, cảnh báo vi phạm 90 ngày, đối chiếu 3 nguồn cân nặng, đơn thuốc gắn ca và bộ công cụ xử lý **PA1 / PA2 / Hủy miễn phí** kèm đếm ngược `24 giờ`.

| Mã Edge Case | Tình huống vận hành Đặt lịch & Dịch vụ | Cách hệ thống xử lý |
| :---: | --- | --- |
| `EC-BKG-01` | Đơn nhiều dịch vụ nối tiếp tràn `12:00–13:00` hoặc vượt `17:00` | Chặn xếp lịch và yêu cầu chọn giờ sớm hơn hoặc chuyển sang khung chiều từ `13:00`. |
| `EC-BKG-02` | Quá `15 phút` ân hạn chưa Check-in & chưa Dời 30p | Tự động chuyển **`NO_SHOW`** (trừ `walk_in_now`), nhả slot, áp `PARTIAL_FEE` / `+1 violation`, ghi Audit Log; LT vẫn có thể `Hoàn tác Không đến`. |
| `EC-BKG-03` | Đơn `PENDING_PAYMENT` Online quá `10 phút` chưa thanh toán | Tự động chuyển **`HOLD_EXPIRED`**, nhả slot, `0 violation`, không tính ca mở khóa trả sau. |
| `EC-BKG-04` | Admin đổi bảng giá tại `/admin/settings` khi đã có đơn đặt trước đó | Đơn cũ giữ nguyên giá chụp (`snapshot`); đơn đặt mới và cân đo đổi hạng cân mới áp mức giá mới + ghi Audit Log. |
| `EC-BKG-05` | Nhân sự có đơn nghỉ thường `PENDING` hoặc khung `Khóa slot tạm` | Bộ phân bổ tự động hold/tránh nhân sự đó khi đặt lịch mới và khi điều phối PA1. |
| `EC-BKG-06` | Áp PA1 chuyển ca đích danh từ BS/NVCS A sang đồng nghiệp B | Chuyển ca sang cổng B, gỡ cờ `is_preferred_staff = false`, hủy/hoàn phụ phí `+10%` và giảm thêm `15%` giá dịch vụ (tự tính số tiền cần hoàn nếu đã `paid`), phát thông báo tới KH & LT. |
| `EC-BKG-07` | QL mở tab `Bảng giá & Dịch vụ` hoặc cố gọi API sửa dịch vụ | Giao diện ẩn nút Thêm/Sửa/Xóa/Bật-tắt và Backend chặn `403 FORBIDDEN` (`authorizeRoles(ROLES.ADMIN)`). |

---

### Module 3. Hủy lịch, Ân hạn 15 phút, Dời 30 phút, Không đến & Violation

#### 3.1. Sơ đồ dòng thời gian Hủy lịch, Ân hạn 15 phút, Dời 30 phút & Violation

```mermaid
flowchart TD
    S["Lịch hẹn CONFIRMED (Đã xác nhận)"] --> C1{"Khách chủ động Hủy?"}
    C1 -->|"Trước giờ hẹn >= 3 giờ"| H1["Hủy miễn phí: Trả trước hoàn 100% (REFUNDED) · Trả sau 0đ · 0 violation"]
    C1 -->|"Trước giờ hẹn < 3 giờ"| H2["Hủy muộn: Trả trước giữ 30% / hoàn 70% (PARTIAL_FEE) · Trả sau 0đ + 1 violation"]

    S --> C2{"Đến giờ hẹn — Trong 15p ân hạn"}
    C2 -->|"Khách tới quầy"| IN["LT bấm Check-in -> CHECKED_IN"]
    C2 -->|"Khách báo đến trễ (chưa dời lần nào)"| D30["LT bấm Dời +30 phút (chặn 12:00-13:00 & > 17:00, tối đa 1 lần/đơn)"]
    C2 -->|"Quá 15p chưa Check-in & chưa Dời"| NS["Tự chuyển NO_SHOW: Nhả slot · Trả trước mất 100% · Trả sau +1 violation"]

    NS -->|"LT Hoàn tác (nhập lý do + Audit Log)"| UNDO["Kiểm tra lại slot/nhân sự -> Trừ violation -> Khôi phục PAID nếu trả trước"]
    H2 --> V{"Đếm violation trong MAX(now - 90 ngày, violation_reset_at)"}
    NS --> V
    V -->|"violation >= 2"| LOCK["Tự động KHÓA quyền Trả sau (is_postpaid_locked = 1) -> Bắt buộc Trả trước"]
    LOCK -->|"Hoàn thành 2 ca Trả trước thực tế (PAID)"| UNLOCK["Tự động MỞ KHÓA Trả sau -> Ghi violation_reset_at = now -> Reset đếm về 0"]
```

#### 3.2. Bảng hậu quả Hủy lịch & Không đến

| Tình huống | Trả trước *(đã `payment_status = PAID`)* | Trả sau *(tiền mặt tại quầy)* |
| --- | --- | --- |
| **Hủy trước `≥ 3 giờ`** | Hoàn `100%` (`REFUNDED`) | Không phát sinh phí, `0 violation` |
| **Hủy trong vòng `< 3 giờ`** | Giữ `30%`, hoàn `70%` (`PARTIAL_FEE`) | `0đ`, tính `1 violation` |
| **Không đến *(quá 15 phút)*** | Giữ `100%` tiền đã trả (`PARTIAL_FEE`) | `0đ`, tính `1 violation` |
| **Ngoại lệ: Từ chối giá cân mới tại quầy** | **Hoàn `100%` dòng dịch vụ đó** | **`0đ`, không tính `violation`** |

#### 3.3. Quy tắc Khóa/Mở quyền Trả sau & Hoàn tác Không đến

- **Công thức đếm chu kỳ 90 ngày (`dbo.customer_violations`):** `violation_count` = số lần hủy `< 3 giờ` (đơn trả sau) + số lần `NO_SHOW` chưa bị hoàn tác (`is_reverted = 0`), chỉ đếm các vi phạm phát sinh sau mốc `MAX(now - 90 ngày, violation_reset_at)`. Đổi lịch trước `≥ 3 giờ` miễn phí và không tính vi phạm.
- **Cơ chế khóa (khi `violation_count ≥ 2`):**
  - Tự động bật `is_postpaid_locked = 1` kèm thông báo lý do minh bạch và ghi Audit Log.
  - **Đặt Online:** Bắt buộc thanh toán trước online trong `10 phút` giữ chỗ.
  - **Đặt Tại quầy (LT):** LT thấy cảnh báo vi phạm nhưng vẫn đặt giúp bình thường; đơn chỉ tính là trả trước khi khách đóng tiền ngay trước khi làm (`payment_status = PAID`).
- **Cơ chế mở khóa tự động:** Tuyệt đối không mở khóa thủ công; hệ thống tự mở khi khách hoàn thành **2 ca trả trước thực tế** (`payment_timing = PREPAID` **VÀ** `payment_status = PAID`) sau thời điểm bị khóa → ghi `violation_reset_at = now`, reset bộ đếm về `0` và ghi Audit Log.
- **Chi tiết Dời 30 phút & Hoàn tác `Không đến`:**
  - *Dời 30 phút:* Giới hạn tối đa `1 lần/đơn`, cấm tràn `12:00–13:00` hoặc quá `17:00`; nếu trùng lịch nhân sự thì tự gán đồng nghiệp rảnh ít ca nhất.
  - *Không đến:* Không áp dụng cho đơn `"Làm ngay tại quầy"` (`walk_in_now`).
  - *Hoàn tác `Không đến`:* Bắt buộc nhập lý do + Audit Log → (1) kiểm tra lại slot/nhân sự sau nhả slot, (2) đánh dấu `is_reverted = 1` trừ lại `violation`, (3) khôi phục `payment_status = PAID` và `cancellation_fee = 0` nếu là đơn trả trước.

---

### Module 4. Vận hành Quầy Lễ tân & Điều chỉnh Giá theo Cân

#### 4.1. 6 nghiệp vụ chuẩn của Lễ tân (`/receptionist/*`)

1. **Tiếp nhận khách vãng lai & Tìm kiếm tách bạch:** Chuẩn hóa + validate Tên & SĐT Việt Nam 10 số; ô tìm khách **chỉ truy vấn tài khoản khách hàng (`KH` — loại trừ BS/NVCS/LT/QL/AD)**; danh sách khách gần đây hỗ trợ phân trang `Prev/Next` và tự ẩn khi đang tìm hoặc đang mở form `"Thêm khách vãng lai mới"` (tự focus vào ô SĐT).
2. **Tạo thú cưng & Đặt lịch tại quầy (`/receptionist/booking`):** Tạo thú cưng nhanh thuộc 4 loài chuẩn (`CUSTOMER_DECLARED`, tự focus ô tên bé và ẩn dòng nhắc trống khi form đang mở); đặt 1 hoặc nhiều dịch vụ nối tiếp theo 2 chế độ: **"Làm ngay"** *(bỏ giới hạn 3 giờ, trạng thái đầu `CHECKED_IN`)* hoặc **"Hẹn giờ"** *(không giữ chỗ 10 phút, trạng thái đầu `CONFIRMED`)*.
3. **Điều phối tại quầy:** Gộp thao tác **`Check-in & Cân thực tế`** cho khách đặt Online; bấm `"Dời 30 phút"` (tối đa 1 lần/đơn) trong 15 phút ân hạn; đánh dấu hoặc hoàn tác `"Không đến"` kèm lý do.
4. **Thu tiền dịch vụ & đơn thuốc gắn lịch hẹn:** Chỉ chuyển các ca đã **`Hoàn thành`** (`COMPLETED`) còn số dư/đơn thuốc/hoàn chênh lệch sang tab **`Chờ thu tiền`**; xác nhận **`Đã thu & Xuất HĐ`** (`dbo.invoices`); thu tiền đơn thuốc BS vừa kê gắn liền lịch hẹn đó *(tự trừ kho chung loại `SALE`)*; xử lý **`Thu bù cân` / `Hoàn chênh lệch`** *(đã gỡ bỏ Sổ quỹ / Ghi phiếu thu chi thủ công)*.
5. **Nâng cấp khách vãng lai lên Tài khoản Web:** Nâng cấp trực tiếp trên hồ sơ `customer_id` hiện có *(hoặc tự gộp khi khách tự đăng ký trùng SĐT vãng lai)* → **giữ nguyên 100% thú cưng, lịch sử khám, đơn hàng và lịch sử `violation`**.
6. **Xin nghỉ gọn nhẹ (`/receptionist/leave`):** Chọn ngày tương lai (`từ ngày mai trở đi`, `T2–T7`), chọn **`Loại đơn nghỉ`** (*Nghỉ luân phiên* trừ quỹ 4 ngày/tháng; *Nghỉ ốm* / *Nghỉ không lương* không trừ quỹ tháng) và nhập lý do tự do *(có thể bỏ trống)*; tự hủy khi còn `PENDING`, gửi cảnh báo `"Trống quầy — cần bố trí người trực thay"` lên QL mà **không khóa slot đặt lịch khách**.

#### 4.2. Ma trận Điều chỉnh giá theo cân nặng thực tế tại quầy

Màn hình Lễ tân hiển thị song song cân nặng y tế do Bác sĩ khóa và nút nhập **"Cân thực tế tại quầy (kg)"** *(cho các dịch vụ chăm sóc tính theo hạng cân)*. Hệ thống **tự động tính giá mới** theo bảng giá `Loài × Hạng cân` — **LT không nhập giá tay** và tự ghi Audit Log *(cân cũ → mới, giá cũ → mới, người thao tác, lý do)*.

| Tình huống sau khi cân thực tế | Cách xử lý tài chính & lịch hẹn |
| --- | --- |
| **Khách đồng ý — Đơn Trả sau** | Xuất hóa đơn theo mức giá mới. |
| **Khách đồng ý — Đơn Trả trước, cân TĂNG** | LT thu bù phần chênh lệch (ghi nhận giao dịch bù + Audit Log). |
| **Khách đồng ý — Đơn Trả trước, cân GIẢM** | LT hoàn lại phần chênh lệch (ghi nhận giao dịch hoàn + Audit Log). |
| **Khách KHÔNG đồng ý giá mới** | Trả bé đối với dòng dịch vụ đó: **hủy miễn phí `0đ`, `0 violation`, hoàn `100%` dòng dịch vụ đó nếu đã trả trước**. Nếu lịch có nhiều dịch vụ và khách vẫn làm các dòng còn lại thì chỉ hủy riêng dòng bị đội giá. |

---

### Module 5. Lịch làm việc, Nghỉ phép, Nghỉ đột xuất, Nhân sự & Khách hàng

#### 5.1. Lịch làm việc Full-time & Quy tắc Nghỉ phép thường

- **Lịch làm việc cố định:** Toàn bộ nhân sự trực tiếp (**4 Bác sĩ thú y** `BS01, BS02, BS03, BS-776712`, **2 NV Chăm sóc**, **1 Lễ tân**) làm việc **Full-time** cố định `T2–T7` (`08:00–17:00`), nghỉ trưa cố định `12:00–13:00`, Chủ Nhật nghỉ cố định (bảo vệ bằng Trigger `trg_leave_requests_no_sunday`), không tăng ca, không đổi ca. Ca bổ sung cao điểm hoặc Khóa slot tạm do QL tạo trực tiếp cho ngày/khung giờ cụ thể.
- **Tách bạch `Loại đơn nghỉ` & Quỹ `4 ngày/tháng`:** Nhãn trường thống nhất thành **`Loại đơn nghỉ`** với ô lý do tự do *(có thể bỏ trống)*, tách rõ phần trừ quỹ và phần không trừ quỹ:
  - **`ROTATIONAL` (Nghỉ luân phiên):** Trừ vào quỹ `4 ngày/tháng` (BS/NVCS gửi trước `≥ 2 ngày`, không có lịch đích danh).
  - **`SICK` (Nghỉ ốm):** **Không tính** vào quỹ `4 ngày/tháng`, cho phép nộp gấp & ghi chú minh chứng y tế (tùy chọn).
  - **`UNPAID` (Nghỉ không lương):** **Không tính** vào quỹ `4 ngày/tháng`, dùng khi nhân sự nghỉ thêm ngoài định mức (kế toán trừ công thực tế).
  - **`EMERGENCY` / `SICK_UNPAID`:** Dữ liệu Nghỉ đột xuất QL tạo & tương thích lịch sử cũ; bảng Quỹ tách rõ theo tháng địa phương `UTC+7`.

| Nhóm Role | Quỹ tháng | Điều kiện gửi đơn | Xử lý lịch hẹn & Duyệt đơn |
| --- | :---: | --- | --- |
| **BS & NVCS** | `4 ngày` *(Luân phiên)* | Nghỉ nguyên ngày; Nghỉ luân phiên gửi trước `≥ 2 ngày`; chặn quá khứ & Chủ Nhật | • Khi đơn `PENDING`: hệ thống **tạm giữ (hold)** không tự gán thêm ca mới ngày đó (nhả lại nếu từ chối/NV tự hủy).<br>• Có lịch **chọn đích danh (`is_preferred_staff = true`)** → **chặn xin nghỉ trước** *(với Nghỉ ốm / Không lương khẩn cấp báo QL xử lý đột xuất hoặc chuyển ca)*; nếu lịch **tự gán (`false`)** vẫn cho gửi đơn và hiển thị hướng dẫn tự chuyển đồng nghiệp ít ca nhất khi QL duyệt.<br>• Khi QL duyệt, hệ thống chạy **Modal Xem trước tác động** và trong 1 transaction tự chuyển toàn bộ ca tự gán sang đồng nghiệp cùng vai trò rảnh **ít ca nhất** rồi khóa slot (hết người thay thì chặn duyệt). Đã duyệt không thể tự hủy. |
| **LT** | `4 ngày` *(Luân phiên)* | Nghỉ nguyên ngày từ **ngày mai trở đi (`T2–T7`)**, lý do tùy chọn | Không bị chặn bởi lịch khách & **không khóa slot đặt lịch**; QL nhận cảnh báo `"Trống quầy — cần bố trí người trực thay"`. Tự hủy được khi còn `PENDING`. |
| **QL & AD** | Ngoài web | Không dùng luồng xin nghỉ trên hệ thống | Báo trực tiếp nội bộ ngoài hệ thống. |

#### 5.2. Quy trình Nghỉ đột xuất (BS & NVCS) & Nghỉ gấp Lễ tân

1. Nhân sự báo gấp qua điện thoại/video call → QL mở hộp thoại **"Tạo nghỉ đột xuất"** (chặn Chủ Nhật & ngày quá khứ). Với Lễ tân nghỉ gấp trong ngày, QL bắt buộc ghi nhận *Người trực quầy thay thế*.
2. Trừ vào quỹ `4 ngày/tháng`; nếu đã dùng hết quỹ vẫn cho tạo và tự bật cờ **`Vượt hạn mức (Nghỉ không lương)`** (`is_unpaid_over_quota = 1`) để kế toán đối chiếu cuối tháng. Nếu trùng đơn `PENDING` cùng ngày thì tự động gộp để chống trừ đúp quỹ.
3. Slot ngày nghỉ khóa ngay lập tức, vô hiệu mọi `Ca bổ sung` cùng ngày và xử lý ca ảnh hưởng theo bảng chuẩn:

| Loại lịch hẹn bị ảnh hưởng | Tình trạng nhân sự thay thế | Phương án xử lý chuẩn |
| --- | --- | --- |
| **Lịch tự gán** (`is_preferred_staff = false`) | **Có** đồng nghiệp cùng vai trò rảnh | Tự động chuyển sang đồng nghiệp rảnh có **ít ca nhất trong ngày, hòa theo mã NV**. |
| **Lịch tự gán** (`is_preferred_staff = false`) | **Không** có người thay | Chuyển `NEEDS_COORDINATION` → QL/LT liên hệ khách chọn **dời lịch (+ Voucher `15%`)** hoặc **hủy miễn phí, hoàn `100%`, `0 violation`**. |
| **Lịch chọn đích danh** (`is_preferred_staff = true`) | **Có** nhân sự thay thế | Liên hệ khách chọn 1 trong 2 phương án:<br>• **PA1:** Đổi sang đồng nghiệp thay thế, giữ nguyên giờ; **hủy/hoàn phụ phí `+10%`** và **giảm thêm `15%`** giá dịch vụ.<br>• **PA2:** Dời lịch sang ngày đúng nhân sự quay lại, tự động phát hành **Voucher `15%`** khóa đích danh theo SĐT khách. |
| **Quá 24 giờ không phản hồi** | Sau mốc `24h` đếm ngược | Áp mặc định **PA1** nếu có người thay; nếu không có người thay thì chuyển **PA2** hoặc **hủy miễn phí, hoàn `100%`, `0 violation`**. |

#### 5.3. Ma trận Lịch làm việc (`/manager/schedule`) & Quản lý Nhân sự (`/manager/staff` ↔ `/admin/staff`)

- **Ma trận Lịch làm việc ngày thực (`YYYY-MM-DD`):** Tổng hợp 3 lớp ưu tiên (*Lớp nền Full-time 4 block `08–10`, `10–12`, `13–15`, `15–17`* → *Lớp Nghỉ phép/Đột xuất cả ngày* → *Lớp Lịch hẹn sống + Ca bổ sung + Khóa slot tạm*). Tự cảnh báo ngay trên cột ngày khi `0 BS trực`, `Trống quầy LT` hoặc có ca `Cần điều phối`; cấm tạo Ca bổ sung cho LT, cấm tràn `12:00–13:00` / `> 17:00`, cấm Khóa slot đè lên lịch hẹn hiệu lực.
- **Quản lý Nhân sự & Lương 4 Tab (QL vận hành · AD chỉ xem):** *(1) Nghỉ phép & Đột xuất* (kèm KPI & Drawer Audit Log), *(2) Hạn mức & Vắng mặt* (bảng quỹ 4 nhóm theo tháng + Xuất CSV ngày nghỉ cho kế toán), *(3) Quản lý Lương* (chặn cứng QL tự sửa lương chính mình ở cả FE & BE `targetUserId !== currentUserId`, hiển thị tham khảo số ca BS hoàn thành & ngày vượt quỹ không lương, kèm Nhật ký sửa lương chỉ thêm `dbo.salary_audit_logs`), *(4) Đội ngũ nhân sự* (Hồ sơ 360° & thông tin Số CCHN đã xác minh thủ công khi cấp tài khoản). Toàn bộ bảng dữ liệu vận hành chuẩn hóa **phân trang tối đa 5 dòng/trang**; mọi thao tác gửi đơn nghỉ (`LEAVE_REQUEST_PENDING`, `LT_COUNTER_EMPTY`), duyệt (`LEAVE_APPROVED`), từ chối (`LEAVE_REJECTED`), thêm/xóa ca (`EXTRA_SHIFT_ASSIGNED`, `TEMP_LOCK_CREATED`, `SHIFT_REMOVED`) và điều phối (`APPOINTMENT_REASSIGNED`) đều phát thông báo SQL kèm **rõ họ tên & vai trò nhân sự**.

| Mã Edge Case | Tình huống vận hành Lịch trực, Nghỉ phép & Nhân sự | Cách hệ thống xử lý |
| :---: | --- | --- |
| `EC-STF-01` | BS/NVCS xin nghỉ thường `< 2 ngày`, ngày quá khứ hoặc Chủ Nhật | Chặn gửi ngay trên form & Backend Validator; hướng dẫn báo QL tạo Nghỉ đột xuất nếu phát sinh sự cố gấp. |
| `EC-STF-02` | Trước lúc QL duyệt đơn nghỉ thường, phát sinh lịch đích danh hoặc hết người thay | Modal Xem trước chặn duyệt, báo rõ danh sách mã `DL-...` xung đột để QL Từ chối hoặc xử lý đột xuất. |
| `EC-STF-03` | Nhân sự có đơn `PENDING` ngày X rồi gọi QL tạo Nghỉ đột xuất cùng ngày X | Tự động gộp thay thế đơn `PENDING` thành Nghỉ đột xuất — chỉ trừ đúng **1 ngày** vào quỹ tháng. |
| `EC-STF-04` | Nhân sự đã dùng hết `4/4 ngày` nhưng cần tạo Nghỉ đột xuất ngày thứ 5 | Vẫn cho phép QL tạo và tự gắn cờ **`Vượt hạn mức (Nghỉ không lương)`** đồng bộ sang bảng Quỹ, CSV kế toán & Tab Lương. |
| `EC-STF-05` | Đã tạo `Ca bổ sung` ngày X, sau đó nhân sự nghỉ phép / nghỉ đột xuất ngày X | Ca bổ sung ngày X tự động chuyển trạng thái vô hiệu (`CANCELLED_BY_LEAVE`) và ghi Audit Log. |
| `EC-STF-06` | QL Khóa slot tạm trùng khung giờ Booking đang hiệu lực | Chặn lưu và báo rõ mã lịch hẹn + khung giờ trùng để QL điều phối trước. |
| `EC-STF-07` | QL cố tự sửa lương chính mình hoặc Admin truy cập Tab Lương | Guard FE + Backend chặn cứng `403 FORBIDDEN`; Admin chỉ xem toàn bộ 4 tab và Nhật ký ở chế độ `readOnly`. |

#### 5.4. Quản lý Khách hàng & Hồ sơ 360° (`/manager/customers` ↔ `/admin/customers` ↔ `/receptionist/customers`)

- **Phân quyền tách bạch 3 vai trò:**
  - **Quản lý (`/manager/customers`):** Tra cứu danh bạ 360° hợp nhất, giám sát vi phạm 90 ngày & tiến độ mở khóa Trả sau, khôi phục thú cưng đã ẩn, gắn **ghi chú chăm sóc nội bộ** đồng bộ tới quầy Lễ tân; **không có quyền** khóa/mở tài khoản Web.
  - **Admin (`/admin/customers`):** Độc quyền **Khóa / Mở khóa tài khoản Web** (bắt buộc lý do `≥ 5 ký tự` + Audit Log; chặn khóa đối với khách vãng lai chưa có TK Web); xem toàn bộ dữ liệu vận hành chỉ đọc.
  - **Lễ tân (`/receptionist/customers`):** Tạo khách vãng lai, nâng cấp lên Tài khoản Web và xem trực tiếp ghi chú chăm sóc nội bộ từ QL.
- **Hồ sơ 360° 4 Tab & KPI tương tác:** Hợp nhất khách Web và vãng lai chống trùng theo SĐT 10 số VN (`dbo.users` + `dbo.customers`), tách rõ `Chi tiêu Dịch vụ` và `Chi tiêu Shop` (không cộng đơn hủy/không đến/đổi trả). Đầu trang có **4 thẻ KPI bấm lọc**, bảng phân trang 5 dòng/trang, Drawer **4 Tab** (*(1) Tổng quan & Vi phạm 90 ngày · (2) Thú cưng hiện & ẩn · (3) Lịch hẹn & Đơn Shop · (4) Ghi chú nội bộ*) và Drawer Audit Log hồ sơ.

| Mã Edge Case | Tình huống vận hành Quản lý Khách hàng | Cách hệ thống xử lý |
| :---: | --- | --- |
| `EC-CUS-01` | Trùng SĐT giữa khách vãng lai Quầy LT và tài khoản Web khi nâng cấp | Nâng cấp trên cùng 1 `customer_id`, chuyển `is_walk_in = 0` và bảo toàn 100% thú cưng, lịch hẹn, đơn Shop & vi phạm. |
| `EC-CUS-02` | Cố khóa tài khoản khách vãng lai hoặc QL cố gọi thao tác Khóa/Mở TK | Chặn 2 lớp trên UI & Backend (`403 FORBIDDEN`); khách vãng lai không có quyền đăng nhập Web nên không áp dụng khóa TK. |
| `EC-CUS-03` | Khách bị khóa Trả sau (`2/2`) yêu cầu mở khóa tay tại quầy | Không cung cấp nút mở tay; hiển thị rõ thanh tiến độ `X/2 ca Trả trước (PAID)` và danh sách mã lịch vi phạm. |
| `EC-CUS-04` | Nhập SĐT tìm kiếm có `+84`, dấu cách/chấm/gạch ngang hoặc tìm theo tên thú cưng | Chuẩn hóa SĐT về 10 chữ số VN và đối chiếu cả khách hàng lẫn danh sách thú cưng hiện/ẩn. |

---

### Module 6. Kho thuốc chung, Shop trực tuyến & Nhập hàng Nhà cung cấp

Toàn bộ thuốc kê đơn, vắc-xin và hàng Shop quản lý trong **01 Kho chung** (`dbo.products`). Mọi biến động tồn kho ghi nhận bất biến vào sổ cái `dbo.stock_movements` (chỉ thêm mới, khóa `UPDATE`/`DELETE` bằng Trigger `trg_stock_movements_append_only`).

#### 6.1. Sơ đồ đồng bộ Kho thuốc chung, Xuất dùng BS, Shop & Đơn nhập hàng 5 mốc

```mermaid
flowchart LR
    subgraph SUP_FLOW["Luồng Nhập hàng PO 5 mốc (QL ↔ SUP)"]
        P0["Nháp (DRAFT)"] --> P1["1. Đã gửi (SENT)"]
        P1 -->|"SUP Từ chối (kèm lý do)"| PR["SUPPLIER_REJECTED"]
        P1 -->|"SUP Xác nhận"| P2["2. NCC Xác nhận (SUPPLIER_CONFIRMED)"]
        P2 -->|"SUP Xuất giao (từng đợt)"| P3["3. Đang giao (DELIVERING)"]
        P3 -->|"QL Nhận hàng"| P4["4. Đã nhận tại kho (RECEIVED)"]
        P4 -->|"Kiểm đếm đủ đạt chuẩn"| P5["5. Đã nhập kho (STOCKED)"]
        P4 -->|"Thiếu -> Chờ giao bù"| P4B["PARTIALLY_STOCKED (Khóa Nhập bù tới đợt giao mới)"]
        P4B -->|"SUP giao đợt mới"| P3
        P4 -->|"Thiếu -> Chốt thực nhận"| P5S["CLOSED_SHORT"]
    end

    WH[("01 KHO CHUNG\ndbo.products\n+ dbo.stock_movements")]

    P5 -->|"IMPORT (+SL đạt)"| WH
    P4B -->|"IMPORT (+SL đạt)"| WH
    P5S -->|"IMPORT (+SL đạt)"| WH
    P4 -->|"DEFECTIVE_RETURN (0 kho bán -> Mục Hàng lỗi)"| DEF["Mục Hàng lỗi\n(defective_quantity)"]

    WH -->|"SALE (-) khi Shop packing\nhoặc LT thu đơn thuốc ca"| OUT1["Đơn Shop & Đơn thuốc Quầy"]
    WH -->|"USAGE (-) kèm Mã BS + Mã ca"| OUT2["Xuất dùng Lâm sàng (BS)"]
    OUT1 -->|"Hủy trước giao / Trả hàng nguyên vẹn\nSALE_RETURN (+)"| WH
    OUT1 -->|"Khách trả hàng lỗi/vỡ\nDEFECTIVE_RETURN (0)"| DEF
```

#### 6.2. Sổ cái Lịch sử kho (`dbo.stock_movements` — Append-only)

| Loại giao dịch | Tác động kho bán | Điều kiện phát sinh |
| --- | :---: | --- |
| **`IMPORT` (Nhập từ NCC)** | `+` | QL kiểm đếm & nhập kho từ đơn nhập PO *(chỉ cộng số lượng đạt chuẩn)* |
| **`SALE` (Bán hàng)** | `−` | Đơn Shop chuyển `PACKING` hoặc LT thu tiền đơn thuốc kê gắn lịch hẹn |
| **`USAGE` (Xuất dùng BS)** | `−` | BS ghi thuốc dùng trực tiếp trong ca khám *(kèm Mã BS + Mã lịch hẹn; chống xuất đúp; chặn xuất âm)* |
| **`SALE_RETURN` (Hoàn bán)** | `+` | Chỉ áp dụng cho đơn Shop hủy trước giao (đã trừ kho) hoặc hàng khách trả còn nguyên vẹn bán tiếp được |
| **`DEFECTIVE_RETURN` (Hàng lỗi)** | `0` *(ghi `defective_quantity`)* | Hàng lỗi/hư hỏng/bể vỡ do khách trả hoặc phát hiện lúc kiểm đếm PO — **tuyệt đối không cộng lại vào tồn bán** |
| **`ADJUSTMENT` (Điều chỉnh)** | `±` | Hao hụt, hết hạn, kiểm kê, xuất hủy *(bắt buộc nhập lý do & lưu sổ cái)* |

#### 6.3. Thuốc kê đơn, Luồng Đơn Shop & Đề xuất Kho của Bác sĩ

- **Khóa thuốc kê đơn (`requires_prescription = 1` — hiển thị nhãn `"Thuốc kê đơn"` / cột `"Cần đơn BS"`):**
  - Ngoài Shop Online: gắn nhãn `"Thuốc kê đơn"` và khóa nút tự thêm vào giỏ (bảo vệ bằng Trigger `trg_cart_items_enforce_rx`). Khách chỉ mua/tái cấp qua nút **"Mua thuốc theo đơn"** trong Sổ sức khỏe (đúng giới hạn lượt tái cấp; ca bệnh nặng khóa `0` lượt).
  - Tại quầy: LT thu tiền đơn thuốc BS vừa kê gắn với lịch hẹn trên hóa đơn quầy (trừ kho `SALE`). Thuốc dùng trực tiếp trong ca khám tính vào giá dịch vụ (`USAGE`).
- **Luồng đơn hàng Shop:** Thanh toán `COD` hoặc `PayOS / Chuyển khoản`; giao hàng qua đơn vị vận chuyển ngoài hoặc nhận tại quầy. Vòng đời thao tác chính: `PENDING` *(Chờ xác nhận — chưa trừ kho)* → `PACKING` *(Đang đóng gói — kiểm kho & trừ kho `SALE`)* → `SHIPPING` *(Đang giao hàng / Sẵn sàng tại quầy)* → `RECEIVED` *(Khách hàng xác nhận Đã nhận — hệ thống đã bỏ nút thao tác trung gian `"Đã giao"`, trạng thái `DELIVERED` chỉ giữ để tương thích dữ liệu lịch sử & điều kiện đổi trả/doanh thu ở Backend)*. Nhánh phụ: `CANCELLED` *(chỉ hoàn kho `SALE_RETURN` nếu đã qua bước `PACKING`)* và `RETURNED` *(đối chiếu hạn 7 ngày; duyệt ngoại lệ quá hạn bắt buộc nhập lý do; chọn `Hoàn bán +` hoặc `Hàng lỗi 0`)*. Mọi mốc chuyển trạng thái đơn hàng & lịch hẹn đều tự động đẩy thông báo realtime vào chuông khách hàng (`CustomerNotificationBell`).
- **3 loại Đề xuất kho của BS (`dbo.warehouse_proposals` — đồng bộ SQL trực tiếp tại `/expert/medicine-box`):**
  - *Bổ sung kho (`RESTOCK`):* QL duyệt bình thường kể cả khi `stock = 0` (không trừ ngược kho); mọi đề xuất `APPROVED` chưa gắn PO (`linked_po_id IS NULL`) tự động cộng dồn vào công thức Gợi ý nhập hàng qua `max(Gợi ý công thức, Tổng SL BS đề xuất)` và tự liên kết `linked_po_id` khi QL lập PO.
  - *Thuốc/vắc-xin mới (`NEW_DRUG`):* Duyệt tự tạo SKU mới với `stock = 0` gắn NCC dược mặc định và khởi tạo dòng tương ứng trong `dbo.supplier_catalog_items`.
  - *Ngừng kinh doanh (`DISCONTINUE`):* Kiểm tra 5 ràng buộc toàn vẹn *(tồn kho, đề xuất chờ duyệt, đơn thuốc còn lượt mua lại, đơn Shop / PO đang mở)* → ẩn khỏi Shop (`is_hidden = 1`), bảo toàn lịch sử & ghi Audit Log.

#### 6.4. Công thức Gợi ý Nhập kho (SSOT Engine) & Cổng Nhà cung cấp (`/supplier`, `/supplier/catalog`)

$$\text{Tốc độ tiêu thụ/ngày} = \frac{\text{Bán} + \text{Xuất dùng}}{\max(1,\ \text{Số ngày kỳ} - \text{Số ngày hết hàng cuối ngày UTC+7})}$$

$$\text{Định mức mục tiêu} = \max\Big(\lceil \text{Tốc độ} \times (\text{LeadTime NCC} + \text{Ngày dự trữ}) \rceil,\ \text{Tồn sàn tối thiểu } (\texttt{min\_stock\_threshold})\Big)$$

$$\text{Gợi ý công thức} = \max\big(0,\ \text{Định mức mục tiêu} - \text{Tồn hiện tại} - \text{SL đang đặt chưa nhận}\big)$$

$$\text{Gợi ý nhập cuối cùng} = \max\big(\text{Gợi ý công thức},\ \text{Tổng SL đề xuất RESTOCK đã duyệt chưa gắn PO}\big)$$

- **Nguồn sự thật duy nhất (Backend SSOT Engine):** Tính tập trung tại `GET /api/v1/manager/dashboards/inventory-reorder` (phục vụ đồng nhất cho `/manager/shop`, `/manager/finance`, `/manager` và bản chỉ xem `/admin/*`). Loại trừ toàn bộ các ngày hết hàng liên tiếp bằng thuật toán dựng ngược tồn kho cuối ngày theo múi giờ `UTC+7` từ sổ cái `dbo.stock_movements`; áp dụng **tồn sàn chống khởi đầu lạnh (`min_stock_threshold`)** mặc định `5` cho Thuốc/Vắc-xin và `3` cho Hàng bán lẻ (QL được cấu hình ghi đè từng SKU kèm Audit Log; AD cấu hình 4 tham số mặc định toàn hệ thống tại `/admin/settings`).
- **4 trạng thái ưu tiên nhập hàng:** `CRITICAL` *(Khẩn cấp: hết hàng `= 0` hoặc dưới tồn sàn và chưa có PO phủ đủ)* · `REORDER` *(Cần nhập: dưới định mức tốc độ tiêu thụ hoặc có đề xuất BS đã duyệt)* · `IN_TRANSIT` *(Đang chờ hàng về: tồn thấp nhưng PO mở đã bù đủ định mức)* · `SUFFICIENT` *(Đủ hàng)* — sản phẩm ẩn `is_hidden = 1` luôn tách riêng (`HIDDEN`, gợi ý `= 0`).
- **Năng lực cung ứng NCC (`dbo.supplier_catalog_items`) & Chặn vượt tồn (`EC-SHP-05`):** Tại `/supplier/catalog`, mỗi `SUP` tự cập nhật `available_stock` *(Tồn sẵn có)*, `supplier_unit_cost` *(Đơn giá nhập)*, `lead_time_days` *(Ngày giao)* và `supply_status` (`AVAILABLE / LOW_STOCK / DISCONTINUED`). Hệ thống đồng bộ trực tiếp sang công thức Gợi ý nhập & chặn cứng tạo PO ở cả FE + BE nếu đặt vượt tồn sẵn có NCC hoặc sản phẩm đang `DISCONTINUED` / NCC bị khóa.
- **Tạo PO Thông minh theo lô & Chống trùng đơn nháp (`DRAFT`):** Modal *"Lên đơn nhập tự động"* cho phép QL chọn từng SKU, sửa số lượng đặt ngay trên bảng (giới hạn trần theo tồn sẵn có NCC), cảnh báo ngay nếu cùng NCC đang có đơn `DRAFT` chứa SKU trùng để chọn **Gộp vào PO nháp sẵn có (`MERGE_EXISTING_DRAFT`)** hoặc **Tạo PO mới (`CREATE_NEW`)**, tự tính `expected_delivery_date = Today + max(lead_time_days)` và xử lý nguyên tử trong 1 transaction SQL (`POST /api/v1/manager/purchase-orders/batch-from-suggestions`).
- **Giao thiếu & Giao bù (Backorder):** Khi kiểm đếm thực nhận thiếu, QL tách rõ `SL Đạt chuẩn` (`IMPORT +`) và `SL Hàng lỗi` (`DEFECTIVE_RETURN 0`), chọn **Chờ giao bù** (`PARTIALLY_STOCKED` — khóa nút `Nhập bù` cho tới khi SUP xuất giao đợt mới chuyển `SHIPPING` và QL xác nhận `RECEIVED`) hoặc **Chốt thực nhận** (`CLOSED_SHORT`).
- **Cảnh báo chủ động định kỳ (`low-stock.job.js`):** Cron định kỳ chạy trực tiếp trên SSOT Engine, gửi tối đa **01 thông báo tổng hợp / 24 giờ** (`INVENTORY_REORDER`) tới `QL` và `AD` khi phát sinh SKU ở mức `CRITICAL` hoặc `REORDER`.
- **Cô lập Cổng Nhà cung cấp:** Tài khoản `SUP` chỉ thấy đơn nhập của mình (ẩn đơn `DRAFT`) và tự quản trị danh mục cung ứng riêng tại `/supplier/catalog` (mọi thay đổi ghi `system_audit_logs`).
- **Giao diện `/manager/shop` & `/admin/shop` (AD chỉ xem) & `/cua-hang`:** 4 KPI bấm lọc + **6 Tab** (*Kho hàng · Đơn hàng · Đổi trả · NCC & Nhập hàng · Kho thuốc BS · Lịch sử kho*), Popover diễn giải đầy đủ 4 thành phần công thức gợi ý, Drawer Chi tiết Sản phẩm & Drawer Nhật ký tiến trình đơn nhập (`lifecycleLogs`), xuất CSV UTF-8 BOM. Hỗ trợ thiết lập **giá gốc / niêm yết (`dbo.products.original_price`)** ngay trên `/manager/shop` để tự động tính `% giảm` và phục vụ bộ lọc **"Săn ưu đãi"** trên `/cua-hang`. Trang chủ bỏ section Hồ sơ thú cưng (tách riêng chuyên biệt tại `/ho-so-thu-cung`).

| Mã Edge Case | Tình huống vận hành Cửa hàng, Kho & NCC | Cách hệ thống xử lý |
| :---: | --- | --- |
| `EC-SHP-01` | Khách đặt đơn khi còn hàng nhưng tới lúc đóng gói (`PACKING`) kho không đủ | Modal kiểm kho chặn đóng gói, đánh dấu đỏ mặt hàng thiếu và cung cấp nút 1 chạm tạo PO bổ sung. |
| `EC-SHP-02` | Hủy đơn ở `PENDING` (chưa trừ kho) vs. hủy ở `PACKING` (đã trừ kho) | Chỉ ghi `SALE_RETURN (+)` khi đơn đã trừ kho; hủy ở `PENDING` không tăng khống tồn kho, vẫn hoàn lượt voucher nếu có. |
| `EC-SHP-03` | Khách trả đơn số lượng > 1 hoặc hàng bị rách/vỡ | Chế độ `Hoàn bán (+)` cộng đúng SL trong đơn đúng 1 lần (idempotent); chế độ `Hàng lỗi` ghi `DEFECTIVE_RETURN` với tác động kho bán `= 0`. |
| `EC-SHP-04` | Yêu cầu đổi trả gửi sau hạn 7 ngày kể từ ngày giao/nhận | Gắn badge cảnh báo quá hạn; duyệt ngoại lệ bắt buộc nhập lý do `≥ 5 ký tự` để lưu Audit. |
| `EC-SHP-05` | QL đặt vượt SL sẵn có tại NCC, sản phẩm `DISCONTINUED`, hoặc bấm `Nhập bù` khi NCC chưa giao đợt mới | Chặn đặt vượt tồn sẵn có `supplier_catalog_items` hoặc `DISCONTINUED` ở cả FE & BE ngay lúc tạo/gộp PO; đơn `PARTIALLY_STOCKED` khóa nút `Nhập bù` cho tới khi SUP xuất giao đợt mới (`SHIPPING`) và QL xác nhận `RECEIVED`. |
| `EC-SHP-06` | Sản phẩm từng hết hàng nhiều ngày liên tiếp hoặc đang có PO mở trên đường về | SSOT Engine & View `dbo.vw_warehouse_reorder_suggestions` dựng ngược tồn kho cuối ngày UTC+7 để loại trừ đủ mọi ngày hết hàng khỏi mẫu số và trừ đúng phần SL chưa nhận của các PO mở (`SENT → PARTIALLY_STOCKED`). |
| `EC-SHP-07` | Khách cố thêm trực tiếp Thuốc kê đơn vào giỏ hàng qua API | Trigger SQL `trg_cart_items_enforce_rx` chặn cứng nếu thiếu `prescription_item_id` hợp lệ hoặc không khớp sản phẩm trong đơn. |
| `EC-SHP-08` | Mặt hàng mới / thuốc ít bán (`tiêu thụ = 0`) hoặc có đề xuất `RESTOCK` đã duyệt của Bác sĩ | Áp dụng tồn sàn `min_stock_threshold` chống khởi đầu lạnh (mặc định `5` cho Thuốc/Vắc-xin, `3` cho Hàng lẻ) và hợp nhất tín hiệu lâm sàng bằng `max(gợi ý công thức, tổng SL RESTOCK đã duyệt chưa gắn PO)`. |
| `EC-SHP-09` | Tạo PO hàng loạt trùng SKU đang nằm trong đơn nháp `DRAFT` cùng NCC | Phát hiện tự động & hiển thị cảnh báo trùng `DRAFT` để QL chọn gộp dòng vào đơn nháp (`MERGE_EXISTING_DRAFT`, vẫn kiểm tra tổng SL ≤ tồn NCC) hoặc tách đơn mới, đồng thời tự gắn `linked_po_id` chống lặp đề xuất BS. |

---

## Phần IV. Quản trị, Kiểm toán, Thống kê & Kiến trúc Hoàn chỉnh

### 1. Quản lý Lương & Nhật ký Kiểm toán (Audit Log)

- **Quản lý Lương (`dbo.staff_salaries` & `dbo.salary_audit_logs`):** QL xem và điều chỉnh mức lương cơ bản của nhân sự cấp dưới (`BS, NVCS, LT`) kèm lý do bắt buộc. **Chặn cứng ở Backend không cho QL tự sửa lương chính mình** (`targetUserId !== currentUserId`); lương QL do AD/kế toán quản lý ngoài hệ thống. Bảng `salary_audit_logs` khóa chỉ thêm bằng Trigger `trg_salary_audit_logs_append_only`.
- **Nhật ký Kiểm toán toàn hệ thống (`dbo.system_audit_logs` — Append-only):** Khóa sửa/xóa bằng Trigger `trg_system_audit_logs_append_only`, ghi đầy đủ `Ai làm · Vai trò · Thời điểm (UTC+7) · Trước → Sau · Lý do` cho **5 nhóm nghiệp vụ**:

| Nhóm Audit Log | Các thao tác bắt buộc ghi nhận |
| --- | --- |
| **`PROFILE` (Hồ sơ & Khách hàng)** | Tạo/nâng cấp khách vãng lai (LT); tạo thú cưng; cập nhật & khóa 4 trường y tế, xác nhận ghi chú KH (BS); ẩn thú cưng (KH) & khôi phục có lý do (QL); ghi chú nội bộ (QL → LT); khóa/mở tài khoản Web (AD); khóa/mở quyền trả sau & reset `violation_reset_at`. |
| **`BOOKING_POS` (Đặt lịch & Quầy Lễ tân)** | Đặt/hủy/đổi lịch; Check-in & Cân thực tế; Dời 30p; đánh dấu & hoàn tác Không đến; điều chỉnh giá theo cân; thu tiền dịch vụ & đơn thuốc theo ca; thu bù cân / hoàn chênh lệch (`Chờ thu tiền`); xuất hóa đơn; phát hành & hoàn lượt voucher. |
| **`CLINICAL_CARE` (Lâm sàng & Chăm sóc)** | Cập nhật tiến độ & hoàn thành bàn giao ca chăm sóc; lập bệnh án SOAP & phát hành đơn thuốc điện tử; báo cáo đánh giá vi phạm. |
| **`WAREHOUSE_SHOP_PO` (Kho, Shop & PO)** | Vòng đời PO 5 mốc (gửi, NCC xác nhận/từ chối, giao từng đợt, nhận tại kho, kiểm đếm đạt/lỗi/thiếu); xuất dùng thuốc BS (`stock_movements`); duyệt 3 loại đề xuất kho; đóng gói/hủy/đổi trả đơn Shop; chỉnh giá gốc & điều chỉnh tồn kho. |
| **`HR_ADMIN` (Nhân sự, Lương & Quản trị)** | Gửi/hủy/duyệt/từ chối đơn nghỉ (`ROTATIONAL/SICK/UNPAID`); tạo nghỉ đột xuất & điều phối PA1/PA2; sửa lương cấp dưới; AD thay đổi bảng giá & ảnh dịch vụ, 28 tham số hệ thống, cấu hình phòng khám & tài khoản/phân quyền 7 role. |

---

### 2. Thống kê Tài chính, Voucher, Dashboard Điều hành & Cài đặt Hệ thống

#### 2.1. Thống kê & Doanh thu Dòng tiền (`/manager/finance` ↔ `/admin/finance`)

Chỉ **QL** và **AD (chỉ xem)** truy cập, dùng chung bộ lọc kỳ thời gian (`7 ngày · 30 ngày · Tháng này · Tùy chọn` theo `UTC+7`) với **4 Tab**:
1. **Tổng quan dòng tiền:** 4 thẻ KPI thực thu (`Tổng thực thu · Doanh thu Dịch vụ · Doanh thu Shop · Chi nhập kho & Hoàn tiền → Dòng tiền ròng`), biểu đồ xu hướng 3 nguồn (`Dịch vụ Online · Dịch vụ Quầy LT · Shop`) và cơ cấu doanh thu 3 mảng (*Thú y & Lâm sàng · Chăm sóc & Spa · Bán lẻ Cửa hàng*).
2. **Chi tiết giao dịch:** Lọc theo loại thu/chi, trạng thái thanh toán & 3 phương thức chuẩn (`PayOS`, `Chuyển khoản`, `Tiền mặt / COD`); xuất **CSV UTF-8 BOM** và **PDF bản in A4**.
3. **Hiệu suất Dịch vụ & Chuyên viên:** Thống kê lượt thực hiện & thực thu theo nhóm dịch vụ và theo từng BS/NVCS *(chỉ phục vụ điều phối vận hành, không dùng để tự tính lương)*.
4. **Bán chạy & Gợi ý nhập kho:** Top sản phẩm bán chạy (loại trừ đơn hủy/đổi trả) và danh sách gợi ý nhập kho theo công thức Module 6.4 (nút 1 chạm `Tạo đơn nhập` chỉ hiển thị với QL).

- **Quy tắc hạch toán thực thu chặt chẽ:**
  - *Dịch vụ:* Chỉ cộng KPI thực thu khi đã `PAID`, hóa đơn quầy LT, phí giữ `30%` hủy `< 3h` (đồng thời hạch toán dòng hoàn `70%`), và phí giữ `100%` trả trước `NO_SHOW`; luôn ưu tiên giá sau cân thực tế (`adjusted_price`); ca `COMPLETED` nhưng `UNPAID` gắn nhãn **`Chờ thu quầy`** và không cộng khống doanh thu.
  - *Shop:* Chỉ cộng KPI thực thu với đơn trả trước Online (`PayOS` / `Chuyển khoản`) hoặc đơn `COD` đã `DELIVERED` / `RECEIVED`; đơn `COD` đang giao gắn nhãn **`Chờ thu COD`**; đơn hủy (trả trước) và đổi trả ghi dòng hoàn tiền.
  - *Chi nhập kho:* Tính trên `SL đạt chuẩn thực nhận × Đơn giá nhập` của PO đã nhập (`STOCKED / PARTIALLY_STOCKED / CLOSED_SHORT`), loại trừ hàng lỗi `DEFECTIVE_RETURN` và đơn chưa nhận.

#### 2.2. Quản lý Mã Giảm Giá & Voucher (`/manager/vouchers` ↔ `/admin/vouchers`)

- **3 phạm vi chuẩn (`dbo.vouchers`):** `SHOP` *(Chỉ Cửa hàng)*, `SERVICE` *(Chỉ Dịch vụ Khám & Spa)*, `ALL` *(Toàn hệ thống)*. **KH** tự áp mã Online; **LT** được áp hộ mã (`SERVICE / ALL`) theo SĐT khách tại quầy Lễ tân; chặn nội bộ tự áp mã mua cá nhân; **QL** toàn quyền quản trị; **AD** xem chỉ đọc kèm Audit Log & Xuất CSV.
- **Voucher đền bù Nghỉ đột xuất 15% (PA2):** Khi QL duyệt PA2, hệ thống tự phát hành mã thật (`is_emergency_comp = 1`, giảm `15%`, không trần, `min_order_value = 0`, phạm vi `ALL`, `usage_limit = 1`, HSD `30 ngày` UTC+7), **khóa đích danh theo SĐT khách** (`target_customer_phone`) và gắn `source_appointment_id`. Khách khác không thấy và bị chặn nếu nhập tay.
- **Khóa toàn vẹn & Hoàn lượt tự động (`REVERT`, idempotent):** Với mã đã có lượt dùng (`used_count > 0`), khóa cứng `code`, loại/mức giảm, trần giảm, phạm vi; chỉ cho gia hạn ngày kết thúc, tăng giới hạn lượt `≥ used_count` và sửa mô tả. Tự động hoàn lượt khi đơn Shop hủy trước giao/đổi trả hoặc lịch hẹn hủy miễn phí `≥ 3h` / `HOLD_EXPIRED` / hủy do phòng khám; **không hoàn lượt** khi hủy sát giờ `< 3h` hoặc `NO_SHOW`.

#### 2.3. Hệ thống Dashboard Điều hành & Quản trị (`/manager` ↔ `/admin`)

- **`/manager` (Trung tâm Điều hành Vận hành):**
  - 4 KPI đầu trang: *Thực thu kỳ*, *Lịch hẹn & Điều phối (`Cần điều phối 24h`, `Chờ thu quầy`)*, *Nhân sự trực hôm nay (`X/6`) & Đơn nghỉ chờ duyệt*, *Shop & SKU gợi ý nhập*.
  - Khối **Trung tâm Điều phối & Việc Cần Xử Lý Ngay** (gồm cảnh báo `0 BS trực / Trống quầy LT` tự tắt vào Chủ Nhật, ca `Cần điều phối`, đơn nghỉ chờ duyệt, đơn Shop/Đổi trả/Đề xuất BS, SKU sắp hết hàng, bé quá hạn tiêm), khối **Top Dịch vụ & Bán chạy**, **Trực ca Hôm nay** và **Timeline Lịch hẹn Hôm nay** (chỉ xem/điều phối, không có nút Check-in/Thu tiền của LT).
- **`/admin` (Quản trị Hệ sinh thái & Kiểm toán — `Admin · Chỉ xem` vận hành):**
  - 4 KPI đầu trang: *Tài khoản 7 phân quyền (`active / locked`)*, *Thực thu toàn hệ thống*, *Lịch hẹn & Vi phạm 90 ngày*, *Audit Log & Sự vụ hệ thống*.
  - Khối **Phân bổ Tài khoản 7 Role**, **4 Sự vụ Hệ thống Chỉ xem**, biểu đồ xu hướng & cơ cấu doanh thu, và **Drawer Nhật ký Audit Log Toàn Hệ thống** hỗ trợ xuất CSV UTF-8 BOM chống CSV Formula Injection.
- **Thanh tìm kiếm nhanh toàn cục (`Ctrl+K`) & Hệ thống Chuông Thông báo Realtime (`dbo.system_notifications`):**
  - *Tìm kiếm `Ctrl+K`:* Tra cứu trực tiếp theo mã `DL- / ORD- / PO- / Voucher`, SĐT 10 số chuẩn hóa (`+84`/dấu cách), thú cưng 4 loài & đội ngũ nhân sự; đường dẫn trên cổng Admin luôn tự ánh xạ về `/admin/*` chỉ xem.
  - *Chuông Khách hàng (`CustomerNotificationBell`):* Chia 3 tab (**Tất cả · Đơn hàng · Lịch hẹn**), nhận realtime mọi biến động trạng thái đơn hàng (`ORDER_CREATED / PAID / PACKING / SHIPPING / RECEIVED`) & lịch hẹn (`BOOKING_CREATED / PAID_CONFIRMED / CHECKED_IN / IN_PROGRESS / COMPLETED / HOLD_EXPIRED / APPOINTMENT_REFUND_COMPLETED`) kèm deep-link mở thẳng tới chi tiết đơn/lịch/hồ sơ bé.
  - *Chuông Chuyên môn (`BS / NVCS`) & Vận hành (`LT / QL / AD` dùng chung `useOperationalNotifications`):* Thông báo xin nghỉ, duyệt/từ chối nghỉ, thêm/xóa ca & điều phối đều **ghi rõ họ tên và vai trò nhân sự**.

#### 2.4. Quản lý Người dùng (`/admin/users`) & Cài đặt Hệ thống (`/admin/settings`)

- **Quản lý Tài khoản & Phân quyền (`/admin/users` — Độc quyền Admin):**
  - Quản trị tập trung toàn bộ tài khoản 7 vai trò (`KH, BS, NVCS, LT, QL, AD, SUP`). Cấp mới nhân sự nội bộ (`BS, NVCS, LT, QL`) tự khởi tạo hồ sơ nhân sự, lịch Full-time chuẩn `T2–T7` và mức lương khởi điểm; riêng **Bác sĩ** bắt buộc nhập **Số CCHN** và xác nhận đã kiểm tra văn bằng thủ công ngoài hệ thống. Cấp mới `SUP` tự đồng bộ hồ sơ Nhà cung cấp sang kho/PO.
  - **Guard bảo vệ 2 lớp (FE + BE):** Cấm tự khóa/tự đổi vai trò chính mình; cấm khóa/hạ quyền Admin hoạt động cuối cùng; cấm leo thang trực tiếp `KH / SUP → AD / BS`; cấm khóa/đổi vai trò `BS / NVCS` đang có lịch hẹn hiệu lực (`CONFIRMED / CHECKED_IN / IN_PROGRESS`) và `SUP` đang có PO mở (`SENT → PARTIALLY_STOCKED`). Mọi thao tác Khóa/Mở/Đổi vai trò/Đặt lại mật khẩu bắt buộc lý do `≥ 5 ký tự`; mật khẩu đặt lại được hash `bcrypt` và tuyệt đối không xuất plaintext trong Audit Log hay CSV.
- **Cài đặt Hệ thống, Bảng giá & Thanh toán (`/admin/settings` — Độc quyền Admin):**
  - **Tab 1 — Bảng giá & Dịch vụ:** CRUD dịch vụ 2 nhóm chuẩn kèm ảnh cover `16:9` (`dbo.services.thumbnail_url`, đồng bộ Trang chủ, `/dich-vu` và `/dich-vu/[slug]`), ma trận `4 loài × hạng cân sinh học` đơn điệu không giảm (sàn `≥ 50.000₫`), chỉnh giá hàng loạt theo `%` (`-50%` đến `+100%`, làm tròn `10.000₫`, bảo toàn giá chụp đơn cũ), nhân bản dịch vụ, cấu hình hình thức thanh toán theo kênh; chặn xóa vật lý dịch vụ từng phát sinh lịch hẹn (chuyển `Tạm ngưng`) và giữ tối thiểu `1` dịch vụ đang mở.
  - **Tab 2 — Chính sách Vận hành (28 tham số `dbo.system_settings`):** Quản lý đủ 28 key chia 5 nhóm (gồm nhóm *Kho & Gợi ý nhập hàng* gồm 4 tham số mặc định: kỳ tính tiêu thụ, ngày dự trữ, tồn sàn Thuốc/Vắc-xin & tồn sàn Hàng lẻ), khóa cứng Chủ Nhật nghỉ cố định, kiểm tra xung đột lịch hẹn tương lai khi thay đổi giờ làm việc/nghỉ trưa, mô phỏng trực tiếp bảng hậu quả hủy lịch và hỗ trợ khôi phục mặc định chuẩn.
  - **Tab 3 — Thanh toán & PayOS:** Quản lý 3 phương thức chuẩn (`PayOS`, `Chuyển khoản`, `Tiền mặt / COD`), chặn tắt đồng thời cả 2 kênh Online trả trước, đồng bộ thông tin tài khoản nhận chuyển khoản, giám sát kết nối PayOS (chỉ hiển thị thông tin đã che mask, không bao giờ lộ API Key / Checksum trên trình duyệt) và nút **`Kiểm tra kết nối PayOS & Checksum`** gọi thật `POST /api/v1/admin/settings/payos-health` (xác thực API PayOS + Checksum Key & SQL Server).
  - **Tab 4 — Thông tin Phòng khám & Liên hệ:** Đồng bộ realtime tên trung tâm, hotline 10 số, email, địa chỉ cùng giờ mở cửa & nghỉ trưa dẫn xuất tự động từ Tab Chính sách ra toàn bộ Trang chủ, Footer, Đặt lịch, Shop và Trợ lý AI.

---

### 3. Kiến trúc Tích hợp Hoàn chỉnh & Hạn chế Đã biết

#### 3.1. Kiến trúc Fullstack & Các Phân hệ Tích hợp Thực tế

| Tầng / Phân hệ | Công nghệ & Đặc tả triển khai thực tế |
| --- | --- |
| **Frontend** | `Next.js 16 (App Router)` + `React 19` + `TypeScript` + `Tailwind CSS` + `TanStack Query`. Gọi toàn bộ API qua Next.js Same-Origin Proxy (`/api/v1/*`) kèm `credentials: "include"`. Hỗ trợ đầy đủ 4 trạng thái UI (`Loading / Empty / Error + Retry / Success`), **phân trang bảng tối đa 5 dòng/trang**, và đã **loại bỏ hoàn toàn dữ liệu giả (mock seeds) & `localStorage` nghiệp vụ** (chỉ giữ preference UI an toàn như `lang`, `theme`). |
| **Backend API** | `Node.js (ESM)` + `Express` + `TypeORM` + `Joi Validation` tại `/api/v1/*` (gồm đầy đủ các nhóm route: Auth, Users, Services, Weight Tiers, Pets, Bookings, Payments, Vouchers, Shop Products/Cart/Orders/Returns/Reviews, Receptionist Counter, Doctor Clinical, Care Staff, Manager Operations, Admin Governance, Supplier Portal, Notifications, Settings, Holidays, AI Assistant). |
| **Cơ sở dữ liệu** | **SQL Server 2022 (`AnimoraDB`, Collation `Vietnamese_100_CI_AS`)** khởi tạo bằng duy nhất 1 file [Animora.sql](./backend/database/Animora.sql) (tự `DROP`/`CREATE`, 57 bảng theo 8 tầng DAG, 6 Views báo cáo/gợi ý nhập kho, 6 Triggers bảo vệ toàn vẹn & append-only, Master Seed 28 tham số & bộ dữ liệu khởi tạo chuẩn cho đủ 7 vai trò; DB sẵn có nâng cấp bằng `migrations/2026_12_sync_v2_1_idempotent.sql` & `2026_12_unique_media_assets.sql`). |
| **Xác thực & Bảo mật** | **100% HttpOnly Cookie JWT** (Access Token + Refresh Token với cơ chế tự động gia hạn `410 Gone` dùng Singleton Lock chống race condition) kết hợp **Google OAuth 2.0 (Google Identity Services)** xác thực Google ID Token tại Backend. Mật khẩu mã hóa `bcryptjs` (10 rounds). |
| **Thanh toán PayOS** | Tích hợp cổng **PayOS** (`POST /api/v1/payments/payos/create-payment-link`, `GET /api/v1/payments/payos/:orderCode`, `POST /api/v1/payments/payos/webhook`) có xác thực chữ ký điện tử Webhook, tự động xác nhận đơn & cập nhật `payment_status = PAID` cho cả Đặt lịch Online và Đơn hàng Shop. |
| **Trợ lý AI Tư vấn** | Tích hợp **Gemini / Vertex AI** tại `/api/v1/ai`: endpoint `POST /api/v1/ai/chat` mở cho cả **Khách vãng lai (`Guest`)** & **Khách hàng (`KH`)** (`optionalVerifyToken`, rate-limit); hội thoại lưu lịch sử (`/conversations`) & nạp ngữ cảnh riêng (thú cưng theo tab `Hỏi cho`, lịch sử khám/đặt lịch) qua `AiCustomerContextService` (ABAC); lớp `ai-guardrail.js` khóa phạm vi 4 loài, đối chiếu bảng giá `price_tiers_summary` & Top 100 sản phẩm Shop; sinh **thẻ CTA deep-link động** (`/dat-lich?service=<slug>`, `/cua-hang/[slug]`, tự tái tạo lại khi mở lịch sử) trên UI **Hybrid Dialog** (`@/components/ui/dialog`) hỗ trợ phóng to/thu nhỏ; giữ chế độ chỉ đọc (không tự ghi/sửa dữ liệu nghiệp vụ). |

#### 3.2. Hạn chế Đã biết (Known Limitations)

| Hạng mục | Mô tả giới hạn phạm vi hiện tại |
| --- | --- |
| **Phạm vi loài & kỹ năng NVCS** | Hệ thống phục vụ cố định 4 loài (`Chó, Mèo, Chuột, Thỏ`); mọi Nhân viên chăm sóc thực hiện chung toàn bộ dịch vụ chăm sóc/spa (chưa phân ma trận kỹ năng riêng từng NVCS). |
| **Thuật toán tự gán nhân sự** | Áp dụng chiến lược tham lam theo từng dòng dịch vụ (*ít ca nhất trong ngày, hòa theo mã NV*), tối ưu tốc độ phản hồi thời gian thực nhưng có thể chưa tối ưu hóa tổ hợp toàn cục cho cả ngày. |
| **Định danh bộ đếm Violation** | Bộ đếm vi phạm Trả sau 90 ngày gắn theo hồ sơ khách hàng/SĐT; trường hợp khách cố tình đổi SĐT mới hoàn toàn để tạo tài khoản khác chưa kiểm soát ở tầng định danh CCCD. |
| **Kho, Tài chính & Nhân sự mở rộng** | Chưa bao gồm quản lý hạn sử dụng theo từng lô thuốc (Batch/Expiry), đối soát công nợ định kỳ với Nhà cung cấp, gửi email/SMS tự động cho NCC và công thức tự tính bảng lương cuối tháng (hệ thống cung cấp dữ liệu ngày nghỉ, cờ vượt quỹ và số ca tham khảo xuất CSV cho kế toán). |
| **Xác thực nâng cấp khách vãng lai** | Việc nâng cấp hồ sơ khách vãng lai lên Tài khoản Web được thực hiện trực tiếp bởi Lễ tân tại quầy (khách tự đặt mật khẩu hoặc đặt lại mật khẩu), chưa tích hợp cổng SMS Brandname trả phí để gửi OTP thực tế. |
