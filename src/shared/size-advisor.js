/**
 * Dream Tears Size Chart & Size Recommendation Engine.
 * Data extracted directly from C:\auto-tik\document\images\
 * (AP.png, LT.png, NW.png, HD.jpg, CG.png, QG.png, QN.webp).
 */

import { stripDiacritics } from './local-kb.js';

export const SIZE_CHARTS = {
  tshirt: {
    id: 'tshirt',
    name: 'Áo T-Shirt (Form Regular)',
    aliases: ['t-shirt', 'tshirt', 't shirt', 'ao thun', 'ao phong', 'ap', 'regular'],
    rows: [
      { size: 'S', minH: 0, maxH: 169, minW: 50, maxW: 60, heightLabel: '< 1m70', weightLabel: '50 - 60kg', specs: 'Ngang 52, Dài 68, Tay 21' },
      { size: 'M', minH: 170, maxH: 172, minW: 61, maxW: 68, heightLabel: '> 1m70', weightLabel: '61 - 68kg', specs: 'Ngang 54, Dài 70, Tay 22' },
      { size: 'L', minH: 173, maxH: 174, minW: 69, maxW: 77, heightLabel: '> 1m73', weightLabel: '69 - 77kg', specs: 'Ngang 56, Dài 72, Tay 23' },
      { size: 'XL', minH: 175, maxH: 220, minW: 78, maxW: 85, heightLabel: '> 1m75', weightLabel: '78 - 85kg', specs: 'Ngang 58, Dài 74, Tay 24' },
    ],
  },
  long_tee: {
    id: 'long_tee',
    name: 'Áo Long Tee (Tay dài)',
    aliases: ['long tee', 'longtee', 'tay dai', 'dai tay', 'lt'],
    rows: [
      { size: 'S', minH: 0, maxH: 169, minW: 50, maxW: 60, heightLabel: '< 1m70', weightLabel: '50 - 60kg', specs: 'Ngang 54, Dài 68, Tay 63' },
      { size: 'M', minH: 170, maxH: 172, minW: 61, maxW: 68, heightLabel: '> 1m70', weightLabel: '61 - 68kg', specs: 'Ngang 56, Dài 70, Tay 64' },
      { size: 'L', minH: 173, maxH: 174, minW: 69, maxW: 77, heightLabel: '> 1m73', weightLabel: '69 - 77kg', specs: 'Ngang 58, Dài 72, Tay 65' },
      { size: 'XL', minH: 175, maxH: 220, minW: 78, maxW: 85, heightLabel: '> 1m75', weightLabel: '78 - 85kg', specs: 'Ngang 60, Dài 74, Tay 66' },
    ],
  },
  sweater: {
    id: 'sweater',
    name: 'Áo Sweater',
    aliases: ['sweater', 'ao ni', 'co tron', 'nw', 'beyond reality'],
    rows: [
      { size: 'M', minH: 0, maxH: 172, minW: 0, maxW: 60, heightLabel: '< 1m72', weightLabel: '< 60kg', specs: 'Ngang 62, Dài 60, Tay 52' },
      { size: 'L', minH: 173, maxH: 176, minW: 61, maxW: 71, heightLabel: '> 1m73', weightLabel: '61 - 71kg', specs: 'Ngang 64, Dài 62, Tay 53' },
      { size: 'XL', minH: 173, maxH: 220, minW: 72, maxW: 85, heightLabel: '> 1m73', weightLabel: '72 - 85kg', specs: 'Ngang 66, Dài 64, Tay 54' },
    ],
  },
  hoodie: {
    id: 'hoodie',
    name: 'Áo Hoodie',
    aliases: ['hoodie', 'ao khoac ni', 'ao mu', 'hd'],
    rows: [
      { size: 'M', minH: 0, maxH: 172, minW: 0, maxW: 60, heightLabel: '< 1m72', weightLabel: '< 60kg', specs: 'Ngang 65, Dài 57, Tay 50' },
      { size: 'L', minH: 170, maxH: 173, minW: 61, maxW: 71, heightLabel: '< 1m73', weightLabel: '61 - 71kg', specs: 'Ngang 67, Dài 58, Tay 51' },
      { size: 'XL', minH: 173, maxH: 220, minW: 72, maxW: 85, heightLabel: '> 1m73', weightLabel: '72 - 85kg', specs: 'Ngang 69, Dài 59, Tay 52' },
    ],
  },
  cargo: {
    id: 'cargo',
    name: 'Quần Dài Cargo',
    aliases: ['cargo', 'quan dai cargo', 'quan tui hop', 'cg'],
    rows: [
      { size: 'S', minH: 0, maxH: 169, minW: 50, maxW: 59, heightLabel: '< 1m70', weightLabel: '50 - 59kg', specs: 'Dài 101, Cạp 70, Ống 22' },
      { size: 'M', minH: 170, maxH: 172, minW: 60, maxW: 67, heightLabel: '> 1m70', weightLabel: '60 - 67kg', specs: 'Dài 102, Cạp 72, Ống 23' },
      { size: 'L', minH: 173, maxH: 174, minW: 68, maxW: 77, heightLabel: '> 1m73', weightLabel: '68 - 77kg', specs: 'Dài 103, Cạp 74, Ống 25' },
      { size: 'XL', minH: 175, maxH: 220, minW: 78, maxW: 85, heightLabel: '> 1m75', weightLabel: '78 - 85kg', specs: 'Dài 104, Cạp 76, Ống 26' },
    ],
  },
  short_gio: {
    id: 'short_gio',
    name: 'Quần Short Gió',
    aliases: ['short gio', 'quan short', 'quan dui', 'short', 'qg'],
    rows: [
      { size: 'S', minH: 0, maxH: 169, minW: 50, maxW: 59, heightLabel: '< 1m70', weightLabel: '50 - 59kg', specs: 'Dài 43.5, Cạp 68, Ống 28' },
      { size: 'M', minH: 170, maxH: 172, minW: 60, maxW: 67, heightLabel: '> 1m70', weightLabel: '60 - 67kg', specs: 'Dài 44.5, Cạp 70, Ống 29' },
      { size: 'L', minH: 173, maxH: 174, minW: 68, maxW: 77, heightLabel: '> 1m73', weightLabel: '68 - 77kg', specs: 'Dài 45, Cạp 72, Ống 30' },
      { size: 'XL', minH: 175, maxH: 220, minW: 78, maxW: 85, heightLabel: '> 1m75', weightLabel: '78 - 85kg', specs: 'Dài 46, Cạp 74, Ống 32' },
    ],
  },
  quan_ni: {
    id: 'quan_ni',
    name: 'Quần Nỉ',
    aliases: ['quan ni', 'quan dai ni', 'quan ong suong', 'qn'],
    rows: [
      { size: 'M', minH: 170, maxH: 172, minW: 0, maxW: 60, heightLabel: '> 1m70', weightLabel: '< 60kg', specs: 'Cạp 68, Dài 98, Ống 27' },
      { size: 'L', minH: 173, maxH: 174, minW: 61, maxW: 71, heightLabel: '> 1m73', weightLabel: '61 - 71kg', specs: 'Cạp 70, Dài 99, Ống 28' },
      { size: 'XL', minH: 175, maxH: 220, minW: 72, maxW: 85, heightLabel: '> 1m75', weightLabel: '72 - 85kg', specs: 'Cạp 72, Dài 100, Ống 29' },
    ],
  },
};

