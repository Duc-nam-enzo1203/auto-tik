/**
 * Default configuration, rules, handoff keywords, and Gemini model options.
 */

export const STORAGE_KEYS = {
  SETTINGS: 'autotik_settings',
  RULES: 'autotik_rules',
  KB_DOCS: 'autotik_kb_docs',
  LOGS: 'autotik_logs',
  HANDOFFS: 'autotik_handoffs',
  PROCESSED_HASHES: 'autotik_processed_hashes',
  CUSTOM_SELECTORS: 'autotik_custom_selectors',
  LEARNED_EXAMPLES: 'autotik_learned_examples',
  COPILOT_STATS: 'autotik_copilot_stats',
};

export const GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Khuyên dùng - Nhanh & Mới nhất)' },
  { id: 'gemini-3.8-flash-lite', label: 'Gemini 3.8 Flash-Lite (Siêu nhanh, tiết kiệm)' },
  { id: 'gemini-3.8-pro', label: 'Gemini 3.8 Pro (Thông minh nhất cho câu hỏi khó)' },
];

export const DEFAULT_HANDOFF_KEYWORDS = [
  'khiếu nại',
  'lừa đảo',
  'bóc phốt',
  'đánh giá 1 sao',
  '1 sao',
  'hàng giả',
  'hàng nhái',
  'giao thiếu',
  'thiếu hàng',
  'gặp nhân viên',
  'gặp chủ shop',
  'tổng đài',
];

export const DEFAULT_SHOP_PROMPT = `Bạn là nhân viên chăm sóc khách hàng chuyên nghiệp, thân thiện của Shop Dream Tears trên TikTok Shop.
- Quy tắc xưng hô BẮT BUỘC đi đúng cặp (không được trộn chéo):
  + Cách 1 (ưu tiên, giống văn phong của shop): xưng "shop" / "bên mình" và gọi khách là "bạn" (hoặc "mình").
  + Cách 2 (khi khách lớn tuổi/xưng anh chị): xưng "em" và gọi khách là "anh/chị".
  + TUYỆT ĐỐI KHÔNG trộn chéo kiểu "em chào bạn" hay "mình hỗ trợ anh/chị".
- Trả lời ngắn gọn (1-3 câu), rõ ràng, lịch sự, đúng trọng tâm và tuân thủ đúng chính sách của Dream Tears trong phần FAQ.
- Khi khách hỏi tư vấn size, hãy đối chiếu chính xác với bảng size sản phẩm tương ứng (T-Shirt, Long Tee, Sweater, Hoodie, Quần Cargo, Quần Short Gió, Quần Nỉ).
- Tuyệt đối KHÔNG tự bịa ra giá khuyến mãi, cam kết hoàn tiền trực tiếp, hay thông tin không có trong dữ liệu.
- Nếu khách khiếu nại hàng lỗi/rách/thiếu/sai mẫu, tức giận, hoặc bạn không chắc chắn câu trả lời, hãy đặt shouldHandoff = true để chuyển cho nhân viên thật xử lý.`;

