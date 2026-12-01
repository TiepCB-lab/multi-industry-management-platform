# F00 — Environment and Runtime Baseline

- Trạng thái: VERIFIED theo phê duyệt của người dùng ngày 01/12/2026; AC07 `ACCEPTED WITH EXCEPTION` vì ba file tạm vẫn còn, theo dõi [KI-12](../KNOWN_ISSUES.md).
- Bằng chứng nghiệm thu đầy đủ được giữ nguyên trong commit baseline `b38d9847f5ee317f140db5f618856492568eb98f`, file `docs/development/ACTIVE_FEATURE.md` tại commit đó. Đọc bằng `git show b38d984:docs/development/ACTIVE_FEATURE.md`.
- Kết quả đã chấp nhận: AC01–AC06 PASS; AC07 được chấp thuận ngoại lệ. Backend 91 pass/1 skip, frontend 52 pass, data-platform 75 pass; test Python có fixture/mock. Không suy ra ETL thật hoặc E2E nghiệp vụ đã đạt.
- Theo dõi Graphify, log và advisory tại [KNOWN_ISSUES](../KNOWN_ISSUES.md); trạng thái runtime và working tree cần kiểm tra lại khi dùng.
