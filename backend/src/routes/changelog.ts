import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { execSync, spawn } from 'child_process';
import { authenticateToken, AuthRequest } from '../middleware/authMiddleware';

const router = Router();
const ROOT_DIR = path.resolve(__dirname, '../../..');
const BACKEND_DIR = path.resolve(__dirname, '../..');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const syncScriptPath = path.resolve(__dirname, '../../scripts/sync-changelog.js');
const safePullScriptPath = path.resolve(__dirname, '../../scripts/safe-git-pull.js');

function getChangelogModule() {
  // 確保每次都能呼叫同步腳本的解析與 Excel 生成器
  return require(syncScriptPath);
}

// GET /api/changelog - 取得完整 Git 版本更新紀錄（當 ?checkRemote=1 時一併檢查 GitHub 是否有尚未拉取的新版本）
router.get('/', async (req, res) => {
  try {
    const { parseGitCommits, JSON_OUTPUT_PATH } = getChangelogModule();
    let data: any;
    try {
      // 優先即時從 Git 抓取最新紀錄並同步更新 changelog.json 快照
      data = parseGitCommits();
      fs.writeFileSync(JSON_OUTPUT_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch {
      // 若環境無 git 指令則退回讀取 update.bat 產生的 changelog.json
      if (fs.existsSync(JSON_OUTPUT_PATH)) {
        data = JSON.parse(fs.readFileSync(JSON_OUTPUT_PATH, 'utf8'));
      } else {
        throw new Error('無法讀取 Git 紀錄或 changelog.json');
      }
    }

    if (req.query.checkRemote === '1') {
      try {
        execSync('git fetch origin main', { cwd: ROOT_DIR, timeout: 8000, stdio: 'ignore' });
        const behindRaw = execSync('git rev-list HEAD..origin/main --count', {
          cwd: ROOT_DIR,
          encoding: 'utf8',
          timeout: 4000,
        }).trim();
        const remoteHash = execSync('git rev-parse --short origin/main', {
          cwd: ROOT_DIR,
          encoding: 'utf8',
          timeout: 4000,
        }).trim();
        data.behindCount = Number(behindRaw) || 0;
        data.remoteLatestHash = remoteHash;
      } catch {
        // ignore network check failure
      }
    }

    res.json(data);
  } catch (error: any) {
    console.error('Error loading changelog:', error);
    res.status(500).json({ error: '無法讀取系統版本更新紀錄', details: error?.message });
  }
});

// POST /api/changelog/system-update - 最高權限管理員一鍵從 GitHub 安全拉取最新更新、重新編譯前後端並重啟 PM2
router.post('/system-update', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const isSuperAdmin = Number(req.user?.level || 0) >= 100 || req.user?.role === 'SystemAdmin';
    if (!isSuperAdmin) {
      return res.status(403).json({ error: '僅最高權限管理員可執行系統遠端拉取更新' });
    }

    const { runSafePull } = require(safePullScriptPath);
    const latestHash = runSafePull();

    // 同步 Changelog、重新編譯 Backend 與 Frontend
    const { runSync } = getChangelogModule();
    await runSync();

    execSync('npm run build', { cwd: BACKEND_DIR, stdio: 'inherit', timeout: 120000 });
    execSync('npx prisma generate', { cwd: BACKEND_DIR, stdio: 'inherit', timeout: 60000 });
    execSync('npm run build', { cwd: FRONTEND_DIR, stdio: 'inherit', timeout: 180000 });

    res.json({
      success: true,
      latestHash,
      message: `已成功同步至 GitHub 最新版本 #${latestHash} 並完成前後端編譯，系統即將自動重啟生效！`,
    });

    // 回傳 HTTP 成功訊息後 1 秒自動重啟 PM2 服務（開發環境無 PM2 時會自動忽略）
    setTimeout(() => {
      try {
        const child = spawn('npx', ['pm2', 'restart', 'yrpm-system'], {
          cwd: BACKEND_DIR,
          shell: true,
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
      } catch {
        // ignore if pm2 not active
      }
    }, 1000);
  } catch (error: any) {
    console.error('System remote update failed:', error);
    res.status(500).json({
      error: '系統拉取或編譯更新失敗',
      details: error?.message || String(error),
    });
  }
});

// GET /api/changelog/export - 直接下載最新 Excel (.xlsx) 更新紀錄
router.get('/export', async (_req, res) => {
  try {
    const { parseGitCommits, generateExcelWorkbook, JSON_OUTPUT_PATH, EXCEL_OUTPUT_PATH } = getChangelogModule();
    let data;
    try {
      data = parseGitCommits();
      fs.writeFileSync(JSON_OUTPUT_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch {
      data = JSON.parse(fs.readFileSync(JSON_OUTPUT_PATH, 'utf8'));
    }

    const workbook = await generateExcelWorkbook(data, EXCEL_OUTPUT_PATH);
    const filename = encodeURIComponent(`元融系統更新紀錄_Changelog_${data.latestCommitDate || '最新'}.xlsx`);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error: any) {
    console.error('Error exporting changelog excel:', error);
    res.status(500).json({ error: '匯出版本更新紀錄 Excel 失敗' });
  }
});

export default router;
