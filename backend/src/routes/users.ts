import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { PrismaClient } from '@prisma/client';
import { authenticateToken, AuthRequest } from '../middleware/authMiddleware';
import { invalidatePermissionCache } from '../middleware/permissionMiddleware';
import {
  ensurePermissionSchema,
  mergeEffectivePermissions,
  normalizePermissions,
  sanitizeCustomOverrides,
} from '../permissions';

const router = Router();
const prisma = new PrismaClient();

const actorLevel = (req: AuthRequest) => Number(req.user?.level || 0);

const roleLevelOf = async (roleId?: string | null) => {
  if (!roleId) return 0;
  const role = await prisma.role.findUnique({ where: { id: roleId } });
  return role?.level || 0;
};

const userLevelOf = async (userId: string) => {
  const u = await prisma.user.findUnique({ where: { id: userId }, include: { role: true } });
  return u ? u.role?.level || 0 : null;
};

const guardHierarchy = async (
  req: AuthRequest,
  res: any,
  opts: { targetUserId?: string; assignRoleId?: string | null },
) => {
  const level = actorLevel(req);
  if (level >= 100) return true;
  if (opts.targetUserId) {
    const targetLevel = await userLevelOf(opts.targetUserId);
    if (targetLevel === null) {
      res.status(404).json({ error: '找不到使用者' });
      return false;
    }
    if (targetLevel >= level && opts.targetUserId !== req.user?.id) {
      res.status(403).json({ error: '權限不足：不可管理角色層級高於或等於自己的帳號' });
      return false;
    }
  }
  if (opts.assignRoleId !== undefined && (await roleLevelOf(opts.assignRoleId)) >= level) {
    res.status(403).json({ error: '權限不足：不可指派高於或等於自己的角色層級' });
    return false;
  }
  return true;
};

const formatUserRow = (u: any) => ({
  id: u.id,
  account: u.account,
  name: u.name,
  email: u.email,
  department: u.department
    ? { ...u.department, permissions: normalizePermissions(u.department.permissions) }
    : null,
  role: u.role,
  is_active: u.is_active,
  custom_permissions: sanitizeCustomOverrides(u.custom_permissions),
  effective_permissions: mergeEffectivePermissions(
    u.department?.permissions,
    u.custom_permissions,
  ),
});

// Get all users（已登入可讀供人員選單使用；同時附帶標準化部門權限與個人覆寫）
router.get('/', authenticateToken, async (_req: AuthRequest, res) => {
  try {
    await ensurePermissionSchema(prisma);
    const users = await prisma.user.findMany({
      include: { department: true, role: true },
      orderBy: { created_at: 'desc' },
    });
    res.json(users.map(formatUserRow));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '獲取使用者失敗' });
  }
});

// Create user（moduleGuard: users.create）
router.post('/', authenticateToken, async (req: AuthRequest, res) => {
  const { account, password, name, email, department_id, role_id } = req.body;
  if (!(await guardHierarchy(req, res, { assignRoleId: role_id || null }))) return;
  try {
    await ensurePermissionSchema(prisma);
    const password_hash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        account,
        password_hash,
        name,
        email,
        department_id: department_id || null,
        role_id: role_id || null,
      },
      include: { department: true, role: true },
    });
    res.json(formatUserRow(user));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '建立使用者失敗，帳號可能已存在' });
  }
});

// Update user（moduleGuard: users.update）
router.put('/:id', authenticateToken, async (req: AuthRequest, res) => {
  const userId = req.params.id as string;
  const { name, email, department_id, role_id, is_active } = req.body;
  if (
    !(await guardHierarchy(req, res, {
      targetUserId: userId,
      assignRoleId: role_id === undefined ? undefined : role_id || null,
    }))
  ) {
    return;
  }
  try {
    await ensurePermissionSchema(prisma);
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        name,
        email,
        department_id: department_id || null,
        role_id: role_id || null,
        ...(is_active !== undefined ? { is_active: Boolean(is_active) } : {}),
      },
      include: { department: true, role: true },
    });
    invalidatePermissionCache(userId);
    res.json(formatUserRow(user));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '更新使用者失敗' });
  }
});

// 設定單一帳號個人權限覆寫（僅限最高管理員 Level >= 100，防止自我提權）
router.put('/:id/permissions', authenticateToken, async (req: AuthRequest, res) => {
  if (actorLevel(req) < 100) {
    return res.status(403).json({ error: '權限不足：僅最高管理員（Level ≥ 100）可設定個人權限覆寫' });
  }
  const userId = req.params.id as string;
  try {
    await ensurePermissionSchema(prisma);
    const cleaned = sanitizeCustomOverrides(req.body?.custom_permissions);
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        custom_permissions: cleaned === null ? Prisma.DbNull : cleaned,
      } as any,
      include: { department: true, role: true },
    });
    invalidatePermissionCache(userId);
    res.json(formatUserRow(user));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '更新個人權限覆寫失敗' });
  }
});

// Reset password（moduleGuard: users.update）
router.post('/:id/reset-password', authenticateToken, async (req: AuthRequest, res) => {
  const userId = req.params.id as string;
  if (!(await guardHierarchy(req, res, { targetUserId: userId }))) return;
  const { newPassword } = req.body;
  try {
    const password_hash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: {
        password_hash,
        force_password_change: true,
      },
    });
    res.json({ message: '密碼已重設' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '重設密碼失敗' });
  }
});

// Delete user（moduleGuard: users.delete）
router.delete('/:id', authenticateToken, async (req: AuthRequest, res) => {
  const userId = req.params.id as string;
  if (userId === req.user?.id) {
    return res.status(400).json({ error: '不可刪除目前登入中的帳號' });
  }
  if (!(await guardHierarchy(req, res, { targetUserId: userId }))) return;
  try {
    await prisma.$transaction([
      prisma.notification.deleteMany({ where: { user_id: userId } }),
      prisma.user.delete({ where: { id: userId } }),
    ]);
    invalidatePermissionCache(userId);
    res.json({ message: '帳號已刪除' });
  } catch (error) {
    console.error(error);
    res.status(409).json({
      error: '此帳號已有專案、任務、報工或簽核等歷史關聯紀錄，無法直接刪除，請改用「停用帳號」',
    });
  }
});

export default router;
