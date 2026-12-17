import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import clsx from 'clsx';
import { useAuthStore } from '../store/authStore';
import { usePermission } from '../utils/permissions';
import {
  SOLAR_BUDGET_PRODUCTS,
  TOP_SIX_BUDGET_TABS,
  generateV6ProductBudgetTemplate,
  buildBudgetFromHistoricalCase,
  computeV6CostAnalysis,
  type BudgetProductCategoryId,
  type HistoricalReferenceCase,
  type ProductBenchmarkStats,
} from '../utils/budgetEngineV6';
import {
  Calculator,
  Calendar,
  FileText,
  Briefcase,
  Plus,
  Search,
  Database,
  TrendingUp,
  Upload,
  X,
  Eye,
  Copy,
  Trash2,
  Zap,
  Layers,
  CheckCircle2,
  Sparkles,
  MapPin,
} from 'lucide-react';

const Budget = () => {
  const [tickets, setTickets] = useState<any[]>([]);
  const [refCases, setRefCases] = useState<HistoricalReferenceCase[]>([]);
  const [statsByProduct, setStatsByProduct] = useState<Record<string, ProductBenchmarkStats>>({});
  const [loading, setLoading] = useState(true);

  // 頂部六大產品分類篩選 + 漁電室內/室外子篩選
  const [selectedTopTab, setSelectedTopTab] = useState<string>('ALL');
  const [fishSubFilter, setFishSubFilter] = useState<'ALL' | 'fish_indoor' | 'fish_outdoor'>('ALL');
  const [activeViewTab, setActiveViewTab] = useState<'tickets' | 'references'>('tickets');

  // 搜尋與歷史參考庫進階篩選
  const [searchKw, setSearchKw] = useState('');
  const [refVoltageFilter, setRefVoltageFilter] = useState<'ALL' | '低壓' | '高壓'>('ALL');
  const [refEquipFilter, setRefEquipFilter] = useState<'ALL' | 'with_eq' | 'no_eq'>('ALL');

  // 檢視歷史實績細項 Modal
  const [inspectingRef, setInspectingRef] = useState<HistoricalReferenceCase | null>(null);

  // 新增預算書精靈 Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingBudget, setCreatingBudget] = useState(false);
  const [createForm, setCreateForm] = useState<{
    siteName: string;
    ownerCompany: string;
    location: string;
    productCategory: BudgetProductCategoryId;
    capacityKwp: string;
    moduleWatt: string;
    voltageType: '低壓' | '高壓';
    includesEquipment: boolean;
    isIsland: boolean;
    notes: string;
    initMode: 'v6_template' | 'historical_case';
    selectedRefId: string;
  }>({
    siteName: '',
    ownerCompany: '',
    location: '',
    productCategory: 'rooftop_flat',
    capacityKwp: '300',
    moduleWatt: '600',
    voltageType: '低壓',
    includesEquipment: true,
    isIsland: false,
    notes: '',
    initMode: 'v6_template',
    selectedRefId: '',
  });

  // 匯入歷史 Excel Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [importForm, setImportForm] = useState<{
    file: File | null;
    productCategory: BudgetProductCategoryId;
    siteName: string;
    owner: string;
    capacityKwp: string;
    voltageType: '低壓' | '高壓';
    includesEquipment: boolean;
    region: string;
    notes: string;
  }>({
    file: null,
    productCategory: 'rooftop_flat',
    siteName: '',
    owner: '',
    capacityKwp: '',
    voltageType: '低壓',
    includesEquipment: true,
    region: '本島',
    notes: '',
  });

  const { token } = useAuthStore();
  const perm = usePermission('budget');
  const navigate = useNavigate();

  const fetchAll = async () => {
    try {
      const [ticketsRes, refsRes] = await Promise.all([
        axios.get('/api/budget', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/budget/references', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      setTickets(Array.isArray(ticketsRes.data) ? ticketsRes.data : []);
      setRefCases(Array.isArray(refsRes.data?.cases) ? refsRes.data.cases : []);
      setStatsByProduct(refsRes.data?.statsByProduct || {});
    } catch (error) {
      console.error('Failed to load budget data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) fetchAll();
  }, [token]);

  // 當前選中產品涵蓋的 categoryIds
  const activeMatchIds = useMemo<BudgetProductCategoryId[]>(() => {
    if (selectedTopTab === 'fish_all' && fishSubFilter !== 'ALL') {
      return [fishSubFilter];
    }
    const found = TOP_SIX_BUDGET_TABS.find(t => t.key === selectedTopTab);
    return found ? found.matchIds : TOP_SIX_BUDGET_TABS[0].matchIds;
  }, [selectedTopTab, fishSubFilter]);

  // 當前統計基準 key
  const activeStatsKey = useMemo(() => {
    if (selectedTopTab === 'fish_all' && fishSubFilter !== 'ALL') return fishSubFilter;
    return selectedTopTab;
  }, [selectedTopTab, fishSubFilter]);

  const activeBenchmark: ProductBenchmarkStats | undefined = statsByProduct[activeStatsKey];

  // 篩選後的預算作業案件
  const filteredTickets = useMemo(() => {
    const kw = searchKw.trim().toLowerCase();
    return tickets.filter(t => {
      const pCat = (t.productCategory || 'rooftop_flat') as BudgetProductCategoryId;
      if (!activeMatchIds.includes(pCat)) return false;
      if (!kw) return true;
      const title = `${t.lead?.company || ''} ${t.lead?.site_name || ''} ${t.lead?.name || ''} ${t.contract_type || ''}`.toLowerCase();
      return title.includes(kw);
    });
  }, [tickets, activeMatchIds, searchKw]);

  // 篩選後的歷史參考實績
  const filteredRefCases = useMemo(() => {
    const kw = searchKw.trim().toLowerCase();
    return refCases.filter(c => {
      if (!activeMatchIds.includes(c.product_category)) return false;
      if (refVoltageFilter !== 'ALL' && c.voltage_type !== refVoltageFilter) return false;
      if (refEquipFilter === 'with_eq' && !c.includes_equipment) return false;
      if (refEquipFilter === 'no_eq' && c.includes_equipment) return false;
      if (!kw) return true;
      const blob = `${c.site_name} ${c.owner} ${c.location} ${c.region} ${c.notes} ${c.source_file}`.toLowerCase();
      return blob.includes(kw);
    });
  }, [refCases, activeMatchIds, refVoltageFilter, refEquipFilter, searchKw]);

  // 各頂部標籤案件數統計
  const tabCounts = useMemo(() => {
    const map: Record<string, { tickets: number; refs: number }> = {};
    for (const tab of TOP_SIX_BUDGET_TABS) {
      map[tab.key] = {
        tickets: tickets.filter(
          t =>
            t.budget_status !== '退回修正' &&
            tab.matchIds.includes((t.productCategory || 'rooftop_flat') as BudgetProductCategoryId)
        ).length,
        refs: refCases.filter(c => tab.matchIds.includes(c.product_category)).length,
      };
    }
    return map;
  }, [tickets, refCases]);

  // 新增預算書 Modal 右側：依「同產品 + 容量接近度 + 壓強 + 供料一致度」智慧推薦歷史案件
  const recommendedRefsForCreate = useMemo(() => {
    const targetKwp = Math.max(1, Number(createForm.capacityKwp) || 100);
    const sameProd = refCases.filter(c => c.product_category === createForm.productCategory);
    const pool =
      sameProd.length > 0
        ? sameProd
        : createForm.productCategory.startsWith('fish_')
        ? refCases.filter(c => c.product_category.startsWith('fish_'))
        : refCases;

    return [...pool]
      .map(c => {
        const capRatioDiff = Math.abs(Math.log((c.capacity_kwp || 100) / targetKwp));
        let score = 100 - Math.min(60, capRatioDiff * 28);
        if (c.voltage_type === createForm.voltageType) score += 18;
        if (c.includes_equipment === createForm.includesEquipment) score += 22;
        return { item: c, score };
      })
      .sort((a, b) => b.score - a.score);
  }, [
    refCases,
    createForm.productCategory,
    createForm.capacityKwp,
    createForm.voltageType,
    createForm.includesEquipment,
  ]);

  // 新增預算書 Modal 即時試算預覽
  const createPreview = useMemo(() => {
    const kwp = Math.max(1, Number(createForm.capacityKwp) || 100);
    const chosenRef =
      createForm.initMode === 'historical_case'
        ? refCases.find(r => r.id === createForm.selectedRefId) || null
        : null;

    if (chosenRef) {
      const built = buildBudgetFromHistoricalCase(chosenRef, kwp, {
        voltageType: createForm.voltageType,
        includesEquipment: createForm.includesEquipment,
        isIsland: createForm.isIsland,
      });
      const summary = computeV6CostAnalysis(
        built.budgetItems,
        built.quotationItems,
        kwp,
        built.analysisConfig
      );
      return { built, summary, chosenRef };
    }

    const built = generateV6ProductBudgetTemplate({
      productCategory: createForm.productCategory,
      capacityKwp: kwp,
      voltageType: createForm.voltageType,
      includesEquipment: createForm.includesEquipment,
      isIsland: createForm.isIsland,
      moduleWatt: Number(createForm.moduleWatt) || 600,
    });
    const summary = computeV6CostAnalysis(
      built.budgetItems,
      built.quotationItems,
      kwp,
      built.analysisConfig
    );
    return { built, summary, chosenRef: null };
  }, [createForm, refCases]);

  const openCreateModalWithPreset = (presetRef?: HistoricalReferenceCase) => {
    const activeTabMeta = TOP_SIX_BUDGET_TABS.find(t => t.key === selectedTopTab);
    const defaultCat: BudgetProductCategoryId = presetRef
      ? presetRef.product_category
      : selectedTopTab === 'fish_all' && fishSubFilter !== 'ALL'
      ? fishSubFilter
      : activeTabMeta?.defaultCreateId || 'rooftop_flat';

    setCreateForm({
      siteName: '',
      ownerCompany: '',
      location: '',
      productCategory: defaultCat,
      capacityKwp: presetRef ? String(presetRef.capacity_kwp) : defaultCat.startsWith('fish_') ? '1500' : '300',
      moduleWatt: '600',
      voltageType: presetRef
        ? presetRef.voltage_type === '高壓'
          ? '高壓'
          : '低壓'
        : defaultCat.startsWith('fish_')
        ? '高壓'
        : '低壓',
      includesEquipment: presetRef ? presetRef.includes_equipment : true,
      isIsland: presetRef ? String(presetRef.region || '').includes('離島') : false,
      notes: presetRef ? `參考歷史案：${presetRef.site_name} (${presetRef.capacity_kwp}kWp)` : '',
      initMode: presetRef ? 'historical_case' : 'v6_template',
      selectedRefId: presetRef ? presetRef.id : '',
    });
    setShowCreateModal(true);
  };

  const handleCreateBudgetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const kwp = Number(createForm.capacityKwp);
    if (!createForm.siteName.trim()) return alert('請輸入案場／預算書名稱');
    if (!kwp || kwp <= 0) return alert('請輸入大於 0 的設置容量 (kWp)');

    setCreatingBudget(true);
    try {
      const modWatt = Number(createForm.moduleWatt) || 600;
      const res = await axios.post(
        '/api/budget/create',
        {
          siteName: createForm.siteName.trim(),
          ownerCompany: createForm.ownerCompany.trim(),
          location: createForm.location.trim(),
          productCategory: createForm.productCategory,
          capacityKwp: kwp,
          voltageType: createForm.voltageType,
          includesEquipment: createForm.includesEquipment,
          isIsland: createForm.isIsland,
          moduleModel: `單晶矽高效模組 (${modWatt}W)`,
          moduleWatt: modWatt,
          notes: createForm.notes.trim(),
          initialBudgetItems: createPreview.built.budgetItems,
          initialQuotationItems: createPreview.built.quotationItems,
          initialAnalysisData: createPreview.built.analysisConfig,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setShowCreateModal(false);
      if (res.data?.id) {
        navigate(`/budget/${res.data.id}`);
      } else {
        await fetchAll();
      }
    } catch (err: any) {
      alert(err?.response?.data?.error || '建立預算書失敗');
    } finally {
      setCreatingBudget(false);
    }
  };

  const handleImportExcelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importForm.file) return alert('請選擇要匯入的 Excel 預算書 (.xlsx)');
    setImportingExcel(true);
    try {
      const fd = new FormData();
      fd.append('file', importForm.file);
      fd.append('productCategory', importForm.productCategory);
      if (importForm.siteName.trim()) fd.append('siteName', importForm.siteName.trim());
      if (importForm.owner.trim()) fd.append('owner', importForm.owner.trim());
      if (importForm.capacityKwp.trim()) fd.append('capacityKwp', importForm.capacityKwp.trim());
      fd.append('voltageType', importForm.voltageType);
      fd.append('includesEquipment', String(importForm.includesEquipment));
      fd.append('region', importForm.region);
      fd.append('notes', importForm.notes);

      const res = await axios.post('/api/budget/references/import-excel', fd, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
      });
      alert(
        `匯入成功！已將「${res.data.siteName} (${res.data.capacityKwp} kWp ｜ $${Number(
          res.data.costPerKwp
        ).toLocaleString()}/kWp)」存入歷史參考庫。`
      );
      setShowImportModal(false);
      setActiveViewTab('references');
      await fetchAll();
    } catch (err: any) {
      alert(err?.response?.data?.error || '匯入 Excel 失敗');
    } finally {
      setImportingExcel(false);
    }
  };

  const handleDeleteRefCase = async (ref: HistoricalReferenceCase) => {
    if (!confirm(`確定要從歷史參考庫移除「${ref.site_name}」嗎？`)) return;
    try {
      await axios.delete(`/api/budget/references/${encodeURIComponent(ref.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (inspectingRef?.id === ref.id) setInspectingRef(null);
      await fetchAll();
    } catch (err: any) {
      alert(err?.response?.data?.error || '移除失敗');
    }
  };

  const handleTakeover = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await axios.post(`/api/budget/${id}/takeover`, {}, { headers: { Authorization: `Bearer ${token}` } });
      fetchAll();
    } catch (error: any) {
      alert(error.response?.data?.error || '接取失敗');
    }
  };

  const handleReject = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('確定要退回此需求單嗎？')) return;
    try {
      await axios.post(`/api/budget/${id}/reject`, {}, { headers: { Authorization: `Bearer ${token}` } });
      fetchAll();
    } catch (error: any) {
      alert(error.response?.data?.error || '退回失敗');
    }
  };

  const handleDeleteTicket = async (ticket: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const isStandalone = Boolean(ticket.budgetBook?.analysis_data?.isStandaloneBudget);
    const msg = isStandalone
      ? '確定要刪除此獨立建立的預算書嗎？'
      : '確定要清空此業務需求單已編列的預算書草稿嗎？';
    if (!confirm(msg)) return;
    try {
      await axios.delete(`/api/budget/${ticket.id}`, { headers: { Authorization: `Bearer ${token}` } });
      await fetchAll();
    } catch (err: any) {
      alert(err?.response?.data?.error || '刪除失敗');
    }
  };

  const renderTicketCard = (ticket: any, isUnaccepted: boolean) => {
    const lead = ticket.lead;
    const title =
      lead?.company && lead?.site_name
        ? `${lead.company} - ${lead.site_name}`
        : lead?.site_name || lead?.company || lead?.name || '未命名案件';
    const prodCat = (ticket.productCategory || 'rooftop_flat') as BudgetProductCategoryId;
    const prodMeta = SOLAR_BUDGET_PRODUCTS[prodCat] || SOLAR_BUDGET_PRODUCTS.rooftop_flat;
    const kwp = Number(ticket.installation_capacity) || 0;
    const budgetTotal = Number(ticket.budgetBook?.total_amount) || 0;
    const quoteTotal = Number(ticket.budgetBook?.quotation?.total_price) || 0;
    const analysisCfg = ticket.budgetBook?.analysis_data || {};
    const isStandalone = Boolean(analysisCfg.isStandaloneBudget);

    let netMarginPct: number | null = null;
    if (kwp > 0 && quoteTotal > 0 && Array.isArray(ticket.budgetBook?.items)) {
      const ca = computeV6CostAnalysis(
        ticket.budgetBook.items,
        ticket.budgetBook.quotation?.items || [],
        kwp,
        analysisCfg
      );
      netMarginPct = ca.netProfitPercent;
    }

    return (
      <div
        key={ticket.id}
        onClick={() => {
          if (!isUnaccepted) navigate(`/budget/${ticket.id}`);
        }}
        className={clsx(
          'bg-white rounded-xl shadow-xs border p-4 sm:p-5 flex flex-col transition-all',
          isUnaccepted
            ? 'border-slate-200'
            : 'border-slate-200 cursor-pointer hover:shadow-md hover:border-indigo-300 active:bg-slate-50'
        )}
      >
        <div className="flex justify-between items-start gap-2 mb-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={clsx(
                'p-2.5 rounded-xl shrink-0',
                isUnaccepted ? 'bg-purple-100 text-purple-600' : 'bg-indigo-100 text-indigo-600'
              )}
            >
              <Calculator size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className={clsx('px-2 py-0.5 rounded-md text-[11px] font-bold border', prodMeta.badgeColor)}>
                  {prodMeta.shortName}
                </span>
                {kwp > 0 && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-extrabold bg-slate-100 text-slate-700">
                    {kwp} kWp
                  </span>
                )}
                {isStandalone && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700">
                    獨立試算
                  </span>
                )}
              </div>
              <h3 className="font-extrabold text-slate-800 text-base leading-snug break-words">{title}</h3>
            </div>
          </div>

          {!isUnaccepted && perm.canDeleteRecord([ticket.created_by, lead?.created_by]) && (
            <button
              type="button"
              onClick={e => handleDeleteTicket(ticket, e)}
              title={isStandalone ? '刪除此預算書' : '清空預算草稿'}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>

        {/* 預算與報價核心數據摘要 */}
        {!isUnaccepted && budgetTotal > 0 && (
          <div className="my-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 grid grid-cols-2 gap-2 text-xs">
            <div>
              <div className="text-slate-400 font-medium">未稅預算成本</div>
              <div className="font-extrabold text-slate-800">
                ${Math.round(budgetTotal).toLocaleString()}
              </div>
              {kwp > 0 && (
                <div className="text-[11px] font-mono text-indigo-600 font-bold">
                  ${Math.round(budgetTotal / kwp).toLocaleString()} / kWp
                </div>
              )}
            </div>
            <div>
              <div className="text-slate-400 font-medium">客戶報價 / 稅後淨利</div>
              <div className="font-extrabold text-emerald-700">
                {quoteTotal > 0 ? `$${Math.round(quoteTotal).toLocaleString()}` : '尚未報價'}
              </div>
              {netMarginPct !== null && (
                <div
                  className={clsx(
                    'text-[11px] font-mono font-bold',
                    netMarginPct < 5 ? 'text-rose-600' : 'text-emerald-600'
                  )}
                >
                  淨利率 {netMarginPct.toFixed(1)}%
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-auto pt-2 space-y-1.5 text-xs text-slate-500">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Briefcase size={13} className="text-slate-400" />
              負責：{lead?.assignee?.name || '未指派'}
            </span>
            <span className="flex items-center gap-1">
              <Calendar size={13} className="text-slate-400" />
              {lead?.created_at ? new Date(lead.created_at).toLocaleDateString('zh-TW') : '-'}
            </span>
          </div>
          {analysisCfg.referencedCaseName && (
            <div className="text-[11px] text-indigo-600 font-semibold truncate">
              📚 參考基準：{analysisCfg.referencedCaseName}
            </div>
          )}
        </div>

        {isUnaccepted && perm.canUpdate ? (
          <div className="flex items-center gap-2 pt-3 mt-3 border-t border-slate-100">
            <button
              onClick={e => handleTakeover(ticket.id, e)}
              className="flex-1 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              接取分析
            </button>
            <button
              onClick={e => handleReject(ticket.id, e)}
              className="flex-1 py-2 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer"
            >
              退回需求
            </button>
          </div>
        ) : (
          <div className="flex justify-between items-center pt-3 mt-3 border-t border-slate-100">
            <span
              className={clsx(
                'text-xs px-2.5 py-0.5 rounded-full font-bold',
                ticket.budget_status === '已完成'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-blue-100 text-blue-700'
              )}
            >
              {ticket.budget_status}
            </span>
            <span className="text-xs font-bold text-indigo-600">進入編列 →</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. 頂部標題列 ＋ 匯入歷史 Excel / 新增預算書 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <span>預算分析與歷史實績智庫</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              v6 演算法 · 六大產品分類
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            已永久納管 <strong className="text-slate-700">{refCases.length}</strong> 筆真實歷史預算實績，支援依六大產品基準快速開案、等比換算與雙視角利潤試算。
          </p>
        </div>

        {perm.canCreate && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Upload size={15} className="text-emerald-600" />
              匯入歷史 Excel
            </button>
            <button
              type="button"
              onClick={() => openCreateModalWithPreset()}
              className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Plus size={16} />
              新增預算書
            </button>
          </div>
        )}
      </div>

      {/* 2. 六大太陽能產品分類切換列 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {TOP_SIX_BUDGET_TABS.map(tab => {
            const isActive = selectedTopTab === tab.key;
            const cnt = tabCounts[tab.key] || { tickets: 0, refs: 0 };
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setSelectedTopTab(tab.key);
                  if (tab.key !== 'fish_all') setFishSubFilter('ALL');
                }}
                className={clsx(
                  'h-9 px-3.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 border transition-all cursor-pointer',
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-slate-50/80 hover:bg-slate-100 text-slate-700 border-slate-200'
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={clsx(
                    'px-1.5 py-0.5 rounded-md text-[11px] font-mono',
                    isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-500 border border-slate-200'
                  )}
                  title={`預算案件 ${cnt.tickets} 筆 / 歷史參考 ${cnt.refs} 筆`}
                >
                  {cnt.tickets}案 · {cnt.refs}參考
                </span>
              </button>
            );
          })}

          {/* 當點選「6. 漁電共生」時顯示 室外型 / 室內型 子切換 */}
          {selectedTopTab === 'fish_all' && (
            <div className="flex items-center gap-1 ml-1 pl-2 border-l border-slate-200">
              {[
                { k: 'ALL' as const, label: '全部漁電' },
                { k: 'fish_outdoor' as const, label: '室外型' },
                { k: 'fish_indoor' as const, label: '室內型' },
              ].map(sub => (
                <button
                  key={sub.k}
                  type="button"
                  onClick={() => setFishSubFilter(sub.k)}
                  className={clsx(
                    'px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                    fishSubFilter === sub.k
                      ? 'bg-teal-600 text-white'
                      : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                  )}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 當前產品「歷史成本行情基準儀表板 (Benchmark Bar)」 */}
        {activeBenchmark && activeBenchmark.count > 0 && (
          <div className="rounded-xl bg-gradient-to-r from-slate-50 via-indigo-50/40 to-emerald-50/40 border border-slate-200/90 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700">
                <TrendingUp size={15} className="text-indigo-600" />
                <span>
                  歷史實績行情基準（共採計 <strong className="text-indigo-700">{activeBenchmark.count}</strong> 筆歷史預算案）
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveViewTab('references')}
                className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                查看全部 {activeBenchmark.count} 筆歷史明細 →
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                <div className="text-[11px] text-slate-500 font-semibold">全樣本平均每 kWp 成本</div>
                <div className="text-base sm:text-lg font-black text-slate-900 font-mono">
                  ${activeBenchmark.avgCostPerKwp.toLocaleString()}
                  <span className="text-xs font-normal text-slate-400"> /kWp</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  中位數 ${activeBenchmark.medianCostPerKwp.toLocaleString()}（${activeBenchmark.minCostPerKwp.toLocaleString()}~${activeBenchmark.maxCostPerKwp.toLocaleString()}）
                </div>
              </div>

              <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                <div className="text-[11px] text-slate-500 font-semibold">含模組逆變器 (全套 EPC)</div>
                <div className="text-base sm:text-lg font-black text-emerald-700 font-mono">
                  {activeBenchmark.withEquipmentAvgPerKwp > 0
                    ? `$${activeBenchmark.withEquipmentAvgPerKwp.toLocaleString()}`
                    : '—'}
                  <span className="text-xs font-normal text-slate-400"> /kWp</span>
                </div>
                <div className="text-[11px] text-slate-400">樣本 {activeBenchmark.withEquipmentCount} 案</div>
              </div>

              <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                <div className="text-[11px] text-slate-500 font-semibold">業主供料 (不含模組逆變器)</div>
                <div className="text-base sm:text-lg font-black text-sky-700 font-mono">
                  {activeBenchmark.withoutEquipmentAvgPerKwp > 0
                    ? `$${activeBenchmark.withoutEquipmentAvgPerKwp.toLocaleString()}`
                    : '—'}
                  <span className="text-xs font-normal text-slate-400"> /kWp</span>
                </div>
                <div className="text-[11px] text-slate-400">樣本 {activeBenchmark.withoutEquipmentCount} 案</div>
              </div>

              <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                <div className="text-[11px] text-slate-500 font-semibold">低壓 vs 高壓平均成本</div>
                <div className="text-xs font-extrabold text-slate-800 mt-1 space-y-0.5 font-mono">
                  <div>
                    低壓：{activeBenchmark.lowVoltageAvgPerKwp > 0 ? `$${activeBenchmark.lowVoltageAvgPerKwp.toLocaleString()}/kWp` : '—'}
                  </div>
                  <div>
                    高壓：{activeBenchmark.highVoltageAvgPerKwp > 0 ? `$${activeBenchmark.highVoltageAvgPerKwp.toLocaleString()}/kWp` : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. 主檢視分頁切換 (預算作業案件 vs 歷史預算參考智庫) ＋ 搜尋過濾列 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/75 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveViewTab('tickets')}
            className={clsx(
              'px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition-all cursor-pointer',
              activeViewTab === 'tickets'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Calculator size={15} className="text-indigo-600" />
            <span>預算作業案件</span>
            <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono bg-indigo-50 text-indigo-700">
              {filteredTickets.filter(t => t.budget_status !== '退回修正').length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveViewTab('references')}
            className={clsx(
              'px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition-all cursor-pointer',
              activeViewTab === 'references'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Database size={15} className="text-emerald-600" />
            <span>歷史預算參考智庫</span>
            <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono bg-emerald-50 text-emerald-700">
              {filteredRefCases.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
          {activeViewTab === 'references' && (
            <>
              <select
                value={refEquipFilter}
                onChange={e => setRefEquipFilter(e.target.value as any)}
                className="h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="ALL">供料：全部</option>
                <option value="with_eq">含模組逆變器 (全套)</option>
                <option value="no_eq">業主供料 (純工程)</option>
              </select>
              <select
                value={refVoltageFilter}
                onChange={e => setRefVoltageFilter(e.target.value as any)}
                className="h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="ALL">壓強：全部</option>
                <option value="低壓">低壓併網</option>
                <option value="高壓">高壓併網</option>
              </select>
            </>
          )}

          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchKw}
              onChange={e => setSearchKw(e.target.value)}
              placeholder="搜尋案場名稱、業主、地點..."
              className="w-full h-9 pl-8 pr-7 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 outline-none focus:border-indigo-400"
            />
            {searchKw && (
              <button
                type="button"
                onClick={() => setSearchKw('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4. 主內容渲染 */}
      {loading ? (
        <div className="p-12 text-center text-slate-500">載入預算與歷史實績資料庫中...</div>
      ) : activeViewTab === 'tickets' ? (
        <div className="space-y-7">
          {(() => {
            const unaccepted = filteredTickets.filter(p => p.budget_status === '待分析');
            if (unaccepted.length === 0) return null;
            return (
              <div>
                <h2 className="text-base font-extrabold text-slate-800 mb-3 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                  待接洽業務需求單 ({unaccepted.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {unaccepted.map(ticket => renderTicketCard(ticket, true))}
                </div>
              </div>
            );
          })()}

          {(() => {
            const accepted = filteredTickets.filter(
              p => p.budget_status !== '待分析' && p.budget_status !== '退回修正'
            );
            return (
              <div>
                <h2 className="text-base font-extrabold text-slate-800 mb-3 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                  分析中 / 已完成預算書 ({accepted.length})
                </h2>
                {accepted.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {accepted.map(ticket => renderTicketCard(ticket, false))}
                  </div>
                ) : (
                  <div className="py-12 px-6 text-center bg-white rounded-2xl border border-dashed border-slate-300 space-y-3">
                    <p className="text-slate-600 font-bold text-sm">
                      目前此產品分類尚無處理中的預算案件
                    </p>
                    <p className="text-xs text-slate-400 max-w-lg mx-auto">
                      可直接點擊「新增預算書」套用 v6 六大產品公式或引用過往 {refCases.length} 筆歷史實績快速試算，也可切換至「歷史預算參考智庫」從任一歷史案一鍵建立新案。
                    </p>
                    <div className="pt-1 flex flex-wrap justify-center gap-2.5">
                      {perm.canCreate && (
                        <button
                          type="button"
                          onClick={() => openCreateModalWithPreset()}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <Plus size={15} /> 立即新增預算書
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveViewTab('references')}
                        className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Database size={14} /> 瀏覽歷史預算參考智庫 ({filteredRefCases.length})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      ) : (
        /* ==================== 歷史預算參考智庫列表 ==================== */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredRefCases.map(ref => {
            const prodMeta =
              SOLAR_BUDGET_PRODUCTS[ref.product_category] || SOLAR_BUDGET_PRODUCTS.rooftop_flat;
            const nonZeroCats = (ref.categories || []).filter(c => c.subtotal > 0);
            return (
              <div
                key={ref.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-2xs hover:shadow-md transition-all p-4 sm:p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={clsx('px-2 py-0.5 rounded-md text-[11px] font-bold border', prodMeta.badgeColor)}>
                        {prodMeta.shortName}
                      </span>
                      <span
                        className={clsx(
                          'px-2 py-0.5 rounded-md text-[11px] font-bold',
                          ref.voltage_type === '高壓'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-slate-100 text-slate-600'
                        )}
                      >
                        {ref.voltage_type}
                      </span>
                      <span
                        className={clsx(
                          'px-2 py-0.5 rounded-md text-[11px] font-bold',
                          ref.includes_equipment
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-sky-50 text-sky-700 border border-sky-200'
                        )}
                      >
                        {ref.includes_equipment ? '含設備全套' : '業主供料'}
                      </span>
                    </div>

                    {!ref.is_builtin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRefCase(ref)}
                        title="刪除此筆自訂參考案"
                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 leading-snug break-words">
                      {ref.site_name}
                    </h3>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                      {ref.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={11} /> {ref.location}
                        </span>
                      )}
                      {ref.owner && <span>業主：{ref.owner}</span>}
                    </div>
                  </div>

                  {/* 核心容量與每 kWp 指標盒 */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-3 gap-2 text-center">
                    <div>
                      <div className="text-[10px] text-slate-400 font-bold">設置容量</div>
                      <div className="text-sm font-black text-slate-800 font-mono">
                        {ref.capacity_kwp}
                        <span className="text-[10px] font-normal ml-0.5">kWp</span>
                      </div>
                    </div>
                    <div className="border-x border-slate-200 px-1">
                      <div className="text-[10px] text-slate-400 font-bold">每 kWp 成本</div>
                      <div className="text-sm font-black text-indigo-700 font-mono">
                        ${Math.round(ref.cost_per_kwp).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400 font-bold">未稅總預算</div>
                      <div className="text-xs font-extrabold text-slate-800 font-mono mt-0.5">
                        ${(ref.total_cost_untaxed / 10000).toFixed(1)}萬
                      </div>
                    </div>
                  </div>

                  {/* 主要分項單價快覽膠囊 */}
                  {nonZeroCats.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {nonZeroCats.slice(0, 5).map(c => (
                        <span
                          key={c.category}
                          className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold"
                        >
                          {c.category.split('、')[1]?.slice(0, 4) || c.category}: ${c.per_kwp.toLocaleString()}/kW
                        </span>
                      ))}
                      {nonZeroCats.length > 5 && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-400 text-[10px] font-semibold">
                          +{nonZeroCats.length - 5}項
                        </span>
                      )}
                    </div>
                  )}

                  {ref.notes && (
                    <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">{ref.notes}</p>
                  )}
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectingRef(ref)}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Eye size={13} /> 檢視細項結構
                  </button>
                  {perm.canCreate && (
                    <button
                      type="button"
                      onClick={() => openCreateModalWithPreset(ref)}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Copy size={13} /> 以此範本開案
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {filteredRefCases.length === 0 && (
            <div className="col-span-full py-12 text-center text-slate-500 bg-white rounded-2xl border border-dashed border-slate-300">
              找不到符合目前篩選條件的歷史預算實績案件
            </div>
          )}
        </div>
      )}

      {/* ==================== Modal 1：檢視單筆歷史實績完整成本結構與細項 ==================== */}
      {inspectingRef && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={() => setInspectingRef(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-100 text-xs font-bold">
                    {SOLAR_BUDGET_PRODUCTS[inspectingRef.product_category]?.shortName}
                  </span>
                  <span className="text-xs font-mono text-emerald-300 font-bold">
                    {inspectingRef.capacity_kwp} kWp ｜ ${inspectingRef.cost_per_kwp.toLocaleString()} / kWp
                  </span>
                  <span className="text-xs text-slate-300">
                    （{inspectingRef.voltage_type} · {inspectingRef.includes_equipment ? '含設備全套' : '業主供料'}）
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold">{inspectingRef.site_name}</h3>
                {inspectingRef.source_file && (
                  <p className="text-[11px] text-slate-400 mt-0.5">來源檔案：{inspectingRef.source_file}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setInspectingRef(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-400">未稅預算總計</div>
                  <div className="text-base font-black text-slate-900 font-mono">
                    ${inspectingRef.total_cost_untaxed.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
                  <div className="text-xs text-indigo-600 font-bold">每 kWp 預算單價</div>
                  <div className="text-base font-black text-indigo-800 font-mono">
                    ${inspectingRef.cost_per_kwp.toLocaleString()} / kWp
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-400">報價總額 (若有)</div>
                  <div className="text-base font-black text-emerald-700 font-mono">
                    {inspectingRef.quotation_total_untaxed
                      ? `$${inspectingRef.quotation_total_untaxed.toLocaleString()}`
                      : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-400">區域 / 業主</div>
                  <div className="text-xs font-bold text-slate-700 mt-1 truncate">
                    {inspectingRef.region} {inspectingRef.owner ? `· ${inspectingRef.owner}` : ''}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {(inspectingRef.categories || [])
                  .filter(c => c.subtotal > 0 || (c.items && c.items.length > 0))
                  .map(cat => (
                    <div key={cat.category} className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-slate-800">
                        <span>{cat.category}</span>
                        <span className="font-mono text-indigo-700">
                          小計 ${cat.subtotal.toLocaleString()} （${cat.per_kwp.toLocaleString()} / kWp）
                        </span>
                      </div>
                      {cat.items && cat.items.length > 0 && (
                        <div className="divide-y divide-slate-100 text-xs">
                          {cat.items.map((it, idx) => (
                            <div
                              key={idx}
                              className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50"
                            >
                              <div className="min-w-0 flex-1 font-medium text-slate-700 break-words">
                                {it.name}
                                {it.note && <span className="ml-2 text-[11px] text-slate-400">({it.note})</span>}
                              </div>
                              <div className="font-mono text-slate-600 shrink-0">
                                {it.quantity.toLocaleString()} {it.unit} × ${it.unit_price.toLocaleString()} ={' '}
                                <strong className="text-slate-900">${Math.round(it.amount).toLocaleString()}</strong>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setInspectingRef(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                關閉
              </button>
              {perm.canCreate && (
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectingRef;
                    setInspectingRef(null);
                    openCreateModalWithPreset(target);
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy size={14} /> 以此歷史案作為底稿建立新預算書
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== Modal 2：新增預算書 × 歷史實績即時推薦精靈 ==================== */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles size={18} className="text-amber-400" />
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold">
                    新增工程預算書（六大產品 v6 公式 × 歷史實績參考）
                  </h3>
                  <p className="text-xs text-slate-400">
                    左側設定新案條件，右側即時篩選過往同產品最相近實績供對照或一鍵等比套用
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateBudgetSubmit} className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* 左欄：新預算案基本設定與底稿模式 */}
              <div className="flex-1 p-5 overflow-y-auto space-y-4 border-b lg:border-b-0 lg:border-r border-slate-200">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      1. 六大太陽能產品分類 <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={createForm.productCategory}
                      onChange={e => {
                        const nextCat = e.target.value as BudgetProductCategoryId;
                        setCreateForm(prev => ({
                          ...prev,
                          productCategory: nextCat,
                          voltageType: nextCat.startsWith('fish_') ? '高壓' : prev.voltageType,
                          initMode: 'v6_template',
                          selectedRefId: '',
                        }));
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-bold text-slate-800 bg-white outline-none focus:border-indigo-500"
                    >
                      {Object.values(SOLAR_BUDGET_PRODUCTS).map(p => (
                        <option key={p.id} value={p.id}>
                          {p.fullName}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {SOLAR_BUDGET_PRODUCTS[createForm.productCategory]?.description}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      案場 / 預算書名稱 <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={createForm.siteName}
                      onChange={e => setCreateForm({ ...createForm, siteName: e.target.value })}
                      placeholder="例：台南新市某廠房光電工程"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">業主 / 客戶公司</label>
                    <input
                      type="text"
                      value={createForm.ownerCompany}
                      onChange={e => setCreateForm({ ...createForm, ownerCompany: e.target.value })}
                      placeholder="例：元融自投 / 某某工業股份有限公司"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">
                      預計設置容量 (kWp) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={createForm.capacityKwp}
                      onChange={e => setCreateForm({ ...createForm, capacityKwp: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 text-sm font-mono font-bold outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">單片模組瓦數 (W)</label>
                    <input
                      type="number"
                      step="5"
                      min="300"
                      value={createForm.moduleWatt}
                      onChange={e => setCreateForm({ ...createForm, moduleWatt: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 text-sm font-mono outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">併網壓強</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['低壓', '高壓'] as const).map(v => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setCreateForm({ ...createForm, voltageType: v })}
                          className={clsx(
                            'h-9 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                            createForm.voltageType === v
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          )}
                        >
                          {v}併網
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">設備供料範圍</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCreateForm({ ...createForm, includesEquipment: true })}
                        className={clsx(
                          'h-9 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                          createForm.includesEquipment
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        )}
                      >
                        含模組/逆變器
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreateForm({ ...createForm, includesEquipment: false })}
                        className={clsx(
                          'h-9 rounded-xl text-xs font-bold border transition-colors cursor-pointer',
                          !createForm.includesEquipment
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        )}
                      >
                        業主供料
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">工程地點</label>
                    <input
                      type="text"
                      value={createForm.location}
                      onChange={e => setCreateForm({ ...createForm, location: e.target.value })}
                      placeholder="例：台南市新市區"
                      className="w-full h-9 px-3 rounded-xl border border-slate-300 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">施工區域運費條件</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCreateForm({ ...createForm, isIsland: false })}
                        className={clsx(
                          'h-9 rounded-xl text-xs font-bold border cursor-pointer',
                          !createForm.isIsland
                            ? 'bg-slate-800 text-white border-slate-800'
                            : 'bg-white text-slate-700 border-slate-300'
                        )}
                      >
                        台灣本島
                      </button>
                      <button
                        type="button"
                        onClick={() => setCreateForm({ ...createForm, isIsland: true })}
                        className={clsx(
                          'h-9 rounded-xl text-xs font-bold border cursor-pointer',
                          createForm.isIsland
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        )}
                      >
                        外島/離島加成
                      </button>
                    </div>
                  </div>
                </div>

                {/* 底稿生成模式選擇 */}
                <div className="pt-2 space-y-2">
                  <label className="block text-xs font-extrabold text-slate-700">2. 初始預算底稿產生方式</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCreateForm({ ...createForm, initMode: 'v6_template', selectedRefId: '' })}
                      className={clsx(
                        'p-3 rounded-xl border text-left transition-all cursor-pointer',
                        createForm.initMode === 'v6_template'
                          ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-200'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      )}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <Zap size={14} className="text-indigo-600" />
                        套用 v6 產品標準公式母版
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        依總表_20261204_v6 單價表自動推算鋼構重、盤體級距、技師簽證公式與 9.8% 管理費
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const firstRec = recommendedRefsForCreate[0]?.item;
                        setCreateForm(prev => ({
                          ...prev,
                          initMode: 'historical_case',
                          selectedRefId: prev.selectedRefId || firstRec?.id || '',
                        }));
                      }}
                      className={clsx(
                        'p-3 rounded-xl border text-left transition-all cursor-pointer',
                        createForm.initMode === 'historical_case'
                          ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-200'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      )}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <Layers size={14} className="text-emerald-600" />
                        引用右側歷史實績等比換算
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {createPreview.chosenRef
                          ? `已選：${createPreview.chosenRef.site_name}`
                          : '從右側點選任一過往實績案，自動依新案 kWp 等比例縮放數量'}
                      </p>
                    </button>
                  </div>
                </div>

                {/* 新案即時試算預覽條 */}
                <div className="p-3.5 rounded-xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-slate-400">
                      初始底稿預估未稅總成本（建立後可逐項微調所有數量與單價）
                    </div>
                    <div className="text-lg font-black font-mono text-amber-300">
                      ${Math.round(createPreview.summary.totalBudgetBookUntaxed).toLocaleString()}
                      <span className="text-xs text-white ml-2">
                        （${Math.round(createPreview.summary.totalBudgetBookUntaxed / createPreview.summary.kWp).toLocaleString()} / kWp）
                      </span>
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-slate-400">預設報價 (1.15倍) / 預估稅後淨利</div>
                    <div className="font-mono font-bold text-emerald-300">
                      ${Math.round(createPreview.summary.incomeA).toLocaleString()} （淨利 {createPreview.summary.netProfitPercent.toFixed(1)}%）
                    </div>
                  </div>
                </div>
              </div>

              {/* 右欄：同產品歷史實績智慧推薦面板 */}
              <div className="w-full lg:w-[410px] xl:w-[440px] bg-slate-50/90 p-4 sm:p-5 overflow-y-auto space-y-3 shrink-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <Database size={14} className="text-emerald-600" />
                    同產品歷史實績參考 ({recommendedRefsForCreate.length} 案)
                  </h4>
                  {statsByProduct[createForm.productCategory]?.avgCostPerKwp > 0 && (
                    <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                      同類均值 ${statsByProduct[createForm.productCategory].avgCostPerKwp.toLocaleString()}/kW
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500">
                  已依您輸入的 <strong>{createForm.capacityKwp || 0} kWp · {createForm.voltageType} · {createForm.includesEquipment ? '含設備' : '業主供料'}</strong> 自動排序最接近實績，點擊任一卡片即可直接引用作為新案底稿：
                </p>

                <div className="space-y-2">
                  {recommendedRefsForCreate.slice(0, 12).map(({ item }) => {
                    const isPicked =
                      createForm.initMode === 'historical_case' && createForm.selectedRefId === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() =>
                          setCreateForm(prev => ({
                            ...prev,
                            initMode: 'historical_case',
                            selectedRefId: item.id,
                          }))
                        }
                        className={clsx(
                          'p-3 rounded-xl border transition-all cursor-pointer',
                          isPicked
                            ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-indigo-300'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                              {isPicked && <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />}
                              <span className="truncate">{item.site_name}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono font-bold text-slate-700">
                                {item.capacity_kwp} kWp
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {item.voltage_type}
                              </span>
                              <span
                                className={clsx(
                                  'px-1.5 py-0.5 rounded font-bold',
                                  item.includes_equipment
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-sky-100 text-sky-800'
                                )}
                              >
                                {item.includes_equipment ? '含設備' : '業主供料'}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs font-black font-mono text-indigo-700">
                              ${item.cost_per_kwp.toLocaleString()}/kW
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              總計 ${(item.total_cost_untaxed / 10000).toFixed(1)}萬
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Modal 底部按鈕列 */}
              <div className="hidden" />
            </form>

            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                底稿來源：
                <strong className="text-slate-800 ml-1">
                  {createPreview.chosenRef
                    ? `引用歷史案「${createPreview.chosenRef.site_name}」等比換算`
                    : `${SOLAR_BUDGET_PRODUCTS[createForm.productCategory]?.shortName} v6 標準參數母版`}
                </strong>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={creatingBudget}
                  onClick={handleCreateBudgetSubmit as any}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus size={15} />
                  {creatingBudget ? '建立預算書中...' : '建立並進入預算編列'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== Modal 3：匯入新 Excel 預算書至歷史參考庫 ==================== */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowImportModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <Upload size={16} className="text-emerald-400" />
                匯入歷史工程預算書 Excel (.xlsx)
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleImportExcelSubmit} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-extrabold text-slate-700 mb-1">歸屬六大產品分類 *</label>
                <select
                  value={importForm.productCategory}
                  onChange={e =>
                    setImportForm({ ...importForm, productCategory: e.target.value as BudgetProductCategoryId })
                  }
                  className="w-full h-9 px-3 rounded-xl border border-slate-300 font-bold text-slate-800"
                >
                  {Object.values(SOLAR_BUDGET_PRODUCTS).map(p => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-extrabold text-slate-700 mb-1">選擇預算書 Excel 檔案 (.xlsx) *</label>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  required
                  onChange={e => setImportForm({ ...importForm, file: e.target.files?.[0] || null })}
                  className="w-full p-2 rounded-xl border border-dashed border-slate-300 bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">案場名稱 (留空自動抓表頭)</label>
                  <input
                    type="text"
                    value={importForm.siteName}
                    onChange={e => setImportForm({ ...importForm, siteName: e.target.value })}
                    placeholder="自動解析"
                    className="w-full h-9 px-3 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">設置容量 kWp (留空自動抓)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={importForm.capacityKwp}
                    onChange={e => setImportForm({ ...importForm, capacityKwp: e.target.value })}
                    placeholder="自動解析"
                    className="w-full h-9 px-3 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">併網壓強</label>
                  <select
                    value={importForm.voltageType}
                    onChange={e => setImportForm({ ...importForm, voltageType: e.target.value as any })}
                    className="w-full h-9 px-3 rounded-xl border border-slate-300"
                  >
                    <option value="低壓">低壓</option>
                    <option value="高壓">高壓</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">是否含模組/逆變器</label>
                  <select
                    value={String(importForm.includesEquipment)}
                    onChange={e => setImportForm({ ...importForm, includesEquipment: e.target.value === 'true' })}
                    className="w-full h-9 px-3 rounded-xl border border-slate-300"
                  >
                    <option value="true">含模組逆變器全套</option>
                    <option value="false">業主供料 (不含設備)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">備註說明</label>
                <input
                  type="text"
                  value={importForm.notes}
                  onChange={e => setImportForm({ ...importForm, notes: e.target.value })}
                  placeholder="例：含開挖埋管、特殊防蝕鍍鋅..."
                  className="w-full h-9 px-3 rounded-xl border border-slate-300"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-700 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={importingExcel}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {importingExcel ? '解析入庫中...' : '解析並存入歷史參考庫'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Budget;
