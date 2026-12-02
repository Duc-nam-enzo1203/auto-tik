import {
  GEMINI_MODELS,
  STORAGE_KEYS,
  DEFAULT_RULES,
  DEFAULT_HANDOFF_KEYWORDS,
  DEFAULT_SHOP_PROMPT,
  DEFAULT_SHOP_FAQ,
} from '../shared/constants.js';
import { DEFAULT_KB_DOCS } from '../shared/default-kb.js';
import {
  getSettings,
  saveSettings,
  getRules,
  saveRules,
  getKbDocs,
  saveKbDocs,
  getAllKbChunks,
  getLogs,
  clearLogs,
  getHandoffs,
  resolveHandoff,
  getCustomSelectors,
  saveCustomSelectors,
  getLearnedExamples,
  saveLearnedExamples,
  clearLearnedExamples,
  getCopilotStats,
} from '../shared/storage.js';
import { parseKnowledgeDocument, searchKnowledgeBase } from '../shared/local-kb.js';

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab || null;
}

// Tab switching
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    const target = $(`tab-${btn.dataset.tab}`);
    if (target) target.classList.add('active');
  });
});

async function loadSettingsUI() {
  const s = await getSettings();
  $('enabledToggle').checked = Boolean(s.enabled);
  const modeRadio = document.querySelector(`input[name="mode"][value="${s.mode}"]`);
  if (modeRadio) modeRadio.checked = true;
  $('autoScanUnread').checked = Boolean(s.autoScanUnread);
  $('onlyReplyUnreplied').checked = s.onlyReplyUnreplied !== false;
  $('learnUserStyle').checked = s.learnUserStyle !== false;

  // AI & Shop
  $('useLocalKb').checked = s.useLocalKb !== false;
  $('useGeminiFallback').checked = Boolean(s.useGeminiFallback);
  $('geminiApiKey').value = s.geminiApiKey || '';

  const modelSelect = $('geminiModel');
  if (modelSelect.options.length === 0) {
    for (const m of GEMINI_MODELS) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      modelSelect.appendChild(opt);
    }
  }
  const targetModel = s.geminiModel || 'gemini-3.8-flash';
  if (!Array.from(modelSelect.options).some((o) => o.value === targetModel)) {
    const opt = document.createElement('option');
    opt.value = targetModel;
    opt.textContent = targetModel;
    modelSelect.appendChild(opt);
  }
  modelSelect.value = targetModel;

  $('shopName').value = s.shopName || '';
  $('shopPrompt').value = s.shopPrompt || '';
  $('shopFaq').value = s.shopFaq || '';
  $('handoffKeywords').value = (s.handoffKeywords || []).join(', ');
  $('handoffOnMediaOnly').checked = Boolean(s.handoffOnMediaOnly);

  // Timing
  $('minDelayMs').value = s.minDelayMs ?? 1800;
  $('maxDelayMs').value = s.maxDelayMs ?? 3800;
  $('scanIntervalMs').value = s.scanIntervalMs ?? 4000;

  const customSel = await getCustomSelectors();
  $('customSelectorsJson').value = customSel ? JSON.stringify(customSel, null, 2) : '';
}

async function renderHandoffs() {
  const handoffs = await getHandoffs();
  $('handoffCount').textContent = String(handoffs.length);
  const container = $('handoffList');

  if (handoffs.length === 0) {
    container.className = 'list-box empty-state';
    container.textContent = 'Không có cảnh báo nào.';
    return;
  }

  container.className = 'list-box';
  container.innerHTML = handoffs
    .map(
      (h) => `
    <div class="list-item is-handoff">
      <div class="item-top">
        <strong>${escapeHtml(h.customerName)}</strong>
        <span class="item-meta">${formatTime(h.timestamp)}</span>
      </div>
      <div class="item-body">
        <div><span class="badge badge-red">${escapeHtml(h.reason)}</span></div>
        <div style="margin-top:4px;color:#cbd5e1;">"${escapeHtml(h.lastMessage)}"</div>
      </div>
      <div class="btn-row" style="margin-top:6px;">
        <button class="btn btn-secondary btn-sm resolve-handoff-btn" data-id="${escapeHtml(h.conversationId)}">Đánh dấu đã xử lý</button>
      </div>
    </div>`
    )
    .join('');

  container.querySelectorAll('.resolve-handoff-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await resolveHandoff(btn.dataset.id);
      await chrome.runtime.sendMessage({ type: 'REFRESH_BADGE' });
      await renderHandoffs();
    });
  });
}

