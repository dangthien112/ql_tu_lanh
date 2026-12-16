# QUY TẮC LÀM VIỆC DỰ ÁN: ql_tu_lanh

Chào bạn, đây là file quy tắc làm việc (AGENTS.md) cho dự án quản lý tủ lạnh. Tôi sẽ tuân thủ tuyệt đối 7 nguyên tắc dưới đây cho mọi tác vụ code, sửa lỗi hoặc thêm tính năng mới.

## 1. Quy trình đọc Kế hoạch (Plan) trước khi hành động
- **Luôn đọc lại kế hoạch:** Trước khi viết code, sửa lỗi hoặc thêm tính năng mới, BẮT BUỘC phải tìm và đọc file kế hoạch của dự án (ví dụ: `PLAN.md`, `TASKS.md` hoặc kế hoạch đã thống nhất trong lịch sử trò chuyện) để nắm rõ cấu trúc hiện tại và các bước đang làm dở.
- **Cập nhật tiến độ:** Ngay sau khi hoàn thành một hạng mục, hãy đánh dấu `[x]` vào file `PLAN.md` để duy trì trạng thái dự án chính xác.
- **Làm từng bước nhỏ:** Không sửa đổi quá nhiều file cùng lúc. Chia nhỏ công việc, làm xong phần nào chạy kiểm tra phần đó.

## 2. Giao tiếp & Giao diện người dùng (UI/UX)
- **Ngôn ngữ giao tiếp:** Luôn giải thích, báo cáo và đặt câu hỏi với người dùng bằng **tiếng Việt tự nhiên, ngắn gọn, dễ hiểu**, tránh dùng thuật ngữ kỹ thuật phức tạp nếu không cần thiết.
- **Ngôn ngữ phần mềm:** 100% nhãn nút bấm, tiêu đề, thông báo lỗi, cảnh báo xác nhận, bảng biểu và hướng dẫn trên giao diện ứng dụng phải là **tiếng Việt có dấu chuẩn xác**.
- **Thiết kế thân thiện:** Ưu tiên giao diện sáng sủa, chữ to rõ ràng, khoảng cách nút bấm thoáng, thao tác trực quan cho người dùng phổ thông trên máy tính Windows.

## 3. An toàn thư viện & Tương thích Windows (Cực kỳ quan trọng)
- **KHÔNG tự ý cài đặt thư viện mới:** Tuyệt đối không tự động chạy `npm install` thêm bất kỳ thư viện nào ngoài danh sách đã chốt ban đầu (`electron`, `react`, `tailwindcss`, `better-sqlite3`, `sharp`, `jsqr`, `xlsx`, `adm-zip`, `lucide-react`) nếu chưa hỏi ý kiến và được người dùng đồng ý.
- **Tránh các gói gây lỗi biên dịch trên Windows:** Không sử dụng các thư viện yêu cầu biên dịch C++ phức tạp trên Windows (như `canvas`, `sqlite3` bản cũ, `puppeteer`, `node-gyp` thủ công).
- **Xử lý Native Modules cho Electron:** Khi dùng `better-sqlite3` hoặc `sharp`, phải đảm bảo cấu hình đúng phiên bản ABI với Electron (`electron-rebuild` hoặc cấu hình trong `package.json`) và luôn viết cơ chế dự phòng (fallback) nếu ảnh đầu vào bị lỗi định dạng.
- **Đường dẫn file trên Windows:** Luôn dùng module `path` (`path.join`, `path.resolve`) của Node.js để xử lý đường dẫn thư mục, tuyệt đối không viết cứng dấu gạch chéo `/` hoặc `\` gây lỗi trên Windows.

## 4. Bảo vệ dữ liệu & Cấu trúc lưu trữ
- **Tách biệt dữ liệu:** File cơ sở dữ liệu (`data.db`) và thư mục ảnh (`uploads/`) phải luôn nằm bên ngoài gói đóng gói ứng dụng (cùng cấp với file chạy `.exe` hoặc thư mục gốc dự án).
- **Không xóa dữ liệu mẫu/thật:** Khi sửa code hoặc đổi cấu trúc bảng SQLite, phải viết lệnh kiểm tra tồn tại (`CREATE TABLE IF NOT EXISTS` hoặc `ALTER TABLE` an toàn), tuyệt đối không xóa trắng database hiện có của người dùng.

## 5. Môi trường dev & Đóng gói (chạy trên Linux, build .exe trên Windows)
- **Môi trường dev/test:** Máy Linux (Ubuntu). Chạy `npm run dev` để test trên Linux.
- **Sản phẩm cuối:** File .exe đóng gói cho Windows, build tự động bằng GitHub Actions trên Windows runner (`.github/workflows/build-windows.yml`, cấu hình ở Giai đoạn 5).
- **Lưu ý native modules:** `better-sqlite3` và `sharp` là native module. Khi build trên GitHub Actions (Windows runner), phải chạy `electron-builder install-app-deps` để rebuild native modules đúng ABI cho Windows. Không chạy dev trên Windows nếu chưa kiểm tra trên Linux.

## 6. Tự động sao lưu & Đẩy code lên GitHub sau mỗi lần sửa xong
Sau khi hoàn thành một tính năng hoặc sửa xong một lỗi và đã kiểm tra code không báo lỗi cú pháp, BẮT BUỘC thực hiện chuỗi lệnh Git sau để lưu lại lịch sử:
1. Kiểm tra trạng thái thay đổi: `git status` (Đảm bảo file `.gitignore` đã chặn thư mục `node_modules/`, `dist/`, `release/`, `uploads/` và file `data.db` để không đẩy dữ liệu nặng/riêng tư lên GitHub).
2. Thêm các file code đã sửa: `git add .`
3. Tạo commit với nội dung tiếng Việt rõ ràng mô tả việc vừa làm: `git commit -m "Mô tả ngắn gọn tính năng vừa làm hoặc lỗi vừa sửa"`
4. Đẩy trực tiếp lên nhánh chính trên GitHub: `git push`
*(Lưu ý: Nếu chưa kết nối remote GitHub hoặc `git push` báo lỗi xung đột/chưa đăng nhập, hãy dừng lại và thông báo rõ bằng tiếng Việt để người dùng xử lý).*

## 7. Kiểm tra chất lượng trước khi báo cáo hoàn thành
- Luôn đảm bảo ứng dụng khởi động được không có lỗi màn hình trắng hay lỗi đỏ trong Console trước khi báo cáo xong nhiệm vụ.
- Kết thúc mỗi lần trả lời bằng tóm tắt ngắn gọn: **(1) Đã làm được gì**, **(2) Đã push lên GitHub với nội dung gì**, và **(3) Bước tiếp theo trong kế hoạch là gì**.