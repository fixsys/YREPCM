import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { useNavigate, useLocation } from 'react-router-dom';
import SignatureCanvas from 'react-signature-canvas';

const TimeInput24 = ({ value, onChange, className }: { value: string, onChange: (val: string) => void, className?: string }) => {
  const [h, m] = value ? value.split(':') : ['08', '00'];
  return (
    <div className={`flex items-center justify-center bg-white border rounded ${className}`}>
      <select value={h} onChange={e => onChange(`${e.target.value}:${m}`)} className="appearance-none bg-transparent outline-none text-center cursor-pointer hover:bg-slate-100 rounded py-1.5 w-12">
        {Array.from({length: 24}, (_, i) => String(i).padStart(2, '0')).map(hour => <option key={hour} value={hour}>{hour}</option>)}
      </select>
      <span className="font-bold text-slate-400 pb-0.5">:</span>
      <select value={m} onChange={e => onChange(`${h}:${e.target.value}`)} className="appearance-none bg-transparent outline-none text-center cursor-pointer hover:bg-slate-100 rounded py-1.5 w-12">
        {Array.from({length: 60}, (_, i) => String(i).padStart(2, '0')).map(min => <option key={min} value={min}>{min}</option>)}
      </select>
    </div>
  );
};

import { useAuthStore } from '../store/authStore';
import { usePermission } from '../utils/permissions';
import { CheckSquare, Plus, Clock, Search, FolderKanban, Camera, X, Trash2, FileText, Edit2, Printer, ZoomIn, ZoomOut, RotateCw, ChevronLeft, ChevronRight, Download } from 'lucide-react';

const safeParseJSON = (data: any, fallback: any = []) => {
  if (!data) return fallback;
  if (typeof data === 'string') {
    try { return JSON.parse(data); } catch (e) { return fallback; }
  }
  return data;
};


const TOOLBOX_WORK_ITEMS = ['測量、收方', '灌漿作業', '鋼筋綁紮', '模板作業', '鋼構作業', '吊掛作業', '浪板鋪設更換作業', '太陽能板鋪設作業', '機電設備作業', '機電配管線作業', '材料堆疊、環境整理', '其他(於備註欄說明)'];
const TOOLBOX_PHYSICAL_HAZARDS = ['跌落、墜落', '物體飛落', '異物入眼', '高、低溫接觸', '擦傷、刺傷、扭傷、壓傷、夾傷、割傷、碰撞', '噪音'];
const TOOLBOX_CHEMICAL_HAZARDS = ['化學性灼傷', '化學吸入'];
const TOOLBOX_FIRE_HAZARDS = ['火災', '爆炸'];
const TOOLBOX_ELECTRICAL_HAZARDS = ['感電'];
const TOOLBOX_PPE = ['安全帽', '安全鞋', '施工背心', '全身背負式安全帶', '防墜器', '安全眼鏡', '絕緣手套', '安全面罩', '防護衣', '防塵口罩', '防毒面具', '防化圍裙', '防化手套', '防化鞋'];
const TOOLBOX_SAFETY_FACILITIES = ['合梯', '爬梯', '施工架', '安全母索', '安全防墜網', '吊籠/護欄', '警示圍籬', '防火毯', '搶救設備', '滅火器', '通風設備', '檢電器', '高壓電防護設備', '接地棒', '漏電斷路器', '照明設備', '通訊設備', '氧乙炔焊防回火裝置', '電焊防電擊裝置'];
const TOOLBOX_WORK_AREAS = ['浪板屋頂', '建物屋頂', '地面', '圳溝', '蓄水池', '其他'];
const MFG_TOOLBOX_WORK_AREAS = ['新市廠', '營潮廠', '其他'];

