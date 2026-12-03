/**
 * Local Knowledge-Base Chatbot Engine (Offline, zero external API required).
 * Parses uploaded/pasted documents (.txt, .md, .csv, .json) into searchable chunks
 * and ranks answers using Vietnamese diacritic-insensitive keyword + bigram scoring.
 */

const VIETNAMESE_STOPWORDS = new Set([
  'a', 'oi', 'shop', 'cho', 'hoi', 'em', 'anh', 'chi', 'ban', 'minh', 'toi',
  'la', 'thi', 'ma', 'co', 'khong', 'ko', 'k', 'duoc', 'dc', 'voi', 'cua', 'va',
  'nay', 'kia', 'do', 'nao', 'gi', 'nhe', 'nha', 'vay', 'the', 'nen', 've', 'trong',
  'o', 'tai', 'den', 'tu', 'cai', 'chiec', 'bo', 'mot', 'nhung', 'cac', 'roi',
  'da', 'se', 'dang', 'van', 'rat', 'qua', 'lam', 'luon', 'nua', 'bi', 'duoc', 'khi', 'neu',
]);

const ABBREVIATION_MAP = {
  sz: 'size',
  ko: 'khong',
  kh: 'khong',
  dc: 'duoc',
  hn: 'ha noi',
  hcm: 'ho chi minh',
  sg: 'sai gon',
  sp: 'san pham',
  nv: 'nhan vien',
  tv: 'tu van',
  tl: 'tra loi',
  dr: 'dung roi',
};

/**
 * Removes Vietnamese diacritics, expands common chat abbreviations, and normalizes text for matching.
 * @param {string} str
 * @returns {string}
 */
export function stripDiacritics(str) {
  if (!str || typeof str !== 'string') return '';
  const cleaned = str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((w) => ABBREVIATION_MAP[w] || w)
    .join(' ');
}

/**
 * Tokenizes text into normalized non-stopword terms.
 * @param {string} text
 * @returns {string[]}
 */
