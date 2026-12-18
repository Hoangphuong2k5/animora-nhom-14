import { AppDataSource } from '../config/data-source.js';
import settingsCacheService from './settings-cache.service.js';
import { getServiceSlug, slugify } from '../utils/slug.js';
import logger from '../utils/logger.js';

const PUBLIC_CONTEXT_TTL_MS = 5 * 60 * 1000;

let cachedSnapshot = null;
let cacheExpiresAt = 0;

function formatVnd(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `${Math.round(num).toLocaleString('vi-VN')}đ`;
}

function normalizeVietnameseText(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function extractPublicSettings(settings) {
  return {
    clinicWorkStartTime: settings.clinicWorkStartTime,
    clinicWorkEndTime: settings.clinicWorkEndTime,
    clinicLunchStartTime: settings.clinicLunchStartTime,
    clinicLunchEndTime: settings.clinicLunchEndTime,
    onlineMinLeadHours: settings.onlineMinLeadHours,
    prepaidHoldMinutes: settings.prepaidHoldMinutes,
    preferredStaffSurchargePct: settings.preferredStaffSurchargePct,
    lateCancelThresholdHours: settings.lateCancelThresholdHours,
    lateCancelFeePct: settings.lateCancelFeePct,
    checkinGraceMinutes: settings.checkinGraceMinutes,
    violationLockThresholdCount: settings.violationLockThresholdCount,
    violationWindowDays: settings.violationWindowDays,
    violationUnlockPrepaidCompletedCount: settings.violationUnlockPrepaidCompletedCount,
  };
}

const PRODUCT_STOP_WORDS = new Set([
  'cho',
  'cua',
  'voi',
  'nhu',
  'the',
  'nao',
  'gi',
  'bao',
  'nhieu',
  'tien',
  'mua',
  'ban',
  'con',
  'khong',
  'hang',
  'shop',
  'cua-hang',
  'animora',
  'san',
  'pham',
  'loai',
  'nay',
  'kia',
  'tu',
  'van',
  'giup',
  'minh',
  'toi',
  'co',
  'be',
  'nha',
  'huy',
  'lich',
  'muon',
  'som',
  'tre',
  'truoc',
  'sau',
  'tieng',
  'gio',
  'phut',
  'ngay',
  'tuan',
  'thang',
  'phi',
  'mat',
  'hoan',
  'tien',
  'coc',
  'hen',
  'kham',
  'dat',
  'doi',
  'don',
  'tra',
  'vi',
  'pham',
  'khoa',
  'mo',
  'cua',
  'nghi',
  'trua',
  'chu',
  'nhat',
  'thu',
  'lam',
  'viec',
  'quy',
  'dinh',
  'chinh',
  'sach',
  'bang',
  'gia',
  'het',
  'nhieu',
  'it',
  'hon',
  'duoi',
  'tren',
  'hay',
  'hoac',
  'va',
  'nhung',
  'ma',
  'thi',
  'la',
  'de',
  'duoc',
  'can',
  'hoi',
  'xem',
  'tim',
  'do',
  'dung',
  'cho',
  'cun',
  'meo',
  'tho',
  'chuot',
  'hamster',
  'bi',
  'noi',
  'say',
  'man',
  'ngua',
  'non',
  'sot',
  'dau',
  'benh',
  'sao',
  'phai',
  'khong',
  'lam',
  'the',
  'khoe',
]);

function detectSpeciesCodesFromMessage(originalMessage) {
  const nfc = String(originalMessage || '').toLowerCase().normalize('NFC');
  if (!nfc) return [];
  const words = new Set(nfc.split(/[^\p{L}0-9]+/u).filter(Boolean));
  const codes = [];
  if (['chó', 'cún', 'cun', 'dog', 'dogs', 'puppy', 'puppies'].some((w) => words.has(w))) {
    codes.push('DOG');
  }
  if (['mèo', 'meo', 'cat', 'cats', 'kitten', 'kittens'].some((w) => words.has(w))) {
    codes.push('CAT');
  }
  if (['hamster', 'chuột', 'chuot', 'rodent', 'rodents'].some((w) => words.has(w))) {
    codes.push('RODENT');
  }
  if (['thỏ', 'rabbit', 'rabbits', 'bunny', 'bunnies'].some((w) => words.has(w))) {
    codes.push('RABBIT');
  }
  return codes;
}

function buildPublicSystemContextPrompt({ settings, services, products }) {
  const lines = [
    '=== NGỮ CẢNH CÔNG KHAI PHÒNG KHÁM & CỬA HÀNG ANIMORA (DỮ LIỆU LIVE TỪ HỆ THỐNG) ===',
    `- Thời gian mở cửa: Thứ 2 – Thứ 7, ${settings.clinicWorkStartTime} – ${settings.clinicWorkEndTime} (Nghỉ trưa: ${settings.clinicLunchStartTime} – ${settings.clinicLunchEndTime}; Chủ Nhật nghỉ cố định).`,
    `- Quy tắc đặt lịch Online: Đặt trước tối thiểu ${settings.onlineMinLeadHours} giờ. Đơn Trả trước (PayOS) giữ chỗ ${settings.prepaidHoldMinutes} phút. Chọn đích danh Bác sĩ/NVCS phụ thu ${settings.preferredStaffSurchargePct}%.`,
    `- Quy tắc hủy/đổi lịch v2.0: Hủy hoặc đổi lịch miễn phí trước tối thiểu ${settings.lateCancelThresholdHours} giờ. Hủy muộn dưới ${settings.lateCancelThresholdHours} giờ: đơn Trả trước giữ phí ${settings.lateCancelFeePct}% (hoàn ${Math.max(0, 100 - settings.lateCancelFeePct)}%); đơn Trả sau ghi nhận +1 vi phạm.`,
    `- Quy tắc đến trễ & Trả sau: Ân hạn check-in ${settings.checkinGraceMinutes} phút. Tích lũy ${settings.violationLockThresholdCount} vi phạm trong ${settings.violationWindowDays} ngày sẽ tạm khóa Trả sau (tự mở khóa sau ${settings.violationUnlockPrepaidCompletedCount} ca Trả trước hoàn thành).`,
    '- Loài hỗ trợ duy nhất: Chó, Mèo, Chuột hamster/gặm nhấm, Thỏ. Không cung cấp tính năng nhận nuôi.',
  ];

  if (Array.isArray(services) && services.length > 0) {
    lines.push('- Danh sách dịch vụ đang mở đặt lịch tại Animora:');
    for (const s of services.slice(0, 20)) {
      const minText = formatVnd(s.min_price);
      const maxText = formatVnd(s.max_price);
      const priceRange =
        minText && maxText && minText !== maxText
          ? `${minText} – ${maxText}`
          : minText || maxText || 'Liên hệ báo giá';
      const kindLabel = s.service_kind === 'MEDICAL' ? 'Thú y' : 'Spa & Chăm sóc';
      const tierDetail = s.price_tiers_summary
        ? ` | Bảng giá chi tiết: ${s.price_tiers_summary}`
        : '';
      lines.push(
        `  • ${s.service_name} (${kindLabel}, ${s.duration_minutes} phút, giá: ${priceRange}${tierDetail})`
      );
    }
  }

  if (Array.isArray(products) && products.length > 0) {
    lines.push('- Sản phẩm bán lẻ đang còn hàng tại Shop Animora (không bao gồm thuốc kê đơn):');
    for (const p of products.slice(0, 20)) {
      const priceText = formatVnd(p.unit_price) || 'Liên hệ';
      const speciesHint = p.target_species_codes ? ` [${p.target_species_codes}]` : '';
      const stockText = Number.isFinite(p.stock_quantity) ? ` (còn ${p.stock_quantity})` : '';
      lines.push(
        `  • ${p.product_name} (${p.category_name}${speciesHint}) — ${priceText}/${p.unit_name || 'sp'}${stockText}`
      );
    }
  }

  lines.push(
    '- Lưu ý bảo mật: Chỉ sử dụng thông tin công khai phía trên để giải đáp giá, giờ mở cửa, dịch vụ và sản phẩm; không bịa giá hoặc chính sách ngoài ngữ cảnh này.'
  );

  return lines.join('\n');
}

const SERVICE_KEYWORDS = [
  { pattern: /\b(tiem|vaccine|vac xin|chich ngua|phong benh)\b/, hints: ['tiem', 'vaccine', 'vac-xin'] },
  { pattern: /\b(kham|benh|trieu chung|sot|non|tieu chay|ngua|viem|noi say|noi man|man do|phat ban|ghe|nam da|di ung|bac si|sieu am|xet nghiem|chan doan)\b/, hints: ['kham', 'tong quat', 'noi khoa', 'xet nghiem'] },
  { pattern: /\b(phau thuat|triet san|mo|khau)\b/, hints: ['phau thuat', 'triet san'] },
  { pattern: /\b(rang|cao voi|nha khoa|hoi mieng)\b/, hints: ['rang', 'nha khoa'] },
  { pattern: /\b(tam|tam rua|tam spa|spa|ve sinh|say long|tam say|thao moc)\b/, hints: ['tam', 'spa', 've sinh'] },
  { pattern: /\b(cat tia|cat long|tia long|cat mong|tao kieu|grooming)\b/, hints: ['cat', 'tia', 'groom', 'tao kieu'] },
  { pattern: /\b(tay giun|ve ran|ky sinh)\b/, hints: ['giun', 'ky sinh', 'kham'] },
];

export function matchServicesMentionedInReply(reply, services = [], { maxItems = 3 } = {}) {
  if (!reply || !Array.isArray(services) || services.length === 0) return [];
  const replyNorm = normalizeVietnameseText(reply);
  if (!replyNorm) return [];

  const hits = [];
  for (const svc of services) {
    const nameNorm = normalizeVietnameseText(svc.service_name || svc.name || '');
    if (!nameNorm || nameNorm.length < 4) continue;
    const pos = replyNorm.indexOf(nameNorm);
    if (pos !== -1) {
      hits.push({ svc, pos });
    }
  }

  return hits
    .sort((a, b) => a.pos - b.pos)
    .slice(0, maxItems)
    .map(({ svc }) => ({
      service_id: svc.service_id,
      service_code: svc.service_code,
      slug: svc.slug,
      name: svc.service_name,
      category_name: svc.category_name,
      service_kind: svc.service_kind,
      duration_minutes: svc.duration_minutes,
      min_price: svc.min_price,
      max_price: svc.max_price,
    }));
}

export function matchSuggestedServices(message, services = [], { maxItems = 3 } = {}) {
  if (!message || !Array.isArray(services) || services.length === 0) return [];
  const normalized = normalizeVietnameseText(message);
  if (!normalized) return [];

  const matchedHints = new Set();
  for (const rule of SERVICE_KEYWORDS) {
    if (rule.pattern.test(normalized)) {
      for (const h of rule.hints) matchedHints.add(h);
    }
  }

  const asksGeneralCatalog = /\b(dich vu|bang gia|gia bao nhieu|gia dich vu|menu|dat lich)\b/.test(
    normalized
  );

  const scored = services
    .map((svc) => {
      const haystack = normalizeVietnameseText(
        `${svc.service_name} ${svc.category_name || ''} ${svc.slug || ''}`
      );
      let score = 0;
      for (const hint of matchedHints) {
        if (haystack.includes(hint)) score += 3;
      }
      if (normalized.length >= 4 && haystack.includes(normalized)) {
        score += 5;
      }
      if (score === 0 && asksGeneralCatalog) {
        score = 1;
      }
      return { svc, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.svc.service_id - b.svc.service_id)
    .slice(0, maxItems);

  return scored.map(({ svc }) => ({
    service_id: svc.service_id,
    service_code: svc.service_code,
    slug: svc.slug,
    name: svc.service_name,
    category_name: svc.category_name,
    service_kind: svc.service_kind,
    duration_minutes: svc.duration_minutes,
    min_price: svc.min_price,
    max_price: svc.max_price,
  }));
}

function toSuggestedProductDTO(p) {
  return {
    product_id: p.product_id,
    slug: p.slug || slugify(p.product_name || p.product_code || String(p.product_id)),
    name: p.product_name,
    brand: p.brand || null,
    category_name: p.category_name || 'Sản phẩm',
    unit_name: p.unit_name || 'sp',
    unit_price: p.unit_price,
    stock_quantity: p.stock_quantity ?? null,
    target_species_codes: p.target_species_codes || null,
  };
}

export function matchProductsMentionedInReply(reply, products = [], { maxItems = 3 } = {}) {
  if (!reply || !Array.isArray(products) || products.length === 0) return [];
  const replyNorm = normalizeVietnameseText(reply);
  if (!replyNorm) return [];

  const replyWords = new Set(replyNorm.split(/[^a-z0-9]+/).filter(Boolean));
  const filler = new Set(['cho', 'cua', 'va', 'voi', 'tai', 'nhu']);
  const hits = [];

  for (const p of products) {
    const rawName = String(p.product_name || '');
    const fullNorm = normalizeVietnameseText(rawName);
    const baseNorm = normalizeVietnameseText(rawName.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' '));
    const idxFull = fullNorm.length >= 6 ? replyNorm.indexOf(fullNorm) : -1;
    const idxBase = baseNorm.length >= 6 ? replyNorm.indexOf(baseNorm) : -1;

    if (idxFull !== -1 || idxBase !== -1) {
      const pos = idxFull !== -1 && idxBase !== -1 ? Math.min(idxFull, idxBase) : Math.max(idxFull, idxBase);
      hits.push({ p, exact: 1, overlap: 1, pos });
      continue;
    }

    const sigWords = baseNorm
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 2 && !filler.has(w));
    if (sigWords.length < 3) continue;

    let matchedCount = 0;
    let earliestPos = Number.MAX_SAFE_INTEGER;
    for (const w of sigWords) {
      if (replyWords.has(w)) {
        matchedCount += 1;
        const idx = replyNorm.indexOf(w);
        if (idx !== -1 && idx < earliestPos) earliestPos = idx;
      }
    }

    const threshold = Math.max(3, Math.ceil(sigWords.length * 0.7));
    if (matchedCount >= threshold) {
      hits.push({
        p,
        exact: 0,
        overlap: matchedCount / sigWords.length,
        pos: earliestPos,
      });
    }
  }

  return hits
    .sort((a, b) => a.pos - b.pos || b.exact - a.exact || b.overlap - a.overlap)
    .slice(0, maxItems)
    .map(({ p }) => toSuggestedProductDTO(p));
}

export function matchSuggestedProducts(
  message,
  products = [],
  { maxItems = 3, defaultSpeciesCode = null } = {}
) {
  if (!message || !Array.isArray(products) || products.length === 0) return [];
  const normalized = normalizeVietnameseText(message);
  if (!normalized) return [];

  const tokens = normalized
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 2 && !PRODUCT_STOP_WORDS.has(tok));
  const detectedSpecies = detectSpeciesCodesFromMessage(message);
  const normalizedDefault = defaultSpeciesCode ? String(defaultSpeciesCode).trim().toUpperCase() : '';
  const speciesFilter =
    detectedSpecies.length > 0
      ? detectedSpecies
      : normalizedDefault
        ? [normalizedDefault]
        : [];

  const asksShopCatalog = /\b(cua hang|san pham|thuc an|do an|do dung|dinh duong|hat|pate|sua tam|phu kien|do choi|cat ve sinh|vong co|day dat|long|chuong|lot chuong|banh thuong|men vi sinh|dau ca|bat an|cao mong|co gi|mua gi)\b/.test(
    normalized
  );
  if (tokens.length === 0 && speciesFilter.length === 0 && !asksShopCatalog) {
    return [];
  }

  const scored = products
    .map((p) => {
      const targetCodesList = String(p.target_species_codes || '')
        .toUpperCase()
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const hasExplicitTargets = targetCodesList.length > 0 && !targetCodesList.includes('ALL');
      if (
        speciesFilter.length > 0 &&
        hasExplicitTargets &&
        !speciesFilter.some((sp) => targetCodesList.includes(sp))
      ) {
        return { p, score: 0 };
      }

      const titleNorm = normalizeVietnameseText(
        `${p.product_name} ${p.brand || ''} ${p.category_name || ''}`
      );
      const descNorm = normalizeVietnameseText(p.description || '');
      const titleWords = new Set(titleNorm.split(/[^a-z0-9]+/).filter(Boolean));
      const descWords = new Set(descNorm.split(/[^a-z0-9]+/).filter(Boolean));

      let wordHitScore = 0;
      for (const tok of tokens) {
        if (titleWords.has(tok)) {
          wordHitScore += tok.length >= 3 ? 5 : 3;
        } else if (tok.length >= 4 && descWords.has(tok)) {
          wordHitScore += 2;
        }
      }
      if (normalized.length >= 4 && titleNorm.includes(normalized)) {
        wordHitScore += 6;
      }

      if (wordHitScore === 0 && !asksShopCatalog) {
        return { p, score: 0 };
      }

      let score = wordHitScore;
      for (const sp of speciesFilter) {
        if (targetCodesList.includes(sp)) {
          score += targetCodesList.length === 1 ? 5 : 3;
        }
      }
      if (
        score === 0 &&
        asksShopCatalog &&
        (speciesFilter.length === 0 || speciesFilter.some((sp) => targetCodesList.includes(sp)))
      ) {
        score = 1;
      }
      return { p, score };
    })
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.p.stock_quantity ?? 0) - Number(a.p.stock_quantity ?? 0) ||
        a.p.product_id - b.p.product_id
    )
    .slice(0, maxItems);

  return scored.map(({ p }) => toSuggestedProductDTO(p));
}

