import { useAuthStore } from '../store/authStore';

export const PERMISSION_ACTIONS = ['create', 'read', 'update', 'delete'] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];
export type PermissionMatrix = Record<string, PermissionAction[]>;
export type CustomPermissionOverrides = Record<string, PermissionAction[]>;

export const ACTION_LABELS: Record<PermissionAction, string> = {
  create: '新增',
  read: '讀取',
  update: '修改',
  delete: '刪除',
};

export const ACTION_SHORT_BADGE: Record<PermissionAction, { short: string; label: string; color: string }> = {
  create: { short: 'C', label: '新增', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  read: { short: 'R', label: '讀取', color: 'bg-sky-100 text-sky-700 border-sky-200' },
  update: { short: 'U', label: '修改', color: 'bg-amber-100 text-amber-700 border-amber-200' },
  delete: { short: 'D', label: '刪除', color: 'bg-rose-100 text-rose-700 border-rose-200' },
};

export interface PermissionModule {
  id: string;
  name: string;
  path?: string;
  group: '營運' | '工程' | '系統';
  supportedActions: PermissionAction[];
  legacyDefault?: PermissionAction[];
}

const ALL_CRUD: PermissionAction[] = ['create', 'read', 'update', 'delete'];
export const LEGACY_UPGRADE_ACTIONS: PermissionAction[] = ['create', 'read', 'update'];

// 與 backend/src/permissions.ts 100% 同步
export const PERMISSION_MODULES: PermissionModule[] = [
  { id: 'dashboard', name: '總覽看板', path: '/', group: '營運', supportedActions: ['read'], legacyDefault: ['read'] },
  { id: 'approvals', name: '電子簽核', path: '/approvals', group: '營運', supportedActions: ALL_CRUD, legacyDefault: LEGACY_UPGRADE_ACTIONS },
  { id: 'crm', name: '業務開發', path: '/crm/leads', group: '營運', supportedActions: ALL_CRUD },
  { id: 'budget', name: '預算分析', path: '/budget', group: '營運', supportedActions: ALL_CRUD },
  { id: 'tasks', name: '個人任務', path: '/tasks', group: '營運', supportedActions: ALL_CRUD },
  { id: 'analytics', name: '報表與分析', path: '/analytics', group: '營運', supportedActions: ['read'] },
  { id: 'simulators', name: '設計知識庫與模擬器', path: '/simulators', group: '工程', supportedActions: ALL_CRUD, legacyDefault: LEGACY_UPGRADE_ACTIONS },
  { id: 'projects', name: '專案管理', path: '/projects', group: '工程', supportedActions: ALL_CRUD },
  { id: 'onsite', name: '現場報工', path: '/onsite', group: '工程', supportedActions: ALL_CRUD },
  { id: 'manufacturing', name: '製造報工', path: '/manufacturing', group: '工程', supportedActions: ALL_CRUD },
  { id: 'users', name: '帳號管理', path: '/users', group: '系統', supportedActions: ALL_CRUD },
  { id: 'settings', name: '系統設定', path: '/settings', group: '系統', supportedActions: ALL_CRUD },
  { id: 'system_logs', name: '後臺紀錄', path: '/system-logs', group: '系統', supportedActions: ['read'] },
];

const MODULE_MAP = new Map<string, PermissionModule>(PERMISSION_MODULES.map((m) => [m.id, m]));

export const sanitizeActionsForModule = (moduleId: string, actions: unknown): PermissionAction[] => {
  const mod = MODULE_MAP.get(moduleId);
  if (!mod || !Array.isArray(actions)) return [];
  const allowed = new Set<string>(mod.supportedActions);
  const picked = new Set<PermissionAction>();
  for (const a of actions) {
    if (typeof a === 'string' && (PERMISSION_ACTIONS as readonly string[]).includes(a) && allowed.has(a)) {
      picked.add(a as PermissionAction);
    }
  }
  if (picked.size > 0 && allowed.has('read')) {
    picked.add('read');
  }
  return PERMISSION_ACTIONS.filter((a) => picked.has(a));
};

export const normalizePermissions = (raw: unknown): PermissionMatrix => {
  const matrix: PermissionMatrix = {};
  if (raw == null || Array.isArray(raw)) {
    for (const mod of PERMISSION_MODULES) {
      if (mod.legacyDefault?.length) {
        matrix[mod.id] = sanitizeActionsForModule(mod.id, mod.legacyDefault);
      }
    }
    if (Array.isArray(raw)) {
      for (const id of raw) {
        if (typeof id === 'string' && MODULE_MAP.has(id)) {
          matrix[id] = sanitizeActionsForModule(id, LEGACY_UPGRADE_ACTIONS);
        }
      }
    }
    return matrix;
  }

  if (typeof raw === 'object') {
    for (const [moduleId, actions] of Object.entries(raw as Record<string, unknown>)) {
      const valid = sanitizeActionsForModule(moduleId, actions);
      if (valid.length > 0) {
        matrix[moduleId] = valid;
      }
    }
  }
  return matrix;
};

export const isSuperAdmin = (user: any): boolean => Number(user?.level || 0) >= 100;
export const isManagerOrAbove = (user: any): boolean => Number(user?.level || 0) >= 50;

export const can = (user: any, moduleId: string, action: PermissionAction = 'read'): boolean => {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;
  const matrix = normalizePermissions(user.permissions);
  return Boolean(matrix[moduleId]?.includes(action));
};

export const canAny = (user: any, moduleIds: string[], action: PermissionAction = 'read'): boolean =>
  moduleIds.some((id) => can(user, id, action));

/**
 * 結合「模組 CRUD 權限」與「資料列本人 vs 全體範圍（level < 50 僅限本人）」
 */
export const canModifyRecord = (
  user: any,
  moduleId: string | string[],
  action: 'update' | 'delete',
  ownerIds?: Array<string | null | undefined>,
): boolean => {
  const ids = Array.isArray(moduleId) ? moduleId : [moduleId];
  if (!canAny(user, ids, action)) return false;
  if (isManagerOrAbove(user)) return true;
  if (!ownerIds) return true;
  if (!user?.id) return false;
  return ownerIds.some((oid) => Boolean(oid) && oid === user.id);
};

export const usePermission = (moduleId: string) => {
  const user = useAuthStore((s) => s.user);
  return {
    user,
    isSuperAdmin: isSuperAdmin(user),
    isManager: isManagerOrAbove(user),
    canCreate: can(user, moduleId, 'create'),
    canRead: can(user, moduleId, 'read'),
    canUpdate: can(user, moduleId, 'update'),
    canDelete: can(user, moduleId, 'delete'),
    can: (action: PermissionAction) => can(user, moduleId, action),
    canUpdateRecord: (ownerIds?: Array<string | null | undefined>) =>
      canModifyRecord(user, moduleId, 'update', ownerIds),
    canDeleteRecord: (ownerIds?: Array<string | null | undefined>) =>
      canModifyRecord(user, moduleId, 'delete', ownerIds),
  };
};
