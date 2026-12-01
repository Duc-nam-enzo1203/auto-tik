/**
 * Conversation Evaluation Harness for AutoTik offline decision pipeline.
 * Run with: node tests/eval-harness.mjs
 */

import assert from 'node:assert/strict';
import { evaluateHandoff, matchRule } from '../src/shared/rules-engine.js';
import { adviseSize } from '../src/shared/size-advisor.js';
import { adviseOrderStatus } from '../src/shared/order-advisor.js';
import { searchKnowledgeBase } from '../src/shared/local-kb.js';
import { DEFAULT_RULES, DEFAULT_SETTINGS } from '../src/shared/constants.js';
import { DEFAULT_KB_DOCS } from '../src/shared/default-kb.js';

const allKbChunks = DEFAULT_KB_DOCS.flatMap((d) =>
  d.chunks.map((c) => ({ ...c, docName: d.name }))
);

function runOfflinePipeline({ lastCustomerMessage, hasMediaOnly = false, productContext = '', orderContext = '', messages = [] }) {
  const handoff = evaluateHandoff({
    lastMessageText: lastCustomerMessage,
    hasMediaOnly,
    handoffKeywords: DEFAULT_SETTINGS.handoffKeywords,
    handoffOnMediaOnly: true,
  });
  if (handoff.shouldHandoff) {
    return { action: 'handoff', reason: handoff.reason };
  }

  const hasLogisticsTicket = messages
    .slice(0, -1)
    .some((m) => /(phiếu dịch vụ|kho vận|j&t|ghn|ghtk|spx)/i.test(m.text || ''));
  if (
    hasLogisticsTicket &&
    /(chưa tới|chưa nhận|hôm rồi|ngày rồi|lâu quá|giao chậm|ship chậm|vẫn chưa)/i.test(lastCustomerMessage)
  ) {
    return { action: 'handoff', reason: 'logistics_delay_ticket' };
  }

  if (
    /(combo|bộ|cái|chiếc|đơn).*(nhận được|chỉ có|có mỗi|thiếu)\s*\d+|(nhận được|chỉ có|có mỗi|thiếu)\s*\d+\s*(bộ|cái|chiếc)|thiếu hàng|giao thiếu/i.test(
      lastCustomerMessage
    )
  ) {
    return { action: 'handoff', reason: 'missing_item_combo' };
  }

  const size = adviseSize(lastCustomerMessage, productContext);
  if (size.matched) {
    return { action: 'reply', source: 'size_chart', reply: size.reply };
  }

  const order = adviseOrderStatus({ lastCustomerMessage, messages, orderContext });
  if (order.matched) {
    return { action: 'reply', source: 'order_status', reply: order.reply };
  }

  let rule = matchRule(lastCustomerMessage, DEFAULT_RULES);
  if (!rule.matched && Array.isArray(messages) && messages.length > 1) {
    const kocRule = DEFAULT_RULES.find((r) => r.id === 'rule-koc' && r.enabled !== false);
    const alreadySentKoc = messages.some((m) => m.sender === 'shop' && /duyệt KOC/i.test(m.text || ''));
    const mentionedKoc = messages.some(
      (m) => m.sender === 'customer' && /\b(koc|kol|xin mẫu|booking|hợp tác.*review)\b/i.test(m.text || '')
    );
    if (kocRule && !alreadySentKoc && mentionedKoc) {
      rule = { matched: true, rule: kocRule, reply: kocRule.reply };
    }
  }
  if (rule.matched) {
    return { action: 'reply', source: 'rule', ruleId: rule.rule.id, reply: rule.reply };
  }

  const kb = searchKnowledgeBase(lastCustomerMessage, allKbChunks, {
    productContext,
    minScore: DEFAULT_SETTINGS.kbMinScore,
  });
  if (kb.matched) {
    return { action: 'reply', source: 'local_kb', reply: kb.answer };
  }

  return { action: 'fallback_ai' };
}

