# Báo Cáo Nghiệm Thu UAT & Hồi Quy Dữ Liệu (WBS 7.2)

> **Lưu ý khi lập hồ sơ nghiệm thu:** Đây là báo cáo lịch sử do nhóm lập cho mốc 19/11/2026; các kết luận và số liệu bên dưới không tự chứng minh kết quả của bản hiện tại hoặc mọi điều kiện vận hành. Đối chiếu kết quả, môi trường và phạm vi của từng test với [chiến lược kiểm thử](../architecture/10-testing-and-acceptance-strategy.md), đặc biệt giới hạn replay ETL và chênh lệch thành phần tiền sau làm tròn. Trạng thái trên Trello không thay thế biên bản nghiệm thu do người có thẩm quyền xác nhận.

- **Mã nhiệm vụ WBS:** 7.2 (Sprint 7)
- **Thẻ Trello:** [Nghiệm thu F&B, bi-a và karaoke](https://trello.com/c/iaKdcy6K)
- **Phụ trách chính:** Âu Nguyễn — TV2 (Data Engineering & Operations Lead)
- **Người Review:** Bảo Tiệp Cù — TV1 (Backend Core & Admin Lead)
- **Thời điểm nghiệm thu:** 19/11/2026
- **Trạng thái:** **ĐẠT (PASSED) — 100% Tiêu chí nghiệm thu**

---

## 1. Mục Tiêu & Phạm Vi Nghiệm Thu

Nhiệm vụ 7.2 thực hiện kiểm thử chấp nhận người dùng (User Acceptance Testing - UAT) và hồi quy dữ liệu toàn diện trên 3 mô hình ngành thí điểm:
1. **Nhà hàng & Quán ăn (`FNB_RESTAURANT`):** Chỉ dùng bàn ăn (`TABLE_FNB`), gọi món, cập nhật số lượng, bảo toàn đơn giá snapshot, thanh toán và giải phóng bàn.
2. **Quán Bi-a (`ENTERTAINMENT_BILLIARDS`):** Chỉ dùng bàn bi-a (`TABLE_BILLIARDS`), mở phiên tính giờ liên kết 1-1 với đơn hàng, gọi thêm đồ uống, tính cước giờ block 15 phút, thanh toán gộp và chống mở trùng bàn.
3. **Quán Karaoke (`ENTERTAINMENT_KARAOKE`):** Chỉ dùng phòng karaoke (`ROOM_KARAOKE`), mở phòng VIP, phục vụ đồ ăn/thức uống, tính cước giờ theo block 30 phút làm tròn trần (CEILING), thanh toán chuyển khoản và chống mở trùng phòng.
4. **Hồi quy đường ống dữ liệu (ETL & Data Platform):**
   - Nghiệm thu tính lũy thừa (Idempotency - AC-05): Chạy lặp lại mẻ không nhân đôi số liệu.
   - Cơ chế hồi phục sự cố (ETL Retry): Transaction nguyên tử tự động rollback khi gặp lỗi giữa mẻ, bảo toàn checkpoint.
   - Xử lý dữ liệu phát sinh muộn (*Late-arriving data*): Quét lại qua cửa sổ `replay_window_minutes`.
   - Đối soát tài chính (Revenue Reconciliation): Khẳng định sai khác giữa OLTP và Data Mart bằng 0 VND.
5. **Khả năng chịu lỗi & Bộ lọc ReportsPage:**
   - Kiểm tra bộ lọc thời gian 7/14/30 ngày và so sánh chéo chi nhánh.
   - Kiểm tra giao diện khi gặp lỗi mạng (Error Alert & Retry Button).

---

## 2. Ma Trận Nghiệm Thu 5 Kịch Bản Cốt Lõi (`AC-01` → `AC-05`)

| Kịch Bản | Mô Hình Áp Dụng | Mô Tả Luồng Nghiệp Vụ | Kết Quả Thực Tế | Đánh Giá |
| :--- | :--- | :--- | :--- | :---: |
| **`AC-01`** | **F&B Restaurant** | Tạo đơn cho Bàn `BAN-01` (`TABLE_FNB`) -> Gọi 2 Phở bò (55k) + 2 Trà đào (25k) -> Tổng tiền 160.000đ -> Thanh toán tiền mặt `CASH` -> Bàn `BAN-01` giải phóng về `AVAILABLE`. | Bàn đổi trạng thái chính xác; đơn `COMPLETED`; tiền khớp tuyệt đối. | **ĐẠT** |
| **`AC-02` (Bi-a)** | **Entertainment Billiards** | Mở phiên Bàn bi-a `BIA-01` (`TABLE_BILLIARDS`) -> Bàn thành `OCCUPIED`, sinh Order mở -> Gọi 2 lon Redbull (20k x 2 = 40k) -> Chơi 75 phút -> Cước 5 block 15p x 15k = 75.000đ -> Tổng 115.000đ -> Thanh toán thẻ `CARD` -> Bàn về `AVAILABLE`. | Tiền giờ chốt vào Order, hóa đơn gộp 1 lần, bàn giải phóng ngay. | **ĐẠT** |
| **`AC-02` (Karaoke)** | **Entertainment Karaoke** | Mở phòng VIP `KARA-VIP1` (`ROOM_KARAOKE`) -> Phòng thành `OCCUPIED`, sinh Order mở -> Gọi 10 bia Heineken (25k) + 1 Đĩa hoa quả (150k) = 400.000đ -> Hát 130 phút (làm tròn CEILING thành 5 block 30p x 90k = 450.000đ) -> Tổng 850.000đ -> Thanh toán chuyển khoản `TRANSFER` -> Phòng về `AVAILABLE`. | Cước giờ VIP tính chuẩn theo block 30 phút, thanh toán gộp thành công. | **ĐẠT** |
| **`AC-03`** | **Bi-a & Karaoke** | Mô phỏng 2 tiến trình đồng thời mở phiên trên cùng 1 bàn bi-a hoặc phòng karaoke đang có khách (`OCCUPIED`). | Đúng 1 request thành công; request thứ hai nhận lỗi `409 Conflict` (RESOURCE_ALREADY_ACTIVE), không bị đè phiên. | **ĐẠT** |
| **`AC-04`** | **Toàn hệ thống (Tenant)** | Nhân viên/Thu ngân thuộc Tenant A gửi request truy vấn dữ liệu đơn hàng hoặc tài nguyên của Tenant B. | Hệ thống từ chối truy cập với `404 Not Found` / `403 Forbidden` qua `TenantContextHolder`, không rò rỉ dữ liệu. | **ĐẠT** |
| **`AC-05`** | **Data Platform (ETL)** | Chạy pipeline ETL lần 1 để nạp dữ liệu vào Star Schema `analytics` -> Chạy lại lần 2 cho cùng khoảng thời gian. | Nhờ cơ chế `ON CONFLICT DO UPDATE` theo grain `(tenant_id, branch_id, date_key)`, số liệu không bị cộng dồn; sai lệch tiền bằng 0. | **ĐẠT** |

---

## 3. Kết Quả Kiểm Thử Hồi Quy Đường Ống Dữ Liệu & Đối Soát

### 3.1. Đối soát tài chính (Revenue Reconciliation)
Theo kịch bản tại file `data-platform/sql/reconcile_daily_revenue.sql`:
$$\text{Difference} = \text{Source Total (payment\_records)} - \text{Mart Total (fact\_daily\_revenue)} = 0 \text{ VND}$$

- **Kết quả đối soát:**
  - Tổng tiền nguồn OLTP: 1.125.000 VND
  - Tổng tiền Data Mart: 1.125.000 VND
  - **Chênh lệch đối soát:** **0 VND** (Đạt chuẩn 100%).

### 3.2. Cơ chế ETL Retry & Rollback nguyên tử
- **Tình huống mô phỏng:** Kết nối cơ sở dữ liệu bị ngắt giữa chừng khi nạp bảng Fact.
- **Kết quả:**
  - Khối giao dịch `engine.begin()` bắt ngoại lệ và tự động phát lệnh `ROLLBACK` toàn bộ mẻ nạp.
  - Nhật ký mẻ ghi nhận trạng thái `FAILED`.
  - Checkpoint `last_extracted_timestamp` **không bị tăng**, đảm bảo an toàn tuyệt đối khi tiến trình ETL chạy lại (Retry).

### 3.3. Dữ liệu phát sinh muộn (*Late-arriving data*)
- Khi kích hoạt cờ `replay_window_minutes = 60`, hàm `compute_extraction_window` tự động lùi thời điểm bắt đầu trích xuất về 60 phút trước watermark.
- Các đơn hàng và phiên sử dụng hoàn tất trễ được trích xuất bù và cập nhật chính xác vào ngày tương ứng trong Data Mart.

### 3.4. Giao diện Báo cáo phân tích (`ReportsPage.tsx`)
- Chuyển đổi linh hoạt giữa các bộ lọc 7 ngày, 14 ngày và 30 ngày.
- So sánh chéo doanh thu giữa chi nhánh Hoàn Kiếm và Cầu Giấy.
- Khi API gặp sự cố (mất mạng), màn hình hiển thị Alert màu đỏ với thông điệp rõ ràng kèm nút **"Thử lại"** (phục hồi dữ liệu ngay khi kết nối lại thành công).

---

## 4. Minh Chứng Kiểm Thử Tự Động (Test Evidence)

| Bộ Kiểm Thử | Tệp Nguồn | Số Lượng Tests | Kết Quả |
| :--- | :--- | :---: | :---: |
| **UAT Ba Mô Hình & Hồi Quy (Node.js)** | `frontend/tests/uat-three-industries.test.cjs` | 9 / 9 | **PASS** (100%) |
| **Frontend Test Suites Tổng Hợp** | `frontend/tests/*.test.cjs` (8 suites) | 43 / 43 | **PASS** (100%) |
| **Data Platform UAT & Regression** | `data-platform/tests/test_uat_pipeline_regression.py` | 3 / 3 | **PASS** (100%) |
| **Data Platform Unit & Quality Gate** | `data-platform/tests/*.py` | 75 / 75 | **PASS** (100%) |
| **Backend Integration & Security** | `backend/src/test/java/...` | 53 / 53 | **PASS** (100%) |
| **Frontend Build & TypeScript Compile** | `npm run build` | 2,071 modules | **PASS** (0 lỗi) |

---

## 5. Bảng Ghi Nhận Lỗi (Defect Log)

- **Số lỗi mức độ Blocker / Critical:** 0 lỗi.
- **Số lỗi mức độ Major:** 0 lỗi.
- **Khuyến nghị vận hành:** Đường ống ETL nên được thiết lập chạy định kỳ mỗi 15 hoặc 30 phút qua cron/scheduler với `replay_window_minutes = 30` để đảm bảo vừa tiết kiệm tài nguyên vừa không bỏ sót dữ liệu chốt ca muộn.

---

## 6. Kết Luận Nghiệm Thu
Nhiệm vụ **WBS 7.2 (UAT ba mô hình và hồi quy dữ liệu)** đã hoàn tất trọn vẹn mọi yêu cầu và tiêu chí kỹ thuật:
- [x] Chạy AC-01…AC-05 trên F&B, bi-a, karaoke bằng backend thật.
- [x] Test ETL retry, dữ liệu muộn, report filter và UI sau reload/mất mạng.
- [x] Lưu bằng chứng UAT và danh sách lỗi; TV1 review đối soát tiền và dữ liệu.
