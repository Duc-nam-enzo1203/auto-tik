# AutoTik — TikTok Shop Seller Center Auto-Reply Chrome Extension

**AutoTik** là tiện ích mở rộng Chrome (**Manifest V3**) giúp tự động hóa chăm sóc khách hàng trên **TikTok Shop Seller Center** (`seller-vn.tiktok.com`, `seller.tiktok.com`, `*.tiktokglobalshop.com`). Extension kết hợp **Luật từ khóa**, **Chatbot Tài liệu Offline**, và **Google Gemini AI**, kèm cơ chế **Human Handoff** an toàn để chuyển nhân viên khi gặp tình huống nhạy cảm.

---

## Tính năng nổi bật

- **Kiến trúc phản hồi 3 lớp thông minh:**
  1. **Rule-based (Luật từ khóa):** Trả lời tức thì các câu hỏi phổ biến theo từ khóa (`contains`, `exact`, `regex`) và độ ưu tiên.
  2. **Chatbot Tài liệu Offline (Zero-API):** Nạp trực tiếp tài liệu **`.txt`**, **`.md`**, **`.csv`**, **`.json`** hoặc dán nội dung `Hỏi: ... / Đáp: ...`. Hỗ trợ tìm kiếm tiếng Việt **có dấu & không dấu**, kết hợp ngữ cảnh sản phẩm đang mở.
  3. **Google Gemini AI:** Tích hợp REST API (`v1beta/models/{model}:generateContent`), đọc lịch sử chat + thẻ sản phẩm/đơn hàng trên màn hình kết hợp Prompt & FAQ của Shop, tự động retry khi `503/429` và fallback sang `gemini-3.8-flash-lite`.
- **2 chế độ vận hành linh hoạt:**
  - **Copilot (Chờ duyệt):** Tự động điền câu trả lời gợi ý vào ô chat để nhân viên kiểm tra lại trước khi bấm gửi.
  - **Auto-send (Tự động gửi):** Tự động quét danh sách hội thoại `Chưa trả lời` / chưa đọc, mở từng hội thoại, đợi độ trễ tự nhiên (anti-spam) và gửi tin nhắn.
- **Bảo vệ an toàn (Human Handoff):**
  - Tự động bỏ qua không trả lời và gắn cảnh báo trên Side Panel (kèm badge số lượng trên icon) nếu phát hiện từ khóa nhạy cảm (*hoàn tiền, trả hàng, khiếu nại, bóc phốt, 1 sao...*), tin nhắn chỉ có ảnh/video, hoặc khi AI đánh giá cần nhân viên xử lý.
- **Chrome Side Panel & Nút nổi tiện lợi:**
  - Vừa xem khung chat TikTok Shop vừa quản lý Rules, nạp/test Tài liệu, cấu hình Gemini AI, theo dõi cảnh báo Handoff & nhật ký hoạt động.
  - Công cụ **Kiểm tra Selector** ngay trong tab *Nâng cao* giúp chẩn đoán nhanh nếu TikTok cập nhật giao diện.

---

## Cấu trúc thư mục

```text
auto-tik/
├── manifest.json                   # Cấu hình Chrome Extension Manifest V3
├── icons/                          # Icon 16x16, 48x48, 128x128
├── src/
│   ├── shared/
│   │   ├── constants.js            # Cấu hình mặc định, danh sách model Gemini, rules mẫu
│   │   ├── storage.js              # Wrapper cho chrome.storage.local
│   │   ├── rules-engine.js         # Engine kiểm tra Handoff & khớp Rule từ khóa
│   │   ├── local-kb.js             # Engine Chatbot Tài liệu Offline (hỗ trợ tiếng Việt không dấu)
│   │   └── gemini-client.js        # Client Google Gemini API (JSON schema + retry/fallback)
│   ├── background/
│   │   └── service-worker.js       # Điều phối luồng Handoff -> Rule -> Local KB -> Gemini
│   ├── content/
│   │   ├── selectors.js            # Bộ selector cho TikTok Shop Seller Center
│   │   ├── dom-adapter.js          # Đọc hội thoại, tin nhắn, đơn hàng/sản phẩm & gửi tin
│   │   ├── content.js              # Vòng quét tự động, nút nổi & xử lý reload context
│   │   └── content.css             # Giao diện nút nổi và thông báo toast trên trang
│   └── sidepanel/
│       ├── sidepanel.html          # Giao diện 5 tab: Tổng quan, Rules, Tài liệu, Gemini AI, Nâng cao
│       ├── sidepanel.css           # Styling giao diện tối hiện đại
│       └── sidepanel.js            # Logic đồng bộ cấu hình, nạp tài liệu & test chatbot
└── tests/
    └── engine.test.mjs             # Bộ Unit Test (Node.js built-in test runner)
```

---

## Cài đặt vào Chrome

1. Tải hoặc clone repository này về máy:
   ```bash
   git clone https://github.com/Duc-nam-enzo1203/auto-tik.git
   ```
2. Mở Chrome và truy cập `chrome://extensions/`.
3. Bật **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
4. Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `auto-tik`.
5. Ghim icon **AutoTik** lên thanh công cụ Chrome.

---

## Hướng dẫn sử dụng nhanh

1. Mở trang chat **TikTok Shop Seller Center** (ví dụ: `https://seller-vn.tiktok.com/chat/inbox/current`).
2. Bấm icon **AutoTik** (hoặc nút **Mở Panel** ở góc dưới màn hình) để mở **Side Panel**.
3. **Nạp kiến thức cho Chatbot:**
   - Tab **Rules:** Thêm các câu trả lời nhanh theo từ khóa cố định.
   - Tab **Tài liệu:** Tải lên file `.txt`, `.md`, `.csv`, `.json` hoặc dán nội dung `Hỏi: ... / Đáp: ...` để chạy **Chatbot Offline** (có ô *Hỏi thử* để kiểm tra ngay).
   - Tab **Gemini AI (tùy chọn):** Nhập API Key từ [Google AI Studio](https://aistudio.google.com/apikey), tùy chỉnh Prompt & FAQ của Shop.
4. Vào tab **Tổng quan**, chọn chế độ **Copilot** (khuyên dùng khi mới thử) hoặc **Auto-send**, rồi bật công tắc ở góc trên bên phải.

---

## Kiểm thử (Unit Tests)

Yêu cầu Node.js >= 20:

```bash
node --test tests/engine.test.mjs
```

Toàn bộ logic (`rules-engine.js`, `local-kb.js`, `gemini-client.js`) đều được kiểm thử độc lập không cần trình duyệt.