async function renderLogs() {
  const logs = await getLogs();
  const container = $('logsList');

  if (logs.length === 0) {
    container.className = 'list-box empty-state';
    container.textContent = 'Chưa có hoạt động nào.';
    return;
  }

  container.className = 'list-box';
  container.innerHTML = logs
    .slice(0, 40)
    .map((log) => {
      const isHandoff = log.type === 'handoff' || log.type === 'error';
      const isReply = log.type === 'auto_reply' || log.type === 'copilot_suggest';
      const cls = isHandoff ? 'is-handoff' : isReply ? 'is-reply' : '';
      const badgeLabel =
        log.type === 'auto_reply'
          ? `Đã gửi (${log.source || 'Auto'})`
          : log.type === 'copilot_suggest'
            ? `Gợi ý Copilot (${log.source || ''})`
            : log.type === 'handoff'
              ? 'Chuyển nhân viên'
              : log.type === 'error'
                ? 'Lỗi'
                : 'Bỏ qua';

      return `
      <div class="list-item ${cls}">
        <div class="item-top">
          <strong>${escapeHtml(log.customerName || 'Khách')}</strong>
          <span class="badge ${isReply ? 'badge-green' : isHandoff ? 'badge-red' : ''}">${escapeHtml(badgeLabel)}</span>
        </div>
        <div class="item-meta">${formatTime(log.timestamp)}</div>
        ${log.customerMessage ? `<div class="item-body" style="color:#94a3b8;">Khách: ${escapeHtml(log.customerMessage)}</div>` : ''}
        ${log.replyText ? `<div class="item-body" style="margin-top:3px;">Shop: ${escapeHtml(log.replyText)}</div>` : ''}
        ${log.reason ? `<div class="item-body" style="margin-top:3px;color:#fda4af;">${escapeHtml(log.reason)}</div>` : ''}
      </div>`;
    })
    .join('');
}

async function renderRules() {
  const rules = await getRules();
  $('rulesCount').textContent = String(rules.length);
  const container = $('rulesList');

  if (rules.length === 0) {
    container.innerHTML = '<div class="empty-state">Chưa có Rule nào.</div>';
    return;
  }

  const sorted = [...rules].sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
  container.innerHTML = sorted
    .map(
      (r) => `
    <div class="list-item">
      <div class="item-top">
        <strong>${escapeHtml(r.name)}</strong>
        <label class="checkbox-row" style="margin:0;">
          <input type="checkbox" class="rule-toggle" data-id="${escapeHtml(r.id)}" ${r.enabled !== false ? 'checked' : ''} />
          <span>${r.enabled !== false ? 'Bật' : 'Tắt'}</span>
        </label>
      </div>
      <div class="item-meta">Từ khóa: ${escapeHtml((r.keywords || []).join(', '))} | Ưu tiên: ${r.priority ?? 20}</div>
      <div class="item-body" style="margin-top:4px;">${escapeHtml(r.reply)}</div>
      <div class="btn-row" style="margin-top:6px;">
        <button class="btn btn-secondary btn-sm edit-rule-btn" data-id="${escapeHtml(r.id)}">Sửa</button>
        <button class="btn btn-secondary btn-sm delete-rule-btn" data-id="${escapeHtml(r.id)}">Xóa</button>
      </div>
    </div>`
    )
    .join('');

  container.querySelectorAll('.rule-toggle').forEach((chk) => {
    chk.addEventListener('change', async () => {
      const current = await getRules();
      const updated = current.map((r) =>
        r.id === chk.dataset.id ? { ...r, enabled: chk.checked } : r
      );
      await saveRules(updated);
      await renderRules();
    });
  });

  container.querySelectorAll('.edit-rule-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const current = await getRules();
      const target = current.find((r) => r.id === btn.dataset.id);
      if (!target) return;
      $('ruleId').value = target.id;
      $('ruleName').value = target.name || '';
      $('ruleKeywords').value = (target.keywords || []).join(', ');
      $('ruleMatchType').value = target.matchType || 'contains';
      $('rulePriority').value = target.priority ?? 20;
      $('ruleReply').value = target.reply || '';
      $('cancelRuleBtn').style.display = 'inline-block';
    });
  });

  container.querySelectorAll('.delete-rule-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const current = await getRules();
      await saveRules(current.filter((r) => r.id !== btn.dataset.id));
      await renderRules();
    });
  });
}

// Event bindings
$('enabledToggle').addEventListener('change', async (e) => {
  await saveSettings({ enabled: e.target.checked });
});

document.querySelectorAll('input[name="mode"]').forEach((radio) => {
  radio.addEventListener('change', async (e) => {
    if (e.target.checked) {
      await saveSettings({ mode: e.target.value });
    }
  });
});