/**
 * Parses height (in cm) and weight (in kg) from customer text.
 * Supports formats like "1m72", "1m7", "1.72m", "172cm", "65kg", "65 cân".
 * @param {string} text
 * @returns {{ heightCm: number | null, weightKg: number | null }}
 */
export function parseBodyMetrics(text) {
  const norm = stripDiacritics(text);
  let heightCm = null;
  let weightKg = null;

  // Height: 1m72, 1m7, 1.72m, or shorthand m78 / m7
  const mMatch = norm.match(/\b1\s*[m.]\s*(\d{1,2})\b/);
  if (mMatch) {
    const dec = mMatch[1].length === 1 ? Number(mMatch[1]) * 10 : Number(mMatch[1]);
    heightCm = 100 + dec;
  } else {
    const shortMMatch = norm.match(/\bm\s*([5-9]\d?)\b/);
    if (shortMMatch) {
      const dec = shortMMatch[1].length === 1 ? Number(shortMMatch[1]) * 10 : Number(shortMMatch[1]);
      heightCm = 100 + dec;
    } else {
      const cmMatch = norm.match(/\b(1[4-9]\d|20\d)\s*cm\b/);
      if (cmMatch) {
        heightCm = Number(cmMatch[1]);
      }
    }
  }

  // Weight: 65kg, 65 kg, 65 can, 65 ki
  const wMatch = norm.match(/\b(\d{2,3})\s*(?:kg|ki|ky|can)\b/);
  if (wMatch) {
    weightKg = Number(wMatch[1]);
  }

  return { heightCm, weightKg };
}

