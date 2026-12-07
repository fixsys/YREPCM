import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import projectRoutes from './routes/projects';
import logRoutes from './routes/logs';
import taskRoutes from './routes/tasks';
import workLogRoutes from './routes/workLogs';
import reportRoutes from './routes/reports';
import projectFileRoutes from './routes/projectFiles';
import settingRoutes from './routes/settings';
import notificationRoutes from './routes/notifications';
import workflowsRoutes from './routes/workflows';
import leadsRoutes from './routes/leads';
import budgetRoutes from './routes/budget';
import toolboxMeetingsRoutes from './routes/toolboxMeetings';
import laborReportsRoutes from './routes/laborReports';
import dispatchOrdersRoutes from './routes/dispatchOrders';
import approvalsRoutes from './routes/approvals';
import knowledgeBaseRoutes from './routes/knowledgeBase';
import systemLogsRoutes, { systemAuditMiddleware } from './routes/systemLogs';
import changelogRoutes from './routes/changelog';
import { moduleGuard } from './middleware/permissionMiddleware';
import { ensurePermissionSchema } from './permissions';
import { PrismaClient } from '@prisma/client';
import path from 'path';

dotenv.config();

const startupPrisma = new PrismaClient();
ensurePermissionSchema(startupPrisma).finally(() => startupPrisma.$disconnect().catch(() => {}));

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(systemAuditMiddleware);

// 靜態檔案服務 (供前端讀取上傳的圖片)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Routes（全系統 13 模組皆經 moduleGuard 檢核 create / read / update / delete）
const ID = '[^/]+';
const P = (pattern: string) => new RegExp(`^${pattern}/?$`);

app.use('/api/auth', authRoutes);
app.use('/api/users', moduleGuard({
  modules: ['users'],
  rules: [
    { method: 'GET', path: P(''), action: 'auth' }, // 各模組人員下拉選單共用查詢
    { method: 'POST', path: P(`/${ID}/reset-password`), action: 'update' },
    { method: 'PUT', path: P(`/${ID}/permissions`), action: 'update' },
  ],
}), userRoutes);
app.use('/api/projects/:projectId/files', moduleGuard({
  modules: ['projects'],
  readModules: ['onsite', 'manufacturing'],
  rules: [
    { method: 'POST', path: P('/toc-approval/start'), action: 'update' },
  ],
}), projectFileRoutes);
app.use('/api/projects', moduleGuard({
  modules: ['projects'],
  readModules: ['onsite', 'manufacturing', 'approvals', 'budget', 'crm'],
  rules: [
    { method: 'POST', path: P(`/${ID}/(takeover|reject|work-items/import)`), action: 'update' },
    { method: 'POST', path: P(`/${ID}/timeline-excel`), action: 'read' },
  ],
}), projectRoutes);
app.use('/api/logs', moduleGuard({
  modules: ['projects'],
  readModules: ['dashboard'],
}), logRoutes);
app.use('/api/tasks', moduleGuard({
  modules: ['tasks', 'projects'],
  rules: [
    { method: 'POST', path: P(`/${ID}/(worklogs|accept)`), action: 'update' },
  ],
}), taskRoutes);
app.use('/api/work-logs', moduleGuard({ modules: ['tasks', 'projects'] }), workLogRoutes);
app.use('/api/reports', moduleGuard({
  modules: ['analytics'],
  rules: [
    { method: 'GET', path: P('/dashboard'), action: 'read', modules: ['dashboard'] },
  ],
}), reportRoutes);
app.use('/api/settings', moduleGuard({
  modules: ['settings'],
  rules: [
    { method: 'GET', path: P('/(departments|roles|permission-definitions)'), action: 'auth' },
    { method: 'POST', path: P(''), action: 'update' }, // 儲存 SMTP 設定視為修改系統設定
  ],
}), settingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/workflows', moduleGuard({
  modules: ['settings'],
  readModules: ['projects'],
}), workflowsRoutes);
app.use('/api/leads', moduleGuard({
  modules: ['crm'],
  rules: [
    { method: 'POST', path: P(`/${ID}/(interactions|requirements|convert|convert-to-project)`), action: 'update' },
  ],
}), leadsRoutes);
app.use('/api/budget', moduleGuard({
  modules: ['budget'],
  rules: [
    { method: 'POST', path: P(`/${ID}/(takeover|reject|budget-book|quotation|complete)`), action: 'update' },
  ],
}), budgetRoutes);
// 現場 / 製造報工共用路由，於路由內再依 module_type 精準檢核 onsite vs manufacturing
app.use('/api/toolbox-meetings', moduleGuard({ modules: ['onsite', 'manufacturing', 'projects'] }), toolboxMeetingsRoutes);
app.use('/api/labor-reports', moduleGuard({ modules: ['onsite', 'manufacturing', 'projects'] }), laborReportsRoutes);
app.use('/api/dispatch-orders', moduleGuard({
  modules: ['projects', 'onsite', 'manufacturing'],
  readModules: ['dashboard'],
  rules: [
    { method: 'POST', path: P('/parse-excel'), action: 'create' },
    { method: 'POST', path: P(`/${ID}/approve`), action: 'update' },
  ],
}), dispatchOrdersRoutes);
app.use('/api/approvals', moduleGuard({
  modules: ['approvals'],
  rules: [
    { method: 'POST', path: P(`/requests/${ID}/action`), action: 'update' },
  ],
}), approvalsRoutes);
app.use('/api/knowledge-base', moduleGuard({
  modules: ['simulators'],
  rules: [
    { method: 'GET', path: P('/(template-zip|file)'), action: 'public' },
  ],
}), knowledgeBaseRoutes);
app.use('/api/system-logs', moduleGuard({ modules: ['system_logs'] }), systemLogsRoutes);
app.use('/api/changelog', moduleGuard({
  modules: ['settings'],
  rules: [
    { method: 'GET', path: /.*/, action: 'public' },
    { method: 'POST', path: P('/system-update'), action: 'update' },
  ],
}), changelogRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Serve frontend static files
const frontendDistPath = path.join(__dirname, '../../frontend/dist');
app.use(express.static(frontendDistPath, {
  setHeaders: (res, path) => {
    if (path.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

// Handle React Router fallback (Catch-all for non-API routes)
app.use((req, res) => {
  if (!req.path.startsWith('/api/') && !req.path.startsWith('/uploads/')) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  } else {
    res.status(404).json({ error: 'Not Found' });
  }
});

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
