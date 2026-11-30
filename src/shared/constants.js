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
};

export const GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Khuyên dùng - Nhanh & Mới nhất)' },
  { id: 'gemini-3.8-flash-lite', label: 'Gemini 3.8 Flash-Lite (Siêu nhanh, tiết kiệm)' },
  { id: 'gemini-3.8-pro', label: 'Gemini 3.8 Pro (Thông minh nhất cho câu hỏi khó)' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Cũ - chỉ dùng nếu key còn hỗ trợ)' },
];

export const DEFAULT_HANDOFF_KEYWORDS = [
  'hoàn tiền',
  'trả hàng',
  'khiếu nại',
  'lừa đảo',
  'bóc phốt',
  'đánh giá 1 sao',
  '1 sao',
  'hàng giả',
  'hàng nhái',
  'bị rách',
  'bị vỡ',
  'giao thiếu',
  'sai mẫu',
  'gặp nhân viên',
  'gặp chủ shop',
  'tổng đài',
];

export const DEFAULT_SHOP_PROMPT = `Bạn là nhân viên chăm sóc khách hàng chuyên nghiệp, thân thiện của Shop trên TikTok Shop.
- Xưng hô: "em" và gọi khách là "anh/chị" (hoặc "bạn" nếu khách trẻ trung).
- Trả lời ngắn gọn (2-4 câu), rõ ràng, lịch sự, đúng trọng tâm câu hỏi.
- Dựa vào thông tin sản phẩm, đơn hàng và lịch sử chat được cung cấp để tư vấn chính xác.
- Tuyệt đối KHÔNG tự bịa ra giá khuyến mãi, cam kết hoàn tiền, hay thông tin không có trong dữ liệu.
- Nếu khách hỏi về khiếu nại, hư hỏng, hoàn tiền, hoặc bạn không chắc chắn câu trả lời, hãy đặt shouldHandoff = true để chuyển cho nhân viên thật xử lý.`;

export const DEFAULT_SHOP_FAQ = `- Thời gian giao hàng: Nội thành 1-2 ngày, liên tỉnh 3-5 ngày làm việc.
- Giờ làm việc hỗ trợ: 8h30 - 21h30 hàng ngày.
- Đổi trả: Hỗ trợ đổi size/mẫu trong 7 ngày nếu sản phẩm còn nguyên tem mác (khách quay video khui hàng giúp shop).`;

export const DEFAULT_SETTINGS = {
  enabled: false,
  mode: 'copilot', // 'auto' | 'copilot'
  autoScanUnread: true,
  scanIntervalMs: 4000,
  minDelayMs: 1800,
  maxDelayMs: 3800,
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash',
  useLocalKb: true,
  kbMinScore: 0.28,
  useGeminiFallback: true,
  shopName: 'Shop của bạn',
  shopPrompt: DEFAULT_SHOP_PROMPT,
  shopFaq: DEFAULT_SHOP_FAQ,
  handoffKeywords: DEFAULT_HANDOFF_KEYWORDS,
  handoffOnMediaOnly: true,
  maxLogs: 100,
};

export const DEFAULT_RULES = [
  {
    id: 'rule-greeting',
    name: 'Chào hỏi mặc định',
    enabled: true,
    matchType: 'exact_or_contains', // 'contains' | 'exact_or_contains' | 'regex'
    keywords: ['xin chào', 'hello', 'hi shop', 'shop ơi', 'alo', 'ad ơi'],
    reply: 'Dạ em chào anh/chị ạ! Shop có thể hỗ trợ anh/chị thông tin gì về sản phẩm hoặc đơn hàng mình đang quan tâm ạ?',
    priority: 10,
  },
  {
    id: 'rule-shipping',
    name: 'Hỏi thời gian giao hàng / phí ship',
    enabled: true,
    matchType: 'contains',
    keywords: ['bao lâu nhận được', 'mấy ngày tới', 'ship bao nhiêu', 'phí ship', 'freeship'],
    reply: 'Dạ đơn hàng trên TikTok Shop thường giao nội thành 1-2 ngày, liên tỉnh 3-5 ngày ạ. Anh/chị bấm vào sản phẩm để xem phí ship và mã Freeship của TikTok áp dụng cho tài khoản mình nhé!',
    priority: 20,
  },
  {
    id: 'rule-stock',
    name: 'Hỏi còn hàng không',
    enabled: true,
    matchType: 'contains',
    keywords: ['còn hàng không', 'còn k', 'còn ko', 'sẵn hàng'],
    reply: 'Dạ các phân loại hiển thị sáng trên giỏ hàng là shop vẫn còn sẵn hàng ạ. Anh/chị đặt sớm để shop đóng gói gửi đi trong ngày nhé!',
    priority: 20,
  },
];
