import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { usePermission } from '../utils/permissions';
import {
  SOLAR_PRODUCTS,
  TOP_SOLAR_PRODUCT_GROUPS,
  type SolarProductSpec,
} from './SolarModuleSim';
import type { ProductTypeId } from '../components/SolarSite3DView';
import EngineeringDiscipline3DModal, {
  ENGINEERING_DISCIPLINES,
  type EngineeringDisciplineId,
} from '../components/EngineeringDiscipline3DModal';
import KnowledgeBase3DPanel, { SCENE_3D_PRESET_OPTIONS } from '../components/KnowledgeBase3DPanel';
import {
  Download,
  FolderOpen,
  Search,
  Box,
  Eye,
  X,
  Upload,
  Trash2,
  Layers,
  Plus,
  Edit3,
  List,
  LayoutGrid,
  PanelRightOpen,
  PanelRightClose,
  RotateCcw,
  FileArchive,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Folder,
  FileText,
  FileSpreadsheet,
  Check,
} from 'lucide-react';

export type IndependentCategoryId = ProductTypeId | EngineeringDisciplineId;

interface KnowledgeTemplatePack {
  id: string;
  categoryId: IndependentCategoryId;
  name: string;
  shortName: string;
  version?: string;
  capacityKw?: string;
  structureType?: string;
  summary: string;
  scene3DPreset?: string;
  isBuiltIn: boolean;
  hasOverride?: boolean;
  createdAt: string;
  updatedAt?: string;
}

interface KnowledgeFileItem {
  id: string;
  name: string;
  relativePath: string;
  folderKey: string;
  subFolder: string;
  sizeBytes: number;
  updatedAt: string;
  ext: string;
  typeCategory: string;
  previewable: boolean;
  categoryId: IndependentCategoryId;
  parentProductId?: IndependentCategoryId;
  templateId?: string;
  templateName?: string;
  isCustomUpload?: boolean;
  note?: string;
}

interface KnowledgeFolder {
  key: string;
  title: string;
  subtitle: string;
  badge: string;
  order: number;
  checkPoint: string;
  files: KnowledgeFileItem[];
}

const STAGE_KEYS = [
  '0.設計規範',
  '1.收方與模配',
  '2.簽證圖',
  '3.拆料圖',
  '4.機電相關圖',
  '5.其他補充資料',
] as const;

const FORMAT_FILTERS = ['PDF', 'DWG', 'XLSX', 'DOCX', 'PNG', 'JPG', 'MD'] as const;

const isDisciplineCategory = (id: IndependentCategoryId): id is EngineeringDisciplineId =>
  id === 'CIVIL' || id === 'STEEL' || id === 'MEP';

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
};

const formatDateShort = (iso?: string): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
};

