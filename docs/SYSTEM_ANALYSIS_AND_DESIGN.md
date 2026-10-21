# TÀI LIỆU PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG
## (SYSTEM ANALYSIS AND DESIGN DOCUMENT - SAD)
### Dự án: Nền Tảng Quản Lý Đa Ngành (Multi-Industry Management Platform)

---

| Thông Tin Tài Liệu | Chi Tiết |
| :--- | :--- |
| **Tên dự án** | Multi-Industry Management Platform (Nền tảng Quản lý Đa ngành) |
| **Mã tài liệu** | `MIMP-SAD-v1.0` |
| **Phiên bản** | `1.0.0 (Baseline Approval)` |
| **Ngày lập** | 21/10/2026 |
| **Tác giả** | Hội đồng Kiến trúc & Kỹ nghệ Phần mềm Đa chức năng |
| **Mục tiêu tài liệu** | Làm kim chỉ nam kỹ thuật chuẩn xác, liên kết từ phân tích nghiệp vụ, mô hình ca sử dụng (Use Case), biểu đồ hoạt động/tuần tự, thiết kế kiến trúc phân lớp, lược đồ CSDL vật lý đến đặc tả API trước khi xây dựng cấu trúc mã nguồn. |

---

# MỤC LỤC TỔNG THỂ

