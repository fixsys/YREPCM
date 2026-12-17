import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { PrismaClient } from '@prisma/client';
import { authenticateToken, AuthRequest } from '../middleware/authMiddleware';
import { checkRecordScope } from '../middleware/permissionMiddleware';

const router = express.Router();
const prisma = new PrismaClient();
const uploadMem = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

export type BudgetProductCategoryId =
  | 'sport_court'
  | 'ground_mount'
  | 'rooftop_canopy'
  | 'rooftop_flat'
  | 'agri_solar'
  | 'fish_outdoor'
  | 'fish_indoor';

export const PRODUCT_CATEGORY_LABELS: Record<BudgetProductCategoryId, string> = {
  sport_court: '1. 風雨球場',
  ground_mount: '2. 地面型 (含停車場/棚架)',
  rooftop_canopy: '3. 屋頂棚架型',
  rooftop_flat: '4. 屋頂平舖型',
  agri_solar: '5. 農電共生',
  fish_outdoor: '6-1. 漁電共生 (室外型)',
  fish_indoor: '6-2. 漁電共生 (室內型)',
};

const STD_CATEGORIES = [
  '壹、鋼構工程',
  '貳、浪板工程',
  '參、鋁擠支架及模組鋪設工程',
  '肆、土建工程',
  '伍、設備類',
  '陸、機電盤體工程',
  '柒、機電配管線工程',
  '捌、簽證及各類文件申請跑件',
  '玖、其他及假設工程',
  '拾、管理費',
] as const;

export const inferProductCategoryFromText = (raw?: string | null): BudgetProductCategoryId => {
  const s = String(raw || '').trim();
  if (!s) return 'rooftop_flat';
  if (
    s === 'sport_court' ||
    s === 'ground_mount' ||
    s === 'rooftop_canopy' ||
    s === 'rooftop_flat' ||
    s === 'agri_solar' ||
    s === 'fish_outdoor' ||
    s === 'fish_indoor'
  ) {
    return s;
  }
  if (/球場/.test(s)) return 'sport_court';
  if (/室內.*[漁魚]電|溫室養殖|室內養殖/.test(s)) return 'fish_indoor';
  if (/室外.*[漁魚]電|[漁魚]電/.test(s)) return 'fish_outdoor';
  if (/農電|溫網室|農業/.test(s)) return 'agri_solar';
  if (/屋頂棚架|挑高棚架/.test(s)) return 'rooftop_canopy';
  if (/地面|停車場|露營/.test(s)) return 'ground_mount';
  if (/平[舖鋪]|廠房|屋頂/.test(s)) return 'rooftop_flat';
  return 'rooftop_flat';
};