export function tokenize(text) {
  const clean = stripDiacritics(text);
  if (!clean) return [];
  return clean
    .split(' ')
    .filter((w) => w.length >= 2 && !VIETNAMESE_STOPWORDS.has(w));
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses a document string into searchable { title, keywordsText, answer } chunks.
 * @param {string} rawText
 * @param {string} fileName
 * @returns {Array<{ id: string, title: string, keywordsText: string, answer: string }>}
 */
export function parseKnowledgeDocument(rawText, fileName = 'Tài liệu') {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const lowerName = fileName.toLowerCase();

  // 1. JSON format
  if (lowerName.endsWith('.json') || text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const chunks = [];
      for (let i = 0; i < arr.length; i++) {
        const item = arr[i];
        if (!item || typeof item !== 'object') continue;
        const title = item.question || item.title || item.name || item.topic || `Mục ${i + 1}`;
        const answer = item.answer || item.reply || item.content || item.description || '';
        const kw = Array.isArray(item.keywords) ? item.keywords.join(' ') : (item.keywords || '');
        if (answer) {
          chunks.push({
            id: `kb-${Date.now()}-${i}`,
            title: String(title),
            keywordsText: `${title} ${kw} ${answer}`.trim(),
            answer: String(answer).trim(),
          });
        }
      }
      if (chunks.length > 0) return chunks;
    } catch {
      // Fall through to text parsing
    }
  }

  // 2. CSV format
  if (lowerName.endsWith('.csv')) {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length >= 2) {
      const chunks = [];
      const firstCols = parseCsvLine(lines[0]).map((c) => stripDiacritics(c));
      const hasHeader =
        firstCols.some((c) => ['cau hoi', 'question', 'tu khoa', 'san pham', 'tieu de'].includes(c));
      const startIdx = hasHeader ? 1 : 0;

      for (let i = startIdx; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]).filter(Boolean);
        if (cols.length < 2) continue;
        const title = cols[0];
        const answer = cols.slice(1).join(' - ');
        chunks.push({
          id: `kb-${Date.now()}-${i}`,
          title,
          keywordsText: `${title} ${answer}`,
          answer,
        });
      }
      if (chunks.length > 0) return chunks;
    }
  }

  // 3. Q&A blocks ("Hỏi: ... / Đáp: ..." or "Q: ... / A: ...")
  const qaBlocks = text.split(/\n(?=(?:hỏi|hoi|q|question)\s*[:\-])/i);
  if (qaBlocks.length > 1 || /^(?:hỏi|hoi|q|question)\s*[:\-]/i.test(text)) {
    const chunks = [];
    for (let i = 0; i < qaBlocks.length; i++) {
      const block = qaBlocks[i].trim();
      const match = block.match(/^(?:hỏi|hoi|q|question)\s*[:\-]\s*(.+?)\n+(?:đáp|dap|trả lời|tra loi|a|answer)\s*[:\-]\s*([\s\S]+)$/i);
      if (match) {
        chunks.push({
          id: `kb-${Date.now()}-${i}`,
          title: match[1].trim(),
          keywordsText: `${match[1].trim()} ${match[2].trim()}`,
          answer: match[2].trim(),
        });
      }
    }
    if (chunks.length > 0) return chunks;
  }

  // 4. Markdown / Plain text sections (split by headings or double newlines)
  const sections = text.split(/\n(?=#{1,3}\s+)|\n{2,}/).map((s) => s.trim()).filter(Boolean);
  return sections.map((sec, i) => {
    const lines = sec.split('\n');
    const firstLine = lines[0].replace(/^#{1,3}\s*/, '').trim();
    const body = lines.length > 1 ? lines.slice(1).join('\n').trim() : sec;
    return {
      id: `kb-${Date.now()}-${i}`,
      title: firstLine.slice(0, 80),
      keywordsText: sec,
      answer: body || firstLine,
    };
  });
}

/**
 * Searches all knowledge chunks for the best answer to the customer's query.
 * @param {string} query
 * @param {Array<object>} chunks
 * @param {object} [options]
 * @param {string} [options.productContext]
 * @param {number} [options.minScore]
 * @returns {{ matched: boolean, score: number, answer?: string, title?: string, docName?: string }}
 */
export function searchKnowledgeBase(query, chunks = [], { productContext = '', minScore = 0.45 } = {}) {
  if (!query || !Array.isArray(chunks) || chunks.length === 0) {
    return { matched: false, score: 0 };
  }

  const queryNorm = stripDiacritics(query);
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return { matched: false, score: 0 };
  }

  const productTokens = new Set(tokenize(productContext));
  let best = null;

  for (const chunk of chunks) {
    const titleNorm = stripDiacritics(chunk.title || '');
    const haystackNorm = stripDiacritics(chunk.keywordsText || chunk.title || '');
    const chunkTokens = new Set(tokenize(chunk.keywordsText || chunk.title || ''));
    const titleTokens = new Set(tokenize(chunk.title || ''));

    if (chunkTokens.size === 0) continue;

    let hitCount = 0;
    let titleHitCount = 0;
    for (const qt of queryTokens) {
      if (chunkTokens.has(qt) || (qt.length >= 4 && haystackNorm.includes(qt))) {
        hitCount++;
      }
      if (titleTokens.has(qt) || (qt.length >= 4 && titleNorm.includes(qt))) {
        titleHitCount++;
      }
    }

    if (hitCount === 0) continue;

    // Require at least 2 matching tokens for multi-word queries unless exact phrase matches
    const hasExactPhrase = queryNorm.length >= 6 && haystackNorm.includes(queryNorm);
    if (queryTokens.length >= 3 && hitCount < 2 && !hasExactPhrase) {
      continue;
    }
    // Single-token queries (e.g. "Sz s ạ" -> ["size"]) must not hijack multi-topic docs
    if (queryTokens.length === 1 && chunkTokens.size >= 4 && !hasExactPhrase) {
      continue;
    }

    // Base coverage of customer query tokens
    let score = hitCount / queryTokens.length;

    // Boost for matching title/question directly
    score += (titleHitCount / queryTokens.length) * 0.35;

    // Bigram phrase match bonus
    for (let i = 0; i < queryTokens.length - 1; i++) {
      const bigram = `${queryTokens[i]} ${queryTokens[i + 1]}`;
      if (haystackNorm.includes(bigram)) {
        score += 0.2;
      }
    }

    // Exact substring match bonus
    if (hasExactPhrase) {
      score += 0.35;
    }

    // Product context alignment bonus (only when query already has strong match >= 0.45)
    if (productTokens.size > 0 && score >= 0.45) {
      let prodHits = 0;
      for (const pt of productTokens) {
        if (chunkTokens.has(pt)) prodHits++;
      }
      if (prodHits > 0) {
        score += Math.min(0.2, prodHits * 0.07);
      }
    }

    if (!best || score > best.score) {
      best = {
        score: Number(score.toFixed(3)),
        answer: chunk.answer,
        title: chunk.title,
        docName: chunk.docName || 'Tài liệu Shop',
      };
    }
  }

  if (best && best.score >= minScore) {
    return { matched: true, ...best };
  }

  return { matched: false, score: best ? best.score : 0 };
}
