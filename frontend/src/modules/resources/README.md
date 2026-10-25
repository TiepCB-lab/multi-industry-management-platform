# Resource Management UI

Có hai chế độ **sơ đồ mặt bằng** và **dạng thẻ**. Sơ đồ lưu riêng theo chi nhánh/khu vực, hỗ trợ kéo thả, kích thước/hình dáng, xoay, các mốc cửa/quầy/tường, hoàn tác, lưu/hủy và danh sách chưa bố trí. Dữ liệu dùng chung với POS qua demo store; thay đổi vị trí không sửa trạng thái phục vụ.

`FloorPlanView.tsx` quản lý bản nháp editor/viewer; `floor-plan.css` giữ styling theo theme chung; `shared/lib/floorPlan.ts` chứa geometry, gợi ý bố trí và validation. `FloorPlan`/`FloorPlanItem` nằm trong shared model; `saveFloorPlan` kiểm tra phạm vi chi nhánh/khu vực và lưu vào localStorage cùng workspace hiện tại. `NavigationGuardProvider` bảo vệ bản nháp khi điều hướng qua menu, tìm kiếm và chọn chi nhánh.

TODO khi nối backend: resource queries/mutations, kiểm tra xung đột và cập nhật trạng thái từ máy chủ; lưu sơ đồ phía server, RBAC editor/viewer và optimistic version. Lịch đặt chỗ chi tiết chưa được triển khai. Xem `docs/architecture/12-resource-floor-plans.md` và `docs/frontend-ui-guide.md` tại gốc repo.
