export interface WorkItemProgressEntry {
  key: string;
  category: string;
  name: string;
  accumulated: number;
  targetNum: number;
  unit: string;
  isPct: boolean;
  pct: number;
  unitSuffix: string;
  latestToday: number;
  latestDate: string;
}

export interface ProjectWorkItemsProgressResult {
  hasConfiguredItems: boolean;
  totalItemsCount: number;
  completedItemsCount: number;
  inProgressItemsCount: number;
  overallPct: number;
  items: WorkItemProgressEntry[];
}

export const normalizeWorkItemName = (s: any): string =>
  String(s || '')
    .replace(/\s*\(數量:\s*[^)]*\)/g, '')
    .split(/\s*\((?:圖號:|規格:|長度:|材質:)/)[0]
    .trim();

const safeParseJsonValue = <T>(raw: any, fallback: T): T => {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw as T;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
};

/**
 * 依據專案「施工細項設定 (work_items_config)」結合「現場報工 (ONSITE dailyLaborReports)」計算：
 * 1. 每個細項的報工累積數量 / 契約目標數量與單項完成率 (0% ~ 100%)
 * 2. 專案整體工程進度 overallPct = 所有施工細項完成率之總和 / 施工細項總數 (未報工細項計為 0%)
 * 若該專案尚未設定 work_items_config，則退回以現場報工已回報之工項計算。
 */
export function computeProjectOnsiteProgress(
  rawWorkItemsConfig: any,
  onsiteReports: any[],
  fallbackProgressPct = 0
): ProjectWorkItemsProgressResult {
  const cfgObj = safeParseJsonValue<Record<string, any[]>>(rawWorkItemsConfig, {});
  const isValidConfigObj = cfgObj && typeof cfgObj === 'object' && !Array.isArray(cfgObj);

  const entriesMap = new Map<string, WorkItemProgressEntry>();
  const orderedKeys: string[] = [];

  if (isValidConfigObj) {
    for (const [rawCat, rawList] of Object.entries(cfgObj)) {
      const cat = String(rawCat || '').trim() || '未分類';
      if (!Array.isArray(rawList)) continue;

      rawList.forEach(cfgItem => {
        const rawName = String(cfgItem?.name || '').trim();
        const normName = normalizeWorkItemName(rawName);
        if (!normName) return;

        const key = `${cat}::${normName}`;
        const rawQtyStr = String(cfgItem?.contractQuantity ?? '').trim();
        const rawQtyNum = parseFloat(rawQtyStr.replace(/[,%]/g, ''));
        const unit = String(cfgItem?.unit || '').trim();
        const isPct =
          rawQtyStr.includes('%') ||
          unit === '%' ||
          Number.isNaN(rawQtyNum) ||
          rawQtyNum <= 0;
        const targetNum = isPct ? 100 : rawQtyNum;
        const unitSuffix = isPct ? '%' : unit;

        if (!entriesMap.has(key)) {
          entriesMap.set(key, {
            key,
            category: cat,
            name: rawName,
            accumulated: 0,
            targetNum,
            unit,
            isPct,
            pct: 0,
            unitSuffix,
            latestToday: 0,
            latestDate: '',
          });
          orderedKeys.push(key);
        }
      });
    }
  }

  const hasConfiguredItems = orderedKeys.length > 0;

  // 依報表日期由舊到新排序後累加報工進度
  const sortedReports = [...(onsiteReports || [])]
    .filter(r => (r?.module_type || 'ONSITE') === 'ONSITE')
    .sort((a, b) => {
      const ta = a?.report_date ? new Date(a.report_date).getTime() : 0;
      const tb = b?.report_date ? new Date(b.report_date).getTime() : 0;
      if (ta !== tb) return ta - tb;
      const ca = a?.created_at ? new Date(a.created_at).getTime() : 0;
      const cb = b?.created_at ? new Date(b.created_at).getTime() : 0;
      return ca - cb;
    });

  sortedReports.forEach(r => {
    const rItems = safeParseJsonValue<any[]>(r?.work_items, []);
    if (!Array.isArray(rItems)) return;

    const reportCats = String(r?.work_category || '')
      .split('、')
      .map(s => s.trim())
      .filter(Boolean);
    const reportDateStr = r?.report_date ? new Date(r.report_date).toISOString().slice(0, 10) : '';

    rItems.forEach(wi => {
      if (!wi || !wi.name) return;
      const normName = normalizeWorkItemName(wi.name);
      if (!normName) return;

      const wiCat = String(wi.category || reportCats[0] || '工程').trim();
      const val = parseFloat(String(wi.progress ?? '').replace(/[,%]/g, ''));
      const addVal = Number.isNaN(val) ? 0 : val;

      if (hasConfiguredItems) {
        // 1) 優先精準比對「類別 + 工項名稱」
        let matchedEntry = entriesMap.get(`${wiCat}::${normName}`);

        // 2) 若舊報表未帶 category 或類別名稱略有差異，嘗試於施工細項中比對同名工項
        if (!matchedEntry) {
          const sameNameCandidates = orderedKeys
            .map(k => entriesMap.get(k)!)
            .filter(e => normalizeWorkItemName(e.name) === normName);

          if (sameNameCandidates.length === 1) {
            matchedEntry = sameNameCandidates[0];
          } else if (sameNameCandidates.length > 1) {
            matchedEntry =
              sameNameCandidates.find(e => reportCats.includes(e.category)) ||
              sameNameCandidates.find(e => wiCat && (e.category.includes(wiCat) || wiCat.includes(e.category)));
          }
        }

        // 若屬於「施工細項設定」內的工項則累加進度 (不在設定內的舊測試工項不影響整體分母與分子)
        if (matchedEntry) {
          matchedEntry.accumulated = Math.round((matchedEntry.accumulated + addVal) * 100) / 100;
          if (addVal > 0) {
            matchedEntry.latestToday = addVal;
            matchedEntry.latestDate = reportDateStr || matchedEntry.latestDate;
          }
        }
      } else {
        // 專案尚未設定施工細項設定時，退回以現場報工出現過的「類別 + 工項」統計
        const fallbackKey = `${wiCat}::${normName}`;
        const targetStr = String(wi.target_quantity || '').trim();
        const rawTarget = parseFloat(targetStr.replace(/[,%]/g, ''));
        const isPct = targetStr.includes('%') || Number.isNaN(rawTarget) || rawTarget <= 0;
        const targetNum = isPct ? 100 : rawTarget;

        if (!entriesMap.has(fallbackKey)) {
          entriesMap.set(fallbackKey, {
            key: fallbackKey,
            category: wiCat,
            name: normName,
            accumulated: 0,
            targetNum,
            unit: isPct ? '%' : '',
            isPct,
            pct: 0,
            unitSuffix: isPct ? '%' : '',
            latestToday: 0,
            latestDate: reportDateStr,
          });
          orderedKeys.push(fallbackKey);
        }
        const entry = entriesMap.get(fallbackKey)!;
        entry.accumulated = Math.round((entry.accumulated + addVal) * 100) / 100;
        entry.targetNum = targetNum;
        entry.isPct = isPct;
        entry.unitSuffix = isPct ? '%' : '';
        if (addVal > 0) {
          entry.latestToday = addVal;
          entry.latestDate = reportDateStr || entry.latestDate;
        }
      }
    });
  });

  const allItems: WorkItemProgressEntry[] = orderedKeys.map(k => {
    const it = entriesMap.get(k)!;
    const pct =
      it.targetNum > 0
        ? Math.min(100, Math.round((it.accumulated / it.targetNum) * 1000) / 10)
        : 0;
    return {
      ...it,
      pct,
    };
  });

  const totalItemsCount = allItems.length;
  const completedItemsCount = allItems.filter(i => i.pct >= 100).length;
  const inProgressItemsCount = allItems.filter(i => i.pct > 0 && i.pct < 100).length;

  const overallPct =
    totalItemsCount > 0
      ? Math.min(100, Math.round((allItems.reduce((sum, i) => sum + i.pct, 0) / totalItemsCount) * 10) / 10)
      : fallbackProgressPct || 0;

  return {
    hasConfiguredItems,
    totalItemsCount,
    completedItemsCount,
    inProgressItemsCount,
    overallPct,
    items: allItems,
  };
}

/**
 * 當施工細項設定或現場報工異動時，自動回寫更新資料庫 Project.progress_pct
 */
export async function syncProjectProgressToDb(prisma: any, projectId?: string | null): Promise<ProjectWorkItemsProgressResult | null> {
  if (!projectId) return null;
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        progress_pct: true,
        work_items_config: true,
        laborReports: {
          select: {
            report_date: true,
            created_at: true,
            module_type: true,
            work_category: true,
            work_items: true,
          },
        },
      },
    });
    if (!project) return null;

    const result = computeProjectOnsiteProgress(
      project.work_items_config,
      project.laborReports || [],
      project.progress_pct || 0
    );

    const roundedIntPct = Math.round(result.overallPct);
    if (project.progress_pct !== roundedIntPct) {
      await prisma.project.update({
        where: { id: projectId },
        data: { progress_pct: roundedIntPct },
      });
    }
    return result;
  } catch (err) {
    console.error('syncProjectProgressToDb error:', err);
    return null;
  }
}