1. [CHƯƠNG 1: TỔNG QUAN HỆ THỐNG & MÔ TẢ BÀI TOÁN](#chương-1-tổng-quan-hệ-thống--mô-tả-bài-toán)
2. [CHƯƠNG 2: PHÂN TÍCH YÊU CẦU NGHIỆP VỤ & CA SỬ DỤNG (SYSTEM ANALYSIS)](#chương-2-phân-tích-yêu-cầu-nghiệp-vụ--ca-sử-dụng-system-analysis)
3. [CHƯƠNG 3: THIẾT KẾ KIẾN TRÚC TỔNG THỂ (SYSTEM ARCHITECTURE DESIGN)](#chương-3-thiết-kế-kiến-trúc-tổng-thể-system-architecture-design)
4. [CHƯƠNG 4: THIẾT KẾ ĐỘNG - BIỂU ĐỒ TUẦN TỰ (DYNAMIC DESIGN & SEQUENCE DIAGRAMS)](#chương-4-thiết-kế-động---biểu-đồ-tuần-tự-dynamic-design--sequence-diagrams)
5. [CHƯƠNG 5: THIẾT KẾ TĨNH - BIỂU ĐỒ LỚP CHI TIẾT (STATIC DESIGN & CLASS DIAGRAMS)](#chương-5-thiết-kế-tĩnh---biểu-đồ-lớp-chi-tiết-static-design--class-diagrams)
6. [CHƯƠNG 6: THIẾT KẾ CƠ SỞ DỮ LIỆU VẬT LÝ & DATA MART (DATABASE DESIGN)](#chương-6-thiết-kế-cơ-sở-dữ-liệu-vật-lý--data-mart-database-design)
7. [CHƯƠNG 7: THIẾT KẾ HỢP ĐỒNG GIAO DIỆN REST API (RESTFUL API DESIGN)](#chương-7-thiết-kế-hợp-đồng-giao-diện-rest-api-restful-api-design)
8. [CHƯƠNG 8: THIẾT KẾ BẢO MẬT & KIỂM SOÁT ĐA NGƯỜI THUÊ (SECURITY DESIGN)](#chương-8-thiết-kế-bảo-mật--kiểm-soát-đa-người-thuê-security-design)
9. [CHƯƠNG 9: MA TRẬN TRUY VẾT & BẢN ĐỒ CẤU TRÚC DỰ ÁN (TRACEABILITY & SKELETON)](#chương-9-ma-trận-truy-vết--bản-đồ-cấu-trúc-dự-án-traceability--skeleton)

---

# CHƯƠNG 1: TỔNG QUAN HỆ THỐNG & MÔ TẢ BÀI TOÁN

## 1.1. Bối Cảnh & Mục Tiêu Dự Án
Các doanh nghiệp dịch vụ vừa và nhỏ (SMBs) tại Việt Nam — bao gồm Nhà hàng, Quán Cafe (ngành F&B) và Quán Bi-a, Karaoke (ngành Dịch vụ Giải trí) — đối mặt với sự phân mảnh lớn về phần mềm. Các hệ thống hiện nay thường hoặc là phần mềm đóng gói cứng nhắc cho một ngành duy nhất, hoặc là các nền tảng ERP/No-code quá phức tạp, cồng kềnh và đắt đỏ.

**Mục tiêu hệ thống:** Xây dựng nền tảng **Multi-Industry Management Platform** đạt chuẩn **Cấp độ 2 (Configurable Management Platform)** với:
* **Lõi nghiệp vụ dùng chung (Shared Business Core):** Tái sử dụng tối đa năng lực quản lý định danh, người dùng, phân quyền chi nhánh, danh mục sản phẩm, đơn hàng, hạch toán giao dịch và báo cáo tổng hợp.
* **Tùy biến có ranh giới (Bounded Customization):** Hỗ trợ cấu hình bật/tắt module, cấu hình loại tài nguyên phục vụ (Bàn ăn, Bàn Bi-a, Phòng Karaoke), chiến lược định giá (Cố định theo món vs Tính cước theo thời gian), và mẫu quy trình chuyển đổi trạng thái (FSM) mà **không cần biên dịch lại mã nguồn**.

## 1.2. Phân Tích So Sánh Hai Ngành Thí Điểm (Pilot Domains)

```mermaid
graph LR
    subgraph FNB ["Miền A: Ẩm Thực (F&B)"]
        F1["Tài nguyên: Bàn ăn / Quầy"]
        F2["Quy trình: Tạo đơn -> Thêm món -> Thanh toán"]
        F3["Định giá: FIXED_PRICE (theo món)"]
        F4["Thời gian: Khách ngồi không tính tiền giờ"]
    end

    subgraph Core ["LÕI DÙNG CHUNG (SHARED CORE)"]
        C1["Quản lý Doanh nghiệp & Chi nhánh"]
        C2["Xác thực JWT & Phân quyền RBAC"]
        C3["Danh mục Sản phẩm / Dịch vụ"]
        C4["Đơn hàng & Dòng hàng (Order/Items)"]
        C5["Thanh toán Mô phỏng (Simulated Payment)"]
        C6["Báo cáo Vận hành & Phân tích ETL"]
    end

    subgraph ENT ["Miền B: Giải Trí (Entertainment)"]
        E1["Tài nguyên: Bàn Bida / Phòng Karaoke"]
        E2["Quy trình: Mở phiên (1-1 Order) -> Chơi -> Thêm món -> Chốt giờ -> Thanh toán"]
        E3["Định giá: TIME_BASED (Cước giờ) + FIXED_PRICE (Món)"]
        E4["Thời gian: Bắt buộc & Độc quyền (1 Bàn chỉ có 1 Phiên active)"]
    end

    Core --> FNB
    Core --> ENT
```

---

# CHƯƠNG 2: PHÂN TÍCH YÊU CẦU NGHIỆP VỤ & CA SỬ DỤNG (SYSTEM ANALYSIS)

## 2.1. Phân Cấp & Kế Thừa Tác Nhân Hệ Thống (Actor Hierarchy & Specialization)

Theo chuẩn **UML 2.5 (OMG)**, các tác nhân (Actors) được tổ chức theo cấu trúc phân cấp kế thừa (Generalization/Specialization). Tác nhân con kế thừa toàn bộ quyền hạn và ca sử dụng của tác nhân cha, đồng thời bổ sung các quyền hạn chuyên biệt:

```mermaid
classDiagram
    direction TB
    class PlatformActor {
        <<Actor>>
        +Đăng nhập hệ thống()
        +Đổi mật khẩu()
    }

    class SystemAdmin {
        <<Actor>>
        +Quản trị Tenant()
        +Kích hoạt Industry Template()
    }

    class TenantActor {
        <<Actor>>
        +Xác thực phạm vi Tenant()
    }

    class BusinessOwner {
        <<Actor>>
        +Quản lý Chi nhánh()
        +Cấu hình Bảng giá & FSM()
        +Xem báo cáo toàn doanh nghiệp()
    }

    class BranchEmployee {
        <<Actor>>
        +Xác thực phạm vi Chi nhánh()
        +Xem danh sách Bàn / Phòng()
    }

    class BranchManager {
        <<Actor>>
        +Quản lý Nhân sự chi nhánh()
        +Quản lý Tài nguyên chi nhánh()
        +Duyệt hủy đơn / hủy phiên()
        +Xem báo cáo doanh thu chi nhánh()
    }

    class Cashier {
        <<Actor>>
        +Mở / Đóng Bàn bi-a()
        +Tạo Đơn hàng & Thêm món()
        +Ghi nhận Thanh toán()
    }

    class Staff {
        <<Actor>>
        +Phục vụ món ăn / nước uống()
        +Xem trạng thái bàn trống()
    }

    class SystemAutomatedActor {
        <<Actor>>
        +Thực thi theo lịch Cron()
    }

    class ETLRunner {
        <<Actor>>
        +Trích xuất dữ liệu mẻ (Batch Extract)()
        +Kiểm định chất lượng (Data Quality)()
        +Nạp dữ liệu Star Schema (Idempotent Load)()
    }

    PlatformActor <|-- SystemAdmin
    PlatformActor <|-- TenantActor
    TenantActor <|-- BusinessOwner
    TenantActor <|-- BranchEmployee
    BranchEmployee <|-- BranchManager
    BranchEmployee <|-- Cashier
    BranchEmployee <|-- Staff
    SystemAutomatedActor <|-- ETLRunner
```

### Bảng Đặc Tả Chi Tiết Các Tác Nhân (Actor Specifications)
| Mã Tác Nhân | Tên Tác Nhân (Actor) | Biểu Tượng | Vai Trò & Mục Tiêu Nghiệp Vụ | Phân Cấp Kế Thừa |
| :--- | :--- | :---: | :--- | :--- |
| `ACT-01` | **System Administrator** | 🛡️ Quản trị viên | Quản lý vòng đời Tenant (Khởi tạo, Khóa), kích hoạt các Mẫu ngành chuẩn (Industry Templates) nền tảng. | Kế thừa từ `PlatformActor` |
| `ACT-02` | **Business Owner** | 👔 Chủ doanh nghiệp | Toàn quyền quản trị Tenant: thiết lập cấu hình nghiệp vụ, chính sách giá, quản lý chi nhánh, xem báo cáo tổng hợp. | Kế thừa từ `TenantActor` |
| `ACT-03` | **Branch Manager** | 🧑‍💼 Quản lý chi nhánh | Quản lý trực tiếp hoạt động chi nhánh, điều phối tài nguyên bàn/phòng, phê duyệt các thao tác đặc quyền (Hủy đơn, Hủy phiên). | Kế thừa từ `BranchEmployee` |
| `ACT-04` | **Cashier** | 🧑‍💻 Thu ngân | Thao tác mở phiên, tạo đơn, thêm/sửa món, in tạm tính và ghi nhận thanh toán mô phỏng cho khách hàng. | Kế thừa từ `BranchEmployee` |
| `ACT-05` | **Staff** | 🧑‍🍳 Nhân viên phục vụ | Kiểm tra trạng thái bàn trống, gọi món bổ sung cho khách tại bàn, hỗ trợ khách hàng. | Kế thừa từ `BranchEmployee` |
| `ACT-06` | **ETL Runner** | 🤖 Hệ thống tự động | Tiến trình nền (Background Daemon) tự động trích xuất, biến đổi và nạp dữ liệu phân tích định kỳ. | Kế thừa từ `SystemAutomatedActor` |

---

## 2.2. Sơ Đồ Ca Sử Dụng Tổng Quát (Global System Context Use Case Diagram)

Sơ đồ thể hiện biên giới hệ thống (System Boundary), các tác nhân chính và 7 Khối Ca Sử Dụng Phân Hệ Cấp Cao (Use Case Packages):

```mermaid
flowchart LR
    classDef actorStyle fill:#eef2ff,stroke:#4338ca,stroke-width:2px,stroke-dasharray: 0,color:#1e1b4b,font-weight:bold;
    classDef packageStyle fill:#f8fafc,stroke:#0284c7,stroke-width:2px,stroke-dasharray: 4 2,color:#0369a1,font-weight:bold;

    subgraph SYSTEM_BOUNDARY [" HỆ THỐNG QUẢN LÝ ĐA NGÀNH (MULTI-INDUSTRY PLATFORM) "]
        direction TB
        PKG_AUTH(["📦 PKG-01: Định Danh & Quản Trị Doanh Nghiệp"]):::packageStyle
        PKG_CATALOG(["📦 PKG-02: Quản Lý Danh Mục & Bảng Giá"]):::packageStyle
        PKG_FNB(["📦 PKG-03: Vận Hành Ẩm Thực (F&B)"]):::packageStyle
        PKG_ENT(["📦 PKG-04: Vận Hành Dịch Vụ Giải Trí (Bi-a / Karaoke)"]):::packageStyle
        PKG_PAYMENT(["📦 PKG-05: Thanh Toán & Hóa Đơn"]):::packageStyle
        PKG_CONFIG(["📦 PKG-06: Động Cơ Cấu Hình & Bounded FSM"]):::packageStyle
        PKG_ANALYTICS(["📦 PKG-07: Báo Cáo & Kỹ Thuật Dữ Liệu ETL"]):::packageStyle
    end

    %% Các tác nhân chuẩn
    Admin["fa:fa-user-shield System Admin\n(Quản trị hệ thống)"]:::actorStyle
    Owner["fa:fa-user-tie Business Owner\n(Chủ doanh nghiệp)"]:::actorStyle
    Manager["fa:fa-user-cog Branch Manager\n(Quản lý chi nhánh)"]:::actorStyle
    Cashier["fa:fa-cash-register Cashier\n(Thu ngân)"]:::actorStyle
    Staff["fa:fa-user Staff\n(Nhân viên phục vụ)"]:::actorStyle
    ETLBot["fa:fa-robot ETL Runner\n(Tiến trình tự động)"]:::actorStyle

    %% Liên kết quan hệ
    Admin --- PKG_AUTH
    Admin --- PKG_CONFIG

    Owner --- PKG_AUTH
    Owner --- PKG_CATALOG
    Owner --- PKG_CONFIG
    Owner --- PKG_ANALYTICS

    Manager --- PKG_AUTH
    Manager --- PKG_FNB
    Manager --- PKG_ENT
    Manager --- PKG_PAYMENT
    Manager --- PKG_ANALYTICS

    Cashier --- PKG_FNB
    Cashier --- PKG_ENT
    Cashier --- PKG_PAYMENT

    Staff --- PKG_FNB
    Staff --- PKG_ENT

    ETLBot --- PKG_ANALYTICS
```

> 💡 **Mã nguồn PlantUML chuẩn quốc tế (OMG Standard):** Có thể sao chép để render ra biểu đồ người que (Stick Figures) và ellipse chuẩn 100%:
>
> ```plantuml
> @startuml Global_Use_Case_Diagram
> left to right direction
> skinparam packageStyle rectangle
> skinparam actorStyle awesome
> 
> actor "System Admin" as Admin
> actor "Business Owner" as Owner
> actor "Branch Manager" as Manager
> actor "Cashier" as Cashier
> actor "Staff" as Staff
> actor "ETL Runner" as ETLBot <<System>>
> 
> Manager <|-- Cashier
> Manager <|-- Staff
> 
> rectangle "Multi-Industry Management Platform" {
>   (PKG-01: Quản Trị Tổ Chức & Người Dùng) as PKG1
>   (PKG-02: Danh Mục Sản Phẩm & Bảng Giá) as PKG2
>   (PKG-03: Vận Hành Ẩm Thực F&B) as PKG3
>   (PKG-04: Vận Hành Dịch Vụ Giải Trí Bi-a/Karaoke) as PKG4
>   (PKG-05: Thanh Toán & Ghi Nhận Hóa Đơn) as PKG5
>   (PKG-06: Động Cơ Cấu Hình Mẫu Ngành & FSM) as PKG6
>   (PKG-07: Báo Cáo Phân Tích & ETL Data Mart) as PKG7
> }
> 
> Admin --> PKG1
> Admin --> PKG6
> Owner --> PKG1
> Owner --> PKG2
> Owner --> PKG6
> Owner --> PKG7
> Manager --> PKG3
> Manager --> PKG4
> Manager --> PKG5
> Manager --> PKG7
> Cashier --> PKG3
> Cashier --> PKG4
> Cashier --> PKG5
> Staff --> PKG3
> Staff --> PKG4
> ETLBot --> PKG7
> @enduml
> ```

---

## 2.3. Sơ Đồ Ca Sử Dụng Chi Tiết Từng Phân Hệ (Subsystem Use Case Diagrams)

### 2.3.1. Phân hệ 1: Quản trị Nền tảng, Doanh nghiệp & Định danh (Tenant & Identity)

```mermaid
flowchart LR
    classDef actorStyle fill:#eef2ff,stroke:#4338ca,stroke-width:2px,color:#1e1b4b,font-weight:bold;
    classDef ucStyle fill:#f0fdf4,stroke:#16a34a,stroke-width:2px,color:#14532d;
    classDef incStyle fill:#fefce8,stroke:#ca8a04,stroke-width:1.5px,stroke-dasharray: 3 3,color:#713f12;

    Admin["fa:fa-user-shield System Admin"]:::actorStyle
    Owner["fa:fa-user-tie Business Owner"]:::actorStyle
    Manager["fa:fa-user-cog Branch Manager"]:::actorStyle
    Employee["fa:fa-user Employee (User)"]:::actorStyle

    subgraph SUB_AUTH [" Phân Hệ Quản Trị Doanh Nghiệp & Định Danh "]
        UC_LOGIN(["UC-AUTH-01: Đăng nhập hệ thống"]):::ucStyle
        UC_VAL_JWT(["UC-AUTH-02: Xác thực Token & Tenant Context"]):::incStyle
        UC_CHANGE_PASS(["UC-AUTH-03: Đổi mật khẩu / Cập nhật hồ sơ"]):::ucStyle
        UC_MANAGE_TENANT(["UC-TEN-01: Quản trị Tenant (Khởi tạo / Khóa)"]):::ucStyle
        UC_MANAGE_BRANCH(["UC-TEN-02: Quản lý Chi nhánh (Branch CRUD)"]):::ucStyle
        UC_MANAGE_USERS(["UC-TEN-03: Quản lý Người dùng & Phân quyền Chi nhánh"]):::ucStyle
    end

    Employee --- UC_LOGIN
    Employee --- UC_CHANGE_PASS
    UC_LOGIN -.->|<<include>>| UC_VAL_JWT
    UC_CHANGE_PASS -.->|<<include>>| UC_VAL_JWT

    Admin --- UC_MANAGE_TENANT
    Owner --- UC_MANAGE_BRANCH
    Owner --- UC_MANAGE_USERS
    Manager --- UC_MANAGE_USERS
```

---

### 2.3.2. Phân hệ 2: Quản lý Danh mục & Bảng giá (Catalog & Pricing)

```mermaid
flowchart LR
    classDef actorStyle fill:#eef2ff,stroke:#4338ca,stroke-width:2px,color:#1e1b4b,font-weight:bold;
    classDef ucStyle fill:#f0fdf4,stroke:#16a34a,stroke-width:2px,color:#14532d;
    classDef incStyle fill:#fefce8,stroke:#ca8a04,stroke-width:1.5px,stroke-dasharray: 3 3,color:#713f12;

    Owner["fa:fa-user-tie Business Owner"]:::actorStyle
    Manager["fa:fa-user-cog Branch Manager"]:::actorStyle

    subgraph SUB_CATALOG [" Phân Hệ Danh Mục & Bảng Giá "]
        UC_MANAGE_ITEMS(["UC-CAT-01: Quản lý Mặt hàng (Món ăn / Đồ uống / Dịch vụ)"]):::ucStyle
        UC_CATEGORY(["UC-CAT-02: Phân nhóm Danh mục"]):::ucStyle
        UC_FIXED_PRICE(["UC-PRC-01: Thiết lập Bảng giá Cố định (Fixed Price)"]):::ucStyle
        UC_TIME_PRICE(["UC-PRC-02: Thiết lập Chính sách Cước giờ (Time-Based Pricing)"]):::ucStyle
        UC_VAL_PRICE(["UC-PRC-03: Kiểm tra Tính toàn vẹn Ràng buộc Giá"]):::incStyle
    end

    Owner --- UC_MANAGE_ITEMS
    Owner --- UC_CATEGORY
    Owner --- UC_FIXED_PRICE
    Owner --- UC_TIME_PRICE

    Manager --- UC_MANAGE_ITEMS
    Manager --- UC_CATEGORY

    UC_FIXED_PRICE -.->|<<include>>| UC_VAL_PRICE
    UC_TIME_PRICE -.->|<<include>>| UC_VAL_PRICE
```

---

### 2.3.3. Phân hệ 3: Vận hành Ẩm thực (F&B Operations)

```mermaid
flowchart LR
    classDef actorStyle fill:#eef2ff,stroke:#4338ca,stroke-width:2px,color:#1e1b4b,font-weight:bold;
    classDef ucStyle fill:#f0fdf4,stroke:#16a34a,stroke-width:2px,color:#14532d;
    classDef incStyle fill:#fefce8,stroke:#ca8a04,stroke-width:1.5px,stroke-dasharray: 3 3,color:#713f12;
    classDef extStyle fill:#fdf2f8,stroke:#db2777,stroke-width:1.5px,stroke-dasharray: 3 3,color:#831843;

    Cashier["fa:fa-cash-register Cashier (Thu ngân)"]:::actorStyle
    Staff["fa:fa-user Staff (Phục vụ)"]:::actorStyle

    subgraph SUB_FNB [" Phân Hệ Vận Hành Ẩm Thực (F&B) "]
        UC_OPEN_TABLE(["UC-FNB-01: Mở Bàn ăn / Tạo Đơn hàng F&B"]):::ucStyle
        UC_ADD_ITEM(["UC-FNB-02: Gọi món / Thêm mặt hàng vào Đơn"]):::ucStyle
        UC_SNAPSHOT(["UC-FNB-03: Chụp ảnh Giá lịch sử (Price Snapshot)"]):::incStyle
        UC_UPDATE_ITEM(["UC-FNB-04: Cập nhật số lượng / Hủy món"]):::ucStyle
        UC_SWITCH_TABLE(["UC-FNB-05: Chuyển bàn / Gộp bàn"]):::extStyle
        UC_REQ_PAY(["UC-FNB-06: Yêu cầu Thanh toán (In Tạm Tính)"]):::ucStyle
    end

    Staff --- UC_OPEN_TABLE
    Staff --- UC_ADD_ITEM
    Staff --- UC_UPDATE_ITEM

    Cashier --- UC_OPEN_TABLE
    Cashier --- UC_ADD_ITEM
    Cashier --- UC_UPDATE_ITEM
    Cashier --- UC_REQ_PAY

    UC_ADD_ITEM -.->|<<include>>| UC_SNAPSHOT
    UC_SWITCH_TABLE -.->|<<extend>>| UC_OPEN_TABLE
```

---

### 2.3.4. Phân hệ 4: Vận hành Dịch vụ Giải trí Bi-a / Karaoke (Entertainment Operations)

```mermaid
flowchart LR
    classDef actorStyle fill:#eef2ff,stroke:#4338ca,stroke-width:2px,color:#1e1b4b,font-weight:bold;
    classDef ucStyle fill:#f0fdf4,stroke:#16a34a,stroke-width:2px,color:#14532d;
    classDef incStyle fill:#fefce8,stroke:#ca8a04,stroke-width:1.5px,stroke-dasharray: 3 3,color:#713f12;
    classDef extStyle fill:#fdf2f8,stroke:#db2777,stroke-width:1.5px,stroke-dasharray: 3 3,color:#831843;

    Cashier["fa:fa-cash-register Cashier"]:::actorStyle
    Staff["fa:fa-user Staff"]:::actorStyle
    Manager["fa:fa-user-cog Branch Manager"]:::actorStyle

    subgraph SUB_ENT [" Phân Hệ Dịch Vụ Giải Trí (Bi-a / Karaoke) "]
        UC_START_SES(["UC-ENT-01: Mở Phiên Chơi (Start Session)"]):::ucStyle
        UC_CREATE_ORD(["UC-ENT-02: Khởi tạo Đơn Hàng Mở Liên Kết 1-1"]):::incStyle
        UC_CHECK_LOCK(["UC-ENT-03: Kiểm tra Khóa Tương Tranh Bàn Trống"]):::incStyle
        UC_ADD_EXTRA(["UC-ENT-04: Gọi Thêm Đồ Uống / Món Trong Phiên"]):::ucStyle
        UC_SWITCH_RES(["UC-ENT-05: Đổi Bàn Bi-a / Phòng Karaoke"]):::extStyle
        UC_END_SES(["UC-ENT-06: Kết Thúc Phiên (End Session)"]):::ucStyle
        UC_CALC_TIME(["UC-ENT-07: Tính Cước Giờ Theo Time-Based Formula"]):::incStyle
        UC_CANCEL_SES(["UC-ENT-08: Hủy Phiên Do Thao Tác Nhầm"]):::extStyle
    end

    Staff --- UC_START_SES
    Staff --- UC_ADD_EXTRA
    Cashier --- UC_START_SES
    Cashier --- UC_ADD_EXTRA
    Cashier --- UC_END_SES
    Manager --- UC_CANCEL_SES

    UC_START_SES -.->|<<include>>| UC_CREATE_ORD
    UC_START_SES -.->|<<include>>| UC_CHECK_LOCK
    UC_END_SES -.->|<<include>>| UC_CALC_TIME
    UC_SWITCH_RES -.->|<<extend>>| UC_START_SES
    UC_CANCEL_SES -.->|<<extend>>| UC_START_SES
```

---

### 2.3.5. Phân hệ 5: Thanh toán & Hóa đơn (Payment & Billing)

```mermaid
flowchart LR
    classDef actorStyle fill:#eef2ff,stroke:#4338ca,stroke-width:2px,color:#1e1b4b,font-weight:bold;
    classDef ucStyle fill:#f0fdf4,stroke:#16a34a,stroke-width:2px,color:#14532d;
    classDef incStyle fill:#fefce8,stroke:#ca8a04,stroke-width:1.5px,stroke-dasharray: 3 3,color:#713f12;
    classDef extStyle fill:#fdf2f8,stroke:#db2777,stroke-width:1.5px,stroke-dasharray: 3 3,color:#831843;

    Cashier["fa:fa-cash-register Cashier (Thu ngân)"]:::actorStyle
    Manager["fa:fa-user-cog Branch Manager"]:::actorStyle

    subgraph SUB_PAYMENT [" Phân Hệ Thanh Toán & Hóa Đơn "]
        UC_PAY(["UC-PAY-01: Ghi nhận Thanh toán Mô phỏng (Simulated Checkout)"]):::ucStyle
        UC_IDEMPOTENCY(["UC-PAY-02: Kiểm tra Khóa Chống Trùng Lặp Idempotency-Key"]):::incStyle
        UC_FREE_RES(["UC-PAY-03: Tự động Giải phóng Tài nguyên về AVAILABLE"]):::incStyle
        UC_DISCOUNT(["UC-PAY-04: Áp dụng Mã giảm giá / Chiết khấu"]):::extStyle
        UC_PRINT(["UC-PAY-05: In Hóa đơn thanh toán hoàn tất"]):::ucStyle
    end

    Cashier --- UC_PAY
    Cashier --- UC_PRINT
    Manager --- UC_PAY

    UC_PAY -.->|<<include>>| UC_IDEMPOTENCY
    UC_PAY -.->|<<include>>| UC_FREE_RES
    UC_DISCOUNT -.->|<<extend>>| UC_PAY
```

---

### 2.3.6. Phân hệ 6: Động cơ Cấu hình Mẫu ngành & Bounded FSM (Configuration Engine)

```mermaid
flowchart LR
    classDef actorStyle fill:#eef2ff,stroke:#4338ca,stroke-width:2px,color:#1e1b4b,font-weight:bold;
    classDef ucStyle fill:#f0fdf4,stroke:#16a34a,stroke-width:2px,color:#14532d;
    classDef incStyle fill:#fefce8,stroke:#ca8a04,stroke-width:1.5px,stroke-dasharray: 3 3,color:#713f12;
    classDef extStyle fill:#fdf2f8,stroke:#db2777,stroke-width:1.5px,stroke-dasharray: 3 3,color:#831843;

    Admin["fa:fa-user-shield System Admin"]:::actorStyle
    Owner["fa:fa-user-tie Business Owner"]:::actorStyle

    subgraph SUB_CONFIG [" Phân Hệ Cấu Hình & Bounded FSM Engine "]
        UC_TEMPLATE(["UC-CFG-01: Khởi tạo từ Industry Template (F&B / Bida / Karaoke)"]):::ucStyle
        UC_FSM_CONFIG(["UC-CFG-02: Cấu hình Ma trận Chuyển đổi Trạng thái (FSM Matrix)"]):::ucStyle
        UC_VAL_CONFIG(["UC-CFG-03: Kiểm định Tính hợp lệ (Validation Check)"]):::incStyle
        UC_ACTIVATE(["UC-CFG-04: Kích hoạt Phiên bản Cấu hình Runtime (Atomic Activation)"]):::ucStyle
        UC_ROLLBACK(["UC-CFG-05: Thu hồi Cấu hình về Phiên bản Cũ (Rollback)"]):::extStyle
    end

    Admin --- UC_TEMPLATE
    Owner --- UC_TEMPLATE
    Owner --- UC_FSM_CONFIG
    Owner --- UC_ACTIVATE

    UC_ACTIVATE -.->|<<include>>| UC_VAL_CONFIG
    UC_ROLLBACK -.->|<<extend>>| UC_ACTIVATE
```

---

### 2.3.7. Phân hệ 7: Báo cáo & Kỹ thuật Dữ liệu (Analytics & Data Engineering)

```mermaid
flowchart LR
    classDef actorStyle fill:#eef2ff,stroke:#4338ca,stroke-width:2px,color:#1e1b4b,font-weight:bold;
    classDef ucStyle fill:#f0fdf4,stroke:#16a34a,stroke-width:2px,color:#14532d;
    classDef incStyle fill:#fefce8,stroke:#ca8a04,stroke-width:1.5px,stroke-dasharray: 3 3,color:#713f12;

    ETLBot["fa:fa-robot ETL Runner (Tiến trình tự động)"]:::actorStyle
    Owner["fa:fa-user-tie Business Owner"]:::actorStyle
    Manager["fa:fa-user-cog Branch Manager"]:::actorStyle

    subgraph SUB_ANALYTICS [" Phân Hệ Báo Cáo & Kỹ Thuật Dữ Liệu ETL "]
        UC_EXTRACT(["UC-DAT-01: Trích xuất Dữ liệu Tăng dần (Incremental Extract)"]):::ucStyle
        UC_DQ_GATE(["UC-DAT-02: Kiểm tra Chất lượng Dữ liệu (Data Quality Gate)"]):::incStyle
        UC_LOAD_OLAP(["UC-DAT-03: Nạp Dữ liệu Lũy thừa vào Star Schema (Idempotent Load)"]):::ucStyle
        UC_VIEW_REV(["UC-DAT-04: Xem Báo cáo Doanh thu theo Ngày & Chi nhánh"]):::ucStyle
        UC_VIEW_UTIL(["UC-DAT-05: Xem Báo cáo Tỷ lệ Lấp đầy Bàn/Phòng (Occupancy Rate)"]):::ucStyle
        UC_RECONCILE(["UC-DAT-06: Đối soát Số liệu Nguồn OLTP vs Đích OLAP"]):::ucStyle
    end

    ETLBot --- UC_EXTRACT
    ETLBot --- UC_RECONCILE
    Owner --- UC_VIEW_REV
    Owner --- UC_VIEW_UTIL
    Owner --- UC_RECONCILE
    Manager --- UC_VIEW_REV
    Manager --- UC_VIEW_UTIL

    UC_EXTRACT -.->|<<include>>| UC_DQ_GATE
    UC_EXTRACT -.->|<<include>>| UC_LOAD_OLAP
```

---

## 2.4. Đặc Tả Chi Tiết Ca Sử Dụng Trọng Yếu (Use Case Specifications)

### UC-06: Mở Phiên Chơi Dịch Vụ Giải Trí (Start Entertainment Session)
* **Mã định danh:** `UC-06`
* **Tác nhân:** Thu ngân (Cashier), Quản lý chi nhánh (Branch Manager).
* **Tiền điều kiện:** 
  * Người dùng đã đăng nhập, có JWT hợp lệ thuộc Tenant và Branch đang chọn.
  * Tài nguyên (Bàn Bida/Phòng Karaoke) đang ở trạng thái `AVAILABLE`.
  * Tài nguyên thuộc loại có cấu hình `supportsSession = true`.
* **Hậu điều kiện:**
  * Phiên mới (`Session`) được tạo ở trạng thái `ACTIVE` kèm mốc `start_time` chuẩn máy chủ (UTC).
  * Tự động sinh một Đơn hàng mở (`Order`, `status = OPEN`) liên kết 1-1 với phiên.
  * Trạng thái tài nguyên chuyển sang `OCCUPIED`, gán `current_session_id`.
* **Luồng sự kiện chính (Main Flow):**
  1. Thu ngân chọn bàn bi-a trên sơ đồ mặt bằng và nhấn nút **"Mở bàn"**.
  2. Giao diện gửi `POST /api/v1/sessions/start` kèm `{ resourceId }`.
  3. Hệ thống bắt đầu Transaction, khóa dòng tài nguyên bằng `SELECT ... FOR UPDATE`.
  4. Hệ thống kiểm tra: Tài nguyên có `status == AVAILABLE` và không tồn tại phiên nào đang `ACTIVE`.
  5. Hệ thống sao chụp (snapshot) thông tin `pricing_policy_id` đang áp dụng của tài nguyên.
  6. Hệ thống tạo bản ghi `Session` (status = `ACTIVE`, `start_time = Clock.instant()`).
  7. Hệ thống tạo bản ghi `Order` (status = `OPEN`, liên kết `session_id`).
  8. Hệ thống cập nhật tài nguyên: `status = OCCUPIED`, `current_session_id = session.id`.
  9. Hệ thống commit Transaction và trả về HTTP 201 Created kèm thông tin phiên và đơn hàng.
* **Luồng rẽ nhánh / Ngoại lệ (Alternative & Exception Flows):**
  * *4a. Tài nguyên đã có người mở (Xung đột tương tranh):* Hệ thống phát hiện `resource.status != AVAILABLE` hoặc vi phạm Unique Index `uq_active_resource_session` -> Rollback Transaction -> Trả về HTTP 409 Conflict với thông điệp *"Bàn này hiện đã có phiên đang hoạt động"*.
  * *4b. Không tìm thấy tài nguyên hoặc sai Tenant:* Trả về HTTP 404 Not Found.

---

### UC-07: Kết Thúc Phiên & Chốt Cước Giờ (End Session & Calculate Charge)
* **Mã định danh:** `UC-07`
* **Tác nhân:** Thu ngân (Cashier), Quản lý chi nhánh (Branch Manager).
* **Tiền điều kiện:** Phiên đang ở trạng thái `ACTIVE`.
* **Hậu điều kiện:**
  * Phiên chuyển sang `COMPLETED`, ghi nhận `end_time`, `duration_minutes`, `time_charge`.
  * Cước giờ được hạch toán vào Đơn hàng liên kết; Đơn hàng chuyển sang `PENDING_PAYMENT`.
* **Luồng sự kiện chính (Main Flow):**
  1. Thu ngân nhấn **"Kết thúc phiên / Tính giờ"** cho bàn đang hoạt động.
  2. Giao diện gửi `POST /api/v1/sessions/{id}/end`.
  3. Hệ thống lấy thời gian máy chủ hiện tại làm `end_time`.
  4. Hệ thống tải thuật toán định giá `TIME_BASED` từ bản snapshot cấu hình lúc mở phiên.
  5. Hệ thống tính: $\text{durationMinutes} = \text{ChronoUnit.MINUTES.between}(startTime, endTime)$.
  6. Áp dụng thời gian tối thiểu $\text{billedMinutes} = \max(\text{durationMinutes}, \text{minimumDurationMinutes})$.
  7. Tính số block cước theo quy tắc làm tròn (CEILING / FLOOR / HALF_UP) và nhân với `rate_per_unit` bằng kiểu `BigDecimal`.
  8. Cập nhật `Session`: `status = COMPLETED`, `time_charge = charge`.
  9. Cập nhật `Order` liên kết: gán `time_charge = charge`, tính lại `total_amount = subtotal + time_charge`, chuyển `status = PENDING_PAYMENT`.
  10. Trả về HTTP 200 OK kèm bảng kê chi tiết để thu ngân in tạm tính.

---

### UC-08: Thanh Toán Mô Phỏng Đơn Hàng (Simulated Checkout)
* **Mã định danh:** `UC-08`
* **Tác nhân:** Thu ngân (Cashier).
* **Tiền điều kiện:** Đơn hàng ở trạng thái `PENDING_PAYMENT` (hoặc `OPEN` có món đối với F&B).
* **Hậu điều kiện:**
  * Tạo bản ghi `payment_records` trạng thái `SUCCESS`.
  * Đơn hàng chuyển sang `COMPLETED`, khóa mọi khả năng thêm/sửa món.
  * Tài nguyên bàn/phòng được giải phóng về trạng thái `AVAILABLE`.
* **Luồng sự kiện chính (Main Flow):**
  1. Thu ngân chọn hình thức thanh toán (Tiền mặt / Thẻ / Chuyển khoản), nhập số tiền và nhấn **"Thanh toán"**.
  2. Client sinh mã `Idempotency-Key` (UUIDv4) và gửi `POST /api/v1/orders/{id}/payments`.
  3. Hệ thống kiểm tra trong bảng `payment_records`: Nếu mã `Idempotency-Key` này đã tồn tại, trả về kết quả cũ ngay lập tức (Chống thanh toán 2 lần).
  4. Khóa dòng đơn hàng `SELECT ... FOR UPDATE`.
  5. Kiểm tra số tiền trả $\ge$ `order.total_amount`.
  6. Lưu bản ghi `PaymentRecord` (`payment_status = SUCCESS`, `recorded_at = Clock.instant()`).
  7. Cập nhật `Order`: `status = COMPLETED`.
  8. Nếu đơn hàng có gắn tài nguyên, cập nhật tài nguyên: `status = AVAILABLE`, `current_session_id = NULL`.
  9. Commit Transaction và trả về HTTP 200 OK.

---

## 2.4. Biểu Đồ Hoạt Động Cốt Lõi (Activity Diagrams)

### Biểu đồ hoạt động: Quy trình vận hành trọn vẹn của Bàn Bi-a
```mermaid
flowchart TD
    Start([Bắt đầu ca]) --> SelectTable[Thu ngân chọn bàn bi-a AVAILABLE]
    SelectTable --> ClickStart[Bấm 'Mở bàn']
    ClickStart --> CheckLock{Bàn có đang bị khóa bởi tiến trình khác?}
    
    CheckLock -- Có --> WaitFail[Trả về lỗi 409 Conflict]
    CheckLock -- Không --> CreateSession[Tạo Session ACTIVE + Lấy giờ UTC Server]
    
    CreateSession --> CreateOrder[Tự động tạo Order liên kết OPEN]
    CreateOrder --> MarkOccupied[Cập nhật bàn sang OCCUPIED]
    MarkOccupied --> Playing[Khách chơi bi-a]
    
    Playing --> CallItem{Khách có gọi nước/đồ ăn?}
    CallItem -- Có --> AddItem[Thêm món vào Order + Snapshot giá]
    AddItem --> Playing
    CallItem -- Không --> EndGame{Khách báo nghỉ chơi?}
    
    EndGame -- Không --> Playing
    EndGame -- Có --> ClickEnd[Thu ngân bấm 'Kết thúc phiên']
    
    ClickEnd --> CalcTime[Hệ thống tính cước giờ theo công thức TIME_BASED]
    CalcTime --> UpdateOrder[Cập nhật time_charge vào Order -> PENDING_PAYMENT]
    UpdateOrder --> Invoice[In hóa đơn tạm tính]
    Invoice --> Checkout[Khách thanh toán tiền mặt/chuyển khoản]
    
    Checkout --> PaySuccess{Thanh toán thành công?}
    PaySuccess -- Có --> Complete[Chuyển Order sang COMPLETED]
    Complete --> FreeResource[Giải phóng bàn về AVAILABLE]
    FreeResource --> EndNode([Kết thúc chu trình])
```

---

# CHƯƠNG 3: THIẾT KẾ KIẾN TRÚC TỔNG THỂ (SYSTEM ARCHITECTURE DESIGN)

## 3.1. Phong Cách Kiến Trúc: Modular Monolith
Hệ thống được thiết kế theo phong cách **Modular Monolith** chuẩn mực, chia thành 9 phân hệ logic độc lập. Mỗi module chịu trách nhiệm toàn vẹn về một miền nghiệp vụ và giao tiếp với nhau qua **Service Interfaces (Java Interface)** và **DTOs bất biến**, tuyệt đối không truy cập trực tiếp Repository của nhau.

```mermaid
graph TD
    subgraph WebLayer ["1. Web & Presentation Layer (REST Controllers)"]
        AuthController["AuthController"]
        ResourceController["ResourceController"]
        SessionController["SessionController"]
        OrderController["OrderController"]
        PaymentController["PaymentController"]
        ConfigController["ConfigController"]
        AnalyticsController["AnalyticsController"]
    end

    subgraph ServiceLayer ["2. Application / Business Logic Layer (Modular Services)"]
        AuthService["Auth & Security Service"]
        ResourceService["Resource Service"]
        SessionService["Session Orchestration Service"]
        OrderService["Order Calculation Service"]
        PricingEngine["Pricing Strategy Engine"]
        PaymentService["Simulated Payment Service"]
        ConfigEngine["Bounded FSM & Config Engine"]
        AnalyticsQueryService["Analytics Query Service"]
    end

    subgraph DomainLayer ["3. Domain Core (Entities & Business Invariants)"]
        TenantEntity["Tenant & Branch"]
        UserEntity["User & Role"]
        ResourceEntity["OperationalResource"]
        SessionEntity["Session (Agg Root)"]
        OrderEntity["Order & OrderItem (Agg Root)"]
        PaymentEntity["PaymentRecord"]
        MoneyVO["Value Objects: Money, TimeWindow"]
    end

    subgraph DataAccessLayer ["4. Persistence & Storage Layer"]
        FlywayMigration["Flyway Migrations (V1..V6)"]
        SpringDataJPA["Spring Data JPA Repositories"]
        OLTPDB[("PostgreSQL: Schema public (OLTP)")]
        OLAPDB[("PostgreSQL: Schema analytics (OLAP)")]
        PythonETL["Python 3.11 Batch ETL Engine"]
    end

    WebLayer --> ServiceLayer
    ServiceLayer --> DomainLayer
    ServiceLayer --> DataAccessLayer
    DataAccessLayer --> OLTPDB
    PythonETL -->|Batch Extract| OLTPDB
    PythonETL -->|Idempotent Load| OLAPDB
    AnalyticsQueryService --> OLAPDB
```

## 3.2. Sơ Đồ Triển Khai Thực Tế (Deployment Diagram)

```mermaid
graph TB
    subgraph ClientDevice ["Thiết Bị Người Dùng (Client Machine)"]
        Browser["Trình duyệt Web POS / Admin (Chrome / Edge)"]
    end

    subgraph DockerHost ["Máy Chủ Triển Khai (Docker Compose Host)"]
        subgraph NetBackend ["Docker Network: app-network"]
            AppContainer["Docker Container: backend-app\n(Java 25 LTS + Spring Boot 4.1.x)\nPort: 8080"]
            ETLContainer["Docker Container: etl-runner\n(Python 3.11 + SQLAlchemy + pandas)\nChạy Cron / CLI Batch"]
        end

        subgraph NetDB ["Docker Network: db-network"]
            PostgresContainer["Docker Container: postgres-db\n(PostgreSQL 16 Alpine)\nPort: 5432\nVolume: pgdata_vol"]
        end
    end

    Browser -->|HTTP/HTTPS REST API (Port 8080)| AppContainer
    AppContainer -->|JDBC Connection (Port 5432)| PostgresContainer
    ETLContainer -->|Read/Write JDBC (Port 5432)| PostgresContainer
```

---

# CHƯƠNG 4: THIẾT KẾ ĐỘNG - BIỂU ĐỒ TUẦN TỰ (DYNAMIC DESIGN & SEQUENCE DIAGRAMS)

## 4.1. SQ-01: Xác Thực JWT & Khởi Tạo Tenant Context

```mermaid
sequenceDiagram
    autonumber
    actor Client as Người dùng (POS / Web)
    participant AuthCtrl as AuthController
    participant AuthSvc as AuthenticationManager
    participant JwtProv as JwtTokenProvider
    participant Filter as JwtAuthenticationFilter
    participant CtxHolder as TenantContextHolder

    Client->>AuthCtrl: POST /api/v1/auth/login (username, password)
    AuthCtrl->>AuthSvc: authenticate(UsernamePasswordAuthenticationToken)
    AuthSvc-->>AuthCtrl: Authentication Success (User, Roles, TenantId, BranchIds)
    AuthCtrl->>JwtProv: generateToken(user)
    JwtProv-->>AuthCtrl: JWT Bearer Token
    AuthCtrl-->>Client: HTTP 200 OK { accessToken, expiresIn, userProfile }

    Note over Client, Filter: Các Request tiếp theo mang theo Header Authorization: Bearer <token>
    Client->>Filter: GET /api/v1/orders (Header: Authorization)
    Filter->>JwtProv: validateAndExtractClaims(token)
    JwtProv-->>Filter: Claims (tenantId, branchIds, roles)
    Filter->>CtxHolder: setContext(new TenantContext(tenantId, branchIds))
    Filter->>Filter: setSecurityContext(Authentication)
```

## 4.2. SQ-02: Bắt Đầu Phiên Chơi Bi-a & Xử Lý Tương Tranh An Toàn

```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Thu ngân (Cashier 1)
    participant API as SessionController
    participant Service as SessionOrchestrator
    participant ResRepo as ResourceRepository
    participant SessRepo as SessionRepository
    participant OrderRepo as OrderRepository
    participant DB as PostgreSQL Database

    Cashier->>API: POST /api/v1/sessions/start { resourceId: "BIDA-01" }
    API->>Service: startSession(resourceId)
    Service->>DB: BEGIN TRANSACTION (SERIALIZABLE / READ COMMITTED)
    Service->>ResRepo: findByIdForUpdate(resourceId)
    ResRepo->>DB: SELECT * FROM operational_resources WHERE id = ? FOR UPDATE
    DB-->>ResRepo: Resource record (status = AVAILABLE)
    
    Service->>Service: Kiểm tra status == AVAILABLE (Thỏa mãn)
    Service->>SessRepo: save(new Session(start_time = NOW, status = ACTIVE))
    SessRepo->>DB: INSERT INTO sessions (resource_id, status='ACTIVE', ...)
    Note over SessRepo, DB: Kiểm tra Partial Unique Index: uq_active_resource_session
    
    Service->>OrderRepo: save(new Order(resource_id, session_id, status=OPEN))
    OrderRepo->>DB: INSERT INTO orders (order_number, total_amount=0, ...)
    
    Service->>ResRepo: updateStatus(resourceId, OCCUPIED, session.id)
    ResRepo->>DB: UPDATE operational_resources SET status='OCCUPIED', current_session_id=?
    Service->>DB: COMMIT TRANSACTION
    Service-->>API: SessionResponseDTO (sessionId, orderId, startTime)
    API-->>Cashier: HTTP 201 Created
```

## 4.3. SQ-03: Kết Thúc Phiên, Tính Cước Giờ & Chốt Hóa Đơn

```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Thu ngân
    participant API as SessionController
    participant Service as SessionOrchestrator
    participant PricingEngine as TimeBasedPricingStrategy
    participant SessRepo as SessionRepository
    participant OrderRepo as OrderRepository
    participant DB as PostgreSQL Database

    Cashier->>API: POST /api/v1/sessions/{id}/end
    API->>Service: endSession(sessionId)
    Service->>DB: BEGIN TRANSACTION
    Service->>SessRepo: findByIdAndTenantId(sessionId, tenantId)
    SessRepo->>DB: SELECT * FROM sessions WHERE id = ? AND tenant_id = ?
    DB-->>SessRepo: Session (status = ACTIVE, start_time = 13:00)
    
    Service->>PricingEngine: calculateCharge(startTime, endTime=14:15, pricingSnapshot)
    PricingEngine->>PricingEngine: duration = 75 phút; blocks = ceil(75/60) = 2; charge = 2 * 60,000 = 120,000đ
    PricingEngine-->>Service: Money(120000.00, VND)
    
    Service->>SessRepo: updateSession(COMPLETED, endTime, timeCharge=120000)
    SessRepo->>DB: UPDATE sessions SET status='COMPLETED', time_charge=120000, end_time=NOW
    
    Service->>OrderRepo: findBySessionId(sessionId)
    OrderRepo->>DB: SELECT * FROM orders WHERE session_id = ?
    DB-->>OrderRepo: Order (subtotal=40000 từ 2 lon nước)
    
    Service->>OrderRepo: updateOrderChargeAndTime(timeCharge=120000, status=PENDING_PAYMENT)
    Note over Service, OrderRepo: totalAmount = subtotal(40000) + timeCharge(120000) = 160000đ
    OrderRepo->>DB: UPDATE orders SET time_charge=120000, total_amount=160000, status='PENDING_PAYMENT'
    Service->>DB: COMMIT TRANSACTION
    Service-->>API: SessionEndResponseDTO (totalAmount: 160000, billedBlocks: 2)
    API-->>Cashier: HTTP 200 OK (Sẵn sàng in hóa đơn tạm tính)
```

## 4.4. SQ-04: Thanh Toán Mô Phỏng Có Bảo Vệ Idempotency Key

```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Thu ngân
    participant API as PaymentController
    participant PaySvc as SimulatedPaymentService
    participant PayRepo as PaymentRepository
    participant OrderRepo as OrderRepository
    participant ResRepo as ResourceRepository
    participant DB as PostgreSQL Database

    Cashier->>API: POST /api/v1/orders/{id}/payments (Header Idempotency-Key: "pay-abc-123", Method: CASH, Amount: 160000)
    API->>PaySvc: processPayment(orderId, request, idempotencyKey)
    PaySvc->>PayRepo: findByIdempotencyKey(tenantId, "pay-abc-123")
    alt Nếu đã tồn tại bản ghi thanh toán này (Client retry)
        PayRepo-->>PaySvc: Bản ghi PaymentRecord đã thành công trước đó
        PaySvc-->>API: Trả về kết quả cũ đã thanh toán
        API-->>Cashier: HTTP 200 OK (Không trừ tiền lần 2)
    else Chưa có bản ghi (Giao dịch mới)
        PaySvc->>DB: BEGIN TRANSACTION
        PaySvc->>OrderRepo: findByIdForUpdate(orderId)
        OrderRepo->>DB: SELECT * FROM orders WHERE id = ? FOR UPDATE
        DB-->>OrderRepo: Order (status = PENDING_PAYMENT, total_amount = 160000)
        
        PaySvc->>PayRepo: save(new PaymentRecord(orderId, "pay-abc-123", CASH, 160000, SUCCESS))
        PayRepo->>DB: INSERT INTO payment_records (...)
        
        PaySvc->>OrderRepo: updateStatus(orderId, COMPLETED)
        OrderRepo->>DB: UPDATE orders SET status = 'COMPLETED'
        
        PaySvc->>ResRepo: releaseResource(resourceId)
        ResRepo->>DB: UPDATE operational_resources SET status='AVAILABLE', current_session_id=NULL
        PaySvc->>DB: COMMIT TRANSACTION
        PaySvc-->>API: PaymentSuccessDTO (txRef, orderStatus: COMPLETED)
        API-->>Cashier: HTTP 200 OK (Thanh toán hoàn tất, bàn đã trống)
    end
```

---

# CHƯƠNG 5: THIẾT KẾ TĨNH - BIỂU ĐỒ LỚP CHI TIẾT (STATIC DESIGN & CLASS DIAGRAMS)

## 5.1. Biểu Đồ Lớp Miền Nghiệp Vụ (Domain Model Class Diagram)

```mermaid
classDiagram
    class Money {
        -BigDecimal amount
        -Currency currency
        +plus(Money other) Money
        +minus(Money other) Money
        +multiply(BigDecimal factor) Money
        +isGreaterThanOrEqual(Money other) boolean
    }

    class TimeWindow {
        -OffsetDateTime startTime
        -OffsetDateTime endTime
        +getDurationMinutes() long
        +isClosed() boolean
    }

    class Tenant {
        -UUID id
        -String code
        -String name
        -IndustryType industryType
        -TenantStatus status
    }

    class Branch {
        -UUID id
        -UUID tenantId
        -String code
        -String name
        -boolean isActive
    }

    class OperationalResource {
        -UUID id
        -UUID tenantId
        -UUID branchId
        -String code
        -String name
        -ResourceType resourceType
        -ResourceStatus status
        -UUID currentSessionId
        -Long version
        +occupy(UUID sessionId) void
        +release() void
        +isAvailable() boolean
    }

    class Session {
        -UUID id
        -UUID tenantId
        -UUID branchId
        -UUID resourceId
        -UUID orderId
        -TimeWindow timeWindow
        -Money timeCharge
        -SessionStatus status
        -PricingPolicySnapshot pricingSnapshot
        +endSession(OffsetDateTime end, PricingPolicy policy) Money
        +cancelSession() void
    }

    class Order {
        -UUID id
        -UUID tenantId
        -UUID branchId
        -UUID resourceId
        -UUID sessionId
        -String orderNumber
        -OrderStatus status
        -Money subtotal
        -Money timeCharge
        -Money totalAmount
        -Long version
        +addItem(CatalogItem item, int quantity) void
        +updateTimeCharge(Money charge) void
        +markPendingPayment() void
        +complete() void
    }

    class OrderItem {
        -UUID id
        -UUID catalogItemId
        -String itemNameSnapshot
        -Money unitPriceSnapshot
        -int quantity
        -Money totalPrice
    }

    class PaymentRecord {
        -UUID id
        -UUID tenantId
        -UUID orderId
        -String idempotencyKey
        -PaymentMethod method
        -Money amountPaid
        -PaymentStatus paymentStatus
        -String transactionReference
        -OffsetDateTime recordedAt
    }

    class PricingPolicy {
        -UUID id
        -UUID tenantId
        -String name
        -PricingStrategyType strategyType
        -int unitDurationMinutes
        -int minimumDurationMinutes
        -Money ratePerUnit
        -RoundingMode roundingMode
        -boolean isActive
        +calculate(TimeWindow window) Money
    }

    Tenant "1" --> "*" Branch
    Branch "1" --> "*" OperationalResource
    OperationalResource "1" --> "0..1" Session : conducts
    Session "1" --> "1" Order : links 1-1
    Order "1" --> "*" OrderItem : contains
    Order "1" --> "*" PaymentRecord : settled by
    PricingPolicy "1" ..> Session : calculates charge for
    Money --* Order : uses
    Money --* OrderItem : uses
    Money --* Session : uses
    TimeWindow --* Session : uses
```

---

# CHƯƠNG 6: THIẾT KẾ CƠ SỞ DỮ LIỆU VẬT LÝ & DATA MART (DATABASE DESIGN)

## 6.1. Từ Điển Dữ Liệu Bảng Vận Hành OLTP (Schema: `public`)

### Bảng: `operational_resources` (Tài nguyên phục vụ: Bàn / Phòng)
| Tên Cột | Kiểu Dữ Liệu | Khóa | Ràng Buộc | Ý Nghĩa Nghiệp Vụ |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `UUID` | **PK** | `NOT NULL, DEFAULT gen_random_uuid()` | Khóa chính duy nhất của tài nguyên |
| `tenant_id` | `UUID` | **FK** | `NOT NULL, REFERENCES tenants(id)` | Phân tách quyền sở hữu của doanh nghiệp |
| `branch_id` | `UUID` | **FK** | `NOT NULL, REFERENCES branches(id)` | Chi nhánh sở hữu tài nguyên |
| `code` | `VARCHAR(50)` | - | `NOT NULL` | Mã định danh nội bộ (vd: "BIDA-01", "VIP-02") |
| `name` | `VARCHAR(100)`| - | `NOT NULL` | Tên hiển thị (vd: "Bàn Bida Lỗ 01") |
| `resource_type` | `VARCHAR(50)`| - | `NOT NULL` | `TABLE_FNB`, `TABLE_BILLIARDS`, `ROOM_KARAOKE` |
| `capacity` | `INT` | - | `NOT NULL, DEFAULT 4` | Sức chứa tối đa (số người ngồi) |
| `status` | `VARCHAR(30)` | - | `NOT NULL, DEFAULT 'AVAILABLE'` | `AVAILABLE`, `OCCUPIED`, `MAINTENANCE`, `RESERVED` |
| `pricing_policy_id` | `UUID` | **FK** | `NULL, REFERENCES pricing_policies(id)`| Chính sách giá giờ mặc định của bàn/phòng |
| `current_session_id`| `UUID` | - | `NULL` | ID của phiên chơi đang diễn ra (nếu có) |
| `version` | `BIGINT` | - | `NOT NULL, DEFAULT 0` | Khóa lạc quan (Optimistic Locking) |
| `created_at` | `TIMESTAMPTZ` | - | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | - | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Thời điểm cập nhật cuối |

* **Chỉ mục & Ràng buộc độc nhất:**
  * `CONSTRAINT uq_resource_branch_code UNIQUE (branch_id, code)`
  * `CREATE INDEX idx_resources_tenant_branch ON operational_resources (tenant_id, branch_id);`

---

### Bảng: `sessions` (Phiên sử dụng dịch vụ tính giờ)
| Tên Cột | Kiểu Dữ Liệu | Khóa | Ràng Buộc | Ý Nghĩa Nghiệp Vụ |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `UUID` | **PK** | `NOT NULL, DEFAULT gen_random_uuid()` | Khóa chính phiên chơi |
| `tenant_id` | `UUID` | **FK** | `NOT NULL, REFERENCES tenants(id)` | Định danh Tenant |
| `branch_id` | `UUID` | **FK** | `NOT NULL, REFERENCES branches(id)` | Định danh Branch |
| `resource_id` | `UUID` | **FK** | `NOT NULL, REFERENCES operational_resources(id)` | Bàn hoặc phòng đang phục vụ |
| `order_id` | `UUID` | **FK** | `NULL, REFERENCES orders(id)` | Đơn hàng gắn liền 1-1 với phiên |
| `pricing_policy_id` | `UUID` | **FK** | `NOT NULL, REFERENCES pricing_policies(id)`| Chính sách giá lúc mở phiên |
| `pricing_snapshot` | `JSONB` | - | `NOT NULL` | Bản sao JSON cấu hình tính cước lúc mở |
| `start_time` | `TIMESTAMPTZ` | - | `NOT NULL` | Giờ mở bàn (Authoritative UTC Server Clock) |
| `end_time` | `TIMESTAMPTZ` | - | `NULL` | Giờ đóng bàn |
| `duration_minutes` | `INT` | - | `DEFAULT 0` | Tổng số phút khách đã chơi |
| `time_charge` | `NUMERIC(15,2)`| - | `NOT NULL, DEFAULT 0.00` | Tổng tiền cước giờ đã tính toán |
| `status` | `VARCHAR(30)` | - | `NOT NULL, DEFAULT 'ACTIVE'` | `ACTIVE`, `COMPLETED`, `CANCELLED` |

* **Ràng buộc vàng chống Race Condition:**
  ```sql
  CREATE UNIQUE INDEX uq_active_resource_session 
  ON sessions (resource_id) 
  WHERE status = 'ACTIVE';
  ```

---

### Bảng: `orders` (Hóa đơn / Đơn hàng thương mại)
| Tên Cột | Kiểu Dữ Liệu | Khóa | Ràng Buộc | Ý Nghĩa Nghiệp Vụ |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `UUID` | **PK** | `NOT NULL, DEFAULT gen_random_uuid()` | Khóa chính đơn hàng |
| `tenant_id` | `UUID` | **FK** | `NOT NULL, REFERENCES tenants(id)` | Định danh Tenant |
| `branch_id` | `UUID` | **FK** | `NOT NULL, REFERENCES branches(id)` | Định danh Branch |
| `resource_id` | `UUID` | **FK** | `NULL, REFERENCES operational_resources(id)` | Bàn/phòng phục vụ (NULL nếu mang đi) |
| `session_id` | `UUID` | **FK** | `NULL, REFERENCES sessions(id)` | Phiên giờ liên kết (NULL nếu F&B) |
| `order_number` | `VARCHAR(100)`| - | `NOT NULL` | Mã hóa đơn hiển thị (vd: "ORD-20261021-001") |
| `status` | `VARCHAR(30)` | - | `NOT NULL, DEFAULT 'OPEN'` | `OPEN`, `PENDING_PAYMENT`, `COMPLETED`, `CANCELLED` |
| `subtotal` | `NUMERIC(15,2)`| - | `NOT NULL, DEFAULT 0.00` | Tiền đồ ăn, nước uống |
| `time_charge` | `NUMERIC(15,2)`| - | `NOT NULL, DEFAULT 0.00` | Tiền cước giờ từ Session |
| `tax_amount` | `NUMERIC(15,2)`| - | `NOT NULL, DEFAULT 0.00` | Tiền thuế GTGT (VAT) |
| `discount_amount`| `NUMERIC(15,2)`| - | `NOT NULL, DEFAULT 0.00` | Tiền giảm giá |
| `total_amount` | `NUMERIC(15,2)`| - | `NOT NULL, DEFAULT 0.00` | Tổng tiền phải thanh toán |
| `version` | `BIGINT` | - | `NOT NULL, DEFAULT 0` | Khóa lạc quan chống ghi đè món đồng thời |

---

### Bảng: `payment_records` (Bản ghi thanh toán mô phỏng)
| Tên Cột | Kiểu Dữ Liệu | Khóa | Ràng Buộc | Ý Nghĩa Nghiệp Vụ |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `UUID` | **PK** | `NOT NULL, DEFAULT gen_random_uuid()` | Khóa chính bản ghi thanh toán |
| `tenant_id` | `UUID` | **FK** | `NOT NULL, REFERENCES tenants(id)` | Định danh Tenant |
| `order_id` | `UUID` | **FK** | `NOT NULL, REFERENCES orders(id)` | Đơn hàng được thanh toán |
| `idempotency_key` | `VARCHAR(100)`| - | `NOT NULL` | Khóa chống trùng lặp từ client |
| `payment_method` | `VARCHAR(50)` | - | `NOT NULL` | `CASH`, `CARD`, `TRANSFER` |
| `amount_paid` | `NUMERIC(15,2)`| - | `NOT NULL` | Số tiền khách đã trả |
| `payment_status` | `VARCHAR(30)` | - | `NOT NULL, DEFAULT 'SUCCESS'` | `SUCCESS`, `FAILED` |
| `transaction_reference` | `VARCHAR(100)`| - | `NOT NULL` | Mã đối soát giao dịch (vd: "TXN-SIM-9821") |
| `recorded_at` | `TIMESTAMPTZ` | - | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Thời điểm thanh toán |

* **Ràng buộc chống thanh toán trùng lặp:**
  `CONSTRAINT uq_payment_idempotency UNIQUE (tenant_id, idempotency_key);`

---

## 6.2. Thiết Kế Data Mart Phân Tích OLAP (Schema: `analytics`)

```mermaid
erDiagram
    DIM_DATE ||--o{ FACT_DAILY_REVENUE : on_date
    DIM_BRANCH ||--o{ FACT_DAILY_REVENUE : at_branch
    DIM_TENANT ||--o{ FACT_DAILY_REVENUE : for_tenant

    DIM_DATE ||--o{ FACT_RESOURCE_UTILIZATION : on_date
    DIM_RESOURCE ||--o{ FACT_RESOURCE_UTILIZATION : of_resource
    DIM_BRANCH ||--o{ FACT_RESOURCE_UTILIZATION : at_branch

    DIM_DATE {
        int date_key PK "YYYYMMDD"
        date full_date
        int day_of_week
        int month
        int year
        boolean is_weekend
    }

    DIM_BRANCH {
        uuid branch_key PK
        uuid branch_id
        uuid tenant_id
        varchar branch_name
    }

    DIM_RESOURCE {
        uuid resource_key PK
        uuid resource_id
        varchar resource_name
        varchar resource_type
    }

    FACT_DAILY_REVENUE {
        uuid id PK
        int date_key FK
        uuid tenant_id FK
        uuid branch_id FK
        numeric total_revenue
        numeric product_revenue
        numeric time_service_revenue
        int completed_orders_count
        numeric average_order_value
    }

    FACT_RESOURCE_UTILIZATION {
        uuid id PK
        int date_key FK
        uuid resource_id FK
        uuid branch_id FK
        numeric total_available_hours
        numeric total_occupied_hours
        numeric occupancy_rate_percentage
        int session_count
    }
```

---

# CHƯƠNG 7: THIẾT KẾ HỢP ĐỒNG GIAO DIỆN REST API (RESTFUL API DESIGN)

## 7.1. Chuẩn Hóa Lỗi Nghiệp Vụ Theo RFC 7807 (ProblemDetail)

Mọi ngoại lệ nghiệp vụ và lỗi hệ thống đều được phản hồi dưới cấu trúc chuẩn:
```json
{
  "type": "https://api.multiindustry.com/errors/conflict-resource-occupied",
  "title": "Tài Nguyên Đang Bị Chiếm Dụng",
  "status": 409,
  "detail": "Bàn Bida BIDA-01 hiện đang có phiên hoạt động mã SES-8921. Không thể mở phiên mới.",
  "instance": "/api/v1/sessions/start",
  "code": "RESOURCE_ALREADY_OCCUPIED",
  "timestamp": "2026-10-21T14:30:00.000Z",
  "invalidParams": []
}
```

## 7.2. Bảng Hợp Đồng API Trọng Yếu (Endpoints Summary)

| Phân Hệ | Phương Thức | Đường Dẫn Endpoint | Quyền Hạn (Roles) | Mô Tả Nghiệp Vụ |
| :--- | :---: | :--- | :--- | :--- |
| **Auth** | `POST` | `/api/v1/auth/login` | Public | Đăng nhập hệ thống, cấp JWT Token |
| **Resource** | `GET` | `/api/v1/resources` | Staff, Cashier, Manager | Lấy danh sách bàn/phòng kèm trạng thái |
| **Resource** | `PUT` | `/api/v1/resources/{id}/maintenance`| Manager, Owner | Đưa bàn vào diện bảo trì |
| **Session** | `POST` | `/api/v1/sessions/start` | Staff, Cashier | Mở phiên chơi mới, tự sinh Order liên kết |
| **Session** | `POST` | `/api/v1/sessions/{id}/end` | Staff, Cashier | Kết thúc phiên, chốt cước giờ |
| **Session** | `POST` | `/api/v1/sessions/{id}/cancel` | Manager, Owner | Hủy phiên chơi do thao tác nhầm |
| **Order** | `POST` | `/api/v1/orders` | Staff, Cashier | Mở đơn hàng F&B độc lập |
| **Order** | `POST` | `/api/v1/orders/{id}/items` | Staff, Cashier | Thêm món ăn / nước ngọt vào đơn hàng |
| **Order** | `PUT` | `/api/v1/orders/{id}/items/{itemId}`| Staff, Cashier | Cập nhật số lượng món đã gọi |
| **Order** | `DELETE`| `/api/v1/orders/{id}/items/{itemId}`| Staff, Cashier | Xóa món khỏi đơn hàng |
| **Payment** | `POST` | `/api/v1/orders/{id}/payments` | Cashier, Manager | Ghi nhận thanh toán mô phỏng (Idempotent) |
| **Config** | `GET` | `/api/v1/configurations/active`| Manager, Owner | Lấy cấu hình runtime đang kích hoạt |
| **Config** | `POST` | `/api/v1/configurations/activate`| Owner | Kích hoạt phiên bản cấu hình runtime mới |
| **Analytics**| `GET` | `/api/v1/analytics/revenue/daily` | Manager, Owner | Xem báo cáo doanh thu theo ngày từ Star Schema |

---

# CHƯƠNG 8: THIẾT KẾ BẢO MẬT & KIỂM SOÁT ĐA NGƯỜI THUÊ (SECURITY DESIGN)

## 8.1. Cơ Chế Phòng Thủ Chiều Sâu Cách Ly Đa Người Thuê (Multi-Tenancy Defense-in-Depth)

```
[HTTP Request mang JWT] 
      │
      ▼
1. Tầng Filter (JwtAuthenticationFilter)
   Trích xuất tenant_id -> Lưu vào TenantContextHolder (Java 25 ScopedValue / ThreadLocal)
      │
      ▼
2. Tầng Controller & Security FilterChain
   Kiểm tra Role hợp lệ (@PreAuthorize("hasRole(...)"))
      │
      ▼
3. Tầng Domain Service & Repository
   MỌI CÂU QUERY BẮT BUỘC KÈM: WHERE tenant_id = TenantContextHolder.getTenantId()
      │
      ▼
4. Phản hồi an toàn
   Nếu Entity không tồn tại hoặc thuộc Tenant khác -> TRẢ VỀ HTTP 404 NOT FOUND
   (Tuyệt đối không trả về 403 để triệt tiêu nguy cơ Enumeration Attack dò quét ID)
```

## 8.2. Ma Trận Phân Quyền Vai Trò (Role-Based Access Control - RBAC)

| Quyền Hạn Nghiệp Vụ | System Admin | Business Owner | Branch Manager | Cashier / Staff |
| :--- | :---: | :---: | :---: | :---: |
| Quản lý Nền tảng (Tạo Tenant) | **X** | - | - | - |
| Quản lý Chi nhánh (Tạo / Sửa Branch) | - | **X** | - | - |
| Cấu hình Bảng giá & Mẫu quy trình | - | **X** | - | - |
| Quản lý Danh mục món (Catalog) | - | **X** | **X** (Xem) | **X** (Xem) |
| Quản lý Tài nguyên (Thêm/Sửa Bàn) | - | **X** | **X** | - |
| Mở / Đóng Bàn / Thêm món | - | - | **X** | **X** |
| Hủy Đơn hàng / Hủy Phiên | - | **X** | **X** | - |
| Thanh toán Đơn hàng | - | - | **X** | **X** |
| Xem Báo cáo Doanh thu Chi nhánh | - | **X** | **X** | - |
| Xem Báo cáo Toàn Doanh nghiệp | - | **X** | - | - |

---

# CHƯƠNG 9: MA TRẬN TRUY VẾT & BẢN ĐỒ CẤU TRÚC DỰ ÁN (TRACEABILITY & SKELETON)

## 9.1. Ma Trận Truy Vết Nghiệp Vụ (Requirements Traceability Matrix)

| Mã Yêu Cầu | Tên Yêu Cầu | Ca Sử Dụng (UC) | Thực Thể Miền (Entity) | Endpoint API | Kịch Bản Kiểm Thử |
| :--- | :--- | :---: | :--- | :--- | :---: |
| `REQ-TEN-01` | Cách ly dữ liệu Tenant | `UC-01` | `Tenant`, `Branch` | Tất cả API | Kịch bản E |
| `REQ-RES-03` | 1 Bàn chỉ có 1 Phiên Active | `UC-06` | `OperationalResource`, `Session` | `POST /sessions/start` | Kịch bản D |
| `REQ-ORD-03` | Snapshot giá lịch sử | `UC-05` | `OrderItem` | `POST /orders/{id}/items` | Kịch bản K |
| `REQ-SES-04` | Tính cước giờ tự động | `UC-07` | `Session`, `PricingPolicy` | `POST /sessions/{id}/end` | Kịch bản B, C |
| `REQ-PAY-03` | Chống thanh toán trùng lặp | `UC-08` | `PaymentRecord` | `POST /orders/{id}/payments` | Kịch bản I |
| `REQ-CFG-03` | Kích hoạt cấu hình an toàn | `UC-09` | `TenantConfiguration` | `POST /configurations/activate`| Kịch bản G, H |
| `REQ-DENG-03`| ETL nạp dữ liệu lũy thừa | `UC-10` | `fact_daily_revenue` | Script Python ETL | Kịch bản J |

## 9.2. Cấu Trúc Gói Mã Nguồn Chuẩn Sắp Triển Khai (Package Skeleton)

Dự án được cấu trúc theo mô hình **Package-by-Feature (Modular Domain)** chuẩn mực trong Java 25 & Spring Boot:

```
com.multiindustry.platform
├── common/                              # Thư viện dùng chung toàn hệ thống
│   ├── domain/                          # Value Objects: Money, TimeWindow
│   ├── exception/                       # Global Exception Handler & ProblemDetail
│   ├── security/                        # TenantContextHolder, JwtFilter
│   └── util/                            # ClockProvider, IdGenerator
├── modules/
│   ├── tenant/                          # Module Doanh nghiệp & Chi nhánh
│   │   ├── domain/                      # Tenant, Branch entities
│   │   ├── dto/                         # Request / Response DTOs
│   │   ├── repository/                  # TenantRepository, BranchRepository
│   │   ├── service/                     # TenantService, BranchService
│   │   └── web/                         # TenantController, BranchController
│   ├── identity/                        # Module Người dùng & Xác thực JWT
│   ├── catalog/                         # Module Danh mục Món ăn, Dịch vụ
│   ├── resource/                        # Module Quản lý Bàn, Phòng
│   ├── session/                         # Module Quản lý Phiên chơi Bi-a/Karaoke
│   ├── order/                           # Module Quản lý Đơn hàng & Dòng hàng
│   ├── payment/                         # Module Thanh toán Mô phỏng (Idempotent)
│   ├── configuration/                   # Module Động cơ Cấu hình & Bounded FSM
│   └── analytics/                       # Module API Truy vấn Báo cáo Phân tích
└── ManagementPlatformApplication.java   # Điểm khởi chạy ứng dụng Spring Boot
```

## 9.3. Phân Công Trách Nhiệm Nhóm & Ánh Xạ Kiến Trúc (Team Responsibility & Architecture Mapping)

Nhằm đảm bảo tính độc lập, cân đối khối lượng công việc và chất lượng kiểm thử trong nhóm 2 thành viên, toàn bộ hệ thống (từ Use Case, Module Backend, Data Pipeline đến Màn hình Frontend) được phân định theo ma trận domain sau:

| Trục Phân Định | Thành viên 1: Backend Core & Administration Lead | Thành viên 2: Data Engineering & Operations Lead |
| :--- | :--- | :--- |
| **Phạm vi Ca sử dụng (Use Cases)** | `UC-01` (Quản lý Doanh nghiệp & Chi nhánh)<br>`UC-02` (Đăng nhập & Xác thực JWT)<br>`UC-03` (Quản lý Danh mục món & Bảng giá)<br>`UC-04` (Quản lý Tài nguyên Bàn/Phòng)<br>`UC-09` (Cấu hình ngành & Bounded FSM) | `UC-05` (Order F&B & Quản lý Dòng hàng)<br>`UC-06` (Chiếm dụng Tài nguyên & Chống trùng lặp)<br>`UC-07` (Quản lý Phiên Bi-a/Karaoke & Cước giờ)<br>`UC-08` (Thanh toán mô phỏng Idempotent)<br>`UC-10` (Batch ETL & Kho dữ liệu Analytics) |
| **Backend & CSDL (Schema: public)** | `tenant`, `identity`, `catalog`, `configuration`<br>Tầng bảo mật `TenantContextHolder`, `JwtFilter`, Flyway migration ban đầu | `session`, `order`, `payment`, `analytics`<br>Chống tương tranh mở bàn (Partial Index, Row Lock), hạch toán hóa đơn |
| **Data Platform (Schema: analytics)** | Phối hợp định nghĩa Source Data Contract giữa OLTP và OLAP | Thiết kế Star Schema (`dim_*`, `fact_*`), xây dựng Python Batch ETL Pipeline (`data-platform/pipeline/`) |
| **Giao diện Frontend (React SPA)** | - Hạ tầng Frontend: Vite, React Router, TanStack Query, `apiClient.ts` Interceptors<br>- `auth/LoginPage`: Xác thực & phân quyền RBAC<br>- `dashboard/DashboardPage`: Chỉ số vận hành toàn công ty<br>- `resources/ResourcesPage`: Quản lý danh mục bàn, phòng, sân | - `sessions/SessionsPage`: Theo dõi thời gian thực phiên Bi-a/Karaoke, đếm giờ, đổi bàn, tính tiền giờ<br>- `orders/OrdersPage`: POS F&B, giỏ hàng, thêm món, thanh toán<br>- `reports/ReportsPage`: Báo cáo doanh thu & tỷ lệ lấp đầy tài nguyên |
| **Kịch bản Kiểm thử Chịu trách nhiệm** | Kịch bản A, E, F, G, H, K, N (Bảo mật, Phân quyền, FSM, Đa chi nhánh, Snapshot giá) | Kịch bản B, C, D, I, J, L, M (Tính cước giờ, Khóa tương tranh mở bàn, Thanh toán Idempotent, ETL lũy thừa, Star Schema) |

---

> **PHÊ DUYỆT BỞI HỘI ĐỒNG KIẾN TRÚC:** Tài liệu phân tích và thiết kế này là căn cứ kỹ thuật chính thức. Nhóm phát triển tuân thủ 100% các ranh giới module, lược đồ cơ sở dữ liệu và hợp đồng giao diện đã được duyệt.