const mapRawSectionToStdCat = (title: string): string => {
  const t = String(title || '').trim();
  if (t.includes('浪板')) return '貳、浪板工程';
  if (/鋁擠|鋁支架|平[舖鋪]支架|支架及模組|模組工程/.test(t)) return '參、鋁擠支架及模組鋪設工程';
  if (/土建|土木|基礎|PC樁|基樁|養殖池/.test(t)) return '肆、土建工程';
  if (/鋼構|螺旋樁/.test(t)) return '壹、鋼構工程';
  if (t.includes('設備類')) return '伍、設備類';
  if (/盤體|管理室及電力室|電力、管理/.test(t)) return '陸、機電盤體工程';
  if (/配管線|機電工程|光電機電|機電\(AC|水電/.test(t)) return '柒、機電配管線工程';
  if (/簽證|跑件|出圖|文件申請/.test(t)) return '捌、簽證及各類文件申請跑件';
  if (/管理費|管銷/.test(t)) return '拾、管理費';
  return '玖、其他及假設工程';
};

let schemaReadyPromise: Promise<void> | null = null;

export const ensureBudgetReferenceSchema = async (): Promise<void> => {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BudgetReferenceCase" (
        "id" TEXT PRIMARY KEY,
        "product_category" TEXT NOT NULL,
        "site_name" TEXT NOT NULL,
        "owner" TEXT DEFAULT '',
        "location" TEXT DEFAULT '',
        "region" TEXT DEFAULT '本島',
        "capacity_kwp" DOUBLE PRECISION NOT NULL,
        "voltage_type" TEXT NOT NULL DEFAULT '低壓',
        "includes_equipment" BOOLEAN NOT NULL DEFAULT true,
        "total_cost_untaxed" DOUBLE PRECISION NOT NULL,
        "cost_per_kwp" DOUBLE PRECISION NOT NULL,
        "quotation_total_untaxed" DOUBLE PRECISION,
        "quote_per_kwp" DOUBLE PRECISION,
        "source_file" TEXT DEFAULT '',
        "notes" TEXT DEFAULT '',
        "is_builtin" BOOLEAN NOT NULL DEFAULT false,
        "categories" JSONB NOT NULL DEFAULT '[]'::jsonb,
        "created_by" TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "idx_budget_ref_product" ON "BudgetReferenceCase" ("product_category");`
    );

    // Seed built-in 56 historical cases from historicalBudgetsSeed.json
    const seedCandidates = [
      path.resolve(__dirname, '../data/historicalBudgetsSeed.json'),
      path.resolve(__dirname, '../../src/data/historicalBudgetsSeed.json'),
    ];
    const seedPath = seedCandidates.find(p => fs.existsSync(p));
    if (seedPath) {
      const rawList = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
      if (Array.isArray(rawList) && rawList.length > 0) {
        const existingCountRows = await prisma.$queryRawUnsafe<Array<{ cnt: number }>>(
          `SELECT COUNT(*)::int AS cnt FROM "BudgetReferenceCase" WHERE "is_builtin" = true;`
        );
        const existingBuiltinCount = existingCountRows[0]?.cnt || 0;
        if (existingBuiltinCount < rawList.length) {
          for (const c of rawList) {
            await prisma.$executeRawUnsafe(
              `
              INSERT INTO "BudgetReferenceCase" (
                "id", "product_category", "site_name", "owner", "location", "region",
                "capacity_kwp", "voltage_type", "includes_equipment",
                "total_cost_untaxed", "cost_per_kwp", "quotation_total_untaxed", "quote_per_kwp",
                "source_file", "notes", "is_builtin", "categories", "updated_at"
              ) VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9,
                $10, $11, $12, $13,
                $14, $15, true, $16::jsonb, NOW()
              )
              ON CONFLICT ("id") DO UPDATE SET
                "product_category" = EXCLUDED."product_category",
                "site_name" = EXCLUDED."site_name",
                "owner" = EXCLUDED."owner",
                "location" = EXCLUDED."location",
                "region" = EXCLUDED."region",
                "capacity_kwp" = EXCLUDED."capacity_kwp",
                "voltage_type" = EXCLUDED."voltage_type",
                "includes_equipment" = EXCLUDED."includes_equipment",
                "total_cost_untaxed" = EXCLUDED."total_cost_untaxed",
                "cost_per_kwp" = EXCLUDED."cost_per_kwp",
                "quotation_total_untaxed" = EXCLUDED."quotation_total_untaxed",
                "quote_per_kwp" = EXCLUDED."quote_per_kwp",
                "source_file" = EXCLUDED."source_file",
                "notes" = EXCLUDED."notes",
                "categories" = EXCLUDED."categories",
                "updated_at" = NOW();
              `,
              String(c.id),
              String(c.product_category),
              String(c.site_name),
              String(c.owner || ''),
              String(c.location || ''),
              String(c.region || '本島'),
              Number(c.capacity_kwp) || 0,
              String(c.voltage_type || '低壓'),
              Boolean(c.includes_equipment),
              Number(c.total_cost_untaxed) || 0,
              Number(c.cost_per_kwp) || 0,
              c.quotation_total_untaxed != null ? Number(c.quotation_total_untaxed) : null,
              c.quote_per_kwp != null ? Number(c.quote_per_kwp) : null,
              String(c.source_file || ''),
              String(c.notes || ''),
              JSON.stringify(c.categories || [])
            );
          }
        }
      }
    }
  })().catch(err => {
    console.error('ensureBudgetReferenceSchema failed:', err);
    schemaReadyPromise = null;
  });
  return schemaReadyPromise;
};

interface ReferenceCaseRow {
  id: string;
  product_category: BudgetProductCategoryId;
  site_name: string;
  owner: string;
  location: string;
  region: string;
  capacity_kwp: number;
  voltage_type: string;
  includes_equipment: boolean;
  total_cost_untaxed: number;
  cost_per_kwp: number;
  quotation_total_untaxed: number | null;
  quote_per_kwp: number | null;
  source_file: string;
  notes: string;
  is_builtin: boolean;
  categories: Array<{
    category: string;
    subtotal: number;
    per_kwp: number;
    items: Array<{
      name: string;
      unit: string;
      quantity: number;
      unit_price: number;
      amount: number;
      note?: string;
    }>;
  }>;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

const computeStatsForGroup = (list: ReferenceCaseRow[]) => {
  if (list.length === 0) {
    return {
      count: 0,
      avgCostPerKwp: 0,
      medianCostPerKwp: 0,
      minCostPerKwp: 0,
      maxCostPerKwp: 0,
      withEquipmentCount: 0,
      withEquipmentAvgPerKwp: 0,
      withoutEquipmentCount: 0,
      withoutEquipmentAvgPerKwp: 0,
      lowVoltageAvgPerKwp: 0,
      highVoltageAvgPerKwp: 0,
      categoryBenchmarks: {} as Record<string, number>,
    };
  }
  const sorted = [...list].map(c => Number(c.cost_per_kwp) || 0).sort((a, b) => a - b);
  const avg = Math.round(sorted.reduce((s, v) => s + v, 0) / sorted.length);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : Math.round(sorted[mid]);

  const withEq = list.filter(c => c.includes_equipment);
  const withoutEq = list.filter(c => !c.includes_equipment);
  const lowV = list.filter(c => c.voltage_type !== '高壓');
  const highV = list.filter(c => c.voltage_type === '高壓');

  const avgOf = (arr: ReferenceCaseRow[]) =>
    arr.length > 0 ? Math.round(arr.reduce((s, c) => s + (Number(c.cost_per_kwp) || 0), 0) / arr.length) : 0;

  const categoryBenchmarks: Record<string, number> = {};
  for (const catName of STD_CATEGORIES) {
    const nonZeroVals: number[] = [];
    for (const c of list) {
      const hit = (c.categories || []).find(x => x.category === catName);
      if (hit && hit.per_kwp > 0) nonZeroVals.push(Number(hit.per_kwp));
    }
    categoryBenchmarks[catName] =
      nonZeroVals.length > 0
        ? Math.round(nonZeroVals.reduce((s, v) => s + v, 0) / nonZeroVals.length)
        : 0;
  }

  return {
    count: list.length,
    avgCostPerKwp: avg,
    medianCostPerKwp: median,
    minCostPerKwp: Math.round(sorted[0]),
    maxCostPerKwp: Math.round(sorted[sorted.length - 1]),
    withEquipmentCount: withEq.length,
    withEquipmentAvgPerKwp: avgOf(withEq),
    withoutEquipmentCount: withoutEq.length,
    withoutEquipmentAvgPerKwp: avgOf(withoutEq),
    lowVoltageAvgPerKwp: avgOf(lowV),
    highVoltageAvgPerKwp: avgOf(highV),
    categoryBenchmarks,
  };
};

// 1. Get all historical budget reference cases & per-product benchmark statistics
router.get('/references', authenticateToken, async (_req: AuthRequest, res) => {
  try {
    await ensureBudgetReferenceSchema();
    const cases = await prisma.$queryRawUnsafe<ReferenceCaseRow[]>(`
      SELECT * FROM "BudgetReferenceCase"
      ORDER BY "is_builtin" ASC, "updated_at" DESC, "capacity_kwp" DESC;
    `);

    const allCats: BudgetProductCategoryId[] = [
      'sport_court',
      'ground_mount',
      'rooftop_canopy',
      'rooftop_flat',
      'agri_solar',
      'fish_outdoor',
      'fish_indoor',
    ];
    const statsByProduct: Record<string, ReturnType<typeof computeStatsForGroup>> = {
      ALL: computeStatsForGroup(cases),
      fish_all: computeStatsForGroup(
        cases.filter(c => c.product_category === 'fish_outdoor' || c.product_category === 'fish_indoor')
      ),
    };
    for (const cat of allCats) {
      statsByProduct[cat] = computeStatsForGroup(cases.filter(c => c.product_category === cat));
    }

    res.json({ cases, statsByProduct });
  } catch (error) {
    console.error('Failed to fetch budget reference cases:', error);
    res.status(500).json({ error: '讀取歷史預算參考庫失敗' });
  }
});

// 2. Import an Excel workbook (.xlsx) into BudgetReferenceCase under a chosen 6-product category
router.post(
  '/references/import-excel',
  authenticateToken,
  uploadMem.single('file'),
  async (req: AuthRequest, res) => {
    try {
      await ensureBudgetReferenceSchema();
      if (!req.file) return res.status(400).json({ error: '請上傳 Excel 預算書檔案 (.xlsx)' });

      const originalFileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      const productCategory = inferProductCategoryFromText(req.body.productCategory);
      const voltageType = req.body.voltageType === '高壓' ? '高壓' : '低壓';
      const includesEquipment = req.body.includesEquipment !== 'false' && req.body.includesEquipment !== false;
      const region = String(req.body.region || '本島').trim();
      const customNotes = String(req.body.notes || '').trim();

      const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
      const targetSheetName =
        wb.SheetNames.find(n => n.includes('工程預算書') || n.includes('預算書') || n.includes('總表')) ||
        wb.SheetNames[0];
      const ws = wb.Sheets[targetSheetName];
      const rows = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });

      const toNum = (v: any): number | null => {
        if (v === null || v === undefined || v === '') return null;
        if (typeof v === 'number') return Number.isFinite(v) ? v : null;
        const s = String(v).replace(/[,$\sNT元]/g, '').trim();
        if (!s || s === '-') return null;
        const n = Number(s);
        return Number.isFinite(n) ? n : null;
      };

      let kwp = Number(req.body.capacityKwp) || 0;
      let siteName = String(req.body.siteName || '').trim();
      let owner = String(req.body.owner || '').trim();
      let location = '';
      let colName = 1,
        colUnit = 2,
        colQty = 3,
        colPrice = 4,
        colTotal = 5,
        colNote = 6;

      for (const r of rows.slice(0, 12)) {
        const cells = r.slice(0, 12).map((c: any) => String(c || '').trim());
        cells.forEach((c: string, i: number) => {
          if (c.includes('業主') && cells[i + 1] && !owner) owner = cells[i + 1];
          if (c.includes('工程名稱') && cells[i + 1] && !siteName) siteName = cells[i + 1];
          if ((c.includes('工程地點') || c.includes('設置地點')) && cells[i + 1] && !location) {
            location = cells[i + 1];
          }
          if (c.includes('設置容量') && !kwp) {
            for (let k = i + 1; k < Math.min(i + 4, r.length); k++) {
              const n = toNum(r[k]);
              if (n && n > 1) {
                kwp = n;
                break;
              }
            }
          }
          const ns = c.replace(/\s+/g, '');
          if (ns === '內容及說明' || ns === '工程項目') colName = i;
          else if (ns === '單位') colUnit = i;
          else if (ns === '數量') colQty = i;
          else if (ns === '單價') colPrice = i;
          else if (ns === '總價' || ns === '複價' || ns === '金額') colTotal = i;
          else if (ns === '備註') colNote = i;
        });
      }

      if (!siteName) siteName = path.basename(originalFileName, path.extname(originalFileName));

      const catMap: Record<string, { subtotal: number; items: any[] }> = {};
      STD_CATEGORIES.forEach(c => (catMap[c] = { subtotal: 0, items: [] }));
      let curCat = '壹、鋼構工程';
      let untaxedTotal = 0;
      const secMarkers = new Set([
        '壹', '貳', '參', '肆', '伍', '陸', '柒', '捌', '玖', '拾', '拾壹',
        '一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
      ]);

      for (const r of rows.slice(4)) {
        if (!Array.isArray(r)) continue;
        const nameVal = String(r[colName] || '').replace(/\s+/g, ' ').trim();
        const leftJoined = r
          .slice(0, colName + 2)
          .map((x: any) => String(x || '').trim())
          .join(' ');
        if (leftJoined.includes('總計(未稅)') || leftJoined.includes('總 計(未稅)')) {
          for (const cell of r.slice(colName)) {
            const n = toNum(cell);
            if (n && n > 10000) {
              untaxedTotal = n;
              break;
            }
          }
          continue;
        }
        if (/總計\(含稅\)|總價\/[kK][wW]|以上 總計|總計/.test(leftJoined) && !leftJoined.includes('小計')) {
          continue;
        }
        const leftTokens = r
          .slice(0, colName)
          .map((x: any) => String(x || '').trim().replace(/[、.]/g, ''));
        if (leftTokens.some((t: string) => secMarkers.has(t)) && nameVal && !nameVal.includes('小計')) {
          curCat = mapRawSectionToStdCat(nameVal);
          continue;
        }
        if (nameVal === '小計' || leftTokens.includes('小計')) {
          const subN = toNum(r[colTotal]);
          if (subN && subN > 0 && catMap[curCat].subtotal === 0) {
            catMap[curCat].subtotal = Math.round(subN);
          }
          continue;
        }
        if (!nameVal || nameVal.replace(/\s+/g, '') === '內容及說明') continue;

        const qty = toNum(r[colQty]);
        const price = toNum(r[colPrice]);
        let tot = toNum(r[colTotal]);
        if (tot === null && qty !== null && price !== null) tot = qty * price;
        if ((tot && tot > 0) || (price && price > 0)) {
          const amt = Math.round(tot || 0);
          catMap[curCat].items.push({
            name: nameVal,
            unit: String(r[colUnit] || '式').trim() || '式',
            quantity: qty ?? 1,
            unit_price: price ?? amt,
            amount: amt,
            note: String(r[colNote] || '').trim().slice(0, 80),
          });
        }
      }

      let sumCats = 0;
      for (const c of STD_CATEGORIES) {
        const s = catMap[c].items.reduce((acc, it) => acc + (Number(it.amount) || 0), 0);
        if (s > 0) catMap[c].subtotal = Math.round(s);
        sumCats += catMap[c].subtotal;
      }
      if (untaxedTotal <= 0) untaxedTotal = sumCats;
      if (kwp <= 0) {
        const mKw = originalFileName.match(/([0-9]+(?:\.[0-9]+)?)\s*kw/i);
        if (mKw) kwp = Number(mKw[1]);
      }
      if (kwp <= 0 || untaxedTotal <= 0) {
        return res.status(400).json({
          error: '無法從 Excel 自動辨識設置容量 (kWp) 或未稅總金額，請於上傳表單手動填寫設置容量 (kWp)。',
        });
      }

      const categoriesArr = STD_CATEGORIES.map(c => ({
        category: c,
        subtotal: catMap[c].subtotal,
        per_kwp: Math.round(catMap[c].subtotal / kwp),
        items: catMap[c].items,
      }));

      const newId = `ref_upload_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const costPerKwp = Math.round(untaxedTotal / kwp);

      await prisma.$executeRawUnsafe(
        `
        INSERT INTO "BudgetReferenceCase" (
          "id", "product_category", "site_name", "owner", "location", "region",
          "capacity_kwp", "voltage_type", "includes_equipment",
          "total_cost_untaxed", "cost_per_kwp", "source_file", "notes",
          "is_builtin", "categories", "created_by", "updated_at"
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9,
          $10, $11, $12, $13,
          false, $14::jsonb, $15, NOW()
        );
        `,
        newId,
        productCategory,
        siteName,
        owner,
        location || region,
        region,
        kwp,
        voltageType,
        includesEquipment,
        untaxedTotal,
        costPerKwp,
        originalFileName,
        customNotes || `由使用者匯入 Excel (${targetSheetName})`,
        JSON.stringify(categoriesArr),
        req.user?.id || null
      );

      res.json({
        message: '已成功解析並存入歷史預算參考庫',
        id: newId,
        siteName,
        capacityKwp: kwp,
        totalCostUntaxed: untaxedTotal,
        costPerKwp,
      });
    } catch (error) {
      console.error('Import historical budget Excel error:', error);
      res.status(500).json({ error: '解析並匯入歷史預算 Excel 失敗' });
    }
  }
);

