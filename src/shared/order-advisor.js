/**
 * Order Status & Delivery Advisor.
 * Inspects visible TikTok Shop order cards (orderContext) + chat history
 * to answer delivery-speed / status questions accurately.
 */

import { stripDiacritics } from './local-kb.js';

/**
 * Extracts the most recent (first non-cancelled, or first) order status from orderContext text.
 * @param {string} orderContext
 * @returns {string}
 */
export function extractLatestOrderStatus(orderContext = '') {
  if (!orderContext || typeof orderContext !== 'string') return '';
  const lines = orderContext
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const statuses = [];
  for (const line of lines) {
    const m = line.match(/Trạng thái:\s*([^|\n]+)/i);
    if (m) {
      statuses.push(m[1].trim());
      continue;
    }
    if (/^(đang chờ lấy hàng|đang chờ vận chuyển|đang trung chuyển|đang giao hàng|đang giao|đã giao hàng|đã giao|đã hoàn thành|đã hủy|chờ xác nhận)/i.test(line)) {
      statuses.push(line);
    }
  }

  // Prefer the first active (non-cancelled) order status if multiple orders are shown
  const active = statuses.find((s) => !/đã hủy|cancelled/i.test(s));
  return active || statuses[0] || '';
}

/**
 * Checks if the conversation history indicates the customer is asking about a size/item exchange order.
 * @param {Array<{ sender: string, text: string }>} messages
 * @returns {boolean}
 */
export function isExchangeOrderInChat(messages = []) {
  if (!Array.isArray(messages)) return false;
  return messages.some((m) =>
    /(đổi size|đổi hàng|hỗ trợ đổi|đơn hàng mới|tem mác|đổi sang size)/i.test(m?.text || '')
  );
}

/**
 * Checks if the customer is asking for faster delivery or order delivery status.
 * @param {string} text
 * @returns {boolean}
 */
export function isDeliveryQuery(text = '') {
  const norm = stripDiacritics(text);
  if (!norm) return false;
  return /\b(som hon|giao som|giuc giao|ship nhanh|bao lau nhan|bao lau.*nhan|may ngay toi|khi nao nhan|bao gio giao|bao gio nhan|chua toi|chua nhan duoc|don den dau|tinh trang don|trang thai don|van chuyen den dau|bao gio ve)\b/.test(
    norm
  );
}

/**
 * Advises on delivery timing/status by combining order status + chat context.
 * @param {object} params
 * @param {string} params.lastCustomerMessage
 * @param {Array} params.messages
 * @param {string} params.orderContext
 * @returns {{ matched: boolean, reply?: string, status?: string }}
 */