$('autoScanUnread').addEventListener('change', async (e) => {
  await saveSettings({ autoScanUnread: e.target.checked });
});

$('onlyReplyUnreplied').addEventListener('change', async (e) => {
  await saveSettings({ onlyReplyUnreplied: e.target.checked });
});

$('learnUserStyle').addEventListener('change', async (e) => {
  await saveSettings({ learnUserStyle: e.target.checked });
});

$('clearLearnedBtn').addEventListener('click', async () => {
  await clearLearnedExamples();
  await renderLearnedCount();
});

$('scanNowBtn').addEventListener('click', async () => {
  const tab = await getActiveTab();
  if (!tab?.id) {
    $('statusHint').textContent = 'Không tìm thấy tab đang mở.';
    return;
  }
  $('statusHint').textContent = 'Đang quét...';
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'SCAN_NOW' });
    $('statusHint').textContent = 'Đã quét xong.';
  } catch (err) {
    $('statusHint').textContent = `Chưa kết nối được với tab (${err.message}). Hãy bấm F5 tải lại trang TikTok Shop Seller Center rồi thử lại!`;
  }
});

$('clearLogsBtn').addEventListener('click', async () => {
  await clearLogs();
  await renderLogs();
});

// Rule form
$('ruleForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('ruleId').value.trim();
  const name = $('ruleName').value.trim();
  const keywords = $('ruleKeywords')
    .value.split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const matchType = $('ruleMatchType').value;
  const priority = Number($('rulePriority').value) || 20;
  const reply = $('ruleReply').value.trim();

  if (!name || keywords.length === 0 || !reply) return;

  const current = await getRules();
  if (id) {
    const next = current.map((r) =>
      r.id === id ? { ...r, name, keywords, matchType, priority, reply } : r
    );
    await saveRules(next);
  } else {
    const newRule = {
      id: `rule-${Date.now()}`,
      name,
      enabled: true,
      matchType,
      keywords,
      priority,
      reply,
    };
    await saveRules([...current, newRule]);
  }

  $('ruleForm').reset();
  $('ruleId').value = '';
  $('rulePriority').value = 20;
  $('cancelRuleBtn').style.display = 'none';
  await renderRules();
});

$('cancelRuleBtn').addEventListener('click', () => {
  $('ruleForm').reset();
  $('ruleId').value = '';
  $('rulePriority').value = 20;
  $('cancelRuleBtn').style.display = 'none';
});

// AI & Shop settings
$('toggleKeyBtn').addEventListener('click', () => {
  const input = $('geminiApiKey');
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  $('toggleKeyBtn').textContent = isPass ? 'Ẩn' : 'Hiện';
});

$('testGeminiBtn').addEventListener('click', async () => {
  const apiKey = $('geminiApiKey').value.trim();
  const model = $('geminiModel').value;
  $('geminiTestResult').textContent = 'Đang kiểm tra...';
  const res = await chrome.runtime.sendMessage({
    type: 'TEST_GEMINI',
    payload: { apiKey, model },
  });
  if (res?.ok) {
    if (Array.isArray(res.availableModels) && res.availableModels.length > 0) {
      const modelSelect = $('geminiModel');
      modelSelect.innerHTML = '';
      for (const m of res.availableModels) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.label || m.id;
        modelSelect.appendChild(opt);
      }
      modelSelect.value = res.model;
      await saveSettings({ geminiModel: res.model, geminiApiKey: apiKey });
    }
    $('geminiTestResult').textContent = `✅ Kết nối thành công (${res.model})`;
  } else {
    $('geminiTestResult').textContent = `❌ ${res?.error || 'Lỗi không xác định'}`;
  }
});

$('saveAiSettingsBtn').addEventListener('click', async () => {
  const handoffKeywords = $('handoffKeywords')
    .value.split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  await saveSettings({
    useGeminiFallback: $('useGeminiFallback').checked,
    geminiApiKey: $('geminiApiKey').value.trim(),
    geminiModel: $('geminiModel').value,
    shopName: $('shopName').value.trim(),
    shopPrompt: $('shopPrompt').value,
    shopFaq: $('shopFaq').value,
    handoffKeywords,
    handoffOnMediaOnly: $('handoffOnMediaOnly').checked,
  });
  $('aiSaveStatus').textContent = '✅ Đã lưu cấu hình AI & Shop!';
  setTimeout(() => ($('aiSaveStatus').textContent = ''), 3000);
});