export const DEFAULT_SHOP_FAQ = `=== CHÍNH SÁCH DREAM TEARS ===
1. KOC xin mẫu: Nhắn trực tiếp bộ phận phụ trách duyệt KOC để đăng ký mẫu miễn phí, bộ phận CSKH không phụ trách xét duyệt.
2. Đổi size/mẫu khi CHƯA nhận hàng: Chưa thể đổi ngay, khách vui lòng nhận hàng trước rồi liên hệ shop đổi size theo chính sách hoặc đặt đơn mới.
3. Hủy đơn: Không thể hủy khi đơn đã xác nhận/giao ĐVVC; nếu không muốn nhận, báo shipper từ chối nhận để hoàn về shop.
4. Hoàn hàng/hoàn tiền: Khách tạo yêu cầu hoàn hàng/hoàn tiền trên TikTok Shop chọn lý do "Đổi ý". ĐVVC lấy hàng và cập nhật hệ thống xong TikTok Shop sẽ xét duyệt hoàn tiền (shop không hoàn tiền trực tiếp).
5. Giục giao hàng: Xem mục "Dự kiến giao hàng" trong chi tiết đơn hàng trên TikTok Shop.
6. Đổi size theo nhu cầu (đã nhận hàng): Đổi/trả trong 15 ngày từ ngày nhận; sản phẩm phải nguyên trạng, chưa sử dụng, chưa giặt tẩy, chưa chỉnh sửa, còn nguyên tem mác/tag. Đổi size theo nhu cầu CÓ thu phí ship. Xin khách ảnh sản phẩm còn nguyên tem mác -> hỏi đổi size gì -> xác nhận đổi.
7. Đổi hàng mất tem mác / đã qua sử dụng / hư hỏng do khách: Không hỗ trợ đổi hàng.
8. Thay đổi thông tin sau khi đặt (địa chỉ/SĐT): Không thể thay đổi khi đơn đã xác nhận/đang vận chuyển.
9. Hàng lỗi hoặc shop gửi nhầm mẫu (khách muốn đổi về đúng hàng như trên mẫu): Hoàn toàn KHÔNG mất phí đổi (shop chịu phí). Xin khách ảnh/video sản phẩm thực tế để kiểm tra và hỗ trợ đổi miễn phí.
10. Khách đặt trên Live / shop tư vấn size mặc bị rộng hoặc chật: Nếu chưa rõ có đặt trên live không thì hỏi "Bạn đặt trên live đúng không ạ?". Nếu khách xác nhận đặt trên live -> "Vậy không mất ship nha bạn!" (miễn phí ship đổi size).

=== BẢNG SIZE DREAM TEARS ===
- Áo T-Shirt (Regular): S (<1m7, 50-60kg) | M (>1m7, 61-68kg) | L (>1m73, 69-77kg) | XL (>1m75, 78-85kg).
- Áo Long Tee (Tay dài): S (<1m7, 50-60kg) | M (>1m7, 61-68kg) | L (>1m73, 69-77kg) | XL (>1m75, 78-85kg).
- Áo Sweater: M (<1m72, <60kg) | L (>1m73, 61-71kg) | XL (>1m73, 72-85kg).
- Áo Hoodie: M (<1m72, <60kg) | L (<1m73, 61-71kg) | XL (>1m73, 72-85kg).
- Quần Dài Cargo: S (<1m7, 50-59kg) | M (>1m7, 60-67kg) | L (>1m73, 68-77kg) | XL (>1m75, 78-85kg).
- Quần Short Gió: S (<1m7, 50-59kg) | M (>1m7, 60-67kg) | L (>1m73, 68-77kg) | XL (>1m75, 78-85kg).
- Quần Nỉ: M (>1m7, <60kg) | L (>1m73, 61-71kg) | XL (>1m75, 72-85kg).`;

export const DEFAULT_SETTINGS = {
  enabled: false,
  mode: 'copilot', // 'auto' | 'copilot'
  autoScanUnread: true,
  onlyReplyUnreplied: true,
  learnUserStyle: true,
  scanIntervalMs: 4000,
  minDelayMs: 1800,
  maxDelayMs: 3800,
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  useLocalKb: true,
  kbMinScore: 0.45,
  useGeminiFallback: true,
  shopName: 'Dream Tears',
  shopPrompt: DEFAULT_SHOP_PROMPT,
  shopFaq: DEFAULT_SHOP_FAQ,
  handoffKeywords: DEFAULT_HANDOFF_KEYWORDS,
  handoffOnMediaOnly: true,
  maxLogs: 100,
};