// 3. Delete a historical reference case
router.delete('/references/:refId', authenticateToken, async (req: AuthRequest, res) => {
  try {
    await ensureBudgetReferenceSchema();
    const refId = req.params.refId as string;
    const rows = await prisma.$queryRawUnsafe<ReferenceCaseRow[]>(
      `SELECT * FROM "BudgetReferenceCase" WHERE "id" = $1 LIMIT 1;`,
      refId
    );
    const target = rows[0];
    if (!target) return res.status(404).json({ error: '找不到此歷史參考案件' });
    if (target.is_builtin && (req.user?.level || 0) < 100) {
      return res.status(403).json({ error: '系統內建歷史實績基準僅限系統管理員可移除' });
    }
    if (!target.is_builtin && !checkRecordScope(req, res, [target.created_by], '刪除')) return;

    await prisma.$executeRawUnsafe(`DELETE FROM "BudgetReferenceCase" WHERE "id" = $1;`, refId);
    res.json({ message: '已移除該筆歷史參考資料' });
  } catch (error) {
    console.error('Delete reference case error:', error);
    res.status(500).json({ error: '刪除歷史參考案件失敗' });
  }
});

// 4. Get all budget requirement tickets (with normalized 6-product category metadata)
router.get('/', authenticateToken, async (req: AuthRequest, res) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    await ensureBudgetReferenceSchema();

    const requirements = await prisma.requirementTicket.findMany({
      include: {
        lead: {
          include: {
            assignee: { select: { id: true, name: true } },
            creator: { select: { id: true, name: true } },
          },
        },
        budgetBook: {
          include: { quotation: true },
        },
      },
      orderBy: { updated_at: 'desc' },
    });

    const enriched = requirements.map(t => {
      const analysisData = (t.budgetBook?.analysis_data as any) || {};
      const productCategory: BudgetProductCategoryId =
        analysisData.productCategory ||
        inferProductCategoryFromText(t.contract_type || t.lead?.site_name || t.lead?.name);
      return {
        ...t,
        productCategory,
        productCategoryLabel: PRODUCT_CATEGORY_LABELS[productCategory] || PRODUCT_CATEGORY_LABELS.rooftop_flat,
      };
    });

    res.json(enriched);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch budget tickets' });
  }
});

