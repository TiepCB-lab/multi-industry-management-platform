# Hệ Thống Quản Lý Đa Ngành (Multi-Industry Management Platform)
## Bộ Tài Liệu Kiến Trúc & Thiết Kế Hệ Thống (Architecture & System Design Documentation)

> **Dự án:** Multi-Industry Management Platform
> **Cấp độ kiến trúc:** Level 2 — Nền tảng Quản lý Có Cấu hình hóa (Configurable Management Platform)
> **Giai đoạn:** Dự án đang phát triển; tài liệu chuyên đề có cả thiết kế gốc và ghi chú triển khai. Với trạng thái thực tế, đối chiếu source, migration và ghi chú cập nhật trong từng tài liệu.

---

## 🌟 Tài Liệu Phân Tích & Thiết Kế Hệ Thống Toàn Diện (Master SAD)

> **Lưu ý khi chuẩn bị nghiệm thu:** Bản SAD PDF và nguồn LaTeX là tài liệu thiết kế lịch sử, chưa được cập nhật và đối chiếu toàn bộ với phiên bản hiện tại. Chẳng hạn, tài liệu còn nhắc `WorkspaceProvider` của frontend cũ. Không dùng riêng bản này để khẳng định chức năng, schema hay kết quả kiểm thử hiện hành; đối chiếu thêm tài liệu chuyên đề, source, migration và bằng chứng kiểm thử thực tế. Việc biên soạn lại SAD để bàn giao chưa nằm trong lần rà soát này.

* 📘 [**TÀI LIỆU PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG CHUẨN (SYSTEM ANALYSIS AND DESIGN DOCUMENT - SAD .PDF)**](../system-analysis-and-design/system-analysis-and-design.pdf) ([Mã nguồn LaTeX](../system-analysis-and-design/system-analysis-and-design.tex))
  *Văn bản kỹ thuật tổng thể gồm 9 chương: Phân tích bài toán, Mô hình Ca sử dụng (Use Case Specs), Biểu đồ hoạt động, Kiến trúc Modular Monolith, Biểu đồ tuần tự (Sequence Diagrams), Biểu đồ lớp (Class Diagrams), Lược đồ CSDL chi tiết (DDL), Hợp đồng REST API (RFC 7807), Thiết kế Bảo mật Multi-tenant và Ma trận truy vết.*

---

## 📚 Bộ Hồ Sơ Đặc Tả Kiến Trúc Chuyên Đề (Architecture Deliverables)

1. [**01. Phạm Vi Dự Án & Đặc Tả Yêu Cầu (Project Scope & Requirements)**](01-project-scope-and-requirements.md)
   * Tuyên bố tầm nhìn, định vị ranh giới sản phẩm Level 2, so sánh chi tiết F&B vs Entertainment, danh mục yêu cầu chức năng (`REQ-***`) và phi chức năng (`NFR-***`).

2. [**02. Mô Hình Miền Nghiệp Vụ (Domain Model)**](02-domain-model.md)
   * Từ điển thuật ngữ (Domain Glossary), phân định ranh giới ngữ cảnh (Bounded Contexts), Aggregate Roots, Value Objects (`Money`, `TimeWindow`), bất biến miền cốt lõi.

3. [**03. Quy Trình Nghiệp Vụ & Máy Trạng Thái (Workflows & State Machines)**](03-business-workflows-and-state-machines.md)
   * Vòng đời và ma trận chuyển đổi FSM cho Tài nguyên, Phiên, Đơn hàng, Thanh toán và giải pháp chống xung đột tương tranh.

4. [**04. Kiến Trúc Hệ Thống (System Architecture)**](04-system-architecture.md)
   * Biện luận Modular Monolith, C4 Context, C4 Container, phân ranh giới gói và quy tắc giao tiếp giữa các module.

5. [**05. Thiết Kế Cơ Sở Dữ Liệu (Database Design)**](05-database-design.md)
   * Lược đồ quan hệ (ERD), DDL lịch sử, khóa ngoại, Partial Unique Index `uq_active_resource_session` và ghi chú migration đến V23.

6. [**06. Hợp Đồng Giao Diện Lập Trình (API Contracts)**](06-api-contracts.md)
   * Danh mục REST API theo chuẩn RFC 7807 (ProblemDetail), DTOs Request/Response mẫu của các phân hệ.

7. [**07. Động Cơ Cấu Hình, Định Giá & Máy Trạng Thái (Config, Pricing & FSM Engine)**](07-configuration-pricing-and-workflow-engine.md)
   * JSON Schema cấu hình mẫu ngành, công thức định giá `TIME_BASED`, cấu hình FSM có ràng buộc và quy trình kích hoạt nguyên tử.

8. [**08. Bảo Mật & Yêu Cầu Phi Chức Năng (Security & Non-Functional Requirements)**](08-security-and-nonfunctional-requirements.md)
   * Spring Security JWT, cách ly Tenant qua Context Holder, ma trận khóa dòng/phiên bản và yêu cầu hiệu năng P95 < 300ms.

9. [**09. Kỹ Thuật Dữ Liệu & Báo Cáo Phân Tích (Data Engineering & Reporting)**](09-data-engineering-and-reporting.md)
   * Phân hệ Data Engineering: Mô hình Star Schema tại schema `analytics`, Python ETL tăng dần, kiểm tra chất lượng và nạp lũy thừa.

10. [**10. Chiến Lược Kiểm Thử & Nghiệm Thu (Testing & Acceptance Strategy)**](10-testing-and-acceptance-strategy.md)
    * Chiến lược kiểm thử, kịch bản kiến trúc A đến N và các kết quả có ghi thời điểm; đối chiếu cấu hình CI và báo cáo chạy thực tế để biết bằng chứng hiện hành.

11. [**11. Sổ Bộ Quyết Định & Cổng Sẵn Sàng Triển Khai (Decisions & Readiness Gate)**](11-implementation-readiness-and-decisions.md)
    * Sổ bộ 8 quyết định kiến trúc trọng yếu (ADR-001 đến ADR-008), Cổng sẵn sàng triển khai (Readiness Gate) và lộ trình 7 Sprint.

12. [**12. Sơ đồ mặt bằng bàn/phòng (Resource Floor Plans)**](12-resource-floor-plans.md)
    * Editor/viewer theo chi nhánh và khu vực, mô hình bố trí, lưu trữ backend, API và phân quyền.
