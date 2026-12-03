/**
 * Style Learner: learns the shop staff's real reply style and Q&A pairs
 * from observed conversations in TikTok Shop Seller Center.
 */

import { stripDiacritics, searchKnowledgeBase } from './local-kb.js';
import { detectPolicyViolation } from './policy-guard.js';

/**
 * Extracts { customer, shop } reply pairs from a conversation's message list.
 * @param {Array<{ sender: string, text: string }>} messages
 * @param {Set<string>} [ignoredBotReplies]
 * @returns {Array<{ customer: string, shop: string }>}
 */
export function extractStylePairs(messages = [], ignoredBotReplies = new Set()) {
  if (!Array.isArray(messages) || messages.length < 2) return [];
  const pairs = [];

  for (let i = 0; i < messages.length - 1; i++) {
    const cur = messages[i];
    const next = messages[i + 1];
    if (cur?.sender === 'customer' && next?.sender === 'shop') {
      const customerText = (cur.text || '').trim();
      const shopText = (next.text || '').trim();
      if (!customerText || !shopText || shopText.length < 6) continue;
      if (/^(ok|oke|dạ|vâng|yes|no|tks|thanks|cảm ơn)[.!?\s]*$/i.test(shopText)) continue;
      if (ignoredBotReplies.has(shopText)) continue;
      // Never learn staff replies that contain phone/address/off-platform contacts
      if (!detectPolicyViolation(shopText).safe) continue;
      pairs.push({ customer: customerText, shop: shopText });
    }
  }
  return pairs;
}

/**
 * Merges newly observed pairs into stored learned examples without duplicates.
 * @param {Array<{ customer: string, shop: string, at?: number }>} existing
 * @param {Array<{ customer: string, shop: string }>} newPairs
 * @param {number} [maxItems]
 */
export function mergeLearnedExamples(existing = [], newPairs = [], maxItems = 40) {
  const seen = new Set();
  const merged = [];

  const addItem = (item) => {
    const key = `${stripDiacritics(item.customer)}::${stripDiacritics(item.shop)}`;
    if (!key || seen.has(key)) return;
    seen.add(key);
    merged.push(item);
  };

  for (const p of newPairs) {
    addItem({ customer: p.customer, shop: p.shop, at: Date.now() });
  }
  for (const old of existing) {
    addItem(old);
  }

  return merged.slice(0, maxItems);
}

/**
 * Finds a close match from the shop's own learned replies (offline style reuse).
 * @param {string} query
 * @param {Array<{ customer: string, shop: string }>} examples
 * @param {number} [minScore]
 */
export function findLearnedReply(query, examples = [], minScore = 0.72) {
  if (!query || !Array.isArray(examples) || examples.length === 0) {
    return { matched: false, score: 0 };
  }
  const chunks = examples.map((ex, i) => ({
    id: `learned-${i}`,
    title: ex.customer,
    keywordsText: ex.customer,
    answer: ex.shop,
    docName: 'Phong cách đã học',
  }));
  return searchKnowledgeBase(query, chunks, { minScore });
}

/**
 * Summarizes the shop staff's real writing style from learned examples for Gemini AI.
 * @param {Array<{ customer: string, shop: string }>} examples
 * @returns {string}
 */
export function summarizeStyleProfile(examples = []) {
  if (!Array.isArray(examples) || examples.length === 0) return '';
  const replies = examples.map((e) => e.shop || '').filter(Boolean);
  if (replies.length === 0) return '';

  const avgLen = Math.round(replies.reduce((sum, r) => sum + r.length, 0) / replies.length);
  const usesBan = replies.some((r) => /\bbạn\b/i.test(r));
  const usesMinh = replies.some((r) => /\bmình\b/i.test(r));
  const usesNha = replies.some((r) => /\bnha\b/i.test(r));

  const hints = [];
  if (avgLen <= 70) hints.push('Trả lời cực kỳ ngắn gọn, tự nhiên như nhân viên đang chat (1-2 câu ngắn, đi thẳng vào vấn đề, không dài dòng văn vở)');
  if (usesBan || usesMinh) {
    hints.push(
      `Xưng hô đúng cặp nhất quán ("shop" - ${[usesBan ? '"bạn"' : '', usesMinh ? '"mình"' : ''].filter(Boolean).join('/')}; tuyệt đối không trộn chéo kiểu "em chào bạn")`
    );
  }
  if (usesNha) hints.push('Có thể dùng trợ từ thân thiện cuối câu như "nha", "nhé", "ạ"');
  return hints.join('; ');
}
