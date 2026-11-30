# Animora – Tài liệu Nghiệp vụ Tổng thể (v1.5 by Thùy)

> **Thông tin phiên bản:** `v1.5 by Thùy` · Cập nhật: `27/11/2026` *(đồng bộ Module 1 Hồ sơ Thú cưng & Sổ Sức Khỏe 6 role, Module 6 Kho hàng, Shop & Cổng Nhà cung cấp, Module Tài chính & Thống kê 4 tab, Module Voucher 3 phạm vi & PA2 15%, Hệ thống Dashboard Điều hành & Quản trị `/manager` ↔ `/admin` + `Ctrl+K` live và cổng thanh toán PayOS)* · Kế thừa từ bản gốc `v1.4` (`@Toàn`, `19/11/2026`) và `ver1.4.1 by Thùy`.
> **Hiệu lực:** Bản này **thay thế hoàn toàn `v1.3` và `v1.4`** ở mọi điểm mâu thuẫn, đã giải quyết đầy đủ 100% điểm Review nghiệp vụ và đồng bộ phân quyền cho cả 7 vai trò (`KH`, `BS`, `NVCS`, `LT`, `QL`, `AD`, `SUP`).

---

## Bảng tra nhanh "Con số vàng" (Quick Reference)

| Thông số nghiệp vụ | Giá trị chốt ở v1.5 | Ghi chú áp dụng |
| --- | --- | --- |
| **Giờ làm việc** | `T2–T7`, `08:00–17:00` | Chủ Nhật nghỉ cố định; không tăng ca, không đổi ca |
| **Giờ nghỉ trưa** | `12:00–13:00` | Khóa slot cố định, gắn nhãn `"Nghỉ trưa"` |
| **Phạm vi loài** | `4 loài`: Chó, Mèo, Chuột, Thỏ | Loài khác không tạo hồ sơ và không đặt lịch |
| **Đặt trước Online tối thiểu** | `≥ 3 giờ` | Kênh tại quầy (LT) không bị giới hạn 3 giờ |
| **Giữ chỗ thanh toán Online** | `10 phút` | Chỉ áp dụng cho đơn Online trả trước; hết hạn tự nhả |
| **Phụ phí chọn đích danh** | `+10%` giá dòng dịch vụ | Áp dụng cho cả BS & NVCS (`is_preferred_staff = true`) |
| **Mốc phạt hủy lịch** | `< 3 giờ` trước giờ hẹn | Trả trước giữ `30%` (hoàn `70%`); Trả sau `0đ + 1 violation` |
| **Ân hạn Check-in** | `15 phút` sau giờ hẹn | Quá 15p chưa Check-in & chưa Dời → tự chuyển `Không đến` |
| **Dời trễ tại quầy** | `+30 phút`, tối đa `1 lần/đơn` | Trong thời gian ân hạn; cấm tràn `12:00–13:00` hoặc quá `17:00` |
| **Khóa quyền Trả sau** | `2 violation` / cửa sổ `90 ngày` | Đếm vi phạm sau `MAX(now - 90 ngày, violation_reset_at)` |
| **Mở khóa quyền Trả sau** | `2 ca trả trước` đã `paid` | Sau mốc bị khóa → ghi `violation_reset_at`, reset đếm về `0` |
| **Quỹ nghỉ phép tháng** | `4 ngày/tháng` (nguyên ngày) | BS/NVCS gửi trước `≥ 2 ngày`; LT chọn ngày tương lai (từ ngày mai) & tự viết lý do; chặn Chủ Nhật |
| **Bồi thường Nghỉ đột xuất** | Giảm `15%` hoặc Voucher `15%` | Đích danh PA1: hủy/hoàn `+10%` & giảm thêm `15%` |

---

## Mục lục