// 5. Create a new standalone budget book directly from /budget (classified by 6 solar products!)
router.post('/create', authenticateToken, async (req: AuthRequest, res) => {
  try {
    if (!req.user) return res.status(401).json({ error: '未授權' });
    const {
      siteName,
      ownerCompany,
      location,
      productCategory,
      capacityKwp,
      voltageType = '低壓',
      includesEquipment = true,
      isIsland = false,
      moduleModel = 'VSUN600N-144BMH (600W)',
      moduleWatt = 600,
      notes = '',
      initialBudgetItems = [],
      initialQuotationItems = [],
      initialAnalysisData = {},
    } = req.body;

    const cleanSite = String(siteName || '').trim();
    const kwp = Number(capacityKwp) || 0;
    if (!cleanSite) return res.status(400).json({ error: '請輸入案場／預算書名稱' });
    if (kwp <= 0) return res.status(400).json({ error: '請輸入有效的設置容量 (kWp > 0)' });

    const normProduct = inferProductCategoryFromText(productCategory);
    const productLabel = PRODUCT_CATEGORY_LABELS[normProduct];
    const modCount = moduleWatt > 0 ? Math.ceil((kwp * 1000) / Number(moduleWatt)) : null;

    const calcTotal = (cats: any[]) =>
      Array.isArray(cats)
        ? cats.reduce(
            (acc, cat) =>
              acc +
              (Array.isArray(cat.items)
                ? cat.items.reduce(
                    (s: number, it: any) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
                    0
                  )
                : 0),
            0
          )
        : 0;

    const budgetTotal = calcTotal(initialBudgetItems);
    const quoteTotal = calcTotal(initialQuotationItems);

    const created = await prisma.$transaction(async tx => {
      const lead = await tx.lead.create({
        data: {
          name: String(ownerCompany || cleanSite).trim(),
          company: String(ownerCompany || '').trim() || null,
          site_name: cleanSite,
          source: 'A',
          status: 'REQUIREMENT',
          assignee_id: req.user!.id,
          created_by: req.user!.id,
        },
      });

      const ticket = await tx.requirementTicket.create({
        data: {
          lead_id: lead.id,
          design_status: '待安排',
          budget_status: '分析中',
          budget_assignee_names: req.user!.account,
          contract_type: productLabel,
          grid_connection_type: voltageType,
          module_model: moduleModel,
          module_count: modCount,
          installation_capacity: kwp,
          other_notes: [location ? `工程地點：${location}` : '', notes].filter(Boolean).join('\n'),
          created_by: req.user!.id,
        },
      });

      const mergedAnalysis = {
        developmentFeeUnitPrice: 1000,
        riskEvalRatePct: 2,
        incomeTaxRatePct: 2,
        insuranceRatePct: 0.8,
        warrantyRatePct: 1,
        overheadRatePct: 5,
        overheadFixedPerKwp: 0,
        overheadMode: 'percent',
        designIntegrationRatePct: 1,
        miscRatePct: 2,
        ...initialAnalysisData,
        productCategory: normProduct,
        voltageType,
        includesEquipment: Boolean(includesEquipment),
        isIsland: Boolean(isIsland),
        location: String(location || '').trim(),
        isStandaloneBudget: true,
      };

      const bb = await tx.budgetBook.create({
        data: {
          requirement_ticket_id: ticket.id,
          items: initialBudgetItems,
          total_amount: budgetTotal,
          notes,
          analysis_data: mergedAnalysis,
        },
      });

      if (Array.isArray(initialQuotationItems) && initialQuotationItems.length > 0) {
        await tx.quotation.create({
          data: {
            budget_id: bb.id,
            items: initialQuotationItems,
            total_price: quoteTotal,
            notes: '',
          },
        });
      }

      return ticket;
    });

    res.status(201).json({ message: '已建立新預算書', id: created.id });
  } catch (error) {
    console.error('Create standalone budget error:', error);
    res.status(500).json({ error: '建立新預算書失敗' });
  }
});

