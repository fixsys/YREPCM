import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import puppeteer from 'puppeteer';
import { PDFDocument } from 'pdf-lib';
import * as XLSX from 'xlsx';
import { authenticateToken, AuthRequest } from '../middleware/authMiddleware';
import { checkRecordScope } from '../middleware/permissionMiddleware';

const router = Router({ mergeParams: true });
const prisma = new PrismaClient();

const uploadDir = path.join(__dirname, '../../uploads/projects');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    // 處理由於中文字符導致的檔名亂碼問題，改用 Buffer 轉換
    file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

export const TOC_APPROVED_CATEGORY = '__TOC_APPROVED_PDF__';
const TOC_TEMPLATE_DOCX_PATH = path.resolve(__dirname, '../../assets/目錄核定表.docx');
const getTocStateKey = (projectId: string) => `toc_approval_state_${projectId}`;

export const EXECUTION_BOOK_ITEMS = [
  { indexLabel: '一', category: '合約', departments: ['業務部', '法務部'], legacyAliases: ['合約', '一、合約'] },
  { indexLabel: '二', category: '預算書', departments: ['預算組'], legacyAliases: ['預算書', '二、預算書'] },
  { indexLabel: '三', category: '施工計畫', departments: ['工務部'], legacyAliases: ['施工計畫', '三、施工計畫', '施工規範', '施工進度表', '施工品檢表'] },
  { indexLabel: '四', category: '採購計畫', departments: ['採購'], legacyAliases: ['採購計畫', '四、採購計畫', '追加項目'] },
  { indexLabel: '五', category: '結構計算書', departments: ['工務部'], legacyAliases: ['結構計算書', '五、結構計算書', '結構計算書及圖說'] },
  { indexLabel: '六', category: '加工圖面', departments: ['設計部'], legacyAliases: ['加工圖面', '六、加工圖面'] },
  { indexLabel: '七', category: '機電', departments: ['設計部'], legacyAliases: ['機電', '七、機電', '機電圖面', '機電施工圖'] },
  { indexLabel: '八', category: 'Bom表', departments: ['設計部'], legacyAliases: ['Bom表', 'BOM表', '七、Bom表', '八、Bom表', '八、BOM表'] },
  { indexLabel: '九', category: '內部異常單', departments: [''], legacyAliases: ['內部異常單', '八、內部異常單', '九、內部異常單'] },
];

// Get files for project (excluding internal signed TOC record)
router.get('/', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.projectId as string;
    const files = await prisma.projectFile.findMany({
      where: {
        project_id: projectId,
        category: { not: TOC_APPROVED_CATEGORY },
      },
      include: {
        uploader: {
          select: {
            id: true,
            name: true,
            department: { select: { name: true } }
          }
        }
      },
      orderBy: { uploaded_at: 'desc' }
    });
    res.json(files);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '獲取檔案失敗' });
  }
});

// Get 目錄核定表 approval status & uploaded signed scan info
router.get('/toc-approval', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.projectId as string;
    const [setting, approvedFile] = await Promise.all([
      prisma.systemSetting.findUnique({ where: { key: getTocStateKey(projectId) } }),
      prisma.projectFile.findFirst({
        where: { project_id: projectId, category: TOC_APPROVED_CATEGORY },
        include: {
          uploader: {
            select: {
              id: true,
              name: true,
              department: { select: { name: true } },
            },
          },
        },
        orderBy: { uploaded_at: 'desc' },
      }),
    ]);

    let parsed: any = {};
    if (setting?.value) {
      try {
        parsed = JSON.parse(setting.value);
      } catch {
        parsed = {};
      }
    }

    let status: 'NONE' | 'PENDING_UPLOAD' | 'APPROVED' = 'NONE';
    if (approvedFile) {
      status = 'APPROVED';
    } else if (parsed.status === 'PENDING_UPLOAD') {
      status = 'PENDING_UPLOAD';
    }

    res.json({
      status,
      initiatedBy: parsed.initiatedBy || null,
      initiatedAt: parsed.initiatedAt || null,
      approvedFile: approvedFile || null,
    });
  } catch (error) {
    console.error('Get toc-approval error:', error);
    res.status(500).json({ error: '讀取目錄核定狀態失敗' });
  }
});

