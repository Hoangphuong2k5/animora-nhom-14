# Backend Hoàng · Animora v1.5

Backend chạy qua `src/server.js` và dùng schema SQL Server trong `backend/database/Animora.sql`. Các API dưới đây dùng route `/api/v1` và lấy quyền từ tài khoản đăng nhập của hệ thống. Không cần cấu hình `DB_SCHEMA_MODE`.

| Mã task | Route chính |
| --- | --- |
| EXP-01 / SUP-01 | `POST /admin/users` cấp tài khoản nhân sự full-time hoặc Nhà cung cấp. `PATCH /admin/users/:id/status` khóa/mở tài khoản. Khi cấp tài khoản BS, Admin xác nhận đã kiểm tra bằng cấp bên ngoài hệ thống. |
| EXP-03 | `GET /staff/schedule?from=YYYY-MM-DD` xem lịch tuần với ca bổ sung, ngày nghỉ và cảnh báo trùng. Quản lý tạo ca bằng `POST /manager/schedules/extra-shifts`. |
| BKG-05 / BKG-09 | `GET /doctor/appointments` và `GET /care-staff/tasks` xem ca được giao. Bác sĩ dùng `POST /doctor/appointments/:id/start` và `POST /doctor/appointments/:id/complete`. NVCS ghi bốn bước tại `POST /care-staff/tasks/:id/step`. |
| LEV-01–03 | `POST /doctor/leaves`, `POST /care-staff/leaves`, `POST /receptionist/leave` gửi đơn. `GET /staff/leave-quota` xem quỹ theo nhóm, `DELETE /staff/leaves/:id` tự hủy đơn chờ duyệt, `PUT /manager/leaves/:id/review` duyệt hoặc từ chối. |
| LEV-04–05 | `POST /manager/leaves/emergency` tạo nghỉ đột xuất. Quản lý hoặc Lễ tân dùng `POST /staff/emergency-reassignments/:id/resolve` với PA1, PA2 hoặc hủy hoàn tiền. |
| INV-01–03 / INV-05 | `GET /manager/products`, `GET /manager/warehouse/movements`, `GET /manager/warehouse/usage-by-doctor`, `POST /manager/warehouse/adjustments`. Bác sĩ dùng `GET /doctor/warehouse/usage-logs?mine=true` cho bộ lọc thuốc đã dùng và ghi xuất thuốc tại `POST /doctor/appointments/:id/consume-supplies`. |
| PUR-01–04 / PUR-07 | Quản lý dùng `/manager/purchase-orders`, Nhà cung cấp dùng `/supplier/purchase-orders`. Chi tiết PO có dòng hàng và lịch sử trạng thái. |
| RPT-04 | `GET /manager/dashboards/inventory-reorder` dùng cấu hình và biến động trong DB cho gợi ý nhập. |
| AI-02 / NTF-01 | `POST /ai/chat` nhận `prompt` hoặc `message`. Thông báo tại `/notifications`, gồm nhắc lịch, cảnh báo trống quầy/thiếu tồn, khóa trả sau và ca cần điều phối. |

- Khi NCC điều chỉnh PO, Quản lý gọi `POST /manager/purchase-orders/:id/accept-adjustment` trước khi giao. Sau khi PO đang giao, Quản lý nhận hàng và kiểm đếm. Lượng đạt vào tồn bán và lượng lỗi ghi vào sổ hàng lỗi. Phần giao thiếu có thể chờ giao bù hoặc đóng đơn.
- Đơn nghỉ BS/NVCS ở trạng thái chờ duyệt hoặc đã duyệt chặn phân công ca mới ở cả đặt lịch online và POS. Đơn nghỉ của Lễ tân tạo cảnh báo vận hành cho Quản lý và Lễ tân khác.
- Khoản hoàn do nghỉ đột xuất xuất hiện ở `GET /staff/emergency-refunds`. Sau khi thực hiện hoàn tiền, Lễ tân xác nhận tại `PATCH /staff/emergency-refunds/:id/complete`. Giao dịch khác tiền mặt cần `transactionRef`. Voucher PA2 dùng hạn 30 ngày theo luồng hiện có.
- Job chạy mỗi 5 phút khi Backend kết nối DB. Khi hết thời hạn phản hồi, hệ thống ưu tiên đổi sang nhân sự cùng vai trò còn rảnh. Nếu không có người thay, hệ thống hủy miễn phí và ghi khoản hoàn tiền nếu đã thu. Dùng `JOBS_ENABLED=false` để tắt job khi chạy thử.
- Các đường dẫn kho theo lô, FEFO và duyệt bằng cấp online đã ngừng theo phạm vi v1.5. Các alias PO còn dùng trong `/admin/inventory` gọi cùng controller với route chính.

Chạy `npm test` trong `backend`. Để kiểm thử HTTP và giao dịch SQL, nạp script vào DB tạm có tên `AnimoraHoangTest_<hex>`, đặt biến kết nối DB rồi chạy `node tests/integration/hoang_animora_sql.mjs`. Script gốc có lệnh tạo lại `AnimoraDB`, nên cần đổi tên đích trong bản dùng để kiểm thử.
