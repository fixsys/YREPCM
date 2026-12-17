import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import clsx from 'clsx';
import { useAuthStore } from '../store/authStore';
import { usePermission } from '../utils/permissions';
import RequirementForm from './crm/RequirementForm';
import {
  SOLAR_BUDGET_PRODUCTS,
  DEFAULT_ANALYSIS_CONFIG,
  recalculateV6ManagementFees,
  generateV6ProductBudgetTemplate,
  buildBudgetFromHistoricalCase,
  generateQuotationFromBudget,
  computeV6CostAnalysis,
  solveQuoteForTargetNetMargin,
  calcV6MepCertFee,
  calcV6StructCertFee,
  calcV6LowVoltagePanelUnitPrice,
  calcV6NonShrinkGroutCost,
  type BudgetProductCategoryId,
  type BudgetCategoryBlock,
  type BudgetAnalysisConfig,
  type HistoricalReferenceCase,
  type ProductBenchmarkStats,
} from '../utils/budgetEngineV6';
import {
  ArrowLeft,
  Save,
  Send,
  Plus,
  Trash2,
  FileSpreadsheet,
  Building2,
  ClipboardList,
  TrendingUp,
  Database,
  Download,
  BookmarkPlus,
  Zap,
  Target,
  X,
  Copy,
  ChevronDown,
  ChevronRight,
  Wrench,
} from 'lucide-react';

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `id_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const BudgetDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { token } = useAuthStore();
  const perm = usePermission('budget');

  const [ticket, setTicket] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'budget' | 'quotation' | 'analysis'>('budget');

  const [budgetData, setBudgetData] = useState<BudgetCategoryBlock[]>([]);
  const [budgetNotes, setBudgetNotes] = useState('');

  const [quotationData, setQuotationData] = useState<BudgetCategoryBlock[]>([]);
  const [quotationNotes, setQuotationNotes] = useState('');

  const [analysisData, setAnalysisData] = useState<BudgetAnalysisConfig>(DEFAULT_ANALYSIS_CONFIG);
  const [priceMultiplier, setPriceMultiplier] = useState<number>(1.15);
  const [targetNetMarginInput, setTargetNetMarginInput] = useState<string>('8');

  // 產品與容量基本資訊即時編輯
  const [productCat, setProductCat] = useState<BudgetProductCategoryId>('rooftop_flat');
  const [capacityKwp, setCapacityKwp] = useState<number>(100);

  // 歷史實績參考庫與右側對照抽屜
  const [refCases, setRefCases] = useState<HistoricalReferenceCase[]>([]);
  const [statsByProduct, setStatsByProduct] = useState<Record<string, ProductBenchmarkStats>>({});
  const [isRefDrawerOpen, setIsRefDrawerOpen] = useState(false);
  const [expandedRefId, setExpandedRefId] = useState<string | null>(null);
  const [refDrawerFilterEquip, setRefDrawerFilterEquip] = useState<'ALL' | 'same'>('ALL');

  // v6 工程公式快算面板狀態
  const [showCalcPanel, setShowCalcPanel] = useState(false);
  const [calcRhKg, setCalcRhKg] = useState<string>('0');
  const [calcCKg, setCalcCKg] = useState<string>('0');
  const [calcPillars, setCalcPillars] = useState<string>('18');
  const [calcFoundationType, setCalcFoundationType] = useState<'foundation_pad' | 'pc_pile' | 'rebar_anchor'>('foundation_pad');

  const [savingDraft, setSavingDraft] = useState(false);
  const [savingToRefDb, setSavingToRefDb] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [showLeftReqSheet, setShowLeftReqSheet] = useState(false);

  const fetchAll = async () => {
    try {
      const [ticketsRes, refsRes] = await Promise.all([
        axios.get('/api/budget', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/budget/references', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      setRefCases(Array.isArray(refsRes.data?.cases) ? refsRes.data.cases : []);
      setStatsByProduct(refsRes.data?.statsByProduct || {});

      const current = (ticketsRes.data || []).find((t: any) => t.id === id);
      if (current) {
        setTicket(current);
        const rawAnalysis = (current.budgetBook?.analysis_data || {}) as Partial<BudgetAnalysisConfig>;
        const inferredCat = (current.productCategory ||
          rawAnalysis.productCategory ||
          'rooftop_flat') as BudgetProductCategoryId;
        const kwp = Math.max(1, Number(current.installation_capacity) || 100);
        setProductCat(inferredCat);
        setCapacityKwp(kwp);

        const mergedCfg: BudgetAnalysisConfig = {
          ...DEFAULT_ANALYSIS_CONFIG,
          ...rawAnalysis,
          productCategory: inferredCat,
          voltageType:
            rawAnalysis.voltageType ||
            (String(current.grid_connection_type || '').includes('高壓') ? '高壓' : '低壓'),
        };
        setAnalysisData(mergedCfg);

        const spec = SOLAR_BUDGET_PRODUCTS[inferredCat] || SOLAR_BUDGET_PRODUCTS.rooftop_flat;
        setCalcRhKg(String(Math.round(kwp * spec.defaultRhKgPerKwp)));
        setCalcCKg(String(Math.round(kwp * spec.defaultCKgPerKwp)));
        setCalcPillars(String(Math.max(4, Math.round((kwp / 100) * (spec.pillarsPer100Kwp || 12)))));

        const existingBudget = current.budgetBook?.items;
        const existingQuotation = current.budgetBook?.quotation?.items;

        if (Array.isArray(existingBudget) && existingBudget.length > 0) {
          setBudgetData(existingBudget);
          if (Array.isArray(existingQuotation) && existingQuotation.length > 0) {
            setQuotationData(existingQuotation);
          } else {
            setQuotationData(generateQuotationFromBudget(existingBudget, kwp, 1.15));
          }
        } else {
          // 尚未編列過的新需求單：自動依產品分類與 kWp 帶入 v6 標準母版！
          const gen = generateV6ProductBudgetTemplate({
            productCategory: inferredCat,
            capacityKwp: kwp,
            voltageType: mergedCfg.voltageType || '低壓',
            includesEquipment: mergedCfg.includesEquipment ?? true,
            isIsland: mergedCfg.isIsland ?? false,
            analysisConfig: mergedCfg,
          });
          setBudgetData(gen.budgetItems);
          setQuotationData(
            Array.isArray(existingQuotation) && existingQuotation.length > 0
              ? existingQuotation
              : gen.quotationItems
          );
        }

        setBudgetNotes(current.budgetBook?.notes || '');
        setQuotationNotes(current.budgetBook?.quotation?.notes || '');
      }
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (token) fetchAll();
  }, [id, token]);

  // 同產品歷史參考基準與清單
  const productBenchmark: ProductBenchmarkStats | undefined = statsByProduct[productCat];

  const matchingRefCases = useMemo(() => {
    let pool = refCases.filter(c => c.product_category === productCat);
    if (pool.length === 0 && productCat.startsWith('fish_')) {
      pool = refCases.filter(c => c.product_category.startsWith('fish_'));
    }
    if (refDrawerFilterEquip === 'same') {
      const filtered = pool.filter(c => c.includes_equipment === Boolean(analysisData.includesEquipment));
      if (filtered.length > 0) pool = filtered;
    }
    return [...pool].sort((a, b) => {
      const da = Math.abs(Math.log((a.capacity_kwp || 100) / Math.max(1, capacityKwp)));
      const db = Math.abs(Math.log((b.capacity_kwp || 100) / Math.max(1, capacityKwp)));
      return da - db;
    });
  }, [refCases, productCat, capacityKwp, refDrawerFilterEquip, analysisData.includesEquipment]);

  // 更新預算後自動同步管理費
  const applyBudgetUpdate = (nextBlocks: BudgetCategoryBlock[], nextCfg = analysisData, nextKwp = capacityKwp) => {
    const synced = recalculateV6ManagementFees(nextBlocks, nextCfg, nextKwp);
    setBudgetData(synced);
  };

  const updateAnalysisConfigField = <K extends keyof BudgetAnalysisConfig>(
    key: K,
    val: BudgetAnalysisConfig[K]
  ) => {
    const nextCfg = { ...analysisData, [key]: val };
    setAnalysisData(nextCfg);
    if (
      key === 'insuranceRatePct' ||
      key === 'warrantyRatePct' ||
      key === 'overheadMode' ||
      key === 'overheadRatePct' ||
      key === 'overheadFixedPerKwp' ||
      key === 'designIntegrationRatePct' ||
      key === 'miscRatePct'
    ) {
      setBudgetData(prev => recalculateV6ManagementFees(prev, nextCfg, capacityKwp));
    }
  };

  // 更新產品分類 / 容量 / 高低壓 / 供料至後端
  const handleUpdateProjectMeta = async (patch: {
    nextProduct?: BudgetProductCategoryId;
    nextKwp?: number;
    nextVoltage?: '低壓' | '高壓';
    nextEquip?: boolean;
  }) => {
    const pCat = patch.nextProduct ?? productCat;
    const kwp = patch.nextKwp ?? capacityKwp;
    const volt = patch.nextVoltage ?? (analysisData.voltageType || '低壓');
    const eq = patch.nextEquip ?? Boolean(analysisData.includesEquipment);

    setProductCat(pCat);
    setCapacityKwp(kwp);
    const nextCfg: BudgetAnalysisConfig = {
      ...analysisData,
      productCategory: pCat,
      voltageType: volt,
      includesEquipment: eq,
    };
    setAnalysisData(nextCfg);
    setBudgetData(prev => recalculateV6ManagementFees(prev, nextCfg, kwp));

    if (perm.canUpdate) {
      try {
        await axios.put(
          `/api/budget/${id}/meta`,
          {
            productCategory: pCat,
            capacityKwp: kwp,
            voltageType: volt,
            includesEquipment: eq,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
      } catch (e) {
        console.error('Meta update failed:', e);
      }
    }
  };

  // ==================== v6 工程公式快算工具動作 ====================
  const handleApplySteelFormula = () => {
    const rh = Math.max(0, Number(calcRhKg) || 0);
    const ck = Math.max(0, Number(calcCKg) || 0);
    const spec = SOLAR_BUDGET_PRODUCTS[productCat] || SOLAR_BUDGET_PRODUCTS.rooftop_flat;
    const plate = Math.round(rh * spec.connectionPlateRatio);
    const secRh = rh + plate;

    const next = budgetData.map((cat, idx) => {
      if (idx !== 0 && !cat.category.includes('鋼構')) return cat;
      return {
        ...cat,
        items: [
          { id: uid(), name: 'RH型鋼材料費用', unit: 'kg', quantity: rh, unit_price: 27, note: '素材總重' },
          {
            id: uid(),
            name: '接合及連接板(含鍍鋅)',
            unit: 'kg',
            quantity: plate,
            unit_price: 70,
            note: `RH重 × ${spec.connectionPlateRatio}`,
          },
          { id: uid(), name: 'RH型鋼一次加工費(含料損)', unit: 'kg', quantity: rh, unit_price: 3, note: '' },
          { id: uid(), name: 'RH型鋼二次加工費', unit: 'kg', quantity: secRh, unit_price: 10, note: '一次+連接板' },
          {
            id: uid(),
            name: 'RH型鋼熱浸鍍鋅費',
            unit: 'kg',
            quantity: secRh,
            unit_price: productCat.startsWith('fish_') ? 14 : 11,
            note: '',
          },
          { id: uid(), name: '高張力螺絲組(A325熱浸)', unit: '組', quantity: Math.round(rh * 0.03), unit_price: 67, note: 'RH重 × 0.03' },
          { id: uid(), name: 'C型鋼材料費', unit: 'kg', quantity: ck, unit_price: 28, note: '' },
          { id: uid(), name: 'C型鋼熱浸鍍鋅費', unit: 'kg', quantity: ck, unit_price: 17, note: '' },
          { id: uid(), name: 'C型鋼螺絲組', unit: '組', quantity: Math.round(ck * 0.15), unit_price: 12, note: 'C鋼重 × 0.15' },
          { id: uid(), name: '鋼構運輸費用', unit: 'kg', quantity: secRh + ck, unit_price: analysisData.isIsland ? 7 : 4, note: '' },
          { id: uid(), name: '不鏽鋼安全爬梯(含吊車)', unit: '座', quantity: Math.max(1, Math.round(capacityKwp / 300)), unit_price: 53000, note: '' },
          { id: uid(), name: '鋼構現場組立工資', unit: 'kWp', quantity: capacityKwp, unit_price: 1800, note: '' },
          { id: uid(), name: '吊車機具與五金另料', unit: 'kWp', quantity: capacityKwp, unit_price: 250, note: '' },
        ],
      };
    });
    applyBudgetUpdate(next);
  };

  const handleApplyFoundationFormula = () => {
    const n = Math.max(0, Number(calcPillars) || 0);
    const grout = calcV6NonShrinkGroutCost(n);
    const next = budgetData.map(cat => {
      if (!cat.category.includes('土建')) return cat;
      if (calcFoundationType === 'foundation_pad') {
        return {
          ...cat,
          items: [
            { id: uid(), name: '場鑄RC獨立基礎座-含工帶料(含預埋螺栓)', unit: '座', quantity: n, unit_price: 31500, note: 'v6基礎座標準' },
            { id: uid(), name: '水泥路面切割+開挖處復原', unit: '座', quantity: n, unit_price: 1000, note: '' },
            {
              id: uid(),
              name: '柱腳無收縮水泥饅頭(潤泰NSG710+鐵模+人工)',
              unit: '座',
              quantity: n,
              unit_price: grout.unitCostPerPillar || 1247,
              note: `v6無收縮精算約需 ${grout.bags} 包`,
            },
          ],
        };
      }
      if (calcFoundationType === 'pc_pile') {
        return {
          ...cat,
          items: [
            { id: uid(), name: '預力混凝土基樁(PC樁 400mm×9m)', unit: '座', quantity: n, unit_price: 12300, note: 'v6基樁版' },
            { id: uid(), name: '基樁打設與鑽掘工程', unit: '座', quantity: n, unit_price: 1800, note: '' },
            { id: uid(), name: '測量放樣與場內小搬運', unit: '座', quantity: n, unit_price: 450, note: '' },
            { id: uid(), name: '柱頭無收縮水泥與基礎螺絲組', unit: '座', quantity: n, unit_price: 2500, note: '' },
          ],
        };
      }
      return {
        ...cat,
        items: [
          { id: uid(), name: 'RC屋頂植筋基礎牙條螺栓組', unit: '座', quantity: n, unit_price: 2500, note: '' },
          { id: uid(), name: 'HILTI RE100 化學植筋膠', unit: '支', quantity: Math.ceil(n * 0.8), unit_price: 580, note: '' },
          {
            id: uid(),
            name: '柱腳無收縮水泥防水饅頭',
            unit: '座',
            quantity: n,
            unit_price: grout.unitCostPerPillar || 1247,
            note: 'v6無收縮精算',
          },
        ],
      };
    });
    applyBudgetUpdate(next);
  };

  const handleApplyMepAndCertFormula = (includeCctv = false) => {
    const isHV = analysisData.voltageType === '高壓';
    const hasHeavySteel = productCat !== 'rooftop_flat';
    const lvUnit = calcV6LowVoltagePanelUnitPrice(capacityKwp);

    const next = budgetData.map(cat => {
      if (cat.category.includes('盤體')) {
        const items = isHV
          ? [
              { id: uid(), name: '高壓併網盤體組(DS/MOF/GPT/VCB/TR)', unit: 'kWp', quantity: capacityKwp, unit_price: 4000, note: 'v6高壓標準' },
              { id: uid(), name: '低壓AC/DC分盤與接地箱', unit: 'kWp', quantity: capacityKwp, unit_price: 550, note: '' },
              { id: uid(), name: '監控箱+台電DREAMS設備', unit: '式', quantity: 1, unit_price: 219000, note: '' },
              { id: uid(), name: '設備RC基礎台+雨遮支架+吊運費', unit: '式', quantity: 1, unit_price: 85000, note: '' },
            ]
          : [
              { id: uid(), name: '低壓盤體組(含kWH箱/AC盤/監控箱)', unit: 'kWp', quantity: capacityKwp, unit_price: lvUnit, note: `v6級距 $${lvUnit}/kWp` },
              { id: uid(), name: '台電DREAMS監控設備(≥100kW)', unit: '式', quantity: capacityKwp >= 100 ? 1 : 0, unit_price: 89000, note: '' },
              { id: uid(), name: '逆變器雨遮支架+運輸吊掛費', unit: '式', quantity: 1, unit_price: 42000, note: '' },
            ];
        if (includeCctv) {
          items.push({
            id: uid(),
            name: '案場8鏡頭監視器設備組(主機+10TB硬碟+POE+五金施工)',
            unit: '式',
            quantity: 1,
            unit_price: 79000,
            note: 'v6監視器分頁標準成本(報價$94,000)',
          });
        }
        return { ...cat, items };
      }
      if (cat.category.includes('簽證')) {
        return {
          ...cat,
          items: [
            {
              id: uid(),
              name: '機電技師簽證費',
              unit: '式',
              quantity: 1,
              unit_price: calcV6MepCertFee(capacityKwp, isHV),
              note: isHV ? 'v6高壓含繪圖公式' : 'v6低壓公式 (kW×2500+50萬)×10.5%×50%',
            },
            {
              id: uid(),
              name: '結構技師簽證費(含計算書)',
              unit: '式',
              quantity: 1,
              unit_price: calcV6StructCertFee(capacityKwp, hasHeavySteel),
              note: '',
            },
            { id: uid(), name: '台電與公部門跑照費', unit: 'kWp', quantity: capacityKwp, unit_price: 200, note: '' },
            ...(isHV ? [{ id: uid(), name: '台電高壓審查與系統衝擊分析費', unit: '式', quantity: 1, unit_price: 85000, note: '' }] : []),
          ],
        };
      }
      return cat;
    });
    applyBudgetUpdate(next);
  };

  const handleResetToV6ProductTemplate = () => {
    if (!confirm(`確定要依【${SOLAR_BUDGET_PRODUCTS[productCat].shortName} · ${capacityKwp} kWp】重新套用 v6 標準公式母版嗎？（目前編輯中的細項將被覆蓋）`)) {
      return;
    }
    const gen = generateV6ProductBudgetTemplate({
      productCategory: productCat,
      capacityKwp,
      voltageType: analysisData.voltageType || '低壓',
      includesEquipment: analysisData.includesEquipment ?? true,
      isIsland: analysisData.isIsland ?? false,
      analysisConfig: analysisData,
    });
    setBudgetData(gen.budgetItems);
    setQuotationData(gen.quotationItems);
  };

  // ==================== 從歷史實績參考抽屜「整案或單大項」套用 ====================
  const handleApplyWholeHistoricalCase = (ref: HistoricalReferenceCase) => {
    if (
      !confirm(
        `確定要引用歷史實績「${ref.site_name} (${ref.capacity_kwp} kWp)」並自動按本案 ${capacityKwp} kWp 等比例換算帶入全部預算明細嗎？`
      )
    ) {
      return;
    }
    const built = buildBudgetFromHistoricalCase(ref, capacityKwp, analysisData);
    setBudgetData(built.budgetItems);
    setAnalysisData(built.analysisConfig);
  };

  const handleApplySingleHistoricalCategory = (
    ref: HistoricalReferenceCase,
    refCat: HistoricalReferenceCase['categories'][number]
  ) => {
    const scaledFull = buildBudgetFromHistoricalCase(ref, capacityKwp, analysisData);
    const matchedScaledCat = scaledFull.budgetItems.find(c => c.category === refCat.category);
    if (!matchedScaledCat) return;

    const next = budgetData.map(c =>
      c.category === refCat.category ? { ...c, items: matchedScaledCat.items } : c
    );
    applyBudgetUpdate(next);
  };

  // ==================== 一般列新增 / 修改 / 刪除 ====================
  const addCategory = (data: BudgetCategoryBlock[], isBudget: boolean) => {
    const catName = window.prompt('請輸入新類別名稱');
    if (!catName) return;
    const next = [...data, { id: uid(), category: catName, items: [] }];
    if (isBudget) applyBudgetUpdate(next);
    else setQuotationData(next);
  };

  const addItem = (categoryId: string, data: BudgetCategoryBlock[], isBudget: boolean) => {
    const next = data.map(cat =>
      cat.id === categoryId
        ? {
            ...cat,
            items: [...cat.items, { id: uid(), name: '', unit: '式', quantity: 1, unit_price: 0, note: '' }],
          }
        : cat
    );
    if (isBudget) applyBudgetUpdate(next);
    else setQuotationData(next);
  };

  const updateItem = (
    categoryId: string,
    itemId: string,
    field: keyof BudgetCategoryBlock['items'][number],
    value: any,
    data: BudgetCategoryBlock[],
    isBudget: boolean
  ) => {
    const next = data.map(cat =>
      cat.id === categoryId
        ? {
            ...cat,
            items: cat.items.map(it => (it.id === itemId ? { ...it, [field]: value } : it)),
          }
        : cat
    );
    if (isBudget) applyBudgetUpdate(next);
    else setQuotationData(next);
  };

  const removeItem = (categoryId: string, itemId: string, data: BudgetCategoryBlock[], isBudget: boolean) => {
    const next = data.map(cat =>
      cat.id === categoryId ? { ...cat, items: cat.items.filter(it => it.id !== itemId) } : cat
    );
    if (isBudget) applyBudgetUpdate(next);
    else setQuotationData(next);
  };

  // ==================== 報價單連動與目標淨利反推 ====================
  const costAnalysis = useMemo(
    () => computeV6CostAnalysis(budgetData, quotationData, capacityKwp, analysisData),
    [budgetData, quotationData, capacityKwp, analysisData]
  );

  const copyFromBudgetWithMultiplier = (mult = priceMultiplier, skipConfirm = false) => {
    if (!skipConfirm && !confirm(`確定要依預算書各分項成本 × ${mult} 倍重新計算客戶報價單嗎？`)) return;
    setQuotationData(generateQuotationFromBudget(budgetData, capacityKwp, mult));
  };

  const handleSolveTargetNetMargin = () => {
    const targetPct = Number(targetNetMarginInput);
    if (!Number.isFinite(targetPct) || targetPct < 0 || targetPct >= 75) {
      return alert('請輸入合理的目標稅後淨利率 (0% ~ 70%)');
    }
    const solved = solveQuoteForTargetNetMargin(costAnalysis, analysisData, targetPct);
    if (!solved) {
      return alert('目標淨利率過高，無法反推有效報價');
    }
    setPriceMultiplier(solved.requiredMultiplier);
    setQuotationData(generateQuotationFromBudget(budgetData, capacityKwp, solved.requiredMultiplier));
  };

  // ==================== 儲存 / 存入歷史參考庫 / 匯出 Excel ====================
  const saveAllDraft = async (silent = false) => {
    setSavingDraft(true);
    try {
      const budgetTotal = budgetData.reduce(
        (acc, cat) =>
          acc +
          (cat.items || []).reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0),
        0
      );
      const quoteTotal = quotationData.reduce(
        (acc, cat) =>
          acc +
          (cat.items || []).reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0),
        0
      );

      await Promise.all([
        axios.post(
          `/api/budget/${id}/budget-book`,
          {
            items: budgetData,
            total_amount: budgetTotal,
            notes: budgetNotes,
            analysis_data: { ...analysisData, productCategory: productCat },
          },
          { headers: { Authorization: `Bearer ${token}` } }
        ),
        axios.post(
          `/api/budget/${id}/quotation`,
          {
            items: quotationData,
            total_price: quoteTotal,
            notes: quotationNotes,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        ),
      ]);
      if (!silent) alert('工程預算書、客戶報價單與成本分析參數已全部儲存！');
    } catch (error) {
      if (!silent) alert('儲存失敗');
      throw error;
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSaveToHistoricalReferenceDb = async () => {
    setSavingToRefDb(true);
    try {
      await saveAllDraft(true);
      const res = await axios.post(
        `/api/budget/${id}/save-as-reference`,
        {
          productCategory: productCat,
          capacityKwp,
          voltageType: analysisData.voltageType,
          includesEquipment: analysisData.includesEquipment,
          notes: budgetNotes,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      alert(res.data?.message || '已成功保存至歷史預算參考庫！');
      const refsRes = await axios.get('/api/budget/references', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRefCases(Array.isArray(refsRes.data?.cases) ? refsRes.data.cases : []);
      setStatsByProduct(refsRes.data?.statsByProduct || {});
    } catch (err: any) {
      alert(err?.response?.data?.error || '保存至歷史參考庫失敗');
    } finally {
      setSavingToRefDb(false);
    }
  };

  const handleExportV6Excel = async () => {
    setExportingExcel(true);
    try {
      if (perm.canUpdate) await saveAllDraft(true);
      const res = await axios.get(`/api/budget/${id}/export-excel`, {
        responseType: 'blob',
        headers: { Authorization: `Bearer ${token}` },
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const title =
        [ticket?.lead?.company, ticket?.lead?.site_name || ticket?.lead?.name].filter(Boolean).join('_') ||
        '工程預算案';
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${title}_工程預算與成本分析總表_v6.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    } catch (err) {
      alert('匯出三合一 Excel 失敗');
    } finally {
      setExportingExcel(false);
    }
  };

  const completeTicket = async () => {
    if (!confirm('完成後將標記為已完成並回拋給業務端，確定要完成嗎？')) return;
    try {
      await saveAllDraft(true);
      await axios.post(`/api/budget/${id}/complete`, {}, { headers: { Authorization: `Bearer ${token}` } });
      alert('已完成預算與報價作業！');
      navigate('/budget');
    } catch (error) {
      alert('回拋失敗');
    }
  };

  if (!ticket) return <div className="p-8 text-center text-slate-500">載入預算書中...</div>;

  const isBudgetTab = activeTab === 'budget';
  const currentData = isBudgetTab ? budgetData : quotationData;
  const currentTotal = currentData.reduce(
    (acc, cat) =>
      acc +
      (cat.items || []).reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0),
    0
  );
  const titleName =
    [ticket.lead?.company, ticket.lead?.site_name || ticket.lead?.name].filter(Boolean).join(' - ') ||
    '工程預算案';
  const isStandalone = Boolean(analysisData && (ticket.budgetBook?.analysis_data as any)?.isStandaloneBudget);

  return (
    <div className="space-y-4 pb-16">
      {/* 1. 頂部導覽與動作列 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate('/budget')}
            className="p-2 bg-white border border-slate-200 rounded-xl shadow-2xs hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft size={18} className="text-slate-600" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">{titleName}</h1>
            <p className="text-xs text-slate-500">
              負責業務：{ticket.lead?.assignee?.name || '-'}
              {analysisData.referencedCaseName && (
                <span className="ml-2 text-indigo-600 font-bold">
                  ｜ 📚 底稿參考：{analysisData.referencedCaseName}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsRefDrawerOpen(prev => !prev)}
            className={clsx(
              'h-9 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition-colors cursor-pointer',
              isRefDrawerOpen
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
            )}
          >
            <Database size={14} />
            {isRefDrawerOpen ? '收合歷史對照' : `歷史實績對照 (${matchingRefCases.length})`}
          </button>

          <button
            type="button"
            disabled={exportingExcel}
            onClick={handleExportV6Excel}
            className="h-9 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download size={14} className="text-sky-600" />
            {exportingExcel ? '匯出中...' : '匯出三合一 Excel'}
          </button>

          {perm.canCreate && (
            <button
              type="button"
              disabled={savingToRefDb}
              onClick={handleSaveToHistoricalReferenceDb}
              title="將本案目前編列的預算結構存入六大產品歷史參考庫，供日後新案參考"
              className="h-9 px-3 rounded-xl bg-white hover:bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <BookmarkPlus size={14} className="text-amber-600" />
              {savingToRefDb ? '入庫中...' : '存入歷史參考庫'}
            </button>
          )}

          {perm.canUpdate && (
            <>
              <button
                type="button"
                disabled={savingDraft}
                onClick={() => saveAllDraft(false)}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Save size={14} /> {savingDraft ? '儲存中...' : '儲存草稿'}
              </button>

              {ticket.budget_status !== '已完成' && (
                <button
                  type="button"
                  onClick={completeTicket}
                  className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Send size={14} /> {isStandalone ? '標記預算定案' : '完成並回拋業務'}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* 2. 六大產品分類 × 案場核心條件橫幅（可即時切換並對照同產品歷史行情） */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500">六大產品分類：</span>
            <select
              value={productCat}
              disabled={!perm.canUpdate}
              onChange={e => handleUpdateProjectMeta({ nextProduct: e.target.value as BudgetProductCategoryId })}
              className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-extrabold text-slate-800 bg-slate-50 outline-none focus:border-indigo-500"
            >
              {Object.values(SOLAR_BUDGET_PRODUCTS).map(p => (
                <option key={p.id} value={p.id}>
                  {p.shortName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500">設置容量：</span>
            <input
              type="number"
              step="0.01"
              min="1"
              disabled={!perm.canUpdate}
              value={capacityKwp}
              onChange={e => setCapacityKwp(Math.max(1, Number(e.target.value) || 1))}
              onBlur={() => handleUpdateProjectMeta({ nextKwp: capacityKwp })}
              className="w-24 h-8 px-2.5 rounded-lg border border-slate-300 text-xs font-mono font-extrabold text-slate-900 text-right outline-none focus:border-indigo-500"
            />
            <span className="text-xs font-bold text-slate-600">kWp</span>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
            {(['低壓', '高壓'] as const).map(v => (
              <button
                key={v}
                type="button"
                disabled={!perm.canUpdate}
                onClick={() => handleUpdateProjectMeta({ nextVoltage: v })}
                className={clsx(
                  'px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer',
                  analysisData.voltageType === v ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500'
                )}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
            <button
              type="button"
              disabled={!perm.canUpdate}
              onClick={() => handleUpdateProjectMeta({ nextEquip: true })}
              className={clsx(
                'px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer',
                analysisData.includesEquipment ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500'
              )}
            >
              含設備
            </button>
            <button
              type="button"
              disabled={!perm.canUpdate}
              onClick={() => handleUpdateProjectMeta({ nextEquip: false })}
              className={clsx(
                'px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer',
                !analysisData.includesEquipment ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-500'
              )}
            >
              業主供料
            </button>
          </div>

          {!isStandalone && (
            <button
              type="button"
              onClick={() => setShowLeftReqSheet(prev => !prev)}
              className="h-8 px-2.5 rounded-lg border border-purple-200 bg-purple-50 text-purple-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ClipboardList size={13} />
              {showLeftReqSheet ? '隱藏業務需求表' : '檢視業務需求表'}
            </button>
          )}
        </div>

        {/* 即時損益與同產品歷史行情快速對照指標 */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
            本案預算：
            <strong className="font-mono text-slate-900 ml-1">
              ${Math.round(costAnalysis.totalBudgetBookUntaxed / capacityKwp).toLocaleString()}/kWp
            </strong>
          </div>
          {productBenchmark && productBenchmark.count > 0 && (
            <div className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
              同類歷史均值：
              <strong className="font-mono ml-1">
                $
                {(analysisData.includesEquipment
                  ? productBenchmark.withEquipmentAvgPerKwp || productBenchmark.avgCostPerKwp
                  : productBenchmark.withoutEquipmentAvgPerKwp || productBenchmark.avgCostPerKwp
                ).toLocaleString()}
                /kWp
              </strong>
            </div>
          )}
          <div
            className={clsx(
              'px-2.5 py-1 rounded-lg font-bold border',
              costAnalysis.netProfitPercent < 5
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-indigo-50 text-indigo-800 border-indigo-200'
            )}
          >
            預估稅後淨利：
            <strong className="font-mono ml-1">{costAnalysis.netProfitPercent.toFixed(2)}%</strong>
          </div>
        </div>
      </div>

      {/* 若使用者點開檢視原始業務需求單 */}
      {showLeftReqSheet && (
        <div className="bg-white rounded-2xl border border-purple-200 p-5 shadow-xs">
          <div className="flex items-center justify-between border-b pb-3 mb-4">
            <h3 className="font-extrabold text-slate-800 flex items-center gap-2 text-sm">
              <Building2 size={16} className="text-purple-600" /> 業務端客戶需求單完整內容
            </h3>
            <button
              type="button"
              onClick={() => setShowLeftReqSheet(false)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              收合 ✕
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto pr-2">
            <RequirementForm initialData={ticket} mode="view" />
          </div>
        </div>
      )}

      {/* 3. 主工作台（左：預算書 / 報價單 / v6 成本分析；右：可開關歷史實績對照抽屜） */}
      <div className="flex flex-col xl:flex-row gap-4 items-start">
        <div className="flex-1 min-w-0 w-full bg-white rounded-2xl shadow-2xs border border-slate-200 overflow-hidden">
          {/* 三大分頁 Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 p-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('budget')}
                className={clsx(
                  'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer',
                  activeTab === 'budget'
                    ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                )}
              >
                <FileSpreadsheet size={16} />
                1. 工程預算書
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('quotation')}
                className={clsx(
                  'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer',
                  activeTab === 'quotation'
                    ? 'bg-white text-purple-700 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                )}
              >
                <FileSpreadsheet size={16} />
                2. 客戶報價單
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('analysis')}
                className={clsx(
                  'flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer',
                  activeTab === 'analysis'
                    ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                )}
              >
                <TrendingUp size={16} />
                3. 專案成本分析表 (v6)
              </button>
            </div>

            {activeTab === 'budget' && perm.canUpdate && (
              <div className="flex items-center gap-2 pr-1">
                <button
                  type="button"
                  onClick={() => setShowCalcPanel(prev => !prev)}
                  className={clsx(
                    'px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 border transition-colors cursor-pointer',
                    showCalcPanel
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                  )}
                >
                  <Wrench size={13} />
                  v6 工程公式快算工具
                </button>
                <button
                  type="button"
                  onClick={handleResetToV6ProductTemplate}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  title="依目前所選六大產品與容量重新帶入 v6 標準母版"
                >
                  <Zap size={12} className="text-amber-500" /> 套用產品標準母版
                </button>
              </div>
            )}
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            {/* ==================== Tab 3: v6 雙視角專案成本分析表 ==================== */}
            {activeTab === 'analysis' ? (
              <div className="space-y-5">
                {/* 費率參數微調區 */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="text-xs font-extrabold text-slate-800 flex items-center justify-between">
                    <span>⚙️ v6 成本分析與管理費率參數設定（調整後即時重算預算書「拾、管理費」與淨利）</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                      <label className="block text-[11px] text-slate-500 mb-1">開發費 ($/kWp)</label>
                      <input
                        type="number"
                        value={analysisData.developmentFeeUnitPrice}
                        onChange={e => updateAnalysisConfigField('developmentFeeUnitPrice', Number(e.target.value) || 0)}
                        className="w-full font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                      />
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                      <label className="block text-[11px] text-slate-500 mb-1">工程保險 (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={analysisData.insuranceRatePct}
                        onChange={e => updateAnalysisConfigField('insuranceRatePct', Number(e.target.value) || 0)}
                        className="w-full font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                      />
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                      <label className="block text-[11px] text-slate-500 mb-1">工程保固 (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={analysisData.warrantyRatePct}
                        onChange={e => updateAnalysisConfigField('warrantyRatePct', Number(e.target.value) || 0)}
                        className="w-full font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                      />
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                      <label className="block text-[11px] text-slate-500 mb-1">管銷模式</label>
                      <select
                        value={analysisData.overheadMode}
                        onChange={e => updateAnalysisConfigField('overheadMode', e.target.value as any)}
                        className="w-full font-bold text-slate-800 bg-transparent outline-none"
                      >
                        <option value="percent">百分比(%)</option>
                        <option value="per_kwp">固定$/kWp</option>
                      </select>
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        {analysisData.overheadMode === 'per_kwp' ? '管銷($/kWp)' : '內部管銷(%)'}
                      </label>
                      {analysisData.overheadMode === 'per_kwp' ? (
                        <input
                          type="number"
                          value={analysisData.overheadFixedPerKwp}
                          onChange={e => updateAnalysisConfigField('overheadFixedPerKwp', Number(e.target.value) || 0)}
                          className="w-full font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                        />
                      ) : (
                        <input
                          type="number"
                          step="0.5"
                          value={analysisData.overheadRatePct}
                          onChange={e => updateAnalysisConfigField('overheadRatePct', Number(e.target.value) || 0)}
                          className="w-full font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                        />
                      )}
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                      <label className="block text-[11px] text-slate-500 mb-1">設計整合 (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={analysisData.designIntegrationRatePct}
                        onChange={e =>
                          updateAnalysisConfigField('designIntegrationRatePct', Number(e.target.value) || 0)
                        }
                        className="w-full font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                      />
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                      <label className="block text-[11px] text-slate-500 mb-1">雜項費用 (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={analysisData.miscRatePct}
                        onChange={e => updateAnalysisConfigField('miscRatePct', Number(e.target.value) || 0)}
                        className="w-full font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                      />
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                      <label className="block text-[11px] text-slate-500 mb-1">風險% / 營所稅%</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.5"
                          value={analysisData.riskEvalRatePct}
                          onChange={e => updateAnalysisConfigField('riskEvalRatePct', Number(e.target.value) || 0)}
                          className="w-1/2 font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                        />
                        <span>/</span>
                        <input
                          type="number"
                          step="0.5"
                          value={analysisData.incomeTaxRatePct}
                          onChange={e => updateAnalysisConfigField('incomeTaxRatePct', Number(e.target.value) || 0)}
                          className="w-1/2 font-mono font-bold text-slate-900 border-b border-slate-300 outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* v6 性質別拆解卡片 (材料 vs 工資機具 vs 簽證規費) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-semibold">① 材料設備成本合計</div>
                    <div className="text-base font-black text-slate-900 font-mono mt-0.5">
                      ${Math.round(costAnalysis.materialCostTotal).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      ${Math.round(costAnalysis.materialCostTotal / capacityKwp).toLocaleString()} / kWp
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-semibold">② 施工工資與吊裝機具</div>
                    <div className="text-base font-black text-slate-900 font-mono mt-0.5">
                      ${Math.round(costAnalysis.laborAndEquipCostTotal).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      ${Math.round(costAnalysis.laborAndEquipCostTotal / capacityKwp).toLocaleString()} / kWp
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-slate-500 font-semibold">③ 技師簽證與台電規費</div>
                    <div className="text-base font-black text-slate-900 font-mono mt-0.5">
                      ${Math.round(costAnalysis.certAndPermitCostTotal).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      ${Math.round(costAnalysis.certAndPermitCostTotal / capacityKwp).toLocaleString()} / kWp
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200">
                    <div className="text-indigo-700 font-bold">(J) 預估稅後淨利 / 淨利率</div>
                    <div className="text-base font-black text-indigo-900 font-mono mt-0.5">
                      ${Math.round(costAnalysis.netProfitJ).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-indigo-700 font-mono font-bold">
                      {costAnalysis.netProfitPercent.toFixed(2)}% （${Math.round(costAnalysis.netProfitJ / capacityKwp).toLocaleString()}/kWp）
                    </div>
                  </div>
                </div>

                {/* 完整損益分析大表 */}
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-100 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-extrabold">財務損益與工程大項結構 (對齊總表_20261204_v6)</th>
                        <th className="px-4 py-3 font-extrabold text-right">未稅總金額</th>
                        <th className="px-4 py-3 font-extrabold text-right">每 kWp 單價</th>
                        <th className="px-4 py-3 font-extrabold text-right">同類歷史參考</th>
                        <th className="px-4 py-3 font-extrabold text-right">佔收入 %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr className="bg-emerald-50/60 font-extrabold text-slate-900">
                        <td className="px-4 py-3">(A) 預估收入 (客戶報價單未稅總額)</td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-700">
                          ${Math.round(costAnalysis.incomeA).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-700">
                          ${Math.round(costAnalysis.incomeA / capacityKwp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-400">—</td>
                        <td className="px-4 py-3 text-right font-mono">100.00%</td>
                      </tr>

                      {costAnalysis.categoryTotals.map(ct => {
                        const histBench = productBenchmark?.categoryBenchmarks?.[ct.category] || 0;
                        return (
                          <tr key={ct.category} className="hover:bg-slate-50 text-slate-600">
                            <td className="px-4 py-2 pl-8">├ {ct.category}</td>
                            <td className="px-4 py-2 text-right font-mono">${Math.round(ct.amount).toLocaleString()}</td>
                            <td className="px-4 py-2 text-right font-mono">${Math.round(ct.perKwp).toLocaleString()}</td>
                            <td className="px-4 py-2 text-right font-mono text-slate-400">
                              {histBench > 0 ? `$${histBench.toLocaleString()}/kW` : '—'}
                            </td>
                            <td className="px-4 py-2 text-right font-mono text-slate-400">
                              {ct.pctOfIncome.toFixed(2)}%
                            </td>
                          </tr>
                        );
                      })}

                      {[
                        { label: `├ 開發費 ($${analysisData.developmentFeeUnitPrice}/kWp)`, v: costAnalysis.developmentFee },
                        { label: `├ 雜項費用 (${analysisData.miscRatePct}%)`, v: costAnalysis.miscFee },
                        { label: `└ 工程保險 (${analysisData.insuranceRatePct}%)`, v: costAnalysis.insuranceFee },
                      ].map(row => (
                        <tr key={row.label} className="hover:bg-slate-50 text-slate-600">
                          <td className="px-4 py-2 pl-8">{row.label}</td>
                          <td className="px-4 py-2 text-right font-mono">${Math.round(row.v).toLocaleString()}</td>
                          <td className="px-4 py-2 text-right font-mono">${Math.round(row.v / capacityKwp).toLocaleString()}</td>
                          <td className="px-4 py-2 text-right text-slate-400">—</td>
                          <td className="px-4 py-2 text-right font-mono text-slate-400">
                            {costAnalysis.incomeA > 0 ? `${((row.v / costAnalysis.incomeA) * 100).toFixed(2)}%` : '0.00%'}
                          </td>
                        </tr>
                      ))}

                      <tr className="bg-orange-50/70 font-extrabold text-slate-900">
                        <td className="px-4 py-3">(B) 營業成本總計</td>
                        <td className="px-4 py-3 text-right font-mono text-orange-700">
                          ${Math.round(costAnalysis.operatingCostB).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-orange-700">
                          ${Math.round(costAnalysis.operatingCostB / capacityKwp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                          {productBenchmark?.avgCostPerKwp ? `均值 $${productBenchmark.avgCostPerKwp.toLocaleString()}` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {costAnalysis.incomeA > 0
                            ? `${((costAnalysis.operatingCostB / costAnalysis.incomeA) * 100).toFixed(2)}%`
                            : '0.00%'}
                        </td>
                      </tr>

                      <tr className="bg-blue-50/70 font-extrabold text-blue-900">
                        <td className="px-4 py-3">(F) 營業毛利 = (A) - (B)</td>
                        <td className="px-4 py-3 text-right font-mono">
                          ${Math.round(costAnalysis.grossProfitF).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          ${Math.round(costAnalysis.grossProfitF / capacityKwp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">—</td>
                        <td className="px-4 py-3 text-right font-mono">{costAnalysis.grossMarginPct.toFixed(2)}%</td>
                      </tr>

                      {[
                        { label: `├ 工程設計技術整合費 (${analysisData.designIntegrationRatePct}%)`, v: costAnalysis.designIntegrationFee },
                        { label: `├ 工程保固 (${analysisData.warrantyRatePct}%)`, v: costAnalysis.warrantyFee },
                        {
                          label:
                            analysisData.overheadMode === 'per_kwp'
                              ? `├ 內部管銷 ($${analysisData.overheadFixedPerKwp}/kWp)`
                              : `├ 內部管銷 (${analysisData.overheadRatePct}%)`,
                          v: costAnalysis.internalOverhead,
                        },
                        { label: `└ 風險評估費 (報價 × ${analysisData.riskEvalRatePct}%)`, v: costAnalysis.riskEvalFee },
                      ].map(row => (
                        <tr key={row.label} className="hover:bg-slate-50 text-slate-600">
                          <td className="px-4 py-2 pl-8">{row.label}</td>
                          <td className="px-4 py-2 text-right font-mono">${Math.round(row.v).toLocaleString()}</td>
                          <td className="px-4 py-2 text-right font-mono">${Math.round(row.v / capacityKwp).toLocaleString()}</td>
                          <td className="px-4 py-2 text-right text-slate-400">—</td>
                          <td className="px-4 py-2 text-right font-mono text-slate-400">
                            {costAnalysis.incomeA > 0 ? `${((row.v / costAnalysis.incomeA) * 100).toFixed(2)}%` : '0.00%'}
                          </td>
                        </tr>
                      ))}

                      <tr className="bg-orange-50/60 font-extrabold text-slate-900">
                        <td className="px-4 py-3">(G) 營業費用總計</td>
                        <td className="px-4 py-3 text-right font-mono text-orange-700">
                          ${Math.round(costAnalysis.operatingExpG).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-orange-700">
                          ${Math.round(costAnalysis.operatingExpG / capacityKwp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">—</td>
                        <td className="px-4 py-3 text-right font-mono">
                          {costAnalysis.incomeA > 0
                            ? `${((costAnalysis.operatingExpG / costAnalysis.incomeA) * 100).toFixed(2)}%`
                            : '0.00%'}
                        </td>
                      </tr>

                      <tr className="bg-blue-50/60 font-extrabold text-blue-900">
                        <td className="px-4 py-3">(H) 營業淨利 = (F) - (G)</td>
                        <td className="px-4 py-3 text-right font-mono">
                          ${Math.round(costAnalysis.operatingNetProfitH).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          ${Math.round(costAnalysis.operatingNetProfitH / capacityKwp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">—</td>
                        <td className="px-4 py-3 text-right font-mono">
                          {costAnalysis.operatingNetMarginPct.toFixed(2)}%
                        </td>
                      </tr>

                      <tr className="text-slate-700 font-bold">
                        <td className="px-4 py-3">(I) 營所稅 (報價 × {analysisData.incomeTaxRatePct}%)</td>
                        <td className="px-4 py-3 text-right font-mono">
                          ${Math.round(costAnalysis.incomeTaxI).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          ${Math.round(costAnalysis.incomeTaxI / capacityKwp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">—</td>
                        <td className="px-4 py-3 text-right font-mono">{analysisData.incomeTaxRatePct.toFixed(2)}%</td>
                      </tr>

                      <tr className="bg-indigo-100/80 font-black text-indigo-950 text-sm sm:text-base">
                        <td className="px-4 py-4">(J) 稅後淨利 = (H) - (I)</td>
                        <td className="px-4 py-4 text-right font-mono">
                          ${Math.round(costAnalysis.netProfitJ).toLocaleString()}
                        </td>
                        <td className="px-4 py-4 text-right font-mono">
                          ${Math.round(costAnalysis.netProfitJ / capacityKwp).toLocaleString()}
                        </td>
                        <td className="px-4 py-4 text-right">—</td>
                        <td className="px-4 py-4 text-right font-mono">{costAnalysis.netProfitPercent.toFixed(2)}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* ==================== Tab 1 & 2: 工程預算書 / 客戶報價單 ==================== */
              <>
                {/* v6 工程公式快算面板 (僅工程預算書展開時顯示) */}
                {isBudgetTab && showCalcPanel && perm.canUpdate && (
                  <div className="rounded-xl bg-indigo-50/60 border border-indigo-200 p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-indigo-900 flex items-center gap-1.5">
                        <Wrench size={14} /> 總表_20261204_v6 工程參數快算器（點擊套用將自動更新對應工程大項與管理費）
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCalcPanel(false)}
                        className="text-indigo-500 hover:text-indigo-800 font-bold cursor-pointer"
                      >
                        收合 ✕
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                      {/* 1. 鋼構連動 */}
                      <div className="bg-white rounded-xl p-3 border border-indigo-100 space-y-2">
                        <div className="font-extrabold text-slate-800">① 壹、鋼構重量連動鏈</div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] text-slate-500">RH型鋼素材重(kg)</label>
                            <input
                              type="number"
                              value={calcRhKg}
                              onChange={e => setCalcRhKg(e.target.value)}
                              className="w-full h-8 px-2 rounded border border-slate-300 font-mono"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-slate-500">C型鋼總重(kg)</label>
                            <input
                              type="number"
                              value={calcCKg}
                              onChange={e => setCalcCKg(e.target.value)}
                              className="w-full h-8 px-2 rounded border border-slate-300 font-mono"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleApplySteelFormula}
                          className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                        >
                          推算連接板/加工/鍍鋅/螺絲/組立
                        </button>
                      </div>

                      {/* 2. 土建基礎三版本 */}
                      <div className="bg-white rounded-xl p-3 border border-indigo-100 space-y-2">
                        <div className="font-extrabold text-slate-800">② 肆、土建基礎與無收縮精算</div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] text-slate-500">基礎型式</label>
                            <select
                              value={calcFoundationType}
                              onChange={e => setCalcFoundationType(e.target.value as any)}
                              className="w-full h-8 px-1.5 rounded border border-slate-300 font-bold"
                            >
                              <option value="foundation_pad">場鑄基礎座</option>
                              <option value="pc_pile">PC預力基樁</option>
                              <option value="rebar_anchor">屋頂植筋墩</option>
                            </select>
                          </div>
                          <div>
                            <label className="text-[11px] text-slate-500">總柱數/座數</label>
                            <input
                              type="number"
                              value={calcPillars}
                              onChange={e => setCalcPillars(e.target.value)}
                              className="w-full h-8 px-2 rounded border border-slate-300 font-mono"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleApplyFoundationFormula}
                          className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          套用土建與v6無收縮饅頭公式
                        </button>
                      </div>

                      {/* 3. 盤體級距與技師簽證公式 */}
                      <div className="bg-white rounded-xl p-3 border border-indigo-100 space-y-2">
                        <div className="font-extrabold text-slate-800">③ 盤體級距、技師簽證與監視器</div>
                        <p className="text-[11px] text-slate-500">
                          依 <strong>{capacityKwp} kWp · {analysisData.voltageType}</strong> 自動查表盤體單價與機電簽證公式{' '}
                          <code className="font-mono text-indigo-700">
                            ${calcV6MepCertFee(capacityKwp, analysisData.voltageType === '高壓').toLocaleString()}
                          </code>
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleApplyMepAndCertFormula(false)}
                            className="py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer"
                          >
                            重算盤體與簽證
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApplyMepAndCertFormula(true)}
                            className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
                          >
                            +含8鏡監視器組
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 報價單專用工具列：倍率帶入 + 目標稅後淨利率反推報價 */}
                {!isBudgetTab && (
                  <div className="rounded-xl bg-purple-50/70 border border-purple-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-700">預算加成倍率：</span>
                        <input
                          type="number"
                          step="0.01"
                          value={priceMultiplier}
                          onChange={e => setPriceMultiplier(Number(e.target.value) || 1)}
                          className="w-20 h-8 px-2 rounded-lg border border-purple-300 bg-white font-mono font-bold text-right"
                        />
                        {perm.canUpdate && (
                          <button
                            type="button"
                            onClick={() => copyFromBudgetWithMultiplier(priceMultiplier, false)}
                            className="h-8 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold cursor-pointer"
                          >
                            依倍率從預算書帶入
                          </button>
                        )}
                      </div>

                      {perm.canUpdate && (
                        <div className="flex items-center gap-1.5 pl-3 border-l border-purple-200">
                          <Target size={14} className="text-indigo-600" />
                          <span className="font-bold text-slate-700">目標稅後淨利率：</span>
                          <input
                            type="number"
                            step="0.5"
                            value={targetNetMarginInput}
                            onChange={e => setTargetNetMarginInput(e.target.value)}
                            className="w-16 h-8 px-2 rounded-lg border border-indigo-300 bg-white font-mono font-bold text-right"
                          />
                          <span className="font-bold">%</span>
                          <button
                            type="button"
                            onClick={handleSolveTargetNetMargin}
                            className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                          >
                            反推最佳報價並套用
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 font-bold">
                      <span className="text-slate-600">目前預估稅後淨利：</span>
                      <span
                        className={clsx(
                          'px-2.5 py-1 rounded-full font-mono',
                          costAnalysis.netProfitPercent < 5
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-800'
                        )}
                      >
                        {costAnalysis.netProfitPercent.toFixed(2)}% （$
                        {Math.round(costAnalysis.netProfitJ).toLocaleString()}）
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-800">
                    {isBudgetTab ? '十大工程大項預算明細編列' : '客戶報價單明細編列'}
                  </h2>
                  {perm.canCreate && (
                    <button
                      type="button"
                      onClick={() => addCategory(currentData, isBudgetTab)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={14} /> 新增工程大項
                    </button>
                  )}
                </div>

                {/* 各大項明細卡片 */}
                <div className="space-y-5">
                  {currentData.map(cat => {
                    const catSum = (cat.items || []).reduce(
                      (s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
                      0
                    );
                    const catPerKwp = capacityKwp > 0 ? Math.round(catSum / capacityKwp) : 0;
                    const histCatPerKwp = isBudgetTab
                      ? productBenchmark?.categoryBenchmarks?.[cat.category] || 0
                      : 0;
                    const diffPct =
                      histCatPerKwp > 0 && catPerKwp > 0
                        ? Math.round(((catPerKwp - histCatPerKwp) / histCatPerKwp) * 100)
                        : null;

                    return (
                      <div key={cat.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                        <div className="bg-slate-100/90 px-4 py-2.5 flex flex-wrap justify-between items-center gap-2 border-b border-slate-200">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-extrabold text-slate-800 text-sm">{cat.category}</h3>
                            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-mono font-bold text-slate-700">
                              ${Math.round(catSum).toLocaleString()} （${catPerKwp.toLocaleString()}/kWp）
                            </span>
                            {isBudgetTab && histCatPerKwp > 0 && (
                              <span
                                className={clsx(
                                  'px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border',
                                  diffPct !== null && diffPct > 25
                                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                                    : 'bg-emerald-50/80 text-emerald-800 border-emerald-200'
                                )}
                                title="同產品歷史實績此大項平均每 kWp 成本"
                              >
                                歷史均值 ${histCatPerKwp.toLocaleString()}/kW
                                {diffPct !== null ? ` (${diffPct > 0 ? '+' : ''}${diffPct}%)` : ''}
                              </span>
                            )}
                          </div>

                          {perm.canCreate && (
                            <button
                              type="button"
                              onClick={() => addItem(cat.id, currentData, isBudgetTab)}
                              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                            >
                              <Plus size={13} /> 新增工項
                            </button>
                          )}
                        </div>

                        <div className="w-full overflow-x-auto">
                          <table className="w-full table-fixed min-w-[640px] text-left text-xs sm:text-sm">
                            <thead className="bg-slate-50 text-slate-500 text-xs">
                              <tr>
                                <th className="px-3 py-2 w-[36%]">內容及說明</th>
                                <th className="px-2 py-2 w-[10%]">單位</th>
                                <th className="px-2 py-2 w-[13%] text-right">數量</th>
                                <th className="px-2 py-2 w-[14%] text-right">單價</th>
                                <th className="px-3 py-2 w-[15%] text-right">總價</th>
                                <th className="px-2 py-2 w-[12%]">備註</th>
                                <th className="px-2 py-2 w-10 text-center" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {cat.items.length === 0 ? (
                                <tr>
                                  <td colSpan={7} className="px-4 py-4 text-center text-xs text-slate-400">
                                    尚未新增細項
                                  </td>
                                </tr>
                              ) : (
                                cat.items.map(item => {
                                  const rowTotal = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
                                  return (
                                    <tr key={item.id} className="hover:bg-slate-50/70">
                                      <td className="px-2.5 py-1.5">
                                        <input
                                          type="text"
                                          value={item.name}
                                          disabled={!perm.canUpdate}
                                          onChange={e =>
                                            updateItem(cat.id, item.id, 'name', e.target.value, currentData, isBudgetTab)
                                          }
                                          placeholder="工項名稱"
                                          className="w-full bg-transparent rounded px-1.5 py-1 text-slate-800 font-medium focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none"
                                        />
                                      </td>
                                      <td className="px-1.5 py-1.5">
                                        <input
                                          type="text"
                                          value={item.unit}
                                          disabled={!perm.canUpdate}
                                          onChange={e =>
                                            updateItem(cat.id, item.id, 'unit', e.target.value, currentData, isBudgetTab)
                                          }
                                          placeholder="式/kWp"
                                          className="w-full bg-transparent rounded px-1.5 py-1 text-slate-600 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none"
                                        />
                                      </td>
                                      <td className="px-1.5 py-1.5">
                                        <input
                                          type="number"
                                          step="any"
                                          value={item.quantity === 0 ? 0 : item.quantity || ''}
                                          disabled={!perm.canUpdate}
                                          onChange={e =>
                                            updateItem(
                                              cat.id,
                                              item.id,
                                              'quantity',
                                              e.target.value === '' ? 0 : parseFloat(e.target.value) || 0,
                                              currentData,
                                              isBudgetTab
                                            )
                                          }
                                          className="w-full bg-transparent rounded px-1.5 py-1 text-right font-mono text-slate-800 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none"
                                        />
                                      </td>
                                      <td className="px-1.5 py-1.5">
                                        <input
                                          type="number"
                                          step="any"
                                          value={item.unit_price === 0 ? 0 : item.unit_price || ''}
                                          disabled={!perm.canUpdate}
                                          onChange={e =>
                                            updateItem(
                                              cat.id,
                                              item.id,
                                              'unit_price',
                                              e.target.value === '' ? 0 : parseFloat(e.target.value) || 0,
                                              currentData,
                                              isBudgetTab
                                            )
                                          }
                                          className="w-full bg-transparent rounded px-1.5 py-1 text-right font-mono text-slate-800 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none"
                                        />
                                      </td>
                                      <td className="px-3 py-1.5 text-right font-mono font-bold text-slate-800">
                                        ${Math.round(rowTotal).toLocaleString()}
                                      </td>
                                      <td className="px-1.5 py-1.5">
                                        <input
                                          type="text"
                                          value={item.note || ''}
                                          disabled={!perm.canUpdate}
                                          onChange={e =>
                                            updateItem(cat.id, item.id, 'note', e.target.value, currentData, isBudgetTab)
                                          }
                                          placeholder="備註"
                                          className="w-full bg-transparent rounded px-1.5 py-1 text-xs text-slate-500 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none"
                                        />
                                      </td>
                                      <td className="px-1 py-1.5 text-center">
                                        {perm.canUpdate && (
                                          <button
                                            type="button"
                                            onClick={() => removeItem(cat.id, item.id, currentData, isBudgetTab)}
                                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                          >
                                            <Trash2 size={14} />
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 備註與底部總計卡 */}
                <div className="pt-4 grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-extrabold text-slate-600 mb-1">
                      {isBudgetTab ? '預算書補充備註（例：不含線補費、業主供料說明...）' : '報價單條款備註'}
                    </label>
                    <textarea
                      rows={3}
                      disabled={!perm.canUpdate}
                      value={isBudgetTab ? budgetNotes : quotationNotes}
                      onChange={e =>
                        isBudgetTab ? setBudgetNotes(e.target.value) : setQuotationNotes(e.target.value)
                      }
                      placeholder="輸入備註說明..."
                      className="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-700 outline-none focus:border-indigo-400"
                    />
                  </div>

                  <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-2">
                    <div className="flex justify-between items-center text-xs text-slate-400">
                      <span>{isBudgetTab ? '預算總計 (未稅)' : '報價總計 (未稅)'}</span>
                      <span>含稅 (5%)：${Math.round(currentTotal * 1.05).toLocaleString()}</span>
                    </div>
                    <div className="text-2xl font-black font-mono text-amber-300 text-right">
                      ${Math.round(currentTotal).toLocaleString()}
                    </div>
                    <div className="pt-2 border-t border-slate-700 flex justify-between items-center text-xs">
                      <span className="text-slate-400">每 kWp 單價 ({capacityKwp} kWp)</span>
                      <span className="text-base font-extrabold font-mono text-emerald-300">
                        ${Math.round(currentTotal / capacityKwp).toLocaleString()} / kWp
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ==================== 右側可展開「同產品歷史實績參考對照抽屜」 ==================== */}
        {isRefDrawerOpen && (
          <aside className="w-full xl:w-[390px] shrink-0 bg-white rounded-2xl border border-emerald-200 shadow-sm overflow-hidden flex flex-col max-h-[85vh] sticky top-4">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
                  <Database size={14} className="text-emerald-400 shrink-0" />
                  <span className="truncate">{SOLAR_BUDGET_PRODUCTS[productCat]?.shortName} · 歷史實績參考</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  可展開查閱過往單價，或一鍵等比換算套用至本案 ({capacityKwp} kWp)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRefDrawerOpen(false)}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="px-3.5 py-2 bg-emerald-50/70 border-b border-emerald-100 flex items-center justify-between text-xs">
              <span className="font-bold text-emerald-900">共 {matchingRefCases.length} 筆同類歷史案</span>
              <div className="inline-flex rounded-lg border border-emerald-200 bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRefDrawerFilterEquip('ALL')}
                  className={clsx(
                    'px-2 py-0.5 rounded font-bold cursor-pointer',
                    refDrawerFilterEquip === 'ALL' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                  )}
                >
                  全部
                </button>
                <button
                  type="button"
                  onClick={() => setRefDrawerFilterEquip('same')}
                  className={clsx(
                    'px-2 py-0.5 rounded font-bold cursor-pointer',
                    refDrawerFilterEquip === 'same' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                  )}
                >
                  僅同供料條件
                </button>
              </div>
            </div>

            <div className="p-3 overflow-y-auto space-y-2.5 flex-1">
              {matchingRefCases.map(ref => {
                const isExp = expandedRefId === ref.id;
                return (
                  <div key={ref.id} className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                    <div
                      onClick={() => setExpandedRefId(isExp ? null : ref.id)}
                      className="p-3 flex items-start justify-between gap-2 cursor-pointer hover:bg-slate-100/80 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1">
                          {isExp ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          <span className="truncate">{ref.site_name}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-700">
                            {ref.capacity_kwp} kWp
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                            {ref.voltage_type}
                          </span>
                          <span
                            className={clsx(
                              'px-1.5 py-0.5 rounded font-bold',
                              ref.includes_equipment
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-sky-100 text-sky-800'
                            )}
                          >
                            {ref.includes_equipment ? '含設備' : '業主供料'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-black font-mono text-indigo-700">
                          ${ref.cost_per_kwp.toLocaleString()}/kW
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          ${(ref.total_cost_untaxed / 10000).toFixed(1)}萬
                        </div>
                      </div>
                    </div>

                    {isExp && (
                      <div className="px-3 pb-3 pt-2 bg-white border-t border-slate-200 space-y-2 text-xs">
                        {ref.notes && <p className="text-[11px] text-slate-500">{ref.notes}</p>}

                        {perm.canUpdate && (
                          <button
                            type="button"
                            onClick={() => handleApplyWholeHistoricalCase(ref)}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Copy size={12} /> 整份依 {capacityKwp} kWp 等比換算帶入本案
                          </button>
                        )}

                        <div className="space-y-1.5 pt-1">
                          {(ref.categories || [])
                            .filter(c => c.subtotal > 0)
                            .map(c => (
                              <div
                                key={c.category}
                                className="p-2 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-bold text-slate-700 text-[11px]">{c.category}</span>
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-bold text-indigo-700 text-[11px]">
                                      ${c.per_kwp.toLocaleString()}/kW
                                    </span>
                                    {perm.canUpdate && !c.category.includes('管理費') && (
                                      <button
                                        type="button"
                                        onClick={() => handleApplySingleHistoricalCategory(ref, c)}
                                        className="px-1.5 py-0.5 rounded bg-white hover:bg-indigo-50 text-indigo-600 border border-indigo-200 text-[10px] font-bold cursor-pointer"
                                        title="僅將此歷史大項依比例換算套用至本案對應大項"
                                      >
                                        套用此項
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {c.items && c.items.length > 0 && (
                                  <div className="space-y-0.5 pt-1 border-t border-slate-200/60 text-[10px] text-slate-500">
                                    {c.items.slice(0, 6).map((it, idx) => (
                                      <div key={idx} className="flex justify-between gap-2">
                                        <span className="truncate">{it.name}</span>
                                        <span className="font-mono shrink-0">
                                          ${it.unit_price.toLocaleString()}/{it.unit}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

export default BudgetDetail;
