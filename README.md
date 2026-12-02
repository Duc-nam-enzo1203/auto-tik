# AutoTik — TikTok Shop Seller Center Auto-Reply Chrome Extension

**AutoTik** là tiện ích mở rộng Chrome (**Manifest V3**) hỗ trợ chăm sóc khách hàng trên **TikTok Shop Seller Center** (`seller-vn.tiktok.com`, `seller.tiktok.com`, `*.tiktokglobalshop.com`). Extension kết hợp **Kiểm tra bảng size & trạng thái đơn hàng**, **Luật từ khóa**, **Tài liệu Offline**, **Google Gemini AI** và **Chốt chặn chính sách TikTok**, kèm cơ chế **Human Handoff** chuyển nhân viên khi gặp tình huống nhạy cảm.

---

## Tính năng nổi bật

- **Pipeline quyết định tập trung (`src/shared/pipeline.js`):**
  1. **Theo dõi đổi size nhiều lượt & Human Handoff:** Tự động chuyển nhân viên (gắn cảnh báo đỏ + badge số lượng trên icon) khi gặp từ khóa khiếu nại/1 sao, tin nhắn chỉ có ảnh/video ngoài luồng, đơn đã có phiếu kho vận báo giao chậm, hoặc khách báo giao thiếu số lượng combo.
  2. **Tư vấn bảng size & kiểm tra đơn hàng (`size-advisor.js`, `order-advisor.js`):** Phân tích chiều cao/cân nặng (hỗ trợ cả viết tắt như `m78`, `68kg`) đối chiếu 7 bảng size sản phẩm; đọc trạng thái đơn hàng (`Đang chờ vận chuyển`, `Đang trung chuyển`, `Đã giao hàng`) và phân biệt đơn mua trên sàn vs đơn đổi size.
  3. **Luật từ khóa (`rules-engine.js`):** Xử lý nhanh các kịch bản cố định (từ chối SĐT/địa chỉ, KOC xin mẫu, đổi size có thu phí ship, hàng lỗi/nhầm mẫu đổi miễn phí, đặt trên Live miễn ship, hủy/hoàn đơn, cảm ơn 5⭐), có kiểm tra phủ định (`"không muốn hủy"`).
  4. **Tài liệu Offline (`local-kb.js`):** Nạp file `.txt`, `.md`, `.csv`, `.json` hoặc dán trực tiếp nội dung; hỗ trợ tiếng Việt có dấu, không dấu và các từ viết tắt phổ biến (`sz`, `ko`, `dc`, `hn`, `tv`).
  5. **Google Gemini AI (`gemini-client.js`):** Tích hợp REST API `v1beta` kèm tự dò danh sách model khả dụng (`ListModels`), retry/fallback, timeout chống treo, che PII (SĐT, email, CCCD, địa chỉ) trước khi gửi và tự động Handoff nếu `confidence === 'low'`.
- **Chốt chặn chính sách TikTok Shop (`policy-guard.js`):** Kiểm duyệt mọi câu trả lời đầu ra trước khi điền vào khung chat, chặn/thay thế số điện thoại, địa chỉ, email, link ngoài, Zalo/Facebook và các từ dễ bị sàn quét vi phạm (`điện thoại`, `sđt`, `shipper`, `liên hệ`).
- **Học giọng điệu & phản hồi Copilot (`style-learner.js`):**
  - Ghi nhận cặp hội thoại `{ Khách -> Nhân viên }` (kể cả khi tắt AutoTik để chat tay) để rút trích đặc trưng giọng điệu (độ dài câu, cách xưng hô, trợ từ) đưa vào prompt Gemini — **không** tái dùng nguyên văn câu trả lời riêng của khách cũ cho khách mới.
  - Theo dõi tỉ lệ nhân viên giữ nguyên (`accepted`) hay chỉnh sửa (`edited`) gợi ý Copilot để ưu tiên học từ câu đã sửa.
- **2 chế độ vận hành:**
  - **Copilot (Khuyên dùng):** Điền gợi ý vào ô chat để nhân viên kiểm tra và bấm Gửi.
  - **Auto-send:** Tự động quét các hội thoại `Chưa trả lời` / `Hết hạn sau ...`, đợi chuyển DOM hoàn tất (tránh dính ngữ cảnh cũ), delay ngẫu nhiên và tự bấm Gửi.