export function adviseOrderStatus({ lastCustomerMessage = '', messages = [], orderContext = '' }) {
  const normMsg = stripDiacritics(lastCustomerMessage);
  const recentCustomerAskedDelivery =
    Array.isArray(messages) &&
    messages
      .slice(-4)
      .some((m) => m?.sender === 'customer' && isDeliveryQuery(m.text || ''));
  const isExchangeClarification =
    /\b(don doi|don hang doi)\b/.test(normMsg) &&
    (recentCustomerAskedDelivery ||
      /\b(chu k|chu khong|khong phai|k phai|bao gio|khi nao|den dau|chua toi|chua nhan)\b/.test(normMsg));

  const isExchangeRequest =
    /\b(doi size|doi sz|doi thanh size|doi cho em sz|doi mau|doi sang size)\b/.test(normMsg) &&
    !/\b(phi|mat ship|ton phi)\b/.test(normMsg);

  if (!isDeliveryQuery(lastCustomerMessage) && !isExchangeClarification && !isExchangeRequest) {
    return { matched: false };
  }

  const status = extractLatestOrderStatus(orderContext);
  if (!status) {
    if (isExchangeClarification) {
      return {
        matched: true,
        status: 'Đơn đổi',
        reply:
          'Dạ đơn đổi size của mình hiện đang vận chuyển ạ, mình vui lòng đợi đơn vị vận chuyển giao và đổi nhận sản phẩm mới giúp shop nhé ạ!',
      };
    }
    return { matched: false };
  }

  const normStatus = stripDiacritics(status);

  // If customer wants to exchange size/item while order is NOT yet delivered ("Đang chờ vận chuyển / lấy hàng / trung chuyển")
  const isNotYetDelivered =
    normStatus.includes('dang cho lay hang') ||
    normStatus.includes('dang cho van chuyen') ||
    normStatus.includes('dang trung chuyen') ||
    normStatus.includes('dang giao') ||
    normStatus.includes('cho xac nhan');

  if (isExchangeRequest) {
    const customerSaysAlreadyReceived =
      /\b(da nhan|nhan roi+|giao rui+|giao roi+|nhan hang|mac thu|chat qua|rong qua|rong hon|chat hon|hoi ngan)\b/.test(
        normMsg
      );
    if (isNotYetDelivered && !customerSaysAlreadyReceived) {
      return {
        matched: true,
        status: `${status} (Chưa nhận hàng)`,
        reply:
          'Dạ, hiện tại mình chưa nhận được hàng nên shop chưa thể hỗ trợ đổi size hoặc màu ngay được ạ. Mình vui lòng nhận hàng trước, sau đó kiểm tra sản phẩm và nhắn lại shop để được hỗ trợ đổi size theo quy định chính sách, hoặc đặt lại đơn mới khác ạ.',
      };
    }
    return { matched: false };
  }

  // If customer explicitly clarifies they are asking about an exchange order ("đơn đổi chứ k phải đơn mua")
  if (isExchangeClarification || (isExchangeOrderInChat(messages) && normStatus.includes('da giao'))) {
    return {
      matched: true,
      status: `${status} (Đơn đổi)`,
      reply:
        'Dạ đơn đổi size của mình hiện đang vận chuyển ạ, mình vui lòng đợi shipper giao và đổi nhận sản phẩm mới giúp shop nhé ạ!',
    };
  }

  // Case 1: Đang chờ lấy hàng / Đang chờ vận chuyển / Đang trung chuyển / Đang giao
  if (isNotYetDelivered) {
    return {
      matched: true,
      status,
      reply:
        'Nếu mình muốn biết chính xác hơn khoảng thời gian nhận hàng, mình có thể vào chi tiết đơn hàng và xem tại mục “Dự kiến giao hàng”. Tại đây sẽ hiển thị thời gian giao hàng dự kiến để mình chủ động sắp xếp nhận hàng ạ.',
    };
  }

  // Case 2: Đã giao hàng / Đã giao / Đã hoàn thành
  if (
    normStatus.includes('da giao') ||
    normStatus.includes('da hoan thanh')
  ) {
    if (isExchangeOrderInChat(messages)) {
      return {
        matched: true,
        status: `${status} (Đơn đổi)`,
        reply:
          'Dạ đơn đổi size của mình hiện đang vận chuyển ạ, mình vui lòng đợi đơn vị vận chuyển giao và đổi nhận sản phẩm mới giúp shop nhé ạ!',
      };
    }
    return {
      matched: true,
      status,
      reply:
        'Dạ hệ thống hiển thị đơn hàng trên sàn của mình đang ở trạng thái đã giao hàng rồi ạ. Mình kiểm tra lại giúp shop xem có người thân nhận hộ hoặc thông báo giao hàng trên app chưa nhé, nếu vẫn chưa thấy mình nhắn lại để nhân viên shop kiểm tra ngay ạ!',
    };
  }

  // Case 3: Đã hủy
  if (normStatus.includes('da huy')) {
    return {
      matched: true,
      status,
      reply:
        'Dạ đơn hàng này trên hệ thống đang ở trạng thái Đã hủy ạ. Nếu mình vẫn muốn mua sản phẩm, mình vui lòng đặt lại đơn mới giúp shop nhé ạ!',
    };
  }

  return { matched: false };
}
