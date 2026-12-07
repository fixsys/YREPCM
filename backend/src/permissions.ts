import { PrismaClient } from '@prisma/client';

// 全系統 13 個功能模組 × CRUD（新增 / 讀取 / 修改 / 刪除）權限定義

export const PERMISSION_ACTIONS = ['create', 'read', 'update', 'delete'] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export type PermissionMatrix = Record<string, PermissionAction[]>;

// 個人權限覆寫：存在 key 代表覆寫該模組（空陣列 [] 代表明確關閉該模組）；不存在 key 代表跟隨所屬部門設定
export type CustomPermissionOverrides = Record<string, PermissionAction[]>;

export interface ModuleDefinition {
  id: string;
  name: string;
  group: '營運' | '工程' | '系統';
  supportedActions: PermissionAction[];
  // 舊版（陣列格式或 null）部門自動轉換預設值
  legacyDefault?: PermissionAction[];
}

const ALL_CRUD: PermissionAction[] = ['create', 'read', 'update', 'delete'];
// 舊版權限升級預設值：轉為 新增 + 讀取 + 修改（不含 刪除，刪除由管理員手動開啟）
export const LEGACY_UPGRADE_ACTIONS: PermissionAction[] = ['create', 'read', 'update'];

export const PERMISSION_MODULES: ModuleDefinition[] = [
  { id: 'dashboard', name: '總覽看板', group: '營運', supportedActions: ['read'], legacyDefault: ['read'] },
  { id: 'approvals', name: '電子簽核', group: '營運', supportedActions: ALL_CRUD, legacyDefault: LEGACY_UPGRADE_ACTIONS },
  { id: 'crm', name: '業務開發', group: '營運', supportedActions: ALL_CRUD },
  { id: 'budget', name: '預算分析', group: '營運', supportedActions: ALL_CRUD },
  { id: 'tasks', name: '個人任務', group: '營運', supportedActions: ALL_CRUD },
  { id: 'analytics', name: '報表與分析', group: '營運', supportedActions: ['read'] },
  { id: 'simulators', name: '設計知識庫與模擬器', group: '工程', supportedActions: ALL_CRUD, legacyDefault: LEGACY_UPGRADE_ACTIONS },
  { id: 'projects', name: '專案管理', group: '工程', supportedActions: ALL_CRUD },
  { id: 'onsite', name: '現場報工', group: '工程', supportedActions: ALL_CRUD },
  { id: 'manufacturing', name: '製造報工', group: '工程', supportedActions: ALL_CRUD },
  { id: 'users', name: '帳號管理', group: '系統', supportedActions: ALL_CRUD },
  { id: 'settings', name: '系統設定', group: '系統', supportedActions: ALL_CRUD },
  { id: 'system_logs', name: '後臺紀錄', group: '系統', supportedActions: ['read'] },
];

const MODULE_MAP = new Map<string, ModuleDefinition>(PERMISSION_MODULES.map((m) => [m.id, m]));
const ACTION_SET = new Set<string>(PERMISSION_ACTIONS);

const sanitizeActionList = (moduleId: string, actions: unknown): PermissionAction[] => {
  const mod = MODULE_MAP.get(moduleId);
  if (!mod || !Array.isArray(actions)) return [];
  const allowedForMod = new Set<string>(mod.supportedActions);
  const picked = new Set<PermissionAction>();
  for (const a of actions) {
    if (typeof a === 'string' && ACTION_SET.has(a) && allowedForMod.has(a)) {
      picked.add(a as PermissionAction);
    }
  }
  if (picked.size > 0 && allowedForMod.has('read')) {
    picked.add('read');
  }
  return PERMISSION_ACTIONS.filter((a) => picked.has(a));
};

/**
 * 將部門 DB 內的 permissions 轉為標準 CRUD 矩陣：
 * - null / undefined / string[]（舊版格式）：
 *   先套用 legacyDefault，再將陣列中已勾選模組轉為 新增 + 讀取 + 修改（不含刪除）
 * - plain object（新版矩陣格式）：
 *   依模組支援動作過濾；若有 create / update / delete 任一項則自動補上 read
 */