---

## Cấu trúc thư mục

```text
auto-tik/
├── manifest.json                   # Cấu hình Chrome Extension Manifest V3
├── icons/                          # Icon 16x16, 48x48, 128x128
├── document/                       # Tài liệu nghiệp vụ & ảnh bảng size tham chiếu
├── src/
│   ├── shared/
│   │   ├── constants.js            # Cấu hình mặc định, handoff keywords mặc định, rules mẫu
│   │   ├── default-kb.js           # Tài liệu Knowledge-Base mặc định
│   │   ├── storage.js              # Wrapper cho chrome.storage.local
│   │   ├── pipeline.js             # Pipeline ra quyết định thuần (dùng chung cho SW & Eval)
│   │   ├── rules-engine.js         # Engine kiểm tra Handoff & khớp Rule từ khóa
│   │   ├── local-kb.js             # Engine Chatbot Tài liệu Offline (không dấu + viết tắt)
│   │   ├── size-advisor.js         # Bộ tư vấn bảng size theo chiều cao/cân nặng
│   │   ├── order-advisor.js        # Bộ kiểm tra trạng thái đơn hàng & ngữ cảnh đơn đổi
│   │   ├── policy-guard.js         # Bộ kiểm duyệt tuân thủ chính sách chat TikTok Shop
│   │   ├── style-learner.js        # Trích xuất giọng điệu nhân viên & lọc câu học
│   │   └── gemini-client.js        # Client Google Gemini API (ListModels + retry/fallback + PII mask)
│   ├── background/
│   │   └── service-worker.js       # Điều phối storage, badge & gọi pipeline.js
│   ├── content/
│   │   ├── selectors.js            # Bộ selector cho TikTok Shop Seller Center
│   │   ├── dom-adapter.js          # Đọc hội thoại/đơn hàng, gắn sao, chờ chuyển tab, gửi tin
│   │   ├── content.js              # Vòng quét, học thụ động, phản hồi Copilot & nút nổi
│   │   └── content.css             # Giao diện nút nổi và thông báo toast trên trang
│   └── sidepanel/
│       ├── sidepanel.html          # Giao diện 5 tab: Tổng quan, Rules, Tài liệu, Gemini AI, Nâng cao
│       ├── sidepanel.css           # Styling giao diện tối
│       └── sidepanel.js            # Đồng bộ cấu hình, nạp tài liệu, thống kê Copilot & mẫu học
└── tests/
    ├── engine.test.mjs             # Unit tests (Node.js built-in test runner)
    └── eval-harness.mjs            # Bộ đánh giá kịch bản hội thoại trên pipeline.js thật
```

---

## Cài đặt vào Chrome

1. Clone repository về máy:
   ```bash
   git clone https://github.com/Duc-nam-enzo1203/auto-tik.git
   ```
2. Mở Chrome và truy cập `chrome://extensions/`.
3. Bật **Developer mode** ở góc trên bên phải.
4. Bấm **Load unpacked** và chọn thư mục `auto-tik`.
5. Ghim icon **AutoTik** lên thanh công cụ Chrome.

---

## Hướng dẫn sử dụng nhanh

1. Mở **TikTok Shop Seller Center** (`https://seller-vn.tiktok.com/chat/inbox/current`).
2. Bấm icon **AutoTik** (hoặc nút **Mở Panel**) để mở Side Panel.
3. Tab **Rules** & **Tài liệu**: Bấm **Nạp mặc định** nếu muốn đồng bộ lại bộ luật/tài liệu chuẩn, hoặc tải lên file `.txt`, `.md`, `.csv`, `.json` riêng của shop.
4. Tab **Gemini AI (tùy chọn)**: Nhập API Key từ [Google AI Studio](https://aistudio.google.com/apikey) rồi bấm **Test kết nối Gemini** để extension tự dò model khả dụng.
5. Tab **Tổng quan**: Chọn **Copilot** (khuyên dùng) hoặc **Auto-send**, rồi bật công tắc ở góc trên bên phải.

---

## Kiểm thử (Unit Tests & Eval Harness)

Yêu cầu Node.js >= 20:

```bash
node --test tests/engine.test.mjs
node tests/eval-harness.mjs
```
