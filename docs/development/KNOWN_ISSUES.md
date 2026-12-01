# Known issues và các điểm cần quyết định

Ngày 30/11/2026. `Mở` không có nghĩa đã tái hiện trong phiên này; tách bằng chứng tĩnh, lịch sử và kết quả chạy mới.

| ID | Vấn đề và bằng chứng | Tác động / bước xác minh | Trạng thái |
|---|---|---|---|
| KI-01 | `data-platform/pipeline/extract.py` chọn `public.branches.city`, V1 định nghĩa branches không có cột; [regression](../architecture/10-testing-and-acceptance-strategy.md) báo batch thất bại. | ETL thật bị chặn; owner Data Platform xác nhận schema nguồn và sửa trong task được giao, chạy lại trên DB riêng. | Mở; kiểm chứng source và báo cáo lịch sử |
| KI-02 | [Regression](../architecture/10-testing-and-acceptance-strategy.md) ghi lệch ngày tạo/thanh toán, UPSERT thay nhóm ngày, thiếu snapshot cutoff. | Chốt grain/cutoff, kiểm thử nhiều tenant/branch, qua ngày, batch bổ sung và replay; không kết luận từ fixture. | Mở; theo báo cáo lịch sử |
| KI-03 | POS/session/report/team dùng workspace local bên cạnh API; `frontend/src/shared/store/workspace.tsx`. | Có thể hiển thị giao dịch/branch không khớp DB; trace từng thao tác và kiểm tra reload/tab mới, không xóa localStorage người dùng. | Mở |
| KI-04 | Docker named pipe từ chối truy cập trong sandbox; Graphify CLI trỏ Python cũ. | Ngày 30/11 đã kết nối Docker ngoài sandbox, Graphify chưa được sửa hoặc kiểm tra lại. | Docker có cách chạy; Graphify còn mở |
| KI-05 | `spring.flyway.validate-on-migrate=false` và Compose tắt validation; migrations hiện V1–V13. | Không giả định checksum được kiểm tra khi startup; xác minh riêng trên DB test, xử lý mismatch không sửa lịch sử DB đang dùng. | Mở |
| KI-06 | [UAT 19/11](../project-management/UAT-REPORT-WBS-7.2.md) ghi 100%; [regression 26/11](../architecture/10-testing-and-acceptance-strategy.md) ghi batch thất bại. README và `resources/README.md` khác về kết nối sơ đồ. | Đối chiếu phạm vi, phiên bản và bằng chứng; không coi báo cáo cũ là gate hiện tại. | Mở |
| KI-07 | `contracts/README.md` ghi Spring Boot 3, `backend/pom.xml` dùng 4.1.1; contract chưa có OpenAPI versioned theo README. | Đối chiếu endpoint/DTO/method và chốt nguồn hợp đồng. | Mở |
| KI-08 | Audit trước có cảnh báo Vite WebSocket port 24678; host Node v24. Ngày 30/11 chạy lại Node 22 trong container riêng: build và 52/52 test thành công. | Test riêng không chứng minh cổng host 24678 luôn trống hoặc Node host đáp ứng Node 22. | Node 22 test đạt; trạng thái cổng host cần kiểm tra khi dùng host |
| KI-09 | `NFR-PERF-01` yêu cầu p95 <300 ms, báo cáo thăm dò chưa có tải chuẩn được chốt. | Thống nhất workload trước khi nghiệm thu hiệu năng. | Mở |
| KI-10 | 30/11: `npm audit` báo `follow-redirects` 1.16.1, 1 high, [GHSA-mrwp-f3q8-3g9p](https://github.com/advisories/GHSA-mrwp-f3q8-3g9p). | Lockfile đã cập nhật riêng 1.16.3, Node 22 npm ci/audit/build/test đạt; reviewer kiểm tra diff. | Đã xử lý trong working tree; chờ review |
| KI-11 | 30/11: 8080 và 5173 đã được dịch vụ hiện hữu sử dụng; Docker sandbox bị từ chối pipe nhưng chạy được khi cấp quyền; frontend tmpfs noexec lần đầu gây `tsc: Permission denied`, chạy lại tmpfs exec thành công. | Vận hành: giữ dịch vụ hiện hữu, dùng namespace test riêng hoặc phối hợp khi cần cổng mặc định; không coi lỗi sandbox là daemon hỏng. | Mở về xung đột cổng; đã có cách kiểm tra cách ly |
| KI-12 | F00 restart PostgreSQL/backend, dữ liệu tenant mẫu giữ nguyên; cleanup container/volume test đã được kiểm tra. Lệnh dọn 3 file tạm cục bộ bị policy chặn. | File không được Git theo dõi, không thấy credential theo scan giới hạn và không thấy tham chiếu build/runtime; cleanup thủ công các file trong [ACTIVE_FEATURE](ACTIVE_FEATURE.md) khi có thể. | NON-BLOCKING; người dùng chấp nhận ngoại lệ AC07 ngày 01/12 |
| KI-13 | Graphify CLI vẫn trỏ Python runtime cũ; query/update exit 1 trong F00. | Môi trường tooling; cần sửa cài đặt Graphify riêng trước tác vụ code tiếp theo. Không coi graph hiện tại đã refresh. | Mở |
| KI-14 | Backend test log có mật khẩu development do Spring Security tạo; SonarQube chặn một lần đọc log có thông tin nhạy cảm. | Không ghi hoặc chia sẻ log thô; đánh giá cấu hình log/bảo mật trong F01/F03, không suy ra đã lộ secret production. | Mở; F01/F03 |
| KI-15 | 01/12: `npm audit` exit 1, 2 high liên quan React Router 7.18.4: [GHSA-2rq8-3rm6-2w8f](https://github.com/advisories/GHSA-2rq8-3rm6-2w8f) và [GHSA-qhgm-jj2j-75wj](https://github.com/advisories/GHSA-qhgm-jj2j-75wj); cả hai ghi bản vá 7.18.5. | Source dùng SPA `BrowserRouter`/`createRoot`, Nginx tĩnh; chưa thấy chế độ framework/SSR/RSC trong phạm vi đã kiểm tra. Chưa chứng minh không thể khai thác; theo dõi nhiệm vụ dưới bảng. | Mở; NON-BLOCKING F00 theo đánh giá sơ bộ và quyết định người dùng |

## Nhiệm vụ bảo mật SEC-01 — React Router

- Owner: frontend/security, cần nhóm phân công cụ thể; reviewer: thành viên còn lại.
- Xác nhận chế độ deploy thực tế, đường đi dữ liệu và điều kiện khai thác của cả hai advisory; đánh giá mức độ ảnh hưởng và ghi bằng chứng.
- Đề xuất nâng tối thiểu lên bản đã vá tương thích, kiểm tra lockfile, `npm ci`, audit, build và regression liên quan; không tự thay đổi ngoài task được giao.
- Đóng nhiệm vụ khi có kết quả review và bằng chứng hoặc quyết định chấp nhận rủi ro của người có thẩm quyền. Nhiệm vụ này không đánh dấu advisory đã hết ảnh hưởng.
