import {
  STORAGE_KEYS,
  DEFAULT_SETTINGS,
  DEFAULT_RULES,
} from './constants.js';
import { DEFAULT_KB_DOCS } from './default-kb.js';

/**
 * Reads settings merged with defaults.
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export async function getSettings() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...(data[STORAGE_KEYS.SETTINGS] || {}),
  };
}

/**
 * Saves partial or full settings.
 * @param {Partial<typeof DEFAULT_SETTINGS>} partial
 */
export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
  return next;
}

/**
 * Reads rules list, initializing defaults on first run.
 * @returns {Promise<Array>}
 */
export async function getRules() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.RULES);
  if (!Array.isArray(data[STORAGE_KEYS.RULES])) {
    await chrome.storage.local.set({ [STORAGE_KEYS.RULES]: DEFAULT_RULES });
    return [...DEFAULT_RULES];
  }
  return data[STORAGE_KEYS.RULES];
}

/**
 * Saves the full rules array.
 * @param {Array} rules
 */
export async function saveRules(rules) {
  await chrome.storage.local.set({ [STORAGE_KEYS.RULES]: rules });
  return rules;
}

/**
 * Reads activity logs.
 * @returns {Promise<Array>}
 */
export async function getLogs() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.LOGS);
  return Array.isArray(data[STORAGE_KEYS.LOGS]) ? data[STORAGE_KEYS.LOGS] : [];
}

/**
 * Appends a log entry, keeping at most maxLogs items.
 * @param {object} entry
 * @param {number} maxLogs
 */
export async function appendLog(entry, maxLogs = 100) {
  const logs = await getLogs();
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  const next = [item, ...logs].slice(0, maxLogs);
  await chrome.storage.local.set({ [STORAGE_KEYS.LOGS]: next });
  return item;
}

export async function clearLogs() {
  await chrome.storage.local.set({ [STORAGE_KEYS.LOGS]: [] });
}

/**
 * Reads pending human-handoff alerts.
 * @returns {Promise<Array>}
 */
export async function getHandoffs() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.HANDOFFS);
  return Array.isArray(data[STORAGE_KEYS.HANDOFFS]) ? data[STORAGE_KEYS.HANDOFFS] : [];
}

/**
 * Adds or updates a handoff alert for a conversation.
 * @param {object} alert
 */
export async function upsertHandoff(alert) {
  const handoffs = await getHandoffs();
  const filtered = handoffs.filter((h) => h.conversationId !== alert.conversationId);
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    resolved: false,
    ...alert,
  };
  const next = [item, ...filtered].slice(0, 50);
  await chrome.storage.local.set({ [STORAGE_KEYS.HANDOFFS]: next });
  return item;
}

/**
 * Marks a handoff alert as resolved/removed.
 * @param {string} conversationId
 */
export async function resolveHandoff(conversationId) {
  const handoffs = await getHandoffs();
  const next = handoffs.filter((h) => h.conversationId !== conversationId);
  await chrome.storage.local.set({ [STORAGE_KEYS.HANDOFFS]: next });
  return next;
}

/**
 * Tracks processed message hashes so we never reply twice to the same customer message.
 */
export async function getProcessedHashes() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.PROCESSED_HASHES);
  return data[STORAGE_KEYS.PROCESSED_HASHES] && typeof data[STORAGE_KEYS.PROCESSED_HASHES] === 'object'
    ? data[STORAGE_KEYS.PROCESSED_HASHES]
    : {};
}

export async function markMessageProcessed(conversationId, messageHash) {
  const map = await getProcessedHashes();
  map[conversationId] = {
    hash: messageHash,
    at: Date.now(),
  };
  // Prune old entries beyond 500 conversations
  const entries = Object.entries(map);
  if (entries.length > 500) {
    entries.sort((a, b) => b[1].at - a[1].at);
    const trimmed = Object.fromEntries(entries.slice(0, 500));
    await chrome.storage.local.set({ [STORAGE_KEYS.PROCESSED_HASHES]: trimmed });
    return;
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.PROCESSED_HASHES]: map });
}

export async function getCustomSelectors() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.CUSTOM_SELECTORS);
  return data[STORAGE_KEYS.CUSTOM_SELECTORS] || null;
}

export async function saveCustomSelectors(selectors) {
  await chrome.storage.local.set({ [STORAGE_KEYS.CUSTOM_SELECTORS]: selectors });
}

/**
 * Reads uploaded/pasted Local Knowledge-Base documents.
 * @returns {Promise<Array<{ id: string, name: string, updatedAt: string, chunks: Array }>>}
 */
export async function getKbDocs() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.KB_DOCS);
  if (!Array.isArray(data[STORAGE_KEYS.KB_DOCS])) {
    await chrome.storage.local.set({ [STORAGE_KEYS.KB_DOCS]: DEFAULT_KB_DOCS });
    return [...DEFAULT_KB_DOCS];
  }
  return data[STORAGE_KEYS.KB_DOCS];
}

export async function saveKbDocs(docs) {
  await chrome.storage.local.set({ [STORAGE_KEYS.KB_DOCS]: docs });
  return docs;
}

export async function getAllKbChunks() {
  const docs = await getKbDocs();
  const all = [];
  for (const doc of docs) {
    for (const chunk of doc.chunks || []) {
      all.push({ ...chunk, docName: doc.name });
    }
  }
  return all;
}

export async function getLearnedExamples() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.LEARNED_EXAMPLES);
  return Array.isArray(data[STORAGE_KEYS.LEARNED_EXAMPLES])
    ? data[STORAGE_KEYS.LEARNED_EXAMPLES]
    : [];
}

export async function saveLearnedExamples(examples) {
  await chrome.storage.local.set({ [STORAGE_KEYS.LEARNED_EXAMPLES]: examples });
  return examples;
}

export async function clearLearnedExamples() {
  await chrome.storage.local.set({ [STORAGE_KEYS.LEARNED_EXAMPLES]: [] });
}

export async function getCopilotStats() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.COPILOT_STATS);
  return data[STORAGE_KEYS.COPILOT_STATS] && typeof data[STORAGE_KEYS.COPILOT_STATS] === 'object'
    ? { accepted: 0, edited: 0, reasked: 0, ...data[STORAGE_KEYS.COPILOT_STATS] }
    : { accepted: 0, edited: 0, reasked: 0 };
}

export async function recordCopilotFeedback(kind) {
  const stats = await getCopilotStats();
  if (kind === 'accepted') stats.accepted += 1;
  else if (kind === 'edited') stats.edited += 1;
  else if (kind === 'reasked') stats.reasked += 1;
  await chrome.storage.local.set({ [STORAGE_KEYS.COPILOT_STATS]: stats });
  return stats;
}
