import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import { canModifyRecord, usePermission } from '../utils/permissions';
import RequirementForm from './crm/RequirementForm';
import ProjectTimeline from '../components/ProjectTimeline';
import DispatchOrdersTab from '../components/DispatchOrdersTab';
import { ArrowLeft, Clock, Calendar, User, FileText, Plus, Edit2, Trash2, Paperclip, Building2, AlignLeft, CheckCircle2, UploadCloud, File as FileIcon, Download, GripVertical } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import ProjectWorkflowTab from '../components/ProjectWorkflowTab';

const TASK_CATALOG = [
  {
    department: '業務部+預算組+法務部',
    tasks: [
      '接到專案', '現場測量 協作:設計部', '評估是否成案', '蒐集資訊', 
      '合約擬定 (請款節點/施作項目) 協作:法務部', '報價單/預算書 協作:預算組+採購組', 
      '施工規範 施工進度表 勞安衛計畫書 協作:工務部', '合約書用印 協作:法務部', 
      '業主確認是否簽約', '專案成立', '各部門開始處理該專案'
    ]
  },
  {
    department: '設計部',
    tasks: [
      '現場測量 協作:業務部', '專案成立', '測量成果圖', '業主確認是否無誤', 
      '結構計算書', '技師確認是否無誤', '簽證圖', '建模', '板材圖面', 
      '一次加工圖面', '雷射切割', '鋼板一次', '二次加工圖', 'BOM表', '工程圖說'
    ]
  },
  {
    department: '採購組+倉管組',
    tasks: [
      '施工進度表+BOM表 施工規範+預算書 協作:工務+設計+預算組', '材料庫存盤點 協作:倉管', 
      '工具盤點', '確認採購排程 (對應現場進度) 協作:工務部', '請購作業', 
      '出貨 現場or廠內加工or倉庫協助出貨'
    ]
  },
  {
    department: '鋼構部',
    tasks: [
      '一二次加工圖+雷射切割機程式碼+施工規範+派工單 協作:設計部+工務部', '進料 協作:採購', 
      '鋼構部圖面審核', '是否無異常', '一次加工 鋼板、H鋼 (零件加工)', '自檢 是否無異常', 
      '二次加工 (構件製造)', '工務抽檢 是否無異常', '鍍鋅作業', '出貨至工程現場'
    ]
  },
  {
    department: '工務部',
    tasks: [
      '工程圖說+施工進度表+施工規範+BOM表 協作:設計部', '工程發包', '現場派工/施工', 
      '施工查驗', '完工並聯'
    ]
  },
  {
    department: '所有部門',
    tasks: [
      '竣工', '竣工報告書', '專案成本結算', '結案會議', '後續運維計畫'
    ]
  }
];

const EXECUTION_BOOK_ITEMS = [
  { indexLabel: '一', category: '合約', departments: ['業務部', '法務部'], legacyAliases: ['合約', '一、合約'] },
  { indexLabel: '二', category: '預算書', departments: ['預算組'], legacyAliases: ['預算書', '二、預算書'] },
  { indexLabel: '三', category: '施工計畫', departments: ['工務部'], legacyAliases: ['施工計畫', '三、施工計畫', '施工規範', '施工進度表', '施工品檢表', '施工自主檢查表'] },
  { indexLabel: '四', category: '採購計畫', departments: ['採購'], legacyAliases: ['採購計畫', '四、採購計畫', '追加項目'] },
  { indexLabel: '五', category: '結構計算書', departments: ['工務部'], legacyAliases: ['結構計算書', '五、結構計算書', '結構計算書及圖說', '結構簽證'] },
  { indexLabel: '六', category: '加工圖面', departments: ['設計部'], legacyAliases: ['加工圖面', '六、加工圖面'] },
  { indexLabel: '七', category: '機電', departments: ['設計部'], legacyAliases: ['機電', '七、機電', '機電圖面', '機電施工圖'] },
  { indexLabel: '八', category: 'Bom表', departments: ['設計部'], legacyAliases: ['Bom表', 'BOM表', '七、Bom表', '八、Bom表', '八、BOM表'] },
  { indexLabel: '九', category: '內部異常單', departments: [''], legacyAliases: ['內部異常單', '八、內部異常單', '九、內部異常單'] },
];

const FILE_CATEGORIES = EXECUTION_BOOK_ITEMS.map(item => item.category);