/**
 * Detects which Dream Tears product size chart matches the message or productContext.
 * @param {string} messageText
 * @param {string} [productContext]
 * @returns {typeof SIZE_CHARTS[keyof typeof SIZE_CHARTS] | null}
 */
export function detectProductChart(messageText, productContext = '') {
  const combined = `${stripDiacritics(messageText)} ${stripDiacritics(productContext)}`.trim();
  if (!combined) return null;

  // Check more specific aliases first (long_tee before tshirt, short_gio/cargo/quan_ni)
  const order = ['long_tee', 'tshirt', 'hoodie', 'sweater', 'cargo', 'short_gio', 'quan_ni'];
  for (const key of order) {
    const chart = SIZE_CHARTS[key];
    for (const alias of chart.aliases) {
      const re = new RegExp(`\\b${alias.replace(/\s+/g, '\\s+')}\\b`, 'i');
      if (re.test(combined)) {
        return chart;
      }
    }
  }
  return null;
}

function isSizeQuestion(text) {
  const norm = stripDiacritics(text);
  if (!norm) return false;
  // Exclude exchange/return or fit-complaint requests (handled by documents.md rules)
  if (
    /\b(doi size|doi sz|doi sang size|doi thanh size|doi cho|doi hang|tra hang|hoan hang|tem mac|mac rong|mac chat|ho tro)\b/.test(
      norm
    )
  ) {
    return false;
  }
  const { heightCm, weightKg } = parseBodyMetrics(text);
  if (heightCm !== null || weightKg !== null) return true;
  return /\b(bang size|chon size|mac size|tu van size|size gi|size nao|co size|nhung size)\b/.test(norm);
}

function pickBestRow(chart, { heightCm, weightKg }) {
  if (weightKg !== null) {
    // Find row matching weight range first
    const byWeight = chart.rows.find((r) => weightKg >= r.minW && weightKg <= r.maxW);
    if (byWeight) {
      // If height is significantly taller than this row's maxH, suggest sizing up if available
      const idx = chart.rows.indexOf(byWeight);
      if (heightCm !== null && heightCm > byWeight.maxH + 2 && idx < chart.rows.length - 1) {
        return { primary: chart.rows[idx + 1], alt: byWeight };
      }
      return { primary: byWeight, alt: null };
    }
    if (weightKg < chart.rows[0].minW) {
      return { primary: chart.rows[0], alt: null };
    }
    if (weightKg > chart.rows[chart.rows.length - 1].maxW) {
      return { primary: chart.rows[chart.rows.length - 1], alt: null };
    }
  }

  if (heightCm !== null) {
    const byHeight = chart.rows.find((r) => heightCm >= r.minH && heightCm <= r.maxH);
    if (byHeight) return { primary: byHeight, alt: null };
    if (heightCm < chart.rows[0].minH) return { primary: chart.rows[0], alt: null };
    return { primary: chart.rows[chart.rows.length - 1], alt: null };
  }

  return null;
}

