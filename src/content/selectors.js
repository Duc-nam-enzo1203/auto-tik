/**
 * Configurable DOM selectors for TikTok Shop Seller Center Chat.
 * Primary selectors are verified against live seller-vn.tiktok.com/chat/inbox/current DOM.
 * Users can override any key in Side Panel -> Nâng cao (Selectors).
 */
(function () {
  const DEFAULT_SELECTORS = {
    // Left sidebar: list of conversation items
    conversationItem: [
      '[data-testid="chat.chatroom.conversation_card"]',
      '[data-testid="conversation-item"]',
      '[class*="conversation-item"]',
    ],
    // Inside a conversation item: unread badge / dot
    unreadBadge: [
      '.p-badge-number',
      '[data-testid="unread-count"]',
      '[class*="unread"]',
      '.arco-badge-number',
      '.arco-badge-dot',
    ],
    // Inside a conversation item: customer name
    conversationCustomerName: [
      '[data-testid="chat.chatroom.conversation_card_username"]',
      '[data-testid="customer-name"]',
      '[class*="customer-name"]',
      '[class*="nickname"]',
    ],
    // Active chat header: customer name
    activeChatCustomerName: [
      '[role="topbar"] > div:first-child',
      '[role="topbar"] span',
      '[data-testid="chat-header-name"]',
      '[class*="chat-header"] [class*="name"]',
    ],
    // Active chat message items
    messageItem: [
      '[data-testid="chat.chatroom.message_card"]',
      '[data-testid="message-item"]',
      '[class*="message-item"]',
    ],
    // Marker indicating message was sent by the shop (self)
    shopMessageMarker: [
      '.chatd-bubble--self',
      '.chatd-message--right',
      '.chatd-bubble-main--self',
      '[data-sender="seller"]',
      '[data-is-self="true"]',
      '[class*="is-self"]',
    ],
    // Marker indicating message was sent by the buyer (other)
    buyerMessageMarker: [
      '.chatd-bubble--other',
      '.chatd-bubble-main--other',
    ],
    // Message text content inside a messageItem
    messageText: [
      '.chatd-bubble-main pre',
      '[data-testid="chat.chatroom.message_card"] pre',
      '[data-testid="message-text"]',
      '[class*="message-text"]',
      '[class*="bubble"]',
    ],
    // Media (image/video) inside a messageItem (strictly inside bubble so avatars/icons aren't counted)
    messageMedia: [
      '.chatd-bubble-main img[src]:not([class*="avatar"])',
      '.chatd-bubble-main video',
      '[data-testid*="image" i] img[src]',
      '[class*="bubble"] img[src]:not([class*="avatar"])',
      'video',
    ],
    // Product card context (right sidebar)
    productContext: [
      '.p-tabs-content-item-active [data-uid^="tabs.tabpane:"]',
      '[data-testid="product-card"]',
      '[class*="product-card"]',
    ],
    // Order card context (right sidebar)
    orderContext: [
      '[data-workbench-order-list-content="true"]',
      '[data-testid="order-card"]',
      '[class*="order-card"]',
    ],
    // Chat input box
    chatInput: [
      'textarea[data-testid="chat.chatroom.normal_chat_input"]',
      '[data-testid="chat-input"] textarea',
      'textarea[placeholder*="nhập" i]',
      'textarea[placeholder*="tin nhắn" i]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea',
    ],
    // Send button
    sendButton: [
      'button[data-testid="chat.chatroom.send_message_btn"]',
      '[data-testid="send-button"]',
      'button[class*="send" i]',
    ],
    // Star / favorite conversation button in chat header (no obfuscated classes)
    starButton: [
      'button[data-testid="chat.action.chatroom.topbar.star"]',
      'button[role="star-btn"]',
      '[role="topbar-star-icon"] button',
      '[role="topbar"] button[data-testid*="star" i]',
    ],
  };

  window.__AUTOTIK__ = window.__AUTOTIK__ || {};
  window.__AUTOTIK__.DEFAULT_SELECTORS = DEFAULT_SELECTORS;
})();
