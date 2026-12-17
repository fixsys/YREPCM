// 元融集團 — 太陽能光電「六大產品分類 × 總表_20261204_v6」工程預算與財務成本分析核心算法引擎

export type BudgetProductCategoryId =
  | 'sport_court'
  | 'ground_mount'
  | 'rooftop_canopy'
  | 'rooftop_flat'
  | 'agri_solar'
  | 'fish_outdoor'
  | 'fish_indoor';

export interface BudgetLineItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  note?: string;
}

export interface BudgetCategoryBlock {
  id: string;
  category: string;
  items: BudgetLineItem[];
}

export interface BudgetAnalysisConfig {
  productCategory?: BudgetProductCategoryId;
  voltageType?: '低壓' | '高壓';
  includesEquipment?: boolean;
  isIsland?: boolean;
  developmentFeeUnitPrice: number; // $/kWp (預設 1000，v6 外部開發最高 5000)
  riskEvalRatePct: number; // 風險評估費 % (預設報價 2%)
  incomeTaxRatePct: number; // 營所稅 % (預設報價 2%)
  insuranceRatePct: number; // 工程保險 % (預設 0.8% 或 1.0%)
  warrantyRatePct: number; // 工程保固 % (預設 1.0%)
  overheadMode: 'percent' | 'per_kwp'; // 內部管銷計價模式：依壹~玖百分比(5%) 或 固定 $/kWp ($800~$1000)
  overheadRatePct: number; // 預設 5%
  overheadFixedPerKwp: number; // 預設 800
  designIntegrationRatePct: number; // 工程設計技術整合費 % (預設 1.0%)
  miscRatePct: number; // 雜項費用 % (預設 2.0%)
  referencedCaseId?: string;
  referencedCaseName?: string;
}

export interface HistoricalReferenceCase {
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
  updated_at?: string;
}

export interface ProductBenchmarkStats {
  count: number;
  avgCostPerKwp: number;
  medianCostPerKwp: number;
  minCostPerKwp: number;
  maxCostPerKwp: number;
  withEquipmentCount: number;
  withEquipmentAvgPerKwp: number;
  withoutEquipmentCount: number;
  withoutEquipmentAvgPerKwp: number;
  lowVoltageAvgPerKwp: number;
  highVoltageAvgPerKwp: number;
  categoryBenchmarks: Record<string, number>;
}

export const DEFAULT_ANALYSIS_CONFIG: BudgetAnalysisConfig = {
  productCategory: 'rooftop_flat',
  voltageType: '低壓',
  includesEquipment: true,
  isIsland: false,
  developmentFeeUnitPrice: 1000,
  riskEvalRatePct: 2,
  incomeTaxRatePct: 2,
  insuranceRatePct: 0.8,
  warrantyRatePct: 1,
  overheadMode: 'percent',
  overheadRatePct: 5,
  overheadFixedPerKwp: 800,
  designIntegrationRatePct: 1,
  miscRatePct: 2,
};

export interface SolarBudgetProductMeta {
  id: BudgetProductCategoryId;
  groupCode: string;
  shortName: string;
  fullName: string;
  badgeColor: string;
  description: string;
  defaultRhKgPerKwp: number;
  defaultCKgPerKwp: number;
  connectionPlateRatio: number; // v6: 風雨球場含以上 0.15，停車場/矮棚架 0.13
  hasCorrugatedRoof: boolean;
  defaultFoundationMode: 'foundation_pad' | 'pc_pile' | 'rebar_anchor' | 'none';
  pillarsPer100Kwp: number;
}

