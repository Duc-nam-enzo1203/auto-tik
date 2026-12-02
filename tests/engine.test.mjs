import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeText,
  evaluateHandoff,
  matchRule,
  computeMessageHash,
} from '../src/shared/rules-engine.js';
import {
  buildSystemInstruction,
  buildConversationPrompt,
  generateGeminiReply,
  maskSensitivePii,
} from '../src/shared/gemini-client.js';
import {
  stripDiacritics,
  parseKnowledgeDocument,
  searchKnowledgeBase,
} from '../src/shared/local-kb.js';
import {
  parseBodyMetrics,
  detectProductChart,
  adviseSize,
} from '../src/shared/size-advisor.js';
import {
  extractStylePairs,
  mergeLearnedExamples,
  findLearnedReply,
  summarizeStyleProfile,
} from '../src/shared/style-learner.js';
import {
  detectPolicyViolation,
  enforceTikTokPolicy,
  SAFE_POLICY_FALLBACK_REPLY,
} from '../src/shared/policy-guard.js';
import { adviseOrderStatus } from '../src/shared/order-advisor.js';
import { DEFAULT_KB_DOCS } from '../src/shared/default-kb.js';
import { DEFAULT_RULES, DEFAULT_SETTINGS } from '../src/shared/constants.js';

test('normalizeText trims, lowercases, and collapses spaces', () => {
  assert.equal(normalizeText('  Xin   Chào   Shop  '), 'xin chào shop');
  assert.equal(normalizeText(''), '');
});

test('evaluateHandoff detects sensitive keywords and media-only messages', () => {
  const kwResult = evaluateHandoff({
    lastMessageText: 'Shop ơi lừa đảo mình muốn Khiếu Nại',
    hasMediaOnly: false,
    handoffKeywords: DEFAULT_SETTINGS.handoffKeywords,
    handoffOnMediaOnly: true,
  });
  assert.equal(kwResult.shouldHandoff, true);
  assert.match(kwResult.reason, /lừa đảo|khiếu nại/i);

  const mediaResult = evaluateHandoff({
    lastMessageText: '',
    hasMediaOnly: true,
    handoffKeywords: DEFAULT_SETTINGS.handoffKeywords,
    handoffOnMediaOnly: true,
  });
  assert.equal(mediaResult.shouldHandoff, true);

  const safeResult = evaluateHandoff({
    lastMessageText: 'Áo này size M còn hàng không shop?',
    hasMediaOnly: false,
    handoffKeywords: DEFAULT_SETTINGS.handoffKeywords,
    handoffOnMediaOnly: true,
  });
  assert.equal(safeResult.shouldHandoff, false);
});

test('matchRule respects priority, matchType, and ignores disabled/invalid rules', () => {
  const customRules = [
    ...DEFAULT_RULES,
    {
      id: 'rule-disabled',
      name: 'Disabled',
      enabled: false,
      matchType: 'contains',
      keywords: ['còn hàng'],
      reply: 'Should not match',
      priority: 1,
    },
    {
      id: 'rule-regex',
      name: 'Hỏi size theo cân nặng',
      enabled: true,
      matchType: 'regex',
      keywords: ['\\b\\d{2,3}\\s?kg\\b'],
      reply: 'Anh/chị cho em xin thêm chiều cao để tư vấn chuẩn size nhé!',
      priority: 5,
    },
    {
      id: 'rule-bad-regex',
      name: 'Invalid regex',
      enabled: true,
      matchType: 'regex',
      keywords: ['[unclosed'],
      reply: 'Never',
      priority: 1,
    },
  ];

  const greeting = matchRule('Hi shop ơi', customRules);
  assert.equal(greeting.matched, true);
  assert.equal(greeting.rule.id, 'rule-greeting');

  const weight = matchRule('Mình 65kg mặc vừa không?', customRules);
  assert.equal(weight.matched, true);
  assert.equal(weight.rule.id, 'rule-regex');

  const noMatch = matchRule('Chất liệu vải này có bị nhăn khi giặt máy không?', customRules);
  assert.equal(noMatch.matched, false);
});

