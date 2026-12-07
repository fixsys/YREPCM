import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken, AuthRequest } from '../middleware/authMiddleware';
import { invalidatePermissionCache } from '../middleware/permissionMiddleware';
import { PERMISSION_ACTIONS, PERMISSION_MODULES, normalizePermissions } from '../permissions';

const router = Router();
const prisma = new PrismaClient();

// 變更權限矩陣與角色層級本身僅限最高管理員（Level >= 100），防止自我提權
const requireSuperAdmin = (req: AuthRequest, res: any): boolean => {
  if (Number(req.user?.level || 0) >= 100) return true;
  res.status(403).json({ error: '權限不足：僅最高管理員（Level ≥ 100）可修改權限矩陣與角色層級' });
  return false;
};

router.get('/permission-definitions', authenticateToken, (_req, res) => {
  res.json({ modules: PERMISSION_MODULES, actions: PERMISSION_ACTIONS });
});

// Get settings（moduleGuard: settings.read）
router.get('/', authenticateToken, async (_req, res) => {
  try {
    const settings = await prisma.systemSetting.findMany();
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

// Update settings（moduleGuard: settings.update）
router.post('/', authenticateToken, async (req, res) => {
  const { settings } = req.body;
  try {
    for (const setting of settings || []) {
      await prisma.systemSetting.upsert({
        where: { key: setting.key },
        update: { value: setting.value },
        create: { key: setting.key, value: setting.value },
      });
    }
    res.json({ message: 'Settings updated successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// --- Departments ---
router.get('/departments', authenticateToken, async (_req, res) => {
  try {
    const departments = await prisma.department.findMany({ orderBy: { created_at: 'asc' } });
    res.json(
      departments.map((d) => ({
        ...d,
        permissions: normalizePermissions(d.permissions),
      })),
    );
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch departments' });
  }
});

router.post('/departments', authenticateToken, async (req, res) => {
  try {
    const { name, description } = req.body;
    const initialPerms = normalizePermissions({});
    const dept = await prisma.department.create({
      data: { name, description, permissions: initialPerms },
    });
    res.json({ ...dept, permissions: normalizePermissions(dept.permissions) });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create department' });
  }
});

router.put('/departments/:id', authenticateToken, async (req, res) => {
  try {
    const { name, description } = req.body;
    const dept = await prisma.department.update({
      where: { id: req.params.id as string },
      data: { name, description },
    });
    invalidatePermissionCache();
    res.json({ ...dept, permissions: normalizePermissions(dept.permissions) });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update department' });
  }
});

router.put('/departments/:id/permissions', authenticateToken, async (req: AuthRequest, res) => {
  if (!requireSuperAdmin(req, res)) return;
  try {
    const raw = req.body?.permissions;
    if (raw == null || Array.isArray(raw) || typeof raw !== 'object') {
      return res.status(400).json({
        error: 'permissions 必須為 { 模組ID: ["create","read","update","delete"] } 矩陣格式',
      });
    }
    const permissions = normalizePermissions(raw);
    const dept = await prisma.department.update({
      where: { id: req.params.id as string },
      data: { permissions },
    });
    invalidatePermissionCache();
    res.json({ ...dept, permissions });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update permissions' });
  }
});

router.delete('/departments/:id', authenticateToken, async (req, res) => {
  try {
    await prisma.department.delete({ where: { id: req.params.id as string } });
    invalidatePermissionCache();
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete department (might be in use)' });
  }
});

// --- Roles ---
router.get('/roles', authenticateToken, async (_req, res) => {
  try {
    const roles = await prisma.role.findMany({ orderBy: { level: 'desc' } });
    res.json(roles);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

router.post('/roles', authenticateToken, async (req: AuthRequest, res) => {
  if (!requireSuperAdmin(req, res)) return;
  try {
    const { name, level, description } = req.body;
    const role = await prisma.role.create({
      data: { name, level: Number(level), description },
    });
    res.json(role);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create role' });
  }
});

router.put('/roles/:id', authenticateToken, async (req: AuthRequest, res) => {
  if (!requireSuperAdmin(req, res)) return;
  try {
    const { name, level, description } = req.body;
    const role = await prisma.role.update({
      where: { id: req.params.id as string },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(level !== undefined ? { level: Number(level) } : {}),
        ...(description !== undefined ? { description } : {}),
      },
    });
    invalidatePermissionCache();
    res.json(role);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update role' });
  }
});

router.delete('/roles/:id', authenticateToken, async (req: AuthRequest, res) => {
  if (!requireSuperAdmin(req, res)) return;
  try {
    await prisma.role.delete({ where: { id: req.params.id as string } });
    invalidatePermissionCache();
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete role (might be in use)' });
  }
});

export default router;
