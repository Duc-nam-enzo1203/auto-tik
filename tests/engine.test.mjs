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
} from '../src/shared/gemini-client.js';
import {
  stripDiacritics,
  parseKnowledgeDocument,
  searchKnowledgeBase,
} from '../src/shared/local-kb.js';
import { DEFAULT_RULES, DEFAULT_SETTINGS } from '../src/shared/constants.js';

test('normalizeText trims, lowercases, and collapses spaces', () => {
  assert.equal(normalizeText('  Xin   Chào   Shop  '), 'xin chào shop');
  assert.equal(normalizeText(''), '');
});

test('evaluateHandoff detects sensitive keywords and media-only messages', () => {
  const kwResult = evaluateHandoff({
    lastMessageText: 'Shop ơi hàng bị rách mình muốn Hoàn Tiền',
    hasMediaOnly: false,
    handoffKeywords: DEFAULT_SETTINGS.handoffKeywords,
    handoffOnMediaOnly: true,
  });
  assert.equal(kwResult.shouldHandoff, true);
  assert.match(kwResult.reason, /hoàn tiền/i);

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
    sleepImpl: async () => {},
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