// 6. Update budget ticket product category & basic parameters
router.put('/:id/meta', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const existing = await prisma.requirementTicket.findUnique({
      where: { id },
      include: { lead: true, budgetBook: true },
    });
    if (!existing) return res.status(404).json({ error: '找不到此預算案件' });
    if (!checkRecordScope(req, res, [existing.created_by, existing.lead?.created_by], '修改')) return;

    const {
      siteName,
      ownerCompany,
      productCategory,
      capacityKwp,
      voltageType,
      includesEquipment,
      isIsland,
    } = req.body;

    const normProduct = productCategory
      ? inferProductCategoryFromText(productCategory)
      : inferProductCategoryFromText((existing.budgetBook?.analysis_data as any)?.productCategory || existing.contract_type);

    await prisma.$transaction(async tx => {
      if (siteName !== undefined || ownerCompany !== undefined) {
        await tx.lead.update({
          where: { id: existing.lead_id },
          data: {
            ...(siteName !== undefined ? { site_name: String(siteName).trim() } : {}),
            ...(ownerCompany !== undefined ? { company: String(ownerCompany).trim() } : {}),
          },
        });
      }

      await tx.requirementTicket.update({
        where: { id },
        data: {
          contract_type: PRODUCT_CATEGORY_LABELS[normProduct],
          ...(capacityKwp !== undefined && Number(capacityKwp) > 0
            ? { installation_capacity: Number(capacityKwp) }
            : {}),
          ...(voltageType !== undefined ? { grid_connection_type: String(voltageType) } : {}),
        },
      });

      const prevAnalysis = ((existing.budgetBook?.analysis_data as any) || {}) as Record<string, any>;
      const nextAnalysis = {
        ...prevAnalysis,
        productCategory: normProduct,
        ...(voltageType !== undefined ? { voltageType } : {}),
        ...(includesEquipment !== undefined ? { includesEquipment: Boolean(includesEquipment) } : {}),
        ...(isIsland !== undefined ? { isIsland: Boolean(isIsland) } : {}),
      };

      await tx.budgetBook.upsert({
        where: { requirement_ticket_id: id },
        update: { analysis_data: nextAnalysis },
        create: { requirement_ticket_id: id, analysis_data: nextAnalysis },
      });
    });

    res.json({ message: '已更新預算案件產品分類與基本參數', productCategory: normProduct });
  } catch (error) {
    console.error('Update budget meta error:', error);
    res.status(500).json({ error: '更新案件參數失敗' });
  }
});