export class AiPublicContextService {
  constructor(dataSource = AppDataSource, settingsService = settingsCacheService) {
    this.dataSource = dataSource;
    this.settingsService = settingsService;
  }

  invalidateCache() {
    cachedSnapshot = null;
    cacheExpiresAt = 0;
  }

  async getPublicContext({ forceRefresh = false } = {}) {
    const now = Date.now();
    if (!forceRefresh && cachedSnapshot && now < cacheExpiresAt) {
      return cachedSnapshot;
    }

    const fullSettings = await this.settingsService.getSystemSettings(this.dataSource, {
      forceRefresh,
    });
    const publicSettings = extractPublicSettings(fullSettings);

    let services = [];
    let products = [];

    if (this.dataSource?.isInitialized && typeof this.dataSource?.query === 'function') {
      try {
        const [serviceRows, productRows] = await Promise.all([
          this.dataSource.query(
            `SELECT s.service_id,
                    s.service_code,
                    s.service_name,
                    s.service_kind,
                    s.duration_minutes,
                    s.is_weight_based,
                    sc.category_name,
                    MIN(sp.price) AS min_price,
                    MAX(sp.price) AS max_price,
                    (SELECT STRING_AGG(
                        CONCAT(
                          ps.species_name,
                          N' ',
                          COALESCE(wt.tier_name, N'Mọi cân nặng'),
                          N': ',
                          CAST(CAST(ROUND(sp2.price, 0) AS BIGINT) AS NVARCHAR(20)),
                          N'đ'
                        ),
                        N'; '
                      ) WITHIN GROUP (ORDER BY sp2.species_id ASC, wt.sort_order ASC)
                     FROM dbo.service_prices sp2
                     INNER JOIN dbo.pet_species ps ON ps.species_id = sp2.species_id
                     LEFT JOIN dbo.weight_tiers wt ON wt.weight_tier_id = sp2.weight_tier_id
                     WHERE sp2.service_id = s.service_id AND sp2.is_active = 1) AS price_tiers_summary
             FROM dbo.services s
             INNER JOIN dbo.service_categories sc ON sc.service_category_id = s.service_category_id
             LEFT JOIN dbo.service_prices sp ON sp.service_id = s.service_id AND sp.is_active = 1
             WHERE s.is_active = 1
               AND sc.is_active = 1
             GROUP BY s.service_id, s.service_code, s.service_name, s.service_kind,
                      s.duration_minutes, s.is_weight_based, sc.category_name
             ORDER BY s.service_id ASC`
          ),
          this.dataSource.query(
            `SELECT TOP 100
                    p.product_id,
                    p.product_code,
                    p.product_name,
                    p.brand,
                    p.unit_name,
                    p.unit_price,
                    p.description,
                    p.stock_quantity,
                    p.target_species_codes,
                    pc.category_name
             FROM dbo.products p
             INNER JOIN dbo.product_categories pc ON pc.product_category_id = p.product_category_id
             WHERE p.is_hidden = 0
               AND p.stock_quantity > 0
               AND p.requires_prescription = 0
               AND pc.is_active = 1
             ORDER BY p.product_id ASC`
          ),
        ]);

        services = (Array.isArray(serviceRows) ? serviceRows : []).map((row) => ({
          service_id: Number(row.service_id),
          service_code: row.service_code,
          slug: getServiceSlug(row.service_code, row.service_name),
          service_name: row.service_name,
          service_kind: String(row.service_kind || 'CARE').toUpperCase(),
          duration_minutes: Number(row.duration_minutes || 30),
          is_weight_based: Boolean(row.is_weight_based),
          category_name: row.category_name || null,
          min_price: row.min_price !== null && row.min_price !== undefined ? Number(row.min_price) : null,
          max_price: row.max_price !== null && row.max_price !== undefined ? Number(row.max_price) : null,
          price_tiers_summary: row.price_tiers_summary || null,
        }));

        products = (Array.isArray(productRows) ? productRows : []).map((row) => ({
          product_id: Number(row.product_id),
          product_code: row.product_code || null,
          slug: slugify(row.product_name || row.product_code || String(row.product_id)),
          product_name: row.product_name,
          brand: row.brand || null,
          unit_name: row.unit_name || 'sp',
          unit_price: Number(row.unit_price || 0),
          description: row.description || null,
          stock_quantity: row.stock_quantity !== null && row.stock_quantity !== undefined ? Number(row.stock_quantity) : null,
          target_species_codes: row.target_species_codes || null,
          category_name: row.category_name || 'Sản phẩm',
        }));
      } catch (error) {
        logger.warn('AiPublicContextService fallback to settings-only context', {
          message: error.message,
        });
      }
    }

    const contextPrompt = buildPublicSystemContextPrompt({
      settings: publicSettings,
      services,
      products,
    });

    const snapshot = {
      settings: publicSettings,
      services,
      products,
      contextPrompt,
      fetchedAt: new Date(now).toISOString(),
    };

    cachedSnapshot = snapshot;
    cacheExpiresAt = now + PUBLIC_CONTEXT_TTL_MS;
    return snapshot;
  }

  matchServices(message, services, options) {
    return matchSuggestedServices(message, services, options);
  }

  matchServicesFromReply(reply, services, options) {
    return matchServicesMentionedInReply(reply, services, options);
  }

  matchProducts(message, products, options) {
    return matchSuggestedProducts(message, products, options);
  }

  matchProductsFromReply(reply, products, options) {
    return matchProductsMentionedInReply(reply, products, options);
  }
}

export function invalidateAiPublicContextCache() {
  cachedSnapshot = null;
  cacheExpiresAt = 0;
}

const defaultAiPublicContextService = new AiPublicContextService();
export { defaultAiPublicContextService };
export default defaultAiPublicContextService;

