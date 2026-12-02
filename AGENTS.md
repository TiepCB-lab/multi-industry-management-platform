# Tài liệu cá nhân

Tôn trọng các chỉ dẫn riêng của người dùng về tài liệu học tập cá nhân; không đưa tài liệu cá nhân vào commit chung nếu chưa được yêu cầu.

<!-- graphify:start -->
# Graphify — Code Intelligence

Graphify is the project's code-graph tool. Use the globally installed `graphify` skill and CLI; the local graph is `graphify-out/graph.json` and its summary is `graphify-out/GRAPH_REPORT.md`.

- Before exploring a flow or changing existing code, use `graphify query "<concept or symbol>"`, `graphify explain "<symbol>"`, or `graphify affected "<symbol>" --depth 2` as appropriate. Narrow ambiguous names and truncated results and inspect source and tests to confirm findings.
- Graph edges can be extracted or inferred; missing edges, an empty result, or a small affected set do not prove safety. Graphify does not assign a GitNexus-style risk rating or guarantee complete call, security, or dynamic-dispatch analysis. Assess risk using source, callers, tests, and the task context.
- Refresh the code graph after relevant changes with `graphify update .`; if the graph does not exist, use `graphify extract . --code-only`. The code-only graph does not cover prose documents, images, or all SQL semantics. Do not send project content to a remote provider without the user's authorization.
- Before a commit, review `git status`, staged and unstaged diffs, and relevant Graphify relationships; explicitly inspect untracked files. A graph query is not a substitute for tests or a complete diff review.
- Keep the generated `graphify-out/` local and do not add it to commits unless explicitly requested.
<!-- graphify:end -->

# Phương pháp làm việc Ponytail

- Sử dụng skill `ponytail` cùng Graphify trong mỗi nhiệm vụ của dự án; đọc hướng dẫn skill hiện có trước khi áp dụng và điều chỉnh theo phạm vi công việc được giao.
- Ưu tiên tái sử dụng code, thành phần, công cụ và kiểm thử phù hợp đã có; chọn thay đổi đơn giản nhất đáp ứng đầy đủ yêu cầu để giảm thời gian và tránh phát sinh phần không cần thiết.
- Không đánh đổi tính đúng đắn, bảo mật, kiểm thử cần thiết hoặc quality gate để giảm thời gian. Nếu Ponytail hoặc Graphify không khả dụng, báo rõ giới hạn và tiếp tục theo các chỉ dẫn còn áp dụng.

# Phát triển theo feature

- Bắt đầu từ [trạng thái hiện tại](docs/development/CURRENT_STATE.md), [feature đang chọn](docs/development/ACTIVE_FEATURE.md) và [roadmap](docs/development/FEATURE_ROADMAP.md); thực hiện theo [workflow](docs/development/FEATURE_WORKFLOW.md) và [Definition of Done](docs/development/DEFINITION_OF_DONE.md).
- Chỉ làm feature và phạm vi được giao; nêu dependency và chủ sở hữu khi cần thay đổi phân hệ khác. Không suy ra đã nghiệm thu từ source, WBS hay trạng thái thẻ.
- Mỗi feature cần acceptance criteria, bằng chứng theo từng tầng và ghi nhận blocker. Không chạy test ghi/xóa trên database đang sử dụng; chỉ dùng database kiểm thử riêng đã xác nhận đích.
- Phân biệt issue BLOCKING với NON-BLOCKING theo ảnh hưởng đến mục tiêu và rủi ro nghiệm thu. Chỉ hoãn issue NON-BLOCKING khi người dùng phê duyệt rõ ràng; ghi phạm vi, lý do, bằng chứng, owner và việc còn lại. Không che giấu lỗi hoặc tự hạ tiêu chí.

# Kiểm tra code bằng SonarQube

- Sau khi hoàn thành thay đổi code ở từng file, kiểm tra file đó bằng SonarQube; có thể sử dụng SonarQube for IDE đã cài trong IDE Antigravity đang mở. Xem và xử lý các phát hiện liên quan trong phạm vi công việc; ghi nhận các vấn đề còn lại theo workflow.
- Ghi nhận kết quả kiểm tra và phạm vi phân tích. Không coi kết quả phân tích từng file là kết quả Quality Gate của toàn dự án hoặc thay thế cho test. Nếu SonarQube không khả dụng hoặc không kiểm tra được file, báo rõ giới hạn và không báo kiểm tra đã thành công.
