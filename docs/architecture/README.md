# Hệ Thống Quản Lý Đa Ngành (Multi-Industry Management Platform)
## Bộ Tài Liệu Kiến Trúc & Thiết Kế Hệ Thống (Architecture & System Design Documentation)

> **Dự án:** Multi-Industry Management Platform  
> **Cấp độ kiến trúc:** Level 2 — Nền tảng Quản lý Có Cấu hình hóa (Configurable Management Platform)  
> **Giai đoạn:** Baseline Phân tích Thiết kế đã thông qua (Ready for Project Structure & Implementation)

---

## 🌟 Tài Liệu Phân Tích & Thiết Kế Hệ Thống Toàn Diện (Master SAD)

* 📘 [**TÀI LIỆU PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG CHUẨN (SYSTEM ANALYSIS AND DESIGN DOCUMENT - SAD .PDF)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/system-analysis-and-design/system-analysis-and-design.pdf) ([Mã nguồn LaTeX](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/system-analysis-and-design/system-analysis-and-design.tex))  
  *Văn bản kỹ thuật tổng thể gồm 9 chương: Phân tích bài toán, Mô hình Ca sử dụng (Use Case Specs), Biểu đồ hoạt động, Kiến trúc Modular Monolith, Biểu đồ tuần tự (Sequence Diagrams), Biểu đồ lớp (Class Diagrams), Lược đồ CSDL chi tiết (DDL), Hợp đồng REST API (RFC 7807), Thiết kế Bảo mật Multi-tenant và Ma trận truy vết.*

---

## 📚 Bộ Hồ Sơ Đặc Tả Kiến Trúc Chuyên Đề (Architecture Deliverables)

1. [**01. Phạm Vi Dự Án & Đặc Tả Yêu Cầu (Project Scope & Requirements)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/01-project-scope-and-requirements.md)
   * Tuyên bố tầm nhìn, định vị ranh giới sản phẩm Level 2, so sánh chi tiết F&B vs Entertainment, danh mục yêu cầu chức năng (`REQ-***`) và phi chức năng (`NFR-***`).

2. [**02. Mô Hình Miền Nghiệp Vụ (Domain Model)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/02-domain-model.md)
   * Từ điển thuật ngữ (Domain Glossary), phân định ranh giới ngữ cảnh (Bounded Contexts), Aggregate Roots, Value Objects (`Money`, `TimeWindow`), bất biến miền cốt lõi.

3. [**03. Quy Trình Nghiệp Vụ & Máy Trạng Thái (Workflows & State Machines)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/03-business-workflows-and-state-machines.md)
   * Vòng đời và ma trận chuyển đổi FSM cho Tài nguyên, Phiên, Đơn hàng, Thanh toán và giải pháp chống xung đột tương tranh.

4. [**04. Kiến Trúc Hệ Thống (System Architecture)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/04-system-architecture.md)
   * Biện luận Modular Monolith, C4 Context, C4 Container, phân ranh giới gói và quy tắc giao tiếp giữa các module.

5. [**05. Thiết Kế Cơ Sở Dữ Liệu (Database Design)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/05-database-design.md)
   * Lược đồ quan hệ (ERD), DDL chi tiết, khóa ngoại, Partial Unique Index `uq_active_resource_session`, chiến lược Flyway `V1` - `V6`.

6. [**06. Hợp Đồng Giao Diện Lập Trình (API Contracts)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/06-api-contracts.md)
   * Danh mục REST API theo chuẩn RFC 7807 (ProblemDetail), DTOs Request/Response mẫu của các phân hệ.

7. [**07. Động Cơ Cấu Hình, Định Giá & Máy Trạng Thái (Config, Pricing & FSM Engine)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/07-configuration-pricing-and-workflow-engine.md)
   * JSON Schema cấu hình mẫu ngành, công thức định giá `TIME_BASED`, cấu hình FSM có ràng buộc và quy trình kích hoạt nguyên tử.

8. [**08. Bảo Mật & Yêu Cầu Phi Chức Năng (Security & Non-Functional Requirements)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/08-security-and-nonfunctional-requirements.md)
   * Spring Security JWT, cách ly Tenant qua Context Holder, ma trận khóa dòng/phiên bản và yêu cầu hiệu năng P95 < 300ms.

9. [**09. Kỹ Thuật Dữ Liệu & Báo Cáo Phân Tích (Data Engineering & Reporting)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/09-data-engineering-and-reporting.md)
   * Phân hệ Data Engineering: Mô hình Star Schema tại schema `analytics`, Python ETL tăng dần, kiểm tra chất lượng và nạp lũy thừa.

10. [**10. Chiến Lược Kiểm Thử & Nghiệm Thu (Testing & Acceptance Strategy)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/10-testing-and-acceptance-strategy.md)
    * Kim tự tháp kiểm thử, Testcontainers PostgreSQL, đối chiếu xác thực 14 kịch bản kiến trúc bắt buộc (A đến N) và tiêu chuẩn DoD.

11. [**11. Sổ Bộ Quyết Định & Cổng Sẵn Sàng Triển Khai (Decisions & Readiness Gate)**](file:///d:/HKDN/05_PROJECT/multi-industry-management-platform/docs/architecture/11-implementation-readiness-and-decisions.md)
    * Sổ bộ 8 quyết định kiến trúc trọng yếu (ADR-001 đến ADR-008), Cổng sẵn sàng triển khai (Readiness Gate) và lộ trình 7 Sprint.

12. [**12. Sơ đồ mặt bằng bàn/phòng (Resource Floor Plans)**](12-resource-floor-plans.md)
    * Editor/viewer theo chi nhánh và khu vực, mô hình bố trí, quy tắc kiểm tra và đề xuất lưu trữ/API/phân quyền cho BE; FE hiện lưu demo tại trình duyệt.