export const SOLAR_BUDGET_PRODUCTS: Record<BudgetProductCategoryId, SolarBudgetProductMeta> = {
  sport_court: {
    id: 'sport_court',
    groupCode: '1',
    shortName: '1. 風雨球場',
    fullName: '1. 風雨球場 (大跨距運動球場光電)',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    description: '7m挑高大跨距RH鋼構 + 清浪板 + 鋁擠支架 + 場鑄獨立基礎/連續地梁',
    defaultRhKgPerKwp: 135,
    defaultCKgPerKwp: 26,
    connectionPlateRatio: 0.15,
    hasCorrugatedRoof: true,
    defaultFoundationMode: 'foundation_pad',
    pillarsPer100Kwp: 9,
  },
  ground_mount: {
    id: 'ground_mount',
    groupCode: '2',
    shortName: '2. 地面型',
    fullName: '2. 地面型 (山坡平地支架 / 地面停車場棚架)',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    description: '地面單雙柱熱浸鍍鋅鋼構 + RC獨立基礎或螺旋樁/PC樁 + 低/高壓併網',
    defaultRhKgPerKwp: 82,
    defaultCKgPerKwp: 22,
    connectionPlateRatio: 0.13,
    hasCorrugatedRoof: false,
    defaultFoundationMode: 'foundation_pad',
    pillarsPer100Kwp: 14,
  },
  rooftop_canopy: {
    id: 'rooftop_canopy',
    groupCode: '3',
    shortName: '3. 屋頂棚架型',
    fullName: '3. 屋頂棚架型 (RC平屋頂挑高鋼構棚架)',
    badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
    description: 'RC屋頂化學植筋錨栓 + RH鋼構挑高棚架 + 可選清浪板防水層',
    defaultRhKgPerKwp: 62,
    defaultCKgPerKwp: 20,
    connectionPlateRatio: 0.13,
    hasCorrugatedRoof: true,
    defaultFoundationMode: 'rebar_anchor',
    pillarsPer100Kwp: 16,
  },
  rooftop_flat: {
    id: 'rooftop_flat',
    groupCode: '4',
    shortName: '4. 屋頂平舖型',
    fullName: '4. 屋頂平舖型 (廠房浪板屋頂鋁擠平舖)',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
    description: '既有鋼構廠房浪板屋頂直接鎖固鋁擠支架 + 維修步道/安全圍籬 + 爬梯',
    defaultRhKgPerKwp: 0,
    defaultCKgPerKwp: 0,
    connectionPlateRatio: 0.13,
    hasCorrugatedRoof: false,
    defaultFoundationMode: 'none',
    pillarsPer100Kwp: 0,
  },
  agri_solar: {
    id: 'agri_solar',
    groupCode: '5',
    shortName: '5. 農電共生',
    fullName: '5. 農電共生 (透光型高架農棚 / 溫網室)',
    badgeColor: 'bg-lime-100 text-lime-800 border-lime-200',
    description: '4.2m挑高透光排佈高架鋼構 + PC基樁 + 容許送件與農作遮蔽率規範',
    defaultRhKgPerKwp: 95,
    defaultCKgPerKwp: 24,
    connectionPlateRatio: 0.15,
    hasCorrugatedRoof: false,
    defaultFoundationMode: 'pc_pile',
    pillarsPer100Kwp: 14,
  },
  fish_outdoor: {
    id: 'fish_outdoor',
    groupCode: '6-1',
    shortName: '6-1. 漁電(室外)',
    fullName: '6-1. 漁電共生 — 室外型 (戶外魚塭水車池棚架)',
    badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    description: '戶外魚塭長預力PC基樁 + 沿海高膜厚熱浸鍍鋅鋼構 + 高壓昇壓併網',
    defaultRhKgPerKwp: 100,
    defaultCKgPerKwp: 24,
    connectionPlateRatio: 0.15,
    hasCorrugatedRoof: false,
    defaultFoundationMode: 'pc_pile',
    pillarsPer100Kwp: 13,
  },
  fish_indoor: {
    id: 'fish_indoor',
    groupCode: '6-2',
    shortName: '6-2. 漁電(室內)',
    fullName: '6-2. 漁電共生 — 室內型 (溫室養殖廠房)',
    badgeColor: 'bg-teal-100 text-teal-800 border-teal-200',
    description: '封閉式室內白蝦/水產養殖鋼構廠房 + 魚塭整地/PC樁 + 管理電力室與高壓機電',
    defaultRhKgPerKwp: 105,
    defaultCKgPerKwp: 25,
    connectionPlateRatio: 0.15,
    hasCorrugatedRoof: true,
    defaultFoundationMode: 'pc_pile',
    pillarsPer100Kwp: 12,
  },
};

export const TOP_SIX_BUDGET_TABS: Array<{
  key: string;
  label: string;
  matchIds: BudgetProductCategoryId[];
  defaultCreateId: BudgetProductCategoryId;
}> = [
  {
    key: 'ALL',
    label: '全部產品',
    matchIds: [
      'sport_court',
      'ground_mount',
      'rooftop_canopy',
      'rooftop_flat',
      'agri_solar',
      'fish_outdoor',
      'fish_indoor',
    ],
    defaultCreateId: 'rooftop_flat',
  },
  { key: 'sport_court', label: '1. 風雨球場', matchIds: ['sport_court'], defaultCreateId: 'sport_court' },
  { key: 'ground_mount', label: '2. 地面型', matchIds: ['ground_mount'], defaultCreateId: 'ground_mount' },
  { key: 'rooftop_canopy', label: '3. 屋頂棚架型', matchIds: ['rooftop_canopy'], defaultCreateId: 'rooftop_canopy' },
  { key: 'rooftop_flat', label: '4. 屋頂平舖型', matchIds: ['rooftop_flat'], defaultCreateId: 'rooftop_flat' },
  { key: 'agri_solar', label: '5. 農電共生', matchIds: ['agri_solar'], defaultCreateId: 'agri_solar' },
  {
    key: 'fish_all',
    label: '6. 漁電共生',
    matchIds: ['fish_outdoor', 'fish_indoor'],
    defaultCreateId: 'fish_indoor',
  },
];