// Advanced timing & selectors
$('saveTimingBtn').addEventListener('click', async () => {
  await saveSettings({
    minDelayMs: Math.max(500, Number($('minDelayMs').value) || 1800),
    maxDelayMs: Math.max(500, Number($('maxDelayMs').value) || 3800),
    scanIntervalMs: Math.max(2000, Number($('scanIntervalMs').value) || 4000),
  });
});

$('diagnoseBtn').addEventListener('click', async () => {
  const tab = await getActiveTab();
  const box = $('diagnoseResult');
  if (!tab?.id) {
    box.textContent = 'Không tìm thấy tab đang mở.';
    return;
  }
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'DIAGNOSE_SELECTORS' });
    if (!res?.ok) throw new Error('Failed');
    box.innerHTML = Object.entries(res.report)
      .map(
        ([k, info]) => `
        <div class="diag-row">
          <span>${escapeHtml(k)}</span>
          <span class="${info.matched ? 'diag-ok' : 'diag-fail'}">
            ${info.matched ? `OK (${info.count})` : 'Không thấy'}
          </span>
        </div>`
      )
      .join('');
  } catch (err) {
    box.textContent = `Chưa kết nối được với trang (${err.message}). Nếu bạn vừa Reload extension hoặc mới mở trang, hãy bấm F5 tải lại trang TikTok Shop Seller Center rồi kiểm tra lại.`;
  }
});

$('saveSelectorsBtn').addEventListener('click', async () => {
  const raw = $('customSelectorsJson').value.trim();
  if (!raw) {
    await saveCustomSelectors(null);
    return;
  }
  try {
    const parsed = JSON.parse(raw);
    await saveCustomSelectors(parsed);
  } catch (err) {
    alert(`JSON không hợp lệ: ${err.message}`);
  }
});

$('resetSelectorsBtn').addEventListener('click', async () => {
  $('customSelectorsJson').value = '';
  await saveCustomSelectors(null);
});

async function renderKbDocs() {
  const docs = await getKbDocs();
  $('kbDocsCount').textContent = String(docs.length);
  const container = $('kbDocsList');

  if (docs.length === 0) {
    container.className = 'list-box empty-state';
    container.textContent = 'Chưa có tài liệu nào.';
    return;
  }

  container.className = 'list-box';
  container.innerHTML = docs
    .map(
      (doc) => `
    <div class="list-item">
      <div class="item-top">
        <strong>${escapeHtml(doc.name)}</strong>
        <span class="badge">${(doc.chunks || []).length} đoạn</span>
      </div>
      <div class="item-meta">Cập nhật: ${formatTime(doc.updatedAt)}</div>
      <div class="btn-row" style="margin-top:6px;">
        <button class="btn btn-secondary btn-sm delete-kb-btn" data-id="${escapeHtml(doc.id)}">Xóa</button>
      </div>
    </div>`
    )
    .join('');

  container.querySelectorAll('.delete-kb-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const current = await getKbDocs();
      await saveKbDocs(current.filter((d) => d.id !== btn.dataset.id));
      await renderKbDocs();
    });
  });
}

$('useLocalKb').addEventListener('change', async (e) => {
  await saveSettings({ useLocalKb: e.target.checked });
});

$('kbFileInput').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  if (files.length === 0) return;

  const current = await getKbDocs();
  let addedChunks = 0;

  for (const file of files) {
    const text = await file.text();
    const chunks = parseKnowledgeDocument(text, file.name);
    if (chunks.length > 0) {
      current.unshift({
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        updatedAt: new Date().toISOString(),
        chunks,
      });
      addedChunks += chunks.length;
    }
  }

  await saveKbDocs(current);
  e.target.value = '';
  $('kbSaveHint').textContent = addedChunks > 0
    ? `✅ Đã nạp ${files.length} file (${addedChunks} đoạn kiến thức).`
    : '⚠️ Không trích xuất được nội dung từ file.';
  await renderKbDocs();
});

$('addKbTextBtn').addEventListener('click', async () => {
  const name = $('kbDocName').value.trim() || `Tài liệu ${new Date().toLocaleTimeString('vi-VN')}`;
  const text = $('kbPasteText').value.trim();
  if (!text) {
    $('kbSaveHint').textContent = 'Vui lòng nhập nội dung tài liệu.';
    return;
  }

  const chunks = parseKnowledgeDocument(text, name);
  if (chunks.length === 0) {
    $('kbSaveHint').textContent = 'Không tách được đoạn nội dung nào.';
    return;
  }

  const current = await getKbDocs();
  current.unshift({
    id: `doc-${Date.now()}`,
    name,
    updatedAt: new Date().toISOString(),
    chunks,
  });
  await saveKbDocs(current);
  $('kbDocName').value = '';
  $('kbPasteText').value = '';
  $('kbSaveHint').textContent = `✅ Đã nạp "${name}" (${chunks.length} đoạn).`;
  await renderKbDocs();
});