// 7. Save current BudgetBook into BudgetReferenceCase historical reference DB!
router.post('/:id/save-as-reference', authenticateToken, async (req: AuthRequest, res) => {
  try {
    await ensureBudgetReferenceSchema();
    const id = req.params.id as string;
    const ticket = await prisma.requirementTicket.findUnique({
      where: { id },
      include: {
        lead: true,
        budgetBook: { include: { quotation: true } },
      },
    });
    if (!ticket || !ticket.budgetBook) {
      return res.status(404).json({ error: '請先儲存預算書內容後再存入歷史參考庫' });
    }

    const analysisData = ((ticket.budgetBook.analysis_data as any) || {}) as Record<string, any>;
    const productCategory: BudgetProductCategoryId = inferProductCategoryFromText(
      req.body.productCategory || analysisData.productCategory || ticket.contract_type
    );
    const kwp = Number(req.body.capacityKwp || ticket.installation_capacity) || 0;
    if (kwp <= 0) return res.status(400).json({ error: '設置容量 (kWp) 必須大於 0 才能計算每 kWp 參考基準' });

    const rawCats = Array.isArray(ticket.budgetBook.items) ? (ticket.budgetBook.items as any[]) : [];
    const catMap: Record<string, { subtotal: number; items: any[] }> = {};
    STD_CATEGORIES.forEach(c => (catMap[c] = { subtotal: 0, items: [] }));

    let totalUntaxed = 0;
    for (const cat of rawCats) {
      const targetStd = STD_CATEGORIES.includes(cat.category)
        ? cat.category
        : mapRawSectionToStdCat(cat.category);
      for (const it of cat.items || []) {
        const q = Number(it.quantity) || 0;
        const p = Number(it.unit_price) || 0;
        const amt = Math.round(q * p);
        if (amt > 0 || p > 0) {
          catMap[targetStd].items.push({
            name: String(it.name || '').trim() || '未命名工項',
            unit: String(it.unit || '式').trim(),
            quantity: q,
            unit_price: p,
            amount: amt,
            note: String(it.note || '').trim(),
          });
          catMap[targetStd].subtotal += amt;
          totalUntaxed += amt;
        }
      }
    }

    if (totalUntaxed <= 0) {
      return res.status(400).json({ error: '目前預算書總金額為 0，請先填寫工項數量與單價後再存入參考庫' });
    }

    const quoteRawCats = Array.isArray(ticket.budgetBook.quotation?.items)
      ? (ticket.budgetBook.quotation?.items as any[])
      : [];
    const quoteTotal = quoteRawCats.reduce(
      (acc, c) =>
        acc +
        (c.items || []).reduce(
          (s: number, it: any) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
          0
        ),
      0
    );

    const siteName =
      String(req.body.siteName || '').trim() ||
      [ticket.lead?.company, ticket.lead?.site_name || ticket.lead?.name].filter(Boolean).join(' - ') ||
      '未命名預算案';
    const voltageType = String(
      req.body.voltageType || analysisData.voltageType || ticket.grid_connection_type || '低壓'
    ).includes('高壓')
      ? '高壓'
      : '低壓';
    const includesEquipment =
      req.body.includesEquipment !== undefined
        ? Boolean(req.body.includesEquipment)
        : analysisData.includesEquipment !== undefined
        ? Boolean(analysisData.includesEquipment)
        : catMap['伍、設備類'].subtotal > 0;
    const region = analysisData.isIsland ? '離島' : '本島';
    const refId = `ref_ticket_${id}`;
    const costPerKwp = Math.round(totalUntaxed / kwp);
    const quotePerKwp = quoteTotal > 0 ? Math.round(quoteTotal / kwp) : null;

    const categoriesArr = STD_CATEGORIES.map(c => ({
      category: c,
      subtotal: Math.round(catMap[c].subtotal),
      per_kwp: Math.round(catMap[c].subtotal / kwp),
      items: catMap[c].items,
    }));

    await prisma.$executeRawUnsafe(
      `
      INSERT INTO "BudgetReferenceCase" (
        "id", "product_category", "site_name", "owner", "location", "region",
        "capacity_kwp", "voltage_type", "includes_equipment",
        "total_cost_untaxed", "cost_per_kwp", "quotation_total_untaxed", "quote_per_kwp",
        "source_file", "notes", "is_builtin", "categories", "created_by", "updated_at"
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9,
        $10, $11, $12, $13,
        $14, $15, false, $16::jsonb, $17, NOW()
      )
      ON CONFLICT ("id") DO UPDATE SET
        "product_category" = EXCLUDED."product_category",
        "site_name" = EXCLUDED."site_name",
        "owner" = EXCLUDED."owner",
        "location" = EXCLUDED."location",
        "region" = EXCLUDED."region",
        "capacity_kwp" = EXCLUDED."capacity_kwp",
        "voltage_type" = EXCLUDED."voltage_type",
        "includes_equipment" = EXCLUDED."includes_equipment",
        "total_cost_untaxed" = EXCLUDED."total_cost_untaxed",
        "cost_per_kwp" = EXCLUDED."cost_per_kwp",
        "quotation_total_untaxed" = EXCLUDED."quotation_total_untaxed",
        "quote_per_kwp" = EXCLUDED."quote_per_kwp",
        "notes" = EXCLUDED."notes",
        "categories" = EXCLUDED."categories",
        "updated_at" = NOW();
      `,
      refId,
      productCategory,
      siteName,
      ticket.lead?.company || ticket.lead?.name || '',
      analysisData.location || region,
      region,
      kwp,
      voltageType,
      includesEquipment,
      Math.round(totalUntaxed),
      costPerKwp,
      quoteTotal > 0 ? Math.round(quoteTotal) : null,
      quotePerKwp,
      '系統預算分析模組歸檔',
      String(req.body.notes || ticket.budgetBook.notes || '').trim(),
      JSON.stringify(categoriesArr),
      req.user?.id || null
    );

    res.json({
      message: `已將「${siteName}」保存至【${PRODUCT_CATEGORY_LABELS[productCategory]}】歷史參考庫（$${costPerKwp.toLocaleString()}/kWp）`,
      refId,
      costPerKwp,
    });
  } catch (error) {
    console.error('Save budget as reference error:', error);
    res.status(500).json({ error: '保存至歷史參考庫失敗' });
  }
});