const Onsite = ({ mode = 'ONSITE' }: { mode?: 'ONSITE' | 'MANUFACTURING' }) => {
  const isManufacturing = mode === 'MANUFACTURING';
  const activeToolboxWorkAreas = isManufacturing ? MFG_TOOLBOX_WORK_AREAS : TOOLBOX_WORK_AREAS;
  const pageTitle = isManufacturing ? '製造報工中心' : '現場報工中心';
  const dailyLabel = isManufacturing ? '每日生產回報' : '每日報工';
  const { token, user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<'TOOLBOX' | 'DAILY'>('TOOLBOX');
  const [searchQuery, setSearchQuery] = useState('');
  const [users, setUsers] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [dispatchOrders, setDispatchOrders] = useState<any[]>([]);
  const [projectExecFiles, setProjectExecFiles] = useState<any[]>([]);
  const [loadingExecFiles, setLoadingExecFiles] = useState(false);

  const formatDispatchItemLabel = (it: any) => {
    const memberOrDesc = (it?.member_no || it?.description || '').trim();
    const meta: string[] = [];
    if (!it?.member_no && it?.drawing_no) meta.push(`圖號:${it.drawing_no}`);
    if (it?.spec) meta.push(`規格:${it.spec}`);
    if (it?.length) meta.push(`長度:${it.length}`);
    if (it?.material) meta.push(`材質:${it.material}`);
    if (it?.note) meta.push(`${it.note}`);
    const metaStr = meta.length > 0 ? ` (${meta.join(' / ')})` : '';
    return `${memberOrDesc || it?.category || '加工工項'}${metaStr}`;
  };

  // Normalize item name (strip legacy '/ 數量:XX' or '(數量:XX)' for matching)
  const normalizeItemKey = (name: string) =>
    (name || '')
      .replace(/\s*\/?\s*數量:[^/)]+/g, '')
      .replace(/\(\s*\)/g, '')
      .trim();

  // 製造報工工具箱會議：將派工單格式化為「專案代碼+名稱 / 派工單號」
  const formatDispatchOrderWorkItem = useCallback((o: any) => {
    const code = (o?.project?.project_code || '').trim();
    const name = (o?.project?.name || o?.site_name || '').trim();
    const projText = [code, name].filter(Boolean).join(' ');
    return `${projText || '未指定專案'} / ${o?.dispatch_no || ''}`;
  }, []);

  // 檢查派工單是否已經受託單位主管簽核同意並蓋下收圖章（未完成前不可進行生產）
  const isDispatchOrderApproved = useCallback((o: any) => {
    return (
      o?.approval_status === '同意' &&
      Boolean(o?.drawing_received_date && String(o.drawing_received_date).trim() !== '')
    );
  }, []);

  // 工具箱會議 State
  const [toolboxMeetings, setToolboxMeetings] = useState<any[]>([]);
  const [isToolboxModalOpen, setIsToolboxModalOpen] = useState(false);
  const [editingToolboxId, setEditingToolboxId] = useState<string | null>(null);
  const [toolboxForm, setToolboxForm] = useState({
    project_id: '',
    dispatch_order_id: '',
    record_date: new Date().toISOString().slice(0, 10),
    recorder_id: user?.id || '',
    worker_count: '',
    work_category: '土木',
    work_content: '',
    safety_check_1: false,
    safety_check_2: false,
    safety_check_3: false,
    work_area: '',
    work_items: [] as any[],
    hazards: [] as string[],
    safety_measures: [] as string[],
    other_risks: '',
    equipments: [] as any[],
    signatures: [] as string[]
  });
  const [toolboxPhotos, setToolboxPhotos] = useState<File[]>([]);
  const [toolboxPreviewUrls, setToolboxPreviewUrls] = useState<string[]>([]);
  const [signatureModal, setSignatureModal] = useState<{ isOpen: boolean; index: number }>({ isOpen: false, index: 0 });
  const sigCanvas = useRef<any>(null);

  // 每日報工 State
  const [laborReports, setLaborReports] = useState<any[]>([]);
  const [isLaborModalOpen, setIsLaborModalOpen] = useState(false);
  const [editingLaborId, setEditingLaborId] = useState<string | null>(null);
  const [laborForm, setLaborForm] = useState({
    project_id: '',
    dispatch_order_id: '',
    report_date: new Date().toISOString().slice(0, 10),
    weather: '晴',
    recorder_id: user?.id || '',
    pm_id: '',
    work_category: '土木',
    drawing_number: '',
    drawing_revision: '',
    construction_location: '',
    drawing_check_result: '符合圖說',
    drawing_check_confirmed: false,
    safety_check_1: false,
    safety_check_2: false,
    safety_check_3: false,
    tomorrow_plan: '',
    additional_notes: ''
  });
  const [laborSubMode, setLaborSubMode] = useState<'STANDARD' | 'OUTSOURCED'>('STANDARD');
  const isOutsourcedMode = !isManufacturing && laborSubMode === 'OUTSOURCED';
  const [laborPhotosClose, setLaborPhotosClose] = useState<File[]>([]);
  const [laborPhotosMid, setLaborPhotosMid] = useState<File[]>([]);
  const [laborPhotosFar, setLaborPhotosFar] = useState<File[]>([]);
  const [laborPhotosOther, setLaborPhotosOther] = useState<File[]>([]);
  const [categoryPhotos, setCategoryPhotos] = useState<Record<string, { close: File[]; mid: File[]; far: File[] }>>({});
  const [engineers, setEngineers] = useState<string[]>(['']);
  type DispatchWorker = {
    name: string;
    start_time: string;
    end_time: string;
    work_category: string;
    work_item: string;
    work_stage?: string;
    work_hours: number;
  };
  const [dispatchWorkers, setDispatchWorkers] = useState<DispatchWorker[]>([]);

  type Equipment = {
    name: string;
    quantity: number;
    hours: number;
  };
  const [equipments, setEquipments] = useState<Equipment[]>([]);

  const calculateWorkHours = (start: string, end: string) => {
    if (!start || !end) return 0;
    const [startH, startM] = start.split(':').map(Number);
    const [endH, endM] = end.split(':').map(Number);
    let diffHours = (endH + endM / 60) - (startH + startM / 60);
    if (startH <= 12 && endH >= 13) diffHours -= 1;
    return Math.max(0, parseFloat(diffHours.toFixed(1)));
  };
  const [viewingRecord, setViewingRecord] = useState<{type: 'toolbox' | 'labor', data: any} | null>(null);
  const [lightbox, setLightbox] = useState<{
    isOpen: boolean;
    images: string[];
    currentIndex: number;
    title: string;
    scale: number;
    rotation: number;
    offset: { x: number; y: number };
  }>({
    isOpen: false,
    images: [],
    currentIndex: 0,
    title: '圖片預覽',
    scale: 1,
    rotation: 0,
    offset: { x: 0, y: 0 },
  });
  const [isDraggingImg, setIsDraggingImg] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number }>({ x: 0, y: 0, ox: 0, oy: 0 });

  const openImageViewer = useCallback((images: string[], index = 0, title = '圖片預覽') => {
    const valid = (images || []).filter(Boolean);
    if (valid.length === 0) return;
    setLightbox({
      isOpen: true,
      images: valid,
      currentIndex: Math.min(Math.max(0, index), valid.length - 1),
      title,
      scale: 1,
      rotation: 0,
      offset: { x: 0, y: 0 },
    });
  }, []);

  useEffect(() => {
    if (!lightbox.isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(prev => ({ ...prev, isOpen: false }));
      } else if (e.key === 'ArrowLeft' && lightbox.images.length > 1) {
        setLightbox(prev => ({
          ...prev,
          currentIndex: (prev.currentIndex - 1 + prev.images.length) % prev.images.length,
          scale: 1,
          rotation: 0,
          offset: { x: 0, y: 0 },
        }));
      } else if (e.key === 'ArrowRight' && lightbox.images.length > 1) {
        setLightbox(prev => ({
          ...prev,
          currentIndex: (prev.currentIndex + 1) % prev.images.length,
          scale: 1,
          rotation: 0,
          offset: { x: 0, y: 0 },
        }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox.isOpen, lightbox.images.length]);
  const MANUFACTURING_STAGES = [
    { key: '一次加工', stepNum: '①', label: '① 一次加工', shortLabel: '① 一次加工', sub: '裁切/鑽孔/下料', isFactoryLabor: true },
    { key: '二次加工', stepNum: '②', label: '② 二次加工', shortLabel: '② 二次加工', sub: '組立/焊接/整修', isFactoryLabor: true },
    { key: '送至鍍鋅廠', stepNum: '③', label: '③ 送至鍍鋅廠', shortLabel: '③ 送至鍍鋅廠', sub: '委外鍍鋅/表面處理', isFactoryLabor: false },
    { key: '鍍鋅完成出貨至案場', stepNum: '④', label: '④ 鍍鋅完成出貨至案場', shortLabel: '④ 出貨至案場', sub: '成品出貨至工地', isFactoryLabor: false },
  ] as const;

  type WorkItem = {
    category?: string;
    name: string;
    stage?: string;
    target_quantity?: string;
    unit?: string;
    progress: string;
    notes?: string;
    worker_count?: string;
    work_hours?: string;
    inspection?: {
      fields: Record<string, string>;
      checks: boolean[];
      result: string;
      note: string;
      photo?: string | File;
    }
  };
  const [workItems, setWorkItems] = useState<WorkItem[]>([
    {
      category: '',
      name: '',
      stage: isManufacturing ? '一次加工' : undefined,
      target_quantity: '',
      progress: '',
      worker_count: '',
      work_hours: '',
    },
  ]);

  const INSPECTION_TEMPLATES: Record<string, { fields: string[], checks: string[], results: string[], photoLabel: string }> = {
    'PC': {
      fields: ['控制點/基準點', '軸線/座標', '設計高程/實測高程', '允許誤差/實測差值'],
      checks: ['已核對圖號、版次、尺寸與施工範圍', '儀器、控制點、軸線、座標與高程正確', '測量結果在允許誤差內並完成複核', '材料、機具及施工面已確認可施工'],
      results: ['合格，可繼續施工', '不合格'],
      photoLabel: 'PC自主檢查照片'
    },
    '板模': {
      fields: [],
      checks: ['鋼筋號數、間距、數量及搭接長度符合圖說', '保護層墊塊、綁紮固定及預留筋位置正確', '鋼筋表面無油污、浮鏽及影響品質之雜物', '模板內清潔、預埋件及基礎螺栓位置已確認'],
      results: ['符合，可繼續施工', '不符合'],
      photoLabel: '板模自主檢查照片'
    },
    '回填': {
      fields: [],
      checks: ['回填材料種類、含水狀況及雜物清除符合要求', '基礎、管線及隱蔽部位已完成查驗與影像留存', '分層回填厚度、夯實方式及壓實度符合規範', '回填完成高程、排水坡度及周邊清潔已確認'],
      results: ['合格，送公司審核', '不合格'],
      photoLabel: '回填自主檢查照片'
    }
  };

  const DEFAULT_WORK_CATEGORIES = ['土木', '機電', '模組', '鋼構'];
  const WEATHER_OPTIONS = ['晴', '陰', '雨', '大雨', '颱風', '其他'];

  const categoryToItems: Record<string, string[]> = useMemo(() => {
    const defaultCategories: Record<string, string[]> = {
      '土木': ['整地', '放樣', '開挖', 'PC', '鋼筋綁紮', '大底澆置', '板模', '灌漿', '基礎螺栓', '拆模', '回填', '其他'],
      '機電': ['DC－模組串列接線', 'DC－直流電纜佈設', 'DC－絕緣阻抗測試', 'DC－逆變器接線', 'AC－交流電纜佈設', 'AC－配電盤安裝', 'AC－接地及防雷施工', 'AC－功能測試', '台電申報／竣工資料', '台電會勘／預計掛表', '其他機電工程'],
      '模組': ['模組進場點收', '模組搬運上架', '模組定位排列', '中壓塊安裝', '側壓塊安裝', '模組鎖固扭力確認', '模組外觀及破損檢查', '其他模組工程'],
      '鋼構': ['錨栓及柱腳放樣', '鋼柱吊裝', '鋼柱及主梁吊裝', '次梁及斜撐安裝', '梁柱接頭螺栓安裝', '高強度螺栓終鎖', '現場焊接作業', '柱腳無收縮灌漿', '鍍鋅層修補', '其他鋼構工程'],
    };

    if (isManufacturing) {
      const selectedOrder = dispatchOrders.find(o => o.id === laborForm.dispatch_order_id);
      if (selectedOrder && Array.isArray(selectedOrder.items) && selectedOrder.items.length > 0) {
        const mapped: Record<string, string[]> = {};
        selectedOrder.items.forEach((it: any) => {
          const cat = (it.category || '生產加工').trim();
          const label = formatDispatchItemLabel(it);
          if (!mapped[cat]) mapped[cat] = [];
          if (!mapped[cat].includes(label)) mapped[cat].push(label);
        });
        if (Object.keys(mapped).length > 0) return mapped;
      }

      if (laborForm.project_id) {
        const projectOrders = dispatchOrders.filter(o => o.project_id === laborForm.project_id);
        const mapped: Record<string, string[]> = {};
        projectOrders.forEach(o => {
          if (Array.isArray(o.items)) {
            o.items.forEach((it: any) => {
              const cat = (it.category || '生產加工').trim();
              const label = formatDispatchItemLabel(it);
              if (!mapped[cat]) mapped[cat] = [];
              if (!mapped[cat].includes(label)) mapped[cat].push(label);
            });
          }
        });
        if (Object.keys(mapped).length > 0) return mapped;
      }
    }
    
    if (laborForm.project_id) {
      const project = projects.find(p => p.id === laborForm.project_id);
      if (project && project.work_items_config && !Array.isArray(project.work_items_config) && Object.keys(project.work_items_config).length > 0) {
        const config = project.work_items_config as Record<string, any[]>;
        const mapped: Record<string, string[]> = {};
        for (const cat in config) {
          if (Array.isArray(config[cat])) {
            mapped[cat] = config[cat].filter(item => item && item.name).map((item: any) => item.name);
          }
        }
        if (Object.keys(mapped).length > 0) {
          return mapped;
        }
      }
    }
    return defaultCategories;
  }, [isManufacturing, laborForm.dispatch_order_id, laborForm.project_id, dispatchOrders, projects]);

  // 查詢工項對應之目標數量 (契約數量 / 派工單需求數量)
  const getTargetQuantityForItem = useCallback(
    (category: string, itemName: string, overrideProjectId?: string, overrideDispatchOrderId?: string): string => {
      if (!itemName) return '';
      const normKey = normalizeItemKey(itemName);
      const pid = overrideProjectId ?? laborForm.project_id;
      const doId = overrideDispatchOrderId ?? laborForm.dispatch_order_id;

      // 1. 若為製造報工或有選派工單，從派工單明細查找數量
      const targetOrders = doId
        ? dispatchOrders.filter(o => o.id === doId)
        : pid
        ? dispatchOrders.filter(o => o.project_id === pid)
        : dispatchOrders;
      for (const ord of targetOrders) {
        if (Array.isArray(ord.items)) {
          for (const it of ord.items) {
            const label = formatDispatchItemLabel(it);
            if (label === itemName || normalizeItemKey(label) === normKey || (it.member_no && itemName.startsWith(it.member_no))) {
              if (it.quantity !== undefined && it.quantity !== null && String(it.quantity).trim() !== '') {
                const numMatch = String(it.quantity).match(/(\d+(?:\.\d+)?)/);
                return numMatch ? numMatch[1] : String(it.quantity).trim();
              }
            }
          }
        }
      }

      // 2. 從專案施工細項設定 (work_items_config) 查找契約數量
      if (pid) {
        const proj = projects.find(p => p.id === pid);
        if (proj && proj.work_items_config && !Array.isArray(proj.work_items_config)) {
          const cfg = proj.work_items_config as Record<string, any[]>;
          const searchCats = category && cfg[category] ? [cfg[category], ...Object.values(cfg)] : Object.values(cfg);
          for (const arr of searchCats) {
            if (Array.isArray(arr)) {
              const found = arr.find((c: any) => c && (c.name === itemName || normalizeItemKey(c.name) === normKey));
              if (found && found.contractQuantity !== undefined && found.contractQuantity !== null && String(found.contractQuantity) !== '') {
                return String(found.contractQuantity);
              }
            }
          }
        }
      }

      // 3. 相容舊格式：若舊名稱含有「數量:50」自動擷取
      const legacyMatch = itemName.match(/數量:\s*(\d+(?:\.\d+)?)/);
      if (legacyMatch) return legacyMatch[1];

      return '';
    },
    [dispatchOrders, projects, laborForm.project_id, laborForm.dispatch_order_id]
  );

  // 計算截至指定日期(含)前，同專案/同派工單下某工項（支援依 category 與 stage 分開累計）的歷史累計完成數量（不含當前編輯中或指定排除之報表）
  const getPastAccumulatedQty = useCallback(
    (
      itemName: string,
      projectId: string,
      dispatchOrderId: string,
      excludeReportId?: string | null,
      upToDate?: string,
      stage?: string,
      category?: string
    ) => {
      if (!itemName) return 0;
      const normTarget = normalizeItemKey(itemName);
      const targetCat = String(category || '').trim();
      const seenReportIds = new Set<string>();
      const candidateReports: any[] = [];

      if (dispatchOrderId) {
        const ord = dispatchOrders.find(o => o.id === dispatchOrderId);
        if (ord && Array.isArray(ord.laborReports)) {
          ord.laborReports.forEach((r: any) => {
            if (r?.id && !seenReportIds.has(r.id)) {
              seenReportIds.add(r.id);
              candidateReports.push({ ...r, project_id: ord.project_id, dispatch_order_id: ord.id });
            }
          });
        }
      }
      laborReports.forEach(r => {
        if (r?.id && !seenReportIds.has(r.id)) {
          seenReportIds.add(r.id);
          candidateReports.push(r);
        }
      });

      // 檢查該專案設定中是否有多個類別包含同名工項
      let sameNameInMultipleCats = false;
      if (targetCat && projectId) {
        const proj = projects.find(p => p.id === projectId);
        if (proj && proj.work_items_config && !Array.isArray(proj.work_items_config)) {
          let hitCats = 0;
          Object.values(proj.work_items_config as Record<string, any[]>).forEach(arr => {
            if (Array.isArray(arr) && arr.some(c => c && normalizeItemKey(c.name) === normTarget)) {
              hitCats++;
            }
          });
          sameNameInMultipleCats = hitCats > 1;
        }
      }

      let sum = 0;
      candidateReports.forEach(r => {
        if (excludeReportId && r.id === excludeReportId) return;
        if (dispatchOrderId && r.dispatch_order_id && r.dispatch_order_id !== dispatchOrderId) return;
        if (projectId && r.project_id && r.project_id !== projectId) return;
        if (upToDate && r.report_date && new Date(r.report_date).getTime() > new Date(upToDate).getTime()) return;
        const rItems = safeParseJSON(r.work_items, []);
        const rFirstCat = String(r.work_category || '').split('、')[0].trim();
        if (Array.isArray(rItems)) {
          rItems.forEach((wi: any) => {
            if (wi && (wi.name === itemName || normalizeItemKey(wi.name) === normTarget)) {
              if (stage) {
                const wiStage = (wi.stage || '一次加工').trim();
                if (wiStage !== stage) return;
              }
              if (targetCat && !stage) {
                const wiCat = String(wi.category || rFirstCat || '').trim();
                if (wiCat && wiCat !== targetCat) return;
                if (!wiCat && sameNameInMultipleCats) return;
              }
              const val = parseFloat(String(wi.progress || '').replace(/,/g, ''));
              if (!Number.isNaN(val)) sum += val;
            }
          });
        }
      });
      return Math.round(sum * 100) / 100;
    },
    [laborReports, dispatchOrders, projects]
  );

  const WORK_CATEGORIES = useMemo(() => {
    const cats = Object.keys(categoryToItems);
    return cats.length > 0 ? cats : DEFAULT_WORK_CATEGORIES;
  }, [categoryToItems]);

  // 發包模式下：依「工作類別與工項進度」目前選取的所有不重複工程類別，決定要顯示幾個工程照片上傳區塊
  const distinctWorkCategories = useMemo(() => {
    const list: string[] = [];
    workItems.forEach(w => {
      const cat = (w.category || (laborForm.work_category || '').split('、')[0] || WORK_CATEGORIES[0] || '土木').trim();
      if (cat && !list.includes(cat)) list.push(cat);
    });
    if (list.length === 0) {
      list.push((laborForm.work_category || '').split('、')[0] || WORK_CATEGORIES[0] || '土木');
    }
    return list;
  }, [workItems, laborForm.work_category, WORK_CATEGORIES]);

  // 發包模式下：現場工程師指派與現場派工人員姓名皆自動帶入紀錄者並記錄工時
  useEffect(() => {
    if (!isLaborModalOpen || !isOutsourcedMode) return;
    const recUser = users.find((u: any) => u.id === laborForm.recorder_id);
    const recName = (recUser?.name || user?.name || '').trim();
    if (!recName) return;
    setEngineers(prev => {
      const clean = prev.map(s => s.trim()).filter(Boolean);
      if (clean.length === 0) return [recName];
      if (!clean.includes(recName)) return [recName, ...clean];
      return prev;
    });
    setDispatchWorkers(prev => {
      const first = prev[0];
      const st = first?.start_time || '08:00';
      const et = first?.end_time || '17:00';
      const hrs = calculateWorkHours(st, et);
      return [
        {
          name: recName,
          start_time: st,
          end_time: et,
          work_category: first?.work_category || '駐場監工',
          work_item: first?.work_item || '現場管理',
          work_hours: hrs,
        },
      ];
    });
  }, [isLaborModalOpen, isOutsourcedMode, laborForm.recorder_id, users, user?.name]);

  const toolboxCategories = useMemo(() => {
    if (isManufacturing) {
      const selectedLabels = new Set((toolboxForm.work_items || []).map((w: any) => w?.name));
      const matchedOrders = dispatchOrders.filter(
        o => o.id === toolboxForm.dispatch_order_id || selectedLabels.has(formatDispatchOrderWorkItem(o))
      );
      const sourceOrders = matchedOrders.length > 0 ? matchedOrders : dispatchOrders;
      const cats = new Set<string>();
      sourceOrders.forEach(o => {
        if (Array.isArray(o.items)) {
          o.items.forEach((it: any) => {
            const c = (it?.category || '').trim();
            if (c) cats.add(c);
          });
        }
      });
      if (cats.size > 0) return Array.from(cats);
      return ['RH鋼/柱', 'RH鋼/樑', 'C鋼', '槽鋼', '零件板', '鋼構加工'];
    }
    if (toolboxForm.project_id) {
      const project = projects.find(p => p.id === toolboxForm.project_id);
      if (project && project.work_items_config && !Array.isArray(project.work_items_config)) {
        const cats = Object.keys(project.work_items_config);
        if (cats.length > 0) return cats;
      }
    }
    return DEFAULT_WORK_CATEGORIES;
  }, [isManufacturing, toolboxForm.dispatch_order_id, toolboxForm.project_id, toolboxForm.work_items, dispatchOrders, projects, formatDispatchOrderWorkItem]);

  useEffect(() => {
    if (isLaborModalOpen && workItems.length === 0) {
      const defaultCat = WORK_CATEGORIES[0] || laborForm.work_category || (isManufacturing ? 'RH鋼/柱' : '土木');
      const defaultName = categoryToItems[defaultCat]?.[0] || '';
      const newItem: WorkItem = {
        category: defaultCat,
        name: defaultName,
        stage: isManufacturing ? '一次加工' : undefined,
        progress: '',
      };
      if (defaultCat === '土木' && INSPECTION_TEMPLATES[defaultName]) {
        const tpl = INSPECTION_TEMPLATES[defaultName];
        newItem.inspection = {
          fields: tpl.fields.reduce((acc, f) => ({...acc, [f]: ''}), {}),
          checks: new Array(tpl.checks.length).fill(false),
          result: tpl.results[0],
          note: ''
        };
      }
      setWorkItems([newItem]);
    }
  }, [isLaborModalOpen, WORK_CATEGORIES, categoryToItems, isManufacturing]);

  useEffect(() => {
    if (!isLaborModalOpen || isOutsourcedMode) return;
    
    const aggregated = dispatchWorkers
      .filter(w => w.name.trim() !== '' && w.work_item)
      .reduce((acc, w) => {
        const cat = w.work_category || WORK_CATEGORIES[0] || '土木';
        const stg = isManufacturing ? (w.work_stage || '一次加工') : '';
        const key = isManufacturing ? `${cat}:::${w.work_item}:::${stg}` : `${cat}:::${w.work_item}`;
        if (!acc[key]) {
          acc[key] = { category: cat, itemName: w.work_item, stage: stg || undefined, count: 0, hours: 0 };
        }
        acc[key].count += 1;
        acc[key].hours += Number(w.work_hours) || 0;
        return acc;
      }, {} as Record<string, { category: string; itemName: string; stage?: string; count: number; hours: number }>);

    const hasAnyDispatch = dispatchWorkers.some(w => w.name.trim() !== '');
    if (!hasAnyDispatch) return;

    setWorkItems(prevItems => {
      let newItems = [...prevItems];
      let changed = false;

      newItems = newItems.map(item => {
        const itemCat = item.category || laborForm.work_category || WORK_CATEGORIES[0] || '土木';
        const itemStg = isManufacturing ? (item.stage || '一次加工') : '';
        const key = isManufacturing ? `${itemCat}:::${item.name}:::${itemStg}` : `${itemCat}:::${item.name}`;
        const agg =
          aggregated[key] ||
          Object.values(aggregated).find(
            a => a.itemName === item.name && (!isManufacturing || !a.stage || a.stage === itemStg)
          );
        const newCount = agg ? agg.count.toString() : '';
        const newHours = agg ? agg.hours.toString() : '';
        if (
          item.worker_count !== newCount ||
          item.work_hours !== newHours ||
          !item.category ||
          (isManufacturing && !item.stage)
        ) {
          changed = true;
          return {
            ...item,
            category: itemCat,
            stage: isManufacturing ? itemStg : item.stage,
            worker_count: newCount,
            work_hours: newHours,
          };
        }
        return item;
      });

      const existingKeys = new Set(
        newItems.map(i => {
          const c = i.category || laborForm.work_category || WORK_CATEGORIES[0];
          return isManufacturing ? `${c}:::${i.name}:::${i.stage || '一次加工'}` : `${c}:::${i.name}`;
        })
      );
      for (const [key, data] of Object.entries(aggregated)) {
        if (!existingKeys.has(key)) {
          changed = true;
          const newItem: WorkItem = {
            category: data.category,
            name: data.itemName,
            stage: isManufacturing ? (data.stage || '一次加工') : undefined,
            progress: '',
            worker_count: data.count.toString(),
            work_hours: data.hours.toString()
          };
          if (data.category === '土木' && INSPECTION_TEMPLATES[data.itemName]) {
            const tpl = INSPECTION_TEMPLATES[data.itemName];
            newItem.inspection = {
              fields: tpl.fields.reduce((acc, f) => ({...acc, [f]: ''}), {}),
              checks: new Array(tpl.checks.length).fill(false),
              result: tpl.results[0],
              note: ''
            };
          }
          if (newItems.length === 1 && !newItems[0].progress && (!newItems[0].name || !newItems[0].worker_count)) {
            newItems = [newItem];
          } else {
            newItems.push(newItem);
          }
        }
      }

      return changed ? newItems : prevItems;
    });
  }, [dispatchWorkers, WORK_CATEGORIES, laborForm.work_category, isLaborModalOpen, isOutsourcedMode, isManufacturing]);

  useEffect(() => {
    const urls = toolboxPhotos.map(file => URL.createObjectURL(file));
    setToolboxPreviewUrls(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [toolboxPhotos]);

  useEffect(() => {
    if (!isLaborModalOpen || !laborForm.project_id) {
      setProjectExecFiles([]);
      return;
    }
    let cancelled = false;
    setLoadingExecFiles(true);
    axios
      .get(`/api/projects/${laborForm.project_id}/files`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(res => {
        if (!cancelled) {
          setProjectExecFiles(Array.isArray(res.data) ? res.data : []);
        }
      })
      .catch(() => {
        if (!cancelled) setProjectExecFiles([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingExecFiles(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLaborModalOpen, laborForm.project_id, token]);

  useEffect(() => {
    fetchData();
  }, [token, mode]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [tbRes, laborRes, uRes, projRes, doRes] = await Promise.all([
        axios.get(`/api/toolbox-meetings?module_type=${mode}`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`/api/labor-reports?module_type=${mode}`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/users', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/projects', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/dispatch-orders', { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: [] }))
      ]);
      setToolboxMeetings(tbRes.data);
      setLaborReports(laborRes.data);
      setUsers(uRes.data);
      setProjects(projRes.data);
      setDispatchOrders(doRes.data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const location = useLocation();
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const viewType = searchParams.get('viewType');
    const viewId = searchParams.get('viewId');
    if (viewType && viewId) {
      if (viewType === 'toolbox' && toolboxMeetings.length > 0) {
        const t = toolboxMeetings.find(m => String(m.id) === viewId);
        if (t) setViewingRecord({ type: 'toolbox', data: t });
      } else if (viewType === 'labor' && laborReports.length > 0) {
        const l = laborReports.find(r => String(r.id) === viewId);
        if (l) setViewingRecord({ type: 'labor', data: l });
      }
    }
  }, [location.search, toolboxMeetings, laborReports]);

  const handleToolboxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const missing: string[] = [];
    const validToolboxWorkItems = isManufacturing
      ? (toolboxForm.work_items || []).filter((w: any) => w && w.name && String(w.name).trim() !== '')
      : (toolboxForm.work_items || []);

    if (isManufacturing) {
      if (validToolboxWorkItems.length === 0) {
        missing.push('「工作內容」：請至少選擇一筆今日參與生產的「專案與已簽核派工單號」');
      } else {
        (toolboxForm.work_items || []).forEach((row: any, idx: number) => {
          if (row?.project_id) {
            const projOrders = dispatchOrders.filter((o: any) => String(o.project_id) === String(row.project_id));
            if (projOrders.length > 0 && !row.dispatch_order_id) {
              missing.push(`「工作內容」第 ${idx + 1} 列：已選擇專案，請接著選擇已簽核同意並蓋收圖章的「派工單號」`);
            } else if (row.dispatch_order_id) {
              const ord = dispatchOrders.find((o: any) => String(o.id) === String(row.dispatch_order_id));
              if (ord && !isDispatchOrderApproved(ord)) {
                missing.push(
                  `「工作內容」第 ${idx + 1} 列：派工單（${ord.dispatch_no}）尚未經受託單位（${ord.target_dept}）主管簽核同意並蓋下收圖章，不可進行生產！`
                );
              }
            }
          }
        });
      }
    } else if (!toolboxForm.project_id) {
      missing.push('「專案代碼」：請選擇所屬專案');
    }

    if (!toolboxForm.record_date) {
      missing.push('「會議日期」：請填寫會議日期');
    }

    const workerCountNum = parseInt(toolboxForm.worker_count || '0', 10);
    if (!toolboxForm.worker_count || Number.isNaN(workerCountNum) || workerCountNum <= 0) {
      missing.push('「上工人數」：請填寫大於 0 的上工人數');
    }

    if (!toolboxForm.work_category || String(toolboxForm.work_category).trim() === '') {
      missing.push('「工程類別」：請至少勾選一項工程類別');
    }

    if (!toolboxForm.work_content || String(toolboxForm.work_content).trim() === '') {
      missing.push('「今日工作內容」：請填寫今日工作內容簡述');
    }

    if (!toolboxForm.work_area || toolboxForm.work_area === '其他填寫...') {
      missing.push('「施工區域」：請選擇施工區域（若選「其他」請填寫區域說明）');
    }

    if (!isManufacturing && validToolboxWorkItems.length === 0) {
      missing.push('「詳細作業內容 — 工作內容」：請至少勾選一項工作項目');
    }

    if (workerCountNum > 0) {
      const missingSigNums: number[] = [];
      for (let i = 0; i < workerCountNum; i++) {
        if (!toolboxForm.signatures?.[i]) {
          missingSigNums.push(i + 1);
        }
      }
      if (missingSigNums.length > 0) {
        missing.push(`「現場施工人員簽名」：上工人數為 ${workerCountNum} 人，尚缺第 ${missingSigNums.join('、')} 位人員簽名`);
      }
    }

    if (!editingToolboxId && toolboxPhotos.length < 2) {
      missing.push(`「會議照片上傳」：必須上傳至少 2 張照片（目前已選 ${toolboxPhotos.length} 張，還差 ${2 - toolboxPhotos.length} 張）`);
    } else if (editingToolboxId && toolboxPhotos.length === 1) {
      missing.push('「會議照片上傳」：若要更新照片，必須上傳至少 2 張（目前已選 1 張，不更新請移除）');
    }

    const uncheckedSafety: string[] = [];
    if (!toolboxForm.safety_check_1) uncheckedSafety.push('第 1 項 (危害告知與安全作業說明)');
    if (!toolboxForm.safety_check_2) uncheckedSafety.push('第 2 項 (禁酒、安全帽及安全鞋確認)');
    if (!toolboxForm.safety_check_3) uncheckedSafety.push('第 3 項 (了解工作內容與緊急應變)');
    if (uncheckedSafety.length > 0) {
      missing.push(`「工安提醒與確認」：請勾選 ${uncheckedSafety.join('、')}`);
    }

    if (missing.length > 0) {
      return alert(`⚠️ 工具箱會議尚有欄位未完成，請補齊或修正以下項目：\n\n• ${missing.join('\n• ')}`);
    }

    setIsSubmitting(true);
    const formData = new FormData();
    formData.append('module_type', mode);
    const resolvedProjectId =
      toolboxForm.project_id ||
      (isManufacturing
        ? validToolboxWorkItems.find((w: any) => w.project_id)?.project_id ||
          dispatchOrders.find(o => validToolboxWorkItems.some((w: any) => w.name === formatDispatchOrderWorkItem(o)))?.project_id ||
          projects[0]?.id ||
          ''
        : '');
    Object.entries({ ...toolboxForm, project_id: resolvedProjectId, work_items: validToolboxWorkItems }).forEach(([key, val]) => {
      if (key === 'equipments') {
        formData.append(key, JSON.stringify((val as any[]).filter(e => e.name && e.quantity > 0)));
      } else if (val !== null && val !== undefined) {
        formData.append(key, typeof val === 'object' ? JSON.stringify(val) : String(val));
      }
    });
    toolboxPhotos.forEach(file => formData.append('photos', file));

    try {
      const url = editingToolboxId ? `/api/toolbox-meetings/${editingToolboxId}` : '/api/toolbox-meetings';
      const method = editingToolboxId ? 'put' : 'post';
      await axios[method](url, formData, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' }
      });
      setIsToolboxModalOpen(false);
      setToolboxPhotos([]);
      fetchData();
      alert('工具箱會議紀錄已成功送出！');
    } catch (err: any) {
      const serverMsg = err?.response?.data?.error;
      alert(serverMsg || `${editingToolboxId ? '更新工具箱會議失敗' : '新增工具箱會議失敗'}：${err?.message || '請檢查網路連線或聯絡管理員'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddToolbox = () => {
    setEditingToolboxId(null);
    setToolboxForm({
      project_id: '',
      dispatch_order_id: '',
      record_date: new Date().toISOString().slice(0, 10),
      recorder_id: user?.id || '',
      worker_count: '',
      work_category: isManufacturing ? '鋼構加工' : '土木',
      work_content: '',
      safety_check_1: false,
      safety_check_2: false,
      safety_check_3: false,
      work_area: '',
      work_items: isManufacturing ? [{ project_id: '', dispatch_order_id: '', name: '', note: '' }] : [],
      hazards: [],
      safety_measures: [],
      equipments: [],
      other_risks: '',
      signatures: []
    });
    setToolboxPhotos([]);
    setIsToolboxModalOpen(true);
  };

  const handleEditToolbox = (t: any) => {
    setEditingToolboxId(t.id);
    const rawItems = safeParseJSON(t.work_items, []);
    const hydratedItems = isManufacturing
      ? (Array.isArray(rawItems) && rawItems.length > 0
          ? rawItems.map((w: any) => {
              if (w.project_id && w.dispatch_order_id) return w;
              const matchedOrder = dispatchOrders.find(
                (o: any) =>
                  o.id === w.dispatch_order_id ||
                  formatDispatchOrderWorkItem(o) === w.name ||
                  (o.dispatch_no && String(w.name || '').includes(o.dispatch_no))
              );
              const matchedProj =
                projects.find((p: any) => p.id === (w.project_id || matchedOrder?.project_id)) ||
                projects.find(
                  (p: any) =>
                    (p.project_code && String(w.name || '').includes(p.project_code)) ||
                    (p.name && String(w.name || '').includes(p.name))
                );
              return {
                ...w,
                project_id: w.project_id || matchedOrder?.project_id || matchedProj?.id || '',
                dispatch_order_id: w.dispatch_order_id || matchedOrder?.id || '',
              };
            })
          : [{ project_id: t.project_id || '', dispatch_order_id: t.dispatch_order_id || '', name: '', note: '' }])
      : rawItems;

    setToolboxForm({
      project_id: t.project_id,
      dispatch_order_id: t.dispatch_order_id || '',
      record_date: new Date(t.record_date).toISOString().slice(0, 10),
      recorder_id: t.recorder_id,
      worker_count: t.worker_count.toString(),
      work_category: t.work_category,
      work_content: t.work_content,
      safety_check_1: t.safety_check_1,
      safety_check_2: t.safety_check_2,
      safety_check_3: t.safety_check_3,
      work_area: t.work_area || '',
      work_items: hydratedItems,
      hazards: safeParseJSON(t.hazards, []),
      safety_measures: safeParseJSON(t.safety_measures, []),
      equipments: safeParseJSON(t.equipments, []),
      other_risks: t.other_risks || '',
      signatures: safeParseJSON(t.signatures, [])
    });
    setToolboxPhotos([]);
    setIsToolboxModalOpen(true);
  };

  const handleLaborSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const missing: string[] = [];

    if (isManufacturing && !laborForm.dispatch_order_id) {
      missing.push('「派工單號」：請選擇製造生產派工單號');
    } else if (isManufacturing && laborForm.dispatch_order_id) {
      const selectedOrder = dispatchOrders.find((o: any) => String(o.id) === String(laborForm.dispatch_order_id));
      if (selectedOrder && !isDispatchOrderApproved(selectedOrder)) {
        missing.push(
          `「派工單簽核狀態」：派工單（${selectedOrder.dispatch_no}）尚未經受託單位（${selectedOrder.target_dept}）主管簽核同意並蓋下收圖章，尚未簽核前不可進行生產！`
        );
      }
    }
    if (!laborForm.project_id) {
      missing.push('「專案代碼」：請選擇所屬專案');
    }
    if (!laborForm.report_date) {
      missing.push('「報工日期」：請選擇報工日期');
    }
    if (!laborForm.weather) {
      missing.push('「天氣狀況」：請選擇天氣狀況');
    }

    const filledWorkItems = workItems.filter(w => w.name && String(w.progress || '').trim() !== '');
    if (filledWorkItems.length === 0) {
      missing.push(
        `「工作類別與工項進度」：請至少選擇一項施工工項並填寫「${
          isManufacturing ? '今日生產數量 / 今日完成度' : '今日完成數量 / 今日完成度'
        }」`
      );
    } else {
      workItems.forEach((w, idx) => {
        if (w.name && String(w.progress || '').trim() === '') {
          missing.push(
            `「工作類別與工項進度」第 ${idx + 1} 列（${normalizeItemKey(w.name)}）：尚未填寫今日數量或完成度（若今日未施作請移除該列）`
          );
        }
      });
    }

    if (!laborForm.drawing_number || String(laborForm.drawing_number).trim() === '') {
      missing.push('「圖說確認 — 圖號」：請勾選或填寫核對之圖號 / BOM表檔名');
    }
    if (!laborForm.drawing_check_confirmed) {
      missing.push('「圖說確認」：請勾選底部「我已核對核准圖號、最新版次、尺寸、高程及施工位置，確認結果如上」');
    }

    if (!editingLaborId) {
      if (isOutsourcedMode) {
        distinctWorkCategories.forEach(cat => {
          const catTitle = cat.endsWith('工程') ? cat : `${cat}工程`;
          const cp = categoryPhotos[cat] || { close: [], mid: [], far: [] };
          if (cp.close.length < 2) {
            missing.push(`「【${catTitle}】施工照片 — 近照」：至少需上傳 2 張（目前已選 ${cp.close.length} 張，還差 ${2 - cp.close.length} 張）`);
          }
          if (cp.mid.length < 2) {
            missing.push(`「【${catTitle}】施工照片 — 中距離照」：至少需上傳 2 張（目前已選 ${cp.mid.length} 張，還差 ${2 - cp.mid.length} 張）`);
          }
          if (cp.far.length < 2) {
            missing.push(`「【${catTitle}】施工照片 — 遠距照」：至少需上傳 2 張（目前已選 ${cp.far.length} 張，還差 ${2 - cp.far.length} 張）`);
          }
        });
      } else {
        if (laborPhotosClose.length < 2) {
          missing.push(`「施工照片 — 近照」：至少需上傳 2 張（目前已選 ${laborPhotosClose.length} 張，還差 ${2 - laborPhotosClose.length} 張）`);
        }
        if (laborPhotosMid.length < 2) {
          missing.push(`「施工照片 — 中距離照」：至少需上傳 2 張（目前已選 ${laborPhotosMid.length} 張，還差 ${2 - laborPhotosMid.length} 張）`);
        }
        if (laborPhotosFar.length < 2) {
          missing.push(`「施工照片 — 遠距照」：至少需上傳 2 張（目前已選 ${laborPhotosFar.length} 張，還差 ${2 - laborPhotosFar.length} 張）`);
        }
      }
    }

    const uncheckedSafety: string[] = [];
    if (!laborForm.safety_check_1) uncheckedSafety.push('第 1 項 (已落實勤前教育、危害告知與工具箱會議)');
    if (!laborForm.safety_check_2) uncheckedSafety.push('第 2 項 (人員已確實配戴個人防護具)');
    if (!laborForm.safety_check_3) uncheckedSafety.push('第 3 項 (施工環境安全檢查無虞，動線及防護設施已就位)');
    if (uncheckedSafety.length > 0) {
      missing.push(`「工安確認」：請勾選 ${uncheckedSafety.join('、')}`);
    }

    if (!laborForm.tomorrow_plan || String(laborForm.tomorrow_plan).trim() === '') {
      missing.push('「明日工作規劃」：請填寫明日預計進行的工作內容與派工規劃');
    }

    if (missing.length > 0) {
      return alert(`⚠️ ${dailyLabel}尚有欄位未完成，請補齊或修正以下項目：\n\n• ${missing.join('\n• ')}`);
    }

    // 檢查是否有任何工項累計完成數量超過目標數量 (若無目標數量則以目標完成度 100% 為上限)
    for (let wIdx = 0; wIdx < workItems.length; wIdx++) {
      const w = workItems[wIdx];
      if (!w.name || !w.progress) continue;
      const cat = w.category || laborForm.work_category || WORK_CATEGORIES[0] || '土木';
      const targetStr = getTargetQuantityForItem(cat, w.name) || w.target_quantity || '';
      const rawTargetNum = parseFloat(String(targetStr).replace(/[,%]/g, ''));
      const isPctMode = String(targetStr).includes('%') || Number.isNaN(rawTargetNum) || rawTargetNum <= 0;
      const effectiveTargetNum = isPctMode ? 100 : rawTargetNum;
      const todayNum = parseFloat(String(w.progress || '').replace(/[,%]/g, ''));

      // 自動解析此列實際綁定的工序（若原預設工序已 100% 完成，與 UI 同步跳至第一個未完成工序）
      let effStage = isManufacturing ? (w.stage || '一次加工') : undefined;
      if (isManufacturing && effStage) {
        const candPast = getPastAccumulatedQty(
          w.name,
          laborForm.project_id,
          laborForm.dispatch_order_id,
          editingLaborId,
          laborForm.report_date,
          effStage
        );
        if (candPast >= effectiveTargetNum && effectiveTargetNum > 0) {
          const firstOpen = MANUFACTURING_STAGES.find(st => {
            const p = getPastAccumulatedQty(
              w.name,
              laborForm.project_id,
              laborForm.dispatch_order_id,
              editingLaborId,
              laborForm.report_date,
              st.key
            );
            return p < effectiveTargetNum;
          });
          if (firstOpen) effStage = firstOpen.key;
        }
      }

      if (!Number.isNaN(todayNum)) {
        const pastQty = getPastAccumulatedQty(
          w.name,
          laborForm.project_id,
          laborForm.dispatch_order_id,
          editingLaborId,
          laborForm.report_date,
          effStage,
          isManufacturing ? undefined : cat
        );
        const totalAcc = Math.round((pastQty + todayNum) * 100) / 100;
        if (totalAcc > effectiveTargetNum) {
          const unitSuffix = isPctMode ? '%' : '';
          return alert(
            `⚠️ 超過${isPctMode ? '目標完成度 (100%)' : '目標數量'}警示：\n工項「${normalizeItemKey(w.name)}」${
              isManufacturing && effStage ? `於工序【${effStage}】` : ''
            }${
              isPctMode ? '目標完成度為 100%' : `目標數量為 ${effectiveTargetNum}`
            }（先前已累計：${pastQty}${unitSuffix}，今日填寫：${todayNum}${unitSuffix}，合計：${totalAcc}${unitSuffix}），已超過上限，請修正後再送出！`
          );
        }
      }
    }
    
    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('module_type', mode);
      formData.append('report_mode', isOutsourcedMode ? 'OUTSOURCED' : 'STANDARD');
      Object.entries(laborForm).forEach(([key, value]) => {
        if (value !== null && value !== undefined) {
          formData.append(key, String(value));
        }
      });
      formData.append('engineers', JSON.stringify(engineers.filter(e => e)));
      formData.append(
        'dispatch_workers',
        JSON.stringify(dispatchWorkers.filter(w => w.name && w.start_time && w.end_time))
      );
      formData.append(
        'equipments',
        JSON.stringify(isOutsourcedMode ? [] : equipments.filter(e => e.name && e.quantity > 0))
      );
      if (isOutsourcedMode) {
        formData.append('photo_categories', JSON.stringify(distinctWorkCategories));
        distinctWorkCategories.forEach((cat, cIdx) => {
          const cp = categoryPhotos[cat] || { close: [], mid: [], far: [] };
          cp.close.forEach(file => formData.append(`cat_photos_close_${cIdx}`, file));
          cp.mid.forEach(file => formData.append(`cat_photos_mid_${cIdx}`, file));
          cp.far.forEach(file => formData.append(`cat_photos_far_${cIdx}`, file));
        });
      } else {
        laborPhotosClose.forEach(file => formData.append('photos_close', file));
        laborPhotosMid.forEach(file => formData.append('photos_mid', file));
        laborPhotosFar.forEach(file => formData.append('photos_far', file));
      }
      laborPhotosOther.forEach(file => formData.append('photos_other', file));
      
      const workItemsToSave = workItems.filter(w => w.name && w.progress).map((w, idx) => {
        const cat = w.category || laborForm.work_category || WORK_CATEGORIES[0] || '土木';
        const resolvedTarget =
          w.target_quantity !== undefined && w.target_quantity !== ''
            ? w.target_quantity
            : getTargetQuantityForItem(cat, w.name);
        const rawT = parseFloat(String(resolvedTarget).replace(/[,%]/g, ''));
        const isPct = String(resolvedTarget).includes('%') || Number.isNaN(rawT) || rawT <= 0;
        const effTargetNum = isPct ? 100 : rawT;

        let effStage = isManufacturing ? (w.stage || '一次加工') : w.stage;
        if (isManufacturing && effStage) {
          const candPast = getPastAccumulatedQty(
            w.name,
            laborForm.project_id,
            laborForm.dispatch_order_id,
            editingLaborId,
            laborForm.report_date,
            effStage
          );
          if (candPast >= effTargetNum && effTargetNum > 0) {
            const firstOpen = MANUFACTURING_STAGES.find(st => {
              const p = getPastAccumulatedQty(
                w.name,
                laborForm.project_id,
                laborForm.dispatch_order_id,
                editingLaborId,
                laborForm.report_date,
                st.key
              );
              return p < effTargetNum;
            });
            if (firstOpen) effStage = firstOpen.key;
          }
        }

        const itemCopy = {
          ...w,
          name: normalizeItemKey(w.name),
          category: cat,
          stage: effStage,
          target_quantity: resolvedTarget,
          worker_count: isOutsourcedMode ? '' : w.worker_count,
          work_hours: isOutsourcedMode ? '' : w.work_hours,
        };
        if (itemCopy.inspection && itemCopy.inspection.photo instanceof File) {
          formData.append(`inspection_photo_${idx}`, itemCopy.inspection.photo);
          const { photo, ...restInspection } = itemCopy.inspection;
          itemCopy.inspection = restInspection as any;
        }
        return itemCopy;
      });
      const distinctCategories = Array.from(
        new Set(workItemsToSave.map(w => w.category).filter(Boolean))
      );
      if (distinctCategories.length > 0) {
        formData.set('work_category', distinctCategories.join('、'));
      }
      formData.append('work_items', JSON.stringify(workItemsToSave));

      const url = editingLaborId ? `/api/labor-reports/${editingLaborId}` : '/api/labor-reports';
      const method = editingLaborId ? 'put' : 'post';
      await axios[method](url, formData, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      setIsLaborModalOpen(false);
      fetchData();
      alert(`${dailyLabel}紀錄已成功送出！`);
    } catch (err: any) {
      const serverMsg = err?.response?.data?.error;
      alert(serverMsg || `${editingLaborId ? `更新${dailyLabel}失敗` : `新增${dailyLabel}失敗`}：${err?.message || '請檢查網路連線或聯絡管理員'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddLabor = (initialSubMode: 'STANDARD' | 'OUTSOURCED' = 'STANDARD') => {
    setEditingLaborId(null);
    setLaborSubMode(isManufacturing ? 'STANDARD' : initialSubMode);
    const defaultCat = WORK_CATEGORIES[0] || (isManufacturing ? 'RH鋼/柱' : '土木');
    setLaborForm({ project_id: '', dispatch_order_id: '', report_date: new Date().toISOString().slice(0, 10), weather: '晴', recorder_id: user?.id || '', pm_id: '', work_category: defaultCat, drawing_number: '', drawing_revision: '', construction_location: '', drawing_check_result: '符合圖說', drawing_check_confirmed: false, safety_check_1: false, safety_check_2: false, safety_check_3: false, tomorrow_plan: '', additional_notes: '' });
    setLaborPhotosClose([]);
    setLaborPhotosMid([]);
    setLaborPhotosFar([]);
    setLaborPhotosOther([]);
    setCategoryPhotos({});
    setEngineers(!isManufacturing && initialSubMode === 'OUTSOURCED' ? [user?.name || ''] : ['']);
    setDispatchWorkers([{ name: '', start_time: '08:00', end_time: '17:00', work_category: defaultCat, work_item: categoryToItems[defaultCat]?.[0] || '', work_hours: 8 }]);
    setEquipments([]);
    setWorkItems([{ category: defaultCat, name: categoryToItems[defaultCat]?.[0] || '', progress: '', worker_count: '', work_hours: '' }]);
    setIsLaborModalOpen(true);
  };

  const handleEditLabor = (l: any) => {
    const fallbackCat = (l.work_category || '').split('、')[0] || WORK_CATEGORIES[0] || '土木';
    const parsedPhotos = safeParseJSON(l.photos, {});
    const detectedSubMode: 'STANDARD' | 'OUTSOURCED' =
      !isManufacturing && (parsedPhotos?.report_mode === 'OUTSOURCED' || Array.isArray(parsedPhotos?.byCategory))
        ? 'OUTSOURCED'
        : 'STANDARD';
    setLaborSubMode(detectedSubMode);
    setEditingLaborId(l.id);
    setLaborForm({
      project_id: l.project_id,
      dispatch_order_id: l.dispatch_order_id || '',
      report_date: new Date(l.report_date).toISOString().slice(0, 10),
      weather: l.weather,
      recorder_id: l.recorder_id,
      pm_id: l.pm_id || '',
      work_category: l.work_category,
      drawing_number: l.drawing_number || '',
      drawing_revision: l.drawing_revision || '',
      construction_location: l.construction_location || '',
      drawing_check_result: l.drawing_check_result || '符合圖說',
      drawing_check_confirmed: l.drawing_check_confirmed || false,
      safety_check_1: l.safety_check_1 || false,
      safety_check_2: l.safety_check_2 || false,
      safety_check_3: l.safety_check_3 || false,
      tomorrow_plan: l.tomorrow_plan || '',
      additional_notes: l.additional_notes || ''
    });
    setLaborPhotosClose([]);
    setLaborPhotosMid([]);
    setLaborPhotosFar([]);
    setLaborPhotosOther([]);
    setCategoryPhotos({});
    if (l.engineers) setEngineers(safeParseJSON(l.engineers, ['']));
    else setEngineers(['']);
    if (l.dispatch_workers) setDispatchWorkers(safeParseJSON(l.dispatch_workers, []));
    else setDispatchWorkers([{ name: '', start_time: '08:00', end_time: '17:00', work_category: fallbackCat, work_item: categoryToItems[fallbackCat]?.[0] || '', work_hours: 8 }]);
    if (l.equipments) setEquipments(safeParseJSON(l.equipments, []));
    else setEquipments([]);
    const parsedItems = safeParseJSON(l.work_items, []);
    if (Array.isArray(parsedItems) && parsedItems.length > 0) {
      setWorkItems(parsedItems.map((it: any) => ({ ...it, category: it.category || fallbackCat })));
    } else {
      setWorkItems([{ category: fallbackCat, name: categoryToItems[fallbackCat]?.[0] || '', progress: '', worker_count: '', work_hours: '' }]);
    }
    setIsLaborModalOpen(true);
  };

  const handleDeleteLog = async (log: any, type: 'toolbox' | 'labor') => {
    if (!window.confirm('確定要刪除這筆紀錄嗎？此動作無法復原！')) return;
    try {
      const endpoint = type === 'toolbox' ? `/api/toolbox-meetings/${log.id}` : `/api/labor-reports/${log.id}`;
      await axios.delete(endpoint, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData(); // refresh data
    } catch (error: any) {
      alert(error.response?.data?.error || '刪除失敗');
    }
  };

  const perm = usePermission(mode === 'MANUFACTURING' ? 'manufacturing' : 'onsite');
  const isManager = perm.isManager;
  const isAdmin = isManager;

  const filteredToolbox = toolboxMeetings.filter(t => {
    if (!isManager && t.recorder_id !== user?.id) return false;
    return (
      (t.work_content || '').includes(searchQuery) ||
      (t.recorder?.name || '').includes(searchQuery) ||
      (t.work_category || '').includes(searchQuery)
    );
  });

  const filteredLabor = laborReports.filter(l => {
    if (!isManager && l.recorder_id !== user?.id) return false;
    return (
      (l.recorder?.name || '').includes(searchQuery) ||
      (l.work_category || '').includes(searchQuery) ||
      (l.weather || '').includes(searchQuery)
    );
  });

  if (loading) return <div className="text-center py-12 text-slate-500">載入中...</div>;

  return (
    <div className="flex flex-col h-full bg-slate-50">
      <div className="flex flex-col gap-4 mb-6">
        <h1 className="text-2xl font-bold text-slate-800">{pageTitle}</h1>
        
        <div className="flex flex-col gap-3 w-full">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input 
              type="text"
              placeholder="搜尋紀錄..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-9 pr-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none w-full md:max-w-md"
            />
          </div>
          {perm.canCreate && (
            <div className="flex flex-row gap-3 w-full md:w-auto md:self-start">
              <button 
                onClick={() => handleAddToolbox()}
                className="bg-indigo-600 text-white p-2 md:px-4 md:py-2 rounded-lg shadow-md hover:bg-indigo-700 transition flex items-center justify-center shrink-0 flex-1 md:flex-none"
              >
                <Plus size={20} />
                <span className="ml-2">新增工具箱會議</span>
              </button>
              <button 
                onClick={() => handleAddLabor()}
                className="bg-teal-600 text-white p-2 md:px-4 md:py-2 rounded-lg shadow-md hover:bg-teal-700 transition flex items-center justify-center shrink-0 flex-1 md:flex-none"
              >
                <Plus size={20} />
                <span className="ml-2">新增{dailyLabel}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex border-b border-slate-200 mb-6 shrink-0 overflow-x-auto hide-scrollbar">
        <button
          onClick={() => setActiveTab('TOOLBOX')}
          className={`w-1/2 md:w-auto px-6 py-3 font-medium text-sm flex items-center justify-center gap-2 border-b-2 transition-colors ${activeTab === 'TOOLBOX' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          <FolderKanban size={18} /> 工具箱會議
        </button>
        <button
          onClick={() => setActiveTab('DAILY')}
          className={`w-1/2 md:w-auto px-6 py-3 font-medium text-sm flex items-center justify-center gap-2 border-b-2 transition-colors ${activeTab === 'DAILY' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          <CheckSquare size={18} /> {dailyLabel}
        </button>
      </div>

      <div className="flex-1 overflow-auto -mx-4 px-4 md:mx-0 md:px-0 pb-20 md:pb-0">
        {activeTab === 'TOOLBOX' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredToolbox.map(t => (
              <div key={t.id} className="bg-white rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-all flex flex-col">
                <div className="p-4 flex flex-col flex-1">
                  <div className="flex flex-col gap-2 mb-2">
                    <div className="flex justify-between items-start gap-2 flex-wrap">
                      {!isManufacturing && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded text-sm">{t.project?.project_code || '無專案'}</span>
                          {t.dispatchOrder?.dispatch_no && (
                            <span className="text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded text-xs font-bold font-mono">
                              派工單: {t.dispatchOrder.dispatch_no}
                            </span>
                          )}
                        </div>
                      )}
                      <span className="text-xs text-slate-500 flex items-center gap-1 shrink-0">
                        <Clock size={12}/> {new Date(t.record_date).toLocaleDateString()}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-800 text-lg">
                      {t.work_category}工程 會議
                    </h4>
                  </div>
                  {isManufacturing ? (
                    <div className="flex flex-col items-start gap-1.5 mb-4">
                      {safeParseJSON(t.work_items, []).filter((wi: any) => wi?.name).map((wi: any, idx: number) => (
                        <span key={idx} className="text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded text-xs font-bold">
                          {wi.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-600 mb-4 line-clamp-2">
                      {t.work_content}
                    </p>
                  )}
                  <div className="mt-auto border-t border-slate-100 pt-3 flex justify-between items-center text-xs text-slate-500">
                    <span>紀錄: {t.recorder?.name}</span>
                    <span>人數: {t.worker_count} 人</span>
                  </div>
                  {t.equipments && safeParseJSON(t.equipments, []).length > 0 && (
                    <div className="text-xs text-slate-600 mt-2 border-t border-slate-100 pt-2">
                      <strong className="block mb-1">機具使用:</strong>
                      <div className="flex flex-wrap gap-1">
                        {safeParseJSON(t.equipments, []).map((e: any, i: number) => (
                          <span key={i} className="inline-block bg-slate-100 px-2 py-0.5 rounded">{e.name} {e.quantity}台 {e.hours}hr</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {t.photos && (
                    <div className="mt-3 flex gap-2 overflow-x-auto">
                      {safeParseJSON(t.photos, []).map((p: string, i: number, arr: string[]) => (
                        <img
                          key={i}
                          src={`${p}`}
                          alt="會議紀錄"
                          onClick={() => openImageViewer(arr, i, '工具箱會議照片')}
                          title="點擊檢視原圖與放大縮小"
                          className="w-12 h-12 rounded object-cover border cursor-zoom-in hover:ring-2 hover:ring-indigo-400 transition-all"
                        />
                      ))}
                    </div>
                  )}
                </div>

<div className="flex border-t border-slate-100 divide-x divide-slate-100 bg-slate-50 rounded-b-xl overflow-hidden shrink-0">
                  <button onClick={() => setViewingRecord({type: 'toolbox', data: t})} className="flex-1 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-indigo-700 flex items-center justify-center gap-2 transition-colors"><FileText size={16}/> 檢視報表</button>
                  {perm.canUpdateRecord([t.recorder_id]) && (
                    <button onClick={() => handleEditToolbox(t)} className="flex-1 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-teal-700 flex items-center justify-center gap-2 transition-colors"><Edit2 size={16}/> 編輯</button>
                  )}
                  {perm.canDeleteRecord([t.recorder_id]) && (
                    <button onClick={() => handleDeleteLog(t, 'toolbox')} className="flex-1 py-2.5 text-sm font-bold text-slate-600 hover:bg-red-50 hover:text-red-700 flex items-center justify-center gap-2 transition-colors"><Trash2 size={16}/> 刪除</button>
                  )}
                </div>
              </div>
            ))}
            {filteredToolbox.length === 0 && (
              <div className="col-span-full py-12 text-center text-slate-400 bg-white rounded-xl border border-dashed border-slate-300">
                目前沒有工具箱會議紀錄
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLabor.map(l => (
              <div key={l.id} className="bg-white rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-all flex flex-col">
                <div className="p-4 flex flex-col flex-1">
                  <div className="flex flex-col gap-2 mb-2">
                    <div className="flex justify-between items-start gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded text-sm">{l.project?.project_code || '無專案'}</span>
                        {l.dispatchOrder?.dispatch_no && (
                          <span className="text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded text-xs font-bold font-mono">
                            派工單: {l.dispatchOrder.dispatch_no}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-500 flex items-center gap-1 shrink-0">
                        <Clock size={12}/> {new Date(l.report_date).toLocaleDateString()}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-800 text-lg">
                      {l.work_category}工程 報工
                    </h4>
                  </div>
                  <div className="flex gap-2 mb-3">
                    <span className="px-2 py-1 bg-slate-100 text-slate-600 text-xs rounded">天氣: {l.weather}</span>
                    <span className="px-2 py-1 bg-slate-100 text-slate-600 text-xs rounded">工務經理: {l.pm?.name || '無'}</span>
                  </div>
                  <div className="text-sm text-slate-600 mb-2">
                    <strong className="block mb-1">現場工程師:</strong>
                    {l.engineers ? safeParseJSON(l.engineers, []).join(', ') : '無'}
                  </div>
                  {l.equipments && safeParseJSON(l.equipments, []).length > 0 && (
                    <div className="text-sm text-slate-600 mb-2">
                      <strong className="block mb-1">機具使用:</strong>
                      {safeParseJSON(l.equipments, []).map((e: any, i: number) => (
                        <span key={i} className="mr-2 inline-block bg-slate-100 px-2 py-0.5 rounded text-xs">{e.name} {e.quantity}台 {e.hours}hr</span>
                      ))}
                    </div>
                  )}
                  <div className="text-sm text-slate-600 mt-auto border-t border-slate-100 pt-3">
                    <strong className="block mb-1">施工項目進度:</strong>
                    <ul className="list-disc pl-4 space-y-2">
                      {l.work_items && safeParseJSON(l.work_items, []).map((w: any, i: number) => {
                        const targetStr =
                          getTargetQuantityForItem(w.category || l.work_category, w.name, l.project_id, l.dispatch_order_id) ||
                          w.target_quantity ||
                          '';
                        const rawTargetN = parseFloat(String(targetStr).replace(/[,%]/g, ''));
                        const isPctMode = String(targetStr).includes('%') || Number.isNaN(rawTargetN) || rawTargetN <= 0;
                        const effectiveTargetN = isPctMode ? 100 : rawTargetN;
                        const todayN = parseFloat(String(w.progress || '').replace(/[,%]/g, ''));
                        const pastN = getPastAccumulatedQty(
                          w.name,
                          l.project_id,
                          l.dispatch_order_id || '',
                          l.id,
                          l.report_date,
                          undefined,
                          w.category || String(l.work_category || '').split('、')[0].trim()
                        );
                        const accN = Math.round(((Number.isNaN(todayN) ? 0 : todayN) + pastN) * 100) / 100;
                        const pct = Math.min(100, Math.round((accN / effectiveTargetN) * 1000) / 10);
                        const suffix = isPctMode ? '%' : '';

                        return (
                          <li key={i} className="mb-2 last:mb-0">
                            <div>
                              {w.category && (
                                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded mr-1.5">
                                  {w.category}
                                </span>
                              )}
                              <span className="font-medium text-slate-800">{normalizeItemKey(w.name)}</span>
                              {(w.worker_count || w.work_hours) && (
                                <span className="text-xs text-slate-500 ml-2">({w.worker_count || 0}人 / {w.work_hours || 0}小時)</span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                              <span>{isPctMode ? '目標完成度：' : '目標數量：'}<strong>{isPctMode ? '100%' : effectiveTargetN}</strong></span>
                              <span>{isPctMode ? '今日完成度：' : '今日數量：'}<strong className="text-indigo-700">{w.progress ? `${w.progress}${suffix}` : '-'}</strong></span>
                              <span>累計完成：<strong>{accN}{suffix}</strong></span>
                              <span className="font-bold text-emerald-700 ml-auto">完成進度：{pct}%</span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="mt-3 pt-3 border-t border-slate-100 flex gap-2 items-center flex-wrap">
                      {l.safety_check_1 && l.safety_check_2 && l.safety_check_3 && (
                        <span className="text-xs bg-green-50 text-green-700 px-2 py-1 rounded flex items-center gap-1"><CheckSquare size={12}/> 工安齊全</span>
                      )}
                      {l.photos && (
                        <span className="text-xs bg-indigo-50 text-indigo-700 px-2 py-1 rounded flex items-center gap-1">📷 {
                          Array.isArray(safeParseJSON(l.photos, [])) 
                            ? safeParseJSON(l.photos, []).length 
                            : ((safeParseJSON(l.photos, {}).close?.length || 0) + (safeParseJSON(l.photos, {}).mid?.length || 0) + (safeParseJSON(l.photos, {}).far?.length || 0))
                        } 張照片</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex border-t border-slate-100 divide-x divide-slate-100 bg-slate-50 rounded-b-xl overflow-hidden shrink-0">
                  <button onClick={() => setViewingRecord({type: 'labor', data: l})} className="flex-1 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-indigo-700 flex items-center justify-center gap-2 transition-colors"><FileText size={16}/> 檢視報表</button>
                  {perm.canUpdateRecord([l.recorder_id]) && (
                    <button onClick={() => handleEditLabor(l)} className="flex-1 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-teal-700 flex items-center justify-center gap-2 transition-colors"><Edit2 size={16}/> 編輯</button>
                  )}
                  {perm.canDeleteRecord([l.recorder_id]) && (
                    <button onClick={() => handleDeleteLog(l, 'labor')} className="flex-1 py-2.5 text-sm font-bold text-slate-600 hover:bg-red-50 hover:text-red-700 flex items-center justify-center gap-2 transition-colors"><Trash2 size={16}/> 刪除</button>
                  )}
                </div>
              </div>
            ))}
            {filteredLabor.length === 0 && (
              <div className="col-span-full py-12 text-center text-slate-400 bg-white rounded-xl border border-dashed border-slate-300">
                目前沒有{dailyLabel}紀錄
              </div>
            )}
          </div>
        )}
      </div>

      {/* 浮動新增按鈕 (手機版) */}
      {perm.canCreate && (
        <div className="md:hidden fixed bottom-20 right-6 z-40">
          <button 
            onClick={() => activeTab === 'TOOLBOX' ? handleAddToolbox() : handleAddLabor()}
            className="bg-indigo-600 text-white w-14 h-14 rounded-full shadow-xl hover:bg-indigo-700 active:scale-95 transition-all flex items-center justify-center"
          >
            <Plus size={28} />
          </button>
        </div>
      )}

      {/* Modal: 新增工具箱會議 */}
      
      {signatureModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-indigo-50">
              <h3 className="font-bold text-slate-800">人員簽名 ({signatureModal.index + 1})</h3>
              <button type="button" onClick={() => setSignatureModal({ isOpen: false, index: 0 })} className="text-slate-500 hover:text-slate-700"><X size={20} /></button>
            </div>
            <div className="p-4 bg-slate-100">
              <div className="bg-white border-2 border-dashed border-slate-300 rounded-lg cursor-crosshair">
                <SignatureCanvas 
                  ref={sigCanvas}
                  canvasProps={{ className: 'w-full h-48 rounded-lg' }}
                  backgroundColor="white"
                />
              </div>
            </div>
            <div className="p-4 border-t bg-gray-50 flex justify-between gap-3">
              <button type="button" onClick={() => sigCanvas.current?.clear()} className="px-4 py-2 border rounded-lg text-slate-600 hover:bg-slate-100 font-bold">清除重簽</button>
              <div className="flex gap-3">
                <button type="button" onClick={() => setSignatureModal({ isOpen: false, index: 0 })} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-bold">取消</button>
                <button type="button" onClick={() => {
                  try {
                    if (!sigCanvas.current) {
                      return alert('簽名板未就緒，請關閉後重試。');
                    }
                    if (typeof sigCanvas.current.isEmpty !== 'function') {
                      return alert('簽名板套件載入異常，請重整網頁。');
                    }
                    if (sigCanvas.current.isEmpty()) {
                      return alert('請先簽名！');
                    }
                    const trimmedCanvas = sigCanvas.current.getCanvas();
                    const newSignatures = Array.isArray(toolboxForm.signatures) ? [...toolboxForm.signatures] : [];
                    newSignatures[signatureModal.index] = trimmedCanvas.toDataURL('image/png');
                    setToolboxForm({...toolboxForm, signatures: newSignatures});
                    setSignatureModal({ isOpen: false, index: 0 });
                  } catch (err: any) {
                    alert('儲存失敗: ' + err.message);
                  }
                }} className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-bold shadow-md">確認儲存</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isToolboxModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-end md:items-center justify-center z-50 md:p-4">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-t-2xl md:rounded-xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
              <h3 className="text-lg font-bold text-slate-800">{editingToolboxId ? '編輯' : '新增'}工具箱會議紀錄</h3>
              <button onClick={() => setIsToolboxModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <form id="toolboxForm" noValidate onSubmit={handleToolboxSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4">
                  {!isManufacturing && (
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">專案代碼 *</label>
                      <select required value={toolboxForm.project_id} onChange={e => setToolboxForm({...toolboxForm, project_id: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-indigo-500">
                        <option value="">-- 請選擇專案 --</option>
                        {projects.filter(p => p.status !== '評估中').map(p => <option key={p.id} value={p.id}>{p.project_code} - {p.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">紀錄日期 *</label>
                    <input type="date" required value={toolboxForm.record_date} onChange={e => setToolboxForm({...toolboxForm, record_date: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">紀錄者</label>
                    {isAdmin ? (
                      <select value={toolboxForm.recorder_id} onChange={e => setToolboxForm({...toolboxForm, recorder_id: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none">
                        {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </select>
                    ) : (
                      <input type="text" readOnly value={user?.name || ''} className="w-full px-3 py-2 border rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed outline-none" />
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">上工人數 *</label>
                    <input type="number" required min="1" value={toolboxForm.worker_count} onChange={e => setToolboxForm({...toolboxForm, worker_count: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2" placeholder="輸入人數" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">今日工作類別 (可複選)</label>
                    <div className="flex flex-wrap gap-2 p-2.5 border border-slate-300 rounded-lg bg-slate-50">
                      {(() => {
                        const selectedCats = (toolboxForm.work_category || '')
                          .split('、')
                          .map(s => s.trim())
                          .filter(Boolean);
                        const allOpts = Array.from(new Set([...toolboxCategories, ...selectedCats])).filter(Boolean);
                        return allOpts.map(c => {
                          const isChecked = selectedCats.includes(c);
                          return (
                            <label
                              key={c}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer flex items-center gap-1.5 transition-colors ${
                                isChecked
                                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                  : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={e => {
                                  const next = e.target.checked
                                    ? [...selectedCats, c]
                                    : selectedCats.filter(sc => sc !== c);
                                  setToolboxForm({
                                    ...toolboxForm,
                                    work_category: next.length > 0 ? next.join('、') : c
                                  });
                                }}
                                className="hidden"
                              />
                              {isChecked ? '✓ ' : '+ '}{c}
                            </label>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">今日工作內容 *</label>
                  <textarea required value={toolboxForm.work_content} onChange={e => setToolboxForm({...toolboxForm, work_content: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 min-h-[80px]" placeholder="簡述今日派工項目"></textarea>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-200">
                  <h3 className="font-bold text-lg text-slate-800 mb-2">詳細作業內容與安全檢核</h3>
                  
                  {/* 施工區域 */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-slate-700 mb-2">施工區域</label>
                    <div className="flex flex-wrap gap-4">
                      {activeToolboxWorkAreas.map((area, idx) => (
                         <label key={area} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                           <input type="radio" checked={toolboxForm.work_area === area || (area === '其他' && !activeToolboxWorkAreas.includes(toolboxForm.work_area) && toolboxForm.work_area !== '')} onChange={() => setToolboxForm({...toolboxForm, work_area: area === '其他' ? '其他填寫...' : area})} className="text-indigo-600" />
                           {isManufacturing ? `${idx + 1}. ${area}` : area}
                         </label>
                      ))}
                      {(!activeToolboxWorkAreas.includes(toolboxForm.work_area) || toolboxForm.work_area === '其他填寫...') && toolboxForm.work_area !== '' && (
                         <input type="text" value={toolboxForm.work_area === '其他填寫...' ? '' : toolboxForm.work_area} onChange={e => setToolboxForm({...toolboxForm, work_area: e.target.value})} placeholder="請註明其他區域" className="border-b border-slate-300 outline-none px-1 text-sm text-slate-700" />
                      )}
                    </div>
                  </div>

                  {/* 工作內容 */}
                  <div className="mb-4">
                    <label className="block text-sm font-bold text-slate-700 mb-2">
                      {isManufacturing
                        ? '工作內容 — 選擇今日生產之專案與派工單號 (可新增多筆不同專案與派工單) *'
                        : '工作內容 (勾選並填寫備註)'}
                    </label>
                    {isManufacturing ? (
                      <div className="space-y-3 bg-blue-50/40 p-3.5 rounded-xl border border-blue-200">
                        {(toolboxForm.work_items.length > 0
                          ? toolboxForm.work_items
                          : [{ project_id: '', dispatch_order_id: '', name: '', note: '' }]
                        ).map((row: any, idx: number, arr: any[]) => {
                          const rowProjectId = row.project_id || '';
                          const rowDispatchId = row.dispatch_order_id || '';
                          const projectDispatchOrders = rowProjectId
                            ? dispatchOrders.filter((o: any) => String(o.project_id) === String(rowProjectId))
                            : [];

                          const updateRowAndSync = (nextRows: any[]) => {
                            const validRows = nextRows.filter(r => r && r.name && String(r.name).trim() !== '');
                            const firstValid = validRows[0];
                            const autoContent = validRows.map(r => r.name).join('、');
                            setToolboxForm({
                              ...toolboxForm,
                              project_id: firstValid?.project_id || toolboxForm.project_id,
                              dispatch_order_id: firstValid?.dispatch_order_id || '',
                              work_items: nextRows,
                              work_content: autoContent || toolboxForm.work_content,
                            });
                          };

                          return (
                            <div
                              key={idx}
                              className="flex flex-col gap-2.5 p-3 rounded-xl bg-white border border-blue-200 shadow-sm"
                            >
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                                {/* 1. 選擇專案 */}
                                <div className="md:col-span-5">
                                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                                    1. 選擇專案 ({idx + 1})
                                  </label>
                                  <select
                                    value={rowProjectId}
                                    onChange={e => {
                                      const pid = e.target.value;
                                      const proj = projects.find((p: any) => String(p.id) === String(pid));
                                      const projOrders = dispatchOrders.filter(
                                        (o: any) => String(o.project_id) === String(pid)
                                      );
                                      const approvedProjOrders = projOrders.filter(isDispatchOrderApproved);
                                      const autoOrder = approvedProjOrders.length === 1 ? approvedProjOrders[0] : null;
                                      const projLabel = proj
                                        ? [proj.project_code, proj.name].filter(Boolean).join(' ')
                                        : '';
                                      const computedName = autoOrder
                                        ? formatDispatchOrderWorkItem(autoOrder)
                                        : projOrders.length === 0
                                        ? projLabel
                                        : '';

                                      const nextRows = [...arr];
                                      nextRows[idx] = {
                                        ...row,
                                        project_id: pid,
                                        dispatch_order_id: autoOrder ? autoOrder.id : '',
                                        name: computedName,
                                      };
                                      updateRowAndSync(nextRows);
                                    }}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white font-medium text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                                  >
                                    <option value="">-- 請選擇專案 --</option>
                                    {projects.map((p: any) => {
                                      const allProjOrders = dispatchOrders.filter(
                                        (o: any) => String(o.project_id) === String(p.id)
                                      );
                                      const approvedCount = allProjOrders.filter(isDispatchOrderApproved).length;
                                      const unapprovedCount = allProjOrders.length - approvedCount;
                                      return (
                                        <option key={p.id} value={p.id}>
                                          {p.project_code} - {p.name}
                                          {approvedCount > 0 ? ` (${approvedCount} 張已簽核可生產)` : ''}
                                          {unapprovedCount > 0 ? ` [${unapprovedCount} 張待簽核]` : ''}
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>

                                {/* 2. 選擇該專案的派工單號 */}
                                <div className="md:col-span-4">
                                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                                    2. 選擇該專案派工單號
                                  </label>
                                  <select
                                    value={rowDispatchId}
                                    disabled={!rowProjectId}
                                    onChange={e => {
                                      const oid = e.target.value;
                                      const ord = dispatchOrders.find((o: any) => String(o.id) === String(oid));
                                      if (ord && !isDispatchOrderApproved(ord)) {
                                        alert(`派工單「${ord.dispatch_no}」尚未經受託單位（${ord.target_dept}）主管簽核同意並蓋收圖章，不可進行生產！`);
                                        return;
                                      }
                                      const proj = projects.find((p: any) => String(p.id) === String(rowProjectId));
                                      const projLabel = proj
                                        ? [proj.project_code, proj.name].filter(Boolean).join(' ')
                                        : '';
                                      const computedName = ord
                                        ? formatDispatchOrderWorkItem(ord)
                                        : projectDispatchOrders.length === 0
                                        ? projLabel
                                        : '';

                                      const nextRows = [...arr];
                                      nextRows[idx] = {
                                        ...row,
                                        dispatch_order_id: oid,
                                        name: computedName,
                                      };
                                      updateRowAndSync(nextRows);
                                    }}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white font-medium text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
                                  >
                                    {!rowProjectId ? (
                                      <option value="">-- 請先選擇左側專案 --</option>
                                    ) : projectDispatchOrders.length === 0 ? (
                                      <option value="">(此專案尚無派工單，僅帶入專案)</option>
                                    ) : (
                                      <>
                                        <option value="">
                                          -- 請選擇已簽核派工單號 ({projectDispatchOrders.filter(isDispatchOrderApproved).length}/{projectDispatchOrders.length} 筆可生產) --
                                        </option>
                                        {projectDispatchOrders.map((o: any) => {
                                          const approved = isDispatchOrderApproved(o);
                                          return (
                                            <option key={o.id} value={o.id} disabled={!approved}>
                                              {o.dispatch_no}
                                              {approved
                                                ? ' [✅ 已簽核可生產]'
                                                : ` [🔒 尚未簽核 (${o.approval_status || '待簽核'}${o.drawing_received_date ? '' : '/未蓋收圖章'}) — 不可生產]`}
                                            </option>
                                          );
                                        })}
                                      </>
                                    )}
                                  </select>
                                </div>

                                {/* 3. 備註 + 刪除 */}
                                <div className="md:col-span-3 flex items-end gap-2">
                                  <div className="flex-1">
                                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                                      3. 備註 (選填)
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="填寫生產備註..."
                                      value={row.note || ''}
                                      onChange={e => {
                                        const nextRows = [...arr];
                                        nextRows[idx] = { ...row, note: e.target.value };
                                        setToolboxForm({ ...toolboxForm, work_items: nextRows });
                                      }}
                                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextRows =
                                        arr.length > 1
                                          ? arr.filter((_, i) => i !== idx)
                                          : [{ project_id: '', dispatch_order_id: '', name: '', note: '' }];
                                      updateRowAndSync(nextRows);
                                    }}
                                    title="移除此列"
                                    className="p-2 mb-0.5 text-red-500 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-200 transition-colors shrink-0 cursor-pointer"
                                  >
                                    <Trash2 size={18} />
                                  </button>
                                </div>
                              </div>

                              {row.name && (
                                <div className="text-xs text-blue-800 bg-blue-50 px-2.5 py-1 rounded border border-blue-100 flex items-center gap-1.5">
                                  <span className="font-bold">報表顯示內容：</span>
                                  <span className="font-mono font-semibold">{row.name}</span>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() => {
                            const currentRows =
                              toolboxForm.work_items.length > 0
                                ? toolboxForm.work_items
                                : [{ project_id: '', dispatch_order_id: '', name: '', note: '' }];
                            setToolboxForm({
                              ...toolboxForm,
                              work_items: [
                                ...currentRows,
                                { project_id: '', dispatch_order_id: '', name: '', note: '' },
                              ],
                            });
                          }}
                          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <Plus size={15} /> 新增專案 / 派工單
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {TOOLBOX_WORK_ITEMS.map(item => {
                          const existingItem = toolboxForm.work_items.find(w => w.name === item);
                          return (
                            <div key={item} className="flex items-center gap-2 text-sm text-slate-700">
                              <input type="checkbox" checked={!!existingItem} onChange={e => {
                                if (e.target.checked) setToolboxForm({...toolboxForm, work_items: [...toolboxForm.work_items, { name: item, note: '' }]});
                                else setToolboxForm({...toolboxForm, work_items: toolboxForm.work_items.filter(w => w.name !== item)});
                              }} className="w-4 h-4 text-indigo-600" />
                              <span className="shrink-0">{item}</span>
                              {existingItem && (
                                <input type="text" placeholder="備註..." value={existingItem.note} onChange={e => {
                                  setToolboxForm({
                                    ...toolboxForm,
                                    work_items: toolboxForm.work_items.map(w => w.name === item ? { ...w, note: e.target.value } : w)
                                  });
                                }} className="flex-1 ml-2 border-b border-slate-300 outline-none px-1 text-xs" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 物理性危害 */}
                  <div className="mb-4 bg-slate-50 p-3 rounded">
                    <label className="block text-sm font-bold text-slate-700 mb-2">物理性危害</label>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {TOOLBOX_PHYSICAL_HAZARDS.map(h => (
                         <label key={h} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                           <input type="checkbox" checked={toolboxForm.hazards.includes(h)} onChange={e => {
                             if (e.target.checked) setToolboxForm({...toolboxForm, hazards: [...toolboxForm.hazards, h]});
                             else setToolboxForm({...toolboxForm, hazards: toolboxForm.hazards.filter(item => item !== h)});
                           }} className="w-4 h-4 text-orange-600" />
                           {h}
                         </label>
                      ))}
                    </div>
                  </div>

                  {/* 化學性/火災/感電危害 */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                    <div className="bg-slate-50 p-3 rounded">
                      <label className="block text-sm font-bold text-slate-700 mb-2">化學性危害</label>
                      <div className="flex flex-col gap-2">
                        {TOOLBOX_CHEMICAL_HAZARDS.map(h => (
                           <label key={h} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                             <input type="checkbox" checked={toolboxForm.hazards.includes(h)} onChange={e => {
                               if (e.target.checked) setToolboxForm({...toolboxForm, hazards: [...toolboxForm.hazards, h]});
                               else setToolboxForm({...toolboxForm, hazards: toolboxForm.hazards.filter(item => item !== h)});
                             }} className="w-4 h-4 text-orange-600" />
                             {h}
                           </label>
                        ))}
                      </div>
                    </div>
                    <div className="bg-slate-50 p-3 rounded">
                      <label className="block text-sm font-bold text-slate-700 mb-2">火災危害</label>
                      <div className="flex flex-col gap-2">
                        {TOOLBOX_FIRE_HAZARDS.map(h => (
                           <label key={h} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                             <input type="checkbox" checked={toolboxForm.hazards.includes(h)} onChange={e => {
                               if (e.target.checked) setToolboxForm({...toolboxForm, hazards: [...toolboxForm.hazards, h]});
                               else setToolboxForm({...toolboxForm, hazards: toolboxForm.hazards.filter(item => item !== h)});
                             }} className="w-4 h-4 text-red-600" />
                             {h}
                           </label>
                        ))}
                      </div>
                    </div>
                    <div className="bg-slate-50 p-3 rounded">
                      <label className="block text-sm font-bold text-slate-700 mb-2">感電危害</label>
                      <div className="flex flex-col gap-2">
                        {TOOLBOX_ELECTRICAL_HAZARDS.map(h => (
                           <label key={h} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                             <input type="checkbox" checked={toolboxForm.hazards.includes(h)} onChange={e => {
                               if (e.target.checked) setToolboxForm({...toolboxForm, hazards: [...toolboxForm.hazards, h]});
                               else setToolboxForm({...toolboxForm, hazards: toolboxForm.hazards.filter(item => item !== h)});
                             }} className="w-4 h-4 text-yellow-600" />
                             {h}
                           </label>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 個人防護具 */}
                  <div className="mb-4 bg-teal-50 p-3 rounded">
                    <label className="block text-sm font-bold text-teal-800 mb-2">個人防護具</label>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {TOOLBOX_PPE.map(h => (
                         <label key={h} className="flex items-center gap-2 text-sm text-teal-800 cursor-pointer">
                           <input type="checkbox" checked={toolboxForm.safety_measures.includes(h)} onChange={e => {
                             if (e.target.checked) setToolboxForm({...toolboxForm, safety_measures: [...toolboxForm.safety_measures, h]});
                             else setToolboxForm({...toolboxForm, safety_measures: toolboxForm.safety_measures.filter(item => item !== h)});
                           }} className="w-4 h-4 text-teal-600" />
                           {h}
                         </label>
                      ))}
                    </div>
                  </div>

                  {/* 安全防護設施 */}
                  <div className="mb-4 bg-teal-50 p-3 rounded">
                    <label className="block text-sm font-bold text-teal-800 mb-2">安全防護設施</label>
                    <div className="flex flex-wrap gap-x-4 gap-y-2">
                      {TOOLBOX_SAFETY_FACILITIES.map(h => (
                         <label key={h} className="flex items-center gap-2 text-sm text-teal-800 cursor-pointer">
                           <input type="checkbox" checked={toolboxForm.safety_measures.includes(h)} onChange={e => {
                             if (e.target.checked) setToolboxForm({...toolboxForm, safety_measures: [...toolboxForm.safety_measures, h]});
                             else setToolboxForm({...toolboxForm, safety_measures: toolboxForm.safety_measures.filter(item => item !== h)});
                           }} className="w-4 h-4 text-teal-600" />
                           {h}
                         </label>
                      ))}
                    </div>
                  </div>

                  {/* 其他風險 */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">其他存在風險說明</label>
                    <textarea value={toolboxForm.other_risks} onChange={e => setToolboxForm({...toolboxForm, other_risks: e.target.value})} rows={2} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="若有上述未列出的風險，請於此說明..."></textarea>
                  </div>

                  {/* 現場施工人員簽名 */}
                  <div className="pt-4 border-t border-slate-200">
                    <label className="block text-sm font-bold text-slate-800 mb-2">現場施工人員簽名 (對應上工人數: {toolboxForm.worker_count || 0} 人)</label>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {Array.from({ length: parseInt(toolboxForm.worker_count || '0') }).map((_, i) => (
                        <div key={i} className="border border-slate-300 rounded-lg h-24 flex flex-col items-center justify-center bg-slate-50 relative overflow-hidden group">
                          {toolboxForm.signatures[i] ? (
                            <>
                              <img src={toolboxForm.signatures[i]} alt="簽名" className="w-full h-full object-contain bg-white" />
                              <button type="button" onClick={() => setSignatureModal({ isOpen: true, index: i })} className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-sm">重簽</button>
                            </>
                          ) : (
                            <button type="button" onClick={() => setSignatureModal({ isOpen: true, index: i })} className="text-indigo-600 font-bold hover:text-indigo-800 w-full h-full">點擊簽名 {i + 1}</button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4 mt-4 mb-4">
                  <label className="block text-sm font-bold text-slate-700 mb-2">機具管理</label>
                  {toolboxForm.equipments.map((eq, idx) => (
                    <div key={idx} className="flex flex-wrap gap-2 mb-3 p-3 bg-slate-50 border rounded-lg items-center">
                      <select value={eq.name} onChange={e => {
                        const newEqs = [...toolboxForm.equipments];
                        newEqs[idx].name = e.target.value;
                        setToolboxForm({...toolboxForm, equipments: newEqs});
                      }} className="flex-1 min-w-[150px] px-3 py-1.5 text-sm border rounded outline-none bg-white">
                        <option value="">--請選擇機具--</option>
                        {['怪手/山貓', '切割機/壓路機', '吊車/吊卡', '載重貨車/板車', '水泥車/幫浦車'].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                      <input type="number" min="0" value={eq.quantity} onChange={e => {
                        const newEqs = [...toolboxForm.equipments];
                        const qty = Number(e.target.value);
                        newEqs[idx].quantity = qty;
                        newEqs[idx].hours = qty * 8;
                        setToolboxForm({...toolboxForm, equipments: newEqs});
                      }} placeholder="數量" className="w-[80px] px-3 py-1.5 text-sm border rounded outline-none" />
                      <span className="text-sm text-slate-500">台</span>
                      <input type="number" min="0" value={eq.hours} onChange={e => {
                        const newEqs = [...toolboxForm.equipments];
                        newEqs[idx].hours = Number(e.target.value);
                        setToolboxForm({...toolboxForm, equipments: newEqs});
                      }} placeholder="小時" className="w-[80px] px-3 py-1.5 text-sm border rounded outline-none" />
                      <span className="text-sm text-slate-500">小時</span>
                      <button type="button" onClick={() => {
                        const newEqs = toolboxForm.equipments.filter((_, i) => i !== idx);
                        setToolboxForm({...toolboxForm, equipments: newEqs});
                      }} className="p-1.5 text-red-500 hover:bg-red-100 rounded shrink-0"><Trash2 size={16}/></button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setToolboxForm({...toolboxForm, equipments: [...toolboxForm.equipments, {name: '', quantity: 1, hours: 8}]})} className="text-sm text-indigo-600 font-medium hover:underline">+ 新增機具</button>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">會議照片上傳 {editingToolboxId ? '(若不更新請留空)' : '(必須上傳 2 張) *'}</label>
                  <div className="border-2 border-dashed border-slate-300 rounded-lg text-center overflow-hidden flex">
                    <label className="flex-1 p-6 hover:bg-slate-100 transition-colors border-r border-dashed border-slate-300 cursor-pointer flex flex-col items-center">
                      <Camera className="text-slate-400 mb-2" size={32} />
                      <p className="text-sm text-slate-700 font-bold">拍照</p>
                      <input type="file" accept="image/*" capture="environment" onChange={e => {
                        if (e.target.files) {
                          setToolboxPhotos(prev => [...prev, ...Array.from(e.target.files!)]);
                        }
                      }} className="hidden" />
                    </label>
                    <label className="flex-1 p-6 hover:bg-slate-100 transition-colors cursor-pointer flex flex-col items-center">
                      <div className="text-slate-400 mb-2 text-3xl">🖼️</div>
                      <p className="text-sm text-slate-700 font-bold">從相簿選擇</p>
                      <input type="file" multiple accept="image/*" onChange={e => {
                        if (e.target.files) {
                          setToolboxPhotos(prev => [...prev, ...Array.from(e.target.files!)]);
                        }
                      }} className="hidden" />
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 mt-2 text-center font-bold">目前已選 {toolboxPhotos.length} 張</p>
                  {toolboxPreviewUrls.length > 0 && (
                    <div className="flex gap-2 mt-3 overflow-x-auto">
                      {toolboxPreviewUrls.map((url, i) => (
                        <div key={i} className="relative inline-block shrink-0">
                          <img
                            src={url}
                            alt="preview"
                            onClick={() => openImageViewer(toolboxPreviewUrls, i, '上傳照片預覽')}
                            title="點擊檢視原圖與放大縮小"
                            className="w-16 h-16 object-cover rounded border border-slate-200 cursor-zoom-in hover:ring-2 hover:ring-indigo-400 transition-all"
                          />
                          <button type="button" onClick={() => setToolboxPhotos(prev => prev.filter((_, idx) => idx !== i))} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] shadow z-10 hover:bg-red-600">×</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              
                <div className="bg-amber-50 p-4 rounded-lg border border-amber-200 space-y-3">
                  <h4 className="font-bold text-amber-800 text-sm mb-2">工安提醒與確認 (必勾選)</h4>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={toolboxForm.safety_check_1} onChange={e => setToolboxForm({...toolboxForm, safety_check_1: e.target.checked})} className="mt-1 w-4 h-4 text-indigo-600" />
                    <span className="text-sm text-amber-900">1. 已完成今日危害告知與安全作業說明 (嚴禁飲酒)</span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={toolboxForm.safety_check_2} onChange={e => setToolboxForm({...toolboxForm, safety_check_2: e.target.checked})} className="mt-1 w-4 h-4 text-indigo-600" />
                    <span className="text-sm text-amber-900">2. 已逐員確認禁酒、服裝儀容、安全帽及安全鞋 (禁止穿拖鞋)</span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={toolboxForm.safety_check_3} onChange={e => setToolboxForm({...toolboxForm, safety_check_3: e.target.checked})} className="mt-1 w-4 h-4 text-indigo-600" />
                    <span className="text-sm text-amber-900">3. 所有人員均了解今日工作內容與緊急應變方式</span>
                  </label>
                </div>
                
              </form>
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3 shrink-0 pb-safe">
              <button type="button" onClick={() => setIsToolboxModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-lg">取消</button>
              <button type="submit" form="toolboxForm" disabled={isSubmitting} className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed">
                {isSubmitting ? '送出中...' : '送出紀錄'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: 新增每日報工 */}
      {isLaborModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-end md:items-center justify-center z-50 md:p-4">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-t-2xl md:rounded-xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
              <h3 className="text-lg font-bold text-slate-800">{editingLaborId ? '編輯' : '新增'}{dailyLabel}紀錄</h3>
              <button onClick={() => setIsLaborModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <form id="laborForm" noValidate onSubmit={handleLaborSubmit} className="space-y-4">
                {!isManufacturing && (
                  <div className="bg-indigo-50/70 border border-indigo-200 p-3.5 rounded-xl">
                    <label className="block text-xs font-bold text-indigo-900 mb-2">
                      報工模式選擇 *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setLaborSubMode('STANDARD')}
                        className={`py-2.5 px-3 rounded-lg text-sm font-bold border transition-all cursor-pointer flex items-center justify-center gap-2 ${
                          laborSubMode === 'STANDARD'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400'
                        }`}
                      >
                        <span>選項 1：現場報工</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLaborSubMode('OUTSOURCED');
                          const recUser = users.find((u: any) => u.id === laborForm.recorder_id);
                          const recName = (recUser?.name || user?.name || '').trim();
                          if (recName) {
                            setEngineers(prev => {
                              const clean = prev.map(s => s.trim()).filter(Boolean);
                              if (clean.length === 0) return [recName];
                              if (!clean.includes(recName)) return [recName, ...clean];
                              return prev;
                            });
                          }
                        }}
                        className={`py-2.5 px-3 rounded-lg text-sm font-bold border transition-all cursor-pointer flex items-center justify-center gap-2 ${
                          laborSubMode === 'OUTSOURCED'
                            ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-teal-400'
                        }`}
                      >
                        <span>選項 2：發包模式</span>
                      </button>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-4">
                  {isManufacturing && (
                    <div className="bg-amber-50/70 border border-amber-200 p-3.5 rounded-lg space-y-1.5">
                      <label className="block text-sm font-bold text-amber-900">
                        派工單號 * (僅已由受託單位主管簽核同意並蓋收圖章之派工單可進行生產)
                      </label>
                      <select
                        required={isManufacturing}
                        value={laborForm.dispatch_order_id}
                        onChange={e => {
                          const orderId = e.target.value;
                          const order = dispatchOrders.find((o: any) => o.id === orderId);
                          if (order) {
                            if (!isDispatchOrderApproved(order)) {
                              alert(`派工單「${order.dispatch_no}」尚未經受託單位（${order.target_dept}）主管簽核同意並蓋收圖章，不可進行生產！`);
                              return;
                            }
                            const items = safeParseJSON(order.items, []);
                            const catMap: Record<string, string[]> = {};
                            items.forEach((it: any) => {
                              const cat = it.category || '生產製造加工';
                              const label = formatDispatchItemLabel(it);
                              if (!catMap[cat]) catMap[cat] = [];
                              if (label && !catMap[cat].includes(label)) catMap[cat].push(label);
                            });
                            const allCats = Object.keys(catMap);
                            const firstCat = allCats[0] || '生產製造加工';
                            setLaborForm(prev => ({
                              ...prev,
                              dispatch_order_id: orderId,
                              project_id: order.project_id || prev.project_id,
                              work_category: allCats.join('、') || firstCat
                            }));
                            // 預設先帶入第一個類別的第一項，並自動帶入目標數量
                            const defaultItemName = catMap[firstCat]?.[0] || '';
                            const defaultTargetQty = getTargetQuantityForItem(firstCat, defaultItemName, order.project_id, orderId);
                            const initialItems: WorkItem[] = allCats.length > 0
                              ? [{ category: firstCat, name: defaultItemName, target_quantity: defaultTargetQty, progress: '', worker_count: '', work_hours: '' }]
                              : [{ category: firstCat, name: '', target_quantity: '', progress: '', worker_count: '', work_hours: '' }];
                            setWorkItems(initialItems);
                            setDispatchWorkers(prev => prev.map(w => ({
                              ...w,
                              work_category: firstCat,
                              work_item: catMap[firstCat]?.[0] || ''
                            })));
                          } else {
                            setLaborForm(prev => ({ ...prev, dispatch_order_id: '' }));
                          }
                        }}
                        className="w-full px-3 py-2 border border-amber-300 bg-white rounded-lg outline-none focus:ring-2 focus:ring-amber-500 font-medium text-slate-800"
                      >
                        <option value="">
                          -- 請選擇已簽核派工單號 ({dispatchOrders.filter(isDispatchOrderApproved).length}/{dispatchOrders.length} 筆可生產) --
                        </option>
                        {dispatchOrders.map((o: any) => {
                          const approved = isDispatchOrderApproved(o);
                          return (
                            <option key={o.id} value={o.id} disabled={!approved}>
                              {o.dispatch_no} ({o.project?.project_code || ''} {o.project?.name || o.site_name || ''})
                              {approved
                                ? ' [✅ 已簽核可生產]'
                                : ` [🔒 尚未簽核 (${o.approval_status || '待簽核'}${o.drawing_received_date ? '' : '/未蓋收圖章'}) — 不可生產]`}
                            </option>
                          );
                        })}
                      </select>
                      {dispatchOrders.some(o => !isDispatchOrderApproved(o)) && (
                        <p className="text-xs font-medium text-rose-700">
                          🔒 提示：標示「尚未簽核 — 不可生產」之派工單，需先由受託單位部門主管登入後於「總覽看板 ➔ 待辦簽核專區」完成簽核同意並蓋下收圖章後，始開放選擇與生產報工。
                        </p>
                      )}
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">專案代碼 *</label>
                    <select required value={laborForm.project_id} onChange={e => setLaborForm({...laborForm, project_id: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-indigo-500">
                      <option value="">-- 請選擇專案 --</option>
                      {projects.filter(p => p.status !== '評估中').map(p => <option key={p.id} value={p.id}>{p.project_code} - {p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">報工日期 *</label>
                    <input type="date" required value={laborForm.report_date} onChange={e => setLaborForm({...laborForm, report_date: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">天候狀態</label>
                    <select value={laborForm.weather} onChange={e => setLaborForm({...laborForm, weather: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none">
                      {WEATHER_OPTIONS.map(w => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">紀錄者</label>
                    {isAdmin ? (
                      <select value={laborForm.recorder_id} onChange={e => setLaborForm({...laborForm, recorder_id: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none">
                        {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </select>
                    ) : (
                      <input type="text" readOnly value={user?.name || ''} className="w-full px-3 py-2 border rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed outline-none" />
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">工務經理 (PM)</label>
                    <select value={laborForm.pm_id} onChange={e => setLaborForm({...laborForm, pm_id: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none">
                      <option value="">無</option>
                      {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                </div>

                <div className="pt-2">
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    現場工程師指派
                    {isOutsourcedMode && (
                      <span className="ml-2 text-xs font-normal text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                        發包模式：已自動帶入紀錄者
                      </span>
                    )}
                  </label>
                  {engineers.map((eng, idx) => (
                    <div key={idx} className="flex gap-2 mb-2">
                      <input type="text" value={eng} onChange={e => {
                        const newEngs = [...engineers];
                        newEngs[idx] = e.target.value;
                        setEngineers(newEngs);
                      }} placeholder="輸入工程師姓名或代號" className="flex-1 px-3 py-2 border rounded-lg outline-none" />
                      <button type="button" onClick={() => setEngineers(engineers.filter((_, i) => i !== idx))} className="p-2 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={20}/></button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setEngineers([...engineers, ''])} className="text-sm text-indigo-600 font-medium hover:underline">+ 新增一位現場工程師</button>
                </div>

                {isOutsourcedMode ? (
                  <div className="border-t border-slate-200 pt-4 mt-4">
                    <label className="block text-sm font-bold text-slate-700 mb-2">
                      現場派工人員
                      <span className="ml-2 text-xs font-normal text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                        發包模式：自動帶入該員並記錄工時
                      </span>
                    </label>
                    {(() => {
                      const recUser = users.find((u: any) => u.id === laborForm.recorder_id);
                      const recName = (recUser?.name || user?.name || '').trim();
                      const w = dispatchWorkers[0] || {
                        name: recName,
                        start_time: '08:00',
                        end_time: '17:00',
                        work_category: '駐場監工',
                        work_item: '現場管理',
                        work_hours: 8,
                      };
                      return (
                        <div className="p-3 bg-slate-50 border rounded-lg">
                          <div className="flex flex-wrap gap-2 items-center">
                            <input
                              type="text"
                              value={w.name}
                              onChange={e => {
                                const next = [...dispatchWorkers];
                                next[0] = { ...w, name: e.target.value };
                                setDispatchWorkers(next);
                              }}
                              placeholder="姓名"
                              className="flex-1 min-w-[80px] px-3 py-1.5 text-sm border rounded outline-none bg-white font-medium text-slate-800"
                            />

                            <TimeInput24
                              value={w.start_time}
                              onChange={val => {
                                const next = [...dispatchWorkers];
                                next[0] = {
                                  ...w,
                                  start_time: val,
                                  work_hours: calculateWorkHours(val, w.end_time),
                                };
                                setDispatchWorkers(next);
                              }}
                              className="text-sm"
                            />

                            <span className="text-slate-500">-</span>

                            <TimeInput24
                              value={w.end_time}
                              onChange={val => {
                                const next = [...dispatchWorkers];
                                next[0] = {
                                  ...w,
                                  end_time: val,
                                  work_hours: calculateWorkHours(w.start_time, val),
                                };
                                setDispatchWorkers(next);
                              }}
                              className="text-sm"
                            />

                            <div className="w-16 text-center text-sm font-bold text-indigo-700 shrink-0">
                              {w.work_hours} hr
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                <>
                <div className="border-t border-slate-200 pt-4 mt-4">
                  <label className="block text-sm font-bold text-slate-700 mb-2">現場派工人員</label>
                  {dispatchWorkers.map((worker, idx) => (
                    <div key={idx} className="flex flex-col gap-2 mb-3 p-3 bg-slate-50 border rounded-lg">
                      <div className="flex flex-wrap gap-2 items-center">
                        <input type="text" value={worker.name} onChange={e => {
                          const newWorkers = [...dispatchWorkers];
                          newWorkers[idx].name = e.target.value;
                          setDispatchWorkers(newWorkers);
                        }} placeholder="姓名" className="flex-1 min-w-[80px] px-3 py-1.5 text-sm border rounded outline-none" />

                        <TimeInput24 value={worker.start_time} onChange={val => {
                          const newWorkers = [...dispatchWorkers];
                          newWorkers[idx].start_time = val;
                          newWorkers[idx].work_hours = calculateWorkHours(val, worker.end_time);
                          setDispatchWorkers(newWorkers);
                        }} className="text-sm" />
                        
                        <span className="text-slate-500">-</span>
                        
                        <TimeInput24 value={worker.end_time} onChange={val => {
                          const newWorkers = [...dispatchWorkers];
                          newWorkers[idx].end_time = val;
                          newWorkers[idx].work_hours = calculateWorkHours(worker.start_time, val);
                          setDispatchWorkers(newWorkers);
                        }} className="text-sm" />

                        <div className="w-16 text-center text-sm font-bold text-indigo-700 shrink-0">
                          {worker.work_hours} hr
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 items-center mt-1">
                        <select value={worker.work_category} onChange={e => {
                          const newWorkers = [...dispatchWorkers];
                          newWorkers[idx].work_category = e.target.value;
                          newWorkers[idx].work_item = categoryToItems[e.target.value]?.[0] || '';
                          setDispatchWorkers(newWorkers);
                        }} className="w-[84px] px-2 py-1.5 text-sm border rounded outline-none bg-white">
                          {Array.from(new Set([worker.work_category, ...WORK_CATEGORIES])).filter(Boolean).map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                        
                        {(categoryToItems[worker.work_category] || []).length > 0 ? (
                          <select value={worker.work_item || ''} onChange={e => {
                            const newWorkers = [...dispatchWorkers];
                            newWorkers[idx].work_item = e.target.value;
                            setDispatchWorkers(newWorkers);
                          }} className="flex-1 min-w-[120px] px-2 py-1.5 text-sm border rounded outline-none bg-white">
                            {Array.from(new Set([worker.work_item, ...(categoryToItems[worker.work_category] || [])])).filter(Boolean).map(opt => <option key={opt} value={opt}>{opt}</option>)}
                          </select>
                        ) : (
                          <input type="text" value={worker.work_item || ''} placeholder="請輸入工項名稱" onChange={e => {
                            const newWorkers = [...dispatchWorkers];
                            newWorkers[idx].work_item = e.target.value;
                            setDispatchWorkers(newWorkers);
                          }} className="flex-1 min-w-[120px] px-2 py-1.5 text-sm border rounded outline-none bg-white" />
                        )}

                        {isManufacturing && (
                          <select
                            value={worker.work_stage || '一次加工'}
                            onChange={e => {
                              const newWorkers = [...dispatchWorkers];
                              newWorkers[idx].work_stage = e.target.value;
                              setDispatchWorkers(newWorkers);
                            }}
                            className="w-36 px-2 py-1.5 text-xs font-bold border border-indigo-200 rounded outline-none bg-indigo-50/60 text-indigo-800 shrink-0"
                            title="選擇該人員執行的製造工序"
                          >
                            {MANUFACTURING_STAGES.map(st => (
                              <option key={st.key} value={st.key}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        )}

                        <button type="button" onClick={() => setDispatchWorkers(dispatchWorkers.filter((_, i) => i !== idx))} className="p-1.5 text-red-500 hover:bg-red-100 rounded shrink-0"><Trash2 size={16}/></button>
                      </div>
                    </div>
                  ))}
                  <button type="button" onClick={() => {
                    const defaultCat = laborForm.work_category || WORK_CATEGORIES[0] || '土木';
                    setDispatchWorkers([
                      ...dispatchWorkers,
                      {
                        name: '',
                        start_time: '08:00',
                        end_time: '17:00',
                        work_category: defaultCat,
                        work_item: categoryToItems[defaultCat]?.[0] || '',
                        work_stage: isManufacturing ? '一次加工' : undefined,
                        work_hours: 8,
                      },
                    ]);
                  }} className="text-sm text-indigo-600 font-medium hover:underline">+ 新增派工人員</button>
                </div>

                <div className="border-t border-slate-200 pt-4 mt-4">
                  <label className="block text-sm font-bold text-slate-700 mb-2">機具管理</label>
                  {equipments.map((eq, idx) => (
                    <div key={idx} className="flex flex-wrap gap-2 mb-3 p-3 bg-slate-50 border rounded-lg items-center">
                      <select value={eq.name} onChange={e => {
                        const newEqs = [...equipments];
                        newEqs[idx].name = e.target.value;
                        setEquipments(newEqs);
                      }} className="flex-1 min-w-[150px] px-3 py-1.5 text-sm border rounded outline-none bg-white">
                        <option value="">--請選擇機具--</option>
                        {['怪手/山貓', '切割機/壓路機', '吊車/吊卡', '載運貨車/板車', '水泥車/幫浦車'].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                      <input type="number" min="0" value={eq.quantity} onChange={e => {
                        const newEqs = [...equipments];
                        const qty = Number(e.target.value);
                        newEqs[idx].quantity = qty;
                        newEqs[idx].hours = qty * 8;
                        setEquipments(newEqs);
                      }} placeholder="數量" className="w-[80px] px-3 py-1.5 text-sm border rounded outline-none" />
                      <span className="text-sm text-slate-500">台</span>
                      <input type="number" min="0" value={eq.hours} onChange={e => {
                        const newEqs = [...equipments];
                        newEqs[idx].hours = Number(e.target.value);
                        setEquipments(newEqs);
                      }} placeholder="小時" className="w-[80px] px-3 py-1.5 text-sm border rounded outline-none" />
                      <span className="text-sm text-slate-500">小時</span>
                      <button type="button" onClick={() => setEquipments(equipments.filter((_, i) => i !== idx))} className="p-1.5 text-red-500 hover:bg-red-100 rounded shrink-0"><Trash2 size={16}/></button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setEquipments([...equipments, {name: '', quantity: 1, hours: 8}])} className="text-sm text-indigo-600 font-medium hover:underline">+ 新增機具</button>
                </div>
                </>
                )}

                <div className="border-t border-slate-200 pt-4 mt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <label className="block text-sm font-bold text-slate-700">
                      工作類別與工項進度
                      <span className="text-xs font-normal text-indigo-600 ml-1.5">
                        (可同時新增多個不同工作類別與工項)
                      </span>
                    </label>
                  </div>

                  <div className="space-y-3">
                    {workItems.map((item, idx) => {
                      const rowCat = item.category || (laborForm.work_category || '').split('、')[0] || WORK_CATEGORIES[0] || (isManufacturing ? 'RH鋼/柱' : '土木');
                      const rowCategoryOptions = Array.from(new Set([rowCat, ...WORK_CATEGORIES])).filter(Boolean);
                      const itemsForRowCat = categoryToItems[rowCat] || [];
                      const resolvedTargetQtyStr = getTargetQuantityForItem(rowCat, item.name) || item.target_quantity || '';
                      const rawTargetNum = parseFloat(String(resolvedTargetQtyStr).replace(/[,%]/g, ''));
                      const isPctMode = String(resolvedTargetQtyStr).includes('%') || Number.isNaN(rawTargetNum) || rawTargetNum <= 0;
                      const targetNum = isPctMode ? 100 : rawTargetNum;
                      const todayNum = parseFloat(String(item.progress || '').replace(/[,%]/g, ''));
                      const unitSuffix = isPctMode ? '%' : '';

                      // 計算此構件在 4 道工序各自的歷史與累計完成數 (歷史 + 今日同表其他列)
                      const stagePriorTotalsMap: Record<string, number> = {};
                      const stageTotalsMap: Record<string, number> = {};
                      if (isManufacturing) {
                        MANUFACTURING_STAGES.forEach(st => {
                          const hist = getPastAccumulatedQty(
                            item.name,
                            laborForm.project_id,
                            laborForm.dispatch_order_id,
                            editingLaborId,
                            laborForm.report_date,
                            st.key
                          );
                          const otherRowsInForm = workItems.reduce((sum, wRow, wIdx) => {
                            if (wIdx === idx) return sum;
                            if (normalizeItemKey(wRow.name) !== normalizeItemKey(item.name)) return sum;
                            if ((wRow.stage || '一次加工') !== st.key) return sum;
                            const v = parseFloat(String(wRow.progress || '').replace(/[,%]/g, ''));
                            return sum + (Number.isNaN(v) ? 0 : v);
                          }, 0);
                          const priorTotal = Math.round((hist + otherRowsInForm) * 100) / 100;
                          stagePriorTotalsMap[st.key] = priorTotal;
                        });
                      }

                      // 若目前選取的工序在先前已經 100% 完成，自動跳至第一個尚未完成的工序
                      const currentStage = (() => {
                        if (!isManufacturing) return undefined;
                        const candidate = item.stage || '一次加工';
                        if ((stagePriorTotalsMap[candidate] || 0) >= targetNum && targetNum > 0) {
                          const firstOpen = MANUFACTURING_STAGES.find(
                            st => (stagePriorTotalsMap[st.key] || 0) < targetNum
                          );
                          if (firstOpen) return firstOpen.key;
                        }
                        return candidate;
                      })();

                      const currentStageMeta = isManufacturing
                        ? MANUFACTURING_STAGES.find(s => s.key === currentStage) || MANUFACTURING_STAGES[0]
                        : null;

                      if (isManufacturing) {
                        MANUFACTURING_STAGES.forEach(st => {
                          const priorTotal = stagePriorTotalsMap[st.key] || 0;
                          const thisRowVal = currentStage === st.key && !Number.isNaN(todayNum) ? todayNum : 0;
                          stageTotalsMap[st.key] = Math.round((priorTotal + thisRowVal) * 100) / 100;
                        });
                      }

                      const pastQty = isManufacturing
                        ? stagePriorTotalsMap[currentStage || '一次加工'] || 0
                        : getPastAccumulatedQty(
                            item.name,
                            laborForm.project_id,
                            laborForm.dispatch_order_id,
                            editingLaborId,
                            laborForm.report_date,
                            currentStage,
                            rowCat
                          );
                      // 若同張報表內有相同類別+相同構件+相同工序的其他列，一併計入
                      const sameFormOtherRowsQty = isManufacturing
                        ? 0
                        : workItems.reduce((sum, other, oIdx) => {
                            if (oIdx === idx) return sum;
                            if (normalizeItemKey(other.name) !== normalizeItemKey(item.name)) return sum;
                            const otherCat =
                              other.category ||
                              (laborForm.work_category || '').split('、')[0] ||
                              WORK_CATEGORIES[0] ||
                              '土木';
                            if (otherCat !== rowCat) return sum;
                            const v = parseFloat(String(other.progress || '').replace(/[,%]/g, ''));
                            return sum + (Number.isNaN(v) ? 0 : v);
                          }, 0);

                      const effectivePastQty = Math.round((pastQty + sameFormOtherRowsQty) * 100) / 100;
                      const totalAccumulatedQty = Math.round(((Number.isNaN(todayNum) ? 0 : todayNum) + effectivePastQty) * 100) / 100;
                      const isOverTarget = totalAccumulatedQty > targetNum;
                      const completionPct = Math.round((totalAccumulatedQty / targetNum) * 1000) / 10;

                      // 前道工序防呆檢查（例如報「② 二次加工」時，檢查「① 一次加工」已完數量）
                      let prevStageMismatchWarning = '';
                      if (isManufacturing && currentStage === '二次加工') {
                        const prevDone = stageTotalsMap['一次加工'] || 0;
                        if (totalAccumulatedQty > prevDone) {
                          prevStageMismatchWarning = `💡 前道工序提醒：「① 一次加工」目前累計完成 ${prevDone}${unitSuffix}，本道「② 二次加工」累計達 ${totalAccumulatedQty}${unitSuffix}（若今日同時完成一次加工，可點右上「+ 同構件新增工序」一併補報）。`;
                        }
                      } else if (isManufacturing && currentStage === '送至鍍鋅廠') {
                        const prevDone = Math.max(stageTotalsMap['二次加工'] || 0, stageTotalsMap['一次加工'] || 0);
                        if (totalAccumulatedQty > prevDone && prevDone > 0) {
                          prevStageMismatchWarning = `💡 前道工序提醒：廠內加工目前累計完成 ${prevDone}${unitSuffix}，本次「③ 送至鍍鋅廠」累計達 ${totalAccumulatedQty}${unitSuffix}。`;
                        }
                      }

                      return (
                        <div key={idx} className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                          <div className="flex flex-wrap md:flex-nowrap gap-2 items-center">
                            {/* 每列獨立的工作類別選單 */}
                            <select
                              value={rowCat}
                              onChange={e => {
                                const nextCat = e.target.value;
                                const nextDefaultItem = categoryToItems[nextCat]?.[0] || '';
                                const nextTargetQty = getTargetQuantityForItem(nextCat, nextDefaultItem);
                                const newItems = [...workItems];
                                newItems[idx] = {
                                  ...newItems[idx],
                                  category: nextCat,
                                  name: nextDefaultItem,
                                  stage: isManufacturing ? (newItems[idx].stage || '一次加工') : undefined,
                                  target_quantity: nextTargetQty,
                                };
                                if (nextCat === '土木' && INSPECTION_TEMPLATES[nextDefaultItem]) {
                                  const tpl = INSPECTION_TEMPLATES[nextDefaultItem];
                                  newItems[idx].inspection = {
                                    fields: tpl.fields.reduce((acc, f) => ({ ...acc, [f]: '' }), {}),
                                    checks: new Array(tpl.checks.length).fill(false),
                                    result: tpl.results[0],
                                    note: ''
                                  };
                                } else {
                                  delete newItems[idx].inspection;
                                }
                                setWorkItems(newItems);
                              }}
                              className="w-full md:w-36 px-3 py-2 border border-slate-300 rounded-lg outline-none bg-white font-bold text-slate-800 text-sm shrink-0"
                            >
                              {rowCategoryOptions.map(c => (
                                <option key={c} value={c}>
                                  {isManufacturing ? c : (c.endsWith('工程') ? c : `${c}工程`)}
                                </option>
                              ))}
                            </select>

                            {/* 對應類別的工項選單 */}
                            {itemsForRowCat.length > 0 ? (
                              <select
                                value={item.name}
                                onChange={e => {
                                  const nextName = e.target.value;
                                  const nextTargetQty = getTargetQuantityForItem(rowCat, nextName);
                                  const newItems = [...workItems];
                                  newItems[idx].category = rowCat;
                                  newItems[idx].name = nextName;
                                  newItems[idx].target_quantity = nextTargetQty;
                                  if (rowCat === '土木' && INSPECTION_TEMPLATES[nextName]) {
                                    const tpl = INSPECTION_TEMPLATES[nextName];
                                    newItems[idx].inspection = {
                                      fields: tpl.fields.reduce((acc, f) => ({ ...acc, [f]: '' }), {}),
                                      checks: new Array(tpl.checks.length).fill(false),
                                      result: tpl.results[0],
                                      note: ''
                                    };
                                  } else {
                                    delete newItems[idx].inspection;
                                  }
                                  setWorkItems(newItems);
                                }}
                                className="flex-1 min-w-[160px] px-3 py-2 border border-slate-300 rounded-lg outline-none bg-white text-sm"
                              >
                                {Array.from(new Set([item.name, ...itemsForRowCat])).filter(Boolean).map(opts => (
                                  <option key={opts} value={opts}>{normalizeItemKey(opts)}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={item.name}
                                placeholder="請輸入工項名稱"
                                onChange={e => {
                                  const newItems = [...workItems];
                                  newItems[idx].category = rowCat;
                                  newItems[idx].name = e.target.value;
                                  setWorkItems(newItems);
                                }}
                                className="flex-1 min-w-[160px] px-3 py-2 border border-slate-300 rounded-lg outline-none bg-white text-sm"
                              />
                            )}

                            {!isOutsourcedMode && (
                              <>
                                <input
                                  type="text"
                                  readOnly
                                  value={
                                    item.worker_count
                                      ? `${item.worker_count} 人`
                                      : isManufacturing && currentStageMeta && !currentStageMeta.isFactoryLabor
                                      ? '物流/委外'
                                      : ''
                                  }
                                  placeholder="人數"
                                  className="w-20 px-2 py-2 border rounded-lg outline-none bg-slate-100 text-slate-500 cursor-not-allowed text-center text-sm font-medium shrink-0"
                                />
                                <input
                                  type="text"
                                  readOnly
                                  value={
                                    item.work_hours
                                      ? `${item.work_hours} hr`
                                      : isManufacturing && currentStageMeta && !currentStageMeta.isFactoryLabor
                                      ? '免計工時'
                                      : ''
                                  }
                                  placeholder="工時"
                                  className="w-20 px-2 py-2 border rounded-lg outline-none bg-slate-100 text-slate-500 cursor-not-allowed text-center text-sm font-medium shrink-0"
                                />
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setWorkItems(workItems.filter((_, i) => i !== idx))}
                              className="p-2 text-red-500 hover:bg-red-50 rounded-lg shrink-0"
                              title="刪除此工項"
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>

                          {/* 方案一：製造報工卡片內嵌「4 階段工序按鈕列 (Stage Pills)」 */}
                          {isManufacturing && (
                            <div className="bg-white border border-indigo-100 rounded-xl p-2.5 space-y-2 shadow-2xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                                  <span>📌 施工工序（點選本次報工工序）：</span>
                                  {currentStageMeta?.isFactoryLabor ? (
                                    <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full text-[11px] font-bold">
                                      🔧 廠內加工階段（計入師傅工時）
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-[11px] font-bold">
                                      🚚 外包/物流里程碑（可免計廠內製造工時）
                                    </span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    // 自動挑選下一個尚未完成的工序，為同一構件新增一張工序報工卡
                                    const curIdx = MANUFACTURING_STAGES.findIndex(s => s.key === currentStage);
                                    let nextStageKey = MANUFACTURING_STAGES[(curIdx + 1) % MANUFACTURING_STAGES.length].key;
                                    for (let offset = 1; offset <= MANUFACTURING_STAGES.length; offset++) {
                                      const candidate = MANUFACTURING_STAGES[(curIdx + offset) % MANUFACTURING_STAGES.length];
                                      if ((stageTotalsMap[candidate.key] || 0) < targetNum) {
                                        nextStageKey = candidate.key;
                                        break;
                                      }
                                    }
                                    const nextItem: WorkItem = {
                                      category: rowCat,
                                      name: item.name,
                                      stage: nextStageKey,
                                      target_quantity: resolvedTargetQtyStr,
                                      progress: '',
                                      worker_count: '',
                                      work_hours: '',
                                    };
                                    const copy = [...workItems];
                                    copy.splice(idx + 1, 0, nextItem);
                                    setWorkItems(copy);
                                  }}
                                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50/70 hover:bg-indigo-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                                  title="同一構件今日若有跨工序進度（例如同時完成一次加工與二次加工），點此直接新增下一道工序卡片"
                                >
                                  + 同構件新增下一工序
                                </button>
                              </div>

                              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                                {MANUFACTURING_STAGES.map((st, sIdx) => {
                                  const isSelected = currentStage === st.key;
                                  const stPriorDoneQty = stagePriorTotalsMap[st.key] || 0;
                                  const stDoneQty = stageTotalsMap[st.key] || 0;
                                  const stDonePct =
                                    targetNum > 0
                                      ? Math.min(100, Math.round((stDoneQty / targetNum) * 1000) / 10)
                                      : 0;
                                  const isStageLocked = stPriorDoneQty >= targetNum && targetNum > 0;
                                  const isStageCompleted = stDoneQty >= targetNum && targetNum > 0;

                                  return (
                                    <div key={st.key} className="flex items-center gap-1 min-w-0">
                                      <button
                                        type="button"
                                        disabled={isStageLocked}
                                        title={
                                          isStageLocked
                                            ? `${st.label} 已 100% 完成，無法再次選取報工`
                                            : st.label
                                        }
                                        onClick={() => {
                                          if (isStageLocked) return;
                                          const newItems = [...workItems];
                                          newItems[idx] = {
                                            ...newItems[idx],
                                            stage: st.key,
                                          };
                                          setWorkItems(newItems);
                                        }}
                                        className={`w-full min-w-0 text-left px-3 py-2 rounded-lg border-2 transition-all flex flex-col justify-between gap-1 ${
                                          isSelected
                                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-200 cursor-pointer'
                                            : isStageLocked
                                            ? 'bg-emerald-50/80 text-emerald-900 border-emerald-300 opacity-85 cursor-not-allowed'
                                            : isStageCompleted
                                            ? 'bg-emerald-50/70 text-emerald-900 border-emerald-300 hover:border-emerald-400 cursor-pointer'
                                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300 cursor-pointer'
                                        }`}
                                      >
                                        {/* 第一行：工序名稱 */}
                                        <div className="flex items-center justify-between gap-1 whitespace-nowrap">
                                          <span className="text-xs font-extrabold tracking-tight whitespace-nowrap">
                                            {st.shortLabel}
                                          </span>
                                        </div>

                                        {/* 第二行：完成狀態 / 報工中 標籤 */}
                                        <div className="min-h-[20px] flex items-center">
                                          {isSelected ? (
                                            <span className="inline-flex items-center text-[10px] font-extrabold bg-white text-indigo-700 px-2 py-0.5 rounded-full whitespace-nowrap">
                                              ● 報工中
                                            </span>
                                          ) : isStageLocked || isStageCompleted ? (
                                            <span className="inline-flex items-center text-[10px] font-extrabold bg-emerald-600 text-white px-2 py-0.5 rounded-full whitespace-nowrap">
                                              ✓ 完成 (已鎖定)
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center text-[10px] font-semibold bg-slate-200/70 text-slate-600 px-2 py-0.5 rounded-full whitespace-nowrap">
                                              待報工
                                            </span>
                                          )}
                                        </div>

                                        {/* 第三行：累計進度 */}
                                        <div
                                          className={`text-[11px] font-mono flex items-center justify-between gap-1 whitespace-nowrap ${
                                            isSelected
                                              ? 'text-indigo-100 font-bold'
                                              : isStageLocked || isStageCompleted
                                              ? 'text-emerald-700 font-bold'
                                              : 'text-slate-500'
                                          }`}
                                        >
                                          <span className="whitespace-nowrap">
                                            已完 {stDoneQty}/{targetNum}
                                            {unitSuffix}
                                          </span>
                                          <span className="whitespace-nowrap">({stDonePct}%)</span>
                                        </div>
                                      </button>
                                      {sIdx < MANUFACTURING_STAGES.length - 1 && (
                                        <span className="hidden lg:inline text-slate-300 font-bold select-none shrink-0">
                                          →
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* 目標數量/目標完成度 (唯讀不可由記錄人修改) + 今日生產數量/今日完成度 + 即時進度計算 */}
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-center pt-1">
                            <div className="flex items-center justify-between bg-slate-100 border border-slate-300 rounded-lg px-3 py-1.5 cursor-not-allowed overflow-hidden" title="由派工單或專案設定帶入，若無目標數量則自動以目標完成度 100% 計算">
                              <span className="text-xs font-bold text-slate-500 mr-2 shrink-0 whitespace-nowrap">
                                {isPctMode ? '目標完成度：' : '目標數量：'}
                              </span>
                              <input
                                type="text"
                                readOnly
                                tabIndex={-1}
                                value={isPctMode ? '100%' : String(targetNum)}
                                className="w-16 min-w-0 flex-1 text-sm font-bold text-slate-600 outline-none bg-transparent text-right cursor-not-allowed select-none"
                              />
                            </div>

                            <div className={`flex items-center justify-between gap-1.5 bg-white border-2 rounded-lg px-3 py-1.5 overflow-hidden focus-within:ring-2 ${
                              isOverTarget
                                ? 'border-red-500 focus-within:ring-red-500 bg-red-50/30'
                                : 'border-indigo-300 focus-within:ring-indigo-500'
                            }`}>
                              <span className={`text-xs font-bold shrink-0 whitespace-nowrap ${isOverTarget ? 'text-red-700' : 'text-indigo-700'}`}>
                                {isPctMode
                                  ? '今日完成度 *：'
                                  : isManufacturing
                                  ? '今日生產數量 *：'
                                  : '今日完成數量 *：'}
                              </span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                max={isPctMode ? 100 : undefined}
                                value={item.progress}
                                onChange={e => {
                                  const nextValStr = e.target.value;
                                  const nextValNum = parseFloat(nextValStr);
                                  const nextTotal = Math.round(((Number.isNaN(nextValNum) ? 0 : nextValNum) + effectivePastQty) * 100) / 100;
                                  if (nextTotal > targetNum) {
                                    alert(
                                      `⚠️ 超過${isPctMode ? '目標完成度 (100%)' : '目標數量'}警示：\n工項「${normalizeItemKey(item.name)}」${
                                        isManufacturing ? `於工序【${currentStage}】` : ''
                                      }${
                                        isPctMode ? '目標完成度為 100%' : `目標數量為 ${targetNum}`
                                      }（先前已累計完成：${effectivePastQty}${unitSuffix}），今日輸入 ${nextValNum}${unitSuffix} 後總計達 ${nextTotal}${unitSuffix}，已超過上限！`
                                    );
                                  }
                                  const newItems = [...workItems];
                                  newItems[idx].category = rowCat;
                                  if (isManufacturing) newItems[idx].stage = currentStage;
                                  newItems[idx].target_quantity = isPctMode ? '100%' : String(targetNum);
                                  newItems[idx].progress = nextValStr;
                                  setWorkItems(newItems);
                                }}
                                placeholder={isPctMode ? '0~100' : '輸入數量'}
                                required
                                className={`w-16 min-w-0 flex-1 text-sm font-extrabold outline-none bg-transparent text-right ${
                                  isOverTarget ? 'text-red-700' : 'text-indigo-700'
                                }`}
                              />
                              {isPctMode && (
                                <span className={`text-xs font-bold shrink-0 ${isOverTarget ? 'text-red-700' : 'text-indigo-700'}`}>
                                  %
                                </span>
                              )}
                            </div>

                            <div className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border rounded-lg px-3 py-1.5 text-xs overflow-hidden ${
                              isOverTarget
                                ? 'bg-red-50 border-red-300 text-red-800'
                                : 'bg-emerald-50 border-emerald-200 text-slate-600'
                            }`}>
                              <span className="whitespace-nowrap">
                                累計完成：<strong className={isOverTarget ? 'text-red-700' : 'text-slate-800'}>{totalAccumulatedQty}{unitSuffix}</strong>
                                {` / ${targetNum}${unitSuffix}`}
                              </span>
                              <span className={`font-extrabold text-xs whitespace-nowrap ${isOverTarget ? 'text-red-700' : 'text-emerald-700'}`}>
                                進度：{`${completionPct}%`}
                              </span>
                            </div>
                          </div>

                          {isOverTarget && (
                            <div className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                              <span>
                                ⚠️ 警示：{isManufacturing ? `工序【${currentStage}】` : ''}累計完成{isPctMode ? '度' : '數量'} ({totalAccumulatedQty}{unitSuffix}) 已超過{isPctMode ? '目標完成度 (100%)' : `目標數量 (${targetNum})`}！剩餘可填報上限為 {Math.max(0, Math.round((targetNum - effectivePastQty) * 100) / 100)}{unitSuffix}。
                              </span>
                            </div>
                          )}

                          {prevStageMismatchWarning && !isOverTarget && (
                            <div className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                              <span>{prevStageMismatchWarning}</span>
                            </div>
                          )}

                          {item.inspection && rowCat === '土木' && INSPECTION_TEMPLATES[item.name] && (
                            <div className="mt-3 border-l-4 border-indigo-500 pl-4 py-2 bg-white rounded-r-xl">
                              <h5 className="font-bold text-slate-800 mb-3">{item.name}自主檢查</h5>
                              
                              {INSPECTION_TEMPLATES[item.name].fields.length > 0 && (
                                <div className="grid grid-cols-2 gap-3 mb-4">
                                  {INSPECTION_TEMPLATES[item.name].fields.map(f => (
                                    <div key={f}>
                                      <label className="block text-xs font-medium text-slate-600 mb-1">{f}</label>
                                      <input type="text" value={item.inspection!.fields[f] || ''} onChange={e => {
                                        const newItems = [...workItems];
                                        newItems[idx].inspection!.fields[f] = e.target.value;
                                        setWorkItems(newItems);
                                      }} className="w-full px-2 py-1 text-sm border rounded outline-none focus:ring-1" />
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="space-y-2 mb-4">
                                {INSPECTION_TEMPLATES[item.name].checks.map((checkText, cIdx) => (
                                  <label key={cIdx} className="flex items-start gap-2 cursor-pointer bg-slate-50 p-2 border rounded shadow-sm">
                                    <input type="checkbox" checked={item.inspection!.checks[cIdx]} onChange={e => {
                                      const newItems = [...workItems];
                                      newItems[idx].inspection!.checks[cIdx] = e.target.checked;
                                      setWorkItems(newItems);
                                    }} className="mt-0.5 rounded text-indigo-600" />
                                    <span className="text-sm text-slate-700">{checkText}</span>
                                  </label>
                                ))}
                              </div>

                              <div className="grid grid-cols-2 gap-3 mb-4">
                                <div>
                                  <label className="block text-xs font-medium text-slate-600 mb-1">檢查結果</label>
                                  <select value={item.inspection!.result} onChange={e => {
                                    const newItems = [...workItems];
                                    newItems[idx].inspection!.result = e.target.value;
                                    setWorkItems(newItems);
                                  }} className="w-full px-2 py-1.5 text-sm border rounded outline-none font-bold">
                                    {INSPECTION_TEMPLATES[item.name].results.map(r => <option key={r} value={r}>{r}</option>)}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-slate-600 mb-1">異常/改善說明</label>
                                  <input type="text" value={item.inspection!.note} onChange={e => {
                                    const newItems = [...workItems];
                                    newItems[idx].inspection!.note = e.target.value;
                                    setWorkItems(newItems);
                                  }} placeholder="無異常或填寫改善內容" className="w-full px-2 py-1 text-sm border rounded outline-none" />
                                </div>
                              </div>

                              <div className="bg-teal-50/50 border border-teal-200 border-dashed rounded p-3">
                                <label className="block text-xs font-bold text-teal-700 mb-2">{INSPECTION_TEMPLATES[item.name].photoLabel} (必填)</label>
                                <div className="flex gap-2">
                                  <label className="flex-1 cursor-pointer bg-white hover:bg-teal-50 text-teal-700 font-bold py-1.5 px-2 rounded border border-teal-200 text-center text-xs flex items-center justify-center gap-1">
                                    <span>📸</span> 拍照
                                    <input type="file" accept="image/*" capture="environment" onChange={e => {
                                      if (e.target.files && e.target.files[0]) {
                                        const newItems = [...workItems];
                                        newItems[idx].inspection!.photo = e.target.files[0];
                                        setWorkItems(newItems);
                                      }
                                    }} className="hidden" />
                                  </label>
                                  <label className="flex-1 cursor-pointer bg-white hover:bg-teal-50 text-teal-700 font-bold py-1.5 px-2 rounded border border-teal-200 text-center text-xs flex items-center justify-center gap-1">
                                    <span>🖼️</span> 相簿
                                    <input type="file" accept="image/*" onChange={e => {
                                      if (e.target.files && e.target.files[0]) {
                                        const newItems = [...workItems];
                                        newItems[idx].inspection!.photo = e.target.files[0];
                                        setWorkItems(newItems);
                                      }
                                    }} className="hidden" />
                                  </label>
                                </div>
                                {typeof item.inspection!.photo === 'string' && (
                                  <img src={`${item.inspection!.photo}`} alt="已上傳" className="mt-2 h-16 w-16 object-cover rounded shadow" />
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* 快速依類別新增工項按鈕列 */}
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => {
                        const lastCat = workItems[workItems.length - 1]?.category || WORK_CATEGORIES[0] || (isManufacturing ? 'RH鋼/柱' : '土木');
                        const defaultName = categoryToItems[lastCat]?.[0] || '';
                        const defaultTargetQty = getTargetQuantityForItem(lastCat, defaultName);
                        const newItem: WorkItem = {
                          category: lastCat,
                          name: defaultName,
                          stage: isManufacturing ? '一次加工' : undefined,
                          target_quantity: defaultTargetQty,
                          progress: '',
                          worker_count: '',
                          work_hours: '',
                        };
                        if (lastCat === '土木' && INSPECTION_TEMPLATES[defaultName]) {
                          const tpl = INSPECTION_TEMPLATES[defaultName];
                          newItem.inspection = {
                            fields: tpl.fields.reduce((acc, f) => ({ ...acc, [f]: '' }), {}),
                            checks: new Array(tpl.checks.length).fill(false),
                            result: tpl.results[0],
                            note: ''
                          };
                        }
                        setWorkItems([...workItems, newItem]);
                      }}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                    >
                      + 新增工項
                    </button>

                    {WORK_CATEGORIES.map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          const defaultName = categoryToItems[cat]?.[0] || '';
                          const defaultTargetQty = getTargetQuantityForItem(cat, defaultName);
                          const newItem: WorkItem = {
                            category: cat,
                            name: defaultName,
                            stage: isManufacturing ? '一次加工' : undefined,
                            target_quantity: defaultTargetQty,
                            progress: '',
                            worker_count: '',
                            work_hours: '',
                          };
                          if (cat === '土木' && INSPECTION_TEMPLATES[defaultName]) {
                            const tpl = INSPECTION_TEMPLATES[defaultName];
                            newItem.inspection = {
                              fields: tpl.fields.reduce((acc, f) => ({ ...acc, [f]: '' }), {}),
                              checks: new Array(tpl.checks.length).fill(false),
                              result: tpl.results[0],
                              note: ''
                            };
                          }
                          setWorkItems([...workItems, newItem]);
                        }}
                        className="px-2.5 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                      >
                        + 新增「{isManufacturing ? cat : (cat.endsWith('工程') ? cat : `${cat}工程`)}」工項
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border border-green-200 bg-green-50/50 rounded-xl p-4 mt-6">
                  <div className="flex items-center gap-3 mb-4">
                    <h4 className="font-bold text-teal-700">圖說確認 (必填)</h4>
                    <span className="text-xs font-medium text-red-500 bg-red-50 px-2 py-1 rounded">未確認不得正式保存施工日報</span>
                  </div>
                  <div className="space-y-4">
                    {/* 開案執行書：加工圖面 & BOM表 查閱與複選 */}
                    <div className="bg-white border border-teal-200 rounded-xl p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-sm font-bold text-teal-800 flex items-center gap-1.5">
                          <FileText size={16} className="text-teal-600" />
                          開案執行書 — 加工圖面 / 機電 / BOM表 查閱與選擇 (可複選)
                        </label>
                        <span className="text-xs text-slate-500">
                          勾選檔名將自動帶入下方「圖號 / 查閱檔案」，點擊右側「查閱」可開啟檔案
                        </span>
                      </div>

                      {!laborForm.project_id ? (
                        <div className="text-xs text-slate-400 py-2">
                          請先於上方選擇「{isManufacturing ? '派工單號 / 專案代碼' : '專案代碼'}」以載入該專案的開案執行書檔案。
                        </div>
                      ) : loadingExecFiles ? (
                        <div className="text-xs text-slate-500 py-2">載入開案執行書檔案中...</div>
                      ) : (() => {
                        const drawingFiles = projectExecFiles.filter(f =>
                          ['加工圖面', '六、加工圖面'].includes((f.category || '').trim())
                        );
                        const mepFiles = projectExecFiles.filter(f =>
                          ['機電', '七、機電', '機電圖面', '機電施工圖'].includes((f.category || '').trim())
                        );
                        const bomFiles = projectExecFiles.filter(f =>
                          ['Bom表', 'BOM表', '七、Bom表', '八、Bom表', '八、BOM表'].includes((f.category || '').trim())
                        );
                        const allExecFileNames = [...drawingFiles, ...mepFiles, ...bomFiles]
                          .map(f => (f.file_name || '').trim())
                          .filter(Boolean);

                        const currentDrawingStr = laborForm.drawing_number || '';
                        const isFileSelected = (fileName: string) =>
                          Boolean(fileName && currentDrawingStr.includes(fileName));

                        const toggleFileName = (fileName: string) => {
                          const currentlySelectedKnown = allExecFileNames.filter(name =>
                            currentDrawingStr.includes(name)
                          );
                          let remainingCustom = currentDrawingStr;
                          currentlySelectedKnown.forEach(name => {
                            remainingCustom = remainingCustom.split(name).join('');
                          });
                          const customParts = remainingCustom
                            .split(/\s*(?:｜|\||;|、|,)\s*/)
                            .map(s => s.trim())
                            .filter(Boolean);

                          const exists = currentlySelectedKnown.includes(fileName);
                          const nextKnown = exists
                            ? currentlySelectedKnown.filter(n => n !== fileName)
                            : [...currentlySelectedKnown, fileName];

                          const nextAll = [...nextKnown, ...customParts];
                          setLaborForm({ ...laborForm, drawing_number: nextAll.join(' ｜ ') });
                        };

                        if (drawingFiles.length === 0 && mepFiles.length === 0 && bomFiles.length === 0) {
                          return (
                            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                              此專案之「開案執行書」目前尚未上傳「六、加工圖面」、「七、機電」或「八、BOM表」檔案，您可直接於下方手動輸入圖號。
                            </div>
                          );
                        }

                        const renderFileRow = (f: any, badgeLabel: string, badgeClass: string) => {
                          const isChecked = isFileSelected(f.file_name);
                          return (
                            <div
                              key={f.id}
                              className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg border transition-colors ${
                                isChecked
                                  ? 'bg-teal-50/80 border-teal-400'
                                  : 'bg-slate-50 border-slate-200 hover:border-teal-300'
                              }`}
                            >
                              <label className="flex items-center gap-2.5 flex-1 min-w-[200px] cursor-pointer text-xs">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleFileName(f.file_name)}
                                  className="w-4 h-4 text-teal-600 rounded"
                                />
                                <span className={`px-2 py-0.5 rounded font-bold shrink-0 ${badgeClass}`}>
                                  {badgeLabel}
                                </span>
                                <span className="font-bold text-slate-800 break-all">{f.file_name}</span>
                              </label>

                              <div className="flex items-center gap-2 shrink-0">
                                {f.uploaded_at && (
                                  <span className="text-[11px] text-slate-400 hidden sm:inline">
                                    {new Date(f.uploaded_at).toLocaleDateString()}
                                  </span>
                                )}
                                <a
                                  href={f.file_path}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 bg-white hover:bg-teal-600 hover:text-white text-teal-700 border border-teal-300 rounded-md text-xs font-bold transition-colors flex items-center gap-1 shadow-sm"
                                >
                                  🔍 查閱檔案
                                </a>
                              </div>
                            </div>
                          );
                        };

                        return (
                          <div className="space-y-3">
                            <div>
                              <div className="text-xs font-bold text-slate-600 mb-1.5">
                                📐 六、加工圖面 ({drawingFiles.length} 份)
                              </div>
                              {drawingFiles.length > 0 ? (
                                <div className="space-y-1.5">
                                  {drawingFiles.map(f => renderFileRow(f, '加工圖面', 'bg-blue-100 text-blue-800'))}
                                </div>
                              ) : (
                                <div className="text-xs text-slate-400 pl-2">尚無上傳加工圖面</div>
                              )}
                            </div>

                            <div>
                              <div className="text-xs font-bold text-slate-600 mb-1.5">
                                ⚡ 七、機電 ({mepFiles.length} 份)
                              </div>
                              {mepFiles.length > 0 ? (
                                <div className="space-y-1.5">
                                  {mepFiles.map(f => renderFileRow(f, '機電', 'bg-amber-100 text-amber-800'))}
                                </div>
                              ) : (
                                <div className="text-xs text-slate-400 pl-2">尚無上傳機電檔案</div>
                              )}
                            </div>

                            <div>
                              <div className="text-xs font-bold text-slate-600 mb-1.5">
                                📋 八、BOM表 ({bomFiles.length} 份)
                              </div>
                              {bomFiles.length > 0 ? (
                                <div className="space-y-1.5">
                                  {bomFiles.map(f => renderFileRow(f, 'BOM表', 'bg-purple-100 text-purple-800'))}
                                </div>
                              ) : (
                                <div className="text-xs text-slate-400 pl-2">尚無上傳 BOM 表</div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        圖號 / 已選擇查閱之加工圖面與BOM表檔名 *
                      </label>
                      <input type="text" value={laborForm.drawing_number} onChange={e => setLaborForm({...laborForm, drawing_number: e.target.value})} placeholder="可由上方勾選加工圖面/BOM表自動帶入，或手動輸入 (例如：C-101 / S-205)" required className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-teal-500 bg-white" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">版次</label>
                      <input type="text" value={laborForm.drawing_revision} onChange={e => setLaborForm({...laborForm, drawing_revision: e.target.value})} placeholder="例如：Rev.2" required className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-teal-500 bg-white" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">施工位置</label>
                      <input type="text" value={laborForm.construction_location} onChange={e => setLaborForm({...laborForm, construction_location: e.target.value})} placeholder="例如：A區、軸線 A-3" required className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-teal-500 bg-white" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">確認結果</label>
                      <select value={laborForm.drawing_check_result} onChange={e => setLaborForm({...laborForm, drawing_check_result: e.target.value})} className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-teal-500 bg-white font-bold text-slate-700">
                        <option value="符合圖說">符合圖說</option>
                        <option value="不符合圖說">不符合圖說</option>
                      </select>
                    </div>
                    <label className="flex items-start gap-3 cursor-pointer mt-4 pt-4 border-t border-green-200/50">
                      <input type="checkbox" checked={laborForm.drawing_check_confirmed} onChange={e => setLaborForm({...laborForm, drawing_check_confirmed: e.target.checked})} className="mt-1 w-4 h-4 text-teal-600 rounded" />
                      <span className="text-sm text-slate-600 font-medium">我已核對核准圖號、最新版次、尺寸、高程及施工位置，確認結果如上。</span>
                    </label>
                  </div>
                </div>

                {isOutsourcedMode ? (
                  <div className="space-y-6 mt-6">
                    {distinctWorkCategories.map((cat) => {
                      const catTitle = cat.endsWith('工程') ? cat : `${cat}工程`;
                      const cp = categoryPhotos[cat] || { close: [], mid: [], far: [] };
                      const catTotal = cp.close.length + cp.mid.length + cp.far.length;

                      const updateCatPhotos = (type: 'close' | 'mid' | 'far', updater: (prev: File[]) => File[]) => {
                        setCategoryPhotos(prev => {
                          const current = prev[cat] || { close: [], mid: [], far: [] };
                          return {
                            ...prev,
                            [cat]: {
                              ...current,
                              [type]: updater(current[type]),
                            },
                          };
                        });
                      };

                      return (
                        <div key={cat} className="border border-teal-200 bg-teal-50/10 rounded-xl p-4 shadow-sm relative">
                          <div className="absolute top-4 right-4 bg-orange-100 text-orange-800 font-bold px-3 py-1 rounded-full text-sm">
                            {catTotal} / 6 張
                          </div>
                          <h4 className="font-bold text-teal-800 mb-4 text-lg flex items-center gap-2">
                            {catTitle} — 施工日誌照片 <span className="text-sm font-bold text-teal-600">(必填至少 6 張)</span>
                          </h4>
                          <p className="text-xs text-slate-500 font-normal mb-4">近照 2 張＋中距離 2 張＋遠距離 2 張</p>

                          <div className="space-y-4">
                            {/* 近照 */}
                            <div className="border border-dashed border-teal-300 bg-white rounded-xl p-4">
                              <h5 className="font-bold text-slate-700">近照 <span className="text-slate-500 font-normal text-sm">(至少 2 張)</span></h5>
                              <p className="text-xs text-slate-400 mb-3">細部、接點、尺寸或施工品質</p>
                              <div className="flex gap-2">
                                <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                                  <span>📸</span> 拍照
                                  <input type="file" accept="image/*" capture="environment" onChange={e => {
                                    if (e.target.files) {
                                      const filesArr = Array.from(e.target.files);
                                      updateCatPhotos('close', prev => {
                                        const next = [...prev, ...filesArr];
                                        if (next.length > 4) { alert('近照最多只能上傳 4 張'); return next.slice(0, 4); }
                                        return next;
                                      });
                                    }
                                  }} className="hidden" />
                                </label>
                                <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                                  <span>🖼️</span> 從相簿選擇
                                  <input type="file" multiple accept="image/*" onChange={e => {
                                    if (e.target.files) {
                                      const filesArr = Array.from(e.target.files);
                                      updateCatPhotos('close', prev => {
                                        const next = [...prev, ...filesArr];
                                        if (next.length > 4) { alert('近照最多只能上傳 4 張'); return next.slice(0, 4); }
                                        return next;
                                      });
                                    }
                                  }} className="hidden" />
                                </label>
                              </div>
                              <div className={`mt-2 font-bold text-sm ${cp.close.length >= 2 ? 'text-teal-600' : 'text-red-500'}`}>{cp.close.length} / 2 張</div>
                              {cp.close.length > 0 && (
                                <div className="mt-2 flex gap-2 flex-wrap">
                                  {cp.close.map((f, i) => (
                                    <div key={i} className="flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 rounded text-slate-600">
                                      <span className="truncate max-w-[120px]">{f.name}</span>
                                      <button type="button" onClick={() => updateCatPhotos('close', prev => prev.filter((_, idx) => idx !== i))} className="text-red-500 font-bold hover:text-red-700 ml-1">×</button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* 中距離照 */}
                            <div className="border border-dashed border-teal-300 bg-white rounded-xl p-4">
                              <h5 className="font-bold text-slate-700">中距離照 <span className="text-slate-500 font-normal text-sm">(至少 2 張)</span></h5>
                              <p className="text-xs text-slate-400 mb-3">施工人員、工作面與工項範圍</p>
                              <div className="flex gap-2">
                                <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                                  <span>📸</span> 拍照
                                  <input type="file" accept="image/*" capture="environment" onChange={e => {
                                    if (e.target.files) {
                                      const filesArr = Array.from(e.target.files);
                                      updateCatPhotos('mid', prev => {
                                        const next = [...prev, ...filesArr];
                                        if (next.length > 4) { alert('中距離照最多只能上傳 4 張'); return next.slice(0, 4); }
                                        return next;
                                      });
                                    }
                                  }} className="hidden" />
                                </label>
                                <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                                  <span>🖼️</span> 從相簿選擇
                                  <input type="file" multiple accept="image/*" onChange={e => {
                                    if (e.target.files) {
                                      const filesArr = Array.from(e.target.files);
                                      updateCatPhotos('mid', prev => {
                                        const next = [...prev, ...filesArr];
                                        if (next.length > 4) { alert('中距離照最多只能上傳 4 張'); return next.slice(0, 4); }
                                        return next;
                                      });
                                    }
                                  }} className="hidden" />
                                </label>
                              </div>
                              <div className={`mt-2 font-bold text-sm ${cp.mid.length >= 2 ? 'text-teal-600' : 'text-red-500'}`}>{cp.mid.length} / 2 張</div>
                              {cp.mid.length > 0 && (
                                <div className="mt-2 flex gap-2 flex-wrap">
                                  {cp.mid.map((f, i) => (
                                    <div key={i} className="flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 rounded text-slate-600">
                                      <span className="truncate max-w-[120px]">{f.name}</span>
                                      <button type="button" onClick={() => updateCatPhotos('mid', prev => prev.filter((_, idx) => idx !== i))} className="text-red-500 font-bold hover:text-red-700 ml-1">×</button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* 遠距照 */}
                            <div className="border border-dashed border-teal-300 bg-white rounded-xl p-4">
                              <h5 className="font-bold text-slate-700">遠距照 <span className="text-slate-500 font-normal text-sm">(至少 2 張)</span></h5>
                              <p className="text-xs text-slate-400 mb-3">案場全景、區域位置與整體進度</p>
                              <div className="flex gap-2">
                                <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                                  <span>📸</span> 拍照
                                  <input type="file" accept="image/*" capture="environment" onChange={e => {
                                    if (e.target.files) {
                                      const filesArr = Array.from(e.target.files);
                                      updateCatPhotos('far', prev => {
                                        const next = [...prev, ...filesArr];
                                        if (next.length > 4) { alert('遠距照最多只能上傳 4 張'); return next.slice(0, 4); }
                                        return next;
                                      });
                                    }
                                  }} className="hidden" />
                                </label>
                                <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                                  <span>🖼️</span> 從相簿選擇
                                  <input type="file" multiple accept="image/*" onChange={e => {
                                    if (e.target.files) {
                                      const filesArr = Array.from(e.target.files);
                                      updateCatPhotos('far', prev => {
                                        const next = [...prev, ...filesArr];
                                        if (next.length > 4) { alert('遠距照最多只能上傳 4 張'); return next.slice(0, 4); }
                                        return next;
                                      });
                                    }
                                  }} className="hidden" />
                                </label>
                              </div>
                              <div className={`mt-2 font-bold text-sm ${cp.far.length >= 2 ? 'text-teal-600' : 'text-red-500'}`}>{cp.far.length} / 2 張</div>
                              {cp.far.length > 0 && (
                                <div className="mt-2 flex gap-2 flex-wrap">
                                  {cp.far.map((f, i) => (
                                    <div key={i} className="flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 rounded text-slate-600">
                                      <span className="truncate max-w-[120px]">{f.name}</span>
                                      <button type="button" onClick={() => updateCatPhotos('far', prev => prev.filter((_, idx) => idx !== i))} className="text-red-500 font-bold hover:text-red-700 ml-1">×</button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {editingLaborId && <p className="text-xs text-orange-500 mt-1 text-center">重新上傳會完全覆蓋舊有照片</p>}
                  </div>
                ) : (
                <div className="border border-teal-200 bg-teal-50/10 rounded-xl p-4 mt-6 shadow-sm relative">
                  <div className="absolute top-4 right-4 bg-orange-100 text-orange-800 font-bold px-3 py-1 rounded-full text-sm">
                    {laborPhotosClose.length + laborPhotosMid.length + laborPhotosFar.length} / 6 張
                  </div>
                  <h4 className="font-bold text-teal-800 mb-4 text-lg flex items-center gap-2">
                    施工日誌照片 <span className="text-sm font-bold text-teal-600">(必填至少 6 張)</span>
                  </h4>
                  <p className="text-xs text-slate-500 font-normal mb-4">近照 2 張＋中距離 2 張＋遠距離 2 張</p>
                  
                  <div className="space-y-4">
                    {/* 近照 */}
                    <div className="border border-dashed border-teal-300 bg-white rounded-xl p-4">
                      <h5 className="font-bold text-slate-700">近照 <span className="text-slate-500 font-normal text-sm">(至少 2 張)</span></h5>
                      <p className="text-xs text-slate-400 mb-3">細部、接點、尺寸或施工品質</p>
                      <div className="flex gap-2">
                        <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                          <span>📸</span> 拍照
                          <input type="file" accept="image/*" capture="environment" onChange={e => {
                            if (e.target.files) {
                              setLaborPhotosClose(prev => {
                                const newFiles = [...prev, ...Array.from(e.target.files!)];
                                if (newFiles.length > 4) { alert('近照最多只能上傳 4 張'); return newFiles.slice(0, 4); }
                                return newFiles;
                              });
                            }
                          }} className="hidden" />
                        </label>
                        <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                          <span>🖼️</span> 從相簿選擇
                          <input type="file" multiple accept="image/*" onChange={e => {
                            if (e.target.files) {
                              setLaborPhotosClose(prev => {
                                const newFiles = [...prev, ...Array.from(e.target.files!)];
                                if (newFiles.length > 4) { alert('近照最多只能上傳 4 張'); return newFiles.slice(0, 4); }
                                return newFiles;
                              });
                            }
                          }} className="hidden" />
                        </label>
                      </div>
                      <div className={`mt-2 font-bold text-sm ${laborPhotosClose.length >= 2 ? 'text-teal-600' : 'text-red-500'}`}>{laborPhotosClose.length} / 2 張</div>
                      {laborPhotosClose.length > 0 && (
                        <div className="mt-2 flex gap-2 flex-wrap">
                          {laborPhotosClose.map((f, i) => (
                          <div key={i} className="flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 rounded text-slate-600">
                            <span className="truncate max-w-[120px]">{f.name}</span>
                            <button type="button" onClick={() => setLaborPhotosClose(prev => prev.filter((_, idx) => idx !== i))} className="text-red-500 font-bold hover:text-red-700 ml-1">×</button>
                          </div>
                        ))}
                        </div>
                      )}
                    </div>

                    {/* 中距離照 */}
                    <div className="border border-dashed border-teal-300 bg-white rounded-xl p-4">
                      <h5 className="font-bold text-slate-700">中距離照 <span className="text-slate-500 font-normal text-sm">(至少 2 張)</span></h5>
                      <p className="text-xs text-slate-400 mb-3">施工人員、工作面與工項範圍</p>
                      <div className="flex gap-2">
                        <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                          <span>📸</span> 拍照
                          <input type="file" accept="image/*" capture="environment" onChange={e => {
                            if (e.target.files) {
                              setLaborPhotosMid(prev => {
                                const newFiles = [...prev, ...Array.from(e.target.files!)];
                                if (newFiles.length > 4) { alert('中距離照最多只能上傳 4 張'); return newFiles.slice(0, 4); }
                                return newFiles;
                              });
                            }
                          }} className="hidden" />
                        </label>
                        <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                          <span>🖼️</span> 從相簿選擇
                          <input type="file" multiple accept="image/*" onChange={e => {
                            if (e.target.files) {
                              setLaborPhotosMid(prev => {
                                const newFiles = [...prev, ...Array.from(e.target.files!)];
                                if (newFiles.length > 4) { alert('中距離照最多只能上傳 4 張'); return newFiles.slice(0, 4); }
                                return newFiles;
                              });
                            }
                          }} className="hidden" />
                        </label>
                      </div>
                      <div className={`mt-2 font-bold text-sm ${laborPhotosMid.length >= 2 ? 'text-teal-600' : 'text-red-500'}`}>{laborPhotosMid.length} / 2 張</div>
                      {laborPhotosMid.length > 0 && (
                        <div className="mt-2 flex gap-2 flex-wrap">
                          {laborPhotosMid.map((f, i) => (
                          <div key={i} className="flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 rounded text-slate-600">
                            <span className="truncate max-w-[120px]">{f.name}</span>
                            <button type="button" onClick={() => setLaborPhotosMid(prev => prev.filter((_, idx) => idx !== i))} className="text-red-500 font-bold hover:text-red-700 ml-1">×</button>
                          </div>
                        ))}
                        </div>
                      )}
                    </div>

                    {/* 遠距照 */}
                    <div className="border border-dashed border-teal-300 bg-white rounded-xl p-4">
                      <h5 className="font-bold text-slate-700">遠距照 <span className="text-slate-500 font-normal text-sm">(至少 2 張)</span></h5>
                      <p className="text-xs text-slate-400 mb-3">案場全景、區域位置與整體進度</p>
                      <div className="flex gap-2">
                        <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                          <span>📸</span> 拍照
                          <input type="file" accept="image/*" capture="environment" onChange={e => {
                            if (e.target.files) {
                              setLaborPhotosFar(prev => {
                                const newFiles = [...prev, ...Array.from(e.target.files!)];
                                if (newFiles.length > 4) { alert('遠距照最多只能上傳 4 張'); return newFiles.slice(0, 4); }
                                return newFiles;
                              });
                            }
                          }} className="hidden" />
                        </label>
                        <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                          <span>🖼️</span> 從相簿選擇
                          <input type="file" multiple accept="image/*" onChange={e => {
                            if (e.target.files) {
                              setLaborPhotosFar(prev => {
                                const newFiles = [...prev, ...Array.from(e.target.files!)];
                                if (newFiles.length > 4) { alert('遠距照最多只能上傳 4 張'); return newFiles.slice(0, 4); }
                                return newFiles;
                              });
                            }
                          }} className="hidden" />
                        </label>
                      </div>
                      <div className={`mt-2 font-bold text-sm ${laborPhotosFar.length >= 2 ? 'text-teal-600' : 'text-red-500'}`}>{laborPhotosFar.length} / 2 張</div>
                      {laborPhotosFar.length > 0 && (
                        <div className="mt-2 flex gap-2 flex-wrap">
                          {laborPhotosFar.map((f, i) => (
                          <div key={i} className="flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 rounded text-slate-600">
                            <span className="truncate max-w-[120px]">{f.name}</span>
                            <button type="button" onClick={() => setLaborPhotosFar(prev => prev.filter((_, idx) => idx !== i))} className="text-red-500 font-bold hover:text-red-700 ml-1">×</button>
                          </div>
                        ))}
                        </div>
                      )}
                    </div>
                  </div>
                  {editingLaborId && <p className="text-xs text-orange-500 mt-3 text-center">重新上傳會完全覆蓋舊有照片</p>}
                </div>
                )}

                {/* 其他照片補充 */}
                <div className="border border-dashed border-teal-300 bg-white rounded-xl p-4 mt-6 shadow-sm">
                  <div className="flex justify-between items-center mb-1">
                    <h5 className="font-bold text-slate-700">其他照片補充 <span className="text-slate-500 font-normal text-sm">(選填，最多 18 張)</span></h5>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">{laborPhotosOther.length} / 18 張</span>
                  </div>
                  <p className="text-xs text-slate-400 mb-3">其他現場施工、材料或補充紀錄照片</p>
                  <div className="flex gap-2">
                    <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                      <span>📸</span> 拍照
                      <input type="file" accept="image/*" capture="environment" onChange={e => {
                        if (e.target.files) {
                          setLaborPhotosOther(prev => {
                            const newFiles = [...prev, ...Array.from(e.target.files!)];
                            if (newFiles.length > 18) { alert('其他照片補充最多只能上傳 18 張'); return newFiles.slice(0, 18); }
                            return newFiles;
                          });
                        }
                      }} className="hidden" />
                    </label>
                    <label className="flex-1 cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-4 rounded-lg border border-slate-200 text-center text-sm flex items-center justify-center gap-1">
                      <span>🖼️</span> 從相簿選擇
                      <input type="file" multiple accept="image/*" onChange={e => {
                        if (e.target.files) {
                          setLaborPhotosOther(prev => {
                            const newFiles = [...prev, ...Array.from(e.target.files!)];
                            if (newFiles.length > 18) { alert('其他照片補充最多只能上傳 18 張'); return newFiles.slice(0, 18); }
                            return newFiles;
                          });
                        }
                      }} className="hidden" />
                    </label>
                  </div>
                  {laborPhotosOther.length > 0 && (
                    <div className="mt-2 flex gap-2 flex-wrap">
                      {laborPhotosOther.map((f, i) => (
                        <div key={i} className="flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 rounded text-slate-600">
                          <span className="truncate max-w-[120px]">{f.name}</span>
                          <button type="button" onClick={() => setLaborPhotosOther(prev => prev.filter((_, idx) => idx !== i))} className="text-red-500 font-bold hover:text-red-700 ml-1">×</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-orange-200 bg-orange-50/30 rounded-xl p-4 mt-6">
                  <h4 className="font-bold text-orange-800 mb-3">工安確認 (必填)</h4>
                  <div className="space-y-3">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input type="checkbox" required checked={laborForm.safety_check_1} onChange={e => setLaborForm({...laborForm, safety_check_1: e.target.checked})} className="mt-1 w-4 h-4 text-orange-600 rounded" />
                      <span className="text-sm text-slate-700">已落實勤前教育、危害告知與工具箱會議</span>
                    </label>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input type="checkbox" required checked={laborForm.safety_check_2} onChange={e => setLaborForm({...laborForm, safety_check_2: e.target.checked})} className="mt-1 w-4 h-4 text-orange-600 rounded" />
                      <span className="text-sm text-slate-700">人員已確實配戴個人防護具 (安全帽、反光背心等)</span>
                    </label>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input type="checkbox" required checked={laborForm.safety_check_3} onChange={e => setLaborForm({...laborForm, safety_check_3: e.target.checked})} className="mt-1 w-4 h-4 text-orange-600 rounded" />
                      <span className="text-sm text-slate-700">施工環境安全檢查無虞，動線及防護設施已就位</span>
                    </label>
                  </div>
                </div>

                <div className="mt-6">
                  <label className="block text-sm font-bold text-slate-700 mb-2">明日工作規劃 *</label>
                  <textarea required value={laborForm.tomorrow_plan} onChange={e => setLaborForm({...laborForm, tomorrow_plan: e.target.value})} placeholder="請填寫明日預計進行的工作內容與派工規劃..." className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 h-24 resize-none mb-4"></textarea>
                  
                  <label className="block text-sm font-bold text-slate-700 mb-2">補充說明 (選填)</label>
                  <textarea value={laborForm.additional_notes} onChange={e => setLaborForm({...laborForm, additional_notes: e.target.value})} placeholder="填寫其他需紀錄之事項、異常狀況或協調內容..." className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 h-24 resize-none"></textarea>
                </div>

                {!isOutsourcedMode && (
                  <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-xl mt-6 flex justify-between items-center">
                    <span className="font-bold text-indigo-900">總計</span>
                    <div className="flex gap-4 text-sm font-medium">
                      <span className="text-indigo-800">總人數: <span className="text-indigo-600 text-lg">{workItems.reduce((acc, w) => acc + (Number(w.worker_count) || 0), 0)}</span> 人</span>
                      <span className="text-indigo-800">總工時: <span className="text-indigo-600 text-lg">{workItems.reduce((acc, w) => acc + (Number(w.work_hours) || 0), 0)}</span> 小時</span>
                    </div>
                  </div>
                )}
              </form>
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3 shrink-0 pb-safe">
              <button type="button" onClick={() => setIsLaborModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-lg">取消</button>
              <button type="submit" form="laborForm" disabled={isSubmitting} className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed">
                {isSubmitting ? '送出中...' : '送出紀錄'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 報表檢視 Modal */}
      {viewingRecord && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex justify-center items-start p-0 md:p-8 overflow-y-auto print:p-0 print:bg-white">
          <style>{`
            @media print {
              body > *:not(#print-root) { display: none !important; }
              #print-root { display: block !important; position: absolute; left: 0; top: 0; width: 100%; height: auto; background: white; margin: 0; padding: 0; }
              .no-print { display: none !important; }
              @page { size: auto; margin: 20mm; }
            }
          `}</style>
          <div id="print-root" className="bg-white w-full max-w-4xl min-h-screen md:min-h-0 md:rounded-2xl shadow-2xl relative">
            <div className="flex justify-between items-center p-4 border-b border-slate-100 shrink-0 sticky top-0 bg-white z-10 md:rounded-t-2xl no-print">
              <h2 className="text-xl font-bold text-slate-800">
                {viewingRecord.type === 'toolbox' ? '工具箱會議報表' : '施工日誌報表'}
              </h2>
              <div className="flex items-center gap-2">
                {viewingRecord.type === 'labor' && (() => {
                  const rec = viewingRecord.data;
                  const d = new Date(rec.report_date);
                  const rocDate = `${d.getFullYear() - 1911}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
                  const siteName = (rec.project?.name || '').trim();
                  const parsedItems = safeParseJSON(rec.work_items, []);
                  const itemNames = Array.from(new Set(parsedItems.map((w: any) => normalizeItemKey(w?.name || '')).filter(Boolean))).join('、');
                  const workPart = itemNames || (rec.work_category ? `${rec.work_category}` : '施工日誌');
                  const baseFileName = `${rocDate}${siteName}${workPart}`.replace(/[\\/:*?"<>|]/g, '_');

                  return (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await axios.get(`/api/labor-reports/${rec.id}/export`, {
                              headers: { Authorization: `Bearer ${token}` },
                              responseType: 'blob'
                            });
                            const url = window.URL.createObjectURL(new Blob([res.data]));
                            const link = document.createElement('a');
                            link.href = url;
                            link.setAttribute('download', `${baseFileName}.xlsx`);
                            document.body.appendChild(link);
                            link.click();
                            link.remove();
                            window.URL.revokeObjectURL(url);
                          } catch {
                            alert('匯出 Excel 失敗');
                          }
                        }}
                        className="px-3.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 font-bold hover:bg-emerald-100 text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        匯出 Excel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await axios.get(`/api/labor-reports/${rec.id}/export-pdf`, {
                              headers: { Authorization: `Bearer ${token}` },
                              responseType: 'blob'
                            });
                            const url = window.URL.createObjectURL(new Blob([res.data]));
                            const link = document.createElement('a');
                            link.href = url;
                            link.setAttribute('download', `${baseFileName}.pdf`);
                            document.body.appendChild(link);
                            link.click();
                            link.remove();
                            window.URL.revokeObjectURL(url);
                          } catch {
                            alert('匯出 PDF 失敗');
                          }
                        }}
                        className="px-3.5 py-1.5 bg-red-50 border border-red-200 rounded-lg text-red-700 font-bold hover:bg-red-100 text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        匯出 PDF
                      </button>
                    </>
                  );
                })()}
                {viewingRecord.type === 'toolbox' && (
                  <button
                    type="button"
                    onClick={() => exportToolboxPdf(viewingRecord.data.id)}
                    className="px-3.5 py-1.5 bg-red-50 border border-red-200 rounded-lg text-red-700 font-bold hover:bg-red-100 text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    匯出 PDF
                  </button>
                )}
                <button onClick={() => setViewingRecord(null)} className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors">
                  <X size={24} />
                </button>
              </div>
            </div>
            
            <div className="p-6 md:p-10 space-y-8 text-slate-800 bg-white">
              {viewingRecord.type === 'toolbox' && (
                <>
                  <div className="text-center mb-8 border-b-2 border-slate-800 pb-4">
                    <h1 className="text-3xl font-black tracking-widest">
                      {(isManufacturing || viewingRecord.data.module_type === 'MANUFACTURING')
                        ? '工廠製造生產 (多案場 / 多派工單)'
                        : (viewingRecord.data.project ? `${viewingRecord.data.project.project_code || ''} ${viewingRecord.data.project.name || ''}` : '無專案')}
                    </h1>
                    <h2 className="text-2xl font-bold mt-2 tracking-widest">勞工安全衛生工具箱會議紀錄表</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-lg border-b border-slate-200 pb-6">
                    {(isManufacturing || viewingRecord.data.module_type === 'MANUFACTURING') ? (
                      <>
                        <div><strong>記錄人：</strong> {viewingRecord.data.recorder?.name}</div>
                        <div><strong>會議日期：</strong> {new Date(viewingRecord.data.record_date).toLocaleDateString()}</div>
                        <div><strong>與會人數：</strong> {viewingRecord.data.worker_count} 人</div>
                      </>
                    ) : (
                      <>
                        {viewingRecord.data.dispatchOrder?.dispatch_no && (
                          <div className="col-span-2 text-amber-800 bg-amber-50 px-3 py-1.5 rounded border border-amber-200">
                            <strong>派工單號：</strong> {viewingRecord.data.dispatchOrder.dispatch_no}
                          </div>
                        )}
                        <div><strong>會議日期：</strong> {new Date(viewingRecord.data.record_date).toLocaleDateString()}</div>
                        <div><strong>工程名稱：</strong> {viewingRecord.data.work_category}工程</div>
                        <div><strong>工務經理：</strong> {viewingRecord.data.pm?.name || '無'}</div>
                        <div><strong>記錄人員：</strong> {viewingRecord.data.recorder?.name}</div>
                        <div><strong>與會人數：</strong> {viewingRecord.data.worker_count} 人</div>
                        <div className="col-span-2"><strong>參與人員：</strong> {viewingRecord.data.participants ? safeParseJSON(viewingRecord.data.participants, []).join(', ') : '無'}</div>
                      </>
                    )}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold mb-3 border-l-4 border-indigo-600 pl-3">會議與宣導內容</h3>
                    <p className="whitespace-pre-wrap leading-relaxed text-lg bg-slate-50 p-4 rounded-xl border border-slate-200">{viewingRecord.data.work_content}</p>
                  </div>

                  {/* 新增的表單區塊 */}
                  <div className="space-y-6 border-t border-slate-200 pt-6">
                    <div>
                      <h4 className="font-bold text-lg mb-2">施工區域</h4>
                      <div className="bg-slate-50 p-3 rounded border border-slate-200">{viewingRecord.data.work_area || '未填寫'}</div>
                    </div>
                    
                    <div>
                      <h4 className="font-bold text-lg mb-2">
                        {(isManufacturing || viewingRecord.data.module_type === 'MANUFACTURING')
                          ? '工作內容 (專案代碼+名稱 / 派工單號)'
                          : '工作內容'}
                      </h4>
                      <div className="bg-slate-50 p-3 rounded border border-slate-200 flex flex-col gap-2.5">
                        {safeParseJSON(viewingRecord.data.work_items, []).length > 0 ? (
                          safeParseJSON(viewingRecord.data.work_items, []).map((item: any, i: number) => (
                            <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-lg border border-slate-200">
                              <span className="font-bold text-slate-800">☑ {item.name}</span>
                              {item.note && (
                                <span className="text-sm text-slate-600 bg-slate-100 px-2.5 py-1 rounded">備註：{item.note}</span>
                              )}
                            </div>
                          ))
                        ) : '未填寫'}
                      </div>
                    </div>

                    <div>
                      <h4 className="font-bold text-lg mb-2 text-orange-800">安全宣導內容 (危害)</h4>
                      <div className="bg-orange-50 p-3 rounded border border-orange-200 flex flex-wrap gap-2">
                        {safeParseJSON(viewingRecord.data.hazards, []).length > 0 ? (
                          safeParseJSON(viewingRecord.data.hazards, []).map((h: string, i: number) => (
                            <span key={i} className="px-2 py-1 bg-white border border-orange-200 rounded text-sm text-orange-800">{h}</span>
                          ))
                        ) : '無'}
                      </div>
                    </div>

                    <div>
                      <h4 className="font-bold text-lg mb-2 text-teal-800">現場安全衛生措施 (防護具與設施)</h4>
                      <div className="bg-teal-50 p-3 rounded border border-teal-200 flex flex-wrap gap-2">
                        {safeParseJSON(viewingRecord.data.safety_measures, []).length > 0 ? (
                          safeParseJSON(viewingRecord.data.safety_measures, []).map((s: string, i: number) => (
                            <span key={i} className="px-2 py-1 bg-white border border-teal-200 rounded text-sm text-teal-800">{s}</span>
                          ))
                        ) : '無'}
                      </div>
                    </div>

                    {viewingRecord.data.other_risks && (
                      <div>
                        <h4 className="font-bold text-lg mb-2">其他存在風險說明</h4>
                        <div className="bg-slate-50 p-3 rounded border border-slate-200 text-red-600">{viewingRecord.data.other_risks}</div>
                      </div>
                    )}

                    {viewingRecord.data.signatures && safeParseJSON(viewingRecord.data.signatures, []).length > 0 && (
                      <div>
                        <h4 className="font-bold text-lg mb-2">現場施工人員簽名</h4>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          {safeParseJSON(viewingRecord.data.signatures, []).map((sig: string, i: number, arr: string[]) => (
                            sig ? (
                              <div
                                key={i}
                                onClick={() => openImageViewer(arr.filter(Boolean), arr.slice(0, i).filter(Boolean).length, `施工人員簽名 (${i + 1})`)}
                                title="點擊放大檢視簽名"
                                className="border border-slate-200 rounded p-2 bg-white flex justify-center items-center h-20 shadow-sm cursor-zoom-in hover:ring-2 hover:ring-indigo-400 transition-all"
                              >
                                <img src={sig} alt="簽名" className="max-h-full object-contain" />
                              </div>
                            ) : null
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="border rounded-xl p-4 flex flex-col justify-between items-center text-center">
                      <span className="font-bold mb-2">機具/設備檢查</span>
                      {viewingRecord.data.safety_check_1 ? <CheckSquare className="text-green-600 w-8 h-8"/> : <div className="w-8 h-8 border-2 border-slate-300 rounded"></div>}
                    </div>
                    <div className="border rounded-xl p-4 flex flex-col justify-between items-center text-center">
                      <span className="font-bold mb-2">安全防護具著裝</span>
                      {viewingRecord.data.safety_check_2 ? <CheckSquare className="text-green-600 w-8 h-8"/> : <div className="w-8 h-8 border-2 border-slate-300 rounded"></div>}
                    </div>
                    <div className="border rounded-xl p-4 flex flex-col justify-between items-center text-center">
                      <span className="font-bold mb-2">施工動線與環境安全</span>
                      {viewingRecord.data.safety_check_3 ? <CheckSquare className="text-green-600 w-8 h-8"/> : <div className="w-8 h-8 border-2 border-slate-300 rounded"></div>}
                    </div>
                  </div>
                  {viewingRecord.data.photos && safeParseJSON(viewingRecord.data.photos, []).length > 0 && (
                    <div>
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-indigo-600 pl-3 flex items-center gap-2">
                        <span>會議照片</span>
                        <span className="text-xs font-normal text-slate-500">(點擊圖片可檢視原圖與放大縮小)</span>
                      </h3>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {safeParseJSON(viewingRecord.data.photos, []).map((p: string, i: number, arr: string[]) => (
                          <div
                            key={i}
                            onClick={() => openImageViewer(arr, i, '會議照片')}
                            title="點擊檢視原圖與放大縮小"
                            className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                          >
                            <img src={`${p}`} alt="會議照片" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                              <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                                <ZoomIn size={14} /> 檢視原圖
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {viewingRecord.type === 'labor' && (
                <>
                  <div className="text-center mb-8 border-b-2 border-slate-800 pb-4">
                    <h1 className="text-3xl font-black tracking-widest">{viewingRecord.data.project ? `${viewingRecord.data.project.project_code || ''} ${viewingRecord.data.project.name || ''}` : '無專案'}</h1>
                    <h2 className="text-2xl font-bold mt-2 tracking-widest">施工日誌報表</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-lg border-b border-slate-200 pb-6">
                    {viewingRecord.data.dispatchOrder?.dispatch_no && (
                      <div className="col-span-2 text-amber-800 bg-amber-50 px-3 py-1.5 rounded border border-amber-200">
                        <strong>派工單號：</strong> {viewingRecord.data.dispatchOrder.dispatch_no}
                      </div>
                    )}
                    <div><strong>報工日期：</strong> {new Date(viewingRecord.data.report_date).toLocaleDateString()}</div>
                    <div><strong>天氣狀況：</strong> {viewingRecord.data.weather}</div>
                    <div><strong>工程類別：</strong> {viewingRecord.data.work_category}工程</div>
                    <div><strong>工務經理：</strong> {viewingRecord.data.pm?.name || '無'}</div>
                    <div><strong>記錄人員：</strong> {viewingRecord.data.recorder?.name}</div>
                    <div className="col-span-2"><strong>現場工程師：</strong> {viewingRecord.data.engineers ? safeParseJSON(viewingRecord.data.engineers, []).join(', ') : '無'}</div>
                    {viewingRecord.data.drawing_number && (
                      <div className="col-span-2 text-base bg-teal-50/70 border border-teal-200 px-3 py-2 rounded-lg">
                        <strong>查閱圖面 / BOM表 (圖號)：</strong> {viewingRecord.data.drawing_number}
                        {viewingRecord.data.drawing_revision ? ` ｜ 版次：${viewingRecord.data.drawing_revision}` : ''}
                        {viewingRecord.data.construction_location ? ` ｜ 位置：${viewingRecord.data.construction_location}` : ''}
                        {viewingRecord.data.drawing_check_result ? ` （${viewingRecord.data.drawing_check_result}）` : ''}
                      </div>
                    )}
                  </div>
                  
                  {viewingRecord.data.dispatch_workers && safeParseJSON(viewingRecord.data.dispatch_workers, []).length > 0 && (
                    <div className="mt-6 mb-8">
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-indigo-600 pl-3">現場派工人員</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse border border-slate-300">
                          <thead>
                            <tr className="bg-slate-100 text-sm">
                              <th className="border border-slate-300 p-2">姓名</th>
                              <th className="border border-slate-300 p-2">工作類別與工項</th>
                              <th className="border border-slate-300 p-2">上班時間</th>
                              <th className="border border-slate-300 p-2">下班時間</th>
                              <th className="border border-slate-300 p-2 text-right">工時</th>
                            </tr>
                          </thead>
                          <tbody>
                            {safeParseJSON(viewingRecord.data.dispatch_workers, []).map((w: any, i: number) => (
                              <tr key={i} className="text-sm">
                                <td className="border border-slate-300 p-2">{w.name}</td>
                                <td className="border border-slate-300 p-2">{w.work_category} - {w.work_item}</td>
                                <td className="border border-slate-300 p-2">{w.start_time}</td>
                                <td className="border border-slate-300 p-2">{w.end_time}</td>
                                <td className="border border-slate-300 p-2 text-right font-medium">{w.work_hours}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-indigo-50 font-bold text-sm">
                              <td colSpan={4} className="border border-slate-300 p-2 text-right">總派工時數：</td>
                              <td className="border border-slate-300 p-2 text-right text-indigo-700">{safeParseJSON(viewingRecord.data.dispatch_workers, []).reduce((acc: number, w: any) => acc + (Number(w.work_hours) || 0), 0)} hr</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}

                  {viewingRecord.data.equipments && safeParseJSON(viewingRecord.data.equipments, []).length > 0 && (
                    <div className="mt-6 mb-8">
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-indigo-600 pl-3">機具管理</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse border border-slate-300">
                          <thead>
                            <tr className="bg-slate-100 text-sm">
                              <th className="border border-slate-300 p-2">機具名稱</th>
                              <th className="border border-slate-300 p-2 text-right">數量 (台)</th>
                              <th className="border border-slate-300 p-2 text-right">使用時數 (hr)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {safeParseJSON(viewingRecord.data.equipments, []).map((eq: any, i: number) => (
                              <tr key={i} className="text-sm">
                                <td className="border border-slate-300 p-2">{eq.name}</td>
                                <td className="border border-slate-300 p-2 text-right">{eq.quantity || 0}</td>
                                <td className="border border-slate-300 p-2 text-right font-medium">{eq.hours || 0}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-indigo-50 font-bold text-sm">
                              <td className="border border-slate-300 p-2 text-right">總計：</td>
                              <td className="border border-slate-300 p-2 text-right text-indigo-700">{safeParseJSON(viewingRecord.data.equipments, []).reduce((acc: number, eq: any) => acc + (Number(eq.quantity) || 0), 0)} 台</td>
                              <td className="border border-slate-300 p-2 text-right text-indigo-700">{safeParseJSON(viewingRecord.data.equipments, []).reduce((acc: number, eq: any) => acc + (Number(eq.hours) || 0), 0)} hr</td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                  
                  {(() => {
                    const isViewingOutsourced =
                      safeParseJSON(viewingRecord.data.photos, {})?.report_mode === 'OUTSOURCED' ||
                      Array.isArray(safeParseJSON(viewingRecord.data.photos, {})?.byCategory);
                    return (
                      <div>
                        <h3 className="text-xl font-bold mb-3 border-l-4 border-indigo-600 pl-3 flex items-center gap-2">
                          <span>施工項目與完成進度統計</span>
                          {isViewingOutsourced && (
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                              發包模式
                            </span>
                          )}
                        </h3>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse border border-slate-300 text-sm">
                            <thead>
                              <tr className="bg-slate-100">
                                <th className="border border-slate-300 p-2">工項名稱</th>
                                <th className="border border-slate-300 p-2 text-right">目標數量</th>
                                <th className="border border-slate-300 p-2 text-right">今日完成數量</th>
                                <th className="border border-slate-300 p-2 text-right">累計完成數量</th>
                                <th className="border border-slate-300 p-2 text-right">目前完成進度</th>
                                {!isViewingOutsourced && (
                                  <>
                                    <th className="border border-slate-300 p-2 text-right">出工人數</th>
                                    <th className="border border-slate-300 p-2 text-right">施工時數</th>
                                  </>
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {safeParseJSON(viewingRecord.data.work_items, []).map((w: any, i: number) => {
                                const targetStr =
                                  getTargetQuantityForItem(
                                    w.category || viewingRecord.data.work_category,
                                    w.name,
                                    viewingRecord.data.project_id,
                                    viewingRecord.data.dispatch_order_id
                                  ) ||
                                  w.target_quantity ||
                                  '';
                                const rawTargetN = parseFloat(String(targetStr).replace(/[,%]/g, ''));
                                const isPctMode = String(targetStr).includes('%') || Number.isNaN(rawTargetN) || rawTargetN <= 0;
                                const effectiveTargetN = isPctMode ? 100 : rawTargetN;
                                const todayN = parseFloat(String(w.progress || '').replace(/[,%]/g, ''));
                                const isViewMfg =
                                  isManufacturing || viewingRecord.data.module_type === 'MANUFACTURING';
                                const rowStage = isViewMfg ? (w.stage || '一次加工') : undefined;
                                const stageMeta = rowStage
                                  ? MANUFACTURING_STAGES.find(s => s.key === rowStage)
                                  : null;
                                const pastN = getPastAccumulatedQty(
                                  w.name,
                                  viewingRecord.data.project_id,
                                  viewingRecord.data.dispatch_order_id || '',
                                  viewingRecord.data.id,
                                  viewingRecord.data.report_date,
                                  rowStage,
                                  isViewMfg
                                    ? undefined
                                    : w.category || String(viewingRecord.data.work_category || '').split('、')[0].trim()
                                );
                                const accN = Math.round(((Number.isNaN(todayN) ? 0 : todayN) + pastN) * 100) / 100;
                                const pct = `${Math.min(100, Math.round((accN / effectiveTargetN) * 1000) / 10)}%`;
                                const suffix = isPctMode ? '%' : '';

                                return (
                                  <tr key={i}>
                                    <td className="border border-slate-300 p-2">
                                      {w.category ? <span className="font-bold text-indigo-700 mr-1.5">[{w.category}]</span> : null}
                                      <span>{normalizeItemKey(w.name)}</span>
                                      {rowStage && (
                                        <span className="ml-2 px-2 py-0.5 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-md text-xs font-extrabold">
                                          {stageMeta ? stageMeta.label : rowStage}
                                        </span>
                                      )}
                                    </td>
                                    <td className="border border-slate-300 p-2 text-right font-mono">
                                      {isPctMode ? '100%' : effectiveTargetN}
                                    </td>
                                    <td className="border border-slate-300 p-2 text-right font-mono font-bold text-indigo-700">
                                      {w.progress ? `${w.progress}${suffix}` : '-'}
                                    </td>
                                    <td className="border border-slate-300 p-2 text-right font-mono font-bold">
                                      {accN}{suffix}
                                    </td>
                                    <td className="border border-slate-300 p-2 text-right font-mono font-extrabold text-emerald-700">
                                      {pct}
                                    </td>
                                    {!isViewingOutsourced && (
                                      <>
                                        <td className="border border-slate-300 p-2 text-right">{w.worker_count || 0}</td>
                                        <td className="border border-slate-300 p-2 text-right">{w.work_hours || 0}</td>
                                      </>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                            {!isViewingOutsourced && (
                              <tfoot>
                                <tr className="bg-indigo-50 font-bold">
                                  <td colSpan={5} className="border border-slate-300 p-2 text-right">總計：</td>
                                  <td className="border border-slate-300 p-2 text-right text-indigo-700">{safeParseJSON(viewingRecord.data.work_items, []).reduce((acc: number, w: any) => acc + (Number(w.worker_count) || 0), 0)} 人</td>
                                  <td className="border border-slate-300 p-2 text-right text-indigo-700">{safeParseJSON(viewingRecord.data.work_items, []).reduce((acc: number, w: any) => acc + (Number(w.work_hours) || 0), 0)} 小時</td>
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        </div>
                      </div>
                    );
                  })()}

                  {safeParseJSON(viewingRecord.data.work_items, []).some((w: any) => w.inspection) && (
                    <div className="mt-8">
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-indigo-600 pl-3">自主檢查紀錄</h3>
                      <div className="space-y-4">
                        {safeParseJSON(viewingRecord.data.work_items, []).filter((w: any) => w.inspection).map((w: any, i: number) => (
                          <div key={i} className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                            <h4 className="font-bold text-lg text-slate-800 mb-3 pb-2 border-b border-slate-200">{w.name} - 自主檢查表</h4>
                            
                            {Object.keys(w.inspection.fields || {}).length > 0 && (
                              <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                                {Object.entries(w.inspection.fields).map(([k, v], idx) => (
                                  <div key={idx}><span className="font-bold text-slate-600">{k}:</span> {v as string}</div>
                                ))}
                              </div>
                            )}

                            {w.inspection.checks && w.inspection.checks.length > 0 && (
                              <div className="mb-4">
                                <h5 className="font-bold text-slate-700 text-sm mb-2">檢查項目</h5>
                                <div className="space-y-2">
                                  {w.inspection.checks.map((checked: boolean, cIdx: number) => (
                                    <div key={cIdx} className="flex items-start gap-2 text-sm">
                                      {checked ? <CheckSquare size={18} className="text-indigo-600 shrink-0"/> : <div className="w-[18px] h-[18px] border-2 border-slate-300 rounded shrink-0"></div>}
                                      <span>{INSPECTION_TEMPLATES[w.name]?.checks[cIdx] || `項目 ${cIdx + 1}`}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            
                            <div className="flex gap-4 text-sm mt-4 pt-4 border-t border-slate-200">
                              <div><span className="font-bold text-slate-600">檢查結果:</span> <span className={`font-bold ${w.inspection.result === '檢查合格' ? 'text-green-600' : 'text-orange-600'}`}>{w.inspection.result}</span></div>
                              {w.inspection.note && <div><span className="font-bold text-slate-600">備註:</span> {w.inspection.note}</div>}
                            </div>
                            {typeof w.inspection.photo === 'string' && (
                              <div className="mt-4 pt-4 border-t border-slate-200">
                                <h5 className="font-bold text-slate-700 text-sm mb-2">{INSPECTION_TEMPLATES[w.name]?.photoLabel || '檢查照片'}</h5>
                                <div
                                  onClick={() => openImageViewer([w.inspection.photo], 0, INSPECTION_TEMPLATES[w.name]?.photoLabel || '檢查照片')}
                                  title="點擊檢視原圖與放大縮小"
                                  className="group relative inline-block overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                                >
                                  <img src={`${w.inspection.photo}`} alt="檢查照片" className="w-48 h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                    <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                                      <ZoomIn size={14} /> 檢視原圖
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div>
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-teal-600 pl-3">圖說確認</h3>
                      <div className="bg-teal-50 border border-teal-200 p-4 rounded-xl space-y-2 text-teal-900">
                        <div><strong>核准圖號：</strong> {viewingRecord.data.drawing_number}</div>
                        <div><strong>最新版次：</strong> {viewingRecord.data.drawing_revision}</div>
                        <div><strong>施工位置：</strong> {viewingRecord.data.construction_location}</div>
                        <div><strong>核對結果：</strong> <span className="font-bold">{viewingRecord.data.drawing_check_result}</span></div>
                        <div className="mt-2 pt-2 border-t border-teal-200/50 flex items-center gap-2 text-sm">
                          {viewingRecord.data.drawing_check_confirmed ? <CheckSquare size={16}/> : <div className="w-4 h-4 border border-slate-400"></div>}
                          我已核對核准圖號、最新版次、尺寸、高程及施工位置，確認結果如上。
                        </div>
                      </div>
                    </div>
                    <div>
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-orange-600 pl-3">工安確認</h3>
                      <div className="bg-orange-50 border border-orange-200 p-4 rounded-xl space-y-3 text-orange-900">
                        <div className="flex items-start gap-2">
                          {viewingRecord.data.safety_check_1 ? <CheckSquare size={20} className="shrink-0 text-orange-600"/> : <div className="w-5 h-5 shrink-0 border border-slate-400"></div>}
                          <span>已落實勤前教育、危害告知與工具箱會議</span>
                        </div>
                        <div className="flex items-start gap-2">
                          {viewingRecord.data.safety_check_2 ? <CheckSquare size={20} className="shrink-0 text-orange-600"/> : <div className="w-5 h-5 shrink-0 border border-slate-400"></div>}
                          <span>人員已確實配戴個人防護具 (安全帽、反光背心等)</span>
                        </div>
                        <div className="flex items-start gap-2">
                          {viewingRecord.data.safety_check_3 ? <CheckSquare size={20} className="shrink-0 text-orange-600"/> : <div className="w-5 h-5 shrink-0 border border-slate-400"></div>}
                          <span>施工環境安全檢查無虞，動線及防護設施已就位</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {viewingRecord.data.photos && (
                    <div>
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-indigo-600 pl-3 flex items-center gap-2">
                        <span>施工照片</span>
                        <span className="text-xs font-normal text-slate-500">(點擊圖片可檢視原圖與放大縮小)</span>
                      </h3>

                      {Array.isArray(safeParseJSON(viewingRecord.data.photos, {})?.byCategory) &&
                      safeParseJSON(viewingRecord.data.photos, {}).byCategory.length > 0 ? (
                        <div className="space-y-6 mb-4">
                          {safeParseJSON(viewingRecord.data.photos, {}).byCategory.map((cb: any, cbIdx: number) => {
                            const catTitle = String(cb.category || '').endsWith('工程') ? cb.category : `${cb.category}工程`;
                            return (
                              <div key={cbIdx} className="p-4 rounded-xl border border-teal-200 bg-teal-50/20 space-y-4">
                                <h4 className="font-bold text-teal-800 text-base border-b border-teal-200 pb-2">
                                  工程區塊 {cbIdx + 1}：【{catTitle}】施工照片
                                </h4>
                                {cb.close?.length > 0 && (
                                  <div>
                                    <h5 className="font-bold text-slate-600 text-sm mb-2">【{catTitle}】近照</h5>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                      {cb.close.map((p: string, i: number, arr: string[]) => (
                                        <div
                                          key={i}
                                          onClick={() => openImageViewer(arr, i, `【${catTitle}】施工照片 — 近照`)}
                                          className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                                        >
                                          <img src={`${p}`} alt="近照" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {cb.mid?.length > 0 && (
                                  <div>
                                    <h5 className="font-bold text-slate-600 text-sm mb-2">【{catTitle}】中距離照</h5>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                      {cb.mid.map((p: string, i: number, arr: string[]) => (
                                        <div
                                          key={i}
                                          onClick={() => openImageViewer(arr, i, `【${catTitle}】施工照片 — 中距離照`)}
                                          className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                                        >
                                          <img src={`${p}`} alt="中距離照" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {cb.far?.length > 0 && (
                                  <div>
                                    <h5 className="font-bold text-slate-600 text-sm mb-2">【{catTitle}】遠距照</h5>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                      {cb.far.map((p: string, i: number, arr: string[]) => (
                                        <div
                                          key={i}
                                          onClick={() => openImageViewer(arr, i, `【${catTitle}】施工照片 — 遠距照`)}
                                          className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                                        >
                                          <img src={`${p}`} alt="遠距照" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <>
                          {safeParseJSON(viewingRecord.data.photos, {}).close?.length > 0 && (
                            <div className="mb-4">
                              <h4 className="font-bold text-slate-600 mb-2">近照</h4>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {safeParseJSON(viewingRecord.data.photos, {}).close.map((p: string, i: number, arr: string[]) => (
                                  <div
                                    key={i}
                                    onClick={() => openImageViewer(arr, i, '施工照片 — 近照')}
                                    title="點擊檢視原圖與放大縮小"
                                    className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                                  >
                                    <img src={`${p}`} alt="近照" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                      <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                                        <ZoomIn size={14} /> 檢視原圖
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {safeParseJSON(viewingRecord.data.photos, {}).mid?.length > 0 && (
                            <div className="mb-4">
                              <h4 className="font-bold text-slate-600 mb-2">中距離照</h4>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {safeParseJSON(viewingRecord.data.photos, {}).mid.map((p: string, i: number, arr: string[]) => (
                                  <div
                                    key={i}
                                    onClick={() => openImageViewer(arr, i, '施工照片 — 中距離照')}
                                    title="點擊檢視原圖與放大縮小"
                                    className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                                  >
                                    <img src={`${p}`} alt="中距離照" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                      <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                                        <ZoomIn size={14} /> 檢視原圖
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {safeParseJSON(viewingRecord.data.photos, {}).far?.length > 0 && (
                            <div className="mb-4">
                              <h4 className="font-bold text-slate-600 mb-2">遠距照</h4>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {safeParseJSON(viewingRecord.data.photos, {}).far.map((p: string, i: number, arr: string[]) => (
                                  <div
                                    key={i}
                                    onClick={() => openImageViewer(arr, i, '施工照片 — 遠距照')}
                                    title="點擊檢視原圖與放大縮小"
                                    className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                                  >
                                    <img src={`${p}`} alt="遠距照" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                      <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                                        <ZoomIn size={14} /> 檢視原圖
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                      {safeParseJSON(viewingRecord.data.photos, {}).other?.length > 0 && (
                        <div className="mb-4">
                          <h4 className="font-bold text-slate-600 mb-2">其他照片補充</h4>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {safeParseJSON(viewingRecord.data.photos, {}).other.map((p: string, i: number, arr: string[]) => (
                              <div
                                key={i}
                                onClick={() => openImageViewer(arr, i, '施工照片 — 其他照片補充')}
                                title="點擊檢視原圖與放大縮小"
                                className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                              >
                                <img src={`${p}`} alt="其他照片補充" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                  <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                                    <ZoomIn size={14} /> 檢視原圖
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {Array.isArray(safeParseJSON(viewingRecord.data.photos, [])) && safeParseJSON(viewingRecord.data.photos, []).length > 0 && (
                        <div className="mb-4">
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {safeParseJSON(viewingRecord.data.photos, []).map((p: string, i: number, arr: string[]) => (
                              <div
                                key={i}
                                onClick={() => openImageViewer(arr, i, '施工照片')}
                                title="點擊檢視原圖與放大縮小"
                                className="group relative overflow-hidden rounded-xl border shadow-sm cursor-zoom-in"
                              >
                                <img src={`${p}`} alt="施工照片" className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-200" />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                  <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/70 text-white text-xs px-2.5 py-1 rounded-full flex items-center gap-1">
                                    <ZoomIn size={14} /> 檢視原圖
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {viewingRecord.data.tomorrow_plan && (
                    <div>
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-indigo-600 pl-3">明日工作規劃</h3>
                      <p className="whitespace-pre-wrap leading-relaxed text-lg bg-indigo-50/50 p-4 rounded-xl border border-indigo-100">{viewingRecord.data.tomorrow_plan}</p>
                    </div>
                  )}

                  {viewingRecord.data.additional_notes && (
                    <div>
                      <h3 className="text-xl font-bold mb-3 border-l-4 border-slate-600 pl-3">補充說明</h3>
                      <p className="whitespace-pre-wrap leading-relaxed text-lg bg-slate-50 p-4 rounded-xl border border-slate-200">{viewingRecord.data.additional_notes}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 原圖檢視與放大縮小 Lightbox Modal */}
      {lightbox.isOpen && lightbox.images.length > 0 && (
        <div
          className="fixed inset-0 z-[300] bg-black/90 backdrop-blur-sm flex flex-col select-none no-print"
          onMouseUp={() => setIsDraggingImg(false)}
          onMouseLeave={() => setIsDraggingImg(false)}
        >
          {/* 頂部控制列 */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900/80 border-b border-white/10 text-white shrink-0 z-10">
            <div className="flex items-center gap-3">
              <span className="font-bold text-sm md:text-base">{lightbox.title}</span>
              {lightbox.images.length > 1 && (
                <span className="text-xs bg-white/15 px-2.5 py-0.5 rounded-full font-mono">
                  {lightbox.currentIndex + 1} / {lightbox.images.length}
                </span>
              )}
              <span className="hidden sm:inline text-xs text-slate-400">
                (支援滾輪縮放、雙擊放大、按住拖曳移動圖片)
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() =>
                  setLightbox(prev => ({
                    ...prev,
                    scale: Math.max(0.25, Math.round((prev.scale - 0.25) * 100) / 100),
                  }))
                }
                title="縮小 (-25%)"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <ZoomOut size={18} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightbox(prev => ({
                    ...prev,
                    scale: 1,
                    rotation: 0,
                    offset: { x: 0, y: 0 },
                  }))
                }
                title="重置比例 (100%)"
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono font-bold text-white transition-colors cursor-pointer min-w-[58px] text-center"
              >
                {Math.round(lightbox.scale * 100)}%
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightbox(prev => ({
                    ...prev,
                    scale: Math.min(5, Math.round((prev.scale + 0.25) * 100) / 100),
                  }))
                }
                title="放大 (+25%)"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <ZoomIn size={18} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightbox(prev => ({
                    ...prev,
                    rotation: (prev.rotation + 90) % 360,
                  }))
                }
                title="旋轉 90°"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <RotateCw size={18} />
              </button>
              <a
                href={lightbox.images[lightbox.currentIndex]}
                target="_blank"
                rel="noopener noreferrer"
                download
                title="開啟 / 下載原圖"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <Download size={18} />
              </a>
              <button
                type="button"
                onClick={() => setLightbox(prev => ({ ...prev, isOpen: false }))}
                title="關閉 (Esc)"
                className="p-2 rounded-lg bg-red-500/80 hover:bg-red-500 text-white transition-colors cursor-pointer ml-1"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* 圖片主檢視區 */}
          <div
            className={`relative flex-1 overflow-hidden flex items-center justify-center ${
              isDraggingImg ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            onWheel={e => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.2 : -0.2;
              setLightbox(prev => ({
                ...prev,
                scale: Math.min(5, Math.max(0.25, Math.round((prev.scale + delta) * 100) / 100)),
              }));
            }}
            onMouseDown={e => {
              if (e.button !== 0) return;
              setIsDraggingImg(true);
              dragStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                ox: lightbox.offset.x,
                oy: lightbox.offset.y,
              };
            }}
            onMouseMove={e => {
              if (!isDraggingImg) return;
              const dx = e.clientX - dragStartRef.current.x;
              const dy = e.clientY - dragStartRef.current.y;
              setLightbox(prev => ({
                ...prev,
                offset: {
                  x: dragStartRef.current.ox + dx,
                  y: dragStartRef.current.oy + dy,
                },
              }));
            }}
            onDoubleClick={() => {
              setLightbox(prev => ({
                ...prev,
                scale: prev.scale > 1 ? 1 : 2,
                offset: { x: 0, y: 0 },
              }));
            }}
          >
            {lightbox.images.length > 1 && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setLightbox(prev => ({
                    ...prev,
                    currentIndex: (prev.currentIndex - 1 + prev.images.length) % prev.images.length,
                    scale: 1,
                    rotation: 0,
                    offset: { x: 0, y: 0 },
                  }));
                }}
                title="上一張"
                className="absolute left-4 z-20 p-3 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 shadow-lg transition-colors cursor-pointer"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            <img
              src={lightbox.images[lightbox.currentIndex]}
              alt="原圖預覽"
              draggable={false}
              style={{
                transform: `translate(${lightbox.offset.x}px, ${lightbox.offset.y}px) scale(${lightbox.scale}) rotate(${lightbox.rotation}deg)`,
                transition: isDraggingImg ? 'none' : 'transform 0.15s ease-out',
              }}
              className="max-w-[92vw] max-h-[82vh] object-contain pointer-events-none select-none shadow-2xl"
            />

            {lightbox.images.length > 1 && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setLightbox(prev => ({
                    ...prev,
                    currentIndex: (prev.currentIndex + 1) % prev.images.length,
                    scale: 1,
                    rotation: 0,
                    offset: { x: 0, y: 0 },
                  }));
                }}
                title="下一張"
                className="absolute right-4 z-20 p-3 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 shadow-lg transition-colors cursor-pointer"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>

          {/* 底部縮圖導覽列 */}
          {lightbox.images.length > 1 && (
            <div className="flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900/80 border-t border-white/10 overflow-x-auto shrink-0 z-10">
              {lightbox.images.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    setLightbox(prev => ({
                      ...prev,
                      currentIndex: idx,
                      scale: 1,
                      rotation: 0,
                      offset: { x: 0, y: 0 },
                    }))
                  }
                  className={`w-14 h-14 rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                    idx === lightbox.currentIndex
                      ? 'border-indigo-400 scale-105 shadow-md'
                      : 'border-transparent opacity-60 hover:opacity-100'
                  }`}
                >
                  <img src={imgUrl} alt={`縮圖 ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Onsite;