export const normalizePermissions = (raw: unknown): PermissionMatrix => {
  const matrix: PermissionMatrix = {};

  if (raw == null || Array.isArray(raw)) {
    for (const mod of PERMISSION_MODULES) {
      if (mod.legacyDefault?.length) {
        matrix[mod.id] = sanitizeActionList(mod.id, mod.legacyDefault);
      }
    }
    if (Array.isArray(raw)) {
      for (const id of raw) {
        if (typeof id === 'string' && MODULE_MAP.has(id)) {
          matrix[id] = sanitizeActionList(id, LEGACY_UPGRADE_ACTIONS);
        }
      }
    }
    return matrix;
  }

  if (typeof raw === 'object') {
    for (const [moduleId, actions] of Object.entries(raw as Record<string, unknown>)) {
      const valid = sanitizeActionList(moduleId, actions);
      if (valid.length > 0) {
        matrix[moduleId] = valid;
      }
    }
  }
  return matrix;
};

/**
 * 清理個人權限覆寫物件：
 * - 不存在的 key 或值為 'inherit' / null -> 不寫入（代表繼承部門）
 * - 值為陣列（可為 [] 代表明確關閉該模組） -> 寫入清理後的動作陣列
 */
export const sanitizeCustomOverrides = (raw: unknown): CustomPermissionOverrides | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: CustomPermissionOverrides = {};
  for (const [moduleId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!MODULE_MAP.has(moduleId)) continue;
    if (val == null || val === 'inherit') continue;
    if (Array.isArray(val)) {
      out[moduleId] = sanitizeActionList(moduleId, val);
    }
  }
  return Object.keys(out).length > 0 ? out : null;
};

/**
 * 合併「部門預設 CRUD 矩陣」與「帳號個人覆寫」得出最終生效權限矩陣
 */
export const mergeEffectivePermissions = (
  deptRaw: unknown,
  userCustomRaw?: unknown,
): PermissionMatrix => {
  const effective: PermissionMatrix = { ...normalizePermissions(deptRaw) };
  const overrides = sanitizeCustomOverrides(userCustomRaw);
  if (!overrides) return effective;

  for (const [moduleId, actions] of Object.entries(overrides)) {
    if (actions.length === 0) {
      delete effective[moduleId];
    } else {
      effective[moduleId] = actions;
    }
  }
  return effective;
};

export const hasPermission = (
  matrix: PermissionMatrix,
  level: number | undefined,
  moduleId: string,
  action: PermissionAction,
): boolean => {
  if ((level || 0) >= 100) return true;
  return Boolean(matrix[moduleId]?.includes(action));
};

/**
 * 資料範圍控管（本人 vs 全體）：
 * - level >= 50（部門主管以上 / 最高管理員）：可修改或刪除全部紀錄
 * - level < 50（一般員工）：僅能修改或刪除自己建立 / 本人關聯的紀錄
 */
export const canModifyByScope = (
  level: number | undefined,
  userId: string | undefined,
  ownerIds: Array<string | null | undefined>,
): boolean => {
  if ((level || 0) >= 50) return true;
  if (!userId) return false;
  return ownerIds.some((oid) => Boolean(oid) && oid === userId);
};

export const methodToAction = (method: string): PermissionAction => {
  switch (method.toUpperCase()) {
    case 'GET':
    case 'HEAD':
    case 'OPTIONS':
      return 'read';
    case 'PUT':
    case 'PATCH':
      return 'update';
    case 'DELETE':
      return 'delete';
    default:
      return 'create';
  }
};

let schemaEnsured = false;
/** 啟動時自動確保 PostgreSQL 具備 User.custom_permissions 欄位，避免遠端一鍵更新未跑 db push 時報錯 */
export const ensurePermissionSchema = async (prisma: PrismaClient): Promise<void> => {
  if (schemaEnsured) return;
  try {
    await prisma.$executeRawUnsafe(
      'ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "custom_permissions" JSONB;',
    );
    schemaEnsured = true;
  } catch (err) {
    console.warn('[Permissions] ensurePermissionSchema warning:', err);
  }
};