// 8. Export 3-sheet v6 Excel workbook (成本分析表 + 報價單 + 工程預算書)
router.get('/:id/export-excel', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const ticket = await prisma.requirementTicket.findUnique({
      where: { id },
      include: {
        lead: { include: { assignee: { select: { name: true } } } },
        budgetBook: { include: { quotation: true } },
      },
    });
    if (!ticket) return res.status(404).json({ error: '找不到此預算案件' });

    const kwp = Number(ticket.installation_capacity) || 1;
    const analysis = ((ticket.budgetBook?.analysis_data as any) || {}) as Record<string, any>;
    const prodCat = inferProductCategoryFromText(analysis.productCategory || ticket.contract_type);
    const prodLabel = PRODUCT_CATEGORY_LABELS[prodCat];
    const siteTitle =
      [ticket.lead?.company, ticket.lead?.site_name || ticket.lead?.name].filter(Boolean).join(' - ') ||
      '工程預算案';

    const budgetCats: any[] = Array.isArray(ticket.budgetBook?.items) ? (ticket.budgetBook!.items as any[]) : [];
    const quoteCats: any[] = Array.isArray(ticket.budgetBook?.quotation?.items)
      ? (ticket.budgetBook!.quotation!.items as any[])
      : [];

    const sumCat = (cats: any[], idx: number) =>
      (cats[idx]?.items || []).reduce(
        (s: number, it: any) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
        0
      );

    const incomeA = quoteCats.reduce(
      (acc, c) =>
        acc +
        (c.items || []).reduce(
          (s: number, it: any) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
          0
        ),
      0
    );

    const cat1to9Sum = budgetCats
      .slice(0, 9)
      .reduce(
        (acc, c) =>
          acc +
          (c.items || []).reduce(
            (s: number, it: any) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
            0
          ),
        0
      );

    const mgtItems = budgetCats[9]?.items || [];
    const findMgt = (kwStr: string) => {
      const hit = mgtItems.find((i: any) => String(i.name || '').includes(kwStr));
      return hit ? (Number(hit.quantity) || 0) * (Number(hit.unit_price) || 0) : 0;
    };
    const devFeePerKw = Number(analysis.developmentFeeUnitPrice ?? 1000);
    const devFee = kwp * devFeePerKw;
    const miscFee = findMgt('雜項');
    const insFee = findMgt('工程保險');
    const operatingCostB = cat1to9Sum + devFee + miscFee + insFee;
    const grossProfitF = incomeA - operatingCostB;

    const designFee = findMgt('技術整合');
    const warrantyFee = findMgt('工程保固');
    const overheadFee = findMgt('內部管銷');
    const riskRate = Number(analysis.riskEvalRatePct ?? 2) / 100;
    const taxRate = Number(analysis.incomeTaxRatePct ?? 2) / 100;
    const riskFee = incomeA * riskRate;
    const operatingExpG = designFee + warrantyFee + overheadFee + riskFee;
    const operatingNetH = grossProfitF - operatingExpG;
    const incomeTaxI = incomeA * taxRate;
    const netProfitJ = operatingNetH - incomeTaxI;

    const wb = new ExcelJS.Workbook();
    wb.creator = '元融專案管理與預算分析系統 (v6)';

    const borderThin: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };

    // ---------------- Sheet 1: 成本分析表 ----------------
    const ws1 = wb.addWorksheet('成本分析表');
    ws1.mergeCells('A1:D1');
    ws1.getCell('A1').value = `元融科技有限公司 — 專案成本分析表 (v6) ｜ ${siteTitle}`;
    ws1.getCell('A1').font = { name: 'Microsoft JhengHei', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    ws1.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF195670' } };
    ws1.getRow(1).height = 28;

    ws1.addRow([
      `產品分類：${prodLabel}`,
      `建置容量：${kwp} kWp`,
      `併網壓強：${analysis.voltageType || ticket.grid_connection_type || '低壓'}`,
      `負責業務：${ticket.lead?.assignee?.name || '-'}`,
    ]).font = { name: 'Microsoft JhengHei', size: 10, bold: true };

    const h1 = ws1.addRow(['財務分析分項', '金額 (未稅 NT$)', '每 kWp 單價', '佔收入 %']);
    h1.eachCell(c => {
      c.font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B88B3' } };
      c.border = borderThin;
    });

    const addAnalysisRow = (label: string, val: number, bgArgb?: string, bold = false) => {
      const pct = incomeA > 0 ? `${((val / incomeA) * 100).toFixed(2)}%` : '0.00%';
      const r = ws1.addRow([label, Math.round(val), Math.round(val / kwp), pct]);
      r.getCell(2).numFmt = '#,##0';
      r.getCell(3).numFmt = '#,##0';
      r.eachCell((c, col) => {
        c.font = { name: 'Microsoft JhengHei', size: 10, bold };
        if (col >= 2) c.alignment = { horizontal: 'right' };
        if (bgArgb) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
        c.border = borderThin;
      });
    };

    addAnalysisRow('(A) 預估收入 (客戶報價未稅總額)', incomeA, 'FFECFDF5', true);
    for (let i = 0; i < 9; i++) {
      addAnalysisRow(`  ├ ${budgetCats[i]?.category || STD_CATEGORIES[i]}`, sumCat(budgetCats, i));
    }
    addAnalysisRow(`  ├ 開發費 ($${devFeePerKw}/kWp)`, devFee);
    addAnalysisRow('  ├ 雜項費用 (2%)', miscFee);
    addAnalysisRow('  └ 工程保險', insFee);
    addAnalysisRow('(B) 營業成本總計', operatingCostB, 'FFFFF7ED', true);
    addAnalysisRow('(F) 營業毛利 = (A) - (B)', grossProfitF, 'FFEFF6FF', true);
    addAnalysisRow('  ├ 工程設計技術整合費 (1%)', designFee);
    addAnalysisRow('  ├ 工程保固 (1%)', warrantyFee);
    addAnalysisRow('  ├ 內部管銷 (5%)', overheadFee);
    addAnalysisRow(`  └ 風險評估費 (${(riskRate * 100).toFixed(1)}%)`, riskFee);
    addAnalysisRow('(G) 營業費用總計', operatingExpG, 'FFFFF7ED', true);
    addAnalysisRow('(H) 營業淨利 = (F) - (G)', operatingNetH, 'FFEFF6FF', true);
    addAnalysisRow(`(I) 營所稅 (${(taxRate * 100).toFixed(1)}%)`, incomeTaxI);
    addAnalysisRow('(J) 稅後淨利 = (H) - (I)', netProfitJ, 'FFEEF2FF', true);
    ws1.columns = [{ width: 38 }, { width: 20 }, { width: 16 }, { width: 14 }];

    // ---------------- Sheet 2: 報價單 ----------------
    const ws2 = wb.addWorksheet('報價單');
    ws2.mergeCells('A1:F1');
    ws2.getCell('A1').value = `元融科技有限公司 — 工程報價單 ｜ ${siteTitle} (${kwp} kWp)`;
    ws2.getCell('A1').font = { name: 'Microsoft JhengHei', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    ws2.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF195670' } };
    ws2.getRow(1).height = 28;

    const h2 = ws2.addRow(['項次', '工程項目', '單位', '數量', '單價', '複價']);
    h2.eachCell(c => {
      c.font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
      c.border = borderThin;
    });

    quoteCats.forEach(cat => {
      const catSum = (cat.items || []).reduce(
        (s: number, it: any) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
        0
      );
      const secRow = ws2.addRow(['', cat.category, '', '', '', Math.round(catSum)]);
      secRow.getCell(6).numFmt = '#,##0';
      secRow.eachCell(c => {
        c.font = { name: 'Microsoft JhengHei', size: 10, bold: true };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        c.border = borderThin;
      });
      (cat.items || []).forEach((it: any, idx: number) => {
        const q = Number(it.quantity) || 0;
        const p = Number(it.unit_price) || 0;
        const r = ws2.addRow([idx + 1, it.name, it.unit, q, Math.round(p), Math.round(q * p)]);
        r.getCell(5).numFmt = '#,##0';
        r.getCell(6).numFmt = '#,##0';
        r.eachCell(c => {
          c.font = { name: 'Microsoft JhengHei', size: 10 };
          c.border = borderThin;
        });
      });
    });
    const tax5 = Math.round(incomeA * 0.05);
    [
      ['', '總計 (未稅)', 'kWp', kwp, Math.round(incomeA / kwp), Math.round(incomeA)],
      ['', '營業稅 (5%)', '', '', '', tax5],
      ['', '總計 (含稅)', '', '', '', Math.round(incomeA) + tax5],
    ].forEach(arr => {
      const r = ws2.addRow(arr);
      r.getCell(6).numFmt = '#,##0';
      r.eachCell(c => {
        c.font = { name: 'Microsoft JhengHei', size: 10, bold: true };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
        c.border = borderThin;
      });
    });
    ws2.columns = [{ width: 8 }, { width: 36 }, { width: 10 }, { width: 12 }, { width: 15 }, { width: 18 }];

    // ---------------- Sheet 3: 工程預算書 ----------------
    const ws3 = wb.addWorksheet('工程預算書');
    ws3.mergeCells('A1:G1');
    ws3.getCell('A1').value = `元融科技有限公司 — 工程預算書 ｜ ${siteTitle} (${prodLabel} · ${kwp} kWp)`;
    ws3.getCell('A1').font = { name: 'Microsoft JhengHei', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    ws3.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF195670' } };
    ws3.getRow(1).height = 28;

    const h3 = ws3.addRow(['採購項次', '內容及說明', '單位', '數量', '單價', '總價', '每kWp / 備註']);
    h3.eachCell(c => {
      c.font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B88B3' } };
      c.border = borderThin;
    });

    let seqCode = 1;
    let totalBudgetUntaxed = 0;
    budgetCats.forEach(cat => {
      const catSum = (cat.items || []).reduce(
        (s: number, it: any) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
        0
      );
      totalBudgetUntaxed += catSum;
      const sr = ws3.addRow([
        String(seqCode++).padStart(3, '0'),
        cat.category,
        '',
        '',
        '小計',
        Math.round(catSum),
        `$${Math.round(catSum / kwp).toLocaleString()}/kWp`,
      ]);
      sr.getCell(6).numFmt = '#,##0';
      sr.eachCell(c => {
        c.font = { name: 'Microsoft JhengHei', size: 10, bold: true };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        c.border = borderThin;
      });
      (cat.items || []).forEach((it: any) => {
        const q = Number(it.quantity) || 0;
        const p = Number(it.unit_price) || 0;
        const r = ws3.addRow([
          String(seqCode++).padStart(3, '0'),
          it.name,
          it.unit,
          q,
          p,
          Math.round(q * p),
          it.note || '',
        ]);
        r.getCell(5).numFmt = '#,##0.##';
        r.getCell(6).numFmt = '#,##0';
        r.eachCell(c => {
          c.font = { name: 'Microsoft JhengHei', size: 10 };
          c.border = borderThin;
        });
      });
    });

    [
      ['', '預算總計 (未稅)', '', '', '', Math.round(totalBudgetUntaxed), ''],
      ['', '每 kWp 預算成本', 'kWp', kwp, '', Math.round(totalBudgetUntaxed / kwp), 'NT$/kWp'],
      ['', '預算總計 (含稅 5%)', '', '', '', Math.round(totalBudgetUntaxed * 1.05), ''],
    ].forEach(arr => {
      const r = ws3.addRow(arr);
      r.getCell(6).numFmt = '#,##0';
      r.eachCell(c => {
        c.font = { name: 'Microsoft JhengHei', size: 10, bold: true };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
        c.border = borderThin;
      });
    });
    ws3.columns = [
      { width: 10 },
      { width: 38 },
      { width: 10 },
      { width: 12 },
      { width: 15 },
      { width: 18 },
      { width: 22 },
    ];

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const dlName = encodeURIComponent(`${siteTitle}_工程預算與成本分析總表_v6.xlsx`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Length', buf.length);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${dlName}`);
    res.send(buf);
  } catch (error) {
    console.error('Export budget v6 excel error:', error);
    res.status(500).json({ error: '匯出預算書 Excel 失敗' });
  }
});

// 9. Delete a standalone budget ticket
router.delete('/:id', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const ticket = await prisma.requirementTicket.findUnique({
      where: { id },
      include: { lead: true, budgetBook: { include: { quotation: true } } },
    });
    if (!ticket) return res.status(404).json({ error: '找不到此預算案' });
    if (!checkRecordScope(req, res, [ticket.created_by, ticket.lead?.created_by], '刪除')) return;

    const isStandalone = Boolean((ticket.budgetBook?.analysis_data as any)?.isStandaloneBudget);

    await prisma.$transaction(async tx => {
      if (ticket.budgetBook?.quotation) {
        await tx.quotation.delete({ where: { id: ticket.budgetBook.quotation.id } });
      }
      if (ticket.budgetBook) {
        await tx.budgetBook.delete({ where: { id: ticket.budgetBook.id } });
      }
      if (isStandalone && !ticket.project_id) {
        await tx.requirementTicket.delete({ where: { id: ticket.id } });
        await tx.interactionLog.deleteMany({ where: { lead_id: ticket.lead_id } });
        await tx.lead.delete({ where: { id: ticket.lead_id } });
      }
    });

    res.json({ message: isStandalone ? '已刪除此獨立預算案' : '已清空此需求單之預算書內容' });
  } catch (error) {
    console.error('Delete budget error:', error);
    res.status(500).json({ error: '刪除預算案失敗' });
  }
});

