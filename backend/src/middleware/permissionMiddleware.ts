import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { AuthRequest } from './authMiddleware';
import {
  PERMISSION_MODULES,
  PermissionAction,
  PermissionMatrix,
  canModifyByScope,
  ensurePermissionSchema,
  hasPermission,
  mergeEffectivePermissions,
  methodToAction,
} from '../permissions';

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-jwt-key';

const MODULE_NAME_MAP = new Map<string, string>(PERMISSION_MODULES.map((m) => [m.id, m.name]));

export const ACTION_LABEL: Record<PermissionAction, string> = {
  create: '新增',
  read: '讀取',
  update: '修改',
  delete: '刪除',
};

// ---------- 使用者生效權限快取（修改部門或個人覆寫後呼叫 invalidatePermissionCache 立即生效） ----------
export interface CachedUserPerm {
  level: number;
  role: string;
  department: string;
  matrix: PermissionMatrix;
  expires: number;
}

const CACHE_TTL_MS = 15_000;
const permCache = new Map<string, CachedUserPerm>();

export const invalidatePermissionCache = (userId?: string) => {
  if (userId) permCache.delete(userId);
  else permCache.clear();
};

export const getUserPermissions = async (userId: string): Promise<CachedUserPerm | null> => {
  const hit = permCache.get(userId);
  if (hit && hit.expires > Date.now()) return hit;

  await ensurePermissionSchema(prisma);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: true, department: true },
  });
  if (!user || !user.is_active) {
    permCache.delete(userId);
    return null;
  }

  const entry: CachedUserPerm = {
    level: user.role?.level || 0,
    role: user.role?.name || '',
    department: user.department?.name || '',
    matrix: mergeEffectivePermissions(
      user.department?.permissions,
      (user as any).custom_permissions,
    ),
    expires: Date.now() + CACHE_TTL_MS,
  };
  permCache.set(userId, entry);
  return entry;
};

const resolveUser = (req: AuthRequest): AuthRequest['user'] | null => {
  if (req.user) return req.user;
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthRequest['user'];
    req.user = decoded;
    return decoded || null;
  } catch {
    return null;
  }
};

/** 檢查當前使用者是否具備指定模組（任一）之 C/R/U/D 權限，並同步最新角色層級至 req.user */
export const checkPermission = async (
  req: AuthRequest,
  res: Response,
  moduleIds: string | string[],
  action: PermissionAction,
): Promise<boolean> => {
  const user = resolveUser(req);
  if (!user) {
    res.status(401).json({ error: '未授權' });
    return false;
  }
  const perm = await getUserPermissions(user.id);
  if (!perm) {
    res.status(403).json({ error: '帳號不存在或已停用' });
    return false;
  }
  // 同步最新層級與部門，讓角色/部門調整不必重登即可生效
  req.user = {
    ...user,
    level: perm.level,
    role: perm.role,
    department: perm.department,
  };

  const ids = Array.isArray(moduleIds) ? moduleIds : [moduleIds];
  if (ids.some((id) => hasPermission(perm.matrix, perm.level, id, action))) {
    return true;
  }

  const modNames = ids.map((id) => MODULE_NAME_MAP.get(id) || id).join(' / ');
  res.status(403).json({
    error: `權限不足：缺少「${modNames}」的【${ACTION_LABEL[action]}】權限`,
    module: ids,
    action,
  });
  return false;
};

/**
 * 檢查資料列「本人 vs 全體」範圍：
 * - level >= 50（部門主管以上）：放行全部紀錄
 * - level < 50（一般員工）：僅能修改或刪除本人建立 / 負責之紀錄
 */
export const checkRecordScope = (
  req: AuthRequest,
  res: Response,
  ownerIds: Array<string | null | undefined>,
  actionLabel = '修改或刪除',
): boolean => {
  if (canModifyByScope(req.user?.level, req.user?.id, ownerIds)) {
    return true;
  }
  res.status(403).json({
    error: `權限不足：一般人員（Level < 50）僅能${actionLabel}本人建立或負責的紀錄`,
  });
  return false;
};

// ---------- 路由前綴層級守門 ----------
export interface ModuleGuardRule {
  method?: string | string[];
  path: RegExp;
  action?: PermissionAction | 'public' | 'auth';
  modules?: string[];
}

export interface ModuleGuardOptions {
  modules: string[];
  readModules?: string[];
  rules?: ModuleGuardRule[];
}

const matchMethod = (rule: ModuleGuardRule, method: string) => {
  if (!rule.method) return true;
  const list = Array.isArray(rule.method) ? rule.method : [rule.method];
  return list.map((m) => m.toUpperCase()).includes(method.toUpperCase());
};

export const moduleGuard = (options: ModuleGuardOptions) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const rule = options.rules?.find((r) => matchMethod(r, req.method) && r.path.test(req.path));
      if (rule?.action === 'public') return next();

      const user = resolveUser(req);
      if (!user) return next(); // 交由後續 authenticateToken 回 401（或公開路由放行）

      if (rule?.action === 'auth') {
        const perm = await getUserPermissions(user.id);
        if (!perm) return res.status(403).json({ error: '帳號不存在或已停用' });
        req.user = { ...user, level: perm.level, role: perm.role, department: perm.department };
        return next();
      }

      const action: PermissionAction =
        (rule?.action as PermissionAction) || methodToAction(req.method);
      let modules = rule?.modules || options.modules;
      if (action === 'read' && !rule?.modules && options.readModules?.length) {
        modules = [...modules, ...options.readModules];
      }

      const ok = await checkPermission(req, res, modules, action);
      if (ok) next();
    } catch (err) {
      console.error('[moduleGuard]', err);
      res.status(500).json({ error: '權限檢查失敗' });
    }
  };
};