- [Phần I. Phạm vi & Thay đổi so với v1.3](#phần-i-phạm-vi--thay-đổi-so-với-v13)
- [Phần II. Bản đồ 7 Role & Ma trận Phân quyền (RBAC)](#phần-ii-bản-đồ-7-role--ma-trận-phân-quyền-rbac)
- [Phần III. Nghiệp vụ cốt lõi theo 6 Module](#phần-iii-nghiệp-vụ-cốt-lõi-theo-6-module)
  - [Module 1. Hồ sơ thú cưng & Khóa dữ liệu y tế](#module-1-hồ-sơ-thú-cưng--khóa-dữ-liệu-y-tế)
  - [Module 2. Đặt lịch, Giá, Thanh toán & Thực hiện dịch vụ](#module-2-đặt-lịch-giá-thanh-toán--thực-hiện-dịch-vụ)
  - [Module 3. Hủy lịch, Ân hạn 15 phút, Dời 30 phút, Không đến & Violation](#module-3-hủy-lịch-ân-hạn-15-phút-dời-30-phút-không-đến--violation)
  - [Module 4. Vận hành quầy Lễ tân (POS) & Điều chỉnh giá theo cân](#module-4-vận-hành-quầy-lễ-tân-pos--điều-chỉnh-giá-theo-cân)
  - [Module 5. Lịch làm việc, Nghỉ phép & Nghỉ đột xuất](#module-5-lịch-làm-việc-nghỉ-phép--nghỉ-đột-xuất)
  - [Module 6. Kho thuốc chung, Shop & Nhập hàng Nhà cung cấp](#module-6-kho-thuốc-chung-shop--nhập-hàng-nhà-cung-cấp)
- [Phần IV. Quản trị, Audit Log, Thống kê & Kế hoạch triển khai](#phần-iv-quản-trị-audit-log-thống-kê--kế-hoạch-triển-khai)
  - [1. Quản lý lương & Audit Log](#1-quản-lý-lương--audit-log)
  - [2. Thống kê (Dashboard 3 màn cốt lõi)](#2-thống-kê-dashboard-3-màn-cốt-lõi)
  - [3. Tiến độ thực tế 22/11, Checklist Backend/DB & Câu hỏi chốt Mentor](#3-tiến-độ-thực-tế-2211-checklist-backenddb--câu-hỏi-chốt-mentor)

---

## Phần I. Phạm vi & Thay đổi so với v1.3

### 1.1. Ranh giới phạm vi v1.5

| Trong phạm vi (Làm trong v1.5) | Ngoài phạm vi (Ghi rõ cho Mentor — Chưa làm lần này) |
| --- | --- |
| • Khám & chăm sóc sức khỏe thú y (SOAP + Đơn thuốc điện tử) | • Nhận nuôi và vai trò Trạm cứu hộ (TCH) |
| • Dịch vụ chăm sóc (tắm, cắt tỉa, spa thảo mộc, vệ sinh) | • Lưu trú qua đêm (24/7) |
| • Shop trực tuyến (thức ăn, đồ uống, phụ kiện, thuốc kê đơn) | • Mã vi mạch (microchip) của thú cưng |
| • Thanh toán Shop (`COD`/`Banking`), giao qua đơn vị vận chuyển bên ngoài hoặc nhận tại quầy | • Role Shipper giao hàng riêng (QL cập nhật trạng thái đơn thủ công) |
| • Kho thuốc chung, lịch sử kho, đơn nhập hàng & cổng Nhà cung cấp | • Hộp thuốc / kệ riêng từng bác sĩ và cơ chế chia đều khi nhập hàng |
| • Vận hành quầy Lễ tân (POS đặt lịch, check-in, cân thực tế, thu dịch vụ & đơn thuốc theo ca) | • POS bán lẻ thức ăn/phụ kiện Shop tại quầy Lễ tân |
| • Nghỉ phép thường & Nghỉ đột xuất cho nhân sự Full-time | • Nhân viên Part-time, đổi ca, tăng ca; luồng nghỉ phép web cho QL/AD |
| • AI Chat tư vấn hỏi-đáp cơ bản (chỉ đọc, từ `ai.service.js` sẵn có) | • Combo dịch vụ giá riêng (chỉ cộng dịch vụ, áp voucher nếu có) |
| • Quản lý lương cơ bản (xem/sửa có log) & 3 màn Dashboard cốt lõi | • Tự tính lương (kế toán làm ngoài hệ thống); duyệt bằng cấp BS trên hệ thống (AD/QL xác minh thủ công trước khi cấp tài khoản) |
| • Phục vụ **4 loài:** Chó, Mèo, Chuột, Thỏ | • Các loài khác ngoài 4 loài trên |

### 1.2. Bảng tóm tắt nâng cấp từ v1.3 → v1.5

| # | Chủ đề | v1.3 | v1.5 |
| --- | --- | --- | --- |
| 1 | Vai trò (Role) | 7 role có Trạm cứu hộ | 7 role: bỏ TCH, thêm Lễ tân (`LT`) |
| 2 | Hủy & đổi lịch | Không giới hạn, không phí | Đặt online tối thiểu `3h`; hủy `< 3h` và `Không đến` có phí/violation |
| 3 | Hồ sơ khách vãng lai | Chưa có | LT tạo hồ sơ bằng SĐT + tên (không đăng nhập); tạo tài khoản Web khi khách cần |
| 4 | Giá dịch vụ | Một giá cố định | Theo loài; dịch vụ có cờ theo hạng cân; chọn đích danh cộng `+10%` |
| 5 | Cân nặng | KH tự nhập | KH khai ban đầu → BS cập nhật & khóa y tế; dịch vụ chăm sóc theo cân cho LT nhập cân thực tế tại quầy |
| 6 | Lương | Tự tính theo ca | QL xem/sửa lương cấp dưới (`BS, NVCS, LT`) có log; **chặn tự sửa lương mình**; bỏ tự tính |
| 7 | Kho thuốc | Hộp thuốc từng BS | 1 **Kho chung** (PO cộng thẳng, xuất dùng ghi mã BS); tách `Trả hàng lỗi` khỏi tồn bán |
| 8 | Nghỉ đột xuất | Chưa có | Quy trình riêng, trừ quỹ 4 ngày/tháng (hết quỹ vẫn tạo & gắn cờ nghỉ không lương) |
| 9 | Nghỉ phép Lễ tân | Chưa có | Luồng gọn nhẹ (4 ngày/tháng, không khóa slot khách, báo trống quầy cho QL) |
| 10 | Nhân sự NVCS | Part-time, đổi ca, lưu trú, bảng kỹ năng | Chỉ Full-time (`T2–T7`), làm mọi dịch vụ chăm sóc; chỉ xem hồ sơ & lưu ý y khoa BS |
| 11 | Nhân sự BS | Tạo/xóa thú cưng, tự dời lịch, kệ thuốc riêng | Chỉ Full-time (`T2–T7`), không tạo/xóa thú cưng, không tự dời lịch; khám 2 bước SOAP → Kê đơn |

---

## Phần II. Bản đồ 7 Role & Ma trận Phân quyền (RBAC)

> [!IMPORTANT]
> **Nguyên tắc bảo mật & truy vết:** Mỗi người dùng sử dụng **1 tài khoản riêng** (LT không bao giờ đăng nhập tài khoản khách). Mọi quyền hạn bắt buộc kiểm tra ở **Backend**, không chỉ ẩn nút trên giao diện.

### 2.1. Mô tả 7 vai trò

| Role | Đối tượng | Trách nhiệm chính |
| --- | --- | --- |
| **KH** | Khách nuôi thú cưng | Tạo/ẩn thú cưng, đặt/hủy/đổi lịch, thanh toán, mua Shop, xem sổ sức khỏe |
| **BS** | Bác sĩ thú y | Khám lâm sàng (SOAP), kê đơn điện tử, làm chủ & khóa 4 trường y tế thú cưng, ghi xuất dùng thuốc |
| **NVCS** | Nhân viên chăm sóc | Thực hiện mọi dịch vụ chăm sóc (tiến trình 4 bước), xem hồ sơ & lưu ý y khoa từ BS, xin nghỉ phép |
| **LT** | Lễ tân | Tiếp nhận khách vãng lai, đặt/hủy/đổi lịch quầy, check-in, dời 30p, hoàn tác không đến, nhập cân tại quầy, thu tiền dịch vụ & đơn thuốc theo ca, xuất hóa đơn, xin nghỉ phép gọn nhẹ |
| **QL** | Quản lý | Điều phối nhân sự, duyệt nghỉ phép & tạo nghỉ đột xuất, khôi phục thú cưng đã ẩn, Shop/kho/đơn nhập, sửa lương cấp dưới, xem thống kê |
| **AD** | Admin | Quản lý tài khoản, phân quyền, cấu hình hệ thống & bảng giá dịch vụ, xem dữ liệu & Audit Log |
| **SUP** | Nhà cung cấp | Xem/xác nhận hoặc từ chối (kèm lý do) đơn nhập của mình, cập nhật trạng thái `"Đang giao"` (kể cả đợt giao bù), quản lý danh mục hàng hóa, số lượng sẵn có & giá nhập cung ứng riêng |

### 2.2. Ma trận Phân quyền tổng hợp (RBAC)

*(Ký hiệu: `✅` Được phép · `👁️` Chỉ xem · `⚠️` Có điều kiện / giới hạn · `❌` Không được phép)*

| Nhóm | Chức năng | KH | BS | NVCS | LT | QL | AD | SUP |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Thú cưng** | Tạo hồ sơ thú cưng | ✅ | ❌ | ❌ | ⚠️ *(vãng lai)* | ❌ | ❌ | ❌ |
| **Thú cưng** | Xem hồ sơ thú cưng | ⚠️ *(của mình)* | ✅ | 👁️ | ✅ | 👁️ | 👁️ | ❌ |
| **Thú cưng** | Cập nhật 4 trường y tế *(cân, dị ứng, hành vi, triệt sản)* | ⚠️ *(khai ban đầu)* | ✅ *(rồi khóa)* | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Thú cưng** | Nhập cân thực tế tại quầy tính giá dịch vụ | ❌ | ✅ *(qua SOAP)* | ❌ | ✅ *(trên lịch hẹn)* | ❌ | ❌ | ❌ |
| **Thú cưng** | Ẩn thú cưng / Khôi phục thú cưng đã ẩn | ✅ *(Ẩn)* | ❌ | ❌ | ❌ | ✅ *(Khôi phục)* | 👁️ *(Log)* | ❌ |
| **Lịch hẹn** | Đặt lịch hẹn | ✅ | ❌ | ❌ | ✅ *(giúp khách)* | ❌ | ❌ | ❌ |
| **Lịch hẹn** | Hủy / Đổi lịch hẹn | ⚠️ *(của mình)* | ❌ | ❌ | ✅ *(tại quầy)* | ⚠️ *(đổi NV đột xuất)* | ❌ | ❌ |
| **Quầy** | Check-in, Dời 30p, Hoàn tác không đến | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Quầy** | Thu tiền dịch vụ & đơn thuốc theo ca, hoàn/bù, xuất hóa đơn | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Thực hiện** | Cập nhật tiến độ dịch vụ (`Chờ → Đang làm → Xong`) | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Dịch vụ** | Cấu hình bảng giá & danh mục dịch vụ (`4 loài × hạng cân`) | 👁️ | 👁️ | 👁️ | 👁️ | 👁️ *(chỉ xem tại `/manager/bookings`)* | ✅ *(`/admin/settings`)* | ❌ |
| **Y khoa** | Sổ sức khỏe & Kê đơn thuốc điện tử | 👁️ | ✅ | ❌ | 👁️ *(đơn thuốc thu tiền)* | 👁️ | 👁️ | ❌ |
| **Kho/Shop** | Mua hàng Shop / Quản lý Shop, kho, đơn nhập hàng | ✅ *(Mua)* | 👁️ *(Tồn thuốc)* | ❌ | ⚠️ *(chỉ thu đơn thuốc ca)* | ✅ *(Nhận & Nhập kho)* | 👁️ | ⚠️ *(Đơn & danh mục riêng, Đang giao)* |
| **Voucher** | Quản lý & Áp dụng mã giảm giá / Voucher PA2 15% | ✅ *(Áp dụng)* | ❌ | ❌ | ⚠️ *(Áp hộ KH tại POS)* | ✅ *(Tạo/Sửa/Bật-Tắt)* | 👁️ *(Kèm Audit Log)* | ❌ |
| **Nhân sự** | Nghỉ phép thường & Nghỉ đột xuất | ❌ | ✅ *(Xin)* | ✅ *(Xin)* | ✅ *(Xin gọn nhẹ)* | ✅ *(Duyệt & Tạo đột xuất)* | ❌ | ❌ |
| **Quản trị** | Sửa lương nhân sự | ❌ | ❌ | ❌ | ❌ | ⚠️ *(BS/NVCS/LT, cấm sửa mình)* | ❌ | ❌ |
| **Quản trị** | Dashboard thống kê | ❌ | ❌ | ❌ | ❌ | ✅ | 👁️ | ❌ |
| **Hệ thống** | Quản lý tài khoản & phân quyền | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |

### 2.3. Ranh giới quyền trọng yếu giữa các Role vận hành

| Vai trò | Được phép làm | Tuyệt đối KHÔNG làm |
| --- | --- | --- |
| **LT vs. QL** | **LT** độc quyền thao tác quầy: Check-in, Dời 30p, Hoàn tác không đến, Nhập cân đo tại quầy (không ghi đè khóa y tế BS), Thu tiền dịch vụ & đơn thuốc gắn lịch hẹn, Hoàn/bù thủ công, Xuất hóa đơn.<br>**QL** chỉ xem lịch hẹn & bảng giá/dịch vụ (không thêm/sửa/xóa/bật-tắt dịch vụ; cấu hình bảng giá & dịch vụ thuộc **AD** tại `/admin/settings`), điều phối đổi nhân sự khi nghỉ đột xuất, duyệt nghỉ phép, quản lý Shop/Kho/PO, khôi phục thú cưng, sửa lương cấp dưới. | **LT** không kê đơn/sửa sổ sức khỏe, không bán lẻ phụ kiện Shop, không quản lý kho, không xem dashboard, không duyệt nghỉ, không ghi đè quy tắc đặt lịch, không gỡ khóa trả sau, không khôi phục thú cưng, không xóa dữ liệu.<br>**QL** không Check-in/thu tiền thay LT, không thêm/sửa/xóa/bật-tắt bảng giá & danh mục dịch vụ, không tự sửa lương của chính mình, không gửi đơn nghỉ phép qua web. |
| **BS vs. NVCS** | **BS** làm chủ 4 trường y tế (khóa `medicalLocked = true` + xác nhận `customerNotes` 1-click), khám 2 bước (SOAP → Kê đơn), xem kho thuốc chung & ghi xuất dùng (trừ thẳng kho chung), gửi đề xuất kho lên QL.<br>**NVCS** (Full-time, duy trì `≥ 2` người, thực hiện mọi dịch vụ chăm sóc không phân bảng kỹ năng) cập nhật tiến trình 4 bước, xem hồ sơ thú cưng + khung **"Lưu ý Y khoa từ BS"** + cân/giá tại quầy LT. | **Cả BS & NVCS** đều không tạo mới/xóa/ẩn thú cưng, không thu tiền, không tự ý đổi giờ hẹn hay đơn phương hủy ca của khách (sự cố chỉ dùng **"Báo Quản lý điều phối – Nghỉ đột xuất"**).<br>**NVCS** bị chặn tuyệt đối Sổ sức khỏe, Kê đơn thuốc và Kho thuốc. |

---

## Phần III. Nghiệp vụ cốt lõi theo 6 Module

### Module 1. Hồ sơ thú cưng & Khóa dữ liệu y tế

- **Phạm vi loài & hàm dùng chung:** Chỉ nhận **4 loài** (`Chó`, `Mèo`, `Chuột`, `Thỏ`); loài khác bị chặn tạo hồ sơ và đặt lịch. Toàn hệ thống dùng chung **1 hàm lấy danh sách thú cưng đang hoạt động** để thú cưng đã ẩn không hiện khi đặt lịch. **Bỏ mã vi mạch.**
- **Hồ sơ khách vãng lai:** LT tạo hồ sơ nhanh cho khách vãng lai; cân nặng và dị ứng do LT nhập được gắn nhãn `"do khách khai"`, BS xác thực/cập nhật sau.
- **Thú con lớn nhanh:** Khách đưa đến để BS cân lại (hoặc LT cân tại quầy với dịch vụ chăm sóc); giá tính theo hạng cân mới (xem [Module 4](#module-4-vận-hành-quầy-lễ-tân-pos--điều-chỉnh-giá-theo-cân)).

| Trường dữ liệu | Khởi tạo ban đầu | Chủ sở hữu & Cơ chế khóa | Audit Log |
| --- | --- | --- | --- |
| **4 trường y tế:** `Cân nặng`, `Dị ứng`, `Hành vi đặc biệt` *(vd: sợ máy sấy)*, `Tình trạng triệt sản` | KH nhập khi tạo (hoặc LT nhập giúp khách vãng lai) | **BS** cập nhật (trực tiếp hoặc tự động khi lưu Phiếu khám SOAP) → bật cờ `medicalLocked = true`, khóa không cho KH tự sửa nữa | Ghi đủ: giá trị cũ → mới, người sửa, nguồn cập nhật, thời điểm |
| **Ghi chú bổ sung từ khách (`customerNotes`)** | KH thêm dòng mới có timestamp *(chỉ thêm, không sửa/xóa dòng cũ)* | **BS** bấm xác nhận 1-click để hợp nhất vào trường `Dị ứng` hoặc `Hành vi` chính thức *(chống trùng lặp, gắn tên BS & thời điểm)* | Ghi đầy đủ vào Audit Log |

> [!WARNING]
> **Quy tắc Ẩn thú cưng (Xóa mềm — chỉ KH thực hiện, kèm lý do cá nhân):**
> - Dữ liệu lịch sử, sổ sức khỏe và thống kê được **giữ nguyên**; chỉ ẩn khỏi danh sách của KH. **QL** có quyền khôi phục khi cần (có Audit Log).
> - **Chặn cứng ẩn** nếu bé đang có lịch hẹn ở trạng thái `Đã đến` hoặc `Đang làm`, hoặc còn hóa đơn dịch vụ chưa thu tiền.
> - Với lịch hẹn sắp tới (`Giữ chỗ` / `Đã xác nhận`), ẩn thú cưng được tính như **khách chủ động hủy lịch** → áp đúng quy tắc phạt `< 3 giờ` & `violation` tại [Module 3](#module-3-hủy-lịch-ân-hạn-15-phút-dời-30-phút-không-đến--violation) và **bắt buộc hiện popup cảnh báo số tiền bị giữ / violation** trước khi xác nhận ẩn.

#### 1.2. Quản Lý Hồ Sơ Thú Cưng & Sổ Sức Khỏe Liên Cổng (`/manager/pets` ↔ `/admin/pets` ↔ 6 Role)

- **Hợp nhất dữ liệu đa nguồn (SSOT), Chuẩn 4 loài & Bỏ `microchip` (`BR-PET-01`):**
  - Tập hồ sơ thú cưng hợp nhất (`petDirectoryPolicy.ts`) tổng hợp live từ toàn bộ bucket tách theo tài khoản KH (`animora_pet_profiles_u_*` + legacy `v3`), kho thú cưng vãng lai Quầy Lễ tân (`animora_receptionist_pets_v1`), kho y tế Bác sĩ (`animora_expert_pets_v2` + bệnh án SOAP, đơn thuốc, sổ tiêm/cân) và lịch hẹn sống (`animora_bookings_v2`); chống trùng theo `id` hoặc `(SĐT chuẩn hóa 10 số + tên bé)`.
  - Chỉ nhận **4 loài chuẩn** (`Chó, Mèo, Chuột, Thỏ` — chuẩn hóa `Hamster → Chuột`, loại bỏ loài ngoài phạm vi); **loại bỏ hoàn toàn trường `microchip`** ở cả DTO, bảng, Drawer và bản in PDF; gắn nhãn rõ nguồn (*Tài khoản Web* vs *Khách vãng lai quầy LT*).
- **Khóa 4 trường y tế BS, `customerNotes` & Đối chiếu 3 nguồn cân nặng (`BR-PET-02`, `BR-PET-03`):**
  - Hiển thị minh bạch trạng thái **`BS đã khóa y tế 🔒`** vs **`Khách tự khai`** cho 4 trường y tế (*Cân nặng, Dị ứng, Hành vi đặc biệt, Triệt sản*); tách rõ các ghi chú bổ sung từ khách hàng (`customerNotes`, chỉ thêm dòng có timestamp) giữa **`Chờ BS xác nhận 1-click`** vs **`Đã hợp nhất bởi BS`** (kèm trường đích & tên BS).
  - Bảng **Đối chiếu 3 nguồn cân nặng** đặt song song: *(1) Khách khai ban đầu*, *(2) BS xác thực & khóa y tế*, *(3) Cân thực tế quầy LT gần nhất* (+ 6 lần cân gần nhất) — đảm bảo cân đo tính giá tại quầy LT **không ghi đè** khóa y tế của BS.
- **Khôi phục thú cưng ẩn (QL độc quyền) & Audit Log Hồ sơ + Y tế hợp nhất (`BR-PET-04`, `BR-PET-05`):**
  - Nút **`Khôi phục thú cưng`** chỉ hiển thị với **Quản lý (`mode="manager"`)** và bị chặn 2 lớp với **Admin (`mode="readonly"`)** (`canRestorePetInDirectory()`). Mở Modal xác nhận hiển thị lý do KH đã ẩn, **bắt buộc nhập lý do khôi phục ≥ 5 ký tự** (kèm preset chọn nhanh + auto-focus khi thiếu) và đồng bộ gỡ ẩn đủ **4 kho** (`animora_pet_profiles_u_*`, `animora_pet_profiles_v3`, `animora_receptionist_pets_v1`, `animora_customers_v2`).
  - **Drawer `Nhật ký Hồ sơ & Y tế (Audit Log)`** bất biến dùng chung cho cả QL & AD (phân trang 5 dòng/trang, lọc 4 nhóm sự kiện): *BS cập nhật/khóa 4 trường y tế · BS xác nhận ghi chú KH · QL khôi phục thú cưng · LT tạo bé vãng lai*.
- **Khung trang chuẩn, 4 KPI bấm lọc, Sổ Sức Khỏe 5 Tab, Xuất PDF thật & Deep-link 2 chiều (`BR-PET-06` → `BR-PET-10`):**
  - Header có Role Badge (`Quản lý` vs `Admin · Chỉ xem`), **4 thẻ KPI bấm lọc 1 chạm** (*Tổng thú cưng · Khóa 4 trường y tế BS · Tiêm phòng & Tẩy giun quá hạn/sắp tới ≤30N · Cần chú ý vận hành*), bộ lọc Dropdown gọn (`Loài · Khóa y tế & Nguồn · Trạng thái & Nhắc lịch`), bảng phân trang **5 dòng/trang** bấm thẳng vào dòng mở Drawer.
  - Tính hạn Tiêm chủng & Tẩy giun động theo ngày địa phương (`UTC+7`, `evaluateCareRecordDue()` → `Quá hạn X ngày / Còn X ngày / Đã hoàn thành`).
  - **Drawer Chi tiết 5 Tab (`PetDetailSheet`):** *(1) Tổng quan & 4 trường y tế + 3 nguồn cân + `customerNotes`*, *(2) Tiêm chủng & Nhắc lịch động*, *(3) Bệnh án SOAP & Đơn thuốc điện tử* (kèm mức độ bệnh `Nhẹ / Nặng — khóa 0 lượt mua lại` & `refillsUsed/refillsAllowed`), *(4) Lịch hẹn & Dịch vụ của riêng bé* (kèm cân thực tế & giá điều chỉnh tại quầy), *(5) Audit Y tế & lịch sử Ẩn/Khôi phục*.
  - Nút **`Xuất Sổ Sức Khỏe (PDF)`** gọi hàm in A4 thật (`exportPetHealthRecordPrintPdf()`, không `microchip`, ẩn thông tin nhạy cảm); hỗ trợ **Deep-link 2 chiều** giữa `Customers ↔ Pets ↔ Bookings` (`?petId=`, `?ownerPhone=`, `?visibility=hidden`, `?q=`, `?code=`).
  - Đồng bộ khép kín 6 vai trò: siết `petHideGuard.ts` khớp kèm `petId` / `(tên bé + SĐT chủ chuẩn hóa)`; khi LT tạo bé vãng lai tự đẩy sang `animora_expert_pets_v2` và khi LT nâng cấp khách vãng lai lên Tài khoản Web tự mang toàn bộ thú cưng sang bucket scoped `animora_pet_profiles_u_<email>`.

| Mã Edge Case | Tình huống thực tế liên cổng Hồ sơ Thú cưng & Sổ Sức Khỏe | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-PET-01` | KH mới tạo bé, ẩn bé hoặc thêm `customerNotes` ở tài khoản scoped (`animora_pet_profiles_u_*`) | `petDirectoryPolicy.ts` quét mọi bucket `_u_*` kết hợp `v3` & `expert_pets`; QL khôi phục ghi ngược đồng bộ mọi bucket để bé hiện lại ngay trên `/ho-so-thu-cung` & Đặt lịch. |
| `EC-PET-02` | LT tạo bé vãng lai tại quầy, sau đó nâng cấp khách vãng lai lên Tài khoản Web | Tự đẩy bé sang `animora_expert_pets_v2` khi tạo và chuyển sang bucket scoped `animora_pet_profiles_u_<email>` khi nâng cấp; chống trùng theo `(SĐT chuẩn hóa + tên bé)`. |
| `EC-PET-03` | 2 chủ nuôi khác nhau đặt trùng tên bé (*"Mochi"*), chủ A có lịch `Đang làm`, chủ B muốn ẩn bé mình | `petHideGuard.ts` ưu tiên `petId` hoặc đối chiếu kèm `normalizeVietnamPhone(ownerPhone)` — tuyệt đối không chặn nhầm chủ B. |
| `EC-PET-04` | Bé đã được BS khóa y tế (`medicalLocked = true`), sau đó LT cân thực tế tại quầy Spa | Cân quầy LT chỉ lưu trên lịch hẹn đó để tính lại giá, **không ghi đè** khóa y tế BS; `PetDetailSheet` hiển thị song song 3 nguồn cân để đối chiếu minh bạch. |
| `EC-PET-05` | KH thêm `customerNotes` mới nhưng BS chưa bấm xác nhận 1-click | Gắn nhãn vàng **`Chờ BS xác nhận`** và đếm vào KPI *Cần chú ý*, không tự trộn vào trường `Dị ứng / Hành vi chính thức` cho tới khi BS xác nhận. |
| `EC-PET-06` | Admin (`mode="readonly"`) truy cập `/admin/pets` hoặc cố gọi khôi phục thú cưng | Ẩn toàn bộ nút Khôi phục + guard `canRestorePetInDirectory()` chặn 2 lớp; Admin xem đủ 5 tab Sổ sức khỏe, Xuất PDF và Audit Log. |
| `EC-PET-07` | QL bấm Khôi phục nhưng để trống lý do hoặc nhập < 5 ký tự | Modal báo lỗi inline, tự focus & viền đỏ ô nhập lý do, chặn xác nhận tới khi đủ ≥ 5 ký tự. |
| `EC-PET-08` | Dữ liệu cũ còn chứa `microchip` hoặc loài ngoài 4 loài chuẩn (`Chim`, `Vẹt`, `Bò sát`) | Selector lọc bỏ loài ngoài phạm vi, chuẩn hóa `Hamster → Chuột` và loại sạch `microchip` khỏi DTO, UI & PDF. |
| `EC-PET-09` | Mũi tiêm phòng quá `nextDueDate` theo giờ địa phương UTC+7 nhưng cờ lưu cũ là `"upcoming"` | `evaluateCareRecordDue()` tính lại động theo ngày thực → chuyển **`Quá hạn X ngày`** và đưa vào KPI nhắc tiêm. |
| `EC-PET-10` | Trình duyệt chặn cửa sổ popup khi bấm `Xuất Sổ Sức Khỏe (PDF)` | Hiển thị thông báo lỗi hướng dẫn bật popup thay vì báo xuất thành công giả. |

---

### Module 2. Đặt lịch, Giá, Thanh toán & Thực hiện dịch vụ

Online và Tại quầy dùng chung **1 bộ máy đặt lịch** (cùng lịch nhân sự, cùng thuật toán tự gán, cùng khóa chống trùng trong 1 transaction).

#### 2.1. Sơ đồ vòng đời Trạng thái Lịch hẹn & Thanh toán (tách 2 trường độc lập)

![Sơ đồ 1: Vòng đời Trạng thái Lịch hẹn và Thanh toán](./diagrams/01-booking-payment-flow.svg)

| Trường trạng thái | Các giá trị chuẩn (đồng bộ DB, Backend & Frontend) |
| --- | --- |
| **`appointment_status`** | Chính: `Giữ chỗ` → `Đã xác nhận` → `Đã đến` → `Đang làm` → `Hoàn thành`<br>Phụ: `Hết hạn giữ chỗ`, `Đã hủy`, `Không đến`, `Cần điều phối` *(nhân sự nghỉ đột xuất)* |
| **`payment_status`** | `Chưa thanh toán (unpaid)` · `Đã thanh toán (paid)` · `Thu phí hủy / Hoàn một phần (partial_fee)` · `Đã hoàn đủ (refunded)` |
| **Dòng dịch vụ** | `Chờ` → `Đang làm` → `Xong` *(chuyển `Xong` kích hoạt đếm ca & xuất kho trong 1 transaction, chống ghi trùng `idempotent`)* |

#### 2.2. So sánh 2 kênh đặt lịch

| Tiêu chí | Kênh Online (KH tự đặt) | Kênh Tại quầy (LT đặt giúp) |
| --- | --- | --- |
| Tài khoản khách | Bắt buộc có tài khoản | Không bắt buộc (chỉ cần Tên & SĐT 10 số) |
| Giữ chỗ 10 phút | Có *(chỉ đơn trả trước online)* | Không |
| Đặt trước tối thiểu | **Tối thiểu `3 giờ`** | Không *(làm ngay hoặc hẹn trong vòng 3h)* |
| Trạng thái lịch ban đầu | `Giữ chỗ` *(trả trước)* hoặc `Đã xác nhận` *(trả sau)* | `Đã xác nhận` *(Hẹn giờ)* hoặc `Đã đến` *(Làm ngay)* |
| Phương thức thanh toán | Trả trước Online *(PayOS QR / Chuyển khoản)* hoặc Trả sau tiền mặt tại quầy *(bỏ "tiền mặt nộp trước" trên Online)* | Tiền mặt / Chuyển khoản *(thu ngay trước khi làm → tính trả trước, hoặc thu sau khi xong → trả sau)* |
| Khi hết nhân sự rảnh | Từ chối & gợi ý khung giờ gần nhất | Từ chối, không ghi đè |

#### 2.3. Quy tắc Giá dịch vụ & Tự gán nhân sự

- **Cấu trúc giá:** Theo loài (`Chó, Mèo, Chuột, Thỏ`). Dịch vụ có cờ `"tính theo hạng cân"` *(tắm, cắt tỉa, tiêm)* tính theo `loài × hạng cân` (`3–4` hạng cố định, không tính từng kg); dịch vụ giá cố định theo loài *(spa, massage, khám tổng quát)* không đổi theo cân nặng và không cần cân lại.
- **Chọn đích danh nhân sự:** Khách được chọn đích danh **BS hoặc NVCS** mong muốn, **cộng phụ phí `+10%` giá dòng dịch vụ đó** và gắn cờ `is_preferred_staff = true`.
- **Giá chụp & đổi dịch vụ:** Giá được lưu chụp lúc đặt; đổi giờ giữ giá cũ. **Đổi dịch vụ** coi như hủy lịch cũ và đặt mới: khách tự đổi trên web `< 3 giờ` áp đúng quy tắc hủy `< 3 giờ` ở [Module 3](#module-3-hủy-lịch-ân-hạn-15-phút-dời-30-phút-không-đến--violation); đổi qua LT tại quầy (nếu nhân sự đủ thời lượng) được miễn phạt có Audit Log.
- **Thuật toán tự gán nhân sự:** Xếp các dịch vụ trong giỏ (1 thú cưng/lần, cộng giá + áp voucher nếu có) nối tiếp gọn trong 1 buổi, chặn `12:00–13:00`. Mỗi dòng chọn người rảnh cùng chuyên môn có **ít ca nhất trong ngày, hòa thì theo mã nhân viên**. Đủ người cho mọi dòng → tự xác nhận (QL không duyệt).
- **Hoàn/bù tiền thủ công:** Tiền mặt hoặc PayOS / Chuyển khoản; hệ thống ghi nhận số tiền, người thao tác và lý do. Khách lớn tuổi không thanh toán online vẫn đặt và đóng tiền mặt đầy đủ qua LT.

#### 2.4. Thực hiện dịch vụ & Đồng bộ 2 chiều (LT ↔ NVCS / BS ↔ QL)

| Khía cạnh | Dịch vụ Chăm sóc (NVCS) | Khám lâm sàng (BS) |
| --- | --- | --- |
| **Quy trình thực hiện** | **Tiến trình 4 bước** *(chi tiết hóa `Chờ → Đang làm → Xong`)*:<br>1. *Tiếp nhận:* kiểm tra lông, da, tai/móng, tâm lý bé.<br>2. *Đang thực hiện:* tắm thảo mộc, spa, cắt tỉa, vệ sinh.<br>3. *Hoàn thiện:* sấy khô, chải tạo kiểu, kiểm tra cuối.<br>4. *Hoàn tất & bàn giao (`Xong`):* ghi tình trạng bé, tính 1 ca. | **Quy trình 2 bước** *(mở khi ca chuyển `Đang làm`)*:<br>1. *Phiếu khám SOAP:* cân nặng thực tế, nhiệt độ, triệu chứng, chẩn đoán, mức độ bệnh (nhẹ/nặng), lời dặn, lịch tái khám/tiêm/tẩy giun → tự sinh Sổ sức khỏe + đồng bộ cân & khóa `medicalLocked = true`. Dùng **ngày địa phương UTC+7** tránh lệch ngày lúc `00:00–06:59`.<br>2. *Kê đơn thuốc điện tử:* tự liên kết bệnh án cùng lịch/cùng ngày; đọc tồn **Kho chung** realtime (ẩn ngừng KD, ưu tiên `stock > 0`, chặn phát hành nếu hết hàng, cảnh báo khác loài, bệnh nặng khóa `0` lượt mua lại). |
| **Đồng bộ LT & Trả sau** | LT bấm `Đã đến` → cổng NVCS hiện `"Đã check-in tại quầy"` kèm cân thực tế/giá điều chỉnh; LT bấm `Không đến` → lịch NVCS tự đóng. Đơn `postpaid`: NVCS hoàn tất (`Xong`) trước rồi mời khách ra quầy LT thu tiền. | LT bấm `Đã đến` → cổng BS hiện `"Đã check-in tại quầy"`. Đơn `postpaid`: BS hoàn tất ca khám trước rồi mời khách thanh toán dịch vụ *(và đơn thuốc nếu lấy tại quầy)* tại quầy LT. Chống hoàn thành trùng ca (`idempotency`). |
| **Sự cố đột xuất** | Không tự hủy ca; chỉ gửi **"Báo Quản lý điều phối (Nghỉ đột xuất)"**. | Đã bỏ chức năng BS tự đề xuất đổi giờ hẹn; sự cố chỉ gửi **"Báo Quản lý điều phối (Nghỉ đột xuất)"**. |

#### 2.5. Quản Lý Lịch Hẹn & Dịch Vụ liên cổng (`/manager/bookings` ↔ `KH` / `LT` / `BS` / `NVCS` / `AD`)

- **Cấu trúc 3 Tab & Bộ lọc 2 tầng (`BR-BKG-01`, `BR-BKG-08`):**
  - Màn hình `/manager/bookings` (và `/admin/bookings` chỉ xem) gồm 4 KPI vận hành đầu trang và 3 tab chính: **(1) Danh sách Lịch hẹn**, **(2) Bảng giá & Dịch vụ** *(chỉ xem đối với QL tại `/manager/bookings` và AD tra cứu tại `/admin/bookings`; quyền cấu hình thuộc AD tại `/admin/settings`)*, **(3) Nhật ký Audit Log bất biến**.
  - Bộ lọc 2 tầng: **Tầng 1** (6 nhóm trạng thái: *Tất cả · Cần điều phối · Sắp tới · Đang phục vụ · Hoàn thành · Hủy / Không đến*) + **Tầng 2** (Kênh `Online / Quầy LT`, `Chọn đích danh +10%`, `Có biến động cân/dịch vụ`, Dịch vụ, Chuyên viên, Ngày hẹn, 4 trạng thái `payment_status`: `unpaid / paid / partial_fee / refunded`).
  - **Tự động chuyển trạng thái theo mốc thời gian thực:**
    - Đơn `Giữ chỗ` Online trả trước chạy đồng hồ đếm ngược `10 phút` → hết hạn tự chuyển **`Hết hạn giữ chỗ`** (nhả slot, `0 violation`).
    - Đơn `Đã xác nhận` (trừ `walk_in_now`) trong `0–15 phút` sau giờ hẹn hiển thị badge **`Ân hạn còn Xp`**; vượt **`> 15 phút`** chưa Check-in & chưa Dời 30p → **tự động chuyển `Không đến`** (nhả slot, trả trước đã `paid` chuyển `partial_fee` giữ `100%`, trả sau `0đ + 1 violation`, ghi Audit Log tự động & đóng lịch bên Chuyên viên; LT vẫn có quyền `Hoàn tác Không đến`).
- **Bảng giá `4 loài × hạng cân sinh học` & Đồng bộ realtime (`BR-BKG-02`):**
  - Chỉ còn 2 danh mục chuẩn (**Thú y & Lâm sàng**, **Chăm sóc & Spa**); loại bỏ hoàn toàn *Lưu trú*, *Huấn luyện*, *Đặt cọc %*, loài ngoài 4 loài chuẩn (`Chó, Mèo, Thỏ, Chuột`).
  - Hạng cân áp dụng theo sinh học thực tế từng loài: **Chó** 4 mức (`< 5kg`, `5–10kg`, `10–20kg`, `> 20kg`), **Mèo & Thỏ** 2 mức (`< 5kg`, `5–10kg` — khóa `10–20kg` & `> 20kg`), **Chuột** 1 mức duy nhất (`< 5kg`). **Admin (`AD`)** cấu hình ma trận giá tại `/admin/settings` (hoặc cố định/loài khi tắt cờ `weightBased`), bắt buộc nhập lý do để ghi Audit Log. **Quản lý (`QL`)** tại `/manager/bookings` ở tab **Bảng giá & Dịch vụ** chỉ xem danh sách, lọc danh mục và bấm mở rộng chi tiết từng hạng cân (ẩn toàn bộ nút Thêm/Sửa/Xóa/Bật-tắt và chặn 2 lớp bằng `canManageServicePricing()` + Backend `authorizeRoles(ROLES.ADMIN)`). Thay đổi từ Admin đồng bộ realtime sang `/dat-lich`, POS/cân đo Quầy Lễ tân và `/manager/bookings`, **bảo toàn giá chụp (`snapshot`)** cho các đơn đã đặt trước đó.
- **Bộ phân bổ dùng chung & Multi-Service Line Items (`BR-BKG-03`, `BR-BKG-04`, `BR-BKG-05`):**
  - 1 hàm `assignAvailableStaff()` dùng chung cho cả Online, Quầy LT, PA1 và Dời 30p: chọn người cùng chuyên môn **ít ca nhất trong ngày, hòa theo mã NV**, đồng bộ chặn ngày nghỉ phép (`approved` và **hold đơn `pending`**) cùng `Khóa slot tạm` bên `/manager/schedule`.
  - Hỗ trợ đơn nhiều dòng dịch vụ nối tiếp trong 1 buổi (`items[]`), cấm tràn `12:00–13:00` & `> 17:00`, tính phụ phí `+10%` chọn đích danh và theo dõi tiến độ `Chờ → Đang làm → Xong` riêng từng dòng.
- **Hồ sơ 360° & Điều phối Nghỉ đột xuất khép kín (`BR-BKG-06`, `BR-BKG-07`):**
  - Drawer 360° hiển thị Kênh, Multi-service items, bảng tách giá `+10%`, cảnh báo **Violation & Khóa trả sau** realtime, đối chiếu 3 nguồn cân nặng (*Khai báo · Cân y tế BS khóa · Cân thực tế quầy LT*), và đơn thuốc gắn ca. Dọn sạch thao tác quầy trên cổng QL (giữ đúng RBAC LT độc quyền quầy).
  - **Nghỉ đột xuất:** Lịch tự gán (`isPreferredStaff = false`) tự chuyển sang đồng nghiệp rảnh ít ca nhất; lịch đích danh hoặc hết người thay chuyển `Cần điều phối` kèm đếm ngược **24 giờ** (có nút áp mặc định sau 24h). **PA1** chỉ gợi ý đồng nghiệp cùng vai trò rảnh, gỡ cờ `isPreferredStaff = false` trên đơn & từng dòng dịch vụ, tách rõ `Giá dịch vụ gốc`, `Phụ phí +10% đã hủy/hoàn`, `Giảm bù PA1 -15%`, cập nhật giá đơn mới đồng bộ Quầy Lễ tân (và tự tính `Số tiền cần hoàn lại khách` nếu là đơn trả trước đã `paid`) rồi chuyển ca sang Expert mới; **PA2** chọn ngày/giờ thực mới (chặn CN/`12:00–13:00`) + cấp mã **Voucher `15%`**; **Hủy miễn phí** chuyển `refunded` + `0 violation`. Mọi kết quả điều phối đều phát thông báo đa cổng sang Khách hàng & Lễ tân và ghi Audit Log.

| Mã Edge Case | Tình huống liên cổng | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-BKG-01` | Đơn 2 dịch vụ nối tiếp tràn `12:00–13:00` hoặc `> 17:00` | Chặn xếp lịch & yêu cầu chọn giờ sớm hơn hoặc chuyển sang buổi chiều từ `13:00`. |
| `EC-BKG-02` | Quá `15 phút` ân hạn chưa Check-in & chưa Dời 30p | Tự chuyển **`Không đến`** (trừ `walk_in_now`), nhả slot, áp `partial_fee` / `+1 violation`, ghi Audit Log; LT có thể `Hoàn tác Không đến`. |
| `EC-BKG-03` | Đơn `Giữ chỗ` Online quá `10 phút` chưa thanh toán | Tự chuyển **`Hết hạn giữ chỗ`**, nhả slot, `0 violation`, không tính ca mở khóa trả sau. |
| `EC-BKG-04` | AD đổi bảng giá tại `/admin/settings` khi đã có đơn đặt trước đó | Đơn cũ giữ nguyên giá chụp; đơn mới, cân đo mới và màn hình chỉ xem `/manager/bookings` ăn ngay mức giá mới + ghi Audit Log (`Quản trị viên (Admin)`). |
| `EC-BKG-05` | BS có đơn nghỉ thường `Chờ duyệt` hoặc `Khóa slot tạm` | `assignAvailableStaff()` tự động hold/tránh nhân sự đó khi đặt lịch & điều phối PA1. |
| `EC-BKG-06` | Áp PA1 chuyển ca từ BS A sang BS B | Gỡ lịch khỏi cổng BS A, đẩy lịch mới + thông báo sang BS B, gỡ cờ `isPreferredStaff = false`, cập nhật giá sau giảm 15% (tự tính `refundAmount` nếu đơn trả trước đã `paid`), cập nhật `/manager/schedule` & thông báo Khách hàng + Lễ tân. |
| `EC-BKG-07` | QL mở tab `Bảng giá & Dịch vụ` tại `/manager/bookings` hoặc cố gọi API thêm/sửa/xóa dịch vụ | Giao diện ẩn nút `+ Thêm dịch vụ`, ẩn cột `Thao tác` (`Sửa`), khóa đổi trạng thái (`Chỉ xem · Cấu hình bởi Admin`) và chặn 2 lớp bằng `canManageServicePricing("manager")` + Backend `authorizeRoles(ROLES.ADMIN)` (`403 FORBIDDEN`); QL vẫn lọc danh mục & bấm mở rộng xem chi tiết ma trận hạng cân. |

---

### Module 3. Hủy lịch, Ân hạn 15 phút, Dời 30 phút, Không đến & Violation

*(Thay đổi có chủ đích so với `v1.3` — cần mentor xác nhận. Do đã nâng đặt trước online tối thiểu lên `3 giờ`, khách đặt online không rơi vào vùng bị phạt hủy ngay khi vừa đặt.)*

#### 3.1. Sơ đồ dòng thời gian xử lý Hủy, Ân hạn & Dời trễ

![Sơ đồ 2: Logic Hủy lịch, Ân hạn 15 phút, Dời 30 phút, Không đến và Khóa trả sau](./diagrams/02-cancel-grace-violation-flow.svg)

#### 3.2. Bảng hậu quả Hủy & Không đến

| Tình huống | Trả trước *(đã `payment_status = paid`)* | Trả sau *(tiền mặt tại quầy)* |
| --- | --- | --- |
| **Hủy trước `≥ 3 giờ`** | Hoàn 100% (`refunded`) | Không phát sinh |
| **Hủy trong vòng `< 3 giờ`** | Giữ `30%`, hoàn `70%` (`partial_fee`) | `0đ`, tính `1 violation` |
| **Không đến *(quá 15 phút)*** | Mất `100%` tiền đã trả (`partial_fee`) | `0đ`, tính `1 violation` |
| **Ngoại lệ: Từ chối giá cân mới tại quầy** | **Hoàn `100%` dòng dịch vụ đó** | **`0đ`, không tính `violation`** |

#### 3.3. Quy tắc Khóa/Mở quyền Trả sau (Chống lách luật) & Hoàn tác Không đến

- **Công thức đếm:** `violation_count` = số lần hủy `< 3 giờ` (đơn trả sau) + số lần `Không đến`, chỉ đếm các vi phạm phát sinh sau mốc `MAX(now - 90 ngày, violation_reset_at)`. Đổi lịch trước `≥ 3 giờ` không tính vi phạm và không phí.
- **Cơ chế khóa (khi `violation_count ≥ 2`):**
  - Tự động khóa tùy chọn `"Trả sau"` (kèm thông báo lý do rõ ràng và Audit Log).
  - **Đặt Online:** Bắt buộc **thanh toán trước online** trong 10 phút giữ chỗ (không cho chọn tiền mặt nộp sau tại quầy).
  - **Đặt Tại quầy (LT):** LT thấy cảnh báo vi phạm nhưng **không bị chặn đặt giúp**; đơn chỉ tính là trả trước khi khách đóng tiền ngay trước khi làm (`payment_status = paid`).
- **Cơ chế mở khóa & reset:** Tự mở lại khi khách hoàn thành **2 ca trả trước thực tế** (`payment_timing = prepaid` **VÀ** `payment_status = paid`, không tính đơn online hẹn tiền mặt tại quầy) sau thời điểm bị khóa → hệ thống ghi `violation_reset_at = now`, reset bộ đếm chu kỳ về `0` và ghi Audit Log.
- **Chi tiết Dời 30 phút & Hoàn tác `Không đến`:**
  - *Dời 30 phút:* Chặn tràn `12:00–13:00` hoặc quá `17:00`; kiểm tra trùng ca nhân sự và tự gán người rảnh ít ca nhất nếu trùng; giới hạn **tối đa 1 lần/đơn**.
  - *Không đến:* Không áp dụng cho đơn `"Làm ngay tại quầy"` (`walk_in_now`).
  - *Hoàn tác `Không đến`:* Bắt buộc nhập lý do + Audit Log → (1) kiểm tra lại slot/nhân sự sau nhả slot (trùng thì tự gán người rảnh cùng chuyên môn hoặc yêu cầu đổi khung giờ), (2) trừ lại `violation`, (3) khôi phục `payment_status = paid` & `cancellation_fee = 0` nếu là đơn trả trước.
- **Hạn chế đã biết:** Khách đổi SĐT hoặc tạo tài khoản mới có thể qua mặt bộ đếm (chấp nhận ở phiên bản này).

---

### Module 4. Vận hành quầy Lễ tân (POS) & Điều chỉnh giá theo cân

#### 4.1. 6 đầu việc chuẩn của Lễ tân (dùng tài khoản riêng của LT)

1. **Tiếp nhận khách vãng lai:** Gõ SĐT chuẩn hóa 10 số, tìm trước để chống trùng → tạo hồ sơ khách mới chỉ cần Tên + SĐT (không mật khẩu).
2. **Tạo thú cưng & Đặt lịch POS (`/receptionist/booking` & `/dat-lich`):** Tạo thú cưng nhanh thuộc 4 loài chuẩn (`"do khách khai"`); đặt 1 hoặc nhiều dịch vụ nối tiếp theo 2 chế độ: **"Làm ngay"** *(bỏ giới hạn 3h, trạng thái đầu `Đã đến`)* hoặc **"Hẹn giờ"** *(không giữ chỗ 10p, trạng thái đầu `Đã xác nhận`)*. Đơn tự gắn kênh = quầy, người thao tác = LT.
3. **Điều phối tại quầy:** Check-in khách đặt online; bấm `"Dời 30 phút"` (tối đa 1 lần/đơn) trong 15p ân hạn; đánh dấu hoặc hoàn tác `"Không đến"` kèm lý do.
4. **Thu tiền dịch vụ & đơn thuốc gắn lịch hẹn:** Bấm `"Đã thu"` và xuất hóa đơn cho khách trả sau; **thu tiền đơn thuốc BS vừa kê gắn liền với lịch hẹn đó** (cho cả khách vãng lai lẫn khách online muốn lấy thuốc luôn → tự trừ kho chung loại `Bán -`); ghi nhận hoàn/bù tiền thủ công.
5. **Nâng cấp khách vãng lai lên tài khoản Web:** Tạo tài khoản theo yêu cầu của khách (khách tự đặt mật khẩu hoặc xác thực OTP). Hệ thống nâng cấp trực tiếp trên hồ sơ khách hiện có *(hoặc tự gộp khi khách tự đăng ký trùng SĐT vãng lai chưa có tài khoản)* → **giữ nguyên 100% thú cưng, lịch sử khám và lịch sử `violation`**.
6. **Xin nghỉ phép gọn nhẹ (`/receptionist/leave`):** Chọn **ngày trong tương lai (từ ngày mai trở đi, T2–T7)** và **tự viết lý do nghỉ** (quỹ 4 ngày/tháng, chặn quá khứ, hôm nay, Chủ Nhật & trùng ngày; nghỉ gấp ngay hôm nay báo QL tạo hộ Nghỉ gấp kèm người trực quầy thay), tự hủy khi còn `Chờ duyệt` (hệ thống tự đối soát lại cờ vượt quỹ tháng), đồng bộ 2 chiều lên cổng QL kèm cảnh báo `"trống quầy — cần bố trí người trực thay"` (không khóa slot đặt lịch khách).

#### 4.2. Ma trận Điều chỉnh giá theo cân nặng thực tế tại quầy

Màn hình LT hiển thị cả cân nặng do BS cập nhật lẫn nút nhập **"Cân thực tế tại quầy (kg)"** *(dùng cho các ca Spa/Tắm/Chăm sóc không có BS)*. Hệ thống **tự tính giá mới** theo bảng giá & hạng cân — **LT không nhập giá tay** và ghi Audit Log đầy đủ *(cân cũ → mới, giá cũ → mới, người làm, lý do)*.

| Tình huống sau khi cân thực tế | Cách xử lý tài chính & lịch hẹn |
| --- | --- |
| **Khách đồng ý — Đơn Trả sau** | Xuất hóa đơn theo giá mới. |
| **Khách đồng ý — Đơn Trả trước, cân TĂNG** | LT thu bù phần chênh lệch (ghi nhận thủ công + log). |
| **Khách đồng ý — Đơn Trả trước, cân GIẢM** | LT hoàn lại phần chênh lệch (ghi nhận thủ công + log). |
| **Khách KHÔNG đồng ý giá mới** | Trả bé lại đối với dòng dịch vụ đó: **hủy miễn phí `0đ`, `0 violation`, hoàn `100%` dòng dịch vụ đó nếu đã trả trước**. Nếu lịch hẹn có nhiều dịch vụ và khách vẫn muốn làm các dòng còn lại thì chỉ hủy riêng dòng bị đội giá. |

---

### Module 5. Lịch làm việc, Nghỉ phép & Nghỉ đột xuất

- **Lịch chuẩn toàn trung tâm:** Chỉ còn **hình thức làm việc toàn thời gian (Full-time)** cho BS & NVCS: `T2–T7`, `08:00–17:00`, nghỉ trưa cố định `12:00–13:00`, Chủ Nhật nghỉ cố định, không tăng ca, không đổi ca. Ca bổ sung khi quá đông do QL tạo tay cho ngày/khung giờ cụ thể.
- **Minh bạch quỹ nghỉ & cảnh báo lịch tuần:** Thẻ quỹ tách 4 nhóm (*Nghỉ luân phiên · Nghỉ ốm/Không lương · Nghỉ đột xuất · Còn lại*) khớp 100% tổng ngày đã dùng. Lịch tuần kiểm tra trùng giờ theo khoảng `[bắt đầu, bắt đầu + thời lượng)` và cảnh báo tràn `12:00–13:00`.

#### 5.1. Quy tắc Nghỉ phép thường theo nhóm Role

| Nhóm Role | Quỹ tháng | Điều kiện gửi đơn | Xử lý lịch hẹn & Duyệt đơn |
| --- | :---: | --- | --- |
| **BS & NVCS** | `4 ngày` | Nghỉ nguyên ngày; gửi trước `≥ 2 ngày`; chặn tuần đã qua & Chủ Nhật | • Khi đơn `Chờ duyệt`: hệ thống **tạm giữ (hold)** không tự gán thêm ca mới trong ngày đó (nhả lại nếu từ chối/NV tự hủy).<br>• Có lịch **chọn đích danh (`is_preferred_staff = true`)** → **chặn nghỉ phép thường**.<br>• Chưa có lịch hoặc chỉ có lịch **tự gán (`false`)** → **cho gửi đơn**; khi QL bấm **Duyệt**, trong 1 transaction tự chuyển các lịch tự gán sang đồng nghiệp cùng vai trò rảnh **ít ca nhất** rồi khóa slot (nếu hết người thay thì báo lỗi không cho duyệt). Đã duyệt không thể hủy. |
| **LT** | `4 ngày` | Nghỉ nguyên ngày trong **tương lai (từ ngày mai trở đi)**, LT **tự viết lý do nghỉ**; chặn quá khứ, hôm nay (gấp hôm nay báo QL tạo hộ Nghỉ gấp), Chủ Nhật & trùng ngày | Không bị chặn bởi lịch khách & **không khóa slot đặt lịch**; QL nhận cảnh báo `"trống quầy — cần bố trí người trực thay"`. Tự hủy được khi `Chờ duyệt` (hệ thống tự đối soát lại cờ vượt quỹ tháng). |
| **QL & AD** | Ngoài web | Không dùng luồng xin nghỉ trên hệ thống | Báo trực tiếp nội bộ ngoài hệ thống. |

#### 5.2. Quy trình & Bảng tình huống Nghỉ đột xuất (BS & NVCS)

1. Nhân sự gọi video call / báo gấp cho QL → QL bấm **"Tạo nghỉ đột xuất"** trực tiếp trên bảng duyệt đơn (chặn Chủ Nhật, lọc tách riêng *Nghỉ phép thường* và *Nghỉ đột xuất*).
2. Số ngày nghỉ trừ vào quỹ 4 ngày/tháng. **Nếu đã dùng hết 4 ngày/tháng, vẫn cho QL tạo** và tự gắn cờ **`Vượt hạn mức (Nghỉ không lương)`** để kế toán đối chiếu cuối tháng. Slot ngày nghỉ khóa ngay lập tức.
3. Hệ thống gắn cờ `"Chờ Quản lý điều phối (Nghỉ đột xuất)"`, liệt kê toàn bộ ca ảnh hưởng kèm lối tắt sang màn hình Lịch hẹn và xử lý theo từng loại lịch:

| Loại lịch hẹn bị ảnh hưởng | Tình trạng nhân sự thay thế | Phương án xử lý chuẩn |
| --- | --- | --- |
| **Lịch tự gán** (`is_preferred_staff = false`) | **Có** đồng nghiệp cùng vai trò rảnh | Hệ thống tự chuyển sang người rảnh theo đúng quy tắc chung: **ít ca nhất trong ngày, hòa theo mã NV**. |
| **Lịch tự gán** (`is_preferred_staff = false`) | **Không** tìm được người thay | Chuyển trạng thái `Cần điều phối` → QL/LT liên hệ khách chọn **dời lịch sang khung gần nhất (+ voucher `15%`)** hoặc **hủy miễn phí, hoàn `100%`, `0 violation`**. |
| **Lịch chọn đích danh** (`is_preferred_staff = true`) | **Có** nhân sự thay thế | Gọi khách chọn 1 trong 2 phương án:<br>• **PA1:** Đổi sang NV thay thế, giữ nguyên giờ; **hủy/hoàn phụ phí `+10%` chọn đích danh** và **giảm thêm `15%`** giá dịch vụ.<br>• **PA2:** Dời lịch sang ngày đúng nhân sự đó quay lại, tặng **voucher `15%`**. *(NVCS xử lý như BS; không đích danh thì không hoàn 10%.)* |
| **Mặc định sau 24 giờ / Không người thay** | Khách không phản hồi sau `24h` | Áp **PA1** nếu có người thay; nếu không có người thay thì chuyển **PA2** hoặc **hủy & hoàn `100%` (`0 violation`)**. Lịch dời cấm xếp vào `12:00–13:00`. |

#### 5.3. Ma trận Lịch Làm Việc & Xếp Ca Chuyên Viên (Quản lý — `/manager/schedule`)

- **Kiến trúc ngày thực (`YYYY-MM-DD`) & Tổng hợp 3 nguồn (`BR-SCH-01`, `BR-SCH-02`):**
  1. *Lớp nền Full-time:* Nhân sự thuộc 3 nhóm (**Bác sĩ**, **NV Chăm sóc**, **Lễ tân**) trực chuẩn `T2–T7` (`08:00–17:00`), chia 4 block hiển thị `08:00–10:00`, `10:00–12:00`, `13:00–15:00`, `15:00–17:00`, khóa cố định nghỉ trưa `12:00–13:00` & Chủ Nhật.
  2. *Lớp nghỉ (ưu tiên cao nhất):* Đơn nghỉ thường đã duyệt và Nghỉ đột xuất từ cổng BS/NVCS & Lễ tân tự động hiển thị trên dải **Nghỉ cả ngày** đúng ngày `YYYY-MM-DD`.
  3. *Lớp hoạt động & điều chỉnh:* Đồng bộ thời gian thực **Lịch hẹn khách** (loại bỏ trạng thái `Đã hủy` / `Không đến`) + **Ca bổ sung cao điểm** & **Khóa slot tạm** (họp/bảo trì) do QL tạo tay. Không hỗ trợ tạo lịch hẹn giả hay tạo nghỉ phép từ dialog xếp ca.
- **Cảnh báo độ phủ trực & Chỉ số KPI (`BR-SCH-04`, `BR-SCH-05`):**
  - Tự động cảnh báo ngay trên cột ngày (cả Xem Tuần & Xem Tháng) khi: **0 Bác sĩ trực khám** (`Thiếu BS trực`), **Lễ tân nghỉ** (`Trống quầy LT — cần bố trí người trực thay`, không khóa slot khách), hoặc có lịch hẹn bị ảnh hưởng bởi Nghỉ đột xuất (`X ca cần điều phối`).
  - Đầu trang hiển thị 4 chỉ số KPI gọn theo tuần/tháng đang xem: *Lịch hẹn khách*, *Ca bổ sung cao điểm*, *Lượt nghỉ phép / Đột xuất*, *Cảnh báo độ phủ & điều phối*.
- **Kiểm tra trùng khoảng `[start, end)` & Bảo vệ 2 chiều (`BR-SCH-03`, `BR-SCH-06`, `BR-SCH-07`, `BR-SCH-08`):**
  - Mọi Ca bổ sung / Khóa slot tạm phải thỏa `08:00 ≤ start < end ≤ 17:00`, thời lượng `≥ 30 phút`, **cấm tràn `12:00–13:00`**, **cấm Chủ Nhật & ngày quá khứ**.
  - **Lễ tân (`LT`)** không được tạo *Ca bổ sung* chuyên môn (chỉ hỗ trợ *Khóa slot tạm* và theo dõi nghỉ phép).
  - Cấm xếp ca vào ngày nhân sự đã có **Nghỉ phép đã duyệt / Nghỉ đột xuất**; cấm *Khóa slot tạm* đè lên **Lịch hẹn đang hiệu lực** (báo rõ mã `DL-...` đang trùng để QL điều phối trước).
  - Drawer chi tiết hành động theo ngữ cảnh: cho phép **Sửa / Hủy** Ca bổ sung & Khóa slot tương lai chưa có khách (chặn sửa ngày quá khứ), **Deep-link** thẳng sang `/manager/bookings?code=...` (tự mở Drawer điều phối booking) và `/manager/leave`. Đồng bộ đúng ngày `YYYY-MM-DD` sang cổng BS/NVCS kèm vết `createdBy`, `updatedAt`, `reason`.

| Mã Edge Case | Tình huống vận hành | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-01` | Nhân sự **Nghỉ đột xuất** ngày đã có Booking | Ngày đó hiện dải `Nghỉ đột xuất`; Booking bị ảnh hưởng nổi viền đỏ + nhãn `Điều phối` và lối tắt sang `/manager/bookings?code=...`. |
| `EC-02` | Đã tạo **Ca bổ sung**, sau đó nhân sự nghỉ cùng ngày | Ca bổ sung tự động chuyển trạng thái vô hiệu (`Hủy do nghỉ phép`), không tính vào KPI ca bổ sung khả dụng. |
| `EC-03` | QL **Khóa slot tạm** trùng giờ Booking đang hiệu lực | Chặn lưu và báo rõ mã lịch hẹn + khung giờ trùng để QL dời/đổi chuyên viên trước. |
| `EC-04` | Tạo ca tràn `12:00–13:00` hoặc vượt `17:00` | Chặn ngay trên form kèm thông báo đúng quy tắc v1.5 (nghỉ trưa cố định / không tăng ca). |
| `EC-05` | Xem **ngày quá khứ** hoặc **Chủ Nhật** (Tuần & Tháng) | Khóa cột Chủ Nhật (`Nghỉ cố định`), ẩn nút Tạo/Sửa/Hủy với ngày đã qua; không lặp ca khi đổi tuần/tháng. |

#### 5.4. Quản Lý Nhân Sự, Nghỉ Phép & Lương Liên Cổng (`/manager/staff` ↔ `/admin/staff` ↔ `BS` / `NVCS` / `LT`)

- **Cấu trúc 4 Tab đồng nhất & Phân quyền Admin chỉ xem (`BR-STF-10`):**
  - Cả `/manager/staff` và `/admin/staff` (`mode="readonly"`, ẩn toàn bộ nút duyệt/từ chối/tạo đột xuất/sửa lương) dùng chung **4 Tab** gọn 1 hàng (phân trang tối đa 5 dòng/trang cho mọi bảng): **(1) Nghỉ phép & Đột xuất** *(kèm 4 thẻ KPI vận hành đầu tab và nút Drawer `Nhật ký xử lý` tra cứu Audit Log nghỉ phép & đồng bộ lịch)*, **(2) Hạn mức & Vắng mặt**, **(3) Quản lý Lương** *(kèm khối Nhật ký Điều chỉnh Lương bất biến đúng ngữ cảnh)*, **(4) Đội ngũ nhân sự**.
  - **Audit Log Nhân sự & Lương bất biến (chỉ thêm):** Ghi đầy đủ `Ai làm · Lúc nào · Trước → Sau · Lý do` cho toàn bộ thao tác: gửi/hủy/duyệt/từ chối đơn nghỉ (`BS, NVCS, LT`), tạo nghỉ đột xuất/nghỉ gấp, tự chuyển ca, tự vô hiệu `Ca bổ sung` (`EC-02`) và sửa mức lương cấp dưới.
- **Duyệt Nghỉ Phép Thường trong 1 Transaction + Modal Xem Trước Tác Động (`BR-STF-01`, `BR-STF-02`, `BR-STF-03`):**
  - Cổng Chuyên viên (`BS`/`NVCS`) chặn gửi đơn `< 2 ngày` theo giờ địa phương UTC+7, chặn Chủ Nhật/tuần đã qua & chặn khi có lịch **chọn đích danh (`isPreferredStaff = true`)**; lịch tự gán vẫn cho gửi kèm hold slot.
  - Khi QL bấm **Duyệt**, hệ thống chạy dry-run mở **Modal Xem trước tác động**: liệt kê chi tiết từng mã `DL-...` tự gán dự kiến chuyển `NV cũ → NV mới` (ít ca nhất, hòa theo mã NV), cảnh báo **`0 BS trực`** hoặc **`Trống quầy Lễ tân`** (cho ghi nhận *Người trực quầy thay thế* và đồng bộ thông báo 2 chiều sang cổng Lễ tân). Chặn duyệt nếu phát sinh lịch đích danh hoặc hết đồng nghiệp rảnh thay thế. Khi xác nhận duyệt: chuyển ca đồng bộ, khóa slot và tự vô hiệu `Ca bổ sung` cùng ngày.
- **Nghỉ Đột Xuất, Tạo Hộ Nghỉ Gấp Lễ Tân & Hàng Đợi Bền Vững (`BR-STF-04`, `BR-STF-05`):**
  - Dialog chặn ngày quá khứ & Chủ Nhật, hiển thị trực tiếp quỹ tháng (`X/4 ngày`) & xem trước số ca ảnh hưởng; **vẫn cho tạo khi hết 4 ngày/tháng** và tự gắn cờ **`Vượt hạn mức (Nghỉ không lương)`**; tự gộp nếu trùng đơn `pending` cùng ngày (chống trừ đúp quỹ).
  - Hỗ trợ QL **tạo hộ Nghỉ gấp cho Lễ tân** (bắt buộc nhập *Người trực quầy thay thế*, không khóa slot khách). Sau khi tạo, banner tách rõ nhóm **Đã tự chuyển** vs **Chuyển `Cần điều phối` (24h)** kèm deep-link `/manager/bookings?code=...` và duy trì **Hàng đợi Ca chờ điều phối bền vững sau F5**.
- **Quỹ Nghỉ 4 Nhóm Khớp 100%, Lương Cấp Dưới & Hồ Sơ 360° (`BR-STF-06`, `BR-STF-07`, `BR-STF-08`, `BR-STF-09`):**
  - Dùng chung 1 bảng Quỹ cho QL & AD với đủ **6 nhân sự chuẩn** (`3 BS · 2 NVCS · 1 LT`), giờ địa phương UTC+7, chọn tháng, tách 4 nhóm khớp 100% (`Nghỉ luân phiên + Nghỉ ốm/K.lương + Nghỉ đột xuất = Tổng đã dùng`; tách nhãn `+X chờ duyệt`), mở rộng dòng xem chi tiết từng ngày nghỉ và **Xuất CSV tổng hợp ngày nghỉ tháng** cho kế toán *(chỉ ngày nghỉ & cờ vượt quỹ, tuyệt đối không tự tính lương)*.
  - Tab Lương áp dụng guard `canManagerEditSalary()` chặn cứng QL tự sửa lương chính mình (`targetUserId !== currentUserId`), đếm realtime **`Số ca BS hoàn thành (Tham khảo)`** từ `animora_bookings_v2` và hiển thị cột tham khảo **Ngày vượt quỹ (Không lương)**.
  - Tab Đội ngũ chuẩn hóa đúng 6 nhân sự (`BS. Lê Huy Hoàng`, `BS. Ngô Phước Toàn`, `BS. Nguyễn Thúc Hoàng Phương`, `Phan Thị Đình Thùy`, `Nguyễn Văn Tuấn Anh`, `LT. Trần Ngọc Bảo Trâm`), **gỡ hoàn toàn luồng duyệt bằng cấp trên web** (chỉ đọc hồ sơ chuyên môn & số CCHN đã xác minh thủ công khi cấp tài khoản), tính trạng thái trực hôm nay & số ca tháng realtime kèm **Hồ sơ 360°** (quỹ nghỉ, 5 đơn gần nhất, mức lương & lối tắt Lịch làm việc).

| Mã Edge Case | Tình huống vận hành Nhân sự / Nghỉ phép / Lương | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-STF-01` | BS/NVCS xin nghỉ thường `< 2 ngày`, Chủ Nhật hoặc tuần đã qua | Chặn gửi ngay trên form & policy, hướng dẫn báo QL theo quy trình Nghỉ đột xuất nếu phát sinh sự cố gấp. |
| `EC-STF-02` | Trước lúc QL duyệt đơn nghỉ thường, hết đồng nghiệp rảnh hoặc phát sinh lịch đích danh | Modal Xem trước chặn nút **Xác nhận duyệt**, báo rõ mã `DL-...` xung đột để QL Từ chối hoặc chuyển Nghỉ đột xuất. |
| `EC-STF-03` | Nhân sự có đơn `pending` ngày X rồi gọi QL tạo Nghỉ đột xuất cùng ngày X | Tự động gộp/thay thế đơn `pending` thành Nghỉ đột xuất — chỉ trừ **1 ngày** vào quỹ tháng, không trừ đúp 2 ngày. |
| `EC-STF-04` | Nhân sự đã dùng hết `4/4 ngày` nhưng cần tạo Nghỉ đột xuất ngày thứ 5 | Vẫn cho QL tạo, tự bật cờ **`Vượt hạn mức (Nghỉ không lương)`** đồng bộ sang bảng Quỹ, CSV kế toán & cột tham khảo Tab Lương. |
| `EC-STF-05` | Nhân sự đã có `Ca bổ sung` ngày X, sau đó được duyệt nghỉ / tạo nghỉ đột xuất ngày X | Tự động vô hiệu `Ca bổ sung` ngày X (`Hủy do nghỉ phép` khớp `EC-02`) và ghi vết vào Audit Log. |
| `EC-STF-06` | Duyệt nghỉ dẫn tới `0 BS trực` hoặc `Trống quầy Lễ tân` | Hiện cảnh báo độ phủ nổi bật trên Modal Xem trước & thẻ đơn; Nghỉ gấp LT bắt buộc nhập *Người trực quầy thay thế*. |
| `EC-STF-07` | Tra cứu quỹ nghỉ lúc `00:00–06:59` ngày 01 đầu tháng (UTC+7) | Toàn bộ hàm dùng ngày địa phương `getTodayLocalIso()`, đảm bảo reset đúng tháng mới không bị lệch UTC. |
| `EC-STF-08` | QL cố sửa lương chính mình (`targetUserId === currentUserId`) hoặc Admin truy cập Tab Lương | Guard `canManagerEditSalary()` chặn cứng thao tác sửa; Admin chỉ xem toàn bộ 4 tab (gồm cả Drawer `Nhật ký xử lý` và Audit Log lương) ở chế độ `readOnly`. |
| `EC-STF-09` | Trình duyệt còn lưu `localStorage` tên cũ (`Trần Thảo Vy`, `Lê Minh Châu`, chứng chỉ `pending`) | Auto-migration tự chuẩn hóa về 6 nhân sự chuẩn v1.5 và chuyển chứng chỉ sang dạng chỉ đọc đã xác minh mà không mất lịch sử. |

#### 5.5. Quản Lý Khách Hàng & Hồ Sơ 360° Liên Cổng (`/manager/customers` ↔ `/admin/customers` ↔ `/receptionist/customers`)

- **Phân quyền nghiêm ngặt QL vs. AD (`BR-CUS-01`):**
  - **Quản lý (`/manager/customers`, `mode="manager"`):** Tra cứu danh bạ 360° hợp nhất, giám sát vi phạm 90 ngày & trạng thái Trả sau, **khôi phục thú cưng đã ẩn** (bắt buộc nhập lý do ≥ 5 ký tự & ghi Audit Log), gắn **ghi chú chăm sóc nội bộ**; **không** hiển thị và không có quyền Khóa/Mở khóa tài khoản Web.
  - **Admin (`/admin/customers`, `mode="admin"`):** Độc quyền **Khóa / Mở khóa tài khoản Web** (bắt buộc modal nhập lý do ≥ 5 ký tự & ghi Audit Log bất biến; chặn khóa đối với Khách vãng lai chưa có TK Web); xem toàn bộ dữ liệu vận hành, thú cưng ẩn, ghi chú nội bộ và Nhật ký hồ sơ ở chế độ chỉ xem (`read-only`).
  - **Lễ tân (`/receptionist/customers`):** Tạo mới khách vãng lai & thú cưng 4 loài tại quầy, nâng cấp khách vãng lai lên Tài khoản Web (tự ghi vào Audit Log khách hàng) và đọc trực tiếp **ghi chú chăm sóc nội bộ** do QL gắn.
- **Hợp nhất Dữ liệu Sống & Định danh SĐT 10 số (`BR-CUS-02`, `BR-CUS-03`):**
  - Hợp nhất live khách hàng Web (`animora_customers_v2`, `animora_users_v2`), khách vãng lai/đã nâng cấp từ Quầy Lễ tân (`animora_receptionist_customers_v1`), lịch hẹn sống (`animora_bookings_v2`), đơn Shop (`animora_shop_orders_v2`) và thú cưng hiện/ẩn (`animora_pet_profiles_v3` + `animora_receptionist_pets_v1`), chống trùng tuyệt đối theo `normalizeVietnamPhone()` (10 chữ số VN).
  - Tách minh bạch `Tài khoản Web` vs. `Khách vãng lai` (gắn nhãn `Nâng cấp từ Quầy` nếu nâng cấp từ vãng lai), tính chi tiêu thực tế tách riêng **`Chi tiêu Dịch vụ`** và **`Chi tiêu Shop`** (không cộng đơn `Đã hủy`/`Không đến`/`Đổi trả`). Tự đồng bộ tức thì qua storage/custom events liên cổng.
- **Giám sát Vi phạm 90 ngày, Thú cưng 4 loài & Khôi phục Pet Ẩn (`BR-CUS-04`, `BR-CUS-05`, `BR-CUS-06`):**
  - Hiển thị badge và bộ lọc trạng thái Trả sau (`Bình thường 0/2` · `Cảnh báo 1/2` · `Đang khóa Trả sau 2/2`) cùng khối đối chiếu chi tiết trong Hồ sơ 360°: liệt kê chính xác từng mã `DL-...` `Hủy muộn (< 3h)` / `Không đến` trong chu kỳ 90 ngày, thanh tiến độ **`X/2 ca Trả trước (paid) đã hoàn thành`** và mốc `violation_reset_at` (tuyệt đối không mở khóa thủ công).
  - Chỉ hiển thị **4 loài chuẩn** (`Chó, Mèo, Chuột, Thỏ` — chuẩn hóa `Hamster → Chuột`, loại bỏ loài ngoài phạm vi), **loại bỏ hoàn toàn `microchip`**, gắn nhãn nguồn cân nặng (`Phòng khám đã khóa 🔒` vs. `Khách tự khai`). Tách rõ nhóm **Thú cưng đã ẩn** (kèm lý do & thời điểm ẩn, bảo toàn 100% bệnh án/lịch hẹn cũ) để QL khôi phục đồng bộ 2 chiều về kho pet KH & LT.
- **Hồ sơ 360° 4 Tab, Khung trang chuẩn & Audit Log bất biến (`BR-CUS-07`, `BR-CUS-08`, `BR-CUS-09`):**
  - Đầu trang gồm **4 thẻ KPI bấm lọc 1 chạm**, bộ lọc đa chiều (Tìm tên/email/SĐT chuẩn hóa/tên thú cưng + Loại khách + Trả sau + Trạng thái/Pet ẩn), bảng phân trang tối đa **5 dòng/trang** (`TablePagination`) và Drawer **`Nhật ký hồ sơ (N)`** lưu Audit Log bất biến (lọc theo 5 nhóm sự kiện & phân trang 5 dòng).
  - Drawer chi tiết khách hàng chia **4 tab gọn 1 hàng**: *(1) Tổng quan & Vi phạm*, *(2) Thú cưng*, *(3) Lịch hẹn & Shop* (chuẩn hóa `DD-MM-YYYY`, deep-link mã `DL-...` sang `/manager/bookings?code=...` hoặc `/admin/bookings?code=...`), *(4) Ghi chú nội bộ* (timeline append-only đồng bộ sang `/receptionist/customers`).

| Mã Edge Case | Tình huống vận hành Quản Lý Khách Hàng | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-CUS-01` | Trùng SĐT giữa Khách vãng lai Quầy LT & Tài khoản Web (sau nâng cấp) | Hợp nhất thành **1 hồ sơ duy nhất** theo SĐT 10 số chuẩn hóa, giữ `accountType = "web"` và bảo toàn 100% thú cưng, lịch hẹn, đơn Shop, vi phạm & ghi chú nội bộ. |
| `EC-CUS-02` | Cố tình Khóa tài khoản Khách vãng lai hoặc QL cố gọi thao tác Khóa/Mở TK | Guard `canToggleCustomerAccountLock()` chặn 2 lớp (ẩn UI + chặn logic); khách vãng lai luôn ở trạng thái `Chưa tạo TK Web` (không áp dụng khóa đăng nhập). |
| `EC-CUS-03` | Khách bị khóa Trả sau (`2/2`) yêu cầu QL/LT mở tay tại quầy | Không cung cấp nút mở khóa thủ công; hiện thanh tiến độ `X/2 ca Trả trước (paid)` và danh sách mã hẹn vi phạm để giải thích minh bạch theo Module 3.3. |
| `EC-CUS-04` | Vi phạm cũ quá cửa sổ trượt 90 ngày hoặc trước mốc `violation_reset_at` | Tự động loại khỏi chu kỳ đếm hiện hành, không cộng dồn lại các lỗi đã được reset. |
| `EC-CUS-05` | Thú cưng bị ẩn nằm ở 1 hoặc cả 2 kho (`animora_pet_profiles_v3` & `animora_receptionist_pets_v1`) | Hàm `restoreHiddenPetWithAudit()` gỡ `isHidden = false` đồng bộ trên tất cả kho lưu trữ liên quan, phát sync event để bé hiện lại ngay ở luồng đặt lịch và ghi Audit Log. |
| `EC-CUS-06` | Dữ liệu seed/localStorage cũ chứa `microchip` hoặc loài ngoài 4 loài chuẩn (`Chim`, `Bò sát`) | Tầng selector loại bỏ hoàn toàn trường `microchip` khỏi DTO hiển thị và lọc bỏ loài ngoài phạm vi 4 loài v1.5. |
| `EC-CUS-07` | LT tạo/nâng cấp khách vãng lai hoặc lịch hẹn cập nhật `Không đến`/`Hoàn thành` ở tab khác | Trang `/manager/customers` & `/admin/customers` tự hydrate lại live qua custom events & `storage` event; ghi chú nội bộ của QL đồng bộ tức thì sang `/receptionist/customers`. |
| `EC-CUS-08` | Nhập SĐT tìm kiếm có `+84`, dấu cách/chấm/gạch ngang hoặc gõ tên thú cưng đã ẩn | Tự chuẩn hóa chuỗi số về 10 số VN (`0xxxxxxxxx`) và khớp cả danh sách thú cưng đang hoạt động lẫn thú cưng đã ẩn. |

---

### Module 6. Kho thuốc chung, Shop & Nhập hàng Nhà cung cấp

Bỏ hoàn toàn hộp thuốc/kệ riêng từng bác sĩ; mọi thuốc, vắc-xin và hàng Shop nằm trong **1 Kho chung**. `"Kệ thuốc bác sĩ"` chỉ còn là bộ lọc `"Thuốc tôi đã dùng"` trên **Lịch sử kho**.

#### 6.1. Sơ đồ đồng bộ Kho thuốc chung & Đơn nhập hàng (BS ↔ QL ↔ SUP)

![Sơ đồ 3: Đồng bộ Kho thuốc chung, Xuất dùng Bác sĩ, Shop và Đơn nhập hàng](./diagrams/03-warehouse-po-flow.svg)

#### 6.2. Lịch sử kho (`stock_movements` — Chỉ ghi thêm mới, không sửa/xóa)

| Loại giao dịch | Tác động kho bán | Điều kiện phát sinh |
| --- | :---: | --- |
| **Nhập từ NCC** | `+` | QL xác nhận kiểm đếm & nhập kho từ đơn nhập hàng *(chỉ cộng số lượng đạt chuẩn)* |
| **Bán hàng** | `−` | Đơn Shop chuyển `packing` hoặc LT bấm `"Đã thu"` đơn thuốc kê gắn lịch hẹn |
| **Xuất dùng (BS)** | `−` | BS ghi thuốc dùng tại phòng khám *(kèm Mã BS + Mã lịch hẹn; khóa dòng trong transaction; chống xuất đúp cùng thuốc/ca; chặn xuất âm + 1-click báo QL)* |
| **Hoàn bán** | `+` | **Chỉ dùng** cho đơn hủy trước khi giao (đã trừ kho) hoặc hàng khách trả còn nguyên vẹn bán tiếp được |
| **Hàng lỗi (không cộng kho)** | `0` *(mục Hàng lỗi)* | **Hàng lỗi / hư hỏng / bể vỡ** khách trả hoặc phát hiện khi kiểm đếm đơn nhập — ghi nhận đối chiếu & hoàn tiền, **tuyệt đối không cộng lại vào kho bán** |
| **Điều chỉnh** | `±` | Hao hụt, hết hạn, kiểm kê, xuất hủy *(bắt buộc có lý do & lưu Lịch sử kho)* |

#### 6.3. Thuốc kê đơn, Luồng đơn Shop & Đề xuất kho của Bác sĩ

- **Khóa thuốc kê đơn (`requiresPrescription = true` — hiển thị thống nhất là `Thuốc kê đơn` / cột riêng `Cần đơn BS`, không dùng ký hiệu `Rx` trên giao diện tiếng Việt):**
  - Ngoài Shop online: gắn nhãn `"Thuốc kê đơn"` và **khóa nút tự thêm vào giỏ**. Khách có tài khoản chỉ mua/mua lại qua nút **"Mua thuốc theo đơn"** trong Sổ sức khỏe (đúng giới hạn lượt tái cấp; ca bệnh nặng = `0` lượt).
  - Tại quầy / Khách vãng lai: LT thu tiền đơn thuốc BS vừa kê gắn với lịch hẹn trên hóa đơn quầy (trừ kho `Bán −`). Thuốc dùng trực tiếp tại phòng khám tính vào giá dịch vụ (`Xuất dùng −`).
- **Luồng đơn hàng Shop:** Thanh toán `COD` hoặc `Banking / Online` (sandbox); giao hàng qua đơn vị vận chuyển bên ngoài *(QL cập nhật trạng thái thủ công)* hoặc nhận tại quầy. Vòng đời: `Chờ xác nhận (pending)` → `Đang đóng gói (packing)` *(trừ kho `Bán −`)* → `Đang giao (shipping)` → `Đã giao (delivered)` → `Khách đã nhận (received)`. Nhánh phụ: `Đã hủy` (`Hoàn bán +`), `Đổi trả (returned)` (hàng hỏng ghi `Hàng lỗi (không cộng kho)`).
- **Duyệt 3 loại đề xuất của BS (BS không tự xóa sản phẩm):**
  - *Bổ sung kho:* QL duyệt bình thường kể cả lúc `stock = 0` (**không chặn thiếu kho, không trừ ngược kho**), có nút 1-click `"Tạo đơn nhập NCC"`.
  - *Thuốc/vắc-xin mới:* Duyệt tạo SKU mới ở trạng thái `stock = 0` gắn NCC dược mặc định để tạo đơn nhập.
  - *Ngừng kinh doanh:* Kiểm tra ràng buộc *(số lượng trong kho, yêu cầu chờ duyệt, đơn thuốc còn lượt mua lại, đơn hàng / đơn nhập đang mở)* → ẩn khỏi Shop (`isHidden = true`), bảo toàn lịch sử.
  - Màn hình QL (`Kho thuốc BS`) hiển thị **Số lượng trong kho chung** kèm **Sản lượng đã xuất dùng theo từng BS**.

#### 6.4. Công thức Gợi ý nhập & Vòng đời Đơn nhập hàng

$$\text{Tốc độ bán/ngày} = \frac{\text{Bán} + \text{Xuất dùng}}{\text{Số ngày còn hàng của kỳ}}$$

$$\text{Gợi ý nhập} = \max\Big(0,\ \text{Tốc độ} \times (\text{Ngày giao} + \text{Ngày dự trữ}) - \text{Trong kho hiện tại} - \text{Hàng đang đặt chưa nhận}\Big)$$

- **Vòng đời đơn nhập hàng (thanh tiến trình 5 mốc + nhật ký sự kiện theo đợt `lifecycleLogs`):** `Nháp` → `Đã gửi` *(1)* → `NCC xác nhận (hoặc từ chối kèm lý do)` *(2)* → `Đang giao [SUP]` *(3)* → `Đã nhận tại kho [QL]` *(4)* → `Đã nhập kho [QL]` *(5)*.
- **Kiểm soát tồn sẵn có tại NCC ngay lúc đặt (bỏ luồng NCC chỉnh sửa số lượng sau khi gửi):** Khi QL tạo đơn nhập, hệ thống hiển thị trực tiếp **`Sẵn có tại NCC` & `Đơn giá nhập`** và chặn đặt vượt lượng sẵn có hoặc chọn mặt hàng `Ngừng cung cấp`. Nếu NCC không đáp ứng được đơn đã gửi, NCC chọn **Từ chối đơn** (chọn nhanh lý do mẫu hoặc nhập *"Lý do khác"*).
- **Giao thiếu & Giao bù (Backorder):** Khi kiểm đếm thực nhận thiếu, QL chọn **Chờ giao phần còn lại** (`received_partial`) hoặc **Đóng đơn chốt thực nhận** (`closed_short`). Với đơn đang `received_partial`, nút **`Nhập bù`** của QL được khóa (`Chờ NCC giao bù`) cho tới khi NCC xác nhận giao đợt mới (`delivering`) và QL bấm **`Đã nhận tại kho`** (`received_at_dock`). Hàng lỗi ghi nhận riêng vào mục `Hàng lỗi (không cộng kho)`. Mỗi sản phẩm gắn 1 NCC mặc định; tài khoản SUP bị cô lập hoàn toàn chỉ thấy đơn và danh mục hàng hóa của chính mình.
- **Chưa làm lần này:** công nợ & đối soát thanh toán, hạn sử dụng theo lô, email tự động cho SUP, dự báo theo mùa.

#### 6.5. Quy tắc Nghiệp vụ Chi tiết & Edge Cases Cửa Hàng, Kho & Nhà Cung Cấp (`/manager/shop` ↔ `/admin/shop` ↔ `/supplier` & `/supplier/catalog`)

- **Lịch sử kho hợp nhất 6 loại giao dịch (`BR-SHP-01`):**
  - Toàn bộ biến động kho bán và mục hàng lỗi đổ về 1 nguồn duy nhất `stock_movements` (`animora_stock_movements_v1`, chỉ ghi thêm mới — không thể chỉnh sửa hoặc xóa các giao dịch đã ghi nhận): `import (+)`, `sale (−)`, `usage (−)` *(kèm Mã BS + Mã ca khám)*, `sale_return (+)`, `defective_return (0 vào kho bán — mục Hàng lỗi)` và `adjustment (±)` *(bắt buộc lý do)*.
  - Hiển thị tại Tab thứ 6 (**`Lịch sử kho`**) gồm 4 thẻ tóm tắt *(gồm thẻ **`Hàng lỗi (không cộng kho)`**)*, ô tìm kiếm, bộ lọc dropdown 6 loại giao dịch + khoảng thời gian (`7N / 30N / Tất cả`), cột **`Mã đơn / Mã ca`**, phân trang 5 dòng/trang, deep-link mã `DL-...` sang lịch hẹn và xuất CSV UTF-8 BOM (`animora_lich_su_kho_*.csv`, dùng cho cả QL & AD).
- **Trừ kho đúng mốc `packing` & Tách Hủy trước giao vs. Đổi trả sau giao (`BR-SHP-02`, `BR-SHP-03`, `BR-SHP-04`):**
  - Đơn hàng Shop mới đặt (`pending`) **chưa trừ kho bán** (`stockDeducted = false`). Khi QL xác nhận chuyển sang **`Đang đóng gói (packing)`**, hệ thống hiển thị modal kiểm tra số lượng từng mặt hàng (`evaluateOrderPackingEligibility`); nếu đủ hàng mới trừ kho và ghi nhận giao dịch `sale (−)` vào **Lịch sử kho** (`stockDeducted = true`). Nếu thiếu hàng, chặn đóng gói kèm nút 1 chạm tạo đơn nhập bổ sung.
  - **Hủy đơn trước giao (`cancelled`):** Bắt buộc nhập lý do hủy; chỉ hoàn kho (`sale_return +`) nếu đơn đã qua bước `packing` (`stockDeducted = true`), đồng thời hoàn lượt voucher nếu có.
  - **Đổi trả sau giao (`approved`):** Tự động đối chiếu hạn 7 ngày (`evaluateOrderReturnEligibility`) gắn badge trong hạn / quá hạn; duyệt ngoại lệ đơn quá hạn bắt buộc nhập `exceptionReason`. Modal duyệt hiển thị xem trước biến động từng mặt hàng cho 2 chế độ: **`Hoàn bán (+)`** *(cộng đúng SL đặt trong đơn, xử lý 1 lần duy nhất chống cộng đúp)* hoặc **`Hàng lỗi (không cộng kho)`** *(ghi nhận Hàng lỗi, tác động kho bán = 0)*.
  - Hỗ trợ phân biệt rõ hình thức nhận hàng (`Giao hàng tận nơi` vs. `Nhận tại quầy`) từ bước checkout tới bộ lọc và tiến trình đơn hàng; các trường nhập lỗi tự động cuộn tới, focus và viền đỏ cảnh báo.
- **Vòng đời Đơn nhập 5 mốc, Khóa trần SL theo NCC, Nhật ký tiến trình theo đợt & Kiểm đếm đa dòng (`BR-SHP-05`, `BR-SHP-06`):**
  - Hỗ trợ **đơn Nháp (`draft`)** *(SUP không thấy đơn nháp)* và **đơn nhập đa dòng** gom nhiều sản phẩm thuộc cùng 1 Nhà cung cấp mặc định; hiển thị bảng tách 2 cột riêng **`Mặt hàng`** & **`Số lượng`**; loại bỏ hoàn toàn bảng `ImportSlip` tĩnh và thuật ngữ *"công nợ"* ngoài phạm vi v1.5.
  - **Loại bỏ luồng NCC chỉnh sửa SL (`supplier_adjusted`):** Thay bằng kiểm tra `validatePoLineAgainstSupplierStock()` ngay khi tạo/gửi đơn (hiển thị realtime `Sẵn có tại NCC` & `Đơn giá nhập`, chặn vượt trần kho NCC hoặc sản phẩm `Ngừng cung cấp`; tự động chuẩn hóa đơn `supplier_adjusted` cũ nếu còn trong storage sang `supplier_confirmed`).
  - **Nhật ký tiến trình đơn nhập (`lifecycleLogs`) & Drawer Chi tiết đơn nhập:** Dùng chung trên cả `/manager/shop` và `/supplier`, gồm stepper 5 mốc và dòng thời gian chi tiết từng đợt (tạo/gửi, NCC xác nhận hoặc từ chối kèm lý do, xuất giao từng đợt, nhận tại kho, kiểm đếm SL đạt/lỗi/thiếu, nhập bù hoặc đóng đơn).
  - Kiểm đếm nhập kho tách 2 bước: **`Đã nhận tại kho` (`received_at_dock`)** → **`Kiểm đếm & Nhập kho`**, tách trên từng dòng **`SL Đạt chuẩn`** (`import +` vào kho bán) và **`SL Hàng lỗi`** (`defective_return 0` vào mục Hàng lỗi). Khi còn thiếu SL, QL chọn **`Chờ giao phần còn lại`** (`received_partial` — khóa nút `Nhập bù` ở cổng QL cho đến khi NCC xuất giao đợt mới và QL nhận tại kho) hoặc **`Đóng đơn chốt thực nhận`** (`closed_short`).
- **Công thức Gợi ý nhập Module 6.4, Danh mục Sản phẩm, Drawer Chi tiết & Kho thuốc chung (`BR-SHP-07` → `BR-SHP-12`):**
  - Tính `Tốc độ/ngày` theo đúng kỳ (`7N / 14N / 30N`) và ngày dự trữ (`5N / 7N / 14N`), loại trừ ngày hết hàng, trừ lượng trong kho hiện tại và SL đơn nhập đang mở (`sent → received_partial`, không trừ `draft`/`closed_short`/`supplier_rejected`); có Popover diễn giải công thức từng dòng, nút **`Gom tạo đơn nhập theo NCC`** (lưu Nháp hoặc Gửi ngay) và **xuất CSV Kho hàng & Gợi ý nhập**.
  - Tab **`Kho hàng`** bổ sung bộ lọc **`Mọi nhà cung cấp`**, tách cột riêng **`Cần đơn BS`** (căn giữa, thống nhất với `/supplier/catalog`), thêm mới sản phẩm tuân thủ **4 loài chuẩn** (`Chó, Mèo, Chuột, Thỏ`); điều chỉnh số lượng thủ công ghi thẳng `adjustment (±)` vào `stock_movements`; giữ nguyên 5 ràng buộc xóa vật lý (chuyển `isHidden = true`).
  - **Drawer Chi tiết Sản phẩm (`ProductDetailDrawer`):** Bấm trực tiếp vào dòng sản phẩm để xem tổng quan, giá bán/vốn, thông số gợi ý nhập, danh sách **`Đơn Nhập Đang Mở`** và **`Lịch Sử Kho Gần Nhất`** (hỗ trợ bấm trực tiếp vào từng mã `PO-...` hoặc `ORD-...` để mở ngay Drawer đơn nhập / Modal chi tiết đơn hàng tương ứng; định dạng thời gian `dd-MM-yyyy HH:mm`).
  - Tab **`Kho thuốc BS`** bỏ hoàn toàn thuật ngữ hộp/kệ cá nhân; bảng đối chiếu BS hỗ trợ **lọc từng Bác sĩ**, cột `Gợi ý nhập`, **Drawer Truy vết xuất dùng** kèm deep-link `DL-...` sang lịch hẹn, và nút nhảy 1 chạm sang Tab **`Lịch sử kho`** lọc sẵn `usage`.
  - **Cổng Nhà cung cấp (`/supplier` & `/supplier/catalog`):** Cô lập hoàn toàn theo 1 NCC đang đăng nhập; gỡ mục Hồ sơ tĩnh và hợp nhất trang đối soát trùng lặp (`/supplier/reconciliation` tự chuyển hướng về `/supplier`). Trang `/supplier` hiển thị trực tiếp bảng đơn nhập hàng (có cột **`Trong kho`** realtime của NCC, tách cột `Mặt hàng` & `Số lượng`, bộ lọc dropdown trạng thái & thời gian, modal Từ chối có lý do chọn nhanh + *"Lý do khác"*). Trang `/supplier/catalog` quản lý danh mục & giá nhập riêng của NCC (thay cột `Đơn vị cung ứng` thừa bằng **`Danh mục`**, tách cột **`Cần đơn BS`**, hiển thị số lượng dạng pill **`X món`**, nút **`Cập nhật`**, và tự gắn cứng NCC hiện tại khi thêm mặt hàng mới).
  - Khung trang `/manager/shop` & `/admin/shop` gồm badge vai trò (`Quản lý` vs. `Admin · Chỉ xem`), **4 thẻ KPI bấm lọc**, **6 tab gọn 1 hàng** (`Kho hàng · Đơn hàng · Đổi trả · NCC & Nhập hàng · Kho thuốc BS · Lịch sử kho`), bộ lọc dropdown trạng thái gọn không trùng lặp chip nhanh, phân trang 5 dòng/trang và hỗ trợ deep-link URL (`?tab=`, `?code=`, `?po=`, `?type=`, `?createPO=1&productId=`).

| Mã Edge Case | Tình huống vận hành Cửa Hàng, Kho & NCC | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-SHP-01` | Khách đặt đơn khi còn hàng nhưng tới lúc QL đóng gói (`packing`) kho không đủ số lượng | Modal kiểm tra kho chặn nút xác nhận đóng gói, đánh dấu đỏ chính xác mặt hàng thiếu và cung cấp nút 1 chạm mở form tạo đơn nhập bổ sung. |
| `EC-SHP-02` | Hủy đơn khi còn ở `pending` (chưa đóng gói) vs. hủy ở `packing` (đã trừ kho) | Chỉ ghi `sale_return (+)` hoàn kho khi `stockDeducted = true`; hủy ở `pending` không làm tăng khống kho hàng, vẫn hoàn lượt voucher nếu có. |
| `EC-SHP-03` | Khách trả đơn có số lượng > 1 hoặc trả hàng bị rách/vỡ | Chế độ `Hoàn bán (+)` cộng chính xác SL đặt trong đơn đúng 1 lần (không cộng đúp, không hardcode `+1`); chế độ `Hàng lỗi (không cộng kho)` ghi nhận giao dịch hàng lỗi với tác động kho bán `= 0`. |
| `EC-SHP-04` | Yêu cầu đổi trả gửi sau hạn 7 ngày kể từ ngày giao/nhận | Bảng đổi trả gắn badge cảnh báo quá hạn; nếu QL vẫn quyết định duyệt ngoại lệ, hệ thống bắt buộc nhập `Lý do duyệt ngoại lệ` (≥ 5 ký tự) để lưu Audit. |
| `EC-SHP-05` | QL đặt vượt SL sẵn có tại NCC / chọn hàng ngừng cung cấp, hoặc muốn `Nhập bù` khi NCC chưa giao đợt mới | `validatePoLineAgainstSupplierStock()` chặn đặt vượt `Trong kho` của NCC hoặc hàng `Ngừng cung cấp` ngay lúc tạo/gửi đơn; đơn ở trạng thái `received_partial` hiển thị `Chờ NCC giao bù` và chỉ mở nút `Nhập bù` sau khi SUP giao đợt mới (`delivering`) và QL xác nhận `Đã nhận tại kho` (`received_at_dock`). |
| `EC-SHP-06` | Lô hàng nhập vừa có hàng đạt chuẩn, vừa có hàng lỗi vỡ, lại vừa giao thiếu | Tách dòng `import (+)` cho SL đạt, `defective_return (0)` cho SL lỗi, ghi đầy đủ vào `lifecycleLogs` của đợt kiểm đếm, và với phần thiếu cho phép QL chọn chờ giao bù đợt sau (`received_partial`) hoặc đóng đơn chốt thực nhận (`closed_short`). |
| `EC-SHP-07` | Sản phẩm từng hết hàng (`stock = 0`) nhiều ngày trong kỳ tính gợi ý nhập | Công thức loại trừ các ngày hết hàng khỏi mẫu số (`inStockDays = max(1, periodDays - outOfStockDays)`) để không làm méo tốc độ tiêu thụ. |
| `EC-SHP-08` | Sản phẩm sắp hết hàng nhưng đã có đơn nhập đang mở trên đường giao về | Công thức trừ đúng phần SL chưa nhận của các đơn nhập mở (`sent → received_partial`), bỏ qua đơn `draft`/`closed_short`/`supplier_rejected` để tránh đặt trùng. |
| `EC-SHP-09` | Đơn nháp (`draft`) hoặc dữ liệu seed cũ (`p-seed-1..3`, `supplier_adjusted`) tồn tại trong storage | Đơn `draft` bị ẩn hoàn toàn khỏi Cổng `/supplier`; `migrateLegacySeedPurchaseOrders()` tự ánh xạ `p-seed-1..3` sang ID sản phẩm thật và chuyển hóa trạng thái `supplier_adjusted` cũ về `supplier_confirmed`. |
| `EC-SHP-10` | Nhập hàng mặt hàng thuốc/vắc-xin cần đồng bộ cả Lịch sử kho & nhật ký Kho thuốc BS | `handleReceivePOMultiLine` ghi 1 giao dịch `import (+)` vào `stock_movements` và truyền `skipStockLedger: true` sang `recordWarehousePoImport()` để không bao giờ ghi đúp. |

---

## Phần IV. Quản trị, Audit Log, Thống kê & Kế hoạch triển khai

### 1. Quản lý lương & Audit Log

- **Lương:** QL xem và sửa mức lương của nhân viên cấp dưới (**BS, NVCS, LT**) kèm log sửa lương *(chỉ thêm, không sửa)*. **Chặn cứng ở Backend không cho QL tự sửa lương chính mình** (`targetUserId !== currentUserId`); lương QL do AD/kế toán quản lý ngoài hệ thống. Không tự tính lương (số ca BS chỉ hiển thị tham khảo; chưa có quy tắc lương riêng NVCS).
- **Audit Log** *(ghi đầy đủ: Ai làm · Lúc nào · Trước → Sau · Lý do nếu có)*:

| Nhóm hệ thống | Các thao tác bắt buộc ghi Audit Log |
| --- | --- |
| **Hồ sơ & Khách hàng** | Tạo/nâng cấp khách vãng lai (LT); tạo thú cưng nhanh; cập nhật 4 trường y tế & xác nhận `customerNotes` (mã BS, nguồn); **ẩn thú cưng (KH) & khôi phục thú cưng có lý do (QL)**; **ghi chú chăm sóc nội bộ (QL → LT)**; **khóa/mở tài khoản Web có lý do (AD)**; **khóa/mở quyền trả sau** & reset `violation_reset_at`. |
| **Đặt lịch & Quầy (LT)** | Đặt/hủy/đổi lịch; check-in; dời 30 phút; đánh dấu & hoàn tác `Không đến`; điều chỉnh giá theo cân thực tế; thu tiền dịch vụ & đơn thuốc theo ca; hoàn/bù tiền thủ công; xuất hóa đơn. |
| **Lâm sàng (BS) & Chăm sóc (NVCS)** | Tiếp nhận/bắt đầu/tiến trình 4 bước/hoàn tất ca (chống trùng `idempotency`); lập bệnh án SOAP & phát hành đơn thuốc điện tử; báo cáo đánh giá vi phạm gửi QL. |
| **Kho, Shop & Đơn nhập hàng** | Nhập kho đơn hàng (gồm NCC xác nhận/từ chối kèm lý do, SUP chuyển `Đang giao` từng đợt, QL `Đã nhận tại kho`/`Kiểm đếm & Nhập kho` lưu nhật ký `lifecycleLogs`); xuất dùng thuốc tại phòng (`stock_movements` kèm mã BS & lịch hẹn); đề xuất kho BS & kết quả duyệt QL; đổi trả/hoàn tiền khách (`Hoàn bán +` vs `Hàng lỗi`); điều chỉnh số lượng kho. |
| **Nhân sự, Lương & Quản trị** | Gửi/hủy/duyệt/từ chối đơn nghỉ phép (BS, NVCS, LT); tạo nghỉ đột xuất & đổi nhân sự; sửa lương cấp dưới; **AD thay đổi bảng giá dịch vụ & hạng cân**; **AD tạo/sửa/khóa tài khoản & phân quyền**. |

### 2. Thống kê & Doanh Thu Dòng Tiền (`/manager/finance` ↔ `/admin/finance`)

Chỉ **QL** và **AD (chỉ xem)** truy cập, dùng chung bộ lọc kỳ thời gian (`7 ngày · 30 ngày · Tháng này · Toàn bộ`) và dữ liệu tổng hợp trực tiếp (SSOT) kết hợp **seed nghiệp vụ 30 ngày xác định** *(chỉ phát sinh T2–T7, không bao gồm lương nhân sự & công nợ NCC)*:

- **Cấu trúc 4 Tab gọn 1 hàng (`BR-FIN-01`, `BR-FIN-06`, `BR-FIN-08`, `BR-FIN-09`):**
  1. **Doanh thu & Dòng tiền:** 4 thẻ KPI thực thu bấm lọc trên 1 hàng ngang (*Doanh thu Dịch vụ · Doanh thu Cửa hàng · Chi nhập kho & Hoàn tiền · Dòng tiền ròng ước tính*), biểu đồ 3 cột (*Dịch vụ Online · Dịch vụ Tại quầy LT · Cửa hàng Shop*), và bảng **Lịch sử giao dịch dòng tiền** (thanh lọc gọn 1 hàng: Tìm kiếm + 3 dropdown `Loại giao dịch`, `Kênh`, `Phương thức`, phân trang 5 dòng/trang, deep-link 1 chạm sang Lịch hẹn / Đơn hàng Shop / Đơn nhập NCC thích ứng `/manager/*` ↔ `/admin/*`).
  2. **Hóa đơn & Hoàn/Bù Quầy LT:** Tổng hợp realtime hóa đơn dịch vụ/đơn thuốc tại quầy (`chênh lệch cân thực tế`, người xuất) và lịch sử hoàn/bù tiền thủ công Quầy LT (`Thu bù +` / `Hoàn tiền −` kèm lý do & người xử lý).
  3. **Hiệu suất BS & Công suất lịch:** Thống kê 5 chuyên viên cốt lõi (`3 BS + 2 NVCS`): tổng lịch, hoàn thành, đang/sắp tới, hủy/không đến, tỷ lệ hoàn thành, công suất ước tính theo lịch cố định `T2–T7` (7 slot/ngày, bỏ `12:00–13:00`) và doanh thu ca tham khảo — gắn thông báo rõ **"Chỉ tham khảo điều phối — tuyệt đối không dùng để tự tính lương"**.
  4. **Bán chạy & Gợi ý nhập kho:** Xếp hạng Top sản phẩm bán chạy (trừ đơn hủy/đổi trả) và danh sách gợi ý nhập kho dùng đúng công thức SSOT Module 6.4; nút 1 chạm `Tạo đơn nhập` sang `/manager/shop?tab=suppliers&createPO=1&productId=...` chỉ hiển thị với QL (ẩn hoàn toàn với AD chỉ xem).
- **Quy tắc ghi nhận thực thu & cổng thanh toán (`BR-FIN-02` → `BR-FIN-05`, `BR-FIN-07`, `BR-FIN-10`):**
  - **Dịch vụ:** Chỉ cộng KPI thực thu với đơn `paid`, hóa đơn quầy LT, phí giữ chỗ hủy `< 3h` (`30%` trả trước, đồng thời hạch toán dòng hoàn `70%`), và phí giữ `100%` trả trước `Không đến` quá 15p; ưu tiên `adjustedPrice` sau cân thực tế; lịch `Hoàn thành` nhưng `unpaid` hiển thị trạng thái **`Chờ thu quầy`** và không cộng KPI thực thu.
  - **Cửa hàng:** Chỉ cộng KPI thực thu với đơn trả trước Online (`PayOS QR` / `Chuyển khoản`) hoặc đơn COD đã `delivered` / `received`; đơn COD đang `pending/packing/shipping` hiển thị **`Chờ thu COD`** và không cộng KPI thực thu; đơn `cancelled` (trả trước) và `returned` hạch toán dòng hoàn tiền khách.
  - **Chi nhập kho:** Tính theo `SL đạt chuẩn thực nhận × Đơn giá nhập` từ đơn nhập ở trạng thái `received / received_partial / closed_short` (không cộng hàng lỗi `defective_return` và đơn `draft / sent / supplier_rejected`; không quản lý công nợ NCC).
  - **Cổng thanh toán & Xuất báo cáo:** Chuẩn hóa 3 phương thức (`PayOS QR`, `Chuyển khoản`, `Tiền mặt / COD`), tự ánh xạ dữ liệu cũ `vnpay → PayOS QR`; hỗ trợ xuất **CSV UTF-8 BOM** chuẩn Excel và **PDF bản in A4** an toàn XSS qua DOM API thuần.

| Mã Edge Case | Tình huống vận hành Tài chính & Thống kê | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-FIN-01` | Đơn Shop thanh toán COD đang ở `pending / packing / shipping` | Hiển thị trong bảng với badge **`Chờ thu COD`** và ghi chú *"Chưa cộng thực thu"*; chỉ cộng vào KPI Doanh thu Cửa hàng khi giao thành công (`delivered / received`). |
| `EC-FIN-02` | Lịch hẹn `postpaid` đã `Hoàn thành` bên BS/NVCS nhưng khách chưa ra quầy LT thanh toán (`unpaid`) | Hiển thị badge **`Chờ thu quầy`** và đếm cảnh báo trên KPI Dịch vụ, tuyệt đối không cộng khống vào KPI thực thu tới khi LT thu tiền. |
| `EC-FIN-03` | Lịch hẹn đã được LT xuất Hóa đơn (`ServiceInvoiceRecord`) hoặc ghi Hoàn tiền thủ công | Bộ tổng hợp khử trùng theo `bookingCode` giữa Hóa đơn quầy và Booking, đồng thời khử trùng hoàn tiền thủ công theo `(bookingCode + amount)` — không bao giờ cộng đúp doanh thu hay chi hoàn. |
| `EC-FIN-04` | Lịch hẹn trả trước hủy `< 3 giờ` hoặc `Không đến` quá 15 phút | Hủy `< 3h` ghi đồng thời khoản thu `30%` phí giữ chỗ và khoản chi hoàn `70%`; `Không đến` trả trước giữ `100%` doanh thu dịch vụ, trả sau `0đ`. |
| `EC-FIN-05` | LT cân thực tế tại quầy làm thay đổi giá (`adjustedPrice` khác `estimatedPrice`) | Luôn ưu tiên hạch toán `adjustedPrice` / `finalAmount` thực thu thay vì giá dự kiến lúc đặt. |
| `EC-FIN-06` | Đơn nhập kho NCC còn ở `draft / sent / supplier_rejected`, hoặc có hàng lỗi vỡ lúc kiểm đếm | Bỏ qua hoàn toàn đơn chưa nhận; với đơn đã nhận/nhận một phần/đóng thiếu chỉ tính chi nhập kho trên **`receivedQuantity` đạt chuẩn**, loại bỏ `defectiveQuantity`. |
| `EC-FIN-07` | Dữ liệu cũ trong storage vẫn lưu `paymentMethod = "vnpay"` hoặc `"VNPAY QR"` | `normalizePaymentMethodV15()` tự động chuẩn hóa thành **`PayOS QR`** toàn hệ thống (UI, bộ lọc, CSV & PDF). |
| `EC-FIN-08` | Admin (`mode="readonly"`) truy cập `/admin/finance` | Gắn badge `Admin · Chỉ xem`, mọi deep-link tự trỏ về `/admin/*` và ẩn hoàn toàn nút tạo đơn nhập NCC ở Tab 4; vẫn được lọc và xuất báo cáo CSV/PDF. |
| `EC-FIN-09` | Kỳ lọc không có giao dịch nào (`totalInflow = 0` hoặc bucket biểu đồ bằng `0`) | Chia mẫu số an toàn (`0%`, không bao giờ hiển thị `NaN%` hay lỗi thanh biểu đồ). |
| `EC-FIN-10` | Trình duyệt chặn cửa sổ popup khi bấm `Xuất PDF` | Hiển thị thông báo lỗi hướng dẫn bật popup cho trình duyệt thay vì báo xuất thành công giả. |

#### 2.2. Quản Lý Mã Giảm Giá & Voucher Liên Cổng (`/manager/vouchers` ↔ `/admin/vouchers` ↔ `KH` / `LT`)

- **SSOT 3 Phạm vi & Phân quyền 7 Role (`BR-VCH-01`, `BR-VCH-02`):**
  - Hợp nhất kho voucher dùng chung (`animora_admin_vouchers_v2` trong `voucherSync.ts`) khớp bảng DB `dbo.vouchers` với đủ **3 phạm vi**: `shop` (*Chỉ Cửa hàng*), `service` (*Chỉ Dịch vụ Khám & Spa*), `all` (*Toàn hệ thống — cả Shop & Dịch vụ*).
  - **KH (`owner`)** tự áp mã trên Shop và Bước 3 Đặt lịch Online; **LT (`receptionist`)** được phép áp hộ mã (`service / all`) cho đúng SĐT khách tại POS Đặt lịch Quầy Lễ tân; **chặn tuyệt đối** `BS`, `NVCS`, `QL`, `AD`, `SUP` tự áp mã mua cá nhân. **QL** toàn quyền quản trị; **AD (`mode="readonly"`)** xem đầy đủ 4 KPI, 2 Tab, Drawer Chi tiết, **Drawer Audit Log** và Xuất CSV.
- **Khép kín Voucher Đền bù Nghỉ đột xuất 15% — PA2 (`BR-VCH-03`, `BR-VCH-04`):**
  - Khi QL duyệt **PA2 Nghỉ đột xuất** trên `/manager/bookings`, hệ thống tự gọi `issueEmergencyCompensationVoucher()` phát hành bản ghi Voucher thật vào kho (`isEmergencyComp = true`, giảm `15%`, không trần, `minOrderValue = 0`, `applicableScope = 'all'`, `maxUsage = 1`, HSD `30 ngày` UTC+7), **khóa đích danh theo SĐT chuẩn hóa 10 số** (`targetCustomerPhone`), gắn `sourceBookingCode` và ghi Audit Log `ISSUE_PA2`.
  - Mã PA2 bị ẩn hoàn toàn và bị chặn nếu khách khác nhập tay; với đúng khách sở hữu (Online hoặc POS Quầy LT theo SĐT), mã tự ghim lên đầu danh sách gợi ý kèm nhãn `Đền bù PA2`.
- **Sửa / Gia hạn có Khóa an toàn, Chính sách Hoàn lượt 2 chiều & Giao diện chuẩn Portal (`BR-VCH-05` → `BR-VCH-10`):**
  - Form tạo/sửa hiển thị đầy đủ ô **`Mức giảm tối đa (VNĐ)`** (khi chọn `%`, để trống = không trần), chọn 3 phạm vi và nút tạo mã ngẫu nhiên / nhân bản. Với mã **`usedCount > 0`**, khóa cứng `code`, `discountType`, `discountValue`, `maxDiscount`, `applicableScope`, `isEmergencyComp`; chỉ cho gia hạn `endDate` (≥ hôm nay), tăng `maxUsage ≥ usedCount` và sửa mô tả (+ Audit Log `UPDATE` ghi `Trước → Sau`).
  - **Hoàn lượt tự động (`REVERT`) chuẩn UTC+7 (idempotent):** Tự cộng lại lượt & ghi Audit Log `REVERT` khi: **(a)** Đơn Shop hủy trước giao (`pending / packing`) hoặc duyệt đổi trả (`returned`); **(b)** Lịch hẹn Dịch vụ hủy miễn phí `≥ 3 giờ`, `Hết hạn giữ chỗ 10p`, hoặc hủy miễn phí do phòng khám/nghỉ đột xuất. **Không hoàn lượt** khi hủy phạt sát giờ `< 3 giờ` hoặc `Không đến` quá 15p.
  - Khung trang `/manager/vouchers` & `/admin/vouchers`: Header Role Badge + nút **`Nhật ký Voucher (Audit Log Drawer)`** (mở cho cả QL & AD) + **`Xuất CSV (UTF-8 BOM)`** + **4 thẻ KPI bấm lọc 1 hàng ngang (`lg:grid-cols-4`)** + **2 Tab** (phân trang 5 dòng/trang): *(1) Danh sách Voucher* (lọc 1 hàng: Tìm kiếm + 3 dropdown `Phạm vi · Nguồn · Trạng thái`, sao chép mã 1 chạm, bấm dòng mở **Drawer Chi tiết 360°**) và *(2) Lịch sử sử dụng & Hoàn lượt* (deep-link 2 chiều `Bookings PA2 ↔ Vouchers?code=... ↔ Shop Orders / Bookings`).

| Mã Edge Case | Tình huống vận hành Mã Giảm Giá & Voucher | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-VCH-01` | Khách B cố nhập tay mã đền bù PA2 (`ANIMORA15-...`) cấp cho Khách A | `validateCouponCode()` đối chiếu `targetCustomerPhone` theo SĐT 10 số chuẩn hóa → từ chối Khách B; với Khách A mã tự ghim đầu bộ chọn ở cả Online & Quầy LT. |
| `EC-VCH-02` | Khách nhập mã chỉ dành cho Shop (`shop`) lúc Đặt lịch Dịch vụ (hoặc ngược lại) | Kiểm tra `isVoucherScopeCompatible()` từ chối kèm thông báo đúng phạm vi hợp lệ; mã `all` áp dụng được cả 2 kênh. |
| `EC-VCH-03` | Lịch hẹn Online trả trước có áp voucher nhưng quá `10 phút` chưa thanh toán (`Hết hạn giữ chỗ`) | `autoExpireAndMarkNoShowBookings()` tự gọi `revertVoucherUsageInStorage()` hoàn lượt và ghi Audit Log `REVERT`. |
| `EC-VCH-04` | Khách hủy lịch có áp voucher khi còn `< 3 giờ` (bị phạt) hoặc `Không đến` quá 15 phút | Không hoàn lượt (`usageStatus` giữ `Used`) để chống đặt ảo trục lợi; chỉ hoàn khi hủy miễn phí `≥ 3 giờ` hoặc hủy do phòng khám. |
| `EC-VCH-05` | Đơn Shop đã hoàn lượt voucher nhưng bị kích hoạt hoàn tác thêm lần nữa | `revertVoucherUsageInStorage()` kiểm tra điều kiện `usageStatus === 'Used'` (idempotent) — chỉ trừ `usedCount` tối đa 1 lần, không bao giờ âm. |
| `EC-VCH-06` | QL gia hạn hoặc tăng lượt dùng cho mã đã có `usedCount > 0` | Khóa cứng các trường tài chính (`code`, loại/mức giảm, trần giảm, phạm vi), chặn hạ `maxUsage < usedCount` và ghi Audit Log `UPDATE`. |
| `EC-VCH-07` | QL tạo mã giảm `%` không đặt trần giảm tối đa vs có đặt trần | Form hiển thị rõ ô `Mức giảm tối đa (VNĐ)` tùy chọn (trống = không trần), không gán ngầm giá trị cố định. |
| `EC-VCH-08` | Khách vãng lai tại POS Quầy LT có mã PA2 theo SĐT nhưng chưa có Tài khoản Web | POS Quầy LT truyền `customerPhone` & `onBehalfOfCustomer: true` cho phép áp hộ đúng khách; vẫn chặn tuyệt đối nhân sự nội bộ tự dùng. |
| `EC-VCH-09` | Admin (`mode="readonly"`) truy cập `/admin/vouchers` hoặc mở `?code=...` | Hiện badge `Admin · Chỉ xem`, mở đầy đủ 4 KPI, 2 Tab, Drawer Chi tiết, Drawer Audit Log, Xuất CSV và deep-link `/admin/*`; ẩn/chặn mọi nút ghi/xóa. |
| `EC-VCH-10` | Kiểm tra hạn dùng hoặc ghi lịch sử sử dụng lúc `00:00–06:59` giờ VN | Toàn bộ mốc ngày/giờ dùng giờ địa phương UTC+7 (`getLocalDateIso` & `formatLocalDateTimeNow`), không bị lệch ngày UTC. |

#### 2.3. Hệ Thống Dashboard Điều Hành & Quản Trị (`/manager` ↔ `/admin` & Liên Cổng 7 Role)

- **Kiến trúc 2 Dashboard chuyên biệt chung 1 tầng SSOT (`BR-DSH-01`, `BR-DSH-02`, `BR-DSH-03`):**
  - Hợp nhất toàn bộ số liệu sống tại `dashboardPolicy.ts` (`buildDashboardSnapshot()`), tái sử dụng trực tiếp các bộ máy SSOT `financePolicy.ts`, `shopInventoryPolicy.ts`, `petDirectoryPolicy.ts`, `customerPolicy.ts` và `serviceReviewHelpers.ts`; loại bỏ hoàn toàn dữ liệu hardcode có **Chủ Nhật**, **"Khách sạn thú cưng"** và copy sai **"50%"**.
  - Dùng chung bộ lọc kỳ **`7 ngày · 30 ngày · Tháng này`** theo giờ địa phương UTC+7 (`getTodayLocalIso()`) và **1 hàng 4 thẻ KPI (`lg:grid-cols-4`)** chuyên biệt cho từng cổng:
    - **`/manager` (Trung tâm Điều hành Vận hành):** *(1) Thực thu kỳ SSOT*, *(2) Lịch hẹn & Điều phối (`Cần điều phối 24h`, `Chờ thu quầy`)*, *(3) Nhân sự trực hôm nay (`X/6`) & Đơn nghỉ chờ duyệt*, *(4) Shop & SKU gợi ý nhập SSOT 6.4* (bấm mở Modal tạo PO nhanh).
    - **`/admin` (Quản trị Hệ sinh thái & Kiểm toán — `Admin · Chỉ xem` vận hành):** *(1) Tài khoản 7 phân quyền (`active / locked`)*, *(2) Thực thu toàn hệ thống*, *(3) Lịch hẹn & Vi phạm 90N (`khóa Trả sau`, `hủy < 3h giữ 30%`)*, *(4) Audit Log & Sự vụ hệ thống* (bấm mở Drawer xuất CSV).
- **Trung tâm Điều phối `/manager`, Quản trị 7 Role `/admin` & Biểu đồ sống (`BR-DSH-04` → `BR-DSH-08`):**
  - **`/manager`:** Khối **`Trung Tâm Điều Phối & Việc Cần Xử Lý Ngay`** gom tối đa 6 mục ưu tiên có phát sinh > 0 (*Ca `Cần điều phối` 24h · Độ phủ hôm nay `0 BS trực / Trống quầy LT` tự tắt vào Chủ Nhật · Đơn nghỉ chờ duyệt · Đơn Shop/Đổi trả/Đề xuất kho BS · SKU gợi ý nhập SSOT 6.4 · Chờ thu quầy/COD & Bé quá hạn tiêm*); 2 cột **`Top Dịch Vụ & Bán Chạy Shop`** + **`Trực Ca Hôm Nay (6 nhân sự v1.5)`** (kèm sao đánh giá thực & ghi chú *"Chỉ tham khảo điều phối — không tính lương"*); và bảng **`Timeline Lịch Hẹn Hôm Nay`** (5 dòng/trang, đúng RBAC QL chỉ xem/điều phối, không có nút Check-in/Thu tiền của LT).
  - **`/admin`:** Khối **`Phân Bổ Tài Khoản 7 Phân Quyền`** (`KH, BS, NVCS, LT, QL, AD, SUP` live từ `animora_admin_user_list_v3`), **`4 Sự Vụ Hệ Thống Chỉ Xem`** (đúng quy tắc `30%` hủy `< 3h`, deep-link `/admin/*`), và **`Drawer Nhật Ký Audit Log Toàn Hệ Thống`** hợp nhất bất biến **6 kho Audit** (*Lịch hẹn/Giá · Nhân sự/Lương · Khách hàng/Khóa TK · Thú cưng/Y tế · Kho/PO · Voucher*), phân trang 5 dòng/trang và **Xuất CSV UTF-8 BOM** chống CSV Formula Injection.
  - **Biểu đồ sống SSOT (dùng chung cả 2 cổng):** *Xu hướng Thực thu 3 nguồn* (`Dịch vụ Online · Dịch vụ Tại quầy LT · Cửa hàng Shop`, chuẩn `T2–T7`) và *Donut Cơ cấu Doanh thu v1.5* (*Thú y & Lâm sàng · Chăm sóc & Spa · Bán lẻ Cửa hàng*, an toàn `0%` không `NaN`).
- **Đồng bộ 7 Role, Chuông thông báo & `Ctrl+K` Quick Search Thực Thể (`BR-DSH-09`, `BR-DSH-10`):**
  - Tự động chạy `autoExpireAndMarkNoShowBookings()` khi mở Dashboard và lắng nghe đầy đủ mọi sự kiện sync liên cổng + `storage`.
  - Dọn sạch copy sai v1.5 trên `ManagerHeader` & `AdminHeader`, nối Chuông thông báo `/admin` đọc live (tự ánh xạ `/manager/*` → `/admin/*` qua `remapPortalHrefForAdmin()`), và nâng cấp **`Ctrl+K` Quick Search** tìm trực tiếp live theo mã `DL- / ORD- / PO- / Voucher`, SĐT 10 số chuẩn hóa (`+84`/dấu cách), thú cưng 4 loài & 6 nhân sự.

| Mã Edge Case | Tình huống vận hành Dashboard (`/manager` ↔ `/admin`) | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-DSH-01` | Truy cập Dashboard vào **Chủ Nhật** | Không báo động giả `"0 BS trực / Trống quầy LT"`; thẻ trực ca hiện `"Nghỉ định kỳ CN (T2–T7)"` và Timeline hiện trạng thái phòng khám nghỉ Chủ Nhật. |
| `EC-DSH-02` | Xem Dashboard lúc `00:00–06:59` giờ VN (UTC+7) | Dùng `getTodayLocalIso()` cho toàn bộ bộ lọc hôm nay, kỳ `7N / 30N / Tháng này` và Timeline, tránh lệch ngày UTC. |
| `EC-DSH-03` | Kỳ lọc có `0đ` thực thu hoặc toàn bộ đơn là `pending COD / unpaid` | Biểu đồ Xu hướng & Donut hiển thị an toàn `0đ` / `0%`, không bao giờ sinh `NaN%` hay lỗi SVG. |
| `EC-DSH-04` | Dữ liệu kho còn sản phẩm `isHidden`, PO `draft`, `received_partial` hoặc `closed_short` | Đếm PO mở chỉ tính `sent → received_partial`; gợi ý nhập dùng SSOT Module 6.4 tự bỏ `isHidden` và trừ phần hàng PO chưa giao. |
| `EC-DSH-05` | Mở Dashboard khi có đơn `Giữ chỗ` quá 10p hoặc đơn quá 15p chưa Check-in | Tự chạy `autoExpireAndMarkNoShowBookings()` lúc hydrate (trừ `walk_in_now`) để KPI và Timeline luôn khớp tức thời. |
| `EC-DSH-06` | Cổng khác (`BS`, `NVCS`, `LT`, `SUP`, `KH`, `AD`) cập nhật dữ liệu ở tab khác | `useLiveDashboardSnapshot()` lắng nghe đủ sync events 7 role + `storage` event để tự làm mới realtime không cần F5. |
| `EC-DSH-07` | Admin bấm vào thông báo vận hành có đường dẫn `/manager/...` hoặc `createPO=1` | `remapPortalHrefForAdmin()` tự ánh xạ về `/admin/*` và loại bỏ tham số thao tác ghi vận hành. |
| `EC-DSH-08` | Gõ SĐT có `+84`/dấu cách hoặc tìm thú cưng loài ngoài 4 loài chuẩn trên `Ctrl+K` | Chuẩn hóa SĐT 10 số qua `normalizeVietnamPhone()`, lọc bỏ loài ngoài `Chó, Mèo, Chuột, Thỏ` và trả tối đa 8 kết quả ưu tiên. |
| `EC-DSH-09` | Xuất CSV Audit Log Toàn Hệ Thống chứa dấu phẩy, xuống dòng hoặc ký tự `=`, `+`, `-`, `@` | Escaping chuẩn RFC-4180 + chống CSV Formula Injection + BOM `\uFEFF` mở tiếng Việt chuẩn Excel. |
| `EC-DSH-10` | Toàn bộ 6 mục trong *Trung tâm Điều phối* đều bằng `0` | Hiển thị 1 banner xanh *"Hệ thống vận hành ổn định — Không có đầu việc khẩn cấp"* thay vì thẻ rỗng. |

#### 2.4. Quản Lý Người Dùng & Phân Quyền Hệ Thống (`/admin/users` ↔ 7 Role)

- **1 nguồn SSOT 7 vai trò chuẩn v1.5 & Auto-Migration (`BR-USR-01`):**
  - Hợp nhất live toàn bộ tài khoản đăng nhập tại `userAccountPolicy.ts` từ 3 kho (`animora_admin_user_list_v3`, khách hàng Web sống `animora_users_v2` và hồ sơ NCC `animora_supplier_profiles_v1`), chống trùng theo Email & SĐT 10 số chuẩn hóa, dùng chung 1 danh sách chuẩn `DEFAULT_SYSTEM_USERS_V15` (đủ 6 nhân sự v1.5 gồm `LT. Trần Ngọc Bảo Trâm`, 3 BS có Số CCHN xác minh thủ công, 2 NVCS và 3 NCC `Royal Canin, Vemedim, Petcare Accessories`) với Dashboard `/admin`.
  - Auto-migration (`migrateLegacyAdminUsersV15`) loại bỏ hoàn toàn vai trò ngoài phạm vi (*Trạm cứu hộ*, *Huấn luyện*) và đồng bộ trạng thái khóa 2 chiều với `/admin/customers` (`animora_customer_lock_meta_v1`).
- **Cấp Tài Khoản Đa Vai Trò & Onboarding Tự Động Liên Cổng (`BR-USR-02`, `BR-USR-03`):**
  - Admin độc quyền cấp mới cả **Nhân sự nội bộ (`BS / NVCS / LT / QL`)** lẫn **Đối tác Nhà cung cấp (`SUP`)** (chặn trùng Email, SĐT chuẩn hóa 10 số, Mã NCC; dùng ngày địa phương UTC+7 `getTodayLocalIso()`). Riêng **Bác sĩ thú y (`vet`)** bắt buộc nhập **Số CCHN** và tick xác nhận *đã xác minh văn bằng & CCHN thủ công ngoài hệ thống* (không làm duyệt bằng cấp online).
  - **Onboarding tự động:** Tạo `SUP` tự đẩy hồ sơ vào `animora_supplier_profiles_v1` + `SUPPLIER_SYNC_EVENT` để hiện ngay trên `/manager/shop` & `/supplier`; tạo `BS / NVCS / LT` tự ghi hồ sơ động (`animora_dynamic_staff_profiles_v1`), khởi tạo store lịch làm việc Full-time chuẩn `T2–T7` (`08:00–17:00`, nghỉ trưa `12:00–13:00`, chặn Chủ Nhật) cho BS/NVCS và bản ghi lương cơ bản khởi điểm trong `animora_staff_salaries_v1` để hiện ngay trên `/manager/staff` & `/admin/staff`.
- **Guard 2 Lớp, Hiệu Lực Khóa Thật & Đặt Lại Mật Khẩu An Toàn (`BR-USR-04` → `BR-USR-10`):**
  - `evaluateAccountActionGuard()` chặn cứng: tự khóa/tự đổi vai trò chính mình; khóa/hạ quyền Admin hoạt động cuối cùng; leo thang trực tiếp `KH / SUP → Admin / BS`; khóa hoặc đổi vai trò `BS / NVCS` đang có lịch hẹn hiệu lực (`Đã xác nhận / Đã đến / Đang làm`, liệt kê mã `DL-...`); đổi vai trò `SUP` đang có đơn nhập hàng mở (`sent → received_partial`, liệt kê mã `PO-...`). Mọi thao tác **Khóa/Mở khóa / Đổi vai trò / Reset mật khẩu** bắt buộc nhập **Lý do ≥ 5 ký tự**.
  - **Hiệu lực khóa thật:** Khóa tài khoản đồng bộ 2 chiều `/admin/users ↔ /admin/customers`, nối `checkAccountLockStatus()` vào `useAnimoraAuth.ts` chặn đăng nhập hiển thị rõ lý do khóa và tự đăng xuất nếu tài khoản đang mở phiên ở tab khác.
  - **Đặt lại mật khẩu an toàn:** Hỗ trợ tạo mật khẩu ngẫu nhiên 8 ký tự + copy 1 chạm, cập nhật thật `passwordHash` trên `animora_users_v2` (TK Web) nhưng **tuyệt đối ẩn giá trị mật khẩu khỏi Audit Log & CSV**.
  - **Khung trang chuẩn Portal & Kiểm toán 7 phân hệ:** Badge `Admin · Độc quyền Phân quyền`, **4 thẻ KPI bấm lọc 1 hàng ngang (`lg:grid-cols-4`)**, lọc 1 hàng (*Tìm tên/email/SĐT `+84`/Mã NCC/CCHN · 7 Vai trò · Trạng thái*), bảng 5 dòng/trang, **Drawer Chi tiết 2 Tab** (*Hồ sơ, lý do khóa/CCHN/NCC & Deep-link* + *Quyền hạn RBAC Phần II.2*), **Drawer Nhật ký Audit Log (`animora_admin_user_audit_v1`, 5 nhóm)** tích hợp trực tiếp làm **phân hệ kiểm toán thứ 7** trên Dashboard `/admin` và Xuất CSV UTF-8 BOM chống CSV Formula Injection.

| Mã Edge Case | Tình huống vận hành Người Dùng & Phân Quyền (`/admin/users`) | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-USR-01` | Admin cố khóa chính mình hoặc khóa/đổi vai trò Admin hoạt động cuối cùng | Guard 2 lớp chặn cứng cả UI lẫn logic, đảm bảo luôn có tối thiểu 1 Admin hoạt động. |
| `EC-USR-02` | Admin cố đổi trực tiếp vai trò `Khách hàng` / `Supplier` thành `Admin` hoặc `Bác sĩ thú y` | Chặn chuyển đổi trực tiếp, yêu cầu cấp tài khoản BS mới qua xác minh văn bằng/CCHN thủ công. |
| `EC-USR-03` | Admin cố khóa hoặc đổi vai trò BS/NVCS đang có lịch hẹn hiệu lực (`Đã xác nhận/Đã đến/Đang làm`) | Chặn thao tác và báo rõ danh sách mã `DL-...` đang vướng để QL điều phối trước. |
| `EC-USR-04` | Admin cố đổi vai trò Nhà cung cấp đang có đơn nhập mở (`sent → received_partial`) | Chặn thao tác và liệt kê mã `PO-...` đang mở để hoàn tất/đóng đơn nhập trước. |
| `EC-USR-05` | Tạo tài khoản trùng Email, trùng SĐT 10 số (nhập `+84`/dấu cách) hoặc trùng Mã NCC | Chuẩn hóa Email/SĐT 10 số VN, chặn lưu kèm báo lỗi inline và auto-focus đúng ô lỗi. |
| `EC-USR-06` | Cấp tài khoản Bác sĩ nhưng bỏ trống Số CCHN hoặc chưa tick xác nhận xác minh thủ công | Chặn submit cho tới khi điền đủ Số CCHN và xác nhận kiểm tra thủ công ngoài hệ thống. |
| `EC-USR-07` | Tài khoản bị khóa ở `/admin/users` (hoặc `/admin/customers`) cố đăng nhập hoặc đang mở phiên | Đồng bộ 2 chiều tức thì; `useAnimoraAuth.ts` chặn đăng nhập kèm lý do khóa và tự đăng xuất phiên đang mở. |
| `EC-USR-08` | Đặt lại mật khẩu rồi xuất Audit Log hoặc CSV danh sách tài khoản | Cập nhật `passwordHash` thật nhưng tuyệt đối không xuất plaintext mật khẩu; chống CSV Formula Injection (`= + - @`). |
| `EC-USR-09` | Cấp tài khoản nhân sự lúc `00:00–06:59` (UTC+7) hoặc vào Chủ Nhật | Dùng `getTodayLocalIso()` cho ngày tạo & lịch trực khởi tạo luôn loại bỏ Chủ Nhật, khóa nghỉ trưa `12:00–13:00`. |
| `EC-USR-10` | Dữ liệu cũ trong `localStorage` còn `"Lễ Tân Quầy Animora"`, thiếu NCC thứ 3 hoặc role lạ (`shelter`/`trainer`) | `migrateLegacyAdminUsersV15()` chuẩn hóa sạch về đúng 7 Role v1.5, đủ 6 nhân sự & 3 NCC mà không mất tài khoản đã cấp. |

#### 2.5. Cài Đặt Hệ Thống, Dịch Vụ, Chính Sách & Thanh Toán (`/admin/settings` ↔ 7 Role)

- **Thẩm quyền độc quyền Admin & 4 Tab chuẩn Portal (`BR-SET-01`, `BR-SET-09`):**
  - Chỉ **Admin (`AD`)** có quyền cấu hình tại `/admin/settings` (`canManageSystemSettings("admin")` / `canManageServicePricing("admin")`, tương ứng Backend `authorizeRoles(ROLES.AD, ROLES.ADMIN)`). Giao diện chuẩn hóa **Header 1 hàng không rớt dòng** (`Admin · Độc quyền Cấu hình` + `Nhật ký (N)` + `Xuất CSV` + nút ngữ cảnh Tab 1 `Chỉnh giá %`, `+ Thêm dịch vụ`), **4 thẻ KPI bấm điều hướng (`lg:grid-cols-4`)** và **4 Tab gọn 1 hàng**: *(1) Bảng giá & Dịch vụ*, *(2) Chính sách Vận hành (19)*, *(3) Thanh toán & PayOS*, *(4) Phòng khám & Liên hệ*.
  - **Quản lý (`QL`)** chỉ xem danh mục bảng giá tại `/manager/bookings` (Tab 2) và có nút mở **Modal `"Xem 19 quy chuẩn chính sách hiện hành"` (chỉ đọc)** để đối chiếu trực tiếp mà không mở menu cấu hình thừa trên sidebar QL.
- **SSOT 19 Tham số Nghiệp vụ (`dbo.system_settings`) & Guard Xung đột Khung Giờ (`BR-SET-02`, `BR-SET-07`, `BR-SET-08`):**
  - Quản lý tập trung đủ **19 key SQL** trong `animora_system_settings_v1` (`systemSettingsPolicy.ts`) chia 4 nhóm (*Giờ làm việc & Nghỉ trưa · Đặt lịch, Hủy & Ân hạn · Vi phạm & Khóa Trả sau · Nghỉ phép & Bồi thường Đột xuất*), khóa cứng **Chủ Nhật nghỉ cố định** (chặn 24/7, chặn nghỉ trưa tràn ra ngoài giờ mở cửa), tích hợp **Bảng mô phỏng hậu quả Hủy / Không đến cập nhật trực tiếp** (hoàn về phương thức ban đầu, loại bỏ hoàn toàn copy sai `50%` và `"Ví nội bộ"`), bắt buộc lý do `≥ 5` ký tự và hỗ trợ **Khôi phục mặc định chuẩn**.
  - Nối đọc tham số động (có fallback mặc định an toàn) vào `bookingPolicy.ts`, `bookingHistoryUtils.ts`, `violationOps.ts`, `leaveAndCancelPolicy.ts` và `servicePricingSync.ts`; trước khi lưu thay đổi giờ làm việc/nghỉ trưa, `detectScheduleConflictWithSettings()` quét lịch hẹn tương lai đang hiệu lực để cảnh báo rõ danh sách mã `DL-...` xung đột và yêu cầu xác nhận phối hợp QL/LT điều phối.
- **Bảo vệ Toàn vẹn Bảng giá Dịch vụ, Chỉnh giá Hàng loạt `%`, Nhân bản & Thanh toán theo Kênh (`BR-SET-03`, `BR-SET-04`):**
  - `ServiceConfigTab` nâng cấp tìm kiếm + lọc nhóm + lọc trạng thái + **phân trang 5 dòng/trang (`TablePagination`)**. Áp **Guard 2 lớp**: `evaluateServiceDeleteGuard()` chặn cứng Xóa vật lý dịch vụ từng phát sinh lịch hẹn (gợi ý chuyển sang **`Tạm ngưng`** để bảo toàn lịch sử & giá chụp); chặn tắt/xóa dịch vụ đang mở cuối cùng (`≥ 1` dịch vụ hoạt động); `validateServiceCatalogInput()` kiểm trùng tên/slug, sàn giá `≥ 50.000₫` và bậc hạng cân sinh học đơn điệu không giảm; bật/tắt trạng thái mở modal hiện số ca sắp tới + bắt buộc lý do `≥ 5` ký tự.
  - Hỗ trợ **Điều chỉnh giá hàng loạt theo `%`** (`-50%` đến `+100%`, làm tròn `10.000₫`, sàn `≥ 50.000₫`, xem trước *Trước → Sau*, bảo toàn 100% giá chụp đơn cũ), **Nhân bản dịch vụ** 1 chạm và cấu hình **Thanh toán chi tiết theo kênh** (*Online:* `Trả trước & Trả sau` hoặc `Bắt buộc Trả trước`, khóa cứng không có tiền mặt nộp trước Online & luôn ưu tiên khóa Trả sau `2/2`; *Quầy LT:* `Linh hoạt` hoặc `Thu trước khi làm`).
- **Thanh toán & Cổng PayOS An toàn, SSOT Thông tin Phòng khám & Kho Kiểm toán thứ 8 (`BR-SET-05`, `BR-SET-06`, `BR-SET-10`):**
  - Tab 3 quản lý đúng **3 phương thức chuẩn** (`PayOS QR`, `Chuyển khoản ngân hàng`, `Tiền mặt tại quầy / COD`), chặn tắt đồng thời cả 2 kênh Online trả trước, cấu hình **Tài khoản nhận CK/QR** (đồng bộ live sang Bước 3 Đặt lịch & Checkout Shop) và giám sát trạng thái **PayOS (`Sandbox/Live`)** dạng **che mask an toàn** (`PAYOS-••••-392A`, tuyệt đối không lưu/xuất plaintext API Key hay Checksum ở trình duyệt, Audit Log hoặc CSV) kèm nút kiểm tra kết nối & test webhook.
  - Tab 4 & hook `useLiveClinicSettings()` đồng bộ tức thì *Tên trung tâm, Người phụ trách CSKH, Hotline 10 số VN (bỏ hoàn toàn `"Cấp cứu 24/7"`), Email, Địa chỉ* cùng **Giờ mở cửa & Nghỉ trưa dẫn xuất tự động từ Tab Chính sách** ra Footer, Trang chủ (`GuestClinicInfoStrip`), Giới thiệu (`About`), Đặt lịch, Shop nhận tại quầy (`FulfillmentMethodSelector`) và Trợ lý AI; dọn sạch copy cũ `08:00–20:30` / `21:00` / `50%`.
  - **Drawer Nhật ký Cấu hình bất biến (`animora_system_settings_audit_v1` + gộp `service_price`)** lọc 4 nhóm, phân trang 5 dòng/trang, Xuất CSV UTF-8 BOM chống CSV Formula Injection, và tích hợp thành **phân hệ kiểm toán thứ 8 (`system_settings`)** trên Dashboard `/admin` (`AdminSystemAuditDrawer`, chống trùng với `service_price`).

| Mã Edge Case | Tình huống vận hành Cài Đặt Hệ Thống, Dịch Vụ & Chính Sách (`/admin/settings`) | Cách hệ thống xử lý chuẩn |
| :---: | --- | --- |
| `EC-SET-01` | Admin bấm **Xóa dịch vụ** đã từng phát sinh lịch hẹn hoặc đang có ca hiệu lực | `evaluateServiceDeleteGuard()` chặn cứng xóa vật lý, báo rõ số ca liên quan và gợi ý chuyển nhanh sang **`Tạm ngưng`** để bảo toàn lịch sử & giá chụp. |
| `EC-SET-02` | Admin cố **Tạm ngưng** hoặc xóa dịch vụ đang mở cuối cùng của hệ thống | Guard chặn lưu, bắt buộc giữ tối thiểu `1` dịch vụ hoạt động để `/dat-lich` và Quầy LT không bị rỗng. |
| `EC-SET-03` | Nhập giá `< 50.000₫`, trùng tên/slug, hoặc giá hạng cân nặng hơn thấp hơn hạng nhẹ hơn | `validateServiceCatalogInput()` chặn lưu, tự cuộn/focus ô lỗi đỏ; chỉnh giá hàng loạt giảm `%` tự khóa sàn `≥ 50.000₫` và làm tròn `10.000₫`. |
| `EC-SET-04` | Admin chỉnh bảng giá (lẻ hoặc hàng loạt `%`) khi đã có lịch hẹn `Đã xác nhận` từ trước | Đơn cũ bảo toàn 100% giá chụp (`estimatedPrice` & phụ phí `+10%`); chỉ đơn mới hoặc ca cân thực tế khác hạng cân tại quầy mới áp giá mới. |
| `EC-SET-05` | Admin cấu hình nghỉ trưa tràn khỏi giờ làm việc hoặc cố mở `00:00–23:59` (24/7) / Chủ Nhật | `validatePolicySettings()` chặn cứng, đảm bảo `06:00 ≤ work_start < lunch_start < lunch_end < work_end ≤ 21:00` và khóa cứng Chủ Nhật nghỉ cố định. |
| `EC-SET-06` | Admin thu hẹp giờ đóng cửa / dời giờ nghỉ trưa trong khi có lịch hẹn tương lai rơi ngoài khung mới | `detectScheduleConflictWithSettings()` liệt kê mã `DL-...` xung đột và yêu cầu tích xác nhận đã thông báo QL/LT điều phối + nhập lý do `≥ 5` ký tự trước khi lưu. |
| `EC-SET-07` | Admin cố tắt đồng thời cả `PayOS QR` và `Chuyển khoản ngân hàng`, hoặc bật tiền mặt nộp trước Online | Guard chặn cứng, yêu cầu giữ tối thiểu `1` kênh Online trả trước cho khách bị khóa Trả sau (`2/2`); `allowOnlineCashPrepay` luôn khóa `false`. |
| `EC-SET-08` | Khách bị khóa Trả sau (`2/2`) đặt dịch vụ đang để `onlinePaymentMode = "allow_both"` | Quy tắc khóa Trả sau luôn ưu tiên cao hơn cấu hình dịch vụ → vẫn bắt buộc Trả trước Online trong thời lượng giữ chỗ. |
| `EC-SET-09` | Admin đổi Hotline, Địa chỉ hoặc Giờ mở cửa trên `/admin/settings` (kể cả ở tab khác) | `useLiveClinicSettings()` tự cập nhật realtime ra Footer, Trang chủ, Giới thiệu, Đặt lịch, Shop nhận tại quầy & AI Chat; giờ mở cửa tự dẫn xuất từ `clinic.*`. |
| `EC-SET-10` | Kiểm tra kết nối PayOS hoặc xuất CSV Cấu hình / Audit Log chứa ký tự `=`, `+`, `-`, `@` | Chỉ hiển thị Client ID che mask (`PAYOS-••••-392A`), tuyệt đối không lưu/xuất secret key, chống CSV Formula Injection + BOM `\uFEFF`, không nhân đôi `service_price` trên Dashboard `/admin`. |

### 3. Tiến độ thực tế 22/11, Checklist Backend/DB & Câu hỏi chốt Mentor

#### 3.1. Cập nhật ước lượng & điều phối trước mốc khóa tính năng `10/12`

- Ước lượng gốc (`19/11`): **115 ngày công** (+ đệm `10–15%` ≈ `125–130` ngày công vs. năng lực gốc `95` ngày công từ `17/11–12/12`).
- Tại mốc **`22/11/2026`** *(còn ~15 ngày làm việc đến `12/12`, khóa tính năng `10/12`)*: phần nền Frontend & khung 12 module Backend đã có sẵn phần lớn; bản v1.5 chốt **cắt giảm 7 ngày công** *(giữ nguyên phụ phí `+10%` chọn đích danh)*:
  - Rút Dashboard từ 5 xuống **3 màn cốt lõi** (`-5` ngày công).
  - **Nghỉ đột xuất bản gọn:** QL tạo bản ghi, tự chuyển ca không đích danh (hoặc gắn cờ `Cần điều phối`) và liệt kê ca ảnh hưởng cho QL/LT xử lý tay (`-2` ngày công).
- **Giải tỏa nút thắt Đặt lịch lõi (24 ngày công) trước checkpoint `26/11`:** Tách song song 2 luồng bám chung DTO `Booking`:
  - **Luồng A1 (Core đặt lịch):** Giỏ dịch vụ nối tiếp, phụ phí `+10%` chọn đích danh, tự gán nhân sự, khóa slot transaction, giữ chỗ 10p.
  - **Luồng A2 (Hậu đặt lịch):** Hủy/đổi lịch, `violation_count` + `violation_reset_at`, check-in/dời 30p/hoàn tác không đến, điều chỉnh giá theo cân.

#### 3.2. Checklist đồng bộ kỹ thuật Backend / DB (trước `26/11`)

- [ ] **DB Schema:** Thêm `violation_reset_at` (`customers`); tách `appointment_status` & `payment_status` (`appointments`); thêm `is_preferred_staff` (boolean) và `preferred_staff_surcharge` (decimal/int); thêm `delayed_30m_count` (int, max 1); thêm loại `defective_return` trong `stock_movements` (tác động tồn bán = `0`).
- [ ] **Backend Guards:** Chặn đặt online `< 3 giờ` (`isCounterChannel = false`); chặn QL tự sửa lương mình (`targetUserId !== req.user.id`); chặn ẩn thú cưng khi đang có ca `Đã đến`/`Đang làm` hoặc hóa đơn chưa thu; chặn mua sản phẩm `requires_prescription = true` trên Shop nếu thiếu `prescription_id` hợp lệ.
- [ ] **Kiểm kê API thực tế:** Rà soát 12 module `backend/src` đã nối DB thật vs. phần còn dùng mock localStorage ở Frontend để phân bổ nhân lực tuần 2–3.

#### 3.3. Rủi ro chính & Hạn chế đã biết

| Rủi ro chính cần theo dõi | Hạn chế đã biết (chấp nhận trong v1.5) |
| --- | --- |
| • Tỷ lệ API Backend nối DB thật cần chốt ngay đầu tuần 2 | • Chỉ hỗ trợ 4 loài; mọi NVCS làm mọi dịch vụ chăm sóc (chưa có bảng kỹ năng) |
| • Đặt lịch lõi trễ sẽ chặn dashboard & hoàn thành dịch vụ *(checkpoint `26/11`)* | • Tự gán nhân sự theo từng dòng (greedy), có thể chưa tối ưu toàn cục |
| • Thanh toán trả trước phải xong sớm vì khóa trả sau, hoàn & bù phụ thuộc vào nó | • Bộ đếm violation có thể bị qua mặt khi khách đổi SĐT |
| • Thành viên nghỉ/ốm; mentor phản hồi chậm; phát sinh tính năng sau `10/12` | • Chưa có hạn sử dụng theo lô, chưa có quy tắc lương NVCS; hoàn/bù tiền thủ công đối chiếu qua log |

#### 3.4. Câu hỏi cần xác nhận

**4 câu hỏi trình Mentor ký duyệt:**
1. Bỏ Hộp thuốc riêng, dùng **Kho chung** ghi mã BS ở mỗi lần xuất dùng: có đồng ý không? Có loại thuốc nào cần sổ theo dõi riêng từng BS không?
2. Bỏ **duyệt bằng cấp BS** trên hệ thống (AD/QL xác minh thủ công ngoài hệ thống trước khi cấp tài khoản): có ổn với yêu cầu phòng khám thú y không?
3. Nâng đặt trước online tối thiểu lên **3 giờ**, hủy `< 3 giờ` giữ **30%** với khách trả trước, khóa trả sau sau **2 violation**: có chấp nhận thay đổi so với **v1.3** không?
4. Giảm **15%** hoặc voucher **15%** khi nghỉ đột xuất là chi phí thật: có đồng ý mức này không?

**2 điểm nhóm chốt nhanh đầu tuần:**
1. Tỷ lệ `%` API phần nền Backend đã nối DB thật cho từng module.
2. OTP xác thực tài khoản Web khi nâng cấp khách vãng lai: gửi thật hay dùng mã giả lập (`123456`) khi demo.