// Takeover ticket
router.post('/:id/takeover', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const ticket = await prisma.requirementTicket.update({
      where: { id },
      data: { budget_status: '分析中' },
    });
    res.json(ticket);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to takeover' });
  }
});

// Reject ticket
router.post('/:id/reject', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const ticket = await prisma.requirementTicket.update({
      where: { id },
      data: { budget_status: '退回修正' },
    });
    res.json(ticket);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to reject' });
  }
});

// Save or Update BudgetBook
router.post('/:id/budget-book', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const { items, total_amount, notes, analysis_data } = req.body;

    const budgetBook = await prisma.budgetBook.upsert({
      where: { requirement_ticket_id: id },
      update: { items, total_amount, notes, analysis_data },
      create: {
        requirement_ticket_id: id,
        items,
        total_amount,
        notes,
        analysis_data,
      },
    });
    res.json(budgetBook);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to save budget book' });
  }
});

// Save or Update Quotation
router.post('/:id/quotation', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const { items, total_price, notes } = req.body;

    let budgetBook = await prisma.budgetBook.findUnique({
      where: { requirement_ticket_id: id },
    });

    if (!budgetBook) {
      budgetBook = await prisma.budgetBook.create({
        data: { requirement_ticket_id: id },
      });
    }

    const quotation = await prisma.quotation.upsert({
      where: { budget_id: budgetBook.id },
      update: { items, total_price, notes },
      create: {
        budget_id: budgetBook.id,
        items,
        total_price,
        notes,
      },
    });
    res.json(quotation);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to save quotation' });
  }
});

// Complete and return to sales
router.post('/:id/complete', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const id = req.params.id as string;
    const ticket = await prisma.requirementTicket.update({
      where: { id },
      data: { budget_status: '已完成' },
    });
    res.json(ticket);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to complete' });
  }
});

export default router;