test('computeMessageHash is deterministic and distinct for different messages', () => {
  const h1 = computeMessageHash('conv1::hello');
  const h2 = computeMessageHash('conv1::hello');
  const h3 = computeMessageHash('conv1::bye');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('buildSystemInstruction and buildConversationPrompt include shop and product context', () => {
  const sys = buildSystemInstruction({
    shopName: 'Sergio Store',
    shopPrompt: 'Tư vấn nhiệt tình',
    shopFaq: 'Freeship đơn từ 99k',
  });
  assert.match(sys, /Sergio Store/);
  assert.match(sys, /Freeship đơn từ 99k/);

  const prompt = buildConversationPrompt({
    customerName: 'Minh',
    productContext: 'Áo thun Cotton 199k',
    orderContext: 'Đơn #12345 - Đang giao',
    messages: [
      { sender: 'customer', text: 'Áo này co giãn không?' },
      { sender: 'shop', text: 'Dạ có co giãn nhẹ ạ.' },
      { sender: 'customer', text: 'Mặc mùa hè mát không?' },
    ],
  });
  assert.match(prompt, /Áo thun Cotton 199k/);
  assert.match(prompt, /Đơn #12345/);
  assert.match(prompt, /Khách: Mặc mùa hè mát không\?/);
});

test('generateGeminiReply calls v1beta generateContent with x-goog-api-key and parses JSON', async () => {
  let capturedUrl = '';
  let capturedHeaders = {};
  const mockFetch = async (url, init) => {
    capturedUrl = url;
    capturedHeaders = init.headers;
    return {
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    shouldHandoff: false,
                    handoffReason: '',
                    confidence: 'high',
                    reply: 'Dạ áo chất cotton 100% thấm hút mồ hôi, mặc mùa hè rất mát ạ!',
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  };

  const result = await generateGeminiReply({
    apiKey: 'AIzaTestKey123',
    model: 'gemini-3.8-flash',
    settings: DEFAULT_SETTINGS,
    conversation: {
      customerName: 'Lan',
      messages: [{ sender: 'customer', text: 'Áo này mặc mát không shop?' }],
    },
    fetchImpl: mockFetch,
  });

  assert.equal(
    capturedUrl,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'
  );
  assert.equal(capturedHeaders['x-goog-api-key'], 'AIzaTestKey123');
  assert.equal(result.shouldHandoff, false);
  assert.equal(result.confidence, 'high');
  assert.match(result.reply, /cotton/i);
});

test('generateGeminiReply retries on 503 and falls back to gemini-3.8-flash-lite', async () => {
  const calledUrls = [];
  const mockFetch = async (url) => {
    calledUrls.push(url);
    if (url.includes('gemini-3.8-flash:generateContent')) {
      return { ok: false, status: 503, text: async () => 'UNAVAILABLE' };
    }
    return {
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    shouldHandoff: false,
                    handoffReason: '',
                    confidence: 'high',
                    reply: 'Dạ shop hỗ trợ ngay ạ!',
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  };

  const result = await generateGeminiReply({
    apiKey: 'AIzaTestKey123',
    model: 'gemini-3.8-flash',
    settings: DEFAULT_SETTINGS,
    conversation: {
      customerName: 'An',
      messages: [{ sender: 'customer', text: 'Shop ơi tư vấn giúp em' }],
    },
    fetchImpl: mockFetch,
    sleepImpl: async () => { },
  });

  assert.equal(calledUrls.length, 4); // 3 attempts on primary + 1 on fallback
  assert.match(calledUrls[3], /gemini-3\.8-flash-lite:generateContent/);
  assert.equal(result.reply, 'Dạ shop hỗ trợ ngay ạ!');
});

test('local-kb parses Q&A, CSV, JSON and answers diacritic-insensitive Vietnamese queries', () => {
  assert.equal(stripDiacritics('Đổi size áo được không?'), 'doi size ao duoc khong');

  const qaText = `Hỏi: Áo sweater có những size nào?
Đáp: Dạ áo sweater có size M (dưới 60kg), L (61-70kg), XL (71-82kg) ạ!

Hỏi: Quần jean có co giãn không?
Đáp: Dạ quần jean chất denim co giãn nhẹ mặc rất thoải mái ạ.`;

  const qaChunks = parseKnowledgeDocument(qaText, 'faq.txt');
  assert.equal(qaChunks.length, 2);

  const csvChunks = parseKnowledgeDocument(
    'cau hoi,cau tra loi\n"Bao lâu nhận hàng","Nội thành 1-2 ngày, tỉnh 3-5 ngày ạ"',
    'ship.csv'
  );
  assert.equal(csvChunks.length, 1);

  const jsonChunks = parseKnowledgeDocument(
    JSON.stringify([{ question: 'Chất liệu vải', answer: 'Cotton 100% thấm hút mồ hôi ạ' }]),
    'info.json'
  );
  assert.equal(jsonChunks.length, 1);

  const allChunks = [...qaChunks, ...csvChunks, ...jsonChunks];

  // Diacritic-free query should still match!
  const res1 = searchKnowledgeBase('ao sweater co size nao vay shop', allChunks, {
    productContext: 'Áo Sweater Dream Tears',
  });
  assert.equal(res1.matched, true);
  assert.match(res1.answer, /61-70kg/);

  const res2 = searchKnowledgeBase('chat lieu vai gi vay', allChunks);
  assert.equal(res2.matched, true);
  assert.match(res2.answer, /Cotton 100%/);

  const unrelated = searchKnowledgeBase('thời tiết hôm nay thế nào', allChunks);
  assert.equal(unrelated.matched, false);
});

test('size-advisor parses height/weight and recommends Dream Tears sizes from images', () => {
  assert.deepEqual(parseBodyMetrics('Mình cao 1m72 nặng 65kg'), { heightCm: 172, weightKg: 65 });
  assert.deepEqual(parseBodyMetrics('1m7 55 cân'), { heightCm: 170, weightKg: 55 });
  assert.deepEqual(parseBodyMetrics('m78 68kg nên mặc size gì'), { heightCm: 178, weightKg: 68 });

  assert.equal(detectProductChart('Áo hoodie mặc size nào?').id, 'hoodie');
  assert.equal(detectProductChart('Mình 65kg mặc vừa ko?', 'Quần Dài Cargo Dream Tears').id, 'cargo');

  const tshirtRes = adviseSize('Mình 1m71 65kg mặc áo T-Shirt size nào?');
  assert.equal(tshirtRes.matched, true);
  assert.match(tshirtRes.reply, /size M/i);

  const hoodieRes = adviseSize('75kg 1m75 mặc vừa không?', 'Áo Hoodie Dream Tears');
  assert.equal(hoodieRes.matched, true);
  assert.match(hoodieRes.reply, /size XL/i);

  const chartOnlyRes = adviseSize('Cho mình xem bảng size quần short gió');
  assert.equal(chartOnlyRes.matched, true);
  assert.match(chartOnlyRes.reply, /50 - 59kg/);

  // Exchange requests should NOT be intercepted by size-advisor
  const exchangeRes = adviseSize('Mình muốn đổi size áo vì mặc hơi chật');
  assert.equal(exchangeRes.matched, false);
});

test('Dream Tears DEFAULT_RULES and DEFAULT_KB_DOCS match documents.md scenarios', () => {
  const koc = matchRule('Shop ơi mình là KOC muốn xin mẫu review ạ', DEFAULT_RULES);
  assert.equal(koc.matched, true);
  assert.match(koc.reply, /duyệt KOC/);

  const cancel = matchRule('Cho mình hủy đơn hàng vừa đặt với', DEFAULT_RULES);
  assert.equal(cancel.matched, true);
  assert.match(cancel.reply, /từ chối nhận/);

  const refund = matchRule('Mình muốn hoàn hàng hoàn tiền', DEFAULT_RULES);
  assert.equal(refund.matched, true);
  assert.match(refund.reply, /Đổi ý/);

  const noTag = matchRule('Áo mình cắt tag mất rồi có đổi được không?', DEFAULT_RULES);
  assert.equal(noTag.matched, true);
  assert.match(noTag.reply, /không thể hỗ trợ đổi hàng/);

  const allDefaultChunks = DEFAULT_KB_DOCS.flatMap((d) =>
    d.chunks.map((c) => ({ ...c, docName: d.name }))
  );
  const kbResult = searchKnowledgeBase('minh muon doi dia chi nhan hang sau khi dat', allDefaultChunks);
  assert.equal(kbResult.matched, true);
  assert.match(kbResult.answer, /không thể hỗ trợ thay đổi thông tin/i);

  const thanks = matchRule('Thanks shop nha', DEFAULT_RULES);
  assert.equal(thanks.matched, true);
  assert.match(thanks.reply, /ĐÁNH GIÁ 5⭐ ĐỂ NHẬN VOUCHER 10K/);

  // Regression: "4 hôm rồi" must NOT falsely match exchange-no-tag in Local KB
  const shortDelayKb = searchKnowledgeBase('4 hôm rồi', allDefaultChunks, {
    productContext: 'Quần Dài Kaki Nam Đen Dream Tears',
    minScore: 0.45,
  });
  assert.equal(shortDelayKb.matched, false);

  // Regression: "hàng thì chưa tới" should match urge-shipping, NOT change-before-receive
  const urge = matchRule('4 hôm rồi\nhàng thì chưa tới', DEFAULT_RULES);
  assert.equal(urge.matched, true);
  assert.equal(urge.rule.id, 'rule-urge-shipping');
});

test('style-learner extracts, deduplicates, and matches learned staff replies', () => {
  const msgs = [
    { sender: 'customer', text: 'Áo này giặt máy có bị xù lông không shop?' },
    { sender: 'shop', text: 'Dạ mình lộn trái áo khi giặt máy để giữ form đẹp nhất nha!' },
    { sender: 'customer', text: 'Ok thanks shop' },
  ];
  const pairs = extractStylePairs(msgs);
  assert.equal(pairs.length, 1);
  assert.match(pairs[0].shop, /lộn trái áo/);

  const merged = mergeLearnedExamples([], pairs);
  const mergedDup = mergeLearnedExamples(merged, pairs);
  assert.equal(mergedDup.length, 1);

  const found = findLearnedReply('Áo này giặt máy có bị xù không?', mergedDup, 0.65);
  assert.equal(found.matched, true);
  assert.match(found.answer, /lộn trái áo/);

  const profile = summarizeStyleProfile([{ customer: 'Đặt trên live?', shop: 'vậy không mất ship nha' }]);
  assert.match(profile, /ngắn gọn/i);
  assert.match(profile, /nha/);
});

test('maskSensitivePii redacts Vietnamese phone numbers, emails, CCCD, and addresses', () => {
  const masked = maskSensitivePii('Gửi về 0912345678 hoặc test@gmail.com, CCCD 001234567890, Phường Bến Nghé, Quận 1');
  assert.match(masked, /\[SĐT\]/);
  assert.match(masked, /\[EMAIL\]/);
  assert.match(masked, /\[CCCD\]/);
  assert.match(masked, /\[ĐỊA CHỈ\]/);
});

test('generateGeminiReply attaches inlineData for customer imageUrls (Gemini Vision)', async () => {
  let capturedParts = [];
  const mockFetch = async (url, init) => {
    if (url === 'https://example.com/tag.jpg') {
      return {
        ok: true,
        headers: { get: () => 'image/jpeg' },
        arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
      };
    }
    capturedParts = JSON.parse(init.body).contents[0].parts;
    return {
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    shouldHandoff: false,
                    handoffReason: '',
                    confidence: 'high',
                    reply: 'Dạ shop thấy sản phẩm còn nguyên tem mác ạ, bạn muốn đổi sang size gì?',
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  };

  const res = await generateGeminiReply({
    apiKey: 'AIzaTestKey123',
    model: 'gemini-3.8-flash',
    settings: DEFAULT_SETTINGS,
    conversation: {
      customerName: 'Khách',
      messages: [{ sender: 'customer', text: 'Đây ạ' }],
      imageUrls: ['https://example.com/tag.jpg'],
    },
    fetchImpl: mockFetch,
  });

  assert.equal(capturedParts.length, 2);
  assert.equal(capturedParts[1].inlineData.mimeType, 'image/jpeg');
  assert.match(res.reply, /nguyên tem mác/);
});

test('policy-guard blocks phone numbers, physical addresses, and off-platform contacts', () => {
  assert.equal(detectPolicyViolation('Gọi 0912.345.678 nhé').safe, false);
  assert.equal(detectPolicyViolation('Nhắn Zalo giúp shop nha').safe, false);
  assert.equal(detectPolicyViolation('Địa chỉ: 123 Nguyễn Trãi, Quận 1').safe, false);
  assert.equal(detectPolicyViolation('Dạ áo size M mặc vừa đẹp ạ!').safe, true);

  const phoneSanitized = enforceTikTokPolicy('Shop hỗ trợ qua 0987 654 321 ạ');
  assert.doesNotMatch(phoneSanitized.replyText, /0987/);

  const flaggedWordsSanitized = enforceTikTokPolicy(
    'Dạ vâng ạ, mình chú ý điện thoại để shipper liên hệ giao hàng cho mình nhé.'
  );
  assert.equal(flaggedWordsSanitized.allowed, false);
  assert.equal(flaggedWordsSanitized.replyText, SAFE_POLICY_FALLBACK_REPLY);
  assert.doesNotMatch(flaggedWordsSanitized.replyText, /điện thoại|shipper|liên hệ|địa chỉ/i);

  // Unicode boundary check specifically for "liên hệ"
  assert.equal(detectPolicyViolation('Bạn liên hệ lại shop nha').safe, false);
  const lienHeSanitized = enforceTikTokPolicy('Bạn liên hệ lại shop để được hỗ trợ nha');
  assert.equal(lienHeSanitized.allowed, true);
  assert.equal(lienHeSanitized.replyText, 'Bạn nhắn lại shop để được hỗ trợ nha');
  assert.doesNotMatch(lienHeSanitized.replyText, /liên hệ/i);

  // Long message containing "cảm ơn" should not trigger short rule-thanks
  const longThanks = matchRule('Cảm ơn shop đã tư vấn nhưng cho mình hỏi áo này giặt máy được không ạ?', DEFAULT_RULES);
  assert.equal(longThanks.matched, false);

  const zaloBlocked = enforceTikTokPolicy('Bạn nhắn qua Zalo 0912345678 nhé');
  assert.equal(zaloBlocked.allowed, false);
  assert.equal(zaloBlocked.replyText, SAFE_POLICY_FALLBACK_REPLY);

  const askPhoneRule = matchRule('Shop cho xin sđt hoặc địa chỉ shop với ạ', DEFAULT_RULES);
  assert.equal(askPhoneRule.matched, true);
  assert.equal(askPhoneRule.rule.id, 'rule-no-offplatform');
});

test('order-advisor checks Đang trung chuyển / Đang chờ lấy hàng vs Đã giao hàng (đơn đổi vs đơn sàn)', () => {
  const inTransit = adviseOrderStatus({
    lastCustomerMessage: 'Tôi cần nó sớm hơn',
    orderContext: 'Đơn #587435554260682340 | Trạng thái: Đang trung chuyển | Ngày: 28/11/2026 13:36:03',
    messages: [{ sender: 'customer', text: 'Tôi cần nó sớm hơn' }],
  });
  assert.equal(inTransit.matched, true);
  assert.match(inTransit.reply, /Dự kiến giao hàng/);

  const deliveredExchange = adviseOrderStatus({
    lastCustomerMessage: 'Tôi cần nó sớm hơn',
    orderContext: 'Đơn #587417760817973246 | Trạng thái: Đã giao hàng',
    messages: [
      { sender: 'shop', text: 'Dạ, shop đã hỗ trợ đổi size thành công cho mình rồi ạ...' },
      { sender: 'customer', text: 'Tôi cần nó sớm hơn' },
    ],
  });
  assert.equal(deliveredExchange.matched, true);
  assert.match(deliveredExchange.reply, /đơn đổi size.*đang vận chuyển/i);

  const deliveredRegular = adviseOrderStatus({
    lastCustomerMessage: 'Sao chưa nhận được hàng vậy shop?',
    orderContext: 'Đơn #587417760817973246 | Trạng thái: Đã giao hàng',
    messages: [{ sender: 'customer', text: 'Sao chưa nhận được hàng vậy shop?' }],
  });
  assert.equal(deliveredRegular.matched, true);
  assert.match(deliveredRegular.reply, /đã giao hàng rồi/i);

  const sysWithKb = buildSystemInstruction(DEFAULT_SETTINGS, [], DEFAULT_KB_DOCS[0].chunks);
  assert.match(sysWithKb, /TÀI LIỆU KIẾN THỨC CỦA SHOP/);
  assert.match(sysWithKb, /KOC/);

  const feeRule = matchRule('Shop ơi đổi size có mất phí ship không ạ?', DEFAULT_RULES);
  assert.equal(feeRule.matched, true);
  assert.equal(feeRule.rule.id, 'rule-exchange-size-fee');
  assert.match(feeRule.reply, /thu phí ship/i);

  const defectRule = matchRule('Shop gửi nhầm mẫu rồi, mình muốn đổi về đúng mẫu ạ', DEFAULT_RULES);
  assert.equal(defectRule.matched, true);
  assert.equal(defectRule.rule.id, 'rule-defect-wrong-item');
  assert.match(defectRule.reply, /KHÔNG mất phí đổi/);
});