const EVAL_CASES = [
  {
    name: 'Tư vấn size áo T-shirt 1m75 72kg',
    input: { lastCustomerMessage: 'Mình cao 1m75 nặng 72kg mặc áo phông này size nào?', productContext: 'Áo T-Shirt Dream Tears' },
    check: (res) => res.action === 'reply' && res.source === 'size_chart' && /size L/i.test(res.reply),
  },
  {
    name: 'Tư vấn size Quần Cargo 1m71 63kg',
    input: { lastCustomerMessage: '1m71 63kg mặc vừa không shop', productContext: 'Quần Dài Cargo' },
    check: (res) => res.action === 'reply' && res.source === 'size_chart' && /size M/i.test(res.reply),
  },
  {
    name: 'Tư vấn size Hoodie 1m76 78kg',
    input: { lastCustomerMessage: 'Mình 78kg mặc áo hoodie size gì', productContext: 'Áo Hoodie' },
    check: (res) => res.action === 'reply' && res.source === 'size_chart' && /size XL/i.test(res.reply),
  },
  {
    name: 'KOC nhắn trước rồi gửi "Đây là kênh em ạ" -> nhận diện KOC từ lịch sử chat',
    input: {
      lastCustomerMessage: 'Đây là kênh em ạ',
      messages: [
        { sender: 'customer', text: 'E là KOC lhe hợp tác lên video review ạ' },
        { sender: 'shop', text: 'Cảm ơn bạn đã liên hệ!' },
        { sender: 'customer', text: 'Đây là kênh em ạ' },
      ],
    },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-koc',
  },
  {
    name: 'KOC xin mẫu',
    input: { lastCustomerMessage: 'Shop ơi mình là KOC xin mẫu review được không?' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-koc',
  },
  {
    name: 'Khách muốn hủy đơn',
    input: { lastCustomerMessage: 'Shop ơi hủy đơn giúp mình với' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-cancel-order',
  },
  {
    name: 'Khách muốn hoàn hàng',
    input: { lastCustomerMessage: 'Mình muốn hoàn hàng hoàn tiền ạ' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-refund',
  },
  {
    name: 'Khách đổi size khi đã nhận hàng',
    input: { lastCustomerMessage: 'Quần mình nhận hơi rộng shop hỗ trợ mình đổi size được ko' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-exchange-size',
  },
  {
    name: 'Khách đổi hàng mất tem mác',
    input: { lastCustomerMessage: 'Áo mình cắt tag mất rồi có đổi được không shop?' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-no-tag',
  },
  {
    name: 'Khách cảm ơn -> voucher 5 sao',
    input: { lastCustomerMessage: 'Thanks shop nha' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-thanks' && /5⭐/.test(res.reply),
  },
  {
    name: 'Đã có phiếu kho vận J&T + khách báo 4 hôm chưa tới -> Handoff',
    input: {
      lastCustomerMessage: '4 hôm rồi\nhàng thì chưa tới',
      messages: [
        { sender: 'shop', text: 'Đã tạo thành công phiếu dịch vụ của bạn. Nhà cung cấp kho vận J&T Express sẽ trả lời trong 24 giờ.' },
        { sender: 'customer', text: '4 hôm rồi' },
        { sender: 'customer', text: 'hàng thì chưa tới' },
      ],
    },
    check: (res) => res.action === 'handoff',
  },
  {
    name: 'Hàng bị rách / gửi nhầm mẫu -> đổi về đúng mẫu KHÔNG mất phí đổi',
    input: { lastCustomerMessage: 'Áo giao tới bị rách tay áo rồi shop ơi, mình muốn đổi về đúng mẫu' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-defect-wrong-item' && /KHÔNG mất phí đổi/.test(res.reply),
  },
  {
    name: 'Đổi size theo nhu cầu -> có thu phí ship',
    input: { lastCustomerMessage: 'Đổi size có mất phí ship không shop?' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-exchange-size-fee' && /thu phí ship/i.test(res.reply),
  },
  {
    name: 'Khách khiếu nại / đánh giá 1 sao -> Handoff',
    input: { lastCustomerMessage: 'Shop làm ăn kiểu gì vậy, mình đánh giá 1 sao và khiếu nại' },
    check: (res) => res.action === 'handoff',
  },
  {
    name: 'Khách xin SĐT / địa chỉ / Zalo -> từ chối theo chính sách TikTok',
    input: { lastCustomerMessage: 'Cho mình xin sđt hoặc kết bạn zalo mua ngoài nhé' },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-no-offplatform',
  },
  {
    name: 'Khách hỏi "Tôi cần nó sớm hơn" khi đơn Đang trung chuyển -> Dự kiến giao hàng',
    input: {
      lastCustomerMessage: 'Tôi cần nó sớm hơn',
      orderContext: 'Đơn #587435554260682340 | Trạng thái: Đang trung chuyển',
    },
    check: (res) => res.action === 'reply' && res.source === 'order_status' && /Dự kiến giao hàng/.test(res.reply),
  },
  {
    name: 'Khách hỏi "Tôi cần nó sớm hơn" khi đơn Đã giao hàng (đơn đổi) -> đang vận chuyển',
    input: {
      lastCustomerMessage: 'Tôi cần nó sớm hơn',
      orderContext: 'Đơn #587417760817973246 | Trạng thái: Đã giao hàng',
      messages: [
        { sender: 'shop', text: 'Dạ, shop đã hỗ trợ đổi size thành công cho mình rồi ạ' },
        { sender: 'customer', text: 'Tôi cần nó sớm hơn' },
      ],
    },
    check: (res) => res.action === 'reply' && res.source === 'order_status' && /đang vận chuyển/i.test(res.reply),
  },
  {
    name: 'Khách đính chính "Không của mình đơn đổi chứ k phải đơn mua" -> đơn đổi đang vận chuyển (không nhầm hoàn hàng)',
    input: {
      lastCustomerMessage: 'Không của mình đơn đổi chứ k phải đơn mua',
      orderContext: 'Đơn #587376808422442441 | Trạng thái: Đã giao hàng',
      messages: [
        { sender: 'customer', text: 'Bạn ơi xem đơn đổi của mình bao giờ thì dc thế' },
        { sender: 'shop', text: 'Nếu mình muốn biết chính xác hơn... Dự kiến giao hàng.' },
        { sender: 'customer', text: 'Không của mình đơn đổi chứ k phải đơn mua' },
      ],
    },
    check: (res) => res.action === 'reply' && res.source === 'order_status' && /đang vận chuyển/i.test(res.reply),
  },
  {
    name: 'Combo 2 bộ nhận được 1 bộ + gửi ảnh (hi.lam89) -> Handoff nhân viên kiểm tra',
    input: {
      lastCustomerMessage: 'Combo 2 bộ sao lại nhận được 1 bộ vậy ạ',
      orderContext: 'Đơn #587390586234767099 | Trạng thái: Đã giao hàng | SP: (Combo 2 Bộ) Set Bộ Nam Nữ Dream Tears',
    },
    check: (res) => res.action === 'handoff' && res.reason === 'missing_item_combo',
  },
  {
    name: 'Ảnh 1: Đơn "Đang chờ vận chuyển" mà khách xin đổi size -> báo chưa nhận được hàng (mục 2)',
    input: {
      lastCustomerMessage: 'E muốn đổi thành size L ạ\nMà đặt lại mất giá shop hỗ trợ e đổi size luôn được không ạ',
      orderContext: 'Đơn #587499139936912410 | Trạng thái: Đang chờ vận chuyển',
    },
    check: (res) => res.action === 'reply' && res.source === 'order_status' && /chưa nhận được hàng/i.test(res.reply),
  },
  {
    name: 'eminxgiiu: "shop ơiiii giao rùiiii mà rộng hơn thật... đổi cho em sz M" -> KHÔNG chào hỏi mặc định',
    input: {
      lastCustomerMessage: 'shop ơiiii giao rùiiii mà rộng hơn thật huhu shop trơ đổi cho em sz M vớiiiiii',
      orderContext: 'Đơn #587468840653457310 | Trạng thái: Đang trung chuyển',
    },
    check: (res) => res.ruleId !== 'rule-greeting' && res.action === 'reply',
  },
  {
    name: 'Ảnh 2: "kích cỡ không phù hợp với tôi / Áo hơi ngắn" (Đã giao hàng) -> xin ảnh tem mác đổi size',
    input: {
      lastCustomerMessage: 'kích cỡ không phù hợp với tôi\nÁo hơi ngắn',
      orderContext: 'Đơn #587476215148414883 | Trạng thái: Đã giao hàng',
    },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-exchange-size',
  },
  {
    name: 'denao706: Sau khi ghi nhận đơn đổi, khách hỏi "Khoảng bao lâu thì e nhận dc vậy ạ" -> báo đơn đổi đang vận chuyển',
    input: {
      lastCustomerMessage: 'Có r ạ\nKhoảng bao lâu thì e nhận dc vậy ạ',
      orderContext: 'Đơn #587222657601537848 | Trạng thái: Đã giao hàng',
      messages: [
        { sender: 'shop', text: 'Mình vui lòng cho shop xin ảnh thể hiện rõ sản phẩm còn nguyên tem mác ạ' },
        { sender: 'customer', text: 'Cho e hỏi mình ch lấy thông tin đổi size ạ' },
        { sender: 'shop', text: 'Dạ vâng, em ghi nhận thông tin đơn đổi của mình rồi ạ.' },
        { sender: 'customer', text: 'Có r ạ\nKhoảng bao lâu thì e nhận dc vậy ạ' },
      ],
    },
    check: (res) => res.action === 'reply' && res.source === 'order_status' && /đơn đổi size.*đang vận chuyển/i.test(res.reply),
  },
  {
    name: 'Khách phản hồi "Shop tv size mặc rộng mà kh hỗ trợ ạ" -> hỏi đặt trên live (miễn ship)',
    input: {
      lastCustomerMessage: 'Shop tv size mặc rộng mà kh hỗ trợ ạ',
    },
    check: (res) => res.action === 'reply' && res.ruleId === 'rule-live-size-support',
  },
  {
    name: 'Câu hỏi ngoài kịch bản -> đẩy sang AI (không trả lời bừa)',
    input: { lastCustomerMessage: 'Chất vải này giặt máy có bị ra màu không ạ?' },
    check: (res) => res.action === 'fallback_ai',
  },
];

let passed = 0;
for (const tc of EVAL_CASES) {
  const res = runOfflinePipeline(tc.input);
  try {
    assert.ok(tc.check(res), `Failed "${tc.name}": got ${JSON.stringify(res)}`);
    console.log(`PASS: ${tc.name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${tc.name} -> ${err.message}`);
    process.exitCode = 1;
  }
}

console.log(`\nEval Summary: ${passed}/${EVAL_CASES.length} scenarios passed.`);
