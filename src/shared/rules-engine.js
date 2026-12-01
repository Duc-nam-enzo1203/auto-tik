/**
 * Pure-JS Rules & Human-Handoff evaluation engine.
 */

/**
 * Normalizes text for keyword comparison.
 * @param {string} text
 * @returns {string}
 */
export function normalizeText(text) {
  if (!text || typeof text !== 'string') return '';
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Checks whether a message should trigger Human Handoff instead of auto-reply.
 * @param {object} params
 * @param {string} params.lastMessageText
 * @param {boolean} params.hasMediaOnly
 * @param {Array<string>} params.handoffKeywords
 * @param {boolean} params.handoffOnMediaOnly
 * @returns {{ shouldHandoff: boolean, reason: string }}
 */
export function evaluateHandoff({
  lastMessageText = '',
  hasMediaOnly = false,
  handoffKeywords = [],
  handoffOnMediaOnly = true,
}) {
  const normalized = normalizeText(lastMessageText);

  if (hasMediaOnly && !normalized && handoffOnMediaOnly) {
    return {
      shouldHandoff: true,
      reason: 'Khách gửi hình ảnh/video/sticker không kèm nội dung chữ',
    };
  }

  for (const rawKw of handoffKeywords || []) {
    const kw = normalizeText(rawKw);
    if (!kw) continue;
    if (normalized.includes(kw)) {
      return {
        shouldHandoff: true,
        reason: `Phát hiện từ khóa nhạy cảm: "${rawKw}"`,
      };
    }
  }

  return { shouldHandoff: false, reason: '' };
}

/**
 * Matches the customer's message against configured rules.
 * @param {string} messageText
 * @param {Array<object>} rules
 * @returns {{ matched: boolean, rule?: object, reply?: string }}
 */
export function matchRule(messageText, rules = []) {
  const normalized = normalizeText(messageText);
  if (!normalized) {
    return { matched: false };
  }

  const activeRules = [...rules]
    .filter((r) => r && r.enabled !== false && Array.isArray(r.keywords) && r.reply)
    .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));

  for (const rule of activeRules) {
    const matchType = rule.matchType || 'contains';

    for (const rawKw of rule.keywords) {
      if (!rawKw || typeof rawKw !== 'string') continue;

      if (matchType === 'regex') {
        try {
          const re = new RegExp(rawKw, 'i');
          if (re.test(messageText)) {
            return { matched: true, rule, reply: rule.reply };
          }
        } catch {
          // Ignore invalid regex patterns safely
        }
        continue;
      }

      const kw = normalizeText(rawKw);
      if (!kw) continue;

      if (matchType === 'exact') {
        if (normalized === kw) {
          return { matched: true, rule, reply: rule.reply };
        }
      } else if (matchType === 'exact_or_contains') {
        // Only match short greetings/acks so long questions starting with "Shop ơi..." aren't hijacked
        if (normalized === kw || (normalized.length <= 28 && normalized.includes(kw))) {
          return { matched: true, rule, reply: rule.reply };
        }
      } else {
        // 'contains'
        if (normalized.includes(kw)) {
          return { matched: true, rule, reply: rule.reply };
        }
      }
    }
  }

  return { matched: false };
}

/**
 * Computes a deterministic lightweight hash for deduplicating replies.
 * @param {string} input
 * @returns {string}
 */
export function computeMessageHash(input) {
  let hash = 5381;
  const str = String(input || '');
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
  }
  return `h_${(hash >>> 0).toString(16)}`;
}