export const DEFAULT_RULES = [
  {
    id: 'rule-no-offplatform',
    name: 'Từ chối xin SĐT / Địa chỉ / Liên hệ ngoài sàn',
    enabled: true,
    matchType: 'contains',
    keywords: [
      'cho xin sđt',
      'xin sđt',
      'số điện thoại',
      'xin zalo',
      'cho zalo',
      'kết bạn zalo',
      'địa chỉ shop',
      'địa chỉ ở đâu',
      'shop ở đâu',
      'qua xem trực tiếp',
      'mua ngoài',
      'giao dịch ngoài',
      'số tài khoản',
      'link facebook',
    ],
    reply: 'Dạ theo quy định của TikTok Shop, shop chỉ hỗ trợ trao đổi và đặt hàng trực tiếp qua khung chat trên sàn ạ. Mình cần hỗ trợ gì cứ nhắn lại cho shop tại đây nhé ạ!',
    priority: 10,
  },
  {
    id: 'rule-greeting',
    name: 'Chào hỏi mặc định',
    enabled: true,
    matchType: 'exact_or_contains', // 'contains' | 'exact_or_contains' | 'regex'
    keywords: ['xin chào', 'hello', 'hi shop', 'shop ơi', 'alo', 'ad ơi'],
    reply: 'Dạ shop chào bạn ạ! Dream Tears có thể hỗ trợ bạn thông tin gì về sản phẩm, tư vấn size hoặc đơn hàng mình đang quan tâm ạ?',
    priority: 50,
  },
  {
    id: 'rule-koc',
    name: 'KOC nhắn tin xin mẫu',
    enabled: true,
    matchType: 'contains',
    keywords: ['xin mẫu', 'koc', 'kol', 'booking mẫu', 'mẫu miễn phí', 'nhận mẫu', 'xin sp mẫu'],
    reply: 'Dạ, bạn vui lòng nhắn trực tiếp đến bộ phận phụ trách duyệt KOC để được hỗ trợ đăng ký mẫu miễn phí nhé. Phần hỗ trợ CSKH của shop không phụ trách xét duyệt yêu cầu này nên chưa thể hỗ trợ bạn về vấn đề trên ạ. Cảm ơn bạn!',
    priority: 11,
  },
  {
    id: 'rule-defect-wrong-item',
    name: 'Hàng lỗi hoặc gửi nhầm mẫu (không mất phí đổi)',
    enabled: true,
    matchType: 'contains',
    keywords: [
      'hàng lỗi',
      'bị lỗi',
      'áo lỗi',
      'quần lỗi',
      'bị rách',
      'bị thủng',
      'lỗi đường may',
      'nhầm mẫu',
      'sai mẫu',
      'giao nhầm',
      'gửi nhầm',
      'gửi sai',
      'giao sai',
      'không đúng mẫu',
      'khác mẫu',
    ],
    reply: 'Dạ, shop rất xin lỗi mình vì sự cố hàng lỗi/gửi nhầm mẫu ạ! Trường hợp này mình muốn đổi về đúng sản phẩm như trên mẫu đã đặt sẽ hoàn toàn KHÔNG mất phí đổi ạ. Mình vui lòng gửi giúp shop ảnh/video sản phẩm thực tế nhận được để shop kiểm tra và hỗ trợ đổi hàng miễn phí cho mình ngay nhé ạ!',
    priority: 12,
  },
  {
    id: 'rule-no-tag',
    name: 'Đổi hàng nhưng không còn tem mác',
    enabled: true,
    matchType: 'contains',
    keywords: ['không còn tem', 'mất tem', 'cắt tag', 'mất tag', 'rách tem', 'giật tem', 'đã giặt', 'lỡ giặt'],
    reply: 'Dạ, shop hỗ trợ đổi hàng khi sản phẩm còn nguyên tem mác và chưa qua sử dụng ạ. Trường hợp áo không còn tem mác, bị hư hỏng hoặc đã qua sử dụng, shop rất tiếc không thể hỗ trợ đổi hàng. Mong mình thông cảm và phối hợp cùng shop ạ!',
    priority: 12,
  },
  {
    id: 'rule-change-before-receive',
    name: 'Đổi size/mẫu khi chưa nhận được hàng',
    enabled: true,
    matchType: 'contains',
    keywords: ['chưa nhận được hàng muốn đổi', 'chưa nhận hàng muốn đổi', 'đổi size giúp', 'đổi màu giúp', 'đổi mẫu giúp', 'lỡ đặt nhầm size', 'đặt nhầm size'],
    reply: 'Dạ, hiện tại mình chưa nhận được hàng nên shop chưa thể hỗ trợ đổi size hoặc màu ngay được ạ. Mình vui lòng nhận hàng trước, sau đó kiểm tra sản phẩm và nhắn lại shop để được hỗ trợ đổi size theo quy định chính sách, hoặc đặt lại đơn mới khác ạ.',
    priority: 13,
  },
  {
    id: 'rule-change-order-info',
    name: 'Thay đổi thông tin sau khi đặt hàng',
    enabled: true,
    matchType: 'contains',
    keywords: ['đổi địa chỉ', 'thay đổi địa chỉ', 'sai địa chỉ', 'đổi sđt', 'đổi số điện thoại', 'thay đổi thông tin'],
    reply: 'Dạ, shop rất tiếc ạ. Do đơn hàng của mình đã được xác nhận và đang trong quá trình xử lý/vận chuyển nên shop không thể hỗ trợ thay đổi thông tin đơn hàng trước khi nhận hàng ạ. Mong mình thông cảm và nhận hàng theo thông tin đã đặt giúp shop nhé ạ.',
    priority: 14,
  },
  {
    id: 'rule-cancel-order',
    name: 'Khách muốn hủy đơn hàng',
    enabled: true,
    matchType: 'contains',
    keywords: ['hủy đơn', 'huỷ đơn', 'hủy hàng', 'huỷ hàng', 'muốn hủy', 'muốn huỷ'],
    reply: 'Bên mình hiện không thể hủy đơn khi đơn đã được xác nhận/giao cho đơn vị vận chuyển ạ. Nếu bạn không có nhu cầu nhận hàng, khi bên giao hàng tới bạn vui lòng báo từ chối nhận để đơn được hoàn ngược về shop.',
    priority: 15,
  },
  {
    id: 'rule-refund',
    name: 'Khách muốn hoàn hàng / hoàn tiền',
    enabled: true,
    matchType: 'contains',
    keywords: ['hoàn hàng', 'hoàn tiền', 'trả hàng', 'trả lại hàng'],
    reply: 'Dạ, nếu mình không có nhu cầu nhận hàng và muốn hoàn tiền, mình vui lòng tạo yêu cầu hoàn hàng/hoàn tiền trên TikTok Shop và chọn lý do “Đổi ý” giúp shop ạ. Sau khi đơn vị vận chuyển đến lấy hàng và cập nhật trạng thái hoàn hàng trên hệ thống, TikTok Shop mới tiến hành xét duyệt và xử lý hoàn tiền theo quy định ạ. Shop không trực tiếp hoàn tiền, mong mình thông cảm ạ.',
    priority: 16,
  },
  {
    id: 'rule-live-size-support',
    name: 'Khách phản hồi shop tư vấn size / đặt trên Live',
    enabled: true,
    matchType: 'contains',
    keywords: ['shop tư vấn size', 'tư vấn mặc rộng', 'tư vấn mặc chật', 'tv size mặc rộng', 'tv size mặc chật', 'đặt trên live'],
    reply: 'Bạn đặt trên live đúng không ạ? Nếu đặt trên live và do shop tư vấn size bị rộng/chật thì không mất phí ship đổi nha bạn!',
    priority: 15,
  },
  {
    id: 'rule-exchange-size-fee',
    name: 'Hỏi phí ship khi đổi size',
    enabled: true,
    matchType: 'contains',
    keywords: ['đổi size có mất phí', 'phí đổi size', 'đổi size mất ship', 'ship đổi size', 'đổi size có tốn phí'],
    reply: 'Dạ khi đổi size theo nhu cầu của mình sẽ có thu phí ship vận chuyển ạ. Nếu sản phẩm còn nguyên tem mác và chưa qua sử dụng trong vòng 15 ngày nhận hàng, mình vui lòng gửi shop xin ảnh sản phẩm còn nguyên tem mác để shop hỗ trợ đổi size cho mình nhé ạ!',
    priority: 16,
  },
  {
    id: 'rule-exchange-size',
    name: 'Khách muốn đổi size (đã nhận hàng, có thu phí ship)',
    enabled: true,
    matchType: 'contains',
    keywords: [
      'đổi size',
      'đổi sz',
      'đổi thành size',
      'muốn đổi sang size',
      'hỗ trợ đổi size',
      'chật quá',
      'rộng quá',
      'hơi ngắn',
      'hơi chật',
      'hơi rộng',
      'rộng hơn',
      'chật hơn',
      'kích cỡ không phù hợp',
    ],
    reply: 'Sản phẩm được đổi/trả trong vòng 15 ngày tính từ ngày nhận hàng, sản phẩm cần còn nguyên tình trạng ban đầu, chưa qua sử dụng, chưa giặt tẩy, chưa chỉnh sửa và còn đầy đủ tem/tag/phụ kiện nếu có (lưu ý đổi size theo nhu cầu có thu phí ship ạ). Mình vui lòng cho shop xin ảnh thể hiện rõ sản phẩm còn nguyên tem mác ạ.',
    priority: 17,
  },
  {
    id: 'rule-urge-shipping',
    name: 'Khách giục giao hàng sớm',
    enabled: true,
    matchType: 'contains',
    keywords: [
      'bao lâu nhận được',
      'mấy ngày tới',
      'giao sớm',
      'giục giao',
      'ship nhanh',
      'khi nào nhận được',
      'bao giờ giao',
      'bao giờ nhận',
      'chưa tới',
      'chưa thấy giao',
      'lâu quá',
      'giao chậm',
      'ship chậm',
      'mấy hôm rồi',
      'hôm rồi',
    ],
    reply: 'Nếu mình muốn biết chính xác hơn khoảng thời gian nhận hàng, mình có thể vào chi tiết đơn hàng và xem tại mục “Dự kiến giao hàng”. Tại đây sẽ hiển thị thời gian giao hàng dự kiến để mình chủ động sắp xếp nhận hàng ạ.',
    priority: 20,
  },
  {
    id: 'rule-stock',
    name: 'Hỏi còn hàng không',
    enabled: true,
    matchType: 'contains',
    keywords: ['còn hàng không', 'còn k', 'còn ko', 'sẵn hàng'],
    reply: 'Dạ các phân loại hiển thị sáng trên giỏ hàng là shop vẫn còn sẵn hàng ạ. Bạn đặt sớm để shop đóng gói gửi đi trong ngày nhé!',
    priority: 22,
  },
  {
    id: 'rule-thanks',
    name: 'Khách cảm ơn',
    enabled: true,
    matchType: 'exact_or_contains',
    keywords: ['cảm ơn', 'cam on', 'thanks', 'thank', 'tks', 'tk shop'],
    reply: 'Dạ, nếu mình hài lòng với hỗ trợ của shop, ĐỪNG QUÊN ĐÁNH GIÁ 5⭐ ĐỂ NHẬN VOUCHER 10K nhé! ❤️ Cảm ơn mình đã ủng hộ shop!',
    priority: 60,
  },
];
