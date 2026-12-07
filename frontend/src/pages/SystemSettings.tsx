import { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import {
  Save,
  Plus,
  Trash2,
  Settings as SettingsIcon,
  Mail,
  Users,
  Shield,
  CheckSquare,
  X,
} from 'lucide-react';
import {
  ACTION_SHORT_BADGE,
  LEGACY_UPGRADE_ACTIONS,
  PERMISSION_MODULES,
  normalizePermissions,
  sanitizeActionsForModule,
  usePermission,
} from '../utils/permissions';
import type { PermissionAction, PermissionMatrix } from '../utils/permissions';

const ORDERED_DISPLAY_ACTIONS: { key: PermissionAction; title: string; sub: string }[] = [
  { key: 'read', title: '讀取', sub: 'R' },
  { key: 'create', title: '新增', sub: 'C' },
  { key: 'update', title: '修改', sub: 'U' },
  { key: 'delete', title: '刪除', sub: 'D' },
];

const GROUPS: Array<'營運' | '工程' | '系統'> = ['營運', '工程', '系統'];

const SystemSettings = () => {
  const { token } = useAuthStore();
  const perm = usePermission('settings');
  const [activeTab, setActiveTab] = useState('depts');

  // SMTP State
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');

  // Depts & Roles
  const [departments, setDepartments] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);

  // Form states
  const [newDeptName, setNewDeptName] = useState('');
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleLevel, setNewRoleLevel] = useState('');

  // Department CRUD Matrix Modal
  const [permissionModalOpen, setPermissionModalOpen] = useState(false);
  const [selectedDept, setSelectedDept] = useState<any>(null);
  const [deptMatrix, setDeptMatrix] = useState<PermissionMatrix>({});
  const [savingMatrix, setSavingMatrix] = useState(false);

  useEffect(() => {
    if (token && perm.canRead) {
      fetchData();
    }
  }, [token, perm.canRead]);

  const fetchData = async () => {
    try {
      const [settingsRes, deptRes, roleRes] = await Promise.all([
        axios.get('/api/settings', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/settings/departments', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/settings/roles', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      const settings = settingsRes.data || [];
      setSmtpHost(settings.find((s: any) => s.key === 'SMTP_HOST')?.value || '');
      setSmtpPort(settings.find((s: any) => s.key === 'SMTP_PORT')?.value || '');
      setSmtpUser(settings.find((s: any) => s.key === 'SMTP_USER')?.value || '');
      setSmtpPass(settings.find((s: any) => s.key === 'SMTP_PASS')?.value || '');

      setDepartments(deptRes.data || []);
      setRoles(roleRes.data || []);
    } catch (error) {
      console.error('Failed to fetch settings data', error);
    }
  };

  const handleSaveSmtp = async () => {
    try {
      await axios.post(
        '/api/settings',
        {
          settings: [
            { key: 'SMTP_HOST', value: smtpHost },
            { key: 'SMTP_PORT', value: smtpPort },
            { key: 'SMTP_USER', value: smtpUser },
            { key: 'SMTP_PASS', value: smtpPass },
          ],
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      alert('SMTP 設定已儲存');
    } catch (error: any) {
      alert(error.response?.data?.error || '儲存失敗');
    }
  };

  const handleAddDept = async () => {
    if (!newDeptName.trim()) return;
    try {
      await axios.post(
        '/api/settings/departments',
        { name: newDeptName.trim() },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setNewDeptName('');
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || '新增部門失敗');
    }
  };

  const handleDeleteDept = async (id: string) => {
    if (!confirm('確定刪除此部門？')) return;
    try {
      await axios.delete(`/api/settings/departments/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || '刪除失敗，可能有使用者正在使用該部門');
    }
  };

  const handleAddRole = async () => {
    if (!newRoleName.trim() || !newRoleLevel) return;
    try {
      await axios.post(
        '/api/settings/roles',
        { name: newRoleName.trim(), level: newRoleLevel },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setNewRoleName('');
      setNewRoleLevel('');
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || '新增角色失敗');
    }
  };

  const handleDeleteRole = async (id: string) => {
    if (!confirm('確定刪除此角色？')) return;
    try {
      await axios.delete(`/api/settings/roles/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || '刪除失敗，可能有使用者正在使用該角色');
    }
  };

  const openPermissionModal = (dept: any) => {
    setSelectedDept(dept);
    setDeptMatrix(normalizePermissions(dept.permissions));
    setPermissionModalOpen(true);
  };

  const toggleAction = (moduleId: string, action: PermissionAction) => {
    setDeptMatrix((prev) => {
      const current = new Set<PermissionAction>(prev[moduleId] || []);
      if (current.has(action)) {
        if (action === 'read') {
          // 取消讀取時，一併取消該模組的 新增/修改/刪除
          current.clear();
        } else {
          current.delete(action);
        }
      } else {
        current.add(action);
        // 勾選任一寫入權限時，自動補上讀取
        current.add('read');
      }
      const next = { ...prev };
      const cleaned = sanitizeActionsForModule(moduleId, Array.from(current));
      if (cleaned.length > 0) next[moduleId] = cleaned;
      else delete next[moduleId];
      return next;
    });
  };

  const setModulePreset = (moduleId: string, mode: 'all' | 'cru' | 'read' | 'none') => {
    setDeptMatrix((prev) => {
      const next = { ...prev };
      const mod = PERMISSION_MODULES.find((m) => m.id === moduleId);
      if (!mod) return prev;
      if (mode === 'none') {
        delete next[moduleId];
      } else if (mode === 'read') {
        next[moduleId] = sanitizeActionsForModule(moduleId, ['read']);
      } else if (mode === 'cru') {
        next[moduleId] = sanitizeActionsForModule(moduleId, LEGACY_UPGRADE_ACTIONS);
      } else {
        next[moduleId] = [...mod.supportedActions];
      }
      return next;
    });
  };

  const setAllModulesPreset = (mode: 'all' | 'cru' | 'read' | 'none') => {
    if (mode === 'none') {
      setDeptMatrix({});
      return;
    }
    const next: PermissionMatrix = {};
    for (const mod of PERMISSION_MODULES) {
      if (mode === 'read') next[mod.id] = sanitizeActionsForModule(mod.id, ['read']);
      else if (mode === 'cru') next[mod.id] = sanitizeActionsForModule(mod.id, LEGACY_UPGRADE_ACTIONS);
      else next[mod.id] = [...mod.supportedActions];
    }
    setDeptMatrix(next);
  };

  const savePermissions = async () => {
    if (!selectedDept) return;
    setSavingMatrix(true);
    try {
      await axios.put(
        `/api/settings/departments/${selectedDept.id}/permissions`,
        { permissions: deptMatrix },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setPermissionModalOpen(false);
      fetchData();
    } catch (error: any) {
      alert(error.response?.data?.error || '儲存權限失敗');
    } finally {
      setSavingMatrix(false);
    }
  };

  if (!perm.canRead) {
    return <div className="p-8 text-center text-red-500 font-bold">權限不足，缺少系統設定讀取權限</div>;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-slate-800 rounded-lg text-white">
          <SettingsIcon size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">系統設定與權限矩陣</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            設定各部門預設「新增 (C)／讀取 (R)／修改 (U)／刪除 (D)」權限；單一帳號例外請至「帳號管理」設定個人覆寫
          </p>
        </div>
      </div>

      <div className="flex gap-4 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('depts')}
          className={`pb-3.5 px-4 font-medium transition-colors flex items-center gap-2 ${
            activeTab === 'depts'
              ? 'text-indigo-600 border-b-2 border-indigo-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users size={18} /> 部門與 CRUD 權限管理
        </button>
        <button
          onClick={() => setActiveTab('roles')}
          className={`pb-3.5 px-4 font-medium transition-colors flex items-center gap-2 ${
            activeTab === 'roles'
              ? 'text-indigo-600 border-b-2 border-indigo-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Shield size={18} /> 角色與資料範圍層級
        </button>
        <button
          onClick={() => setActiveTab('smtp')}
          className={`pb-3.5 px-4 font-medium transition-colors flex items-center gap-2 ${
            activeTab === 'smtp'
              ? 'text-indigo-600 border-b-2 border-indigo-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Mail size={18} /> SMTP 郵件伺服器
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        {activeTab === 'smtp' && (
          <div className="max-w-2xl space-y-6">
            <h3 className="text-lg font-bold text-slate-800 border-b pb-2">Email 推播設定</h3>
            <p className="text-sm text-slate-500">
              配置 SMTP 以便系統能夠自動寄送晨間提醒與任務指派通知。
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">SMTP 伺服器位置</label>
                <input
                  type="text"
                  disabled={!perm.canUpdate}
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                  placeholder="e.g. smtp.gmail.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  SMTP 連接埠 (Port)
                </label>
                <input
                  type="text"
                  disabled={!perm.canUpdate}
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                  placeholder="e.g. 465 或 587"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">SMTP 使用者名稱</label>
                <input
                  type="text"
                  disabled={!perm.canUpdate}
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                  placeholder="your-email@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  SMTP 密碼 / 應用程式密碼
                </label>
                <input
                  type="password"
                  disabled={!perm.canUpdate}
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {perm.canUpdate && (
              <button
                onClick={handleSaveSmtp}
                className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
              >
                <Save size={18} /> 儲存設定
              </button>
            )}
          </div>
        )}

        {activeTab === 'depts' && (
          <div className="space-y-6">
            {perm.canCreate && (
              <div className="flex gap-4 items-end">
                <div className="flex-1 max-w-sm">
                  <label className="block text-sm font-medium text-slate-700 mb-1">新增部門名稱</label>
                  <input
                    type="text"
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-indigo-500"
                    placeholder="例如：法務部"
                  />
                </div>
                <button
                  onClick={handleAddDept}
                  className="flex items-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-lg hover:bg-slate-700 transition-colors"
                >
                  <Plus size={18} /> 新增部門
                </button>
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-600 flex flex-wrap items-center gap-4">
              <span className="font-bold text-slate-700">權限縮寫說明：</span>
              {(['read', 'create', 'update', 'delete'] as PermissionAction[]).map((a) => (
                <span key={a} className="inline-flex items-center gap-1">
                  <span className={`px-1.5 py-0.5 rounded border font-mono font-bold ${ACTION_SHORT_BADGE[a].color}`}>
                    {ACTION_SHORT_BADGE[a].short}
                  </span>
                  <span>{ACTION_SHORT_BADGE[a].label}</span>
                </span>
              ))}
              <span className="text-slate-500 ml-auto">
                ＊資料範圍：一般員工（Lv.&lt;50）僅能改/刪本人建立紀錄；部門主管以上（Lv.&ge;50）可改/刪全部
              </span>
            </div>

            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b">
                  <tr>
                    <th className="p-3 text-slate-600 font-medium whitespace-nowrap">部門名稱</th>
                    <th className="p-3 text-slate-600 font-medium w-full">目前已授權功能模組與 CRUD 權限</th>
                    <th className="p-3 text-right text-slate-600 font-medium whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {departments.map((dept) => {
                    const matrix = normalizePermissions(dept.permissions);
                    const activeMods = PERMISSION_MODULES.filter((m) => (matrix[m.id]?.length || 0) > 0);
                    return (
                      <tr key={dept.id} className="hover:bg-slate-50 align-top">
                        <td className="p-3 font-bold text-slate-800 whitespace-nowrap">{dept.name}</td>
                        <td className="p-3 text-sm">
                          <div className="flex flex-wrap gap-2">
                            {activeMods.map((mod) => {
                              const acts = matrix[mod.id] || [];
                              return (
                                <div
                                  key={mod.id}
                                  className="inline-flex items-center gap-1.5 bg-white border border-slate-200 shadow-2xs px-2.5 py-1 rounded-md text-xs"
                                >
                                  <span className="font-bold text-slate-700">{mod.name}</span>
                                  <span className="inline-flex gap-0.5">
                                    {(['read', 'create', 'update', 'delete'] as PermissionAction[])
                                      .filter((a) => acts.includes(a))
                                      .map((a) => (
                                        <span
                                          key={a}
                                          title={ACTION_SHORT_BADGE[a].label}
                                          className={`px-1 rounded border text-[10px] font-mono font-extrabold ${ACTION_SHORT_BADGE[a].color}`}
                                        >
                                          {ACTION_SHORT_BADGE[a].short}
                                        </span>
                                      ))}
                                  </span>
                                </div>
                              );
                            })}
                            {activeMods.length === 0 && (
                              <span className="text-slate-400 text-xs italic">尚未配置任何模組權限</span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {perm.isSuperAdmin && (
                              <button
                                onClick={() => openPermissionModal(dept)}
                                className="text-indigo-600 hover:text-indigo-800 px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 border border-indigo-200 text-xs flex items-center gap-1 font-bold"
                              >
                                <CheckSquare size={14} /> 權限矩陣
                              </button>
                            )}
                            {perm.canDelete && (
                              <button
                                onClick={() => handleDeleteDept(dept.id)}
                                className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50"
                                title="刪除部門"
                              >
                                <Trash2 size={16} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'roles' && (
          <div className="space-y-6">
            {perm.isSuperAdmin && (
              <div className="flex gap-4 items-end">
                <div className="flex-1 max-w-xs">
                  <label className="block text-sm font-medium text-slate-700 mb-1">新增角色名稱</label>
                  <input
                    type="text"
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-indigo-500"
                    placeholder="例如：專案經理"
                  />
                </div>
                <div className="flex-1 max-w-xs">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    權限等級 (1~100)
                  </label>
                  <input
                    type="number"
                    value={newRoleLevel}
                    onChange={(e) => setNewRoleLevel(e.target.value)}
                    className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-indigo-500"
                    placeholder="50"
                  />
                </div>
                <button
                  onClick={handleAddRole}
                  className="flex items-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-lg hover:bg-slate-700 transition-colors"
                >
                  <Plus size={18} /> 新增角色
                </button>
              </div>
            )}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
              <div className="font-bold">角色等級（Level）決定「資料範圍（本人 vs 全體）」：</div>
              <div>• <b>Level &ge; 100（最高管理員）</b>：擁有全模組完整 CRUD 權限，並可修改部門矩陣與個人權限覆寫。</div>
              <div>• <b>50 &le; Level &lt; 100（部門主管以上）</b>：依部門/個人 CRUD 矩陣授權，且可修改、刪除該模組內<b>所有人</b>的紀錄。</div>
              <div>• <b>Level &lt; 50（一般員工）</b>：依部門/個人 CRUD 矩陣授權，但「修改／刪除」<b>僅限本人建立或負責</b>的紀錄。</div>
            </div>

            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b">
                  <tr>
                    <th className="p-3 text-slate-600 font-medium">角色名稱</th>
                    <th className="p-3 text-slate-600 font-medium">管理層級與資料範圍</th>
                    <th className="p-3 text-right text-slate-600 font-medium">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {roles.map((role) => (
                    <tr key={role.id} className="hover:bg-slate-50">
                      <td className="p-3 font-medium text-slate-800">{role.name}</td>
                      <td className="p-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            role.level >= 100
                              ? 'bg-purple-100 text-purple-700'
                              : role.level >= 50
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          Level {role.level}｜
                          {role.level >= 100
                            ? '全域最高管理員'
                            : role.level >= 50
                            ? '部門主管（可改/刪全部）'
                            : '一般人員（僅限改/刪本人）'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {perm.isSuperAdmin && (
                          <button
                            onClick={() => handleDeleteRole(role.id)}
                            className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 disabled:opacity-30"
                            disabled={role.name === 'SystemAdmin'}
                          >
                            <Trash2 size={18} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Department 13x4 CRUD Matrix Modal */}
      {permissionModalOpen && selectedDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full flex flex-col max-h-[90vh] overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold">
                  設定【{selectedDept.name}】部門預設 CRUD 權限矩陣
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  勾選「新增 / 修改 / 刪除」會自動啟用「讀取」；取消「讀取」會關閉該模組所有權限
                </p>
              </div>
              <button
                onClick={() => setPermissionModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X size={22} />
              </button>
            </div>

            <div className="px-6 py-2.5 bg-slate-50 border-b flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-600">全表快速套用：</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setAllModulesPreset('cru')}
                  className="px-2.5 py-1 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold"
                >
                  全部設為 CRU（不含刪除）
                </button>
                <button
                  type="button"
                  onClick={() => setAllModulesPreset('all')}
                  className="px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold"
                >
                  全部全開 (CRUD)
                </button>
                <button
                  type="button"
                  onClick={() => setAllModulesPreset('read')}
                  className="px-2.5 py-1 rounded border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 font-bold"
                >
                  全部唯讀 (R)
                </button>
                <button
                  type="button"
                  onClick={() => setAllModulesPreset('none')}
                  className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 font-bold"
                >
                  全部清空
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-5">
              {GROUPS.map((grp) => {
                const mods = PERMISSION_MODULES.filter((m) => m.group === grp);
                return (
                  <div key={grp} className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-100 px-4 py-2 text-xs font-extrabold text-slate-700 tracking-wider">
                      {grp}模組
                    </div>
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50/70 border-b text-xs text-slate-500">
                        <tr>
                          <th className="py-2 px-4 text-left font-bold">功能模組</th>
                          {ORDERED_DISPLAY_ACTIONS.map((col) => (
                            <th key={col.key} className="py-2 px-3 text-center font-bold w-20">
                              {col.title} ({col.sub})
                            </th>
                          ))}
                          <th className="py-2 px-3 text-right font-bold w-40">單列快捷</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {mods.map((mod) => {
                          const current = deptMatrix[mod.id] || [];
                          return (
                            <tr key={mod.id} className="hover:bg-slate-50/80">
                              <td className="py-2.5 px-4 font-bold text-slate-800">{mod.name}</td>
                              {ORDERED_DISPLAY_ACTIONS.map((col) => {
                                const supported = mod.supportedActions.includes(col.key);
                                const checked = current.includes(col.key);
                                return (
                                  <td key={col.key} className="py-2.5 px-3 text-center">
                                    {supported ? (
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleAction(mod.id, col.key)}
                                        className={`w-4 h-4 rounded cursor-pointer ${
                                          col.key === 'delete'
                                            ? 'accent-rose-600'
                                            : 'accent-indigo-600'
                                        }`}
                                      />
                                    ) : (
                                      <span className="text-slate-300 text-xs select-none">—</span>
                                    )}
                                  </td>
                                );
                              })}
                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex gap-1 text-[11px]">
                                  {mod.supportedActions.length > 1 && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setModulePreset(mod.id, 'cru')}
                                        className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold"
                                      >
                                        CRU
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setModulePreset(mod.id, 'all')}
                                        className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold"
                                      >
                                        全開
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setModulePreset(mod.id, 'read')}
                                    className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 hover:bg-sky-100 font-bold"
                                  >
                                    唯讀
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setModulePreset(mod.id, 'none')}
                                    className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 hover:bg-slate-200 font-bold"
                                  >
                                    關
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t flex justify-end gap-3">
              <button
                onClick={() => setPermissionModalOpen(false)}
                className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-lg font-medium"
              >
                取消
              </button>
              <button
                disabled={savingMatrix}
                onClick={savePermissions}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-bold disabled:opacity-50"
              >
                {savingMatrix ? '儲存中...' : '儲存權限矩陣'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemSettings;
