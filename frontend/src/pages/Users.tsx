import { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';
import {
  Plus,
  Users as UsersIcon,
  Edit2,
  KeyRound,
  Sliders,
  Trash2,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  ACTION_SHORT_BADGE,
  PERMISSION_MODULES,
  normalizePermissions,
  sanitizeActionsForModule,
  usePermission,
} from '../utils/permissions';
import type { CustomPermissionOverrides, PermissionAction } from '../utils/permissions';

const ORDERED_COLS: { key: PermissionAction; title: string; sub: string }[] = [
  { key: 'read', title: '讀取', sub: 'R' },
  { key: 'create', title: '新增', sub: 'C' },
  { key: 'update', title: '修改', sub: 'U' },
  { key: 'delete', title: '刪除', sub: 'D' },
];

const Users = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);

  const [formData, setFormData] = useState({
    account: '',
    password: '',
    name: '',
    email: '',
    department_id: '',
    role_id: '',
    is_active: true,
  });
  const [resetPassword, setResetPassword] = useState('');
  const [submitError, setSubmitError] = useState('');

  // 個人權限覆寫暫存：key 存在代表「自訂覆寫」（可為 [] 代表明確禁用），key 不存在代表「繼承部門」
  const [userOverrides, setUserOverrides] = useState<CustomPermissionOverrides>({});
  const [savingOverrides, setSavingOverrides] = useState(false);

  const { token, user: currentUser, updateUser } = useAuthStore();
  const perm = usePermission('users');

  const fetchUsers = async () => {
    try {
      const res = await axios.get('/api/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(res.data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const [deptRes, roleRes] = await Promise.all([
        axios.get('/api/settings/departments', { headers: { Authorization: `Bearer ${token}` } }),
        axios.get('/api/settings/roles', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      setDepartments(deptRes.data || []);
      setRoles(roleRes.data || []);
      if (deptRes.data?.length > 0 && roleRes.data?.length > 0) {
        setFormData((prev) => ({
          ...prev,
          department_id: deptRes.data[0].id,
          role_id: roleRes.data[0].id,
        }));
      }
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (token && perm.canRead) {
      fetchUsers();
      fetchSettings();
    }
  }, [token, perm.canRead]);

  if (!perm.canRead) {
    return <div className="p-8 text-center text-red-500 font-medium">權限不足，缺少帳號管理讀取權限。</div>;
  }

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    try {
      if (selectedUser) {
        await axios.put(
          `/api/users/${selectedUser.id}`,
          {
            name: formData.name,
            email: formData.email,
            department_id: formData.department_id,
            role_id: formData.role_id,
            is_active: formData.is_active,
          },
          { headers: { Authorization: `Bearer ${token}` } },
        );
      } else {
        await axios.post('/api/users', formData, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      setIsModalOpen(false);
      fetchUsers();
    } catch (error: any) {
      setSubmitError(error.response?.data?.error || '操作失敗');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    try {
      await axios.post(
        `/api/users/${selectedUser.id}/reset-password`,
        { newPassword: resetPassword },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setIsResetModalOpen(false);
      alert('密碼已重設');
    } catch (error: any) {
      setSubmitError(error.response?.data?.error || '重設密碼失敗');
    }
  };

  const handleDeleteUser = async (u: any) => {
    if (!confirm(`確定要刪除帳號「${u.name} (${u.account})」嗎？`)) return;
    try {
      await axios.delete(`/api/users/${u.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchUsers();
    } catch (error: any) {
      alert(error.response?.data?.error || '刪除帳號失敗');
    }
  };

  const openCreateModal = () => {
    setSelectedUser(null);
    setSubmitError('');
    setFormData({
      account: '',
      password: '',
      name: '',
      email: '',
      department_id: departments[0]?.id || '',
      role_id: roles[roles.length - 1]?.id || roles[0]?.id || '',
      is_active: true,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (u: any) => {
    setSelectedUser(u);
    setSubmitError('');
    setFormData({
      account: u.account,
      password: '',
      name: u.name,
      email: u.email || '',
      department_id: u.department?.id || '',
      role_id: u.role?.id || '',
      is_active: u.is_active !== false,
    });
    setIsModalOpen(true);
  };

  const openResetModal = (u: any) => {
    setSelectedUser(u);
    setSubmitError('');
    setResetPassword('');
    setIsResetModalOpen(true);
  };

  const openOverrideModal = (u: any) => {
    setSelectedUser(u);
    setUserOverrides(u.custom_permissions ? { ...u.custom_permissions } : {});
    setIsOverrideModalOpen(true);
  };

  const toggleUserOverrideMode = (moduleId: string, deptBase: PermissionAction[]) => {
    setUserOverrides((prev) => {
      const next = { ...prev };
      if (Object.prototype.hasOwnProperty.call(next, moduleId)) {
        delete next[moduleId]; // 切回繼承部門
      } else {
        next[moduleId] = [...deptBase]; // 切換為自訂覆寫（以部門現況為起點）
      }
      return next;
    });
  };

  const toggleUserOverrideAction = (
    moduleId: string,
    action: PermissionAction,
    deptBase: PermissionAction[],
  ) => {
    setUserOverrides((prev) => {
      const isOverridden = Object.prototype.hasOwnProperty.call(prev, moduleId);
      const seed = isOverridden ? prev[moduleId] : deptBase;
      const set = new Set<PermissionAction>(seed || []);
      if (set.has(action)) {
        if (action === 'read') set.clear();
        else set.delete(action);
      } else {
        set.add(action);
        set.add('read');
      }
      return {
        ...prev,
        [moduleId]: sanitizeActionsForModule(moduleId, Array.from(set)),
      };
    });
  };

  const saveUserOverrides = async () => {
    if (!selectedUser) return;
    setSavingOverrides(true);
    try {
      const res = await axios.put(
        `/api/users/${selectedUser.id}/permissions`,
        { custom_permissions: userOverrides },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (currentUser && currentUser.id === selectedUser.id && res.data?.effective_permissions) {
        updateUser({
          ...currentUser,
          permissions: res.data.effective_permissions,
          custom_permissions: res.data.custom_permissions,
        });
      }
      setIsOverrideModalOpen(false);
      fetchUsers();
    } catch (error: any) {
      alert(error.response?.data?.error || '儲存個人權限覆寫失敗');
    } finally {
      setSavingOverrides(false);
    }
  };

  const selectedUserDeptMatrix = selectedUser
    ? normalizePermissions(
        departments.find((d) => d.id === selectedUser.department?.id)?.permissions ??
          selectedUser.department?.permissions,
      )
    : {};

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-purple-100 rounded-lg text-purple-600">
            <UsersIcon size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">帳號與個人權限覆寫管理</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              帳號預設繼承所屬部門之 CRUD 權限矩陣；最高管理員可針對單一帳號進行個別模組微調覆寫
            </p>
          </div>
        </div>
        {perm.canCreate && (
          <button
            onClick={openCreateModal}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium transition-colors shadow-sm"
          >
            <Plus size={18} /> 新增帳號
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500">載入中...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 font-medium border-b border-slate-200">
                <tr>
                  <th className="px-5 py-4">帳號 / 狀態</th>
                  <th className="px-5 py-4">姓名</th>
                  <th className="px-5 py-4">部門</th>
                  <th className="px-5 py-4">角色與資料範圍</th>
                  <th className="px-5 py-4">權限來源</th>
                  <th className="px-5 py-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const overrideCount = u.custom_permissions
                    ? Object.keys(u.custom_permissions).length
                    : 0;
                  const lvl = Number(u.role?.level || 0);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-4 font-medium text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>{u.account}</span>
                          {u.is_active === false && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[11px] font-bold">
                              已停用
                            </span>
                          )}
                        </div>
                        {u.email && <div className="text-xs text-slate-400">{u.email}</div>}
                      </td>
                      <td className="px-5 py-4 font-medium text-slate-700">{u.name}</td>
                      <td className="px-5 py-4 text-slate-600">{u.department?.name || '無'}</td>
                      <td className="px-5 py-4">
                        <span
                          className={`px-2 py-1 rounded text-xs font-bold ${
                            lvl >= 100
                              ? 'bg-purple-100 text-purple-700'
                              : lvl >= 50
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {u.role?.name || '無'} (Lv.{lvl})
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {lvl >= 100 ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            全域完整權限
                          </span>
                        ) : overrideCount > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            個人覆寫 {overrideCount} 模組
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                            繼承部門預設
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {perm.isSuperAdmin && lvl < 100 && (
                            <button
                              onClick={() => openOverrideModal(u)}
                              className="px-2.5 py-1.5 text-indigo-600 hover:bg-indigo-50 border border-indigo-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors"
                              title="設定此帳號的個人 CRUD 權限覆寫"
                            >
                              <Sliders size={13} /> 個人權限
                            </button>
                          )}
                          {perm.canUpdate && (
                            <>
                              <button
                                onClick={() => openEditModal(u)}
                                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="編輯帳號"
                              >
                                <Edit2 size={16} />
                              </button>
                              <button
                                onClick={() => openResetModal(u)}
                                className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                                title="重設密碼"
                              >
                                <KeyRound size={16} />
                              </button>
                            </>
                          )}
                          {perm.canDelete && u.id !== currentUser?.id && (
                            <button
                              onClick={() => handleDeleteUser(u)}
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="刪除帳號"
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
        )}
      </div>

      {/* Create / Edit User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800">
                {selectedUser ? '編輯帳號' : '新增帳號'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateOrUpdate} className="p-6 space-y-4">
              {submitError && (
                <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{submitError}</div>
              )}

              {!selectedUser && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">登入帳號</label>
                    <input
                      required
                      type="text"
                      value={formData.account}
                      onChange={(e) => setFormData({ ...formData, account: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">初始密碼</label>
                    <input
                      required
                      type="password"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">姓名</label>
                <input
                  required
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email 信箱</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="example@domain.com"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">部門</label>
                  <select
                    required
                    value={formData.department_id}
                    onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">系統角色</label>
                  <select
                    required
                    value={formData.role_id}
                    onChange={(e) => setFormData({ ...formData, role_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} (Lv.{r.level})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedUser && (
                <label className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                  <span className="text-sm font-medium text-slate-700">啟用此帳號登入權限</span>
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 accent-blue-600 rounded"
                  />
                </label>
              )}

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors"
                >
                  {selectedUser ? '儲存' : '新增'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {isResetModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-lg font-bold text-slate-800">
                重設密碼 ({selectedUser?.account})
              </h3>
              <button
                onClick={() => setIsResetModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-6 space-y-4">
              {submitError && (
                <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{submitError}</div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">新密碼</label>
                <input
                  required
                  type="password"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsResetModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 font-medium transition-colors"
                >
                  重設
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Individual User Custom Permission Override Modal */}
      {isOverrideModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full flex flex-col max-h-[90vh] overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold">
                  個人權限覆寫｜{selectedUser.name}（{selectedUser.account}）
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  所屬部門：{selectedUser.department?.name || '未指派'} ｜ 角色：
                  {selectedUser.role?.name || '無'} (Lv.{selectedUser.role?.level || 0}，
                  {Number(selectedUser.role?.level || 0) >= 50
                    ? '可改/刪全部紀錄'
                    : '僅能改/刪本人建立紀錄'}
                  )
                </p>
              </div>
              <button
                onClick={() => setIsOverrideModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X size={22} />
              </button>
            </div>

            <div className="px-6 py-2.5 bg-indigo-50/70 border-b flex items-center justify-between text-xs">
              <span className="text-slate-700">
                點擊任一核取方塊即自動切換該模組為<b>「自訂覆寫」</b>；未覆寫的模組將自動跟隨所屬部門設定。
              </span>
              <button
                type="button"
                onClick={() => setUserOverrides({})}
                className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold inline-flex items-center gap-1"
              >
                <RotateCcw size={12} /> 全部恢復繼承部門
              </button>
            </div>

            <div className="overflow-y-auto flex-1 px-6 py-4">
              <table className="w-full text-sm border border-slate-200 rounded-xl overflow-hidden">
                <thead className="bg-slate-100 text-xs text-slate-600 border-b">
                  <tr>
                    <th className="py-2.5 px-4 text-left font-bold">功能模組</th>
                    <th className="py-2.5 px-3 text-left font-bold">部門預設</th>
                    <th className="py-2.5 px-3 text-center font-bold">模式</th>
                    {ORDERED_COLS.map((c) => (
                      <th key={c.key} className="py-2.5 px-3 text-center font-bold w-18">
                        {c.title} ({c.sub})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PERMISSION_MODULES.map((mod) => {
                    const deptBase = selectedUserDeptMatrix[mod.id] || [];
                    const isOverridden = Object.prototype.hasOwnProperty.call(
                      userOverrides,
                      mod.id,
                    );
                    const effectiveRow = isOverridden ? userOverrides[mod.id] || [] : deptBase;

                    return (
                      <tr
                        key={mod.id}
                        className={
                          isOverridden ? 'bg-indigo-50/50 hover:bg-indigo-50' : 'hover:bg-slate-50'
                        }
                      >
                        <td className="py-2.5 px-4 font-bold text-slate-800">{mod.name}</td>
                        <td className="py-2.5 px-3">
                          {deptBase.length > 0 ? (
                            <div className="inline-flex gap-0.5">
                              {(['read', 'create', 'update', 'delete'] as PermissionAction[])
                                .filter((a) => deptBase.includes(a))
                                .map((a) => (
                                  <span
                                    key={a}
                                    className={`px-1 rounded border text-[10px] font-mono font-bold ${ACTION_SHORT_BADGE[a].color}`}
                                  >
                                    {ACTION_SHORT_BADGE[a].short}
                                  </span>
                                ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">無</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => toggleUserOverrideMode(mod.id, deptBase)}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                              isOverridden
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {isOverridden ? '自訂覆寫' : '跟隨部門'}
                          </button>
                        </td>
                        {ORDERED_COLS.map((col) => {
                          const supported = mod.supportedActions.includes(col.key);
                          const checked = effectiveRow.includes(col.key);
                          return (
                            <td key={col.key} className="py-2.5 px-3 text-center">
                              {supported ? (
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleUserOverrideAction(mod.id, col.key, deptBase)
                                  }
                                  className={`w-4 h-4 rounded cursor-pointer ${
                                    !isOverridden
                                      ? 'opacity-55 accent-slate-500'
                                      : col.key === 'delete'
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t flex justify-end gap-3">
              <button
                onClick={() => setIsOverrideModalOpen(false)}
                className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-lg font-medium"
              >
                取消
              </button>
              <button
                disabled={savingOverrides}
                onClick={saveUserOverrides}
                className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-bold disabled:opacity-50"
              >
                {savingOverrides ? '儲存中...' : '儲存個人權限覆寫'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Users;
