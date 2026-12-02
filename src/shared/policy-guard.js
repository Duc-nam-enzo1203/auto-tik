/**
 * TikTok Shop Policy Guard.
 * Ensures outgoing replies NEVER contain phone numbers, physical addresses,
 * emails, external links, social handles (Zalo/FB/Telegram), or off-platform payment info.
 */

const PHONE_REGEX = /(?:\+?84|0)(?:[\s.\-_]*\d){8,10}(?![\p{L}\p{N}])/gu;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;
const URL_REGEX = /(?:https?:\/\/|www\.|(?<![\p{L}\p{N}])[a-z0-9-]+\.(?:com|vn|net|org|me|shop|store)(?![\p{L}\p{N}]))[^\s]*/giu;
const OFF_PLATFORM_REGEX = /(?<![\p{L}\p{N}])(zalo|zl|facebook|fb|messenger|mess|telegram|tele|instagram|ig|whatsapp|viber|số tài khoản|stk|chuyển khoản ngoài)(?![\p{L}\p{N}])/iu;
const FLAGGED_POLICY_WORDS_REGEX = /(?<![\p{L}\p{N}])((?:số\s+)?điện\s*thoại|sđt|sdt|shipper|liên\s*hệ|địa\s*chỉ)(?![\p{L}\p{N}])/iu;
const ADDRESS_REGEX = /(?:địa chỉ(?:\s*(?:shop|cửa hàng|kho))?\s*[:\-]|(?<![\p{L}\p{N}])số\s+\d+[a-zA-Z0-9\/]*\s+(?:đường|phố|ngõ|hẻm)|(?<![\p{L}\p{N}])(?:phường|p\.|xã|quận|q\.|huyện|tp\.|thành phố)\s+[A-ZÀ-Ỹa-zà-ỹ0-9]+)/iu;

export const SAFE_POLICY_FALLBACK_REPLY =
  'Dạ theo quy định của TikTok Shop, shop chỉ hỗ trợ trao đổi và đặt hàng trực tiếp qua khung chat trên sàn ạ. Bạn cần hỗ trợ gì cứ nhắn lại cho shop tại đây nhé ạ!';

/**
 * Checks if an outgoing reply text violates TikTok Shop communication policy.
 * @param {string} text
 * @returns {{ safe: boolean, reasons: string[] }}
 */
export function detectPolicyViolation(text) {
  if (!text || typeof text !== 'string') return { safe: true, reasons: [] };
  const reasons = [];

  if (PHONE_REGEX.test(text)) reasons.push('phone_number');
  PHONE_REGEX.lastIndex = 0;

  if (EMAIL_REGEX.test(text)) reasons.push('email');
  EMAIL_REGEX.lastIndex = 0;

  if (URL_REGEX.test(text)) reasons.push('external_url');
  URL_REGEX.lastIndex = 0;

  if (OFF_PLATFORM_REGEX.test(text)) reasons.push('off_platform_contact');

  if (FLAGGED_POLICY_WORDS_REGEX.test(text)) reasons.push('flagged_policy_word');

  if (ADDRESS_REGEX.test(text)) reasons.push('physical_address');

  return { safe: reasons.length === 0, reasons };
}

/**
 * Enforces TikTok Shop policy on any outgoing reply before it reaches the chat input.
 * Redacts accidental phone/email/URLs and blocks off-platform/address/flagged-word leaks.
 * @param {string} replyText
 * @returns {{ allowed: boolean, replyText: string, reasons: string[] }}
 */
export function enforceTikTokPolicy(replyText) {
  const raw = String(replyText || '').trim();
  if (!raw) return { allowed: true, replyText: '', reasons: [] };

  const check = detectPolicyViolation(raw);
  if (check.safe) {
    return { allowed: true, replyText: raw, reasons: [] };
  }

  // Replace safe-to-paraphrase words first ("shipper" -> "đơn vị vận chuyển", "liên hệ" -> "nhắn lại")
  let cleaned = raw
    .replace(/(?<![\p{L}\p{N}])shipper(?![\p{L}\p{N}])/giu, 'đơn vị vận chuyển')
    .replace(/(?<![\p{L}\p{N}])liên\s*hệ(?:\s+lại)?(?![\p{L}\p{N}])/giu, 'nhắn lại')
    .replace(PHONE_REGEX, '')
    .replace(EMAIL_REGEX, '')
    .replace(URL_REGEX, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // If still contains off-platform contact, physical address, or flagged words ("điện thoại", "sđt", "địa chỉ"), replace with safe notice
  const recheck = detectPolicyViolation(cleaned);
  if (!recheck.safe || cleaned.length < 8) {
    return {
      allowed: false,
      replyText: SAFE_POLICY_FALLBACK_REPLY,
      reasons: check.reasons,
    };
  }

  return { allowed: true, replyText: cleaned, reasons: check.reasons };
}
