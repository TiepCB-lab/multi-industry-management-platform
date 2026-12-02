# F03 — RBAC và cách ly dữ liệu

**Trạng thái:** F03 **VERIFIED theo xác nhận trực tiếp của người dùng ngày 02/12/2026**; F04 là active feature. Bằng chứng và giới hạn kiểm thử giữ nguyên: không mặc định API hoặc màn hình ngoài các trường hợp đã thử là an toàn; KI-23, KI-24 và KI-25 tiếp tục được theo dõi theo phạm vi thực tế tại [known issues](../KNOWN_ISSUES.md). Các trạng thái và checklist bên dưới là lịch sử, không ghi đè quyết định này. Yêu cầu và phạm vi: [roadmap](../FEATURE_ROADMAP.md), [active feature](../ACTIVE_FEATURE.md), [kiến trúc](../../architecture/01-project-scope-and-requirements.md).

## Bằng chứng tạm thời — 01/12/2026

- Baseline `4adc3a0` cộng thay đổi chưa commit; DB PostgreSQL test độc lập đã xác nhận tại [active feature](../ACTIVE_FEATURE.md). Bộ test security/auth/management: 22 pass; sau thêm assertion cho API tài nguyên, riêng `AuthenticationLifecyclePostgresTest`: 7 pass, 0 fail/error/skip.
- Test dữ liệu cố ý gắn user với branch thuộc tenant khác: login, claim `branch_ids` và `/auth/me` không chứa branch đó; API tài nguyên theo branch trả 404. Khi branch hợp lệ bị vô hiệu hóa: profile dùng JWT cũ và login/token mới không chứa branch; API tài nguyên với JWT cũ trả 404. Đây là test trên PostgreSQL riêng, không chứng minh mọi endpoint.
- Runtime API test: owner đọc tenant mình HTTP 200, tenant khác 404; owner đọc branch mình 200, tenant khác 404; manager đọc branch được cấp 200 và branch khác 404; staff gọi API quản trị branch 403. Cần mở rộng test các role, endpoint và thay đổi quyền với JWT cũ.
- Regression resource/order/payment/session/dashboard/management trên DB riêng: 16 pass, 1 skip do thiếu biến `MIMP_DASHBOARD_ETL_CONTAINER`; không coi ETL hoặc toàn bộ tổ hợp đã được xác minh. Chi tiết lệnh tại [active feature](../ACTIVE_FEATURE.md).
- Các thay đổi dùng `UserRepository.findTenantBranchIds` trong auth và security context; branch membership sai tenant hoặc inactive không được cấp quyền mới. Chưa có migration ràng buộc membership và không sửa dữ liệu thật.

## Checklist người nghiệm thu — dự thảo, 0 mục được xác nhận

- [ ] Owner đăng nhập và chỉ thấy dữ liệu tenant của mình.
- [ ] Manager xem được branch được cấp và không xem được branch cùng tenant ngoài quyền.
- [ ] Nhân viên không gọi được API quản trị branch dành cho owner/manager.
- [ ] Owner tenant A không đọc hoặc sửa được dữ liệu tenant B bằng cách thay ID.
- [ ] Không truy cập được tài nguyên của branch ngoài quyền, kể cả khi đổi ID/header trong request.
- [ ] JWT cũ không giữ quyền sau khi user bị thu hồi membership branch.
- [ ] JWT cũ không truy cập được branch sau khi branch bị vô hiệu hóa.
- [ ] Membership bị gắn nhầm với branch tenant khác không xuất hiện trong phiên và không tạo quyền.
- [ ] Khi role đổi hoặc tài khoản bị vô hiệu hóa, API kiểm tra quyền hiện tại thay vì tin claim cũ.
- [ ] UI không hiển thị dữ liệu tenant/branch khác khi đổi phiên, reload hoặc chọn branch.
- [ ] Kiểm tra danh mục, tài nguyên và các API theo phạm vi đã duyệt không rò rỉ giữa tenant/branch.

Đây là checklist hướng dẫn review dự kiến, không phải xác nhận tất cả mục đã chạy. Cần mapping AC chi tiết, phạm vi API, test role/tenant âm, trình duyệt và SonarQube từng file trước khi trình người dùng nghiệm thu. System Admin provisioning và sửa POS/payment/ETL ngoài phạm vi.