export const STD_BUDGET_CATEGORIES = [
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

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `id_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

// ============================================================================
// 總表_20261204_v6 核心工程單價與連動公式
// ============================================================================

/** v6 快速計算公式：機電技師簽證費 (低壓 vs 高壓含畫圖) */
export const calcV6MepCertFee = (kwp: number, isHighVoltage: boolean): number => {
  if (kwp <= 0) return 0;
  if (isHighVoltage) {
    // = (kWp * 2500 + 500000 + 1500 * 500) * 10.5% * 50%
    return Math.round((kwp * 2500 + 500000 + 750000) * 0.105 * 0.5);
  }
  // = (kWp * 2500 + 500000) * 10.5% * 50%
  return Math.round((kwp * 2500 + 500000) * 0.105 * 0.5);
};

/** v6 附件六：結構技師簽證參考級距 */
export const calcV6StructCertFee = (kwp: number, hasHeavySteel: boolean): number => {
  if (kwp <= 0) return 0;
  if (!hasHeavySteel) {
    // 屋頂平舖型 (亮泉/鋒美標準 $100~$125/kWp，保底 $12,000)
    return Math.max(12000, Math.round(kwp * 100));
  }
  // 含鋼構棚架/球場/地面型 ($150~$220/kWp，保底 $35,000)
  return Math.max(35000, Math.round(kwp * 180));
};

/** v6 附件四：低壓盤體依容量級距單價 ($/kWp) */
export const calcV6LowVoltagePanelUnitPrice = (kwp: number): number => {
  if (kwp <= 60) return 3250;
  if (kwp <= 120) return 2860;
  if (kwp <= 250) return 2340;
  if (kwp <= 380) return 2200;
  return 2000;
};

/** v6 無收縮水泥饅頭精算器 (對齊 v6「無收縮計算」分頁：潤泰NSG710 25kg + 鐵模 + 人工) */
export const calcV6NonShrinkGroutCost = (
  pillarCount: number,
  lenM = 0.4,
  widM = 0.4,
  heiM = 0.2
): { totalCost: number; unitCostPerPillar: number; bags: number } => {
  if (pillarCount <= 0) return { totalCost: 0, unitCostPerPillar: 0, bags: 0 };
  const volPerPillar = lenM * widM * heiM; // 預設 0.032 m³
  const totalVol = volPerPillar * pillarCount;
  const bags = Math.ceil((totalVol / 0.14) * 10) / 10; // NSG710 一包約 0.14 立方
  const cementCost = bags * 240;
  const moldArea = (lenM + widM) * heiM * 2 * pillarCount;
  const moldCost = moldArea * 600;
  const laborCost = pillarCount * 0.5 * 2000;
  const totalCost = Math.round(cementCost + moldCost + laborCost);
  return {
    totalCost,
    unitCostPerPillar: Math.round(totalCost / pillarCount),
    bags,
  };
};

/** 依壹～玖總和自動重算「拾、管理費」 */
export const recalculateV6ManagementFees = (
  categories: BudgetCategoryBlock[],
  cfg: BudgetAnalysisConfig,
  kwp: number
): BudgetCategoryBlock[] => {
  const mgtIdx = categories.findIndex(c => c.category.includes('管理費'));
  if (mgtIdx < 0) return categories;

  let sum1to9 = 0;
  categories.forEach((cat, idx) => {
    if (idx !== mgtIdx) {
      sum1to9 += (cat.items || []).reduce(
        (s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
        0
      );
    }
  });

  const insRate = (cfg.insuranceRatePct ?? 0.8) / 100;
  const warRate = (cfg.warrantyRatePct ?? 1) / 100;
  const ovhRate = (cfg.overheadRatePct ?? 5) / 100;
  const desRate = (cfg.designIntegrationRatePct ?? 1) / 100;
  const mscRate = (cfg.miscRatePct ?? 2) / 100;

  const updatedMgt: BudgetCategoryBlock = {
    ...categories[mgtIdx],
    items: [
      {
        id: categories[mgtIdx].items[0]?.id || uid(),
        name: `工程保險${cfg.insuranceRatePct ?? 0.8}%`,
        unit: '式',
        quantity: 1,
        unit_price: Math.round(sum1to9 * insRate),
        note: `壹~玖總計 × ${cfg.insuranceRatePct ?? 0.8}%`,
      },
      {
        id: categories[mgtIdx].items[1]?.id || uid(),
        name: `工程保固${cfg.warrantyRatePct ?? 1}%`,
        unit: '式',
        quantity: 1,
        unit_price: Math.round(sum1to9 * warRate),
        note: `壹~玖總計 × ${cfg.warrantyRatePct ?? 1}%`,
      },
      cfg.overheadMode === 'per_kwp'
        ? {
            id: categories[mgtIdx].items[2]?.id || uid(),
            name: `內部管銷 ($${cfg.overheadFixedPerKwp || 800}/kWp)`,
            unit: 'kWp',
            quantity: kwp,
            unit_price: cfg.overheadFixedPerKwp || 800,
            note: '固定每 kWp 管銷模式',
          }
        : {
            id: categories[mgtIdx].items[2]?.id || uid(),
            name: `內部管銷${cfg.overheadRatePct ?? 5}%`,
            unit: '式',
            quantity: 1,
            unit_price: Math.round(sum1to9 * ovhRate),
            note: `壹~玖總計 × ${cfg.overheadRatePct ?? 5}%`,
          },
      {
        id: categories[mgtIdx].items[3]?.id || uid(),
        name: `工程設計技術整合費${cfg.designIntegrationRatePct ?? 1}%`,
        unit: '式',
        quantity: 1,
        unit_price: Math.round(sum1to9 * desRate),
        note: `壹~玖總計 × ${cfg.designIntegrationRatePct ?? 1}%`,
      },
      {
        id: categories[mgtIdx].items[4]?.id || uid(),
        name: `雜項費用${cfg.miscRatePct ?? 2}%`,
        unit: '式',
        quantity: 1,
        unit_price: Math.round(sum1to9 * mscRate),
        note: `壹~玖總計 × ${cfg.miscRatePct ?? 2}%`,
      },
    ],
  };

  const next = [...categories];
  next[mgtIdx] = updatedMgt;
  return next;
};

/** 依「六大產品分類 + 設置容量 kWp + 高低壓 + 供料模式」自動產生 v6 標準參數化預算書 */
export const generateV6ProductBudgetTemplate = (params: {
  productCategory: BudgetProductCategoryId;
  capacityKwp: number;
  voltageType: '低壓' | '高壓';
  includesEquipment: boolean;
  isIsland?: boolean;
  moduleWatt?: number;
  analysisConfig?: Partial<BudgetAnalysisConfig>;
}): {
  budgetItems: BudgetCategoryBlock[];
  quotationItems: BudgetCategoryBlock[];
  analysisConfig: BudgetAnalysisConfig;
} => {
  const kwp = Math.max(1, Number(params.capacityKwp) || 100);
  const spec = SOLAR_BUDGET_PRODUCTS[params.productCategory] || SOLAR_BUDGET_PRODUCTS.rooftop_flat;
  const isHV = params.voltageType === '高壓';
  const hasEq = params.includesEquipment;
  const isIsland = Boolean(params.isIsland);
  const modWatt = Number(params.moduleWatt) || 600;
  const modPieces = Math.ceil((kwp * 1000) / modWatt);

  const cfg: BudgetAnalysisConfig = {
    ...DEFAULT_ANALYSIS_CONFIG,
    ...params.analysisConfig,
    productCategory: params.productCategory,
    voltageType: params.voltageType,
    includesEquipment: hasEq,
    isIsland,
  };

  // 1. 鋼構重量自動估算 (依該產品實績平均含鋼量 kg/kWp)
  const rhKg = Math.round(kwp * spec.defaultRhKgPerKwp);
  const plateKg = Math.round(rhKg * spec.connectionPlateRatio);
  const rhSecondaryKg = rhKg + plateKg;
  const cKg = Math.round(kwp * spec.defaultCKgPerKwp);
  const hasHeavySteel = rhKg > 0;
  const pillarCount = spec.pillarsPer100Kwp > 0 ? Math.max(4, Math.round((kwp / 100) * spec.pillarsPer100Kwp)) : 0;

  // 壹、鋼構工程
  const cat1Items: BudgetLineItem[] = hasHeavySteel
    ? [
        { id: uid(), name: 'RH型鋼材料費用', unit: 'kg', quantity: rhKg, unit_price: 27, note: '素材總重 (v6標準 $26~$31/kg)' },
        {
          id: uid(),
          name: '接合及連接板(含鍍鋅)',
          unit: 'kg',
          quantity: plateKg,
          unit_price: 70,
          note: `RH重 × ${spec.connectionPlateRatio}`,
        },
        { id: uid(), name: 'RH型鋼一次加工費(含料損)', unit: 'kg', quantity: rhKg, unit_price: 3, note: '裁切鑽孔加工' },
        { id: uid(), name: 'RH型鋼二次加工費', unit: 'kg', quantity: rhSecondaryKg, unit_price: 10, note: '焊接組裝 (一次+連接板)' },
        {
          id: uid(),
          name: 'RH型鋼熱浸鍍鋅費',
          unit: 'kg',
          quantity: rhSecondaryKg,
          unit_price: params.productCategory.startsWith('fish_') ? 14 : 11,
          note: params.productCategory.startsWith('fish_') ? '沿海高膜厚防蝕鍍鋅' : '熱浸鍍鋅 85~100μm',
        },
        { id: uid(), name: '高張力螺絲組(A325熱浸)', unit: '組', quantity: Math.round(rhKg * 0.03), unit_price: 67, note: 'RH重 × 0.03' },
        { id: uid(), name: 'C型鋼材料費', unit: 'kg', quantity: cKg, unit_price: 28, note: '桁條黑鐵材料' },
        { id: uid(), name: 'C型鋼熱浸鍍鋅費', unit: 'kg', quantity: cKg, unit_price: 17, note: '鍍鋅費' },
        { id: uid(), name: 'C型鋼螺絲組', unit: '組', quantity: Math.round(cKg * 0.15), unit_price: 12, note: 'C鋼重 × 0.15' },
        {
          id: uid(),
          name: '鋼構運輸費用',
          unit: 'kg',
          quantity: rhSecondaryKg + cKg,
          unit_price: isIsland ? 7 : 4,
          note: isIsland ? '含離島海運船班' : '20T板車運費',
        },
        { id: uid(), name: '不鏽鋼安全爬梯(含安裝吊車)', unit: '座', quantity: Math.max(1, Math.round(kwp / 300)), unit_price: 53000, note: '含護籠與轉折平台' },
        { id: uid(), name: '鋼構現場組立工資', unit: 'kWp', quantity: kwp, unit_price: 1800, note: 'v6標準組立' },
        { id: uid(), name: '吊車機具與五金另料', unit: 'kWp', quantity: kwp, unit_price: 250, note: '機具$200 + 五金$50' },
      ]
    : [
        { id: uid(), name: '平舖型免重鋼構 (若有局部鋼構平台可自行新增)', unit: '式', quantity: 0, unit_price: 0, note: '屋頂平舖型預設不計' },
      ];

  // 貳、浪板工程
  const roofPing = spec.hasCorrugatedRoof ? Math.round(kwp * 1.75) : 0;
  const cat2Items: BudgetLineItem[] = spec.hasCorrugatedRoof
    ? [
        { id: uid(), name: 'K27鎂鋁鋅清浪板(0.5mm含工帶料)', unit: '坪', quantity: roofPing, unit_price: 1650, note: 'AZ150主推規格' },
        { id: uid(), name: '中脊與收邊包邊', unit: '呎', quantity: Math.round(roofPing * 0.38), unit_price: 190, note: '' },
        { id: uid(), name: '白鐵水槽+PVC排水管', unit: 'kWp', quantity: kwp, unit_price: 200, note: '' },
        { id: uid(), name: '浪板吊運費', unit: '式', quantity: Math.max(1, Math.round(kwp / 250)), unit_price: 15000, note: '' },
      ]
    : [{ id: uid(), name: '清浪板(0.5mm)', unit: '坪', quantity: 0, unit_price: 1650, note: '本產品類型預設免鋪浪板' }];

  // 參、鋁擠支架及模組鋪設工程
  const cat3Items: BudgetLineItem[] = [
    {
      id: uid(),
      name: '鋁支架材料費(含中壓.側壓.腳座.小五金)',
      unit: 'kWp',
      quantity: kwp,
      unit_price: params.productCategory === 'rooftop_flat' ? 2700 : 2500,
      note: '2026最新實績單價 ($2,700~$3,100/kWp)',
    },
    { id: uid(), name: '支架安裝+模組鋪設工資', unit: 'kWp', quantity: kwp, unit_price: 2000, note: '含鋪板與鎖固' },
    { id: uid(), name: '安全圍籬(角鐵立柱+母索)', unit: 'm', quantity: Math.round(kwp * 0.42), unit_price: 550, note: '' },
    { id: uid(), name: '維修步道(角鐵+菱形擴張網+母索)', unit: 'm', quantity: Math.round(kwp * 0.35), unit_price: 850, note: '' },
    ...(params.productCategory === 'rooftop_flat'
      ? [{ id: uid(), name: '安全爬梯(含安裝吊掛)', unit: '座', quantity: Math.max(1, Math.round(kwp / 250)), unit_price: 53000, note: '屋頂平舖檢修爬梯' }]
      : []),
    { id: uid(), name: '支架運費與吊掛費', unit: '式', quantity: Math.max(1, Math.round(kwp / 250)), unit_price: 22000, note: '' },
  ];

  // 肆、土建工程
  let cat4Items: BudgetLineItem[] = [];
  if (spec.defaultFoundationMode === 'foundation_pad') {
    cat4Items = [
      { id: uid(), name: '場鑄RC獨立基礎座-含工帶料(含L型預埋螺栓)', unit: '座', quantity: pillarCount, unit_price: 31500, note: 'v6基礎座標準單價' },
      { id: uid(), name: '水泥路面切割+開挖處復原', unit: '座', quantity: pillarCount, unit_price: 1000, note: '' },
      { id: uid(), name: '鋼柱基座無收縮水泥灌漿', unit: '座', quantity: pillarCount, unit_price: 1200, note: '潤泰NSG710含鐵模人工' },
    ];
  } else if (spec.defaultFoundationMode === 'pc_pile') {
    cat4Items = [
      { id: uid(), name: '預力混凝土基樁(PC樁 400mm×9m)', unit: '座', quantity: pillarCount, unit_price: 12300, note: 'v6基樁版標準' },
      { id: uid(), name: '基樁打設與鑽掘工程', unit: '座', quantity: pillarCount, unit_price: 1800, note: '' },
      { id: uid(), name: '測量放樣與場內小搬運', unit: '座', quantity: pillarCount, unit_price: 450, note: '測量$200+搬運$250' },
      { id: uid(), name: '柱頭接合無收縮水泥與基礎配件', unit: '座', quantity: pillarCount, unit_price: 2500, note: '' },
      ...(params.productCategory === 'fish_indoor'
        ? [
            { id: uid(), name: '魚塭土方整地與施工便道工程', unit: 'kWp', quantity: kwp, unit_price: 4500, note: '參考東石一~三實績' },
            { id: uid(), name: 'LH工法養殖池與HDPE防水鋪設', unit: 'kWp', quantity: kwp, unit_price: 3200, note: '若切出養殖池可歸零' },
          ]
        : []),
    ];
  } else if (spec.defaultFoundationMode === 'rebar_anchor') {
    cat4Items = [
      { id: uid(), name: 'RC屋頂植筋基礎牙條螺栓組', unit: '座', quantity: pillarCount, unit_price: 2500, note: 'SUS304/熱浸牙條組' },
      { id: uid(), name: 'HILTI RE100 化學植筋膠', unit: '支', quantity: Math.ceil(pillarCount * 0.8), unit_price: 580, note: '' },
      { id: uid(), name: '柱腳無收縮水泥饅頭防水墩', unit: '座', quantity: pillarCount, unit_price: 1200, note: '含防水塗佈' },
    ];
  } else {
    cat4Items = [{ id: uid(), name: '場鑄獨立基礎 / 屋頂植筋 (平舖型免填)', unit: '座', quantity: 0, unit_price: 31500, note: '' }];
  }

  // 伍、設備類
  const cat5Items: BudgetLineItem[] = hasEq
    ? [
        {
          id: uid(),
          name: `單晶矽高效太陽能模組 (${modWatt}W)`,
          unit: '片',
          quantity: modPieces,
          unit_price: Math.round(modWatt * 5.35),
          note: '2026實績約 $5.3~$5.5/W (亮泉/鋒美 $3,200/片)',
        },
        {
          id: uid(),
          name: '組串式逆變器 (華為 / Sungrow / 新望)',
          unit: 'kWp',
          quantity: kwp,
          unit_price: 1850,
          note: '2026實績 $1,700~$2,000/kWp',
        },
      ]
    : [
        { id: uid(), name: '單晶矽太陽能模組 (業主供料)', unit: '片', quantity: 0, unit_price: 3200, note: '業主供料不計價' },
        { id: uid(), name: '逆變器 (業主供料)', unit: 'kWp', quantity: 0, unit_price: 1850, note: '業主供料不計價' },
      ];

  // 陸、機電盤體工程
  const lvPanelUnit = calcV6LowVoltagePanelUnitPrice(kwp);
  const cat6Items: BudgetLineItem[] = isHV
    ? [
        { id: uid(), name: '高壓併網盤體組 (DS/MOF/GPT/VCB/TR變壓器)', unit: 'kWp', quantity: kwp, unit_price: 4000, note: 'v6高壓標準 $4,000/kWp' },
        { id: uid(), name: '低壓AC/DC分盤與接地箱', unit: 'kWp', quantity: kwp, unit_price: 550, note: '' },
        { id: uid(), name: '監控箱(含日照計.溫度計.資料收集器)+台電DREAMS', unit: '式', quantity: 1, unit_price: 219000, note: '監控$130k + DREAMS $89k' },
        { id: uid(), name: '高壓設備RC基礎台+逆變器雨遮+吊運費', unit: '式', quantity: 1, unit_price: 85000, note: '' },
        ...(params.productCategory === 'fish_indoor'
          ? [{ id: uid(), name: '管理室、電力室及飼料儲藏調配室工程', unit: '式', quantity: 1, unit_price: 850000, note: '室內漁電專用室體' }]
          : []),
      ]
    : [
        {
          id: uid(),
          name: '低壓盤體組 (含kWH錶箱/AC盤/監控箱)',
          unit: 'kWp',
          quantity: kwp,
          unit_price: lvPanelUnit,
          note: `依容量級距自動帶入 ($${lvPanelUnit}/kWp)`,
        },
        { id: uid(), name: '台電DREAMS設備(≥100kW適用)', unit: '式', quantity: kwp >= 100 ? 1 : 0, unit_price: 89000, note: '' },
        { id: uid(), name: '逆變器雨遮支架+盤體運輸吊掛費', unit: '式', quantity: 1, unit_price: 42000, note: '' },
      ];

  // 柒、機電配管線工程
  const cat7Items: BudgetLineItem[] = [
    { id: uid(), name: 'DC/AC電線電纜', unit: 'kWp', quantity: kwp, unit_price: isHV ? 3200 : 2500, note: '一級廠牌線材' },
    { id: uid(), name: '管材+鋁線槽', unit: 'kWp', quantity: kwp, unit_price: 900, note: 'v6標準 $800~$900/kWp' },
    { id: uid(), name: '角鋼、金屬軟管、接地線、大小五金另料', unit: 'kWp', quantity: kwp, unit_price: 700, note: '' },
    { id: uid(), name: '接地系統工程', unit: 'kWp', quantity: kwp, unit_price: 250, note: '' },
    { id: uid(), name: '開挖埋管及路面復原(選填)', unit: '米', quantity: 0, unit_price: 5500, note: '柏油$5,500/m・水泥$5,700/m' },
    { id: uid(), name: '機電安裝施工工資', unit: 'kWp', quantity: kwp, unit_price: 2000, note: '若需高空車可+$500' },
    ...(isHV ? [{ id: uid(), name: '高壓段施工測試工資', unit: '式', quantity: 1, unit_price: 85000, note: 'v6高壓段標準' }] : []),
  ];

  // 捌、簽證及各類文件申請跑件
  const cat8Items: BudgetLineItem[] = [
    {
      id: uid(),
      name: '機電技師簽證費',
      unit: '式',
      quantity: 1,
      unit_price: calcV6MepCertFee(kwp, isHV),
      note: isHV ? 'v6高壓含繪圖公式' : 'v6低壓公式 (kW×2500+50萬)×10.5%×50%',
    },
    {
      id: uid(),
      name: '結構技師簽證費(含結構計算書)',
      unit: '式',
      quantity: 1,
      unit_price: calcV6StructCertFee(kwp, hasHeavySteel),
      note: '依容量與結構複雜度估算',
    },
    { id: uid(), name: '台電與能源署公部門跑照費', unit: 'kWp', quantity: kwp, unit_price: 200, note: '' },
    ...(isHV ? [{ id: uid(), name: '台電高壓系統衝擊與審查費', unit: '式', quantity: 1, unit_price: 85000, note: '' }] : []),
    ...(params.productCategory === 'agri_solar' || params.productCategory.startsWith('fish_')
      ? [{ id: uid(), name: '農漁業容許使用申請送件費', unit: 'kWp', quantity: kwp, unit_price: 300, note: '' }]
      : []),
    ...(isIsland ? [{ id: uid(), name: '外島差旅與報竣加成', unit: '次', quantity: 2, unit_price: 12000, note: 'v6外島報竣 $12,000/次' }] : []),
  ];

  // 玖、其他及假設工程
  const cat9Items: BudgetLineItem[] = [
    { id: uid(), name: '工程廢棄物清運費', unit: 'kWp', quantity: kwp, unit_price: 100, note: '' },
    {
      id: uid(),
      name: '施工圍籬/臨時水電/假設工程',
      unit: '式',
      quantity: hasHeavySteel ? 1 : 0,
      unit_price: Math.round(kwp * 250),
      note: '地面/球場/漁電工區圍設',
    },
  ];

  // 拾、管理費 (由 recalculateV6ManagementFees 自動計算填入)
  const rawBudget: BudgetCategoryBlock[] = [
    { id: uid(), category: '壹、鋼構工程', items: cat1Items },
    { id: uid(), category: '貳、浪板工程', items: cat2Items },
    { id: uid(), category: '參、鋁擠支架及模組鋪設工程', items: cat3Items },
    { id: uid(), category: '肆、土建工程', items: cat4Items },
    { id: uid(), category: '伍、設備類', items: cat5Items },
    { id: uid(), category: '陸、機電盤體工程', items: cat6Items },
    { id: uid(), category: '柒、機電配管線工程', items: cat7Items },
    { id: uid(), category: '捌、簽證及各類文件申請跑件', items: cat8Items },
    { id: uid(), category: '玖、其他及假設工程', items: cat9Items },
    { id: uid(), category: '拾、管理費', items: [] },
  ];

  const budgetItems = recalculateV6ManagementFees(rawBudget, cfg, kwp);
  const quotationItems = generateQuotationFromBudget(budgetItems, kwp, 1.15);

  return { budgetItems, quotationItems, analysisConfig: cfg };
};

/** 從「歷史實績參考案」直接複製並依新案 kWp 等比例智慧換算數量！ */
export const buildBudgetFromHistoricalCase = (
  refCase: HistoricalReferenceCase,
  targetKwp: number,
  overrideAnalysis?: Partial<BudgetAnalysisConfig>
): {
  budgetItems: BudgetCategoryBlock[];
  quotationItems: BudgetCategoryBlock[];
  analysisConfig: BudgetAnalysisConfig;
} => {
  const kwp = Math.max(1, Number(targetKwp) || refCase.capacity_kwp || 100);
  const refKwp = Math.max(1, Number(refCase.capacity_kwp) || kwp);
  const ratio = kwp / refKwp;

  const cfg: BudgetAnalysisConfig = {
    ...DEFAULT_ANALYSIS_CONFIG,
    ...overrideAnalysis,
    productCategory: refCase.product_category,
    voltageType: refCase.voltage_type === '高壓' ? '高壓' : '低壓',
    includesEquipment: refCase.includes_equipment,
    isIsland: String(refCase.region || '').includes('離島') || String(refCase.region || '').includes('澎湖'),
    referencedCaseId: refCase.id,
    referencedCaseName: `${refCase.site_name} (${refCase.capacity_kwp}kWp)`,
  };

  const rawBlocks: BudgetCategoryBlock[] = STD_BUDGET_CATEGORIES.map(stdCatName => {
    const found = (refCase.categories || []).find(c => c.category === stdCatName);
    if (!found || stdCatName.includes('管理費')) {
      return { id: uid(), category: stdCatName, items: [] };
    }

    // 若歷史案有細項清單則逐項智慧換算數量；若僅有大項小計(如部分早期PDF)則轉為每kWp基準列
    if (Array.isArray(found.items) && found.items.length > 0) {
      const scaledItems: BudgetLineItem[] = found.items.map(it => {
        const u = String(it.unit || '式').trim();
        const origQ = Number(it.quantity) || 0;
        const origP = Number(it.unit_price) || 0;
        let newQ = origQ;
        let newP = origP;

        if (/^kwp?$/i.test(u)) {
          newQ = kwp;
        } else if (u === '式' && origQ === 1 && found.items.length === 1) {
          // 整大項為單筆「1式」彙總時，依容量比例調整單價
          newQ = 1;
          newP = Math.round(origP * ratio);
        } else if (u === '式' || u === '只' || u === '台' || u === '處') {
          newQ = origQ <= 1 ? origQ : Math.max(1, Math.round(origQ * ratio));
        } else {
          // kg, T, 片, 座, m, 米, 坪, 呎, 組, 支 -> 依容量等比例換算
          newQ = Math.round(origQ * ratio * 100) / 100;
        }

        return {
          id: uid(),
          name: it.name,
          unit: u || '式',
          quantity: newQ,
          unit_price: newP,
          note: it.note ? `${it.note} (參考:${refCase.site_name})` : `參考:${refCase.site_name}`,
        };
      });
      return { id: uid(), category: stdCatName, items: scaledItems };
    }

    if (found.subtotal > 0) {
      return {
        id: uid(),
        category: stdCatName,
        items: [
          {
            id: uid(),
            name: `${stdCatName.split('、')[1] || stdCatName} (依歷史實績每kWp換算)`,
            unit: 'kWp',
            quantity: kwp,
            unit_price: Math.round(found.subtotal / refKwp),
            note: `引自歷史案：${refCase.site_name} ($${Math.round(found.subtotal / refKwp).toLocaleString()}/kWp)`,
          },
        ],
      };
    }

    return { id: uid(), category: stdCatName, items: [] };
  });

  // 若歷史案本身已有拾、管理費但前九項合計為 0，或正常重算拾、管理費
  const budgetItems = recalculateV6ManagementFees(rawBlocks, cfg, kwp);
  const multiplier =
    refCase.quote_per_kwp && refCase.cost_per_kwp > 0
      ? Math.max(1.05, Math.round((refCase.quote_per_kwp / refCase.cost_per_kwp) * 100) / 100)
      : 1.15;
  const quotationItems = generateQuotationFromBudget(budgetItems, kwp, multiplier);

  return { budgetItems, quotationItems, analysisConfig: cfg };
};

/** 依工程預算書自動換算客戶報價單 (對齊 v6 報價單 9~10 大項結構) */
export const generateQuotationFromBudget = (
  budgetItems: BudgetCategoryBlock[],
  kwp: number,
  multiplier = 1.15
): BudgetCategoryBlock[] => {
  const cap = Math.max(1, Number(kwp) || 1);
  return budgetItems.map(cat => {
    const catSum = (cat.items || []).reduce(
      (s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
      0
    );
    const quotedUnitPerKwp = catSum > 0 ? Math.round((catSum / cap) * multiplier) : 0;
    const cleanTitle = cat.category.split('、')[1] || cat.category;
    return {
      id: uid(),
      category: cat.category,
      items: [
        {
          id: uid(),
          name: `${cleanTitle}連工帶料統包`,
          unit: 'kWp',
          quantity: quotedUnitPerKwp > 0 ? cap : 0,
          unit_price: quotedUnitPerKwp,
          note: catSum > 0 ? `預算成本 $${Math.round(catSum / cap).toLocaleString()}/kWp × ${multiplier}` : '',
        },
      ],
    };
  });
};

// ============================================================================
// 總表_20261204_v6 雙視角財務成本分析引擎 & 目標淨利率反推報價器
// ============================================================================

const isLaborOrMachineryItem = (itemName: string): boolean => {
  return /工資|安裝|組立|鋪設|鋪板|吊車|吊運|吊掛|機具|打設|鑽掘|開挖|清運|搬運|人工/.test(itemName);
};

export interface V6CostAnalysisResult {
  kWp: number;
  incomeA: number;
  budgetSubtotal1to9: number;
  totalBudgetBookUntaxed: number;
  // 左視角 (性質別拆解：對齊 v6 成本分析表 B15~B20)
  materialCostTotal: number;
  laborAndEquipCostTotal: number;
  certAndPermitCostTotal: number;
  developmentFee: number;
  miscFee: number;
  insuranceFee: number;
  // 右視角 (十大工程分項小計)
  categoryTotals: Array<{ category: string; amount: number; perKwp: number; pctOfIncome: number }>;
  // 損益指標
  operatingCostB: number;
  grossProfitF: number;
  grossMarginPct: number;
  designIntegrationFee: number;
  warrantyFee: number;
  internalOverhead: number;
  riskEvalFee: number;
  operatingExpG: number;
  operatingNetProfitH: number;
  operatingNetMarginPct: number;
  incomeTaxI: number;
  netProfitJ: number;
  netProfitPercent: number;
}

export const computeV6CostAnalysis = (
  budgetData: BudgetCategoryBlock[],
  quotationData: BudgetCategoryBlock[],
  kWpInput: number,
  cfgInput?: Partial<BudgetAnalysisConfig>
): V6CostAnalysisResult => {
  const kWp = Math.max(0.001, Number(kWpInput) || 1);
  const cfg: BudgetAnalysisConfig = { ...DEFAULT_ANALYSIS_CONFIG, ...cfgInput };

  const incomeA = (quotationData || []).reduce(
    (acc, cat) =>
      acc +
      (cat.items || []).reduce(
        (s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
        0
      ),
    0
  );

  let materialCostTotal = 0;
  let laborAndEquipCostTotal = 0;
  let certAndPermitCostTotal = 0;
  let budgetSubtotal1to9 = 0;

  const mgtCat = budgetData.find(c => c.category.includes('管理費'));
  const nonMgtCats = budgetData.filter(c => !c.category.includes('管理費'));

  const categoryTotals = nonMgtCats.map(cat => {
    let catSum = 0;
    const isCertCat = cat.category.includes('簽證') || cat.category.includes('跑件');
    for (const it of cat.items || []) {
      const amt = (Number(it.quantity) || 0) * (Number(it.unit_price) || 0);
      catSum += amt;
      if (isCertCat) {
        certAndPermitCostTotal += amt;
      } else if (isLaborOrMachineryItem(String(it.name || ''))) {
        laborAndEquipCostTotal += amt;
      } else {
        materialCostTotal += amt;
      }
    }
    budgetSubtotal1to9 += catSum;
    return {
      category: cat.category,
      amount: catSum,
      perKwp: catSum / kWp,
      pctOfIncome: incomeA > 0 ? (catSum / incomeA) * 100 : 0,
    };
  });

  const getMgtItem = (keyword: string) => {
    const it = (mgtCat?.items || []).find(i => String(i.name || '').includes(keyword));
    return it ? (Number(it.quantity) || 0) * (Number(it.unit_price) || 0) : 0;
  };

  const mgtSum = (mgtCat?.items || []).reduce(
    (s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
    0
  );
  const totalBudgetBookUntaxed = budgetSubtotal1to9 + mgtSum;

  const developmentFee = kWp * (Number(cfg.developmentFeeUnitPrice) || 0);
  const miscFee = getMgtItem('雜項');
  const insuranceFee = getMgtItem('工程保險');

  const operatingCostB = budgetSubtotal1to9 + developmentFee + miscFee + insuranceFee;
  const grossProfitF = incomeA - operatingCostB;
  const grossMarginPct = incomeA > 0 ? (grossProfitF / incomeA) * 100 : 0;

  const designIntegrationFee = getMgtItem('技術整合');
  const warrantyFee = getMgtItem('工程保固');
  const internalOverhead = getMgtItem('內部管銷');
  const riskEvalFee = incomeA * ((Number(cfg.riskEvalRatePct ?? 2) || 0) / 100);
  const operatingExpG = designIntegrationFee + warrantyFee + internalOverhead + riskEvalFee;

  const operatingNetProfitH = grossProfitF - operatingExpG;
  const operatingNetMarginPct = incomeA > 0 ? (operatingNetProfitH / incomeA) * 100 : 0;

  const incomeTaxI = incomeA * ((Number(cfg.incomeTaxRatePct ?? 2) || 0) / 100);
  const netProfitJ = operatingNetProfitH - incomeTaxI;
  const netProfitPercent = incomeA > 0 ? (netProfitJ / incomeA) * 100 : 0;

  return {
    kWp,
    incomeA,
    budgetSubtotal1to9,
    totalBudgetBookUntaxed,
    materialCostTotal,
    laborAndEquipCostTotal,
    certAndPermitCostTotal,
    developmentFee,
    miscFee,
    insuranceFee,
    categoryTotals,
    operatingCostB,
    grossProfitF,
    grossMarginPct,
    designIntegrationFee,
    warrantyFee,
    internalOverhead,
    riskEvalFee,
    operatingExpG,
    operatingNetProfitH,
    operatingNetMarginPct,
    incomeTaxI,
    netProfitJ,
    netProfitPercent,
  };
};

/** 依「目標稅後淨利率 %」精準反推所需未稅報價總額、每 kWp 報價與預算倍率 */
export const solveQuoteForTargetNetMargin = (
  analysis: V6CostAnalysisResult,
  cfg: Partial<BudgetAnalysisConfig>,
  targetNetMarginPct: number
): { requiredRevenue: number; requiredPerKwp: number; requiredMultiplier: number } | null => {
  const rRisk = (Number(cfg.riskEvalRatePct ?? 2) || 0) / 100;
  const rTax = (Number(cfg.incomeTaxRatePct ?? 2) || 0) / 100;
  const t = Number(targetNetMarginPct) / 100;
  const denom = 1 - rRisk - rTax - t;
  if (denom <= 0.01) return null;

  const fixedCosts =
    analysis.operatingCostB +
    analysis.designIntegrationFee +
    analysis.warrantyFee +
    analysis.internalOverhead;

  const requiredRevenue = Math.round(fixedCosts / denom);
  const requiredPerKwp = Math.round(requiredRevenue / analysis.kWp);
  const requiredMultiplier =
    analysis.totalBudgetBookUntaxed > 0
      ? Math.round((requiredRevenue / analysis.totalBudgetBookUntaxed) * 1000) / 1000
      : 1.15;

  return { requiredRevenue, requiredPerKwp, requiredMultiplier };
};