/**
 * Advises size based on Dream Tears size charts from document/images/.
 * @param {string} messageText
 * @param {string} [productContext]
 * @returns {{ matched: boolean, reply?: string, chartName?: string }}
 */
export function adviseSize(messageText, productContext = '') {
  if (!isSizeQuestion(messageText)) {
    return { matched: false };
  }

  const metrics = parseBodyMetrics(messageText);
  const chart = detectProductChart(messageText, productContext);
  const hasMetrics = metrics.heightCm !== null || metrics.weightKg !== null;

  if (chart && hasMetrics) {
    const rec = pickBestRow(chart, metrics);
    if (rec) {
      const { primary, alt } = rec;
      const metricDesc = [
        metrics.heightCm ? `${(metrics.heightCm / 100).toFixed(2).replace(/\.?0+$/, '')}m` : null,
        metrics.weightKg ? `${metrics.weightKg}kg` : null,
      ]
        .filter(Boolean)
        .join(' - ');

      let reply = `Dạ với thông số ${metricDesc}, mẫu ${chart.name} bên shop mình mặc vừa đẹp size ${primary.size} (${primary.specs}) ạ.`;
      if (alt) {
        reply += ` Nếu thích mặc gọn vừa vặn hơn thì mình có thể cân nhắc size ${alt.size}, còn thích rộng thoải mái thì chọn size ${primary.size} nhé ạ!`;
      } else {
        reply += ' Nếu mình thích mặc rộng thoải mái hơn có thể tăng 1 size giúp shop nhé ạ!';
      }
      return { matched: true, reply, chartName: chart.name };
    }
  }

  if (chart && !hasMetrics) {
    const summary = chart.rows
      .map((r) => `Size ${r.size}: ${r.heightLabel}, ${r.weightLabel}`)
      .join(' | ');
    return {
      matched: true,
      chartName: chart.name,
      reply: `Dạ bảng size ${chart.name} bên Dream Tears gồm: ${summary}. Anh/chị cho shop xin chiều cao và cân nặng để shop tư vấn chuẩn size nhất cho mình nhé ạ!`,
    };
  }

  if (!chart && hasMetrics) {
    // Use T-shirt/Long-tee standard or Sweater/Hoodie depending on weight
    const w = metrics.weightKg;
    const h = metrics.heightCm;
    const tRec = pickBestRow(SIZE_CHARTS.tshirt, metrics);
    const sRec = pickBestRow(SIZE_CHARTS.sweater, metrics);
    const metricDesc = [
      h ? `${(h / 100).toFixed(2).replace(/\.?0+$/, '')}m` : null,
      w ? `${w}kg` : null,
    ]
      .filter(Boolean)
      .join(' - ');

    return {
      matched: true,
      chartName: 'Tư vấn chung',
      reply: `Dạ với ${metricDesc}: nếu mình chọn Áo T-Shirt / Long Tee / Quần Cargo / Short Gió thì vừa size ${tRec.primary.size}; còn nếu chọn Áo Hoodie / Sweater / Quần Nỉ (form rộng) thì vừa size ${sRec.primary.size} ạ. Mình đang quan tâm mẫu nào để shop gửi thông số chi tiết cho mình nhé!`,
    };
  }

  // Neither chart nor metrics known
  return {
    matched: true,
    chartName: 'Hỏi chiều cao cân nặng',
    reply: 'Dạ anh/chị cho shop xin chiều cao, cân nặng và mẫu sản phẩm mình đang quan tâm (Áo T-Shirt, Long Tee, Sweater, Hoodie hay Quần) để shop tư vấn chuẩn size nhất cho mình nhé ạ!',
  };
}