// Helper to stream 目錄核定表.docx
async function streamTocTemplateDocx(projectId: string, res: any) {
  if (!fs.existsSync(TOC_TEMPLATE_DOCX_PATH)) {
    return res.status(404).json({ error: '找不到目錄核定表範本檔案 (目錄核定表.docx)' });
  }
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { project_code: true, name: true },
  });
  const prefix = project?.project_code ? `${project.project_code}_` : '';
  const downloadName = encodeURIComponent(`${prefix}目錄核定表.docx`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${downloadName}`);
  fs.createReadStream(TOC_TEMPLATE_DOCX_PATH).pipe(res);
}

// Step 1: Click "核定" -> switch status to "PENDING_UPLOAD" (待核定上傳) and download 目錄核定表.docx
router.post('/toc-approval/start', authenticateToken, async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ error: '未授權' });
  try {
    const projectId = req.params.projectId as string;
    const existingApproved = await prisma.projectFile.findFirst({
      where: { project_id: projectId, category: TOC_APPROVED_CATEGORY },
    });

    if (!existingApproved) {
      const statePayload = JSON.stringify({
        status: 'PENDING_UPLOAD',
        initiatedBy: (req.user as any).name || req.user.id,
        initiatedAt: new Date().toISOString(),
      });
      await prisma.systemSetting.upsert({
        where: { key: getTocStateKey(projectId) },
        update: { value: statePayload, description: '開案執行書目錄核定狀態' },
        create: {
          key: getTocStateKey(projectId),
          value: statePayload,
          description: '開案執行書目錄核定狀態',
        },
      });
    }

    await streamTocTemplateDocx(projectId, res);
  } catch (error) {
    console.error('Start toc-approval error:', error);
    res.status(500).json({ error: '啟動目錄核定並下載範本失敗' });
  }
});

// Re-download blank 目錄核定表.docx anytime without changing status
router.get('/toc-approval/template', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const projectId = req.params.projectId as string;
    await streamTocTemplateDocx(projectId, res);
  } catch (error) {
    console.error('Download toc-approval template error:', error);
    res.status(500).json({ error: '下載目錄核定表範本失敗' });
  }
});

// Step 2: Upload signed & scanned 目錄核定表 PDF -> auto transition to "APPROVED" (已核定)
router.post('/toc-approval/upload', authenticateToken, upload.single('file'), async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ error: '未授權' });
  const projectId = req.params.projectId as string;
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: '請選擇已簽名之目錄核定表掃描檔 (PDF 或圖檔)' });
  }

  const ext = path.extname(file.originalname || file.filename).toLowerCase();
  if (!['.pdf', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    const tmpDisk = path.join(uploadDir, file.filename);
    if (fs.existsSync(tmpDisk)) fs.unlinkSync(tmpDisk);
    return res.status(400).json({ error: '僅支援上傳 PDF 掃描檔或圖片格式 (.pdf / .jpg / .png)' });
  }

  try {
    // 移除先前舊版已核定掃描檔，確保單一最新核定目錄
    const oldFiles = await prisma.projectFile.findMany({
      where: { project_id: projectId, category: TOC_APPROVED_CATEGORY },
    });
    for (const old of oldFiles) {
      const oldDisk = path.join(__dirname, '../../', old.file_path);
      if (fs.existsSync(oldDisk)) {
        try {
          fs.unlinkSync(oldDisk);
        } catch {
          // ignore unlink error
        }
      }
    }
    if (oldFiles.length > 0) {
      await prisma.projectFile.deleteMany({
        where: { project_id: projectId, category: TOC_APPROVED_CATEGORY },
      });
    }

    const created = await prisma.projectFile.create({
      data: {
        project_id: projectId,
        category: TOC_APPROVED_CATEGORY,
        file_name: file.originalname,
        file_path: `/uploads/projects/${file.filename}`,
        uploaded_by: req.user.id,
      },
      include: {
        uploader: {
          select: {
            id: true,
            name: true,
            department: { select: { name: true } },
          },
        },
      },
    });

    const statePayload = JSON.stringify({
      status: 'APPROVED',
      approvedFileId: created.id,
      approvedBy: created.uploader?.name || req.user.id,
      approvedAt: new Date().toISOString(),
    });
    await prisma.systemSetting.upsert({
      where: { key: getTocStateKey(projectId) },
      update: { value: statePayload, description: '開案執行書目錄核定狀態' },
      create: {
        key: getTocStateKey(projectId),
        value: statePayload,
        description: '開案執行書目錄核定狀態',
      },
    });

    res.json({
      status: 'APPROVED',
      approvedFile: created,
    });
  } catch (error) {
    console.error('Upload toc-approval error:', error);
    res.status(500).json({ error: '上傳已簽名目錄核定表失敗' });
  }
});

// Upload one or multiple files (no file count limit)
router.post('/', authenticateToken, upload.any(), async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ error: '未授權' });
  const projectId = req.params.projectId as string;
  const { category } = req.body;
  const uploadedFiles = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);

  if (!uploadedFiles || uploadedFiles.length === 0) {
    return res.status(400).json({ error: '無上傳檔案' });
  }
  if (!category) return res.status(400).json({ error: '未提供檔案類別' });

  try {
    const createdFiles = await Promise.all(
      uploadedFiles.map(file =>
        prisma.projectFile.create({
          data: {
            project_id: projectId,
            category,
            file_name: file.originalname,
            file_path: `/uploads/projects/${file.filename}`,
            uploaded_by: req.user!.id
          },
          include: {
            uploader: {
              select: {
                id: true,
                name: true,
                department: { select: { name: true } }
              }
            }
          }
        })
      )
    );
    res.json(createdFiles);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '上傳檔案失敗' });
  }
});

const exportProgressMap = new Map<string, {
  percent: number;
  step: string;
  detail: string;
  currentIndex: number;
  updatedAt: number;
}>();

// Get real-time PDF export progress
router.get('/export-progress', authenticateToken, async (req: AuthRequest, res) => {
  const projectId = req.params.projectId as string;
  const progress = exportProgressMap.get(projectId) || {
    percent: 5,
    step: '正在初始化 PDF 整合引擎...',
    detail: '準備讀取專案與執行書資料',
    currentIndex: -1,
    updatedAt: Date.now()
  };
  res.json(progress);
});

// Export entire 開案執行書 as a single merged PDF
router.get('/export-pdf', authenticateToken, async (req: AuthRequest, res) => {
  const projectId = req.params.projectId as string;
  let browser: any = null;

  const updateProgress = (percent: number, step: string, detail: string, currentIndex: number) => {
    exportProgressMap.set(projectId, {
      percent: Math.min(100, Math.max(0, Math.round(percent))),
      step,
      detail,
      currentIndex,
      updatedAt: Date.now()
    });
  };

  try {
    updateProgress(8, '正在讀取專案與開案執行書資料...', '載入部門負責人與各章節附件清單', -1);

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        salesRep: { select: { id: true, name: true } },
        engRep: { select: { id: true, name: true } },
        designRep: { select: { id: true, name: true } },
        procurementRep: { select: { id: true, name: true } },
        steelRep: { select: { id: true, name: true } },
      }
    });

    if (!project) {
      return res.status(404).json({ error: '找不到該專案' });
    }

    const files = await prisma.projectFile.findMany({
      where: { project_id: projectId },
      include: {
        uploader: {
          select: {
            id: true,
            name: true,
            department: { select: { name: true } }
          }
        }
      },
      orderBy: { uploaded_at: 'asc' }
    });

    const escapeHtml = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const now = new Date();
    const versionDateStr = `版次：${now.getFullYear()}年 ${String(now.getMonth() + 1).padStart(2, '0')} 月 ${String(now.getDate()).padStart(2, '0')} 日`;

    // 智慧去重：避免 project.name 已經包含 project.owner 或 project.project_code 時造成業主名稱重複出現
    const stripCompanySuffix = (s: string) =>
      s.replace(/(?:股份有限公司|有限公司|企業社|實業社|工程行|集團)$/g, '').trim();

    const buildDeduplicatedParts = (includeCode: boolean, sep: string) => {
      const code = String(project.project_code || '').trim();
      const owner = String(project.owner || '').trim();
      let cleanName = String(project.name || '').trim();

      // 若專案名稱開頭已帶有專案代碼，先移除重複代碼前綴
      if (code && cleanName.toLowerCase().startsWith(code.toLowerCase())) {
        cleanName = cleanName.slice(code.length).replace(/^[\s\-－_—:：]+/, '').trim();
      }

      // 去除 cleanName 內部可能本身就重複的連續區段（如 "業主A-業主A-案名"）
      const nameSegments = cleanName
        .split(/\s*[-－—]\s*/)
        .map(s => s.trim())
        .filter(Boolean);
      const dedupedSegments: string[] = [];
      for (const seg of nameSegments) {
        const prev = dedupedSegments[dedupedSegments.length - 1];
        if (prev) {
          const prevCore = stripCompanySuffix(prev);
          const segCore = stripCompanySuffix(seg);
          if (
            prev === seg ||
            (prevCore.length >= 2 && segCore.length >= 2 && (prevCore === segCore || prev.includes(seg) || seg.includes(prev)))
          ) {
            // 保留較完整（較長）的那一個名稱
            if (seg.length > prev.length) {
              dedupedSegments[dedupedSegments.length - 1] = seg;
            }
            continue;
          }
        }
        dedupedSegments.push(seg);
      }
      cleanName = dedupedSegments.join('-');

      // 判斷 cleanName 是否已包含業主名稱（含全稱或去除公司後綴之核心名稱比對）
      const ownerCore = stripCompanySuffix(owner);
      const nameAlreadyHasOwner =
        Boolean(owner) &&
        (cleanName.includes(owner) ||
          (ownerCore.length >= 2 && cleanName.includes(ownerCore)));

      const finalParts: string[] = [];
      if (includeCode && code) finalParts.push(code);
      if (owner && !nameAlreadyHasOwner) finalParts.push(owner);
      if (cleanName) finalParts.push(cleanName);
      return finalParts.join(sep);
    };

    const coverSubtitle = buildDeduplicatedParts(true, '-');
    const tocHeaderTitle = buildDeduplicatedParts(false, ' ');

    const getItemFiles = (item: typeof EXECUTION_BOOK_ITEMS[number]) => {
      return files.filter(f => item.legacyAliases.includes(f.category));
    };

    const getResponsibleNames = (item: typeof EXECUTION_BOOK_ITEMS[number], subIndex: number): string => {
      const itemFiles = getItemFiles(item);
      const uniqueUploaders = Array.from(new Set(itemFiles.map(f => f.uploader?.name).filter(Boolean))) as string[];

      if (item.category === '合約') {
        if (subIndex === 0) {
          const salesUploaders = itemFiles
            .filter(f => f.uploader?.department?.name?.includes('業務'))
            .map(f => f.uploader?.name)
            .filter(Boolean);
          if (salesUploaders.length > 0) return Array.from(new Set(salesUploaders)).join('、');
          return project.salesRep?.name || uniqueUploaders[0] || '';
        } else {
          const legalUploaders = itemFiles
            .filter(f => f.uploader?.department?.name?.includes('法務'))
            .map(f => f.uploader?.name)
            .filter(Boolean);
          if (legalUploaders.length > 0) return Array.from(new Set(legalUploaders)).join('、');
          return uniqueUploaders.length > 1 ? uniqueUploaders.slice(1).join('、') : '';
        }
      }

      if (item.category === '施工計畫') {
        if (subIndex === 0) {
          return uniqueUploaders[0] || project.engRep?.name || '';
        } else {
          return uniqueUploaders.slice(1).join('、') || '';
        }
      }

      if (uniqueUploaders.length > 0) {
        return uniqueUploaders.join('、');
      }

      if (item.category === '採購計畫') return project.procurementRep?.name || '';
      if (item.category === '結構計算書') return project.engRep?.name || '';
      if (item.category === '加工圖面' || item.category === '機電' || item.category === 'Bom表') return project.designRep?.name || '';
      return '';
    };

    const tocRowsHtml = EXECUTION_BOOK_ITEMS.map(item => {
      if (item.departments.length === 2) {
        const rep0 = escapeHtml(getResponsibleNames(item, 0));
        const rep1 = escapeHtml(getResponsibleNames(item, 1));
        return `
          <tr>
            <td rowspan="2" class="cell-index">${escapeHtml(item.indexLabel)}</td>
            <td rowspan="2" class="cell-cat">${escapeHtml(item.category)}</td>
            <td class="cell-dept">${escapeHtml(item.departments[0])}</td>
            <td class="cell-person">${rep0}</td>
          </tr>
          <tr>
            <td class="cell-dept">${escapeHtml(item.departments[1])}</td>
            <td class="cell-person">${rep1}</td>
          </tr>
        `;
      }
      const rep = escapeHtml(getResponsibleNames(item, 0));
      return `
        <tr>
          <td class="cell-index">${escapeHtml(item.indexLabel)}</td>
          <td class="cell-cat">${escapeHtml(item.category)}</td>
          <td class="cell-dept">${escapeHtml(item.departments[0])}</td>
          <td class="cell-person">${rep}</td>
        </tr>
      `;
    }).join('');

    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const mergedPdf = await PDFDocument.create();

    const appendHtmlPagesToPdf = async (htmlContent: string, isLandscape: boolean = false) => {
      const page = await browser.newPage();
      try {
        await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
        const pdfBytes = await page.pdf({
          width: isLandscape ? '297mm' : '210mm',
          height: isLandscape ? '210mm' : '297mm',
          printBackground: true,
          preferCSSPageSize: true,
          margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
        });
        const tempDoc = await PDFDocument.load(pdfBytes);
        const copiedPages = await mergedPdf.copyPages(tempDoc, tempDoc.getPageIndices());
        copiedPages.forEach(p => mergedPdf.addPage(p));
      } finally {
        await page.close();
      }
    };

    // 檢查是否已有上傳完成簽核之「目錄核定表」掃描檔
    const approvedTocFile = [...files].reverse().find(f => f.category === TOC_APPROVED_CATEGORY);
    const approvedTocDiskPath = approvedTocFile
      ? path.join(__dirname, '../../', approvedTocFile.file_path)
      : '';
    const hasSignedTocFile = Boolean(approvedTocDiskPath && fs.existsSync(approvedTocDiskPath));

    // 1. Render Cover Page (執行書封面v3.docx) + (若尚未核定則附加預設 TOC Page)
    const buildFrontMatterHtml = (includeDefaultToc: boolean) => `
      <!DOCTYPE html>
      <html lang="zh-TW">
      <head>
        <meta charset="UTF-8" />
        <style>
          @page { size: A4 portrait; margin: 0; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body { margin: 0; padding: 0; background: #fff; color: #000; }
          .page {
            width: 210mm;
            height: 297mm;
            position: relative;
            page-break-after: always;
            overflow: hidden;
          }
          /* Cover Page matching 執行書封面v3.docx */
          .cover-container {
            width: 100%;
            height: 100%;
            padding: 18mm 19mm 15mm 19mm;
            display: flex;
            flex-direction: column;
          }
          .cover-top-box {
            flex: 1;
            display: flex;
            flex-direction: column;
            justify-content: center;
            padding: 0 6mm;
          }
          .cover-main-title {
            font-family: "Microsoft JhengHei", "微軟正黑體", sans-serif;
            font-size: 43pt;
            font-weight: 700;
            color: #525252;
            border-bottom: 1.5pt solid #7F7F7F;
            padding-bottom: 10pt;
            margin-bottom: 18pt;
            letter-spacing: 1.5px;
            white-space: nowrap;
          }
          .cover-subtitle {
            font-family: "Microsoft JhengHei", "微軟正黑體", sans-serif;
            font-size: 18pt;
            font-weight: 700;
            color: #44546A;
            line-height: 1.5;
            word-break: break-word;
          }
          .cover-blue-bar {
            height: 4.2mm;
            background-color: #4472c4;
            width: 100%;
          }
          .cover-orange-box {
            height: 52mm;
            background-color: #ed7d31;
            width: 100%;
            padding: 5mm 12.7mm 12.7mm 12.7mm;
            display: flex;
            flex-direction: column;
            justify-content: flex-end;
            color: #FFFFFF;
            font-family: "Microsoft JhengHei", "微軟正黑體", sans-serif;
            font-size: 12pt;
            font-weight: 700;
            line-height: 1.6;
          }
          .cover-version {
            margin-top: 6mm;
            text-align: right;
            padding-right: 4mm;
            font-family: "PMingLiU", "新細明體", "DFKai-SB", serif;
            font-size: 12pt;
            color: #000000;
          }

          /* TOC Page matching 新目錄v7.docx */
          .toc-container {
            width: 100%;
            height: 100%;
            padding: 25mm 25mm 20mm 25mm;
            font-family: "DFKai-SB", "BiauKai", "標楷體", "Kaiti TC", serif;
          }
          .toc-title {
            font-size: 26pt;
            text-align: center;
            margin-bottom: 12mm;
            line-height: 1.35;
            color: #000;
          }
          .toc-table {
            width: 160mm;
            margin: 0 auto;
            border-collapse: collapse;
            table-layout: fixed;
            font-size: 14pt;
          }
          .toc-table th, .toc-table td {
            border: 1px solid #000;
            height: 14mm;
            text-align: center;
            vertical-align: middle;
            padding: 2mm 3mm;
            font-weight: normal;
          }
          .toc-table th {
            background-color: #E7E6E6;
          }
          .col-index { width: 25mm; }
          .col-cat { width: 45mm; }
          .col-dept { width: 45mm; }
          .col-person { width: 45mm; }
        </style>
      </head>
      <body>
        <!-- Page 1: Cover Page -->
        <div class="page" style="${includeDefaultToc ? '' : 'page-break-after: avoid;'}">
          <div class="cover-container">
            <div class="cover-top-box">
              <div class="cover-main-title">元融集團開案執行書</div>
              <div class="cover-subtitle">${escapeHtml(coverSubtitle)}</div>
            </div>
            <div class="cover-blue-bar"></div>
            <div class="cover-orange-box">
              <div>元融科技有限公司</div>
              <div>總經理室</div>
            </div>
            <div class="cover-version">${escapeHtml(versionDateStr)}</div>
          </div>
        </div>
        ${
          includeDefaultToc
            ? `
        <!-- Page 2: Table of Contents -->
        <div class="page" style="page-break-after: avoid;">
          <div class="toc-container">
            <div class="toc-title">${escapeHtml(tocHeaderTitle)}</div>
            <table class="toc-table">
              <colgroup>
                <col class="col-index" />
                <col class="col-cat" />
                <col class="col-dept" />
                <col class="col-person" />
              </colgroup>
              <thead>
                <tr>
                  <th>項次</th>
                  <th>項目</th>
                  <th>負責部門</th>
                  <th>負責人員</th>
                </tr>
              </thead>
              <tbody>
                ${tocRowsHtml}
              </tbody>
            </table>
          </div>
        </div>`
            : ''
        }
      </body>
      </html>
    `;

    if (hasSignedTocFile && approvedTocFile) {
      updateProgress(12, '正在產生「開案執行書封面」...', `${project.project_code} - ${project.name}`, -1);
      await appendHtmlPagesToPdf(buildFrontMatterHtml(false));

      updateProgress(
        16,
        '正在套用「已簽名目錄核定表」作為執行書目錄頁...',
        approvedTocFile.file_name,
        -1
      );
      let insertedSignedToc = false;
      const tocExt = path.extname(approvedTocFile.file_name || approvedTocFile.file_path).toLowerCase();

      if (tocExt === '.pdf') {
        try {
          const tocBytes = fs.readFileSync(approvedTocDiskPath);
          const signedTocPdf = await PDFDocument.load(tocBytes, { ignoreEncryption: true });
          const copiedTocPages = await mergedPdf.copyPages(signedTocPdf, signedTocPdf.getPageIndices());
          copiedTocPages.forEach(p => mergedPdf.addPage(p));
          insertedSignedToc = true;
        } catch (tocErr) {
          console.error('Failed to merge signed TOC PDF, falling back to image/default TOC:', tocErr);
        }
      } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(tocExt)) {
        try {
          const imgBytes = fs.readFileSync(approvedTocDiskPath);
          const mimeMap: Record<string, string> = {
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.webp': 'image/webp',
          };
          const dataUri = `data:${mimeMap[tocExt] || 'image/jpeg'};base64,${imgBytes.toString('base64')}`;
          const signedImgHtml = `
            <!DOCTYPE html>
            <html lang="zh-TW">
            <head>
              <meta charset="UTF-8" />
              <style>
                @page { size: A4 portrait; margin: 0; }
                body { margin: 0; padding: 0; width: 210mm; height: 297mm; display: flex; align-items: center; justify-content: center; background: #fff; }
                img { width: 100%; height: 100%; object-fit: contain; }
              </style>
            </head>
            <body><img src="${dataUri}" alt="已簽名目錄核定表" /></body>
            </html>
          `;
          await appendHtmlPagesToPdf(signedImgHtml);
          insertedSignedToc = true;
        } catch (imgTocErr) {
          console.error('Failed to embed signed TOC image:', imgTocErr);
        }
      }

      if (!insertedSignedToc) {
        // Fallback if uploaded file was corrupted
        const fallbackTocHtml = buildFrontMatterHtml(true).replace(
          /<!-- Page 1: Cover Page -->[\s\S]*?<!-- Page 2: Table of Contents -->/,
          '<!-- Page 2: Table of Contents -->'
        );
        await appendHtmlPagesToPdf(fallbackTocHtml);
      }
    } else {
      updateProgress(14, '正在產生「開案執行書封面」與「目錄頁」...', `${project.project_code} - ${project.name}`, -1);
      await appendHtmlPagesToPdf(buildFrontMatterHtml(true));
    }

    // 2. For each item in EXECUTION_BOOK_ITEMS order:
    //    Insert Section Divider Page (matching 新目錄v7.docx 標楷體 100pt centered) + Uploaded Files
    for (let idx = 0; idx < EXECUTION_BOOK_ITEMS.length; idx++) {
      const item = EXECUTION_BOOK_ITEMS[idx];
      const itemFiles = getItemFiles(item);
      const basePercent = 18 + (idx / EXECUTION_BOOK_ITEMS.length) * 72;

      updateProgress(
        basePercent,
        `正在處理 項次${item.indexLabel}：${item.category}`,
        itemFiles.length > 0 ? `正在產生章節分隔頁 (共 ${itemFiles.length} 個附件待整合)` : '正在產生章節分隔頁',
        idx
      );

      const dividerHtml = `
        <!DOCTYPE html>
        <html lang="zh-TW">
        <head>
          <meta charset="UTF-8" />
          <style>
            @page { size: A4 portrait; margin: 0; }
            body { margin: 0; padding: 0; background: #fff; }
            .divider-page {
              width: 210mm;
              height: 297mm;
              display: flex;
              align-items: center;
              justify-content: center;
              text-align: center;
              font-family: "DFKai-SB", "BiauKai", "標楷體", "Kaiti TC", serif;
              font-size: 100pt;
              color: #000;
              padding: 0 15mm;
              box-sizing: border-box;
              line-height: 1.25;
            }
          </style>
        </head>
        <body>
          <div class="divider-page">${escapeHtml(item.category)}</div>
        </body>
        </html>
      `;
      await appendHtmlPagesToPdf(dividerHtml);

      for (let fIdx = 0; fIdx < itemFiles.length; fIdx++) {
        const fileRecord = itemFiles[fIdx];
        const filePercent = basePercent + ((fIdx + 1) / (itemFiles.length + 1)) * (72 / EXECUTION_BOOK_ITEMS.length);
        updateProgress(
          filePercent,
          `正在整合 項次${item.indexLabel}：${item.category}`,
          `合併附件 (${fIdx + 1}/${itemFiles.length})：${fileRecord.file_name}`,
          idx
        );

        const diskPath = path.join(__dirname, '../../', fileRecord.file_path);
        const ext = path.extname(fileRecord.file_name || fileRecord.file_path).toLowerCase();
        const uploadTimeStr = new Date(fileRecord.uploaded_at).toLocaleString('zh-TW', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false
        });

        if (fs.existsSync(diskPath)) {
          if (ext === '.pdf') {
            try {
              const fileBytes = fs.readFileSync(diskPath);
              const uploadedPdf = await PDFDocument.load(fileBytes, { ignoreEncryption: true });
              const pageIndices = uploadedPdf.getPageIndices();
              const copied = await mergedPdf.copyPages(uploadedPdf, pageIndices);
              copied.forEach(p => mergedPdf.addPage(p));
              continue;
            } catch (pdfErr) {
              console.error(`Failed to merge PDF ${fileRecord.file_name}, falling back to summary page:`, pdfErr);
            }
          } else if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'].includes(ext)) {
            try {
              const imgBytes = fs.readFileSync(diskPath);
              const mimeMap: Record<string, string> = {
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.webp': 'image/webp',
                '.gif': 'image/gif',
                '.bmp': 'image/bmp'
              };
              const dataUri = `data:${mimeMap[ext] || 'image/jpeg'};base64,${imgBytes.toString('base64')}`;
              const forceImgLandscape = item.category === 'Bom表';
              const imgPageHtml = `
                <!DOCTYPE html>
                <html lang="zh-TW">
                <head>
                  <meta charset="UTF-8" />
                  <style>
                    @page { size: ${forceImgLandscape ? '297mm 210mm' : '210mm 297mm'}; margin: 0; }
                    body { margin: 0; padding: 12mm 14mm; width: ${forceImgLandscape ? '297mm' : '210mm'}; height: ${forceImgLandscape ? '210mm' : '297mm'}; box-sizing: border-box; font-family: "Microsoft JhengHei", sans-serif; display: flex; flex-direction: column; }
                    .meta-bar { font-size: 10pt; color: #475569; border-bottom: 1px solid #cbd5e1; padding-bottom: 3mm; margin-bottom: 4mm; display: flex; justify-content: space-between; }
                    .img-wrap { flex: 1; display: flex; align-items: center; justify-content: center; overflow: hidden; }
                    .img-wrap img { max-width: 100%; max-height: ${forceImgLandscape ? '172mm' : '255mm'}; object-fit: contain; }
                  </style>
                </head>
                <body>
                  <div class="meta-bar">
                    <span><strong>${escapeHtml(item.indexLabel)}、${escapeHtml(item.category)}</strong> — ${escapeHtml(fileRecord.file_name)}</span>
                    <span>上傳人：${escapeHtml(fileRecord.uploader?.name || '未知')} (${escapeHtml(uploadTimeStr)})</span>
                  </div>
                  <div class="img-wrap">
                    <img src="${dataUri}" alt="${escapeHtml(fileRecord.file_name)}" />
                  </div>
                </body>
                </html>
              `;
              await appendHtmlPagesToPdf(imgPageHtml, forceImgLandscape);
              continue;
            } catch (imgErr) {
              console.error(`Failed to render image ${fileRecord.file_name}:`, imgErr);
            }
          } else if (['.xlsx', '.xls', '.csv'].includes(ext)) {
            try {
              const workbook = XLSX.readFile(diskPath, { cellNF: true, cellDates: true });
              let renderedAnySheet = false;

              for (let sIdx = 0; sIdx < workbook.SheetNames.length; sIdx++) {
                // 略過隱藏的工作表分頁
                const sheetVisibility = (workbook as any).Workbook?.Sheets?.[sIdx]?.Hidden;
                if (sheetVisibility === 1 || sheetVisibility === 2) continue;

                const sheetName = workbook.SheetNames[sIdx];
                const ws = workbook.Sheets[sheetName];
                if (!ws) continue;

                const rowMetaList: any[] = (ws as any)['!rows'] || [];
                const colMetaList: any[] = (ws as any)['!cols'] || [];

                // 掃描實際有值的非隱藏儲存格範圍（自動裁除四周空白幽靈欄列）
                let minR = Infinity;
                let maxR = -1;
                let minC = Infinity;
                let maxC = -1;
                const nonEmptyCols = new Set<number>();

                for (const key of Object.keys(ws)) {
                  if (key[0] === '!') continue;
                  const cell = ws[key];
                  if (cell && cell.v !== undefined && String(cell.v).trim() !== '') {
                    const decoded = XLSX.utils.decode_cell(key);
                    if (rowMetaList[decoded.r]?.hidden) continue;
                    if (colMetaList[decoded.c]?.hidden) continue;
                    if (decoded.r < minR) minR = decoded.r;
                    if (decoded.r > maxR) maxR = decoded.r;
                    if (decoded.c < minC) minC = decoded.c;
                    if (decoded.c > maxC) maxC = decoded.c;
                    nonEmptyCols.add(decoded.c);
                  }
                }

                if (maxR < 0 || maxC < 0 || minR > maxR || minC > maxC) continue;
                maxC = Math.min(maxC, minC + 49);

                // 建立實際可見欄位清單（自動移除隱藏欄，並壓縮連續超過 1 欄的全空白幽靈欄）
                const visibleCols: number[] = [];
                let consecutiveEmptyCols = 0;
                for (let c = minC; c <= maxC; c++) {
                  if (colMetaList[c]?.hidden) continue;
                  const mergesTouchCol = ((ws['!merges'] || []) as any[]).some(
                    m => m.s.c <= c && m.e.c >= c && m.s.r <= maxR && m.e.r >= minR
                  );
                  if (!nonEmptyCols.has(c) && !mergesTouchCol) {
                    consecutiveEmptyCols++;
                    if (consecutiveEmptyCols > 1) continue;
                  } else {
                    consecutiveEmptyCols = 0;
                  }
                  visibleCols.push(c);
                }
                if (visibleCols.length === 0) continue;

                const colIndexMap = new Map<number, number>();
                visibleCols.forEach((origC, visIdx) => colIndexMap.set(origC, visIdx));

                // 建立可見列清單（過濾隱藏列與連續超過 2 列的全空白列）
                const visibleRows: number[] = [];
                let consecutiveEmptyRows = 0;
                for (let r = minR; r <= maxR; r++) {
                  if (rowMetaList[r]?.hidden) continue;
                  let rowHasValue = false;
                  for (const c of visibleCols) {
                    const cell = ws[XLSX.utils.encode_cell({ r, c })];
                    if (cell && cell.v !== undefined && String(cell.v).trim() !== '') {
                      rowHasValue = true;
                      break;
                    }
                  }
                  if (!rowHasValue) {
                    consecutiveEmptyRows++;
                    if (consecutiveEmptyRows > 1) continue;
                  } else {
                    consecutiveEmptyRows = 0;
                  }
                  visibleRows.push(r);
                }
                if (visibleRows.length === 0) continue;

                const rowIndexMap = new Map<number, number>();
                visibleRows.forEach((origR, visIdx) => rowIndexMap.set(origR, visIdx));

                updateProgress(
                  filePercent,
                  `正在將工作簿強制轉為橫向 A4 — 項次${item.indexLabel}：${item.category}`,
                  `${fileRecord.file_name} [工作表 ${sIdx + 1}/${workbook.SheetNames.length}：${sheetName}]`,
                  idx
                );

                // 轉換合併儲存格至可見座標系
                const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> =
                  ws['!merges'] || [];
                const skipMap = new Set<string>();
                const spanMap = new Map<string, { rowspan: number; colspan: number }>();

                for (const m of merges) {
                  const coveredVisRows = visibleRows
                    .filter(r => r >= m.s.r && r <= m.e.r)
                    .map(r => rowIndexMap.get(r)!);
                  const coveredVisCols = visibleCols
                    .filter(c => c >= m.s.c && c <= m.e.c)
                    .map(c => colIndexMap.get(c)!);
                  if (coveredVisRows.length === 0 || coveredVisCols.length === 0) continue;

                  const vr0 = coveredVisRows[0];
                  const vc0 = coveredVisCols[0];
                  const rSpan = coveredVisRows.length;
                  const cSpan = coveredVisCols.length;
                  if (rSpan > 1 || cSpan > 1) {
                    spanMap.set(`${vr0},${vc0}`, { rowspan: rSpan, colspan: cSpan });
                    for (const vr of coveredVisRows) {
                      for (const vc of coveredVisCols) {
                        if (vr !== vr0 || vc !== vc0) {
                          skipMap.add(`${vr},${vc}`);
                        }
                      }
                    }
                  }
                }

                // 自動偵測表頭列數（前 4 列內若有全列合併大標題或欄位名稱列，歸入 thead 讓跨頁時自動重複表頭）
                let headerVisRowCount = 1;
                for (let vr = 0; vr < Math.min(4, visibleRows.length); vr++) {
                  const topSpan = spanMap.get(`${vr},0`);
                  if (topSpan && topSpan.colspan >= Math.max(2, Math.floor(visibleCols.length * 0.6))) {
                    headerVisRowCount = Math.min(visibleRows.length, vr + topSpan.rowspan + 1);
                  }
                }

                // 計算各欄相對寬度權重（優先參考 Excel 欄寬設定與內容字數，強制總和 = 100% 撐滿橫向 A4）
                const colWeights = visibleCols.map(origC => {
                  const metaWch = colMetaList[origC]?.wch || (colMetaList[origC]?.wpx ? colMetaList[origC].wpx / 7 : 0);
                  let maxTextLen = 4;
                  for (let sampleIdx = 0; sampleIdx < Math.min(visibleRows.length, 40); sampleIdx++) {
                    const origR = visibleRows[sampleIdx];
                    const visR = rowIndexMap.get(origR)!;
                    const visC = colIndexMap.get(origC)!;
                    if (spanMap.has(`${visR},${visC}`) && (spanMap.get(`${visR},${visC}`)!.colspan > 1)) continue;
                    const cell = ws[XLSX.utils.encode_cell({ r: origR, c: origC })];
                    if (cell && cell.v !== undefined) {
                      const str = String(cell.w ?? cell.v).trim();
                      // 中文字寬約為英數 1.8 倍
                      const weightedLen = Array.from(str).reduce(
                        (acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 1.8 : 1),
                        0
                      );
                      if (weightedLen > maxTextLen) maxTextLen = weightedLen;
                    }
                  }
                  const base = metaWch > 0 ? Math.max(metaWch, Math.min(maxTextLen, 28)) : maxTextLen;
                  return Math.min(42, Math.max(5, base));
                });
                const totalWeight = colWeights.reduce((a, b) => a + b, 0) || 1;
                const colgroupHtml = colWeights
                  .map(w => `<col style="width: ${((w / totalWeight) * 100).toFixed(2)}%;" />`)
                  .join('');

                const buildRowTrHtml = (vr: number, isHead: boolean) => {
                  const origR = visibleRows[vr];
                  let cellsHtml = '';
                  for (let vc = 0; vc < visibleCols.length; vc++) {
                    const coordKey = `${vr},${vc}`;
                    if (skipMap.has(coordKey)) continue;

                    const origC = visibleCols[vc];
                    const span = spanMap.get(coordKey);
                    const spanAttrs =
                      (span && span.rowspan > 1 ? ` rowspan="${span.rowspan}"` : '') +
                      (span && span.colspan > 1 ? ` colspan="${span.colspan}"` : '');

                    const cell = ws[XLSX.utils.encode_cell({ r: origR, c: origC })];
                    let text = '';
                    if (cell && cell.v !== undefined) {
                      try {
                        text = XLSX.utils.format_cell(cell);
                      } catch {
                        text = String(cell.v);
                      }
                    }
                    const isNumeric = cell && cell.t === 'n';
                    const isTitleBanner = Boolean(span && span.colspan >= Math.max(3, Math.floor(visibleCols.length * 0.6)));
                    const tag = isHead ? 'th' : 'td';
                    const cls = [
                      isNumeric && !isHead ? 'num' : '',
                      isTitleBanner ? 'banner' : isHead ? 'hdr' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    cellsHtml += `<${tag}${spanAttrs}${cls ? ` class="${cls}"` : ''}>${escapeHtml(text)}</${tag}>`;
                  }
                  return `<tr>${cellsHtml}</tr>`;
                };

                let theadHtml = '';
                let tbodyHtml = '';
                for (let vr = 0; vr < visibleRows.length; vr++) {
                  if (vr < headerVisRowCount) {
                    theadHtml += buildRowTrHtml(vr, true);
                  } else {
                    tbodyHtml += buildRowTrHtml(vr, false);
                  }
                }

                // 使用原生向量 A4 橫向 (297mm × 210mm) 輸出每一個工作表，並於列印前自動計算最佳縮放比確保不跑版、不超寬裁切
                const sheetPage = await browser.newPage();
                try {
                  await sheetPage.setViewport({ width: 1400, height: 990, deviceScaleFactor: 2 });
                  const sheetVectorA4Html = `
                    <!DOCTYPE html>
                    <html lang="zh-TW">
                    <head>
                      <meta charset="UTF-8" />
                      <style>
                        @page {
                          size: 297mm 210mm;
                          margin: 8mm 10mm 8mm 10mm;
                        }
                        * {
                          box-sizing: border-box;
                          -webkit-print-color-adjust: exact;
                          print-color-adjust: exact;
                        }
                        html, body {
                          margin: 0;
                          padding: 0;
                          background: #ffffff;
                          color: #0f172a;
                          font-family: "Microsoft JhengHei", "微軟正黑體", sans-serif;
                          width: 100%;
                        }
                        .sheet-meta-bar {
                          font-size: 9pt;
                          color: #475569;
                          border-bottom: 1.5px solid #94a3b8;
                          padding-bottom: 2mm;
                          margin-bottom: 2.5mm;
                          display: flex;
                          justify-content: space-between;
                          align-items: center;
                          gap: 8px;
                        }
                        #zoom-target {
                          width: 100%;
                        }
                        table.bom-sheet-table {
                          width: 100%;
                          border-collapse: collapse;
                          border: 1.5px solid #1e293b;
                          font-size: ${visibleCols.length >= 14 ? '8pt' : visibleCols.length >= 10 ? '9pt' : '10pt'};
                          line-height: 1.3;
                        }
                        table.bom-sheet-table thead {
                          display: table-header-group;
                        }
                        table.bom-sheet-table tr {
                          page-break-inside: avoid;
                          break-inside: avoid;
                        }
                        table.bom-sheet-table th,
                        table.bom-sheet-table td {
                          border: 0.8px solid #64748b;
                          padding: ${visibleRows.length > 32 ? '3px 5px' : '4.5px 6px'};
                          vertical-align: middle;
                          word-break: break-word;
                          white-space: pre-wrap;
                        }
                        table.bom-sheet-table th.banner {
                          background-color: #f1f5f9;
                          font-size: 12pt;
                          font-weight: 800;
                          text-align: center;
                          color: #0f172a;
                          padding: 6px 8px;
                        }
                        table.bom-sheet-table th.hdr {
                          background-color: #e2e8f0;
                          font-weight: 700;
                          text-align: center;
                          color: #1e293b;
                        }
                        table.bom-sheet-table td.num {
                          text-align: right;
                          font-variant-numeric: tabular-nums;
                          white-space: nowrap;
                        }
                      </style>
                    </head>
                    <body>
                      <div class="sheet-meta-bar" id="meta-bar">
                        <span><strong>${escapeHtml(item.indexLabel)}、${escapeHtml(item.category)}</strong> — ${escapeHtml(fileRecord.file_name)} 【工作表：${escapeHtml(sheetName)}】</span>
                        <span>上傳人：${escapeHtml(fileRecord.uploader?.name || '未知')} (${escapeHtml(uploadTimeStr)})</span>
                      </div>
                      <div id="zoom-target">
                        <table class="bom-sheet-table" id="bom-table">
                          <colgroup>${colgroupHtml}</colgroup>
                          ${theadHtml ? `<thead>${theadHtml}</thead>` : ''}
                          ${tbodyHtml ? `<tbody>${tbodyHtml}</tbody>` : ''}
                        </table>
                      </div>
                    </body>
                    </html>
                  `;

                  await sheetPage.setContent(sheetVectorA4Html, { waitUntil: 'networkidle0' });

                  // 自動量測並強制適配至 A4 橫向可列印寬高 (277mm × 194mm ≈ 1047px × 733px @ 96dpi)
                  const totalRowsCount = visibleRows.length;
                  await sheetPage.evaluate((rowCount: number) => {
                    const A4_LANDSCAPE_PRINT_W = 1046;
                    const A4_LANDSCAPE_PRINT_H = 730;
                    const metaEl = document.getElementById('meta-bar');
                    const zoomEl = document.getElementById('zoom-target') as HTMLElement | null;
                    const tableEl = document.getElementById('bom-table') as HTMLElement | null;
                    if (!zoomEl || !tableEl) return;

                    zoomEl.style.width = `${A4_LANDSCAPE_PRINT_W}px`;
                    const actualTableW = Math.max(tableEl.scrollWidth, A4_LANDSCAPE_PRINT_W);
                    let zoomFactor = A4_LANDSCAPE_PRINT_W / actualTableW;

                    const metaH = metaEl ? metaEl.offsetHeight + 10 : 28;
                    const availSinglePageH = A4_LANDSCAPE_PRINT_H - metaH;
                    const projectedH = tableEl.scrollHeight * zoomFactor;

                    // 若單一工作表列數在 60 列以內且高度略超出一頁 A4 橫向（1.0x ~ 1.55x），自動等比微縮收斂至單張橫向 A4，同時維持 100% 滿寬！
                    if (rowCount <= 60 && projectedH > availSinglePageH && projectedH <= availSinglePageH * 1.55) {
                      const fitOnePageZoom = availSinglePageH / tableEl.scrollHeight;
                      if (fitOnePageZoom >= 0.58) {
                        zoomFactor = Math.min(zoomFactor, fitOnePageZoom);
                        zoomEl.style.width = `${Math.round(A4_LANDSCAPE_PRINT_W / zoomFactor)}px`;
                      }
                    } else if (zoomFactor < 1) {
                      zoomEl.style.width = `${Math.round(A4_LANDSCAPE_PRINT_W / zoomFactor)}px`;
                    }

                    (zoomEl.style as any).zoom = String(zoomFactor);
                  }, totalRowsCount);

                  const sheetPdfBytes = await sheetPage.pdf({
                    width: '297mm',
                    height: '210mm',
                    printBackground: true,
                    preferCSSPageSize: true,
                  });
                  const sheetPdfDoc = await PDFDocument.load(sheetPdfBytes);
                  const copiedSheetPages = await mergedPdf.copyPages(
                    sheetPdfDoc,
                    sheetPdfDoc.getPageIndices()
                  );
                  copiedSheetPages.forEach(p => mergedPdf.addPage(p));
                  renderedAnySheet = true;
                } finally {
                  await sheetPage.close();
                }
              }

              if (renderedAnySheet) {
                continue;
              }
            } catch (excelErr) {
              console.error(`Failed to render Excel ${fileRecord.file_name} to A4 landscape:`, excelErr);
            }
          }
        }

        // For non-PDF / non-image files (e.g. .docx, .xlsx, .dwg, .zip), render an attachment record page
        const attachmentInfoHtml = `
          <!DOCTYPE html>
          <html lang="zh-TW">
          <head>
            <meta charset="UTF-8" />
            <style>
              @page { size: A4 portrait; margin: 0; }
              body { margin: 0; padding: 25mm; width: 210mm; height: 297mm; box-sizing: border-box; font-family: "Microsoft JhengHei", "微軟正黑體", sans-serif; display: flex; align-items: center; justify-content: center; }
              .card { width: 100%; border: 2px solid #cbd5e1; border-radius: 12px; padding: 15mm; background: #f8fafc; }
              .badge { display: inline-block; background: #2563eb; color: #fff; padding: 4px 12px; border-radius: 6px; font-size: 12pt; font-weight: bold; margin-bottom: 6mm; }
              .title { font-size: 20pt; font-weight: bold; color: #1e293b; margin-bottom: 8mm; word-break: break-all; }
              .info-row { font-size: 13pt; color: #334155; margin-bottom: 4mm; }
              .note { margin-top: 8mm; font-size: 11pt; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 4mm; }
            </style>
          </head>
          <body>
            <div class="card">
              <div class="badge">項次${escapeHtml(item.indexLabel)}：${escapeHtml(item.category)}</div>
              <div class="title">${escapeHtml(fileRecord.file_name)}</div>
              <div class="info-row"><strong>負責/上傳人員：</strong>${escapeHtml(fileRecord.uploader?.name || '未知')}</div>
              <div class="info-row"><strong>上傳時間紀錄：</strong>${escapeHtml(uploadTimeStr)}</div>
              <div class="note">※ 此檔案為非 PDF / 圖檔格式 (${escapeHtml(ext || '附件')})，請至系統「開案執行書」頁面直接點擊下載原始檔檢視。</div>
            </div>
          </body>
          </html>
        `;
        await appendHtmlPagesToPdf(attachmentInfoHtml);
      }
    }

    updateProgress(95, '正在封裝並壓縮最終 PDF 執行書...', '寫入完整頁面索引與輸出串流', EXECUTION_BOOK_ITEMS.length);
    const finalPdfBytes = await mergedPdf.save();
    updateProgress(100, '匯出完成！正在啟動瀏覽器下載...', `${project.project_code}_開案執行書.pdf`, EXECUTION_BOOK_ITEMS.length);

    const safeFilename = encodeURIComponent(`${project.project_code}_開案執行書.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${safeFilename}`);
    res.send(Buffer.from(finalPdfBytes));
  } catch (error) {
    console.error('Error exporting execution book PDF:', error);
    res.status(500).json({ error: '匯出開案執行書 PDF 失敗' });
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
});

// GET /api/projects/:projectId/files/export-zip - 打包下載單一章節或整份開案執行書原始檔案 (.zip)
router.get('/export-zip', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const JSZip = require('jszip');
    const projectId = req.params.projectId as string;
    const categoryQuery = String(req.query.category || 'ALL').trim();

    const [project, files, approvedTocFile] = await Promise.all([
      prisma.project.findUnique({
        where: { id: projectId },
        select: { project_code: true, name: true },
      }),
      prisma.projectFile.findMany({
        where: {
          project_id: projectId,
          category: { not: TOC_APPROVED_CATEGORY },
        },
        orderBy: { uploaded_at: 'asc' },
      }),
      prisma.projectFile.findFirst({
        where: { project_id: projectId, category: TOC_APPROVED_CATEGORY },
        orderBy: { uploaded_at: 'desc' },
      }),
    ]);

    if (!project) {
      return res.status(404).json({ error: '找不到指定的專案' });
    }

    const safeSegment = (s: string) =>
      String(s || '')
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .replace(/\s+/g, ' ')
        .trim() || '未命名';

    const addFileDedup = (folder: any, usedSet: Set<string>, prefix: string, rawName: string, buf: Buffer) => {
      const cleanName = safeSegment(rawName);
      const ext = path.extname(cleanName);
      const stem = ext ? cleanName.slice(0, -ext.length) : cleanName;
      let candidate = cleanName;
      let seq = 2;
      while (usedSet.has(`${prefix}/${candidate}`.toLowerCase())) {
        candidate = `${stem}_${seq}${ext}`;
        seq += 1;
      }
      usedSet.add(`${prefix}/${candidate}`.toLowerCase());
      folder.file(candidate, buf);
    };

    const zip = new JSZip();
    const usedPaths = new Set<string>();
    const projectPrefix = safeSegment(`${project.project_code}_${project.name}`);
    let zipFileName = '';
    let packedCount = 0;

    if (categoryQuery && categoryQuery !== 'ALL') {
      const targetMeta = EXECUTION_BOOK_ITEMS.find(
        it => it.category === categoryQuery || it.legacyAliases.includes(categoryQuery)
      );
      if (!targetMeta) {
        return res.status(400).json({ error: '無效的執行書章節分類' });
      }
      const matchedFiles = files.filter(f => targetMeta.legacyAliases.includes(f.category));
      if (matchedFiles.length === 0) {
        return res.status(404).json({ error: `「${targetMeta.indexLabel}、${targetMeta.category}」目前尚無已上傳檔案可打包` });
      }

      const folderLabel = safeSegment(`${targetMeta.indexLabel}、${targetMeta.category}`);
      const secFolder = zip.folder(folderLabel);
      for (const f of matchedFiles) {
        const diskPath = path.join(__dirname, '../../', f.file_path);
        if (!fs.existsSync(diskPath)) continue;
        const stat = fs.statSync(diskPath);
        if (!stat.isFile()) continue;
        addFileDedup(secFolder, usedPaths, folderLabel, f.file_name, fs.readFileSync(diskPath));
        packedCount += 1;
      }
      zipFileName = `${projectPrefix}_${folderLabel}.zip`;
    } else {
      const rootName = `${projectPrefix}_開案執行書原始檔`;
      const rootFolder = zip.folder(rootName);

      if (approvedTocFile) {
        const tocDisk = path.join(__dirname, '../../', approvedTocFile.file_path);
        if (fs.existsSync(tocDisk) && fs.statSync(tocDisk).isFile()) {
          const tocFolder = rootFolder.folder('00、已核定目錄核定表');
          addFileDedup(
            tocFolder,
            usedPaths,
            `${rootName}/00`,
            approvedTocFile.file_name,
            fs.readFileSync(tocDisk)
          );
          packedCount += 1;
        }
      }

      for (const item of EXECUTION_BOOK_ITEMS) {
        const folderLabel = safeSegment(`${item.indexLabel}、${item.category}`);
        const secFolder = rootFolder.folder(folderLabel);
        const itemFiles = files.filter(f => item.legacyAliases.includes(f.category));
        for (const f of itemFiles) {
          const diskPath = path.join(__dirname, '../../', f.file_path);
          if (!fs.existsSync(diskPath)) continue;
          const stat = fs.statSync(diskPath);
          if (!stat.isFile()) continue;
          addFileDedup(
            secFolder,
            usedPaths,
            `${rootName}/${folderLabel}`,
            f.file_name,
            fs.readFileSync(diskPath)
          );
          packedCount += 1;
        }
      }
      zipFileName = `${rootName}.zip`;
    }

    if (packedCount === 0) {
      return res.status(404).json({ error: '此專案目前尚無可打包下載的實體檔案' });
    }

    const zipBuffer: Buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const encodedName = encodeURIComponent(zipFileName);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', zipBuffer.length);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedName}`);
    res.send(zipBuffer);
  } catch (error) {
    console.error('Export execution book zip error:', error);
    res.status(500).json({ error: '打包下載 ZIP 失敗' });
  }
});

// Move file to another execution book category（projects.update + level < 50 僅限本人上傳之檔案）
router.patch('/:fileId/move', authenticateToken, async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ error: '未授權' });

  try {
    const projectId = req.params.projectId as string;
    const fileId = req.params.fileId as string;
    const targetCategory = String(req.body.category || '').trim();

    const validCategories = EXECUTION_BOOK_ITEMS.map(i => i.category);
    if (!targetCategory || !validCategories.includes(targetCategory)) {
      return res.status(400).json({ error: '無效的目標目錄項次' });
    }

    const existing = await prisma.projectFile.findUnique({ where: { id: fileId } });
    if (!existing || existing.project_id !== projectId) {
      return res.status(404).json({ error: '找不到指定的檔案' });
    }
    if (!checkRecordScope(req, res, [existing.uploaded_by], '調整')) return;

    const updated = await prisma.projectFile.update({
      where: { id: fileId },
      data: { category: targetCategory },
      include: {
        uploader: {
          select: {
            id: true,
            name: true,
            department: { select: { name: true } },
          },
        },
      },
    });

    res.json(updated);
  } catch (error) {
    console.error('Move project file error:', error);
    res.status(500).json({ error: '變更檔案所屬目錄失敗' });
  }
});

// Delete file
router.delete('/:fileId', authenticateToken, async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ error: '未授權' });
  try {
    const fileId = req.params.fileId as string;
    const projectFile = await prisma.projectFile.findUnique({ where: { id: fileId } });
    if (!projectFile) return res.status(404).json({ error: '找不到檔案' });
    
    if (!checkRecordScope(req, res, [projectFile.uploaded_by], '刪除')) return;

    const filePath = path.join(__dirname, '../../', projectFile.file_path);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await prisma.projectFile.delete({ where: { id: fileId } });
    res.json({ message: '檔案已刪除' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: '刪除檔案失敗' });
  }
});

export default router;