$('resetDefaultKbBtn').addEventListener('click', async () => {
  await saveKbDocs([...DEFAULT_KB_DOCS]);
  await saveRules([...DEFAULT_RULES]);
  await saveSettings({
    handoffKeywords: [...DEFAULT_HANDOFF_KEYWORDS],
    shopPrompt: DEFAULT_SHOP_PROMPT,
    shopFaq: DEFAULT_SHOP_FAQ,
  });
  $('kbSaveHint').textContent = '✅ Đã nạp lại tài liệu, Rules & cấu hình Handoff mặc định Dream Tears.';
  await renderKbDocs();
  await renderRules();
  await loadSettingsUI();
});

$('kbTestBtn').addEventListener('click', async () => {
  const q = $('kbTestQuery').value.trim();
  if (!q) return;
  const chunks = await getAllKbChunks();
  if (chunks.length === 0) {
    $('kbTestOutput').textContent = 'Chưa có tài liệu nào được nạp.';
    return;
  }
  const res = searchKnowledgeBase(q, chunks);
  if (res.matched) {
    $('kbTestOutput').textContent = `✅ [${res.docName} | điểm: ${res.score}] → ${res.answer}`;
  } else {
    $('kbTestOutput').textContent = `⚠️ Không tìm thấy câu trả lời khớp (điểm cao nhất: ${res.score}).`;
  }
});

async function renderLearnedCount() {
  const examples = await getLearnedExamples();
  const el = $('learnedCount');
  if (el) el.textContent = String(examples.length);
  const countEl = $('learnedListCount');
  if (countEl) countEl.textContent = String(examples.length);

  const listEl = $('learnedExamplesList');
  if (!listEl) return;
  if (examples.length === 0) {
    listEl.className = 'list-box empty-state';
    listEl.textContent = 'Chưa học mẫu câu nào từ nhân viên.';
    return;
  }

  listEl.className = 'list-box';
  listEl.innerHTML = examples
    .map(
      (ex, idx) => `
    <div class="list-item">
      <div class="item-top">
        <span class="item-meta">Mẫu #${idx + 1}</span>
        <button class="btn btn-secondary btn-sm delete-learned-btn" data-idx="${idx}">Xóa</button>
      </div>
      <div class="item-body" style="color:#94a3b8;">Khách: ${escapeHtml(ex.customer)}</div>
      <div class="item-body" style="margin-top:3px;">Shop: ${escapeHtml(ex.shop)}</div>
    </div>`
    )
    .join('');

  listEl.querySelectorAll('.delete-learned-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.idx);
      const current = await getLearnedExamples();
      current.splice(idx, 1);
      await saveLearnedExamples(current);
      await renderLearnedCount();
    });
  });
}

async function renderCopilotStats() {
  const el = $('copilotStatsHint');
  if (!el) return;
  const stats = await getCopilotStats();
  const total = stats.accepted + stats.edited;
  if (total === 0 && !stats.reasked) {
    el.textContent = '';
    return;
  }
  const parts = [];
  if (total > 0) {
    const rate = Math.round((stats.accepted / total) * 100);
    parts.push(`Copilot: ${stats.accepted} giữ nguyên / ${stats.edited} sửa (${rate}%)`);
  }
  if (stats.reasked > 0) {
    parts.push(`Khách hỏi lại: ${stats.reasked}`);
  }
  el.textContent = parts.join(' | ');
}

// Live updates when storage changes
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[STORAGE_KEYS.SETTINGS]) loadSettingsUI();
  if (changes[STORAGE_KEYS.HANDOFFS]) renderHandoffs();
  if (changes[STORAGE_KEYS.LOGS]) renderLogs();
  if (changes[STORAGE_KEYS.RULES]) renderRules();
  if (changes[STORAGE_KEYS.KB_DOCS]) renderKbDocs();
  if (changes[STORAGE_KEYS.LEARNED_EXAMPLES]) renderLearnedCount();
  if (changes[STORAGE_KEYS.COPILOT_STATS]) renderCopilotStats();
});

// Initial load
(async () => {
  await loadSettingsUI();
  await renderHandoffs();
  await renderLogs();
  await renderRules();
  await renderKbDocs();
  await renderLearnedCount();
  await renderCopilotStats();
})();