const ProjectDetails = () => {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const { token, user } = useAuthStore();
  const navigate = useNavigate();

  const handleDeleteLog = async (log: any) => {
    if (!window.confirm('確定要刪除此紀錄嗎？此動作無法復原！')) return;
    try {
      const endpoint = log._logType === 'toolbox' ? `/api/toolbox-meetings/${log.id}` : `/api/labor-reports/${log.id}`;
      await axios.delete(endpoint, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchProject(); // refresh data
    } catch (error: any) {
      alert(error.response?.data?.error || '刪除失敗');
    }
  };


  const [activeTab, setActiveTab] = useState<'requirements' | 'logs' | 'tasks' | 'performance' | 'files' | 'work_items' | 'workflow'>('tasks');
  const [logSubTab, setLogSubTab] = useState<'ONSITE' | 'MANUFACTURING'>('ONSITE');
  const [tasks, setTasks] = useState<any[]>([]);
  const [workItemsConfig, setWorkItemsConfig] = useState<any>({});
  const [newCategoryName, setNewCategoryName] = useState('');
  
  // Initialize config when project loads
  useEffect(() => {
    if (project && project.work_items_config && !Array.isArray(project.work_items_config)) {
      setWorkItemsConfig(project.work_items_config);
    } else if (project) {
      setWorkItemsConfig({});
    }
  }, [project]);

  // 即時依據「施工細項設定 (workItemsConfig)」結合「現場報工 (ONSITE logs)」計算單項與整體工程進度
  const liveWorkItemsProgress = useMemo(() => {
    const normalizeKey = (s: any) =>
      String(s || '')
        .replace(/\s*\(數量:\s*[^)]*\)/g, '')
        .split(/\s*\((?:圖號:|規格:|長度:|材質:)/)[0]
        .trim();

    const entriesMap = new Map<
      string,
      {
        key: string;
        category: string;
        name: string;
        accumulated: number;
        targetNum: number;
        unit: string;
        isPct: boolean;
        unitSuffix: string;
        pct: number;
      }
    >();
    const orderedKeys: string[] = [];

    if (workItemsConfig && typeof workItemsConfig === 'object' && !Array.isArray(workItemsConfig)) {
      Object.entries(workItemsConfig).forEach(([rawCat, rawList]) => {
        const cat = String(rawCat || '').trim() || '未分類';
        if (!Array.isArray(rawList)) return;
        rawList.forEach((cfgItem: any) => {
          const rawName = String(cfgItem?.name || '').trim();
          const normName = normalizeKey(rawName);
          if (!normName) return;
          const key = `${cat}::${normName}`;
          const rawQtyStr = String(cfgItem?.contractQuantity ?? '').trim();
          const rawQtyNum = parseFloat(rawQtyStr.replace(/[,%]/g, ''));
          const unit = String(cfgItem?.unit || '').trim();
          const isPct =
            rawQtyStr.includes('%') || unit === '%' || Number.isNaN(rawQtyNum) || rawQtyNum <= 0;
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
              unitSuffix,
              pct: 0,
            });
            orderedKeys.push(key);
          }
        });
      });
    }

    const hasConfiguredItems = orderedKeys.length > 0;
    const onsiteLogs = (logs || []).filter(
      l => (l._logType === 'labor' || !l._logType) && (l.module_type || 'ONSITE') === 'ONSITE'
    );

    onsiteLogs.forEach(log => {
      if (!log.work_items) return;
      let parsed: any[] = [];
      try {
        parsed = typeof log.work_items === 'string' ? JSON.parse(log.work_items) : log.work_items;
      } catch {
        parsed = [];
      }
      if (!Array.isArray(parsed)) return;

      const reportCats = String(log.work_category || '')
        .split('、')
        .map(s => s.trim())
        .filter(Boolean);

      parsed.forEach(wi => {
        if (!wi || !wi.name) return;
        const normName = normalizeKey(wi.name);
        if (!normName) return;
        const wiCat = String(wi.category || reportCats[0] || '工程').trim();
        const val = parseFloat(String(wi.progress ?? '').replace(/[,%]/g, ''));
        const addVal = Number.isNaN(val) ? 0 : val;

        if (hasConfiguredItems) {
          let matched = entriesMap.get(`${wiCat}::${normName}`);
          if (!matched) {
            const cands = orderedKeys
              .map(k => entriesMap.get(k)!)
              .filter(e => normalizeKey(e.name) === normName);
            if (cands.length === 1) {
              matched = cands[0];
            } else if (cands.length > 1) {
              matched =
                cands.find(e => reportCats.includes(e.category)) ||
                cands.find(e => wiCat && (e.category.includes(wiCat) || wiCat.includes(e.category)));
            }
          }
          if (matched) {
            matched.accumulated = Math.round((matched.accumulated + addVal) * 100) / 100;
          }
        } else {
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
              unitSuffix: isPct ? '%' : '',
              pct: 0,
            });
            orderedKeys.push(fallbackKey);
          }
          const entry = entriesMap.get(fallbackKey)!;
          entry.accumulated = Math.round((entry.accumulated + addVal) * 100) / 100;
          entry.targetNum = targetNum;
          entry.isPct = isPct;
          entry.unitSuffix = isPct ? '%' : '';
        }
      });
    });

    const itemByKey: Record<string, any> = {};
    const allItems = orderedKeys.map(k => {
      const it = entriesMap.get(k)!;
      const pct =
        it.targetNum > 0
          ? Math.min(100, Math.round((it.accumulated / it.targetNum) * 1000) / 10)
          : 0;
      const updated = { ...it, pct };
      itemByKey[k] = updated;
      return updated;
    });

    const totalCount = allItems.length;
    const completedCount = allItems.filter(i => i.pct >= 100).length;
    const overallPct =
      totalCount > 0
        ? Math.min(100, Math.round((allItems.reduce((s, i) => s + i.pct, 0) / totalCount) * 10) / 10)
        : project?.progress_pct || 0;

    return {
      hasConfiguredItems,
      totalCount,
      completedCount,
      overallPct,
      itemByKey,
      normalizeKey,
    };
  }, [workItemsConfig, logs, project?.progress_pct]);

  const handleAddCategory = (catName?: string) => {
    const targetName = (catName ?? newCategoryName).trim();
    if (!targetName) {
      return alert('請輸入類別名稱');
    }
    if (workItemsConfig[targetName]) {
      return alert(`「${targetName}」類別已存在`);
    }
    setWorkItemsConfig({
      ...workItemsConfig,
      [targetName]: []
    });
    if (!catName) setNewCategoryName('');
  };

  const handleDeleteCategory = (category: string) => {
    const items = workItemsConfig[category] || [];
    if (items.length > 0 && !window.confirm(`確定要刪除「${category}」類別及其底下的 ${items.length} 個工項嗎？`)) {
      return;
    }
    const newConfig = { ...workItemsConfig };
    delete newConfig[category];
    setWorkItemsConfig(newConfig);
  };

  const handleSaveWorkItems = async () => {
    try {
      await axios.put(`/api/projects/${id}/work-items`, { work_items_config: workItemsConfig }, { headers: { Authorization: `Bearer ${token}` } });
      setProject((prev: any) => prev ? { ...prev, work_items_config: workItemsConfig } : prev);
      alert('施工細項設定已儲存！報工表單將自動套用此設定。');
    } catch (err) {
      alert('儲存失敗');
    }
  };

  const handleDownloadWorkItemsTemplate = async () => {
    try {
      const res = await axios.get('/api/projects/work-items-template', {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', '施工細項匯入範本.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('下載範本失敗');
    }
  };

  const handleImportWorkItemsExcel = async (file: File, targetCategory?: string) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('current_config', JSON.stringify(workItemsConfig));
      if (targetCategory || newCategoryName.trim()) {
        formData.append('default_category', targetCategory || newCategoryName.trim());
      }

      const res = await axios.post(`/api/projects/${id}/work-items/import`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });

      const updatedConfig = res.data.work_items_config;
      setWorkItemsConfig(updatedConfig);
      setProject((prev: any) => prev ? { ...prev, work_items_config: updatedConfig } : prev);
      const newCats = res.data.newCategories || [];
      alert(
        `成功匯入 ${res.data.importedCount} 項工作細項！${
          newCats.length > 0 ? `\n已自動新增類別：${newCats.join('、')}` : ''
        }`
      );
    } catch (err: any) {
      alert(err.response?.data?.error || '匯入失敗：請確認 Excel 格式是否符合規定（必須包含：工項名稱、契約數量、單位、開始日期、結束日期）');
    }
  };

  const [contributionData, setContributionData] = useState<any>(null);
  const [projectFiles, setProjectFiles] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [projectWorkflow, setProjectWorkflow] = useState<any>(null);

  // File Modal & Drag-and-Drop State
  const [isFileModalOpen, setIsFileModalOpen] = useState(false);
  const [fileCategory, setFileCategory] = useState(FILE_CATEGORIES[0]);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [fileSubmitError, setFileSubmitError] = useState('');
  const [draggingFileId, setDraggingFileId] = useState<string | null>(null);
  const [dragOverCategory, setDragOverCategory] = useState<string | null>(null);
  const [moveBannerMsg, setMoveBannerMsg] = useState<string>('');

  // 開案執行書「目錄核定表」三階段狀態 (NONE: 核定 -> PENDING_UPLOAD: 待核定上傳 -> APPROVED: 已核定)
  const [tocApproval, setTocApproval] = useState<{
    status: 'NONE' | 'PENDING_UPLOAD' | 'APPROVED';
    initiatedBy?: string | null;
    initiatedAt?: string | null;
    approvedFile?: any | null;
  }>({ status: 'NONE', approvedFile: null });
  const [isStartingTocApproval, setIsStartingTocApproval] = useState(false);
  const [isTocUploadModalOpen, setIsTocUploadModalOpen] = useState(false);
  const [tocSignedFile, setTocSignedFile] = useState<File | null>(null);
  const [isUploadingTocSigned, setIsUploadingTocSigned] = useState(false);
  const [tocUploadError, setTocUploadError] = useState('');

  const perm = usePermission('projects');
  const canManageExecutionBookFiles = perm.canUpdate;

  // Task Modal State
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskFormData, setTaskFormData] = useState({ name: '', description: '', estimated_hours: '', weight: '1', status: '未開始', workflow_node_id: '', assignee_ids: [] as string[] });
  const [taskSubmitError, setTaskSubmitError] = useState('');

  // Work Log Modal State
  const [isWorkLogModalOpen, setIsWorkLogModalOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [workLogFormData, setWorkLogFormData] = useState({ work_date: new Date().toISOString().slice(0, 10), logged_hours: '', description: '' });
  const [workLogSubmitError, setWorkLogSubmitError] = useState('');

  // Daily Log Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState<any>(null);
  const [formData, setFormData] = useState({
    task_item: '', sub_task: '', start_time: '', est_end_time: '', act_end_time: '', est_days: '',
  });
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);

  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file));
    setPreviewUrls(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [files]);
  const [submitError, setSubmitError] = useState('');

  // Edit Project Modal State
  const [isEditProjectModalOpen, setIsEditProjectModalOpen] = useState(false);
  const [editProjectData, setEditProjectData] = useState<any>({});
  const [projectSubmitError, setProjectSubmitError] = useState('');

  const fetchData = async () => {
    try {
      const [projectRes, toolboxRes, laborRes, tasksRes, contribRes, filesRes, tocApprovalRes, tplRes, wfRes] = await Promise.all([
        axios.get(`/api/projects/${id}`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`/api/toolbox-meetings?project_id=${id}`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`/api/labor-reports?project_id=${id}`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`/api/tasks?project_id=${id}`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`/api/projects/${id}/contribution`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: null })),
        axios.get(`/api/projects/${id}/files`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: [] })),
        axios.get(`/api/projects/${id}/files/toc-approval`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: { status: 'NONE', approvedFile: null } })),
        axios.get(`/api/workflows/templates`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: [] })),
        axios.get(`/api/projects/${id}/workflow`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: null }))
      ]);
      setProject(projectRes.data);
      
      const mergedLogs = [
        ...(toolboxRes.data || []).map((t: any) => ({ ...t, _logType: 'toolbox', _date: t.record_date })),
        ...(laborRes.data || []).map((l: any) => ({ ...l, _logType: 'labor', _date: l.report_date }))
      ].sort((a, b) => new Date(b._date).getTime() - new Date(a._date).getTime());
      
      setLogs(mergedLogs);
      setTasks(tasksRes.data);
      setContributionData(contribRes.data);
      setProjectFiles(filesRes.data);
      if (tocApprovalRes?.data) {
        setTocApproval(tocApprovalRes.data);
      }
      setTemplates(tplRes.data || []);
      setProjectWorkflow(wfRes.data);
      
      // Fetch users for assignment dropdowns
      try {
        const usersRes = await axios.get('/api/users', { headers: { Authorization: `Bearer ${token}` } });
        setUsers(usersRes.data);
      } catch(e) {
        // Ignored if user doesn't have permission to list users
      }
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (id && token) fetchData();
  }, [id, token]);

  const openEditProjectModal = () => {
    setEditProjectData({
      project_code: project.project_code || '',
      name: project.name || '',
      status: project.status || '評估中',
      owner: project.owner || '',
      capacity: project.capacity || '',
      address: project.address || '',
      content: project.content || '',
      start_date: project.start_date ? new Date(project.start_date).toISOString().slice(0, 10) : '',
      target_date: project.target_date ? new Date(project.target_date).toISOString().slice(0, 10) : '',
      sales_rep_id: project.sales_rep_id || '',
      eng_rep_id: project.eng_rep_id || '',
      design_rep_id: project.design_rep_id || '',
      procurement_rep_id: project.procurement_rep_id || '',
      steel_rep_id: project.steel_rep_id || '',
      template_id: projectWorkflow?.template_id || ''
    });
    setProjectSubmitError('');
    setIsEditProjectModalOpen(true);
  };

  const handleEditProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProjectSubmitError('');
    try {
      const payload = {
        ...editProjectData,
        start_date: editProjectData.start_date ? new Date(editProjectData.start_date).toISOString() : null,
        target_date: editProjectData.target_date ? new Date(editProjectData.target_date).toISOString() : null,
        sales_rep_id: editProjectData.sales_rep_id || null,
        eng_rep_id: editProjectData.eng_rep_id || null,
        design_rep_id: editProjectData.design_rep_id || null,
        procurement_rep_id: editProjectData.procurement_rep_id || null,
        steel_rep_id: editProjectData.steel_rep_id || null,
        template_id: editProjectData.template_id || null
      };
      await axios.put(`/api/projects/${id}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsEditProjectModalOpen(false);
      fetchData();
    } catch (error: any) {
      setProjectSubmitError(error.response?.data?.error || '更新專案失敗');
    }
  };

  const openCreateLogModal = () => {
    setSelectedLog(null);
    setFormData({ task_item: '', sub_task: '', start_time: '', est_end_time: '', act_end_time: '', est_days: '' });
    setFiles([]);
    setIsModalOpen(true);
  };

  const openEditLogModal = (log: any) => {
    setSelectedLog(log);
    setFormData({
      task_item: log.task_item || '',
      sub_task: log.sub_task || '',
      start_time: log.start_time ? new Date(log.start_time).toISOString().slice(0, 16) : '',
      est_end_time: log.est_end_time ? new Date(log.est_end_time).toISOString().slice(0, 16) : '',
      act_end_time: log.act_end_time ? new Date(log.act_end_time).toISOString().slice(0, 16) : '',
      est_days: log.est_days || '',
    });
    setFiles([]);
    setIsModalOpen(true);
  };

  const handleLogDelete = async (logId: string) => {
    if (!window.confirm('確定要刪除此工作日誌嗎？')) return;
    try {
      await axios.delete(`/api/logs/${logId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || '刪除失敗');
    }
  };

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    
    const payload = new FormData();
    payload.append('project_id', id as string);
    Object.entries(formData).forEach(([key, value]) => {
      if (value) payload.append(key, value);
    });
    if (files.length > 0) {
      files.forEach(f => payload.append('attachments', f));
    }

    try {
      if (selectedLog) {
        await axios.put(`/api/logs/${selectedLog.id}`, payload, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' }
        });
      } else {
        await axios.post(`/api/logs`, payload, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' }
        });
      }
      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      setSubmitError(error.response?.data?.error || '儲存日誌失敗');
    }
  };

  const handleTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTaskSubmitError('');
    try {
      await axios.post('/api/tasks', { ...taskFormData, project_id: id }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsTaskModalOpen(false);
      setTaskFormData({ name: '', description: '', estimated_hours: '', weight: '1', status: '未開始', workflow_node_id: '', assignee_ids: [] });
      fetchData();
    } catch (error: any) {
      setTaskSubmitError(error.response?.data?.error || '建立任務失敗');
    }
  };

  const handleWorkLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWorkLogSubmitError('');
    try {
      await axios.post('/api/work-logs', { ...workLogFormData, task_id: selectedTaskId, project_id: id }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsWorkLogModalOpen(false);
      setWorkLogFormData({ work_date: new Date().toISOString().slice(0, 10), logged_hours: '', description: '' });
      fetchData();
    } catch (error: any) {
      setWorkLogSubmitError(error.response?.data?.error || '新增工時失敗');
    }
  };

  const [isExportingBookPdf, setIsExportingBookPdf] = useState(false);
  const [exportProgress, setExportProgress] = useState({
    percent: 0,
    step: '準備啟動 PDF 整合引擎...',
    detail: '',
    currentIndex: -1
  });

  const openFileUploadForCategory = (category: string) => {
    setFileCategory(category);
    setUploadFiles([]);
    setFileSubmitError('');
    setIsFileModalOpen(true);
  };

  // Step 1: 按下「核定」-> 狀態變更為「待核定上傳」並自動下載 目錄核定表.docx
  const handleStartTocApproval = async () => {
    if (!id || isStartingTocApproval) return;
    setIsStartingTocApproval(true);
    try {
      const response = await axios.post(
        `/api/projects/${id}/files/toc-approval/start`,
        {},
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: 'blob',
        }
      );
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${project?.project_code || 'Project'}_目錄核定表.docx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setTocApproval(prev => ({
        ...prev,
        status: prev.approvedFile ? 'APPROVED' : 'PENDING_UPLOAD',
      }));
      setMoveBannerMsg(
        '已下載「目錄核定表.docx」！請交由各部門人員簽名並掃描成 PDF 後，點擊「待核定上傳」完成歸檔。'
      );
    } catch (error: any) {
      alert('下載目錄核定表失敗，請稍後再試');
    } finally {
      setIsStartingTocApproval(false);
    }
  };

  const handleRedownloadTocTemplate = async () => {
    if (!id) return;
    try {
      const response = await axios.get(`/api/projects/${id}/files/toc-approval/template`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${project?.project_code || 'Project'}_目錄核定表.docx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('下載空白目錄核定表失敗');
    }
  };

  // Step 2: 按下「待核定上傳」並上傳簽名掃描檔 -> 自動變為「已核定」
  const handleUploadSignedToc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    if (!tocSignedFile) {
      setTocUploadError('請選擇已簽名掃描之 PDF 檔案');
      return;
    }
    setTocUploadError('');
    setIsUploadingTocSigned(true);
    const formData = new FormData();
    formData.append('file', tocSignedFile);
    try {
      const res = await axios.post(`/api/projects/${id}/files/toc-approval/upload`, formData, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
      });
      setTocApproval({
        status: 'APPROVED',
        approvedFile: res.data.approvedFile,
      });
      setTocSignedFile(null);
      setIsTocUploadModalOpen(false);
      setMoveBannerMsg(
        `已完成簽名目錄核定表「${res.data.approvedFile?.file_name || ''}」上傳！匯出整份執行書 PDF 時將自動替換目錄頁。`
      );
    } catch (error: any) {
      setTocUploadError(error.response?.data?.error || '上傳目錄核定表失敗');
    } finally {
      setIsUploadingTocSigned(false);
    }
  };

  const handleExportExecutionBookPdf = async () => {
    if (!id) return;
    setIsExportingBookPdf(true);
    setExportProgress({
      percent: 5,
      step: '正在啟動 PDF 整合引擎...',
      detail: '準備產生開案執行書封面與目錄頁',
      currentIndex: -1
    });

    const pollInterval = window.setInterval(async () => {
      try {
        const progRes = await axios.get(`/api/projects/${id}/files/export-progress`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (progRes.data && typeof progRes.data.percent === 'number') {
          setExportProgress(prev => ({
            percent: Math.max(prev.percent, progRes.data.percent),
            step: progRes.data.step || prev.step,
            detail: progRes.data.detail || prev.detail,
            currentIndex: typeof progRes.data.currentIndex === 'number' ? progRes.data.currentIndex : prev.currentIndex
          }));
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 350);

    try {
      const response = await axios.get(`/api/projects/${id}/files/export-pdf`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob'
      });
      window.clearInterval(pollInterval);
      setExportProgress({
        percent: 100,
        step: '整合完成！正在下載 PDF 檔案...',
        detail: `${project?.project_code || 'Project'}_開案執行書.pdf`,
        currentIndex: 8
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${project?.project_code || 'Project'}_開案執行書.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      await new Promise(resolve => setTimeout(resolve, 650));
    } catch (error: any) {
      window.clearInterval(pollInterval);
      alert('匯出開案執行書 PDF 失敗，請稍後再試');
    } finally {
      window.clearInterval(pollInterval);
      setIsExportingBookPdf(false);
    }
  };

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadFiles.length === 0) return setFileSubmitError('請至少選擇一個檔案');
    setFileSubmitError('');
    setIsUploadingFiles(true);
    const formData = new FormData();
    formData.append('category', fileCategory);
    uploadFiles.forEach(file => {
      formData.append('files', file);
    });
    try {
      await axios.post(`/api/projects/${id}/files`, formData, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' }
      });
      setIsFileModalOpen(false);
      setUploadFiles([]);
      fetchData();
    } catch (error: any) {
      setFileSubmitError(error.response?.data?.error || '上傳失敗');
    } finally {
      setIsUploadingFiles(false);
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!window.confirm('確定刪除此檔案？')) return;
    try {
      await axios.delete(`/api/projects/${id}/files/${fileId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || '刪除失敗');
    }
  };

  const handleMoveFileToCategory = async (fileId: string, targetCategory: string) => {
    if (!canManageExecutionBookFiles) return;
    const targetFile = projectFiles.find((f: any) => f.id === fileId);
    const targetItemMeta = EXECUTION_BOOK_ITEMS.find(it => it.category === targetCategory);
    if (!targetFile || !targetItemMeta) return;
    if (targetItemMeta.legacyAliases.includes(targetFile.category)) return;

    // 樂觀更新畫面，讓拖曳切換零延遲
    const prevFiles = [...projectFiles];
    setProjectFiles((curr: any[]) =>
      curr.map(f => (f.id === fileId ? { ...f, category: targetCategory } : f))
    );

    try {
      const res = await axios.patch(
        `/api/projects/${id}/files/${fileId}/move`,
        { category: targetCategory },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setProjectFiles((curr: any[]) => curr.map(f => (f.id === fileId ? res.data : f)));
      setMoveBannerMsg(
        `已將「${targetFile.file_name}」移至【項次${targetItemMeta.indexLabel}：${targetCategory}】`
      );
      setTimeout(() => setMoveBannerMsg(''), 3500);
    } catch (error: any) {
      setProjectFiles(prevFiles);
      alert(error.response?.data?.error || '變更檔案目錄失敗');
    }
  };

  if (!project) return <div className="p-8 text-center text-slate-500">載入中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-4">
        <button onClick={() => navigate('/projects')} className="p-2 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors shrink-0">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg sm:text-2xl font-bold text-slate-800 break-words min-w-0 flex-1">{project.project_code} - {project.name}</h1>
        <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-xs sm:text-sm font-medium shrink-0">{project.status}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 sm:gap-6">
        {/* Project Info */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-5 space-y-4 lg:col-span-1 min-w-0">
          <div className="flex justify-between items-center border-b pb-2">
            <h3 className="text-lg font-semibold text-slate-800">專案資訊</h3>
            <button onClick={openEditProjectModal} className="text-blue-600 hover:text-blue-800 text-sm font-medium flex items-center gap-1">
              <Edit2 size={14} /> 編輯資訊
            </button>
          </div>
          
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 flex items-center gap-2"><Building2 size={16}/> 業主</span>
              <span className="font-medium">{project.owner || '未填寫'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 flex items-center gap-2"><Calendar size={16}/> 發起日期</span>
              <span className="font-medium">{project.start_date ? new Date(project.start_date).toLocaleDateString() : '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 flex items-center gap-2"><Calendar size={16}/> 預計結束</span>
              <span className="font-medium">{project.target_date ? new Date(project.target_date).toLocaleDateString() : '-'}</span>
            </div>

            {/* 案場整體工程進度 (依施工細項設定 × 報工累積進度) */}
            <div className="pt-2.5 pb-1 border-t border-slate-100 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">整體工程進度</span>
                <span className="font-mono font-extrabold text-teal-700">
                  {liveWorkItemsProgress.overallPct}%
                  {liveWorkItemsProgress.totalCount > 0
                    ? ` (${liveWorkItemsProgress.completedCount}/${liveWorkItemsProgress.totalCount} 項)`
                    : ''}
                </span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    liveWorkItemsProgress.overallPct >= 100 ? 'bg-emerald-500' : 'bg-teal-600'
                  }`}
                  style={{ width: `${Math.min(100, liveWorkItemsProgress.overallPct)}%` }}
                />
              </div>
            </div>

            <div className="pt-2 pb-1 border-t border-slate-100"><span className="text-slate-600 font-medium">各部門負責人</span></div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 pl-1">
              <div className="flex flex-col">
                <span className="text-xs text-slate-400">業務部</span>
                <span className="font-medium text-slate-700">{project.salesRep?.name || '未指派'}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-slate-400">工程研發部 (設計)</span>
                <span className="font-medium text-slate-700">{project.designRep?.name || '未指派'}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-slate-400">採購組</span>
                <span className="font-medium text-slate-700">{project.procurementRep?.name || '未指派'}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-slate-400">工務部</span>
                <span className="font-medium text-slate-700">{project.engRep?.name || '未指派'}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs text-slate-400">鋼構部</span>
                <span className="font-medium text-slate-700">{project.steelRep?.name || '未指派'}</span>
              </div>
            </div>

            <div className="pt-2">
              <span className="text-slate-500 flex items-center gap-2 mb-1"><AlignLeft size={16}/> 專案內容</span>
              <p className="text-slate-700 bg-slate-50 p-3 rounded-lg text-sm whitespace-pre-wrap">{project.content || '無內容摘要'}</p>
            </div>
          </div>
        </div>

        {/* Right side content (Tabs) */}
        <div className="lg:col-span-3 space-y-4 min-w-0">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-2 flex gap-1.5 sm:gap-2 overflow-x-auto max-w-full">
            {/* <button onClick={() => setActiveTab('workflow')} className={`px-3 sm:px-4 py-2 whitespace-nowrap rounded-lg text-xs sm:text-sm font-medium transition-colors shrink-0 sm:flex-1 ${activeTab === 'workflow' ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>專案工作流</button> */}
            <button onClick={() => setActiveTab('requirements')} className={`px-3 sm:px-4 py-2 whitespace-nowrap rounded-lg text-xs sm:text-sm font-medium transition-colors shrink-0 sm:flex-1 ${activeTab === 'requirements' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>客戶需求單</button>
            <button onClick={() => setActiveTab('logs')} className={`px-3 sm:px-4 py-2 whitespace-nowrap rounded-lg text-xs sm:text-sm font-medium transition-colors shrink-0 sm:flex-1 ${activeTab === 'logs' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>施工日誌</button>
            <button onClick={() => setActiveTab('tasks')} className={`px-3 sm:px-4 py-2 whitespace-nowrap rounded-lg text-xs sm:text-sm font-medium transition-colors shrink-0 sm:flex-1 ${activeTab === 'tasks' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>任務與工時</button>
            <button onClick={() => setActiveTab('performance')} className={`px-3 sm:px-4 py-2 whitespace-nowrap rounded-lg text-xs sm:text-sm font-medium transition-colors shrink-0 sm:flex-1 ${activeTab === 'performance' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>生產派工</button>
            <button onClick={() => setActiveTab('files')} className={`px-3 sm:px-4 py-2 whitespace-nowrap rounded-lg text-xs sm:text-sm font-medium transition-colors shrink-0 sm:flex-1 ${activeTab === 'files' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>開案執行書</button>
            <button onClick={() => setActiveTab('work_items')} className={`px-3 sm:px-4 py-2 whitespace-nowrap rounded-lg text-xs sm:text-sm font-medium transition-colors shrink-0 sm:flex-1 ${activeTab === 'work_items' ? 'bg-teal-50 text-teal-700 font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>施工細項設定</button>
            <button onClick={() => setActiveTab('timeline')} className={`px-3 sm:px-4 py-2 whitespace-nowrap rounded-lg text-xs sm:text-sm font-medium transition-colors shrink-0 sm:flex-1 ${activeTab === 'timeline' ? 'bg-teal-50 text-teal-700 font-bold' : 'text-slate-600 hover:bg-slate-50'}`}>專案時間軸</button>
          </div>

          {/* activeTab === 'workflow' && (
            <ProjectWorkflowTab projectId={id || ''} key={projectWorkflow?.id || 'empty'} />
          ) */}

          {/* 需求單 Tab */}
          {activeTab === 'requirements' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
              <h3 className="text-lg font-bold text-slate-800 mb-6">客戶需求表 (唯讀)</h3>
              {project.requirementTicket ? (
                <div className="h-[600px] overflow-auto">
                  <RequirementForm mode="view" initialData={project.requirementTicket} />
                </div>
              ) : (
                <div className="text-center text-slate-500 py-12 bg-slate-50 rounded-xl">
                  此專案未關聯任何客戶需求單
                </div>
              )}
            </div>
          )}

          {activeTab === 'logs' && (() => {
            const onsiteLogs = logs.filter(l => (l.module_type || 'ONSITE') === 'ONSITE');
            const manufacturingLogs = logs.filter(l => l.module_type === 'MANUFACTURING');
            const displayedLogs = logSubTab === 'MANUFACTURING' ? manufacturingLogs : onsiteLogs;

            return (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
              <div className="flex flex-wrap justify-between items-center gap-4 mb-5">
                <div>
                  <h3 className="text-lg font-semibold text-slate-800">施工日誌</h3>
                  <p className="text-xs text-slate-500 mt-0.5">切換檢視「現場報工」與「製造報工」日誌，皆支援匯出標準格式 Excel 與 PDF</p>
                </div>
                <button
                  onClick={() => navigate(logSubTab === 'MANUFACTURING' ? '/manufacturing' : '/onsite')}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg flex items-center gap-2 text-sm font-bold transition-colors cursor-pointer shadow-sm"
                >
                  <Plus size={16} /> 前往填寫{logSubTab === 'MANUFACTURING' ? '製造報工' : '現場報工'}
                </button>
              </div>

              {/* 現場報工 / 製造報工 子分頁切換 */}
              <div className="flex gap-2 p-1.5 bg-slate-100 rounded-xl mb-6 w-full sm:w-fit">
                <button
                  type="button"
                  onClick={() => setLogSubTab('ONSITE')}
                  className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    logSubTab === 'ONSITE'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>👷 現場報工</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs ${logSubTab === 'ONSITE' ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-600'}`}>
                    {onsiteLogs.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLogSubTab('MANUFACTURING')}
                  className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    logSubTab === 'MANUFACTURING'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>🏭 製造報工</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs ${logSubTab === 'MANUFACTURING' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'}`}>
                    {manufacturingLogs.length}
                  </span>
                </button>
              </div>

              <div className="space-y-4">
                {displayedLogs.map((log) => (
                  <div key={`${log._logType}-${log.id}`} className="border border-slate-200 rounded-lg p-4 hover:border-blue-300 transition-colors bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className={`px-2 py-1 text-xs font-bold rounded ${log._logType === 'toolbox' ? 'bg-indigo-100 text-indigo-700' : 'bg-teal-100 text-teal-700'}`}>
                          {log._logType === 'toolbox'
                            ? '工具箱會議'
                            : log.module_type === 'MANUFACTURING'
                            ? '製造報工日誌'
                            : '現場報工日誌'}
                        </span>
                        {log.dispatchOrder?.dispatch_no && (
                          <span className="px-2 py-0.5 text-xs font-bold font-mono bg-amber-50 text-amber-800 border border-amber-200 rounded">
                            派工單: {log.dispatchOrder.dispatch_no}
                          </span>
                        )}
                        <h4 className="font-bold text-slate-800">
                          {log.work_category}{log.module_type === 'MANUFACTURING' ? '' : '工程'}
                        </h4>
                      </div>
                      <div className="text-sm text-slate-600 space-y-1">
                        <p><strong className="text-slate-700">日期：</strong> {new Date(log._date).toLocaleDateString()}</p>
                        {log._logType === 'toolbox' ? (
                          <p><strong className="text-slate-700">宣導內容：</strong> {log.work_content}</p>
                        ) : (
                          <p><strong className="text-slate-700">明日規劃：</strong> {log.tomorrow_plan || '無'}</p>
                        )}
                        <p className="text-xs text-slate-400 mt-2">記錄人：{log.recorder?.name || '未知'}</p>
                      </div>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-2">
                                            {log._logType === 'toolbox' && (
                        <button 
                          onClick={async () => {
                            try {
                              const res = await axios.get(`/api/toolbox-meetings/${log.id}/export-pdf`, {
                                headers: { Authorization: `Bearer ${token}` },
                                responseType: 'blob'
                              });
                              const url = window.URL.createObjectURL(new Blob([res.data]));
                              const link = document.createElement('a');
                              link.href = url;
                              link.setAttribute('download', `工具箱會議-${new Date(log._date).toLocaleDateString().replace(/\//g, '')}.pdf`);
                              document.body.appendChild(link);
                              link.click();
                              link.remove();
                              window.URL.revokeObjectURL(url);
                            } catch (e) {
                              console.error(e);
                              alert('匯出 PDF 失敗');
                            }
                          }}
                          className="whitespace-nowrap px-4 py-2 bg-red-50 border border-red-200 rounded-lg text-red-700 font-bold hover:bg-red-100 hover:border-red-300 transition-colors shadow-sm flex items-center gap-2 text-sm"
                        >
                          <Download size={16} /> 匯出 PDF
                        </button>
                      )}
                      {log._logType === 'labor' && (() => {
                        const d = new Date(log._date);
                        const rocDate = `${d.getFullYear() - 1911}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
                        const siteName = (project?.name || log.project?.name || '').trim();
                        let parsedItems: any[] = [];
                        try {
                          parsedItems = typeof log.work_items === 'string' ? JSON.parse(log.work_items) : (Array.isArray(log.work_items) ? log.work_items : []);
                        } catch {}
                        const itemNames = Array.from(new Set(parsedItems.map((w: any) => (w?.name || '').trim()).filter(Boolean))).join('、');
                        const workPart = itemNames || (log.work_category ? `${log.work_category}工程` : '施工日誌');
                        const baseFileName = `${rocDate}${siteName}${workPart}`.replace(/[\\/:*?"<>|]/g, '_');

                        return (
                          <>
                            <button 
                              onClick={async () => {
                                try {
                                  const res = await axios.get(`/api/labor-reports/${log.id}/export`, {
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
                                } catch (e) {
                                  console.error(e);
                                  alert('匯出失敗');
                                }
                              }}
                              className="whitespace-nowrap px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 font-bold hover:bg-emerald-100 hover:border-emerald-300 transition-colors shadow-sm flex items-center gap-2 text-sm"
                            >
                              <Download size={16} /> 匯出 Excel
                            </button>
                            <button 
                              onClick={async () => {
                                try {
                                  const res = await axios.get(`/api/labor-reports/${log.id}/export-pdf`, {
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
                                } catch (e) {
                                  console.error(e);
                                  alert('匯出 PDF 失敗');
                                }
                              }}
                              className="whitespace-nowrap px-4 py-2 bg-red-50 border border-red-200 rounded-lg text-red-700 font-bold hover:bg-red-100 hover:border-red-300 transition-colors shadow-sm flex items-center gap-2 text-sm"
                            >
                              <Download size={16} /> 匯出 PDF
                            </button>
                          </>
                        );
                      })()}
                      <button 
                        onClick={() => navigate(`/${log.module_type === 'MANUFACTURING' ? 'manufacturing' : 'onsite'}?viewType=${log._logType}&viewId=${log.id}`)}
                        className="whitespace-nowrap px-4 py-2 bg-white border border-slate-300 rounded-lg text-slate-700 font-bold hover:bg-slate-50 hover:text-blue-600 hover:border-blue-300 transition-colors shadow-sm flex items-center gap-2 text-sm"
                      >
                        <FileText size={16} /> 檢視報表
                      </button>
                      {canModifyRecord(
                        user,
                        ['projects', log.module_type === 'MANUFACTURING' ? 'manufacturing' : 'onsite'],
                        'delete',
                        [log.recorder_id],
                      ) && (
                        <button 
                          onClick={() => handleDeleteLog(log)}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-200"
                          title="刪除"
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                
                {displayedLogs.length === 0 && (
                  <div className="text-center py-8 text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                    目前尚無{logSubTab === 'MANUFACTURING' ? '製造報工' : '現場報工'}日誌記錄
                  </div>
                )}
              </div>
            </div>
            );
          })()}

          {activeTab === 'tasks' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-semibold text-slate-800">專案任務</h3>
                <button onClick={() => setIsTaskModalOpen(true)} className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg flex items-center gap-2 text-sm font-medium transition-colors">
                  <Plus size={16} /> 新增任務
                </button>
              </div>
              {(() => {
                const unacceptedTasks = tasks.filter(task => {
                  const acceptedIds = task.accepted_by?.map((u: any) => u.id) || [];
                  const unacceptedUsers = task.assignees?.filter((a: any) => !acceptedIds.includes(a.id)) || [];
                  return unacceptedUsers.length > 0 && task.status !== '已完成';
                });
                
                const acceptedTasks = tasks.filter(task => {
                  const acceptedIds = task.accepted_by?.map((u: any) => u.id) || [];
                  const unacceptedUsers = task.assignees?.filter((a: any) => !acceptedIds.includes(a.id)) || [];
                  return unacceptedUsers.length === 0 || task.status === '已完成';
                });

                const renderTaskCard = (task: any) => (
                  <div key={task.id} className="border border-slate-200 rounded-lg p-4 hover:border-blue-300 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h4 className="font-medium text-slate-800 text-lg flex items-center gap-2">
                          {task.status === '已完成' && <CheckCircle2 size={16} className="text-green-500" />}
                          {task.name}
                        </h4>
                        <p className="text-sm text-slate-600 mt-1">{task.description}</p>
                        {(() => {
                          const acceptedIds = task.accepted_by?.map((u: any) => u.id) || [];
                          const unacceptedUsers = task.assignees?.filter((a: any) => !acceptedIds.includes(a.id)) || [];
                          if (unacceptedUsers.length > 0 && task.status !== '已完成') {
                            return (
                              <div className="mt-2 text-xs text-amber-600 font-medium bg-amber-50 px-2 py-1 rounded inline-block">
                                尚未接取: {unacceptedUsers.map((u:any) => u.name).join(', ')}
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${task.status === '已完成' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>{task.status}</span>
                    </div>
                    <div className="flex gap-4 mt-3 pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock size={14}/> 預估: {task.estimated_hours ? parseFloat(task.estimated_hours).toFixed(1) : '-'} hr
                      </span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock size={14}/> 實際: {task.workLogs?.reduce((sum: number, log: any) => sum + Number(log.logged_hours), 0).toFixed(1) || '0.0'} hr
                      </span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <AlignLeft size={14}/> 權重: {task.weight}
                      </span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <User size={14}/> 指派: {task.assignees?.map((a: any) => a.name).join(', ') || '未指派'}
                      </span>
                    </div>
                  </div>
                );

                return (
                  <div className="space-y-8">
                    {/* Unaccepted Tasks */}
                    <div>
                      <h4 className="font-bold text-slate-700 mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-amber-500"></span> 尚未接取任務 ({unacceptedTasks.length})
                      </h4>
                      <div className="space-y-4">
                        {unacceptedTasks.length > 0 ? unacceptedTasks.map(renderTaskCard) : (
                          <div className="text-center py-4 text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-300 text-sm">
                            無尚未接取之任務
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Accepted Tasks */}
                    <div>
                      <h4 className="font-bold text-slate-700 mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span> 已接取任務 ({acceptedTasks.length})
                      </h4>
                      <div className="space-y-4">
                        {acceptedTasks.length > 0 ? acceptedTasks.map(renderTaskCard) : (
                          <div className="text-center py-4 text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-300 text-sm">
                            目前無已接取之任務
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'performance' && (
            <DispatchOrdersTab project={project} />
          )}

          {activeTab === 'timeline' && (
          <ProjectTimeline project={project} workItemsConfig={workItemsConfig} logs={logs} />
        )}

        {activeTab === 'work_items' && (
  <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
    <div className="flex flex-wrap justify-between items-center gap-4 mb-4 border-b pb-4">
      <div>
        <h3 className="text-lg font-semibold text-slate-800">施工細項設定</h3>
        <p className="text-sm text-slate-500">
          預先設定本專案各類別需要進行報工的工項、契約數量與單位。支援 Excel 批次匯入（必填欄位：<span className="font-semibold text-slate-700">工項名稱、契約數量、單位、開始日期、結束日期</span>，可選填「類別」欄或以分頁名稱自動建立新類別）。
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleDownloadWorkItemsTemplate}
          className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
        >
          <Download size={16} className="text-slate-600" /> 下載 Excel 範本
        </button>
        <label className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer">
          <UploadCloud size={16} /> 從 Excel 匯入工作細項
          <input
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={e => {
              const file = e.target.files?.[0];
              if (file) {
                handleImportWorkItemsExcel(file);
                e.target.value = '';
              }
            }}
          />
        </label>
        <button onClick={handleSaveWorkItems} className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg font-bold shadow-sm text-sm cursor-pointer">
          儲存設定
        </button>
      </div>
    </div>

    {/* 案場整體工程進度總覽條 (依施工細項設定結合報工累積進度即時計算) */}
    <div className="bg-gradient-to-r from-teal-50 via-emerald-50/60 to-blue-50/50 border border-teal-200/80 rounded-xl p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-slate-800">案場整體工程進度（施工細項設定 × 報工累積進度）</span>
          <span className="text-xs font-semibold text-teal-800 bg-white/90 border border-teal-200 px-2.5 py-0.5 rounded-full">
            已完成 {liveWorkItemsProgress.completedCount} / 共 {liveWorkItemsProgress.totalCount} 項細項
          </span>
        </div>
        <span className="font-mono text-lg font-black text-teal-700 bg-white px-3 py-0.5 rounded-lg border border-teal-200 shadow-2xs">
          {liveWorkItemsProgress.overallPct}%
        </span>
      </div>
      <div className="w-full bg-slate-200/90 rounded-full h-3 overflow-hidden p-0.5">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            liveWorkItemsProgress.overallPct >= 100 ? 'bg-emerald-500' : 'bg-gradient-to-r from-teal-500 to-blue-600'
          }`}
          style={{ width: `${Math.min(100, liveWorkItemsProgress.overallPct)}%` }}
        />
      </div>
    </div>

    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
        <input
          type="text"
          value={newCategoryName}
          onChange={e => setNewCategoryName(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCategory();
            }
          }}
          placeholder="輸入新類別名稱 (例如：土木、水電、景觀...)"
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm outline-none focus:ring-2 focus:ring-teal-500 w-72"
        />
        <button
          type="button"
          onClick={() => handleAddCategory()}
          className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-1"
        >
          <Plus size={16} /> 新增類別
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span>快速新增常用類別：</span>
        {['土木', '機電', '模組', '鋼構'].map(preset => {
          const exists = Boolean(workItemsConfig[preset]);
          return (
            <button
              key={preset}
              type="button"
              disabled={exists}
              onClick={() => handleAddCategory(preset)}
              className={`px-2.5 py-1 rounded border font-medium transition-colors ${
                exists
                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-teal-500 hover:text-teal-600'
              }`}
            >
              + {preset}
            </button>
          );
        })}
      </div>
    </div>
    
    {Object.keys(workItemsConfig).length === 0 ? (
      <div className="text-center py-10 text-slate-500 bg-slate-50 rounded-lg border border-dashed border-slate-300">
        目前尚未建立任何工程類別，請由上方輸入或點擊快速新增類別後，再自行新增工項。
      </div>
    ) : (
      Object.keys(workItemsConfig).map(category => (
        <div key={category} className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-slate-100 p-3 font-bold text-slate-700 flex justify-between items-center">
            <span>{category} 類別</span>
            <div className="flex items-center gap-4">
              <label className="text-indigo-600 font-bold hover:underline text-sm cursor-pointer flex items-center gap-1">
                <UploadCloud size={14} /> 匯入 Excel 至此類別
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleImportWorkItemsExcel(file, category);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
              <button onClick={() => {
                const newConfig = { ...workItemsConfig };
                newConfig[category] = [...(newConfig[category] || []), { name: '', contractQuantity: 0, unit: '式', startDate: '', endDate: '' }];
                setWorkItemsConfig(newConfig);
              }} className="text-teal-600 font-bold hover:underline text-sm">+ 新增 {category} 工項</button>
              <button onClick={() => handleDeleteCategory(category)} className="text-red-500 hover:text-red-700 font-medium text-xs flex items-center gap-1">
                <Trash2 size={14} /> 刪除類別
              </button>
            </div>
          </div>
          <div className="overflow-x-auto w-full">
            <table className="w-max min-w-full text-left">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="p-3 text-slate-600 min-w-[180px] whitespace-nowrap">工項名稱</th>
                  <th className="p-3 text-slate-600 w-32 min-w-[110px] whitespace-nowrap">契約數量</th>
                  <th className="p-3 text-slate-600 w-24 min-w-[90px] whitespace-nowrap">單位</th>
                  <th className="p-3 text-slate-600 min-w-[200px] whitespace-nowrap">報工累積進度</th>
                  <th className="p-3 text-slate-600 w-40 min-w-[140px] whitespace-nowrap">開始日期</th>
                  <th className="p-3 text-slate-600 w-40 min-w-[140px] whitespace-nowrap">結束日期</th>
                  <th className="p-3 text-slate-600 text-center w-24 min-w-[80px] whitespace-nowrap">操作</th>
                </tr>
              </thead>
              <tbody>
                {(workItemsConfig[category] || []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-400 text-sm">
                      尚無工項，請點擊右上角「+ 新增 {category} 工項」自行建立
                    </td>
                  </tr>
                ) : (
                  (workItemsConfig[category] || []).map((item: any, idx: number) => {
                    const normItemName = liveWorkItemsProgress.normalizeKey(item.name);
                    const progStat = liveWorkItemsProgress.itemByKey[`${category}::${normItemName}`];
                    const itemPct = progStat ? progStat.pct : 0;
                    const itemAcc = progStat ? progStat.accumulated : 0;
                    const itemTarget = progStat ? progStat.targetNum : Number(item.contractQuantity) > 0 ? Number(item.contractQuantity) : 100;
                    const itemSuffix = progStat ? progStat.unitSuffix : Number(item.contractQuantity) > 0 ? item.unit || '' : '%';

                    return (
                    <tr key={idx} className="border-b">
                      <td className="p-2">
                        <input type="text" value={item.name} placeholder="請輸入工項名稱" onChange={e => {
                          const newConfig = { ...workItemsConfig };
                          newConfig[category][idx].name = e.target.value;
                          setWorkItemsConfig(newConfig);
                        }} className="w-full border rounded px-2 py-1" />
                      </td>
                      <td className="p-2">
                        <input type="number" value={item.contractQuantity} onChange={e => {
                          const newConfig = { ...workItemsConfig };
                          newConfig[category][idx].contractQuantity = Number(e.target.value);
                          setWorkItemsConfig(newConfig);
                        }} className="w-full border rounded px-2 py-1" />
                      </td>
                      <td className="p-2">
                        <input type="text" value={item.unit} onChange={e => {
                          const newConfig = { ...workItemsConfig };
                          newConfig[category][idx].unit = e.target.value;
                          setWorkItemsConfig(newConfig);
                        }} className="w-full border rounded px-2 py-1" />
                      </td>
                      <td className="p-2 min-w-[200px]">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-mono gap-2">
                            <span className="text-slate-600">
                              已完 <strong className="text-slate-800">{itemAcc}{itemSuffix}</strong> / {itemTarget}{itemSuffix}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-extrabold ${
                                itemPct >= 100
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : itemPct > 0
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {itemPct}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                itemPct >= 100 ? 'bg-emerald-500' : itemPct > 0 ? 'bg-blue-600' : 'bg-slate-300'
                              }`}
                              style={{ width: `${Math.min(100, itemPct)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="p-2">
                        <input type="date" value={item.startDate || ''} onChange={e => {
                          const newConfig = { ...workItemsConfig };
                          newConfig[category][idx].startDate = e.target.value;
                          setWorkItemsConfig(newConfig);
                        }} className="w-full border rounded px-2 py-1" />
                      </td>
                      <td className="p-2">
                        <input type="date" value={item.endDate || ''} onChange={e => {
                          const newConfig = { ...workItemsConfig };
                          newConfig[category][idx].endDate = e.target.value;
                          setWorkItemsConfig(newConfig);
                        }} className="w-full border rounded px-2 py-1" />
                      </td>
                      <td className="p-2 text-center whitespace-nowrap">
                        <button onClick={() => {
                          const newConfig = { ...workItemsConfig };
                          newConfig[category] = newConfig[category].filter((_: any, i: number) => i !== idx);
                          setWorkItemsConfig(newConfig);
                        }} className="text-red-500 hover:text-red-700 font-bold p-1">刪除</button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ))
    )}
  </div>
)}

{activeTab === 'files' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
              <div className="flex flex-wrap justify-between items-start gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-800">開案執行書</h3>
                  <p className="text-sm text-slate-500 mt-1">
                    依開案執行書目錄順序由各負責部門同仁分項協作上傳與更新，自動記錄上傳人名稱與時間，並支援整份執行書依序整合成單一 PDF 匯出（含封面、目錄、各章節分隔頁與附件）。
                  </p>
                  {canManageExecutionBookFiles && (
                    <p className="text-xs font-semibold text-indigo-600 mt-1.5 flex items-center gap-1.5">
                      <GripVertical size={14} className="shrink-0" />
                      管理者提示：可直接按住已上傳檔案卡片「上下拖曳」至任一目標目錄項次放開以變更歸屬目錄（亦支援從電腦直接拖拉檔案進任一項次列上傳）。
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {tocApproval.status === 'NONE' && (
                    <button
                      type="button"
                      onClick={handleStartTocApproval}
                      disabled={isStartingTocApproval}
                      className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-bold shadow-sm transition-colors cursor-pointer"
                      title="點擊後變更為「待核定上傳」並自動下載目錄核定表.docx"
                    >
                      <FileText size={16} />
                      {isStartingTocApproval ? '下載中...' : '核定'}
                    </button>
                  )}
                  {tocApproval.status === 'PENDING_UPLOAD' && (
                    <button
                      type="button"
                      onClick={() => {
                        setTocUploadError('');
                        setTocSignedFile(null);
                        setIsTocUploadModalOpen(true);
                      }}
                      className="bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-bold shadow-sm ring-2 ring-amber-200 transition-colors cursor-pointer"
                      title="點擊上傳各方人員簽名後之目錄核定表 PDF 掃描檔"
                    >
                      <UploadCloud size={16} />
                      待核定上傳
                    </button>
                  )}
                  {tocApproval.status === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => {
                        setTocUploadError('');
                        setTocSignedFile(null);
                        setIsTocUploadModalOpen(true);
                      }}
                      className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-bold shadow-sm transition-colors cursor-pointer"
                      title="目錄核定表已完成簽核上傳（點擊可檢視或重新上傳更新）"
                    >
                      <CheckCircle2 size={16} />
                      已核定
                    </button>
                  )}
                  <button
                    onClick={handleExportExecutionBookPdf}
                    disabled={isExportingBookPdf}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    <Download size={16} />
                    {isExportingBookPdf ? '整合匯出 PDF 中...' : '匯出 PDF (整份執行書)'}
                  </button>
                  <button
                    onClick={() => openFileUploadForCategory(EXECUTION_BOOK_ITEMS[0].category)}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    <UploadCloud size={16} /> 上傳項次檔案
                  </button>
                </div>
              </div>

              {tocApproval.status === 'PENDING_UPLOAD' && (
                <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-semibold">
                    <Clock size={16} className="text-amber-600 shrink-0" />
                    <span>
                      目前狀態：<strong>待核定上傳</strong> — 請將下載的「目錄核定表.docx」交由各方人員簽名並掃描成 PDF 後，點擊「待核定上傳」上傳掃描檔。
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleRedownloadTocTemplate}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold transition-colors cursor-pointer"
                    >
                      重新下載目錄核定表.docx
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTocUploadError('');
                        setTocSignedFile(null);
                        setIsTocUploadModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      上傳簽名 PDF
                    </button>
                  </div>
                </div>
              )}

              {tocApproval.status === 'APPROVED' && tocApproval.approvedFile && (
                <div className="px-4 py-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <CheckCircle2 size={16} className="text-teal-600 shrink-0" />
                    <span>
                      目錄狀態：<strong>已核定</strong>（匯出整份執行書 PDF 時，目錄頁將自動替換為已簽名之核定表）｜檔案：
                    </span>
                    <a
                      href={tocApproval.approvedFile.file_path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-teal-700 hover:text-teal-950 underline font-bold break-all"
                    >
                      {tocApproval.approvedFile.file_name}
                    </a>
                    {tocApproval.approvedFile.uploader?.name && (
                      <span className="text-xs text-teal-700/80 font-normal">
                        （上傳人：{tocApproval.approvedFile.uploader.name}）
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTocUploadError('');
                      setTocSignedFile(null);
                      setIsTocUploadModalOpen(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-teal-100 text-teal-800 border border-teal-300 text-xs font-bold transition-colors shrink-0 cursor-pointer"
                  >
                    更新簽名核定表
                  </button>
                </div>
              )}

              {moveBannerMsg && (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-bold flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    {moveBannerMsg}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMoveBannerMsg('')}
                    className="text-emerald-600 hover:text-emerald-900 text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* 開案執行書目錄與分項協作總表 */}
              <div className="text-xs text-slate-400 sm:hidden flex items-center gap-1">
                <span>💡 手機版提示：表格可左右滑動檢視完整欄位與上傳紀錄</span>
              </div>
              <div className="overflow-x-auto w-full max-w-full border border-slate-200 rounded-xl [-webkit-overflow-scrolling:touch]">
                <table className="w-max min-w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 text-sm font-bold">
                      <th className="py-3 px-3 w-16 min-w-[60px] text-center whitespace-nowrap border-r border-slate-200">項次</th>
                      <th className="py-3 px-4 w-32 min-w-[110px] whitespace-nowrap border-r border-slate-200">項目</th>
                      <th className="py-3 px-3 w-28 min-w-[96px] text-center whitespace-nowrap border-r border-slate-200">負責部門</th>
                      <th className="py-3 px-3 w-28 min-w-[100px] text-center whitespace-nowrap border-r border-slate-200">負責人員</th>
                      <th className="py-3 px-4 min-w-[300px] border-r border-slate-200">
                        已上傳檔案與協作更新紀錄{canManageExecutionBookFiles ? ' (管理者可按住拖曳更換目錄)' : ' (上傳人 / 時間)'}
                      </th>
                      <th className="py-3 px-3 w-32 min-w-[124px] text-center whitespace-nowrap">分項上傳</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {EXECUTION_BOOK_ITEMS.map(item => {
                      const itemFiles = projectFiles.filter((f: any) => item.legacyAliases.includes(f.category));
                      const uniqueUploaders = Array.from(
                        new Set(itemFiles.map((f: any) => f.uploader?.name).filter(Boolean))
                      ) as string[];

                      let defaultRep = '';
                      if (item.category === '合約') defaultRep = project.salesRep?.name || '';
                      else if (item.category === '施工計畫' || item.category === '結構計算書') defaultRep = project.engRep?.name || '';
                      else if (item.category === '採購計畫') defaultRep = project.procurementRep?.name || '';
                      else if (item.category === '加工圖面' || item.category === '機電' || item.category === 'Bom表') defaultRep = project.designRep?.name || '';

                      const responsibleDisplay = uniqueUploaders.length > 0
                        ? uniqueUploaders.join('、')
                        : (defaultRep || '待上傳');

                      const isDropTarget = dragOverCategory === item.category;

                      return (
                        <tr
                          key={item.category}
                          onDragOver={e => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = draggingFileId ? 'move' : 'copy';
                            if (dragOverCategory !== item.category) {
                              setDragOverCategory(item.category);
                            }
                          }}
                          onDragLeave={e => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                              setDragOverCategory(prev => (prev === item.category ? null : prev));
                            }
                          }}
                          onDrop={e => {
                            e.preventDefault();
                            setDragOverCategory(null);
                            const movedFileId = e.dataTransfer.getData('application/x-yrpm-file-id');
                            if (movedFileId && canManageExecutionBookFiles) {
                              setDraggingFileId(null);
                              handleMoveFileToCategory(movedFileId, item.category);
                              return;
                            }
                            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                              const externalFiles = Array.from(e.dataTransfer.files);
                              setFileCategory(item.category);
                              setUploadFiles(externalFiles);
                              setFileSubmitError('');
                              setIsFileModalOpen(true);
                            }
                          }}
                          className={`transition-all ${
                            isDropTarget
                              ? 'bg-indigo-50/90 ring-2 ring-inset ring-indigo-500'
                              : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="py-4 px-3 text-center font-bold text-slate-700 whitespace-nowrap border-r border-slate-200 bg-slate-50/50">
                            {item.indexLabel}
                          </td>
                          <td className="py-4 px-4 font-bold text-slate-800 whitespace-nowrap border-r border-slate-200">
                            <div className="flex flex-col gap-1">
                              <span>{item.category}</span>
                              {isDropTarget && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-bold animate-pulse w-fit">
                                  📥 放開移入此目錄
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-3 text-center text-slate-600 whitespace-nowrap border-r border-slate-200">
                            {item.departments.filter(Boolean).length > 0 ? (
                              <div className="flex flex-col gap-1 items-center">
                                {item.departments.filter(Boolean).map((dept, i) => (
                                  <span key={i} className="px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded text-xs font-medium whitespace-nowrap">
                                    {dept}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-4 px-3 text-center font-medium text-slate-700 whitespace-nowrap border-r border-slate-200">
                            {responsibleDisplay}
                          </td>
                          <td className="py-3 px-4 border-r border-slate-200">
                            {itemFiles.length === 0 ? (
                              <div
                                className={`text-xs rounded-lg px-3 py-2 transition-colors ${
                                  isDropTarget
                                    ? 'border-2 border-dashed border-indigo-400 bg-white text-indigo-700 font-bold text-center'
                                    : 'text-slate-400 italic'
                                }`}
                              >
                                {isDropTarget
                                  ? `放開滑鼠將檔案歸入「項次${item.indexLabel}：${item.category}」`
                                  : '尚無上傳紀錄'}
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {itemFiles.map((file: any) => {
                                  const formattedTime = new Date(file.uploaded_at).toLocaleString('zh-TW', {
                                    year: 'numeric',
                                    month: '2-digit',
                                    day: '2-digit',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    second: '2-digit',
                                    hour12: false
                                  });
                                  const isBeingDragged = draggingFileId === file.id;

                                  return (
                                    <div
                                      key={file.id}
                                      draggable={canManageExecutionBookFiles}
                                      onDragStart={e => {
                                        if (!canManageExecutionBookFiles) return;
                                        e.dataTransfer.effectAllowed = 'move';
                                        e.dataTransfer.setData('application/x-yrpm-file-id', file.id);
                                        setDraggingFileId(file.id);
                                      }}
                                      onDragEnd={() => {
                                        setDraggingFileId(null);
                                        setDragOverCategory(null);
                                      }}
                                      title={
                                        canManageExecutionBookFiles
                                          ? '按住可拖曳此檔案至其他執行書目錄項次'
                                          : undefined
                                      }
                                      className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border transition-all ${
                                        isBeingDragged
                                          ? 'opacity-45 border-indigo-400 bg-indigo-50 scale-[0.99]'
                                          : 'border-slate-200 bg-white hover:border-blue-300'
                                      } ${canManageExecutionBookFiles ? 'cursor-grab active:cursor-grabbing' : ''}`}
                                    >
                                      <div className="flex items-start gap-2 min-w-0 flex-1">
                                        {canManageExecutionBookFiles && (
                                          <span
                                            className="text-slate-400 hover:text-indigo-600 mt-0.5 shrink-0"
                                            title="按住拖曳以更換目錄"
                                          >
                                            <GripVertical size={16} />
                                          </span>
                                        )}
                                        <FileIcon size={18} className="text-blue-500 flex-shrink-0 mt-0.5" />
                                        <div className="min-w-0 flex-1">
                                          <a
                                            href={`${file.file_path}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            draggable={false}
                                            className="text-sm font-semibold text-blue-600 hover:underline break-all block"
                                          >
                                            {file.file_name}
                                          </a>
                                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                                            <span className="inline-flex items-center gap-1 font-medium text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded whitespace-nowrap">
                                              <User size={11} /> 上傳人：{file.uploader?.name || '未知'}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-slate-500 whitespace-nowrap">
                                              <Clock size={11} /> 時間：{formattedTime}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {canManageExecutionBookFiles && (
                                          <select
                                            value={item.category}
                                            onClick={e => e.stopPropagation()}
                                            onChange={e => handleMoveFileToCategory(file.id, e.target.value)}
                                            title="快速切換此檔案所屬目錄"
                                            className="text-xs border border-slate-200 hover:border-indigo-300 bg-slate-50 text-slate-600 rounded-md px-1.5 py-1 outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                                          >
                                            {EXECUTION_BOOK_ITEMS.map(opt => (
                                              <option key={opt.category} value={opt.category}>
                                                {opt.indexLabel}、{opt.category}
                                              </option>
                                            ))}
                                          </select>
                                        )}
                                        {perm.canDeleteRecord([file.uploaded_by]) && (
                                          <button
                                            onClick={() => handleDeleteFile(file.id)}
                                            title="刪除此檔案"
                                            className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors flex-shrink-0"
                                          >
                                            <Trash2 size={15} />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-3 text-center whitespace-nowrap">
                            <button
                              onClick={() => openFileUploadForCategory(item.category)}
                              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors border border-blue-200"
                            >
                              <UploadCloud size={14} className="shrink-0" /> 上傳 / 更新
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit Project Modal */}
      {isEditProjectModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800">編輯專案資訊</h3>
              <button onClick={() => setIsEditProjectModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleEditProjectSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {projectSubmitError && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{projectSubmitError}</div>}
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">專案代碼</label>
                  <input type="text" value={editProjectData.project_code} onChange={e => setEditProjectData({...editProjectData, project_code: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none" disabled />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">專案名稱</label>
                  <input type="text" value={editProjectData.name} onChange={e => setEditProjectData({...editProjectData, name: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">業主</label>
                  <input type="text" value={editProjectData.owner} onChange={e => setEditProjectData({...editProjectData, owner: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">狀態</label>
                  <select value={editProjectData.status} onChange={e => setEditProjectData({...editProjectData, status: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="評估中">評估中</option>
                    <option value="施工中">施工中</option>
                    <option value="已完工">已完工</option>
                    <option value="停工">停工</option>
                  </select>
                </div>
                {/* <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">流程樣板</label>
                  <select 
                    value={editProjectData.template_id} 
                    onChange={e => setEditProjectData({...editProjectData, template_id: e.target.value})} 
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="" disabled>未選擇樣板</option>
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div> */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">發起日期</label>
                  <input type="date" value={editProjectData.start_date} onChange={e => setEditProjectData({...editProjectData, start_date: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">預計結束日期</label>
                  <input type="date" value={editProjectData.target_date} onChange={e => setEditProjectData({...editProjectData, target_date: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">設置容量</label>
                  <input type="text" value={editProjectData.capacity || ''} onChange={e => setEditProjectData({...editProjectData, capacity: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500" placeholder="e.g. 3333 kW" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">工程地點</label>
                  <input type="text" value={editProjectData.address || ''} onChange={e => setEditProjectData({...editProjectData, address: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500" placeholder="例如: 台中市西屯區..." />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">專案內容</label>
                  <textarea value={editProjectData.content} onChange={e => setEditProjectData({...editProjectData, content: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500" rows={3}></textarea>
                </div>

                {/* Rep Assignment section */}
                <div className="col-span-2 pt-2 border-t mt-2">
                  <h4 className="text-sm font-bold text-slate-700 mb-3">負責人指派</h4>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">業務人員</label>
                  <select value={editProjectData.sales_rep_id} onChange={e => setEditProjectData({...editProjectData, sales_rep_id: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">-- 未指派 --</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.department?.name || '無'})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">設計負責人</label>
                  <select value={editProjectData.design_rep_id} onChange={e => setEditProjectData({...editProjectData, design_rep_id: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">-- 未指派 --</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.department?.name || '無'})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">採購負責人</label>
                  <select value={editProjectData.procurement_rep_id} onChange={e => setEditProjectData({...editProjectData, procurement_rep_id: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">-- 未指派 --</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.department?.name || '無'})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">工務負責人</label>
                  <select value={editProjectData.eng_rep_id} onChange={e => setEditProjectData({...editProjectData, eng_rep_id: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">-- 未指派 --</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.department?.name || '無'})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">鋼構負責人</label>
                  <select value={editProjectData.steel_rep_id} onChange={e => setEditProjectData({...editProjectData, steel_rep_id: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">-- 未指派 --</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.name} ({u.department?.name || '無'})</option>)}
                  </select>
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setIsEditProjectModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors">取消</button>
                <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors">儲存變更</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Modal (Keep existing) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800">{selectedLog ? '編輯日誌' : '新增日誌'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleLogSubmit} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {submitError && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{submitError}</div>}
              
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">部門</label>
                  <input type="text" readOnly value={selectedLog ? selectedLog.department : user?.department} className="w-full px-3 py-2 border border-slate-200 bg-slate-50 text-slate-500 rounded-lg outline-none" />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">工項 (必填)</label>
                  <input required type="text" value={formData.task_item} onChange={e => setFormData({...formData, task_item: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="例如: 支架安裝" />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">詳細工項</label>
                  <textarea value={formData.sub_task} onChange={e => setFormData({...formData, sub_task: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" rows={2} placeholder="工作細項描述"></textarea>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">開始時間 (必填)</label>
                  <input required type="datetime-local" value={formData.start_time} onChange={e => setFormData({...formData, start_time: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">預計結束時間</label>
                  <input type="datetime-local" value={formData.est_end_time} onChange={e => setFormData({...formData, est_end_time: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">實際結束時間</label>
                  <input type="datetime-local" value={formData.act_end_time} onChange={e => setFormData({...formData, act_end_time: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">預計工作天數</label>
                  <input type="number" step="0.1" value={formData.est_days} onChange={e => setFormData({...formData, est_days: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="例如: 1.5" />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">上傳佐證附件 (最多 6 張照片/施工圖)</label>
                  <input type="file" multiple onChange={e => {
                    const selected = e.target.files ? Array.from(e.target.files) : [];
                    if (selected.length > 6) {
                      alert('最多只能上傳 6 個檔案');
                      e.target.value = '';
                      setFiles([]);
                    } else {
                      setFiles(selected);
                    }
                  }} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" accept="image/*,.pdf" />
                  
                  {previewUrls.length > 0 && (
                    <div className="flex gap-2 flex-wrap mt-3">
                      {previewUrls.map((url, idx) => (
                        <div key={idx} className="relative w-16 h-16 rounded-md overflow-hidden border border-slate-200 shadow-sm">
                          {files[idx]?.type.startsWith('image/') ? (
                            <img src={url} alt={`預覽 ${idx + 1}`} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-500 text-xs">檔案</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedLog?.attachment && files.length === 0 && (
                    <div className="mt-3">
                      <p className="text-xs text-slate-500 mb-2">已上傳的附件:</p>
                      <div className="flex gap-2 flex-wrap">
                        {(() => {
                          try {
                            const paths = JSON.parse(selectedLog.attachment);
                            if (Array.isArray(paths)) {
                              return paths.map((path: string, idx: number) => {
                                const isImage = path.match(/\.(jpeg|jpg|gif|png|webp)$/i);
                                return isImage ? (
                                  <a key={idx} href={`${path}`} target="_blank" rel="noopener noreferrer" className="block relative w-16 h-16 rounded-md overflow-hidden border border-slate-200 hover:border-blue-500 transition-colors shadow-sm">
                                    <img src={`${path}`} alt={`附件 ${idx + 1}`} className="w-full h-full object-cover" />
                                  </a>
                                ) : (
                                  <a key={idx} href={`${path}`} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline flex items-center gap-1 bg-slate-50 px-2 py-1 rounded border border-slate-200 h-fit">
                                    附件 {idx + 1}
                                  </a>
                                );
                              });
                            }
                          } catch(e) {}
                          
                          const isLegacyImage = selectedLog.attachment.match(/\.(jpeg|jpg|gif|png|webp)$/i);
                          return isLegacyImage ? (
                            <a href={`${selectedLog.attachment}`} target="_blank" rel="noopener noreferrer" className="block relative w-16 h-16 rounded-md overflow-hidden border border-slate-200 hover:border-blue-500 transition-colors shadow-sm">
                              <img src={`${selectedLog.attachment}`} alt="附件" className="w-full h-full object-cover" />
                            </a>
                          ) : (
                            <a href={`${selectedLog.attachment}`} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline flex items-center gap-1 bg-slate-50 px-2 py-1 rounded border border-slate-200 h-fit">
                              查看現有附件
                            </a>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors">取消</button>
                <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors">{selectedLog ? '儲存變更' : '確認新增'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Modal */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800">新增任務</h3>
              <button onClick={() => setIsTaskModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleTaskSubmit} className="p-6 space-y-4">
              {taskSubmitError && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{taskSubmitError}</div>}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">任務名稱 (必填)</label>
                <input required type="text" value={taskFormData.name} onChange={e => setTaskFormData({...taskFormData, name: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">任務描述</label>
                <textarea value={taskFormData.description} onChange={e => setTaskFormData({...taskFormData, description: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" rows={2} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">預估工時 (小時)</label>
                  <input type="number" step="0.5" value={taskFormData.estimated_hours} onChange={e => setTaskFormData({...taskFormData, estimated_hours: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">權重分數 (1-5)</label>
                  <input type="number" min="1" max="5" required value={taskFormData.weight} onChange={e => setTaskFormData({...taskFormData, weight: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">狀態</label>
                <select value={taskFormData.status} onChange={e => setTaskFormData({...taskFormData, status: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none">
                  <option value="未開始">未開始</option>
                  <option value="進行中">進行中</option>
                  <option value="已完成">已完成</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">從任務庫快速帶寫 (可選)</label>
                <select 
                  onChange={e => {
                    const val = e.target.value;
                    if (val) {
                      setTaskFormData({...taskFormData, name: val});
                    }
                  }} 
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none mb-4 bg-blue-50/50"
                  defaultValue=""
                >
                  <option value="" disabled>-- 點擊選擇標準任務 --</option>
                  {TASK_CATALOG.map(cat => (
                    <optgroup key={cat.department} label={cat.department}>
                      {cat.tasks.map(task => (
                        <option key={task} value={task}>{task}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {projectWorkflow?.template?.nodes && projectWorkflow.template.nodes.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">所屬流程節點 (可選)</label>
                  <select 
                    value={taskFormData.workflow_node_id} 
                    onChange={e => setTaskFormData({...taskFormData, workflow_node_id: e.target.value})} 
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">-- 無 --</option>
                    {projectWorkflow.template.nodes.filter((n: any) => n.type === 'TASK').map((n: any) => (
                      <option key={n.id} value={n.id}>{n.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">指派人員</label>
                <div className="border border-slate-300 rounded-lg max-h-40 overflow-y-auto p-2 bg-slate-50">
                  {users.map((u: any) => (
                    <label key={u.id} className="flex items-center gap-2 p-1.5 hover:bg-white rounded cursor-pointer">
                      <input 
                        type="checkbox" 
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        checked={taskFormData.assignee_ids.includes(u.id)}
                        onChange={(e) => {
                          const newIds = e.target.checked 
                            ? [...taskFormData.assignee_ids, u.id]
                            : taskFormData.assignee_ids.filter(id => id !== u.id);
                          setTaskFormData({ ...taskFormData, assignee_ids: newIds });
                        }}
                      />
                      <span className="text-sm text-slate-700">{u.name} {u.department?.name ? `(${u.department.name})` : ''}</span>
                    </label>
                  ))}
                  {users.length === 0 && <div className="text-sm text-slate-500 p-2 text-center">無可用成員</div>}
                </div>
              </div>
              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setIsTaskModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors">取消</button>
                <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors">確認新增</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Work Log Modal */}
      {isWorkLogModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800">新增工時紀錄</h3>
              <button onClick={() => setIsWorkLogModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleWorkLogSubmit} className="p-6 space-y-4">
              {workLogSubmitError && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{workLogSubmitError}</div>}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">日期</label>
                <input required type="date" value={workLogFormData.work_date} onChange={e => setWorkLogFormData({...workLogFormData, work_date: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">投入時數 (小時)</label>
                <input required type="number" step="0.5" value={workLogFormData.logged_hours} onChange={e => setWorkLogFormData({...workLogFormData, logged_hours: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="例如: 1.5" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">工作內容簡述</label>
                <textarea value={workLogFormData.description} onChange={e => setWorkLogFormData({...workLogFormData, description: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" rows={3} placeholder="說明這段時間處理的內容..." />
              </div>
              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setIsWorkLogModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors">取消</button>
                <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors">確認送出</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* File Upload Modal */}
      {isFileModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800">上傳開案執行書檔案</h3>
              <button onClick={() => setIsFileModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleFileUpload} className="p-6 space-y-4">
              {fileSubmitError && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{fileSubmitError}</div>}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">執行書目錄項次</label>
                <select value={fileCategory} onChange={e => setFileCategory(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500">
                  {EXECUTION_BOOK_ITEMS.map(item => {
                    const deptStr = item.departments.filter(Boolean).join(' / ');
                    return (
                      <option key={item.category} value={item.category}>
                        項次{item.indexLabel}：{item.category}{deptStr ? ` (${deptStr})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  選擇檔案 (不限檔案數量，可一次框選或分批加入多個檔案)
                </label>
                <input
                  type="file"
                  multiple
                  onChange={e => {
                    const selected = e.target.files ? Array.from(e.target.files) : [];
                    if (selected.length > 0) {
                      setUploadFiles(prev => [...prev, ...selected]);
                      e.target.value = '';
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                />
                {uploadFiles.length > 0 && (
                  <div className="mt-3 space-y-1.5 max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-2.5 bg-slate-50">
                    <div className="flex justify-between items-center text-xs text-slate-500 pb-1 border-b border-slate-200">
                      <span>已選擇 {uploadFiles.length} 個檔案</span>
                      <button
                        type="button"
                        onClick={() => setUploadFiles([])}
                        className="text-red-500 hover:underline font-medium"
                      >
                        全部清除
                      </button>
                    </div>
                    {uploadFiles.map((f, idx) => (
                      <div key={`${f.name}-${idx}`} className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded border border-slate-200">
                        <span className="truncate text-slate-700 font-medium pr-2">{f.name}</span>
                        <button
                          type="button"
                          onClick={() => setUploadFiles(prev => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-red-600 flex-shrink-0"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
                <button type="button" onClick={() => setIsFileModalOpen(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors">取消</button>
                <button
                  type="submit"
                  disabled={isUploadingFiles || uploadFiles.length === 0}
                  className="px-4 py-2 bg-blue-600 disabled:bg-blue-300 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors"
                >
                  {isUploadingFiles ? '上傳中...' : `確認上傳${uploadFiles.length > 0 ? ` (${uploadFiles.length} 個檔案)` : ''}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Signed 目錄核定表 Modal */}
      {isTocUploadModalOpen && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-100">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <CheckCircle2 size={20} className="text-teal-600" />
                {tocApproval.status === 'APPROVED' ? '已簽名目錄核定表檢視 / 更新' : '上傳已簽名目錄核定表 (PDF 掃描檔)'}
              </h3>
              <button
                type="button"
                onClick={() => setIsTocUploadModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleUploadSignedToc} className="p-6 space-y-4">
              {tocUploadError && (
                <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg text-sm font-medium">
                  {tocUploadError}
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 space-y-2">
                <p className="font-semibold text-slate-700">簽核歸檔說明：</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>列印「目錄核定表.docx」交由各負責部門核定人員親筆簽名。</li>
                  <li>將簽名完成之紙本掃描為 <strong>PDF 檔</strong>（亦支援 JPG / PNG 掃描圖檔）後於下方上傳。</li>
                  <li>上傳完成後狀態自動轉為「<strong>已核定</strong>」，點擊「匯出 PDF (整份執行書)」時將自動以此簽名核定表替換預設目錄頁。</li>
                </ol>
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleRedownloadTocTemplate}
                    className="text-indigo-600 hover:text-indigo-800 font-bold underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download size={13} /> 重新下載空白「目錄核定表.docx」
                  </button>
                  {tocApproval.approvedFile && (
                    <a
                      href={tocApproval.approvedFile.file_path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-teal-700 hover:text-teal-900 font-bold underline inline-flex items-center gap-1"
                    >
                      <FileText size={13} /> 檢視目前已上傳核定表 ({tocApproval.approvedFile.file_name})
                    </a>
                  )}
                </div>
              </div>

              <div
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) {
                    setTocSignedFile(f);
                    setTocUploadError('');
                  }
                }}
                className="border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-xl p-6 text-center transition-colors bg-slate-50/50"
              >
                <input
                  id="toc-signed-pdf-input"
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={e => {
                    const f = e.target.files?.[0] || null;
                    setTocSignedFile(f);
                    setTocUploadError('');
                  }}
                />
                <label htmlFor="toc-signed-pdf-input" className="cursor-pointer flex flex-col items-center gap-2">
                  <UploadCloud size={32} className="text-amber-500" />
                  <span className="text-sm font-bold text-slate-700">
                    點擊選取或拖曳「已簽名目錄核定表 PDF 掃描檔」至此處
                  </span>
                  <span className="text-xs text-slate-400">支援格式：.pdf（建議）、.jpg、.png</span>
                </label>
                {tocSignedFile && (
                  <div className="mt-4 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between text-xs font-bold text-amber-900">
                    <span className="truncate pr-2">📄 已選取：{tocSignedFile.name}</span>
                    <button
                      type="button"
                      onClick={() => setTocSignedFile(null)}
                      className="text-amber-700 hover:text-red-600 shrink-0 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-3 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsTocUploadModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isUploadingTocSigned || !tocSignedFile}
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white rounded-lg font-bold transition-colors cursor-pointer"
                >
                  {isUploadingTocSigned ? '上傳核定中...' : '確認上傳並完成核定'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PDF Export Progress Modal */}
      {isExportingBookPdf && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-100 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="relative w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <FileText size={24} className="animate-pulse" />
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">正在整合匯出開案執行書 PDF</h3>
                  <p className="text-xs text-slate-500">依序合成封面、目錄、各章節分隔頁與上傳附件</p>
                </div>
              </div>
              <div className="text-2xl font-extrabold text-emerald-600 tabular-nums">
                {exportProgress.percent}%
              </div>
            </div>

            {/* Animated Progress Bar */}
            <div className="space-y-2">
              <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200 p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 via-teal-500 to-emerald-500 transition-all duration-300 ease-out relative overflow-hidden"
                  style={{ width: `${Math.max(5, exportProgress.percent)}%` }}
                >
                  <div className="absolute inset-0 bg-white/25 animate-pulse" />
                </div>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 truncate pr-2">{exportProgress.step}</span>
                <span className="text-slate-400 whitespace-nowrap">請勿關閉視窗</span>
              </div>
              {exportProgress.detail && (
                <div className="text-xs text-blue-600 bg-blue-50/80 border border-blue-100 rounded-lg px-3 py-1.5 truncate font-medium">
                  {exportProgress.detail}
                </div>
              )}
            </div>

            {/* Stage Checklist */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {[
                { label: '封面與目錄', idx: -1 },
                ...EXECUTION_BOOK_ITEMS.map((it, i) => ({
                  label: `${it.indexLabel}、${it.category}`,
                  idx: i
                }))
              ].map(stage => {
                const isDone = exportProgress.currentIndex > stage.idx || exportProgress.percent === 100;
                const isCurrent = exportProgress.currentIndex === stage.idx && exportProgress.percent < 100;
                return (
                  <div
                    key={stage.label}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border transition-all whitespace-nowrap ${
                      isDone
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : isCurrent
                        ? 'bg-blue-50 border-blue-400 text-blue-700 font-bold shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                    ) : isCurrent ? (
                      <span className="w-3 h-3 rounded-full border-2 border-blue-600 border-t-transparent animate-spin shrink-0" />
                    ) : (
                      <span className="w-3 h-3 rounded-full border border-slate-300 shrink-0" />
                    )}
                    <span className="truncate">{stage.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectDetails;