// 萃取純案場名稱（過濾括號說明、kWp 容量與案號前綴，供左側第二階案場列表乾淨顯示）
const formatPureSiteName = (raw?: string): string => {
  if (!raw) return '未命名案場';
  const cleaned = raw
    .replace(/^[A-Z]\d+[A-Z0-9]*[-_]/i, '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\b[\d,.]+\s*kWp?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || raw.trim();
};

const getExtVisual = (ext: string): { bg: string; badge: string; label: string } => {
  switch (ext.toUpperCase()) {
    case 'PDF':
      return { bg: 'from-rose-500 to-red-600', badge: 'bg-rose-50 text-rose-700 border-rose-200', label: 'PDF' };
    case 'DWG':
      return { bg: 'from-violet-500 to-purple-700', badge: 'bg-purple-50 text-purple-700 border-purple-200', label: 'DWG' };
    case 'XLSX':
    case 'CSV':
      return { bg: 'from-emerald-500 to-teal-600', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: ext.toUpperCase() };
    case 'DOCX':
      return { bg: 'from-blue-500 to-indigo-600', badge: 'bg-blue-50 text-blue-700 border-blue-200', label: 'DOCX' };
    case 'PNG':
    case 'JPG':
    case 'JPEG':
      return { bg: 'from-sky-500 to-cyan-600', badge: 'bg-sky-50 text-sky-700 border-sky-200', label: ext.toUpperCase() };
    case 'MD':
      return { bg: 'from-slate-600 to-slate-800', badge: 'bg-slate-100 text-slate-700 border-slate-200', label: 'MD' };
    default:
      return { bg: 'from-amber-500 to-orange-600', badge: 'bg-amber-50 text-amber-800 border-amber-200', label: ext.toUpperCase() || 'FILE' };
  }
};

const DesignKnowledgeBase: React.FC = () => {
  const { token } = useAuthStore();
  const perm = usePermission('simulators');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<KnowledgeTemplatePack[]>([]);
  const [folders, setFolders] = useState<KnowledgeFolder[]>([]);
  const [allFiles, setAllFiles] = useState<KnowledgeFileItem[]>([]);

  // 導覽狀態：activeProductId 永遠為六大產品之一；selectedDisciplineId 為 null（看 0~5 階段）或 CIVIL/STEEL/MEP
  const initialParam = (searchParams.get('product') as IndependentCategoryId) || 'sport_court';
  const [activeProductId, setActiveProductId] = useState<ProductTypeId>(
    SOLAR_PRODUCTS.some(p => p.id === initialParam) ? (initialParam as ProductTypeId) : 'sport_court'
  );
  const [selectedDisciplineId, setSelectedDisciplineId] = useState<EngineeringDisciplineId | null>(
    isDisciplineCategory(initialParam) ? initialParam : null
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    searchParams.get('template') || 'ALL'
  );
  const [selectedFolderKey, setSelectedFolderKey] = useState<string>(
    searchParams.get('stage') || 'ALL'
  );

  // 高效檔案庫工具列狀態
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedExts, setSelectedExts] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'size'>('updated');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | '3d'>('list');
  const [is3DDrawerOpen, setIs3DDrawerOpen] = useState(false);
  const [exportingZipKey, setExportingZipKey] = useState<string | null>(null);
  const [exportingInventoryExcel, setExportingInventoryExcel] = useState(false);
  const [collapsedProductGroups, setCollapsedProductGroups] = useState<Record<string, boolean>>({});
  const [collapsedStages, setCollapsedStages] = useState<Record<string, boolean>>({});
  const [isTplMenuOpen, setIsTplMenuOpen] = useState(false);
  const [tplMenuSearch, setTplMenuSearch] = useState('');
  const tplMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isTplMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (tplMenuRef.current && !tplMenuRef.current.contains(e.target as Node)) {
        setIsTplMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsTplMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isTplMenuOpen]);

  // 三大工程項目 3D 詳圖 Modal
  const [discipline3DModalTarget, setDiscipline3DModalTarget] = useState<EngineeringDisciplineId | null>(null);

  // 線上預覽 Modal
  const [previewFile, setPreviewFile] = useState<KnowledgeFileItem | null>(null);

  // 新增 / 編輯母版 Modal
  const [templateModalMode, setTemplateModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editingTemplateIsBuiltIn, setEditingTemplateIsBuiltIn] = useState(false);
  const [editingTemplateHasOverride, setEditingTemplateHasOverride] = useState(false);
  const [tplForm, setTplForm] = useState({
    name: '',
    shortName: '',
    version: 'v1.0',
    capacityKw: '',
    structureType: '',
    summary: '',
    scene3DPreset: '',
  });
  const [savingTpl, setSavingTpl] = useState(false);

  // 編輯檔案屬性 Modal
  const [editingFile, setEditingFile] = useState<KnowledgeFileItem | null>(null);
  const [fileForm, setFileForm] = useState({
    note: '',
    folderKey: '1.收方與模配',
    subFolder: '',
    templateId: '',
  });
  const [savingFileMeta, setSavingFileMeta] = useState(false);

  // 上傳圖檔 / 整包範例包 Modal
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadMethod, setUploadMethod] = useState<'single_folder' | 'template_pack'>('single_folder');
  const [uploadTargetIsDiscipline, setUploadTargetIsDiscipline] = useState(false);
  const [uploadDisciplineId, setUploadDisciplineId] = useState<EngineeringDisciplineId>('CIVIL');
  const [uploadTemplateMode, setUploadTemplateMode] = useState<'existing' | 'create_new'>('existing');
  const [uploadTemplateId, setUploadTemplateId] = useState<string>('');
  const [uploadNewTplName, setUploadNewTplName] = useState('');
  const [uploadFolderKey, setUploadFolderKey] = useState<string>('1.收方與模配');
  const [uploadSubFolder, setUploadSubFolder] = useState('');
  const [uploadNote, setUploadNote] = useState('');
  const [uploadFileList, setUploadFileList] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  const fetchKb = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/knowledge-base', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setTemplates(res.data.templates || []);
      setFolders(res.data.folders || []);
      setAllFiles(res.data.allFiles || []);
    } catch (err) {
      console.error('Failed to load design knowledge base:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) fetchKb();
  }, [token]);

  const activeProductSpec: SolarProductSpec = useMemo(
    () => SOLAR_PRODUCTS.find(p => p.id === activeProductId) || SOLAR_PRODUCTS[0],
    [activeProductId]
  );

  const productTemplates = useMemo(
    () => templates.filter(t => t.categoryId === activeProductId),
    [templates, activeProductId]
  );

  const activeTemplateObj = useMemo(() => {
    if (selectedDisciplineId || selectedTemplateId === 'ALL') return null;
    return productTemplates.find(t => t.id === selectedTemplateId) || null;
  }, [productTemplates, selectedTemplateId, selectedDisciplineId]);

  // 用於 3D 畫布預設：若選「全部模板」，預設展示該產品第一個有 3D 預設的母版
  const effective3DTemplate = useMemo(() => {
    if (activeTemplateObj) return activeTemplateObj;
    return productTemplates.find(t => t.scene3DPreset) || productTemplates[0] || null;
  }, [activeTemplateObj, productTemplates]);

  useEffect(() => {
    if (
      templates.length > 0 &&
      selectedTemplateId !== 'ALL' &&
      !productTemplates.some(t => t.id === selectedTemplateId)
    ) {
      setSelectedTemplateId('ALL');
    }
  }, [activeProductId, templates, productTemplates, selectedTemplateId]);

  // 各產品母版總數（左側第一階顯示模板總數）
  const productTemplateCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    SOLAR_PRODUCTS.forEach(p => (counts[p.id] = 0));
    templates.forEach(t => {
      if (counts[t.categoryId] !== undefined) counts[t.categoryId]++;
    });
    return counts;
  }, [templates]);

  // 當前產品下土木/鋼構/機電檔案數
  const disciplineCounts = useMemo(() => {
    const counts: Record<EngineeringDisciplineId, number> = { CIVIL: 0, STEEL: 0, MEP: 0 };
    allFiles.forEach(f => {
      if (
        (f.categoryId === 'CIVIL' || f.categoryId === 'STEEL' || f.categoryId === 'MEP') &&
        (f.parentProductId || 'sport_court') === activeProductId
      ) {
        counts[f.categoryId]++;
      }
    });
    return counts;
  }, [allFiles, activeProductId]);

  // 全系統各母版檔案數（供左側樹狀案場列表與右側膠囊同步顯示）
  const templateFileCounts = useMemo(() => {
    const map: Record<string, number> = {};
    allFiles.forEach(f => {
      if (f.templateId) {
        map[f.templateId] = (map[f.templateId] || 0) + 1;
      }
    });
    return map;
  }, [allFiles]);

  // 當前範圍（產品 + 模板/工項）未經階段篩選前的檔案集合（用來計算側欄 0~5 各階段數字）
  const scopeBaseFiles = useMemo(() => {
    if (selectedDisciplineId) {
      return allFiles.filter(
        f => f.categoryId === selectedDisciplineId && (f.parentProductId || 'sport_court') === activeProductId
      );
    }
    const prodFiles = allFiles.filter(f => f.categoryId === activeProductId);
    if (selectedTemplateId === 'ALL') return prodFiles;
    return prodFiles.filter(f => f.templateId === selectedTemplateId);
  }, [allFiles, activeProductId, selectedDisciplineId, selectedTemplateId]);

  const stageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    STAGE_KEYS.forEach(k => (map[k] = 0));
    scopeBaseFiles.forEach(f => {
      if (map[f.folderKey] !== undefined) map[f.folderKey]++;
    });
    return map;
  }, [scopeBaseFiles]);

  // 過濾 + 排序後的最終清單
  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scopeBaseFiles.filter(f => {
      if (!selectedDisciplineId && selectedFolderKey !== 'ALL' && f.folderKey !== selectedFolderKey) {
        return false;
      }
      if (selectedExts.length > 0) {
        const up = f.ext.toUpperCase();
        const normalizedExt = up === 'JPEG' ? 'JPG' : up;
        if (!selectedExts.includes(normalizedExt)) return false;
      }
      if (q) {
        return (
          f.name.toLowerCase().includes(q) ||
          (f.note || '').toLowerCase().includes(q) ||
          (f.templateName || '').toLowerCase().includes(q) ||
          f.folderKey.toLowerCase().includes(q) ||
          (f.subFolder || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'zh-Hant');
      if (sortBy === 'size') return (b.sizeBytes || 0) - (a.sizeBytes || 0);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [scopeBaseFiles, selectedDisciplineId, selectedFolderKey, selectedExts, searchQuery, sortBy]);

  const toggleExtFilter = (ext: string) => {
    setSelectedExts(prev => (prev.includes(ext) ? prev.filter(e => e !== ext) : [...prev, ext]));
  };

  // 下載單檔
  const handleDownloadFile = (file: KnowledgeFileItem) => {
    const url = `/api/knowledge-base/file?path=${encodeURIComponent(file.relativePath)}&download=1`;
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', file.name);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  // 共用 Blob 下載請求（遇 502/503/網路瞬斷自動重試，並正確解析 Blob 錯誤 JSON）
  const requestBlobWithRetry = async (url: string, params?: Record<string, any>) => {
    let lastErr: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await axios.get(url, {
          ...(params ? { params } : {}),
          responseType: 'blob',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (err: any) {
        lastErr = err;
        const status = err?.response?.status;
        if ((!status || status === 502 || status === 503 || status === 504) && attempt < 2) {
          await new Promise(r => setTimeout(r, 900 * (attempt + 1)));
          continue;
        }
        break;
      }
    }
    throw lastErr;
  };

  const extractBlobErrorMessage = async (err: any, fallback: string): Promise<string> => {
    try {
      const data = err?.response?.data;
      if (data instanceof Blob) {
        const text = await data.text();
        try {
          const parsed = JSON.parse(text);
          if (parsed?.error) return String(parsed.error);
        } catch {
          if (text && text.length < 200 && !text.startsWith('<')) return text;
        }
      } else if (data?.error) {
        return String(data.error);
      }
    } catch {
      // ignore
    }
    if (err?.response?.status === 502 || err?.response?.status === 503) {
      return `${fallback}（後端服務重啟中，請稍候 1 秒再試）`;
    }
    return fallback;
  };

  // 匯出全設計知識庫「各模板檔案狀態與缺件盤點總表 (.xlsx)」
  const handleExportInventoryExcel = async () => {
    setExportingInventoryExcel(true);
    try {
      const res = await requestBlobWithRetry('/api/knowledge-base/export-inventory-excel');
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const blobUrl = URL.createObjectURL(blob);
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `元融設計知識庫_模板檔案狀態盤點總表_${stamp}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err: any) {
      alert(await extractBlobErrorMessage(err, '匯出盤點總表 Excel 失敗'));
    } finally {
      setExportingInventoryExcel(false);
    }
  };

  // 打包下載模板 ZIP
  const handleExportZip = async (tplId: string, label: string) => {
    const key = `${activeProductId}:${tplId}`;
    setExportingZipKey(key);
    try {
      const res = await requestBlobWithRetry('/api/knowledge-base/export-zip', {
        category: activeProductId,
        templateId: tplId,
      });
      const blob = new Blob([res.data], { type: 'application/zip' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `${label.replace(/[\\/:"*?<>|]/g, '_')}.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err: any) {
      alert(await extractBlobErrorMessage(err, '打包下載失敗'));
    } finally {
      setExportingZipKey(null);
    }
  };

  // 開啟「新增母版」
  const openCreateTemplateModal = () => {
    setTemplateModalMode('create');
    setEditingTemplateId(null);
    setEditingTemplateIsBuiltIn(false);
    setEditingTemplateHasOverride(false);
    setTplForm({
      name: '',
      shortName: '',
      version: 'v1.0',
      capacityKw: '',
      structureType: '',
      summary: '',
      scene3DPreset: '',
    });
  };

  // 開啟「編輯母版」（內建與自訂皆可編輯）
  const openEditTemplateModal = (tpl: KnowledgeTemplatePack) => {
    setTemplateModalMode('edit');
    setEditingTemplateId(tpl.id);
    setEditingTemplateIsBuiltIn(Boolean(tpl.isBuiltIn));
    setEditingTemplateHasOverride(Boolean(tpl.hasOverride));
    setTplForm({
      name: tpl.name || '',
      shortName: tpl.shortName || tpl.name || '',
      version: tpl.version || 'v1.0',
      capacityKw: tpl.capacityKw || '',
      structureType: tpl.structureType || '',
      summary: tpl.summary || '',
      scene3DPreset: tpl.scene3DPreset || '',
    });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplForm.name.trim()) return alert('請輸入母版名稱');
    setSavingTpl(true);
    try {
      if (templateModalMode === 'create') {
        const res = await axios.post(
          '/api/knowledge-base/templates',
          {
            categoryId: activeProductId,
            name: tplForm.name.trim(),
            shortName: tplForm.shortName.trim() || tplForm.name.trim(),
            capacityKw: tplForm.capacityKw.trim(),
            structureType: tplForm.structureType.trim(),
            summary: tplForm.summary.trim(),
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const createdId = res.data?.template?.id;
        // 同步寫入 version / scene3DPreset（若有設定）
        if (createdId && (tplForm.version !== 'v1.0' || tplForm.scene3DPreset)) {
          await axios.put(
            `/api/knowledge-base/templates/${encodeURIComponent(createdId)}`,
            {
              ...tplForm,
              shortName: tplForm.shortName.trim() || tplForm.name.trim(),
            },
            { headers: { Authorization: `Bearer ${token}` } }
          );
        }
        await fetchKb();
        if (createdId) {
          setSelectedDisciplineId(null);
          setSelectedTemplateId(createdId);
        }
      } else if (templateModalMode === 'edit' && editingTemplateId) {
        await axios.put(
          `/api/knowledge-base/templates/${encodeURIComponent(editingTemplateId)}`,
          {
            name: tplForm.name.trim(),
            shortName: tplForm.shortName.trim() || tplForm.name.trim(),
            version: tplForm.version.trim() || 'v1.0',
            capacityKw: tplForm.capacityKw.trim(),
            structureType: tplForm.structureType.trim(),
            summary: tplForm.summary.trim(),
            scene3DPreset: tplForm.scene3DPreset,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        await fetchKb();
      }
      setTemplateModalMode(null);
    } catch (err: any) {
      alert(err?.response?.data?.error || '儲存母版失敗');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleResetBuiltInTemplate = async () => {
    if (!editingTemplateId) return;
    if (!confirm('確定要將此內建母版還原為系統預設值嗎？')) return;
    setSavingTpl(true);
    try {
      await axios.put(
        `/api/knowledge-base/templates/${encodeURIComponent(editingTemplateId)}`,
        { resetToDefault: true },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      await fetchKb();
      setTemplateModalMode(null);
    } catch (err: any) {
      alert(err?.response?.data?.error || '還原預設失敗');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleDeleteTemplate = async (tpl: KnowledgeTemplatePack) => {
    if (tpl.isBuiltIn) return;
    if (!confirm(`確定要刪除自訂母版「${tpl.shortName}」及其底下自訂檔案嗎？`)) return;
    try {
      await axios.delete(`/api/knowledge-base/templates/${encodeURIComponent(tpl.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (selectedTemplateId === tpl.id) setSelectedTemplateId('ALL');
      await fetchKb();
    } catch (err: any) {
      alert(err?.response?.data?.error || '刪除母版失敗');
    }
  };

  // 開啟「編輯檔案屬性」
  const openEditFileModal = (file: KnowledgeFileItem) => {
    setEditingFile(file);
    setFileForm({
      note: file.note || '',
      folderKey: STAGE_KEYS.includes(file.folderKey as any) ? file.folderKey : '1.收方與模配',
      subFolder: file.subFolder || '',
      templateId: file.templateId || productTemplates[0]?.id || '',
    });
  };

  const handleSaveFileMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFile) return;
    setSavingFileMeta(true);
    try {
      const isDisc = isDisciplineCategory(editingFile.categoryId);
      await axios.put(
        '/api/knowledge-base/file-meta',
        {
          id: editingFile.id,
          relativePath: editingFile.relativePath,
          note: fileForm.note,
          ...(!isDisc
            ? {
                folderKey: fileForm.folderKey,
                subFolder: fileForm.subFolder,
                templateId: fileForm.templateId,
              }
            : {}),
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setEditingFile(null);
      await fetchKb();
    } catch (err: any) {
      alert(err?.response?.data?.error || '更新檔案屬性失敗');
    } finally {
      setSavingFileMeta(false);
    }
  };

  const handleDeleteFile = async (file: KnowledgeFileItem) => {
    if (!confirm(`確定要刪除檔案「${file.name}」嗎？`)) return;
    try {
      if (file.isCustomUpload) {
        await axios.delete(`/api/knowledge-base/upload/${encodeURIComponent(file.id)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      } else {
        await axios.delete(`/api/knowledge-base/file?path=${encodeURIComponent(file.relativePath)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      await fetchKb();
    } catch (err: any) {
      alert(err?.response?.data?.error || '刪除檔案失敗');
    }
  };

  // 開啟上傳 Modal（支援直接指定專業工項或預設階段資料夾）
  const openUploadModal = (forDiscipline?: EngineeringDisciplineId, presetStageKey?: string) => {
    setUploadTargetIsDiscipline(Boolean(forDiscipline || selectedDisciplineId));
    setUploadDisciplineId(forDiscipline || selectedDisciplineId || 'CIVIL');
    setUploadMethod('single_folder');
    setUploadTemplateMode(productTemplates.length > 0 ? 'existing' : 'create_new');
    setUploadTemplateId(
      selectedTemplateId !== 'ALL' ? selectedTemplateId : productTemplates[0]?.id || ''
    );
    setUploadNewTplName('');
    setUploadFolderKey(
      presetStageKey || (selectedFolderKey !== 'ALL' ? selectedFolderKey : '1.收方與模配')
    );
    setUploadSubFolder('');
    setUploadNote('');
    setUploadFileList([]);
    setShowUploadModal(true);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadFileList.length === 0) return alert('請選擇至少一個檔案');
    setUploading(true);
    try {
      const fd = new FormData();
      uploadFileList.forEach(f => fd.append('files', f));
      fd.append('note', uploadNote);

      if (uploadTargetIsDiscipline) {
        fd.append('categoryId', uploadDisciplineId);
        fd.append('parentProductId', activeProductId);
        await axios.post('/api/knowledge-base/upload', fd, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
        });
      } else if (uploadMethod === 'template_pack') {
        fd.append('categoryId', activeProductId);
        if (uploadTemplateMode === 'create_new' && uploadNewTplName.trim()) {
          fd.append('newTemplateName', uploadNewTplName.trim());
        } else if (uploadTemplateId) {
          fd.append('templateId', uploadTemplateId);
        }
        const relPaths = uploadFileList.map(
          f => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name
        );
        fd.append('relativePaths', JSON.stringify(relPaths));
        const res = await axios.post('/api/knowledge-base/upload-template-pack', fd, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
        });
        if (res.data?.templateId) setSelectedTemplateId(res.data.templateId);
      } else {
        fd.append('categoryId', activeProductId);
        fd.append('folderKey', uploadFolderKey);
        fd.append('subFolder', uploadSubFolder);
        if (uploadTemplateMode === 'create_new' && uploadNewTplName.trim()) {
          fd.append('newTemplateName', uploadNewTplName.trim());
        } else if (uploadTemplateId) {
          fd.append('templateId', uploadTemplateId);
        }
        const res = await axios.post('/api/knowledge-base/upload', fd, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
        });
        if (res.data?.templateId) setSelectedTemplateId(res.data.templateId);
      }

      setShowUploadModal(false);
      await fetchKb();
    } catch (err: any) {
      alert(err?.response?.data?.error || '上傳失敗');
    } finally {
      setUploading(false);
    }
  };

  const activeDisciplineMeta = selectedDisciplineId
    ? ENGINEERING_DISCIPLINES.find(d => d.id === selectedDisciplineId) || null
    : null;

  return (
    <div className="min-h-[calc(100vh-110px)] bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col lg:flex-row relative">
      {/* ==================== 左側導覽與篩選側欄（對標高效檔案庫） ==================== */}
      <aside className="w-full lg:w-64 xl:w-72 shrink-0 bg-slate-50/70 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
        {/* 側欄品牌標題 */}
        <div className="px-5 py-4 border-b border-slate-200 bg-white flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-xs shrink-0">
            <Box size={18} />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-black text-slate-900 truncate">元融設計資產庫</h1>
            <p className="text-[11px] text-slate-500 truncate">母版圖說 · 3D 建模演示</p>
          </div>
        </div>

        <div className="p-4 space-y-5 overflow-y-auto flex-1">
          {/* 1. 六大太陽能產品分類樹（預設展開列出所有案場母版列表 + 右側匯出盤點總表 Excel 按鈕） */}
          <div>
            <div className="px-2 mb-2.5 flex items-center justify-between gap-1.5">
              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider truncate">
                六大產品與案場列表
              </span>
              <button
                type="button"
                disabled={exportingInventoryExcel}
                onClick={handleExportInventoryExcel}
                title="匯出全系統各模板檔案狀態與缺件盤點總表 (.xlsx)"
                className="px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <FileSpreadsheet size={12} className="shrink-0" />
                <span>{exportingInventoryExcel ? '匯出中...' : '總表 Excel'}</span>
              </button>
            </div>
            <div className="space-y-1.5">
              {TOP_SOLAR_PRODUCT_GROUPS.map(grp => {
                const isFish = Boolean(grp.subTypes && grp.subTypes.length > 0);
                const isActiveGroup = isFish
                  ? activeProductId === 'fish_outdoor' || activeProductId === 'fish_indoor'
                  : activeProductId === grp.defaultId;
                const tplTotal = isFish
                  ? (productTemplateCounts.fish_outdoor || 0) + (productTemplateCounts.fish_indoor || 0)
                  : productTemplateCounts[grp.defaultId] || 0;
                const isCollapsed = Boolean(collapsedProductGroups[grp.groupCode]);
                const grpTemplates = !isFish
                  ? templates.filter(t => t.categoryId === grp.defaultId)
                  : [];

                return (
                  <div key={grp.groupCode} className="space-y-0.5">
                    <div
                      className={`w-full flex items-center justify-between pr-2 rounded-lg text-xs font-bold transition-colors ${
                        isActiveGroup && !selectedDisciplineId && selectedTemplateId === 'ALL'
                          ? 'bg-indigo-50 text-indigo-700'
                          : isActiveGroup
                          ? 'bg-slate-200/60 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProductId(isFish ? 'fish_outdoor' : grp.defaultId);
                          setSelectedTemplateId('ALL');
                          setSelectedDisciplineId(null);
                          setSelectedFolderKey('ALL');
                        }}
                        className="flex-1 flex items-center gap-1.5 pl-2 py-2 text-left truncate cursor-pointer"
                      >
                        <Folder
                          size={14}
                          className={isActiveGroup ? 'text-indigo-600 shrink-0' : 'text-slate-400 shrink-0'}
                        />
                        <span className="truncate">
                          {grp.groupCode}. {grp.name}
                        </span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[11px] font-mono text-slate-400" title="模板總數">
                          {tplTotal}
                        </span>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            setCollapsedProductGroups(prev => ({
                              ...prev,
                              [grp.groupCode]: !prev[grp.groupCode],
                            }));
                          }}
                          className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                          title={isCollapsed ? '展開案場列表' : '收合案場列表'}
                        >
                          {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                        </button>
                      </div>
                    </div>

                    {/* 展開第 1~5 項產品底下的所有案場母版（僅顯示純案場名稱） */}
                    {!isCollapsed && !isFish && grpTemplates.length > 0 && (
                      <div className="ml-4 pl-2.5 border-l border-slate-200 space-y-0.5 py-0.5">
                        {grpTemplates.map(tpl => {
                          const isTplActive =
                            activeProductId === grp.defaultId &&
                            !selectedDisciplineId &&
                            selectedTemplateId === tpl.id;
                          const pureSiteName = formatPureSiteName(tpl.shortName || tpl.name);
                          return (
                            <div
                              key={tpl.id}
                              className={`group w-full flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                                isTplActive
                                  ? 'bg-indigo-600 text-white font-bold shadow-2xs'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveProductId(grp.defaultId);
                                  setSelectedTemplateId(tpl.id);
                                  setSelectedDisciplineId(null);
                                  setSelectedFolderKey('ALL');
                                }}
                                title={pureSiteName}
                                className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                              >
                                <FileText
                                  size={12}
                                  className={isTplActive ? 'text-indigo-200 shrink-0' : 'text-slate-400 shrink-0'}
                                />
                                <span className="truncate">{pureSiteName}</span>
                              </button>
                              {perm.canUpdate && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setActiveProductId(grp.defaultId);
                                    openEditTemplateModal(tpl);
                                  }}
                                  title={`編輯母版「${pureSiteName}」`}
                                  className={`opacity-0 group-hover:opacity-100 p-0.5 rounded transition-opacity cursor-pointer shrink-0 ${
                                    isTplActive
                                      ? 'text-indigo-100 hover:bg-indigo-500 hover:text-white'
                                      : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'
                                  }`}
                                >
                                  <Edit3 size={11} />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 展開第 6 項「魚電共生」：室外型 / 室內型 及各自純案場名稱 */}
                    {!isCollapsed && isFish && (
                      <div className="ml-4 pl-2.5 border-l border-slate-200 space-y-1 py-0.5">
                        {grp.subTypes!.map(sub => {
                          const subActiveAll =
                            activeProductId === sub.id &&
                            !selectedDisciplineId &&
                            selectedTemplateId === 'ALL';
                          const subTpls = templates.filter(t => t.categoryId === sub.id);
                          return (
                            <div key={sub.id} className="space-y-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveProductId(sub.id as ProductTypeId);
                                  setSelectedTemplateId('ALL');
                                  setSelectedDisciplineId(null);
                                  setSelectedFolderKey('ALL');
                                }}
                                className={`w-full flex items-center justify-between px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                                  subActiveAll
                                    ? 'bg-indigo-50 text-indigo-700'
                                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                                }`}
                              >
                                <span>{sub.label}</span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {productTemplateCounts[sub.id] || 0}
                                </span>
                              </button>
                              {subTpls.map(tpl => {
                                const isTplActive =
                                  activeProductId === sub.id &&
                                  !selectedDisciplineId &&
                                  selectedTemplateId === tpl.id;
                                const pureSiteName = formatPureSiteName(tpl.shortName || tpl.name);
                                return (
                                  <div
                                    key={tpl.id}
                                    className={`group w-full flex items-center justify-between gap-1 pl-4 pr-2 py-1 rounded-md text-xs transition-colors ${
                                      isTplActive
                                        ? 'bg-indigo-600 text-white font-bold shadow-2xs'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveProductId(sub.id as ProductTypeId);
                                        setSelectedTemplateId(tpl.id);
                                        setSelectedDisciplineId(null);
                                        setSelectedFolderKey('ALL');
                                      }}
                                      title={pureSiteName}
                                      className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                                    >
                                      <FileText
                                        size={11}
                                        className={
                                          isTplActive ? 'text-indigo-200 shrink-0' : 'text-slate-400 shrink-0'
                                        }
                                      />
                                      <span className="truncate">{pureSiteName}</span>
                                    </button>
                                    {perm.canUpdate && (
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveProductId(sub.id as ProductTypeId);
                                          openEditTemplateModal(tpl);
                                        }}
                                        title={`編輯母版「${pureSiteName}」`}
                                        className={`opacity-0 group-hover:opacity-100 p-0.5 rounded transition-opacity cursor-pointer shrink-0 ${
                                          isTplActive
                                            ? 'text-indigo-100 hover:bg-indigo-500 hover:text-white'
                                            : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'
                                        }`}
                                      >
                                        <Edit3 size={11} />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. 當前產品之「0~5 階段目錄」 */}
          <div className="pt-4 border-t border-slate-200">
            <div className="px-2 mb-2 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center justify-between">
              <span>階段資料夾</span>
              {selectedFolderKey !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedFolderKey('ALL')}
                  className="text-indigo-600 hover:underline font-bold cursor-pointer"
                >
                  全部
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedDisciplineId(null);
                  setSelectedFolderKey('ALL');
                }}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  !selectedDisciplineId && selectedFolderKey === 'ALL'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>全部階段</span>
                <span className="text-[11px] font-mono text-slate-400">
                  {selectedDisciplineId ? allFiles.filter(f => f.categoryId === activeProductId).length : scopeBaseFiles.length}
                </span>
              </button>
              {STAGE_KEYS.map(stage => {
                const active = !selectedDisciplineId && selectedFolderKey === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => {
                      setSelectedDisciplineId(null);
                      setSelectedFolderKey(stage);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      active
                        ? 'bg-indigo-50 text-indigo-700 font-bold'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{stage}</span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {!selectedDisciplineId ? stageCounts[stage] || 0 : '-'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. 隸屬當前產品之「土木 × 鋼構 × 機電」專業工項 */}
          <div className="pt-4 border-t border-slate-200">
            <div className="px-2 mb-2 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
              {activeProductSpec.name}・工程專業
            </div>
            <div className="space-y-1">
              {ENGINEERING_DISCIPLINES.map(disc => {
                const isDiscActive = selectedDisciplineId === disc.id;
                const emoji = disc.id === 'CIVIL' ? '🧱' : disc.id === 'STEEL' ? '🏗️' : '⚡';
                return (
                  <div key={disc.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDisciplineId(isDiscActive ? null : disc.id);
                        setSelectedFolderKey('ALL');
                      }}
                      className={`flex-1 flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        isDiscActive
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">
                        {emoji} {disc.name}
                      </span>
                      <span
                        className={`text-[11px] font-mono ${
                          isDiscActive ? 'text-indigo-100' : 'text-slate-400'
                        }`}
                      >
                        {disciplineCounts[disc.id]}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscipline3DModalTarget(disc.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer shrink-0"
                      title={`開啟 ${disc.name} 3D 詳圖演示`}
                    >
                      <Box size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. 檔案格式複選（對標參考圖左下角「軟體格式」） */}
          <div className="pt-4 border-t border-slate-200">
            <div className="px-2 mb-2 flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                檔案格式
              </span>
              {selectedExts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedExts([])}
                  className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                >
                  重設
                </button>
              )}
            </div>
            <div className="space-y-1.5 px-2">
              {FORMAT_FILTERS.map(ext => (
                <label
                  key={ext}
                  className="flex items-center gap-2.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={selectedExts.includes(ext)}
                    onChange={() => toggleExtFilter(ext)}
                    className="w-3.5 h-3.5 rounded border-slate-300 accent-indigo-600 cursor-pointer"
                  />
                  <span className="font-mono font-semibold">{ext}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* ==================== 右側主工作區 ==================== */}
      <div className="flex-1 min-w-0 flex flex-col bg-white">
        {/* 頂部搜尋 ＋ 排序 ＋ 三態視圖切換（清單 | 卡片 | 3D演示）＋ 右開 3D 對照抽屜 */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white sticky top-0 z-10">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="搜尋檔名、母版、階段、備註..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 排序 */}
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-none focus:border-indigo-400 cursor-pointer"
            >
              <option value="updated">排序：最新更新</option>
              <option value="name">排序：檔名 A→Z</option>
              <option value="size">排序：檔案大小</option>
            </select>

            {/* 方案 C：三態視圖切換 */}
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  viewMode === 'list' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List size={13} /> 清單
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  viewMode === 'grid' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid size={13} /> 卡片
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('3d');
                  setIs3DDrawerOpen(false);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  viewMode === '3d' ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:text-indigo-700'
                }`}
              >
                <Box size={13} /> 3D 演示
              </button>
            </div>

            {/* 方案 C：右開 3D 對照抽屜切換按鈕（清單/卡片模式可用） */}
            {viewMode !== '3d' && (
              <button
                type="button"
                onClick={() => setIs3DDrawerOpen(prev => !prev)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  is3DDrawerOpen
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                    : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                }`}
                title="於右側展開 3D 模型對照抽屜，左邊看圖檔清單、右邊同步旋轉 3D"
              >
                {is3DDrawerOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
                <span>{is3DDrawerOpen ? '收合 3D 對照' : '右開 3D 對照'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 方案 A：單行麵包屑（含案場母版下拉快速切換器）＋ 右側統一等高 (h-8) 工具列 */}
        <div className="px-5 py-2.5 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
            <span className="text-slate-400 font-medium">設計資源庫</span>
            <ChevronRight size={13} className="text-slate-300 shrink-0" />
            <button
              type="button"
              onClick={() => {
                setSelectedDisciplineId(null);
                setSelectedTemplateId('ALL');
                setSelectedFolderKey('ALL');
              }}
              className="font-extrabold text-slate-800 hover:text-indigo-700 transition-colors cursor-pointer"
              title="點擊檢視此產品全數母版"
            >
              {activeProductSpec.code}. {activeProductSpec.name}
            </button>
            <ChevronRight size={13} className="text-slate-300 shrink-0" />

            {activeDisciplineMeta ? (
              <span className="h-8 px-2.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-extrabold inline-flex items-center gap-1.5">
                <span>{activeDisciplineMeta.name}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-white text-indigo-700 font-mono text-[10px]">
                  {visibleFiles.length} 檔
                </span>
              </span>
            ) : (
              <div ref={tplMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setTplMenuSearch('');
                    setIsTplMenuOpen(prev => !prev);
                  }}
                  className={`h-8 px-2.5 rounded-lg border text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    activeTemplateObj
                      ? 'bg-white text-indigo-700 border-indigo-200 hover:border-indigo-400 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 shadow-2xs'
                  }`}
                  title="點擊快速切換案場母版"
                >
                  <span className="truncate max-w-[220px]">
                    {activeTemplateObj
                      ? formatPureSiteName(activeTemplateObj.shortName || activeTemplateObj.name)
                      : `全部母版 (${productTemplates.length} 套)`}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      activeTemplateObj
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {visibleFiles.length} 檔
                  </span>
                  <ChevronDown
                    size={13}
                    className={`text-slate-400 transition-transform ${isTplMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isTplMenuOpen && (
                  <div className="absolute left-0 mt-1.5 w-72 bg-white rounded-xl border border-slate-200 shadow-xl z-30 overflow-hidden">
                    {productTemplates.length >= 4 && (
                      <div className="p-2 border-b border-slate-100 bg-slate-50/70">
                        <div className="relative">
                          <Search
                            size={12}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                          />
                          <input
                            type="text"
                            value={tplMenuSearch}
                            onChange={e => setTplMenuSearch(e.target.value)}
                            placeholder="快速篩選案場母版..."
                            autoFocus
                            className="w-full pl-7 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-indigo-400"
                          />
                        </div>
                      </div>
                    )}

                    <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
                      {!tplMenuSearch.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTemplateId('ALL');
                            setIsTplMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            selectedTemplateId === 'ALL'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Check
                              size={13}
                              className={selectedTemplateId === 'ALL' ? 'text-indigo-600' : 'opacity-0'}
                            />
                            <span>全部母版總覽</span>
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">
                            {productTemplates.length} 套
                          </span>
                        </button>
                      )}

                      {productTemplates
                        .filter(t => {
                          const q = tplMenuSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            t.name.toLowerCase().includes(q) ||
                            t.shortName.toLowerCase().includes(q) ||
                            formatPureSiteName(t.shortName || t.name).toLowerCase().includes(q)
                          );
                        })
                        .map(tpl => {
                          const isSelected = selectedTemplateId === tpl.id;
                          const pureName = formatPureSiteName(tpl.shortName || tpl.name);
                          const cnt = templateFileCounts[tpl.id] || 0;
                          return (
                            <div
                              key={tpl.id}
                              className={`group flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                isSelected
                                  ? 'bg-indigo-50 text-indigo-700 font-bold'
                                  : 'text-slate-700 hover:bg-slate-100 font-medium'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTemplateId(tpl.id);
                                  setIsTplMenuOpen(false);
                                }}
                                className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5"
                              >
                                <Check
                                  size={13}
                                  className={`shrink-0 ${isSelected ? 'text-indigo-600' : 'opacity-0'}`}
                                />
                                <span className="truncate">{pureName}</span>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                                    isSelected
                                      ? 'bg-indigo-100 text-indigo-700'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {cnt}
                                </span>
                                {perm.canUpdate && (
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      setIsTplMenuOpen(false);
                                      openEditTemplateModal(tpl);
                                    }}
                                    title={`編輯母版「${pureName}」`}
                                    className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-white transition-colors cursor-pointer"
                                  >
                                    <Edit3 size={11} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {perm.canCreate && (
                      <div className="p-1.5 border-t border-slate-100 bg-slate-50/70">
                        <button
                          type="button"
                          onClick={() => {
                            setIsTplMenuOpen(false);
                            openCreateTemplateModal();
                          }}
                          className="w-full py-1.5 px-2.5 rounded-lg text-xs font-bold text-indigo-600 hover:bg-indigo-50 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus size={13} /> 新增案場母版
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 右側工具列：全數統一 h-8 rounded-lg 等高對齊 */}
          <div className="flex flex-wrap items-center gap-2">
            {!selectedDisciplineId && perm.canCreate && (
              <button
                type="button"
                onClick={openCreateTemplateModal}
                className="h-8 px-3 bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={13} className="text-indigo-600 shrink-0" />
                <span>新增母版</span>
              </button>
            )}
            {!selectedDisciplineId && perm.canUpdate && activeTemplateObj && (
              <button
                type="button"
                onClick={() => openEditTemplateModal(activeTemplateObj)}
                className="h-8 px-3 bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-700 border border-slate-200 hover:border-amber-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Edit3 size={13} className="text-amber-600 shrink-0" />
                <span>編輯母版</span>
              </button>
            )}
            {!selectedDisciplineId && (
              <button
                type="button"
                disabled={exportingZipKey === `${activeProductId}:${selectedTemplateId}`}
                onClick={() =>
                  handleExportZip(
                    selectedTemplateId,
                    activeTemplateObj
                      ? `${activeProductSpec.code}.${activeProductSpec.name}_${activeTemplateObj.shortName}`
                      : `${activeProductSpec.code}.${activeProductSpec.name}_全模板圖說包`
                  )
                }
                className="h-8 px-3 bg-white hover:bg-sky-50 text-slate-700 hover:text-sky-700 border border-slate-200 hover:border-sky-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileArchive size={13} className="text-sky-600 shrink-0" />
                <span>
                  {exportingZipKey === `${activeProductId}:${selectedTemplateId}`
                    ? '打包中...'
                    : activeTemplateObj
                    ? '打包此母版 (.zip)'
                    : '整類打包 (.zip)'}
                </span>
              </button>
            )}
            {perm.canCreate && (
              <button
                type="button"
                onClick={() => openUploadModal()}
                className="h-8 px-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              >
                <Plus size={14} className="shrink-0" />
                <span>新增 / 上傳檔案</span>
              </button>
            )}
          </div>
        </div>

        {/* 選中單一母版時的精簡規格摘要條 */}
        {activeTemplateObj && viewMode !== '3d' && (
          <div className="mx-5 mt-3 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-slate-800">{activeTemplateObj.name}</span>
                {activeTemplateObj.capacityKw && (
                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                    ⚡ {activeTemplateObj.capacityKw}
                  </span>
                )}
                {activeTemplateObj.structureType && (
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold">
                    {activeTemplateObj.structureType}
                  </span>
                )}
              </div>
              {activeTemplateObj.summary && (
                <p className="text-[11px] text-slate-500 line-clamp-1">{activeTemplateObj.summary}</p>
              )}
            </div>
            {!activeTemplateObj.isBuiltIn && perm.canDelete && (
              <button
                type="button"
                onClick={() => handleDeleteTemplate(activeTemplateObj)}
                className="px-2.5 py-1 text-rose-600 hover:bg-rose-50 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Trash2 size={12} /> 刪除自訂母版
              </button>
            )}
          </div>
        )}

        {/* ==================== 主內容區（含右側可展開 3D 對照抽屜） ==================== */}
        <div className="flex-1 flex min-h-0 relative">
          <div className="flex-1 min-w-0 p-5 overflow-y-auto">
            {viewMode === '3d' ? (
              <KnowledgeBase3DPanel
                productSpec={activeProductSpec}
                templateId={effective3DTemplate?.id}
                templateName={effective3DTemplate?.name || `${activeProductSpec.code}. ${activeProductSpec.name}`}
                scene3DPreset={effective3DTemplate?.scene3DPreset}
                capacityKw={effective3DTemplate?.capacityKw}
                structureType={effective3DTemplate?.structureType}
                variant="full"
                onOpenDiscipline3D={d => setDiscipline3DModalTarget(d)}
              />
            ) : loading ? (
              <div className="py-20 text-center text-slate-400 text-sm">載入設計資產庫中...</div>
            ) : !selectedDisciplineId && selectedFolderKey === 'ALL' ? (
              /* ===== 全部階段模式：依 0.設計規範 ~ 5.其他補充資料 六大分類獨立分組呈現 ===== */
              <div className="space-y-4">
                {STAGE_KEYS.map(stageKey => {
                  const stageMeta = folders.find(fd => fd.key === stageKey);
                  const stageFiles = visibleFiles.filter(f => f.folderKey === stageKey);
                  const isStageCollapsed = Boolean(collapsedStages[stageKey]);
                  const stageNum = stageKey.split('.')[0];

                  return (
                    <div
                      key={stageKey}
                      className="rounded-2xl border border-slate-200/90 bg-slate-50/40 overflow-hidden"
                    >
                      {/* 階段標題列 */}
                      <div
                        onClick={() =>
                          setCollapsedStages(prev => ({ ...prev, [stageKey]: !prev[stageKey] }))
                        }
                        className="px-4 py-3 bg-white border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-slate-50/80 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-slate-900 text-white font-mono text-xs font-black flex items-center justify-center shrink-0">
                            {stageNum}
                          </span>
                          <span className="font-extrabold text-sm text-slate-900">{stageKey}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-extrabold ${
                              stageFiles.length > 0
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            {stageFiles.length} 檔
                          </span>
                          {stageMeta?.subtitle && (
                            <span className="hidden md:inline text-xs text-slate-400 truncate">
                              {stageMeta.subtitle}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {perm.canCreate && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                openUploadModal(undefined, stageKey);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus size={12} /> 上傳至此階段
                            </button>
                          )}
                          <span className="text-slate-400">
                            {isStageCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                          </span>
                        </div>
                      </div>

                      {/* 該階段內檔案清單或卡片 */}
                      {!isStageCollapsed && (
                        <div className="p-3.5">
                          {stageFiles.length === 0 ? (
                            <div className="py-4 px-4 text-xs text-slate-400 text-center bg-white/70 rounded-xl border border-dashed border-slate-200">
                              目前無【{stageKey}】檔案
                            </div>
                          ) : viewMode === 'list' ? (
                            <div className="space-y-2">
                              {stageFiles.map(file => {
                                const vis = getExtVisual(file.ext);
                                const canDel =
                                  perm.canDelete &&
                                  (file.isCustomUpload || perm.isManager || perm.isSuperAdmin);
                                return (
                                  <div
                                    key={`${file.id}_${file.relativePath}`}
                                    className="group bg-white border border-slate-200/90 hover:border-indigo-300 hover:shadow-sm rounded-xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 transition-all"
                                  >
                                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                      <div
                                        className={`w-11 h-11 rounded-xl bg-gradient-to-br ${vis.bg} text-white flex flex-col items-center justify-center shrink-0 shadow-xs`}
                                      >
                                        <span className="font-mono text-xs font-black tracking-tight">
                                          {vis.label}
                                        </span>
                                      </div>

                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span
                                            className="font-bold text-sm text-slate-900 truncate max-w-full"
                                            title={file.name}
                                          >
                                            {file.name}
                                          </span>
                                          {file.subFolder && (
                                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold shrink-0">
                                              {file.subFolder}
                                            </span>
                                          )}
                                        </div>

                                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500">
                                          <span
                                            className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-extrabold ${vis.badge}`}
                                          >
                                            {vis.label}
                                          </span>
                                          <span>{formatFileSize(file.sizeBytes)}</span>
                                          <span>·</span>
                                          <span>更新：{formatDateShort(file.updatedAt)}</span>
                                          {file.templateName && selectedTemplateId === 'ALL' && (
                                            <>
                                              <span>·</span>
                                              <span className="text-slate-700 font-semibold truncate max-w-[220px]">
                                                {file.templateName}
                                              </span>
                                            </>
                                          )}
                                          {file.note && (
                                            <>
                                              <span>·</span>
                                              <span
                                                className="text-indigo-600 font-medium truncate max-w-[280px]"
                                                title={file.note}
                                              >
                                                {file.note}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {file.previewable && (
                                        <button
                                          type="button"
                                          onClick={() => setPreviewFile(file)}
                                          className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                        >
                                          <Eye size={13} /> 預覽
                                        </button>
                                      )}
                                      {perm.canUpdate && (
                                        <button
                                          type="button"
                                          onClick={() => openEditFileModal(file)}
                                          className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                          title="編輯檔案備註或階段目錄"
                                        >
                                          <SlidersHorizontal size={14} />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadFile(file)}
                                        className="px-3.5 py-1.5 bg-slate-900 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                                      >
                                        <Download size={13} /> 下載
                                      </button>
                                      {canDel && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteFile(file)}
                                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                          title="刪除此檔案"
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div
                              className={`grid gap-3 ${
                                is3DDrawerOpen
                                  ? 'grid-cols-1 xl:grid-cols-2'
                                  : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
                              }`}
                            >
                              {stageFiles.map(file => {
                                const vis = getExtVisual(file.ext);
                                const canDel =
                                  perm.canDelete &&
                                  (file.isCustomUpload || perm.isManager || perm.isSuperAdmin);
                                return (
                                  <div
                                    key={`${file.id}_${file.relativePath}`}
                                    className="bg-white border border-slate-200 hover:border-indigo-300 hover:shadow-md rounded-xl p-3.5 flex flex-col justify-between gap-3 transition-all"
                                  >
                                    <div className="space-y-2">
                                      <div className="flex items-start justify-between gap-2">
                                        <div
                                          className={`w-10 h-10 rounded-xl bg-gradient-to-br ${vis.bg} text-white flex items-center justify-center font-mono text-xs font-black shrink-0`}
                                        >
                                          {vis.label}
                                        </div>
                                        <div className="flex items-center gap-1">
                                          {perm.canUpdate && (
                                            <button
                                              type="button"
                                              onClick={() => openEditFileModal(file)}
                                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                                              title="編輯屬性"
                                            >
                                              <SlidersHorizontal size={13} />
                                            </button>
                                          )}
                                          {canDel && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteFile(file)}
                                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                              title="刪除"
                                            >
                                              <Trash2 size={13} />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                      <div>
                                        <div
                                          className="font-bold text-sm text-slate-900 line-clamp-2"
                                          title={file.name}
                                        >
                                          {file.name}
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                                            {formatFileSize(file.sizeBytes)}
                                          </span>
                                          {file.templateName && selectedTemplateId === 'ALL' && (
                                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold truncate max-w-[160px]">
                                              {file.templateName}
                                            </span>
                                          )}
                                        </div>
                                        {file.note && (
                                          <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                                            {file.note}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <div className="pt-2.5 border-t border-slate-100 flex items-center gap-2">
                                      {file.previewable && (
                                        <button
                                          type="button"
                                          onClick={() => setPreviewFile(file)}
                                          className="flex-1 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                                        >
                                          <Eye size={13} /> 預覽
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadFile(file)}
                                        className="flex-1 py-1.5 bg-slate-900 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                                      >
                                        <Download size={13} /> 下載
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : visibleFiles.length === 0 ? (
              <div className="py-16 text-center border-2 border-dashed border-slate-200 rounded-2xl space-y-3 bg-slate-50/40">
                <FolderOpen size={36} className="mx-auto text-slate-300" />
                <div className="text-sm font-bold text-slate-600">目前篩選條件下尚無圖說檔案</div>
                <p className="text-xs text-slate-400">可清除左側篩選條件，或點擊下方按鈕上傳新圖檔</p>
                {perm.canCreate && (
                  <button
                    type="button"
                    onClick={() => openUploadModal()}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload size={14} /> 上傳圖檔至此分類
                  </button>
                )}
              </div>
            ) : viewMode === 'list' ? (
              /* ===== 清單模式（對標參考圖 Brand Asset Hub） ===== */
              <div className="space-y-2.5">
                {visibleFiles.map(file => {
                  const vis = getExtVisual(file.ext);
                  const canDel = perm.canDelete && (file.isCustomUpload || perm.isManager || perm.isSuperAdmin);
                  return (
                    <div
                      key={`${file.id}_${file.relativePath}`}
                      className="group bg-white border border-slate-200/90 hover:border-indigo-300 hover:shadow-sm rounded-2xl p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 transition-all"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        {/* 左側 48x48 彩色格式縮圖方塊 */}
                        <div
                          className={`w-12 h-12 rounded-xl bg-gradient-to-br ${vis.bg} text-white flex flex-col items-center justify-center shrink-0 shadow-xs`}
                        >
                          <span className="font-mono text-xs font-black tracking-tight">{vis.label}</span>
                        </div>

                        {/* 中間標題與中繼資訊 */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="font-bold text-sm text-slate-900 truncate max-w-full"
                              title={file.name}
                            >
                              {file.name}
                            </span>
                            {!selectedDisciplineId && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold shrink-0">
                                {file.folderKey}
                              </span>
                            )}
                            {file.subFolder && (
                              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold shrink-0">
                                {file.subFolder}
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500">
                            <span
                              className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-extrabold ${vis.badge}`}
                            >
                              {vis.label}
                            </span>
                            <span>{formatFileSize(file.sizeBytes)}</span>
                            <span>·</span>
                            <span>更新：{formatDateShort(file.updatedAt)}</span>
                            {file.templateName && !selectedDisciplineId && (
                              <>
                                <span>·</span>
                                <span className="text-slate-600 font-semibold truncate max-w-[200px]">
                                  {file.templateName}
                                </span>
                              </>
                            )}
                            {file.note && (
                              <>
                                <span>·</span>
                                <span className="text-indigo-600 font-medium truncate max-w-[280px]" title={file.note}>
                                  {file.note}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 右側極簡動作組（對標參考圖：規格/預覽 ＋ 深色下載） */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {file.previewable && (
                          <button
                            type="button"
                            onClick={() => setPreviewFile(file)}
                            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Eye size={13} /> 預覽
                          </button>
                        )}
                        {perm.canUpdate && (
                          <button
                            type="button"
                            onClick={() => openEditFileModal(file)}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                            title="編輯檔案備註或階段目錄"
                          >
                            <SlidersHorizontal size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadFile(file)}
                          className="px-3.5 py-1.5 bg-slate-900 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Download size={13} /> 下載
                        </button>
                        {canDel && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(file)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="刪除此檔案"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ===== 卡片模式 ===== */
              <div
                className={`grid gap-3.5 ${
                  is3DDrawerOpen
                    ? 'grid-cols-1 xl:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
                }`}
              >
                {visibleFiles.map(file => {
                  const vis = getExtVisual(file.ext);
                  const canDel = perm.canDelete && (file.isCustomUpload || perm.isManager || perm.isSuperAdmin);
                  return (
                    <div
                      key={`${file.id}_${file.relativePath}`}
                      className="bg-white border border-slate-200 hover:border-indigo-300 hover:shadow-md rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={`w-11 h-11 rounded-xl bg-gradient-to-br ${vis.bg} text-white flex items-center justify-center font-mono text-xs font-black shrink-0`}
                          >
                            {vis.label}
                          </div>
                          <div className="flex items-center gap-1">
                            {perm.canUpdate && (
                              <button
                                type="button"
                                onClick={() => openEditFileModal(file)}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                                title="編輯屬性"
                              >
                                <SlidersHorizontal size={13} />
                              </button>
                            )}
                            {canDel && (
                              <button
                                type="button"
                                onClick={() => handleDeleteFile(file)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="刪除"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div>
                          <div className="font-bold text-sm text-slate-900 line-clamp-2" title={file.name}>
                            {file.name}
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">
                              {file.folderKey}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-50 text-slate-500 font-mono">
                              {formatFileSize(file.sizeBytes)}
                            </span>
                          </div>
                          {file.note && (
                            <p className="text-[11px] text-slate-500 mt-1.5 line-clamp-2">{file.note}</p>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                        {file.previewable && (
                          <button
                            type="button"
                            onClick={() => setPreviewFile(file)}
                            className="flex-1 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Eye size={13} /> 預覽
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadFile(file)}
                          className="flex-1 py-1.5 bg-slate-900 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Download size={13} /> 下載
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ===== 方案 C：右開式 3D 對照抽屜（不遮蔽左側清單，邊審圖邊旋轉 3D） ===== */}
          {is3DDrawerOpen && viewMode !== '3d' && (
            <div className="w-full lg:w-[48%] xl:w-[50%] shrink-0 border-l border-slate-200 bg-white flex flex-col lg:sticky lg:top-14 lg:h-[calc(100vh-140px)]">
              <KnowledgeBase3DPanel
                productSpec={activeProductSpec}
                templateId={effective3DTemplate?.id}
                templateName={effective3DTemplate?.name || `${activeProductSpec.code}. ${activeProductSpec.name}`}
                scene3DPreset={effective3DTemplate?.scene3DPreset}
                capacityKw={effective3DTemplate?.capacityKw}
                structureType={effective3DTemplate?.structureType}
                variant="drawer"
                onCloseDrawer={() => setIs3DDrawerOpen(false)}
                onOpenDiscipline3D={d => setDiscipline3DModalTarget(d)}
              />
            </div>
          )}
        </div>
      </div>

      {/* ==================== Modal 1：新增 / 編輯母版（支援內建與自訂母版） ==================== */}
      {templateModalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  {templateModalMode === 'create'
                    ? `新增【${activeProductSpec.name}】母版套組`
                    : `編輯母版設定${editingTemplateIsBuiltIn ? '（標準母版）' : '（自訂母版）'}`}
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  可自訂母版名稱、版本號、容量、結構規格、摘要與綁定的 3D 建模場景
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTemplateModalMode(null)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">母版簡稱（標籤顯示）*</label>
                  <input
                    required
                    type="text"
                    value={tplForm.shortName}
                    onChange={e =>
                      setTplForm(prev => ({
                        ...prev,
                        shortName: e.target.value,
                        name: prev.name || e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="例如：嵵裡國小 156.75kWp"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">版本號</label>
                  <input
                    type="text"
                    value={tplForm.version}
                    onChange={e => setTplForm({ ...tplForm, version: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="v1.0"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">完整母版標題 *</label>
                <input
                  required
                  type="text"
                  value={tplForm.name}
                  onChange={e => setTplForm({ ...tplForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="例如：澎湖嵵裡國小 156.75kWp（單座籃球場・22m雙柱無中柱雙坡母版）"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">裝置容量</label>
                  <input
                    type="text"
                    value={tplForm.capacityKw}
                    onChange={e => setTplForm({ ...tplForm, capacityKw: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="例如：156.75 kWp"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">結構型式</label>
                  <input
                    type="text"
                    value={tplForm.structureType}
                    onChange={e => setTplForm({ ...tplForm, structureType: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="例如：22m 無中柱雙坡 6°"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">綁定 3D 建模演示場景</label>
                <select
                  value={tplForm.scene3DPreset}
                  onChange={e => setTplForm({ ...tplForm, scene3DPreset: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {SCENE_3D_PRESET_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">母版說明摘要</label>
                <textarea
                  rows={3}
                  value={tplForm.summary}
                  onChange={e => setTplForm({ ...tplForm, summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="說明此母版適用案場條件、跨距與圖說亮點..."
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                <div>
                  {templateModalMode === 'edit' && editingTemplateIsBuiltIn && editingTemplateHasOverride && (
                    <button
                      type="button"
                      disabled={savingTpl}
                      onClick={handleResetBuiltInTemplate}
                      className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={13} /> 還原系統預設
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTemplateModalMode(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={savingTpl}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {savingTpl ? '儲存中...' : '儲存母版'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== Modal 2：編輯單一圖檔屬性（免刪檔重傳） ==================== */}
      {editingFile && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-bold">編輯圖檔歸檔與備註</h3>
                <p className="text-[11px] text-slate-300 truncate mt-0.5">{editingFile.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingFile(null)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveFileMeta} className="p-5 space-y-4 text-xs">
              {!isDisciplineCategory(editingFile.categoryId) && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">所屬母版套組</label>
                    <select
                      value={fileForm.templateId}
                      onChange={e => setFileForm({ ...fileForm, templateId: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {productTemplates.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">階段資料夾（0 ~ 5）</label>
                    <select
                      value={fileForm.folderKey}
                      onChange={e => setFileForm({ ...fileForm, folderKey: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {STAGE_KEYS.map(sk => (
                        <option key={sk} value={sk}>
                          {sk}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">內層子資料夾（選填）</label>
                    <input
                      type="text"
                      value={fileForm.subFolder}
                      onChange={e => setFileForm({ ...fileForm, subFolder: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                      placeholder="例如：技師簽名檔 或 鋁支架"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">圖說備註 / 版本說明</label>
                <textarea
                  rows={3}
                  value={fileForm.note}
                  onChange={e => setFileForm({ ...fileForm, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="輸入圖說適用規範或修訂備註..."
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingFile(null)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={savingFileMeta}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold disabled:opacity-50 cursor-pointer"
                >
                  {savingFileMeta ? '儲存中...' : '儲存變更'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== Modal 3：上傳圖檔 / 整包範例包 ==================== */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  上傳圖檔至【{activeProductSpec.name}
                  {uploadTargetIsDiscipline
                    ? `・${ENGINEERING_DISCIPLINES.find(d => d.id === uploadDisciplineId)?.name || ''}`
                    : ''}
                  】
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  支援單一階段批次上傳，或上傳依 0~5 資料夾整理好的 .zip 自動歸檔
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-6 space-y-4 text-xs">
              {!uploadTargetIsDiscipline && (
                <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setUploadMethod('single_folder')}
                    className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
                      uploadMethod === 'single_folder' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    單一階段批次上傳
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMethod('template_pack')}
                    className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
                      uploadMethod === 'template_pack' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    整包 .zip 自動依 0~5 歸檔
                  </button>
                </div>
              )}

              {!uploadTargetIsDiscipline && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-700">歸屬母版套組</label>
                    <button
                      type="button"
                      onClick={() =>
                        setUploadTemplateMode(m => (m === 'existing' ? 'create_new' : 'existing'))
                      }
                      className="text-indigo-600 font-bold hover:underline cursor-pointer"
                    >
                      {uploadTemplateMode === 'existing' ? '+ 順便建立新母版' : '選既有母版'}
                    </button>
                  </div>
                  {uploadTemplateMode === 'existing' && productTemplates.length > 0 ? (
                    <select
                      value={uploadTemplateId}
                      onChange={e => setUploadTemplateId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {productTemplates.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.shortName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      type="text"
                      value={uploadNewTplName}
                      onChange={e => setUploadNewTplName(e.target.value)}
                      placeholder="輸入新母版套組名稱"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  )}
                </div>
              )}

              {!uploadTargetIsDiscipline && uploadMethod === 'single_folder' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">階段資料夾</label>
                    <select
                      value={uploadFolderKey}
                      onChange={e => setUploadFolderKey(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {STAGE_KEYS.map(sk => (
                        <option key={sk} value={sk}>
                          {sk}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">子資料夾（選填）</label>
                    <input
                      type="text"
                      value={uploadSubFolder}
                      onChange={e => setUploadSubFolder(e.target.value)}
                      placeholder="例如：鋁支架"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {!uploadTargetIsDiscipline && uploadMethod === 'template_pack' && (
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-between gap-2">
                  <span className="text-sky-900">還沒有標準 0~5 空資料夾範本？</span>
                  <a
                    href={`/api/knowledge-base/template-zip?category=${encodeURIComponent(activeProductId)}`}
                    className="px-2.5 py-1 bg-white border border-sky-300 text-sky-800 rounded font-bold hover:bg-sky-100 shrink-0"
                  >
                    下載空範本 .zip
                  </a>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">選擇檔案 *</label>
                <input
                  required
                  type="file"
                  multiple={uploadMethod === 'single_folder'}
                  accept={uploadMethod === 'template_pack' ? '.zip' : undefined}
                  onChange={e => setUploadFileList(Array.from(e.target.files || []))}
                  className="w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 file:font-bold border border-slate-300 rounded-lg p-1.5"
                />
                {uploadFileList.length > 0 && (
                  <div className="mt-1 text-[11px] text-emerald-700 font-bold">
                    已選取 {uploadFileList.length} 個檔案
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">檔案備註（選填）</label>
                <input
                  type="text"
                  value={uploadNote}
                  onChange={e => setUploadNote(e.target.value)}
                  placeholder="簡述圖說版本或適用規範..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold disabled:opacity-50 cursor-pointer"
                >
                  {uploading ? '上傳處理中...' : '開始上傳'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== Modal 4：線上檔案預覽 ==================== */}
      {previewFile && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="font-bold text-sm truncate">{previewFile.name}</div>
                <div className="text-[11px] text-slate-400">
                  {previewFile.folderKey} · {formatFileSize(previewFile.sizeBytes)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadFile(previewFile)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Download size={13} /> 下載原檔
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 overflow-hidden flex items-center justify-center">
              {['PNG', 'JPG', 'JPEG'].includes(previewFile.ext.toUpperCase()) ? (
                <img
                  src={`/api/knowledge-base/file?path=${encodeURIComponent(previewFile.relativePath)}&download=0`}
                  alt={previewFile.name}
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <iframe
                  title={previewFile.name}
                  src={`/api/knowledge-base/file?path=${encodeURIComponent(previewFile.relativePath)}&download=0`}
                  className="w-full h-full border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== Modal 5：土木 / 鋼構 / 機電 3D 工程詳圖演示 ==================== */}
      {discipline3DModalTarget && (
        <EngineeringDiscipline3DModal
          initialDiscipline={discipline3DModalTarget}
          onClose={() => setDiscipline3DModalTarget(null)}
          onOpenUploadModal={disc => {
            setDiscipline3DModalTarget(null);
            openUploadModal(disc);
          }}
          onFilterFilesByDiscipline={disc => {
            setDiscipline3DModalTarget(null);
            setSelectedDisciplineId(disc);
            setSelectedFolderKey('ALL');
          }}
        />
      )}
    </div>
  );
};

export default DesignKnowledgeBase;
