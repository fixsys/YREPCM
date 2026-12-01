import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { authenticateToken, AuthRequest } from '../middleware/authMiddleware';

const router = Router();

// 內建標準範例模板目錄
const SPORT_SHILI_ROOT = path.resolve(__dirname, '../../../風雨球場設計模板');
const ROOF_FLUSH_XINSHI_ROOT = path.resolve(__dirname, '../../../屋頂平鋪型設計模板');
const GROUND_MOUNT_HOULI_ROOT = path.resolve(__dirname, '../../../地面型設計模板');

// 擴充式多模板磁碟目錄：設計模板庫/<categoryId>/<模板資料夾名稱>/...
const MULTI_TEMPLATES_DISK_ROOT = path.resolve(__dirname, '../../../設計模板庫');

// 自訂上傳檔案與自訂模板註冊表存放目錄
const CUSTOM_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/knowledge-base');
const CUSTOM_META_FILE = path.join(CUSTOM_UPLOAD_DIR, 'metadata.json');
const CUSTOM_TEMPLATES_FILE = path.join(CUSTOM_UPLOAD_DIR, 'templates.json');

if (!fs.existsSync(CUSTOM_UPLOAD_DIR)) {
  fs.mkdirSync(CUSTOM_UPLOAD_DIR, { recursive: true });
}

/**
 * 獨立分類 ID：
 * - 六大太陽能系統產品（其中第 6 項「魚電共生」細分為室外型與室內型）：
 *   1. 'sport_court'  (風雨球場)
 *   2. 'ground_mount' (地面型)
 *   3. 'roof_canopy'  (屋頂棚架型)
 *   4. 'roof_flush'   (屋頂平舖型)
 *   5. 'agri_solar'   (農電共生)
 *   6-1. 'fish_outdoor' (魚電共生 - 室外型)
 *   6-2. 'fish_indoor'  (魚電共生 - 室內型)
 * - 三大工程專業項目：'CIVIL' | 'STEEL' | 'MEP'
 */
export type IndependentCategoryId =
  | 'sport_court'
  | 'ground_mount'
  | 'roof_canopy'
  | 'roof_flush'
  | 'agri_solar'
  | 'fish_outdoor'
  | 'fish_indoor'
  | 'CIVIL'
  | 'STEEL'
  | 'MEP';

export interface KnowledgeTemplatePack {
  id: string;
  categoryId: IndependentCategoryId;
  name: string;
  shortName: string;
  capacityKw?: string;
  structureType?: string;
  summary: string;
  scene3DPreset?: string;
  isBuiltIn: boolean;
  createdAt: string;
}

interface CustomUploadedEntry {
  id: string;
  originalName: string;
  storedFileName: string;
  categoryId: IndependentCategoryId;
  templateId?: string;
  templateName?: string;
  folderKey: string;
  subFolder: string;
  note: string;
  sizeBytes: number;
  uploadedAt: string;
}

const BUILTIN_TEMPLATES: KnowledgeTemplatePack[] = [
  {
    id: 'tpl_sport_shili',
    categoryId: 'sport_court',
    name: '澎湖嵵裡國小 156.75kWp（單座籃球場・22m雙柱無中柱雙坡母版）',
    shortName: '嵵裡國小 156.75kWp（22m無中柱雙坡）',
    capacityKw: '156.75 kWp',
    structureType: '22m 雙柱無中柱 / 雙坡 6° / 簷高 7.0m',
    summary: '單座標準籃球場全套母版：含預算書、285片模配、800×700連續地梁簽證、Tekla拆料、+4.5m設備平台與附CT雙門表箱。',
    scene3DPreset: 'sport_shili_156kw',
    isBuiltIn: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'tpl_gm_houli',
    categoryId: 'ground_mount',
    name: '台中后里牛稠坑 2,015.475kWp（山坡地A~D單雙柱・22.8kV升壓母版）',
    shortName: '后里牛稠坑 2,015kWp（山坡地單雙柱）',
    capacityKw: '2,015.475 kWp',
    structureType: 'A/B順坡單柱 + C/D階梯雙柱 / 468柱(272加高墩)',
    summary: '山坡地大型特高壓母版：含水保滯洪池DET1/2溢水牆、272座二次植筋加高柱墩、18×5m掛箱鋼棚(16逆變器)、2150kVA升壓站與開關站(MOF)。',
    scene3DPreset: 'gm_houli_2015kw',
    isBuiltIn: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'tpl_rf_xinshi',
    categoryId: 'roof_flush',
    name: '台南新市三廠 496.78kWp（四棟廠房斜屋頂平鋪・11m轉折爬梯母版）',
    shortName: '新市三廠 496.78kWp（四棟廠房平鋪）',
    capacityKw: '496.78 kWp',
    structureType: 'C75平鋪軌 + h/L腳座 / 11m高空轉折爬梯平台',
    summary: '500kW臨界免衝擊分析廠房母版：含A~D四棟842片模配、屋脊通風球避讓、70頁爬梯轉折平台加工圖、跨車道埋管與6台逆變器線槽檢討。',
    scene3DPreset: 'rf_xinshi_496kw',
    isBuiltIn: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'tpl_1796027911657_6947',
    categoryId: 'roof_canopy',
    name: '台南保時捷中心 406.35kWp（W型雙山形5°浪板棚架＋雙屋突母版）',
    shortName: '台南保時捷',
    capacityKw: '406.35 kWp',
    structureType: 'W型雙山形5°浪板棚架(RH200/RH250) + R1F/R2F雙屋突 + SUS304護籠梯A/B',
    summary: '台南保時捷中心太陽光電系統工程（945片 430Wp / 406.35kWp：主屋頂W型雙山形棚架826片 + R1F/R2F雙屋突119片 + 護籠爬梯A/B）',
    scene3DPreset: 'rc_porsche_406kw',
    isBuiltIn: true,
    createdAt: '2026-11-30T08:38:31.657Z',
  },
];

// 隨 Git 倉庫同步之預設上傳檔案索引（當實體檔案存在時自動併入，避免部署端 metadata.json 衝突或遺失）
const SEEDED_CUSTOM_METADATA: CustomUploadedEntry[] = [
  {
    id: 'custom_1796028388809_520060',
    originalName: '1140425 保時捷 護籠爬梯位置圖 V2.1.pdf',
    storedFileName: '1796028388793-575398333.pdf',
    categoryId: 'roof_canopy',
    templateId: 'tpl_1796027911657_6947',
    templateName: '台南保時捷',
    folderKey: '5.拆料圖及組裝圖',
    subFolder: '',
    note: '',
    sizeBytes: 659031,
    uploadedAt: '2026-11-30T08:46:28.809Z',
  },
  {
    id: 'custom_1796028271068_934343',
    originalName: '1140410 保時捷中心-太陽光電系統工程-簽證圖.pdf',
    storedFileName: '1796028271047-47695532.pdf',
    categoryId: 'roof_canopy',
    templateId: 'tpl_1796027911657_6947',
    templateName: '台南保時捷',
    folderKey: '4.結構簽證圖',
    subFolder: '',
    note: '',
    sizeBytes: 2881307,
    uploadedAt: '2026-11-30T08:44:31.068Z',
  },
  {
    id: 'custom_1796028271068_436686',
    originalName: '1140223保時捷-結構配置圖說v5.dwg',
    storedFileName: '1796028270614-527800707.dwg',
    categoryId: 'roof_canopy',
    templateId: 'tpl_1796027911657_6947',
    templateName: '台南保時捷',
    folderKey: '4.結構簽證圖',
    subFolder: '',
    note: '',
    sizeBytes: 53037701,
    uploadedAt: '2026-11-30T08:44:31.068Z',
  },
  {
    id: 'custom_1796028199790_11720',
    originalName: '1140225保時捷-模組配置圖v3.pdf',
    storedFileName: '1796028199779-22548639.pdf',
    categoryId: 'roof_canopy',
    templateId: 'tpl_1796027911657_6947',
    templateName: '台南保時捷',
    folderKey: '1.預算書及模配圖',
    subFolder: '',
    note: '',
    sizeBytes: 414131,
    uploadedAt: '2026-11-30T08:43:19.790Z',
  },
  {
    id: 'custom_civil_f1_rebar',
    originalName: '基礎鋼筋綁紮示意圖.pdf',
    storedFileName: 'civil-f1-foundation-rebar-diagram.pdf',
    categoryId: 'CIVIL',
    folderKey: '知識庫',
    subFolder: '',
    note: '基礎鋼筋綁紮示意圖(F1)：2000x2000x300底版(#4@15) + 700x700柱墩(#6主筋16支、#4箍筋5支、#3繫筋30支) + 8-M25 L=600基礎螺栓 + PL-19x500x500',
    sizeBytes: 457007,
    uploadedAt: '2026-11-27T05:33:02.000Z',
  },
];

const readCustomMetadata = (): CustomUploadedEntry[] => {
  let diskItems: CustomUploadedEntry[] = [];
  try {
    if (fs.existsSync(CUSTOM_META_FILE)) {
      const raw = fs.readFileSync(CUSTOM_META_FILE, 'utf-8').replace(/^\uFEFF/, '');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        diskItems = parsed.map((item: any) => ({
          ...item,
          categoryId: item.categoryId || item.discipline || 'STEEL',
        }));
      }
    }
  } catch {
    diskItems = [];
  }
  const seenIds = new Set(diskItems.map(i => i.id));
  const seenFiles = new Set(diskItems.map(i => i.storedFileName));
  for (const seed of SEEDED_CUSTOM_METADATA) {
    if (!seenIds.has(seed.id) && !seenFiles.has(seed.storedFileName)) {
      if (fs.existsSync(path.join(CUSTOM_UPLOAD_DIR, seed.storedFileName))) {
        diskItems.push(seed);
      }
    }
  }
  return diskItems;
};

const writeCustomMetadata = (entries: CustomUploadedEntry[]) => {
  fs.writeFileSync(CUSTOM_META_FILE, JSON.stringify(entries, null, 2), 'utf-8');
};

const readCustomTemplates = (): KnowledgeTemplatePack[] => {
  try {
    if (!fs.existsSync(CUSTOM_TEMPLATES_FILE)) return [];
    const raw = fs.readFileSync(CUSTOM_TEMPLATES_FILE, 'utf-8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const builtInIds = new Set(BUILTIN_TEMPLATES.map(b => b.id));
    return parsed.filter((t: any) => t && !builtInIds.has(t.id));
  } catch {
    return [];
  }
};

const writeCustomTemplates = (templates: KnowledgeTemplatePack[]) => {
  fs.writeFileSync(CUSTOM_TEMPLATES_FILE, JSON.stringify(templates, null, 2), 'utf-8');
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(CUSTOM_UPLOAD_DIR)) {
      fs.mkdirSync(CUSTOM_UPLOAD_DIR, { recursive: true });
    }
    cb(null, CUSTOM_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
});

const STAGE_DESCRIPTIONS: Record<
  string,
  { title: string; subtitle: string; badge: string; order: number; checkPoint: string }
> = {
  '0.設計規範': {
    title: '0. 設計規範與標準作業準則（規範基準階段）',
    subtitle: '法規標準、結構風壓/耐震規範、模組與支架設計準則、防蝕鍍鋅標準、標準圖例與審圖檢核表 (.pdf/.docx/.md/.dwg)',
    badge: '設計規範與基準',
    order: 0,
    checkPoint: '開案設計前先行核對法規退縮、免雜照高度限制（≤4.5m）、防風防蝕等級、屋頂載重及安全爬梯/母索規範。',
  },
  '1.預算書及模配圖': {
    title: '1. 預算書及模配圖（提案與成本階段）',
    subtitle: '現場收方及柱位圖 (.dwg)、工程預算書參數化母版 (.xlsx)、模組配置圖 (.dwg/.pdf) 與航拍底圖 (.png)',
    badge: '收方、提案與預算',
    order: 1,
    checkPoint: '現場收方確認場域邊界、周邊遮陰樓高與地下管溝位置；套疊地籍圖、確認指北針方位、模組排佈、留設檢修走道與安全爬梯位置。',
  },
  '2.客戶資料': {
    title: '2. 客戶資料與水保/收方文件（基本資料階段）',
    subtitle: '存放土地地籍、水保計畫、RTK測量收方、業主提供之既有建築圖說、地質與農業/漁業容許需求文件',
    badge: '業主與基本資料',
    order: 2,
    checkPoint: '確認業主提供之地下管線圖、既有配電室單線圖、水保或農漁業容許經營計畫資料。',
  },
  '3.台電送審圖及施工圖': {
    title: '3. 台電送審圖及機電施工圖（機電併網階段）',
    subtitle: '台電送審圖 (.dwg/.pdf)、機電施工圖、升壓站/開關站/CT表箱結構圖、串併及線槽填充率檢討表 (.xlsx)',
    badge: '機電與送審',
    order: 3,
    checkPoint: '檢核串併遮陰分離、DC/AC 線槽填充率 (<20%)，以及低壓附 CT 表箱或高壓升壓站/開關站 (MOF/LBS) 配置。',
  },
  '4.結構簽證圖': {
    title: '4. 結構簽證圖與業主簽確圖（法規與審查階段）',
    subtitle: '業主簽確圖 (.pdf)、結構簽證圖 (.dwg/.pdf)、基礎補強加高圖說與結構技師簽章定稿範例',
    badge: '結構簽證',
    order: 4,
    checkPoint: '先出「簽確圖」（模配、柱位、立面圖）供業主確認跨距與高度；再由結構技師出具簽證圖。',
  },
  '5.拆料圖及組裝圖': {
    title: '5. Tekla 拆料圖、組裝圖與支架分料單（工廠加工與吊裝階段）',
    subtitle: '鋼構拆料總圖 (.dwg)、爬梯與設備平台/掛箱站加工圖 (.dwg/.pdf)、一次/二次/板加工圖、結構安裝圖、支架分料單',
    badge: '鋼構拆料與支架',
    order: 5,
    checkPoint: '一次加工圖標示型鋼單件切鑽；板加工圖標示連接板；二次加工圖標示組焊與螺栓清單；確認各區腳座與檁條分料。',
  },
  '6.請購單與BOM材料清單': {
    title: '6. 請購單、盤體鈑金圖與 BOM 材料清單（採購發包階段）',
    subtitle: '通用請購單母版 (.xlsx)、鋼構下料 CP 表 (.xlsx)、工程保險請購單、盤體鈑金承認圖 (.pdf)、機電線槽總材料表',
    badge: '採購與BOM清單',
    order: 6,
    checkPoint: '核對型鋼/鋁軌下料 CP 表、腳座扣件套筒數量、盤體鈑金開孔尺寸與管線請購項目。',
  },
  '6.竣工報告書定稿參考': {
    title: '7. 竣工報告書定稿參考（結案歸檔階段）',
    subtitle: '竣工報告書目錄母版 (.docx)、工程合約與施工規範範本 (.pdf)、結構計算書定稿 (.pdf)、台電審訖圖與掛錶紀錄 (.pdf)',
    badge: '竣工定稿',
    order: 7,
    checkPoint: '彙整結構技師計算書簽證定稿、台電審訖圖與現場竣工照片及掛錶紀錄供驗收結案。',
  },
};

const getFileTypeInfo = (filename: string) => {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.pdf':
      return { ext: 'PDF', category: 'PDF 圖說/文件', previewable: true, mime: 'application/pdf' };
    case '.dwg':
      return { ext: 'DWG', category: 'AutoCAD 圖檔', previewable: false, mime: 'application/acad' };
    case '.xlsx':
    case '.xls':
      return {
        ext: 'XLSX',
        category: 'Excel 試算表/母版',
        previewable: false,
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      };
    case '.docx':
    case '.doc':
      return {
        ext: 'DOCX',
        category: 'Word 文件/目錄母版',
        previewable: false,
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
    case '.csv':
      return { ext: 'CSV', category: 'RTK 座標/數據清單', previewable: true, mime: 'text/plain; charset=utf-8' };
    case '.skp':
      return { ext: 'SKP', category: 'SketchUp 3D 模型', previewable: false, mime: 'application/octet-stream' };
    case '.png':
    case '.jpg':
    case '.jpeg':
      return {
        ext: ext.replace('.', '').toUpperCase(),
        category: '影像/底圖',
        previewable: true,
        mime: `image/${ext === '.png' ? 'png' : 'jpeg'}`,
      };
    case '.fcstd':
      return { ext: 'FCStd', category: 'FreeCAD 3D 原生檔', previewable: false, mime: 'application/octet-stream' };
    case '.step':
    case '.stp':
      return { ext: 'STEP', category: '3D 通用交換模型', previewable: false, mime: 'application/step' };
    case '.py':
      return { ext: 'PY', category: 'FreeCAD 建模腳本', previewable: true, mime: 'text/plain; charset=utf-8' };
    case '.md':
      return { ext: 'MD', category: '設計規範文件', previewable: true, mime: 'text/markdown; charset=utf-8' };
    default:
      return {
        ext: ext.replace('.', '').toUpperCase() || 'FILE',
        category: '其他檔案',
        previewable: false,
        mime: 'application/octet-stream',
      };
  }
};

export interface KnowledgeFileItem {
  id: string;
  name: string;
  relativePath: string;
  folderKey: string;
  subFolder: string;
  sizeBytes: number;
  updatedAt: string;
  ext: string;
  typeCategory: string;
  previewable: boolean;
  categoryId: IndependentCategoryId;
  templateId?: string;
  templateName?: string;
  isCustomUpload?: boolean;
  note?: string;
}

const mapStageFolderNameToKey = (folderName: string): string => {
  if (folderName.startsWith('0.')) return '0.設計規範';
  if (folderName === '7.收方圖' || folderName.startsWith('1.')) return '1.預算書及模配圖';
  if (folderName.startsWith('2.')) return '2.客戶資料';
  if (folderName.startsWith('3.')) return '3.台電送審圖及施工圖';
  if (folderName.startsWith('4.')) return '4.結構簽證圖';
  if (folderName.startsWith('5.')) return '5.拆料圖及組裝圖';
  if (folderName === '6.竣工報告書定稿參考' || folderName.startsWith('7.')) return '6.竣工報告書定稿參考';
  if (folderName.startsWith('6.')) return '6.請購單與BOM材料清單';
  return '1.預算書及模配圖';
};

const scanFilesRecursive = (
  rootBasePath: string,
  relPrefix: string,
  dirPath: string,
  folderKey: string,
  categoryId: IndependentCategoryId,
  baseRel = '',
  templateId?: string,
  templateName?: string
): KnowledgeFileItem[] => {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results: KnowledgeFileItem[] = [];

  for (const entry of entries) {
    if (entry.name.endsWith('.FCBak')) continue;
    const fullPath = path.join(dirPath, entry.name);
    const rawRel = path.relative(rootBasePath, fullPath).replace(/\\/g, '/');
    const relWithPrefix = relPrefix ? `${relPrefix}:${rawRel}` : rawRel;

    if (entry.isDirectory()) {
      const nextSub = baseRel ? `${baseRel} / ${entry.name}` : entry.name;
      results.push(
        ...scanFilesRecursive(
          rootBasePath,
          relPrefix,
          fullPath,
          folderKey,
          categoryId,
          nextSub,
          templateId,
          templateName
        )
      );
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath);
      const typeInfo = getFileTypeInfo(entry.name);
      const isDiscipline = categoryId === 'CIVIL' || categoryId === 'STEEL' || categoryId === 'MEP';
      results.push({
        id: Buffer.from(relWithPrefix, 'utf8').toString('base64url'),
        name: entry.name,
        relativePath: relWithPrefix,
        folderKey: isDiscipline ? '知識庫' : folderKey,
        subFolder: isDiscipline ? '' : baseRel,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
        ext: typeInfo.ext,
        typeCategory: typeInfo.category,
        previewable: typeInfo.previewable,
        categoryId,
        templateId: isDiscipline ? undefined : templateId,
        templateName: isDiscipline ? undefined : templateName,
        isCustomUpload: false,
      });
    }
  }
  return results;
};

// 通用掃描單套產品模板根目錄（支援 1~7 階段資料夾與選配 9.工程項目分類母版）
const loadTemplateDirectoryIntoFolders = (
  templateRootPath: string,
  relPrefix: string,
  categoryId: IndependentCategoryId,
  templatePack: KnowledgeTemplatePack,
  folders: Array<{ key: string; files: KnowledgeFileItem[] }>,
  builtInDisciplineFiles: KnowledgeFileItem[]
) => {
  if (!fs.existsSync(templateRootPath)) return;
  const rootEntries = fs.readdirSync(templateRootPath, { withFileTypes: true });

  for (const entry of rootEntries) {
    if (!entry.isDirectory()) continue;
    const folderName = entry.name;
    if (folderName.startsWith('0.') || folderName.startsWith('8.')) continue;
    const fullDir = path.join(templateRootPath, folderName);

    if (folderName.startsWith('9.')) {
      const discMap: Array<{ subDir: string; catId: IndependentCategoryId }> = [
        { subDir: '01_土木工程(Civil)', catId: 'CIVIL' },
        { subDir: '02_鋼構工程(Steel)', catId: 'STEEL' },
        { subDir: '03_機電工程(MEP)', catId: 'MEP' },
      ];
      for (const dm of discMap) {
        const discDir = path.join(fullDir, dm.subDir);
        if (fs.existsSync(discDir)) {
          builtInDisciplineFiles.push(
            ...scanFilesRecursive(templateRootPath, relPrefix, discDir, '知識庫', dm.catId, '')
          );
        }
      }
      continue;
    }

    if (folderName === '2.客戶資料及電力計算書') {
      const subEntries = fs.readdirSync(fullDir, { withFileTypes: true });
      for (const sub of subEntries) {
        const subFull = path.join(fullDir, sub.name);
        if (sub.isDirectory() && sub.name === '收方圖') {
          const surveyFiles = scanFilesRecursive(
            templateRootPath,
            relPrefix,
            subFull,
            '1.預算書及模配圖',
            categoryId,
            '收方圖',
            templatePack.id,
            templatePack.shortName
          );
          folders.find(f => f.key === '1.預算書及模配圖')?.files.push(...surveyFiles);
        } else if (sub.isDirectory()) {
          const otherSubFiles = scanFilesRecursive(
            templateRootPath,
            relPrefix,
            subFull,
            '2.客戶資料',
            categoryId,
            sub.name,
            templatePack.id,
            templatePack.shortName
          );
          folders.find(f => f.key === '2.客戶資料')?.files.push(...otherSubFiles);
        } else if (sub.isFile()) {
          const stat = fs.statSync(subFull);
          const typeInfo = getFileTypeInfo(sub.name);
          const rawRel = path.relative(templateRootPath, subFull).replace(/\\/g, '/');
          const relWithPrefix = relPrefix ? `${relPrefix}:${rawRel}` : rawRel;
          folders.find(f => f.key === '2.客戶資料')?.files.push({
            id: Buffer.from(relWithPrefix, 'utf8').toString('base64url'),
            name: sub.name,
            relativePath: relWithPrefix,
            folderKey: '2.客戶資料',
            subFolder: '',
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
            ext: typeInfo.ext,
            typeCategory: typeInfo.category,
            previewable: typeInfo.previewable,
            categoryId,
            templateId: templatePack.id,
            templateName: templatePack.shortName,
            isCustomUpload: false,
          });
        }
      }
      continue;
    }

    const mappedKey = mapStageFolderNameToKey(folderName);
    const scanned = scanFilesRecursive(
      templateRootPath,
      relPrefix,
      fullDir,
      mappedKey,
      categoryId,
      '',
      templatePack.id,
      templatePack.shortName
    );
    folders.find(f => f.key === mappedKey)?.files.push(...scanned);
  }
};

// GET /api/knowledge-base - 取得設計知識庫結構、所有範例模板套組與獨立分類檔案
router.get('/', authenticateToken, async (_req, res) => {
  try {
    const folders: {
      key: string;
      title: string;
      subtitle: string;
      badge: string;
      order: number;
      checkPoint: string;
      files: KnowledgeFileItem[];
    }[] = Object.entries(STAGE_DESCRIPTIONS).map(([key, meta]) => ({
      key,
      ...meta,
      files: [],
    }));

    const builtInDisciplineFiles: KnowledgeFileItem[] = [];
    const customTemplates = readCustomTemplates();
    const allTemplates: KnowledgeTemplatePack[] = [...BUILTIN_TEMPLATES, ...customTemplates];

    // 1. 載入內建三大標準產品母版套組 (1.風雨球場-嵵裡國小 / 2.地面型-后里牛稠坑 / 4.屋頂平舖型-新市三廠)
    loadTemplateDirectoryIntoFolders(
      SPORT_SHILI_ROOT,
      '',
      'sport_court',
      BUILTIN_TEMPLATES[0],
      folders,
      builtInDisciplineFiles
    );
    loadTemplateDirectoryIntoFolders(
      GROUND_MOUNT_HOULI_ROOT,
      'ground_mount',
      'ground_mount',
      BUILTIN_TEMPLATES[1],
      folders,
      builtInDisciplineFiles
    );
    loadTemplateDirectoryIntoFolders(
      ROOF_FLUSH_XINSHI_ROOT,
      'roof_flush',
      'roof_flush',
      BUILTIN_TEMPLATES[2],
      folders,
      builtInDisciplineFiles
    );

    // 2. 自動掃描擴充式多模板磁碟目錄：設計模板庫/<categoryId>/<模板名稱>/
    if (fs.existsSync(MULTI_TEMPLATES_DISK_ROOT)) {
      const catDirs = fs.readdirSync(MULTI_TEMPLATES_DISK_ROOT, { withFileTypes: true });
      for (const catEntry of catDirs) {
        if (!catEntry.isDirectory()) continue;
        const catId = catEntry.name as IndependentCategoryId;
        const catFull = path.join(MULTI_TEMPLATES_DISK_ROOT, catEntry.name);
        const tplDirs = fs.readdirSync(catFull, { withFileTypes: true });
        for (const tplEntry of tplDirs) {
          if (!tplEntry.isDirectory()) continue;
          const tplFolderFull = path.join(catFull, tplEntry.name);
          const diskTplId = `disk_${Buffer.from(`${catId}/${tplEntry.name}`, 'utf8').toString('base64url')}`;
          let pack = allTemplates.find(t => t.id === diskTplId);
          if (!pack) {
            pack = {
              id: diskTplId,
              categoryId: catId,
              name: tplEntry.name,
              shortName: tplEntry.name,
              summary: `磁碟自動載入之【${tplEntry.name}】範例模板套組`,
              isBuiltIn: true,
              createdAt: fs.statSync(tplFolderFull).mtime.toISOString(),
            };
            allTemplates.push(pack);
          }
          loadTemplateDirectoryIntoFolders(
            tplFolderFull,
            `multi:${catId}/${tplEntry.name}`,
            catId,
            pack,
            folders,
            builtInDisciplineFiles
          );
        }
      }
    }

    // 3. 載入自訂上傳檔案並關聯至對應範例模板套組
    const customMeta = readCustomMetadata();
    const customDirectFiles: KnowledgeFileItem[] = [];

    for (const item of customMeta) {
      const fullCustomPath = path.join(CUSTOM_UPLOAD_DIR, item.storedFileName);
      if (!fs.existsSync(fullCustomPath)) continue;

      const tInfo = getFileTypeInfo(item.originalName);
      const isDiscipline = item.categoryId === 'CIVIL' || item.categoryId === 'STEEL' || item.categoryId === 'MEP';

      let resolvedTplId = item.templateId;
      let resolvedTplName = item.templateName;

      if (!isDiscipline) {
        const matchedTpl = resolvedTplId ? allTemplates.find(t => t.id === resolvedTplId) : undefined;
        if (matchedTpl) {
          resolvedTplName = matchedTpl.shortName || matchedTpl.name;
        } else if (!resolvedTplId) {
          // 相容早期未指定 templateId 之產品上傳檔：優先歸入該產品第一套模板，若無則自動補建一套預設模板
          const firstForCat = allTemplates.find(t => t.categoryId === item.categoryId);
          if (firstForCat) {
            resolvedTplId = firstForCat.id;
            resolvedTplName = firstForCat.shortName;
          } else {
            const autoId = `tpl_auto_${item.categoryId}`;
            let autoPack = allTemplates.find(t => t.id === autoId);
            if (!autoPack) {
              autoPack = {
                id: autoId,
                categoryId: item.categoryId,
                name: '預設標準範例模板（第一套）',
                shortName: '預設範例模板 ①',
                summary: '自訂上傳之標準設計參考圖說套組',
                isBuiltIn: false,
                createdAt: item.uploadedAt,
              };
              allTemplates.push(autoPack);
            }
            resolvedTplId = autoPack.id;
            resolvedTplName = autoPack.shortName;
          }
        }
      }

      const kbItem: KnowledgeFileItem = {
        id: item.id,
        name: item.originalName,
        relativePath: `custom:${item.storedFileName}`,
        folderKey: isDiscipline ? '知識庫' : item.folderKey || '1.預算書及模配圖',
        subFolder: item.subFolder || '',
        sizeBytes: item.sizeBytes,
        updatedAt: item.uploadedAt,
        ext: tInfo.ext,
        typeCategory: tInfo.category,
        previewable: tInfo.previewable,
        categoryId: item.categoryId,
        templateId: isDiscipline ? undefined : resolvedTplId,
        templateName: isDiscipline ? undefined : resolvedTplName,
        isCustomUpload: true,
        note: item.note,
      };

      const targetFolder = folders.find(f => f.key === kbItem.folderKey);
      if (targetFolder) {
        targetFolder.files.unshift(kbItem);
      } else {
        customDirectFiles.push(kbItem);
      }
    }

    folders.sort((a, b) => a.order - b.order);
    const allFiles = [...customDirectFiles, ...builtInDisciplineFiles, ...folders.flatMap(f => f.files)];

    res.json({
      templateName: '元融集團 設計知識庫與 3D 模擬中心',
      totalFiles: allFiles.length,
      templates: allTemplates,
      folders,
      allFiles,
    });
  } catch (error) {
    console.error('Failed to load knowledge base:', error);
    res.status(500).json({ error: '讀取設計知識庫失敗' });
  }
});

// POST /api/knowledge-base/templates - 為任一產品新增一套範例模板套組（例如第2種風雨球場、第2種地面型、農電共生模板等）
router.post('/templates', authenticateToken, async (req, res) => {
  try {
    const categoryId = (req.body.categoryId as IndependentCategoryId) || 'sport_court';
    const name = String(req.body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: '請輸入範例模板名稱' });
    }
    const shortName = String(req.body.shortName || name).trim();
    const capacityKw = String(req.body.capacityKw || '').trim();
    const structureType = String(req.body.structureType || '').trim();
    const summary = String(req.body.summary || '自訂建立之專屬工程圖說範例模板套組').trim();

    const newPack: KnowledgeTemplatePack = {
      id: `tpl_${Date.now()}_${Math.round(Math.random() * 1e5)}`,
      categoryId,
      name,
      shortName,
      capacityKw: capacityKw || undefined,
      structureType: structureType || undefined,
      summary,
      isBuiltIn: false,
      createdAt: new Date().toISOString(),
    };

    const existing = readCustomTemplates();
    existing.push(newPack);
    writeCustomTemplates(existing);

    res.json({ message: '已新增範例模板套組', template: newPack });
  } catch (error) {
    console.error('Failed to create template pack:', error);
    res.status(500).json({ error: '新增範例模板套組失敗' });
  }
});

// DELETE /api/knowledge-base/templates/:id - 刪除自訂建立之範例模板套組（連同其底下自訂上傳檔一併清理）
router.delete('/templates/:id', authenticateToken, async (req, res) => {
  try {
    const tplId = req.params.id;
    const customTemplates = readCustomTemplates();
    const target = customTemplates.find(t => t.id === tplId);
    if (!target) {
      return res.status(404).json({ error: '找不到此自訂模板套組（內建標準模板不可刪除）' });
    }

    const customFiles = readCustomMetadata();
    const remainingFiles: CustomUploadedEntry[] = [];
    for (const f of customFiles) {
      if (f.templateId === tplId) {
        const fp = path.join(CUSTOM_UPLOAD_DIR, f.storedFileName);
        if (fs.existsSync(fp)) {
          fs.unlinkSync(fp);
        }
      } else {
        remainingFiles.push(f);
      }
    }
    writeCustomMetadata(remainingFiles);
    writeCustomTemplates(customTemplates.filter(t => t.id !== tplId));

    res.json({ message: '已刪除該範例模板套組' });
  } catch (error) {
    console.error('Failed to delete template pack:', error);
    res.status(500).json({ error: '刪除範例模板套組失敗' });
  }
});

// POST /api/knowledge-base/upload - 支援單檔或多檔批次上傳，並可指定既有模板套組或現場建立新模板套組
router.post('/upload', authenticateToken, upload.any(), async (req, res) => {
  try {
    const uploadedFiles = (req.files as Express.Multer.File[]) || [];
    if (uploadedFiles.length === 0) {
      return res.status(400).json({ error: '請選擇至少一個要上傳的圖說或母版檔案' });
    }

    const categoryId = (req.body.categoryId as IndependentCategoryId) || 'CIVIL';
    const isDiscipline = categoryId === 'CIVIL' || categoryId === 'STEEL' || categoryId === 'MEP';
    const folderKey = isDiscipline ? '知識庫' : req.body.folderKey || '1.預算書及模配圖';
    const subFolder = isDiscipline ? '' : req.body.subFolder || '';
    const note = req.body.note || '';

    let templateId = isDiscipline ? undefined : String(req.body.templateId || '').trim() || undefined;
    let templateName = isDiscipline ? undefined : String(req.body.templateName || '').trim() || undefined;
    const newTemplateName = String(req.body.newTemplateName || '').trim();

    // 若使用者於上傳視窗選擇「＋ 直接建立新範例模板套組」
    if (!isDiscipline && newTemplateName) {
      const createdTpl: KnowledgeTemplatePack = {
        id: `tpl_${Date.now()}_${Math.round(Math.random() * 1e5)}`,
        categoryId,
        name: newTemplateName,
        shortName: newTemplateName,
        capacityKw: String(req.body.newTemplateCapacity || '').trim() || undefined,
        structureType: String(req.body.newTemplateStructure || '').trim() || undefined,
        summary: String(req.body.newTemplateSummary || note || '自訂上傳之專屬範例模板套組').trim(),
        isBuiltIn: false,
        createdAt: new Date().toISOString(),
      };
      const tplList = readCustomTemplates();
      tplList.push(createdTpl);
      writeCustomTemplates(tplList);
      templateId = createdTpl.id;
      templateName = createdTpl.shortName;
    } else if (!isDiscipline && templateId) {
      const allTpls = [...BUILTIN_TEMPLATES, ...readCustomTemplates()];
      const found = allTpls.find(t => t.id === templateId);
      if (found) {
        templateName = found.shortName;
      }
    }

    const list = readCustomMetadata();
    const createdEntries: CustomUploadedEntry[] = [];

    for (const fileObj of uploadedFiles) {
      const rawOriginalName = Buffer.from(fileObj.originalname, 'latin1').toString('utf8');
      const originalName = rawOriginalName || fileObj.originalname;

      const newEntry: CustomUploadedEntry = {
        id: `custom_${Date.now()}_${Math.round(Math.random() * 1e6)}`,
        originalName,
        storedFileName: fileObj.filename,
        categoryId,
        templateId,
        templateName,
        folderKey,
        subFolder,
        note,
        sizeBytes: fileObj.size,
        uploadedAt: new Date().toISOString(),
      };
      list.unshift(newEntry);
      createdEntries.push(newEntry);
    }

    writeCustomMetadata(list);

    res.json({
      message: `成功上傳 ${createdEntries.length} 份圖說母版`,
      entries: createdEntries,
      templateId,
    });
  } catch (error) {
    console.error('Failed to upload knowledge base file:', error);
    res.status(500).json({ error: '上傳圖說母版失敗' });
  }
});

// DELETE /api/knowledge-base/upload/:id - 刪除自訂上傳之圖說母版
router.delete('/upload/:id', authenticateToken, async (req, res) => {
  try {
    const id = req.params.id;
    const list = readCustomMetadata();
    const target = list.find(item => item.id === id);
    if (!target) {
      return res.status(404).json({ error: '找不到該筆自訂上傳檔案' });
    }

    const filePath = path.join(CUSTOM_UPLOAD_DIR, target.storedFileName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    const updated = list.filter(item => item.id !== id);
    writeCustomMetadata(updated);

    res.json({ message: '已刪除該筆圖說母版' });
  } catch (error) {
    console.error('Failed to delete custom knowledge base file:', error);
    res.status(500).json({ error: '刪除失敗' });
  }
});

const resolveKnowledgeBaseFilePath = (relPath: string): { resolvedPath: string; isCustom: boolean; storedName?: string } | null => {
  if (!relPath) return null;
  if (relPath.startsWith('custom:')) {
    const storedName = path.basename(relPath.slice('custom:'.length));
    const resolvedPath = path.resolve(CUSTOM_UPLOAD_DIR, storedName);
    if (!resolvedPath.startsWith(CUSTOM_UPLOAD_DIR)) return null;
    return { resolvedPath, isCustom: true, storedName };
  }
  if (relPath.startsWith('roof_flush:')) {
    const innerRel = relPath.slice('roof_flush:'.length);
    const resolvedPath = path.resolve(ROOF_FLUSH_XINSHI_ROOT, innerRel);
    if (!resolvedPath.startsWith(ROOF_FLUSH_XINSHI_ROOT)) return null;
    return { resolvedPath, isCustom: false };
  }
  if (relPath.startsWith('ground_mount:')) {
    const innerRel = relPath.slice('ground_mount:'.length);
    const resolvedPath = path.resolve(GROUND_MOUNT_HOULI_ROOT, innerRel);
    if (!resolvedPath.startsWith(GROUND_MOUNT_HOULI_ROOT)) return null;
    return { resolvedPath, isCustom: false };
  }
  if (relPath.startsWith('multi:')) {
    const innerRel = relPath.slice('multi:'.length);
    const resolvedPath = path.resolve(MULTI_TEMPLATES_DISK_ROOT, innerRel);
    if (!resolvedPath.startsWith(MULTI_TEMPLATES_DISK_ROOT)) return null;
    return { resolvedPath, isCustom: false };
  }
  const resolvedPath = path.resolve(SPORT_SHILI_ROOT, relPath);
  if (!resolvedPath.startsWith(SPORT_SHILI_ROOT)) return null;
  return { resolvedPath, isCustom: false };
};

// DELETE /api/knowledge-base/file - 最高權限管理員可刪除設計庫內所有檔案（含內建與自訂上傳）
router.delete('/file', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const relPath = String(req.query.path || req.body?.path || '');
    if (!relPath) {
      return res.status(400).json({ error: '缺少檔案路徑參數' });
    }

    const isSuperAdmin = Number(req.user?.level || 0) >= 100 || req.user?.role === 'SystemAdmin';
    const resolved = resolveKnowledgeBaseFilePath(relPath);
    if (!resolved) {
      return res.status(400).json({ error: '無效的檔案路徑' });
    }

    if (!resolved.isCustom && !isSuperAdmin) {
      return res.status(403).json({ error: '僅最高權限管理員可刪除設計庫內建檔案' });
    }

    if (!fs.existsSync(resolved.resolvedPath)) {
      return res.status(404).json({ error: '找不到指定的設計庫檔案' });
    }

    const stat = fs.statSync(resolved.resolvedPath);
    if (!stat.isFile()) {
      return res.status(400).json({ error: '指定路徑不是檔案' });
    }

    fs.unlinkSync(resolved.resolvedPath);

    if (resolved.isCustom && resolved.storedName) {
      const list = readCustomMetadata();
      const updated = list.filter(item => item.storedFileName !== resolved.storedName);
      writeCustomMetadata(updated);
    }

    res.json({ message: '已刪除設計庫檔案' });
  } catch (error) {
    console.error('Failed to delete knowledge base file:', error);
    res.status(500).json({ error: '刪除設計庫檔案失敗' });
  }
});

// GET /api/knowledge-base/file - 下載或線上預覽範例檔案
router.get('/file', async (req, res) => {
  try {
    const relPath = String(req.query.path || '');
    const isDownload = req.query.download !== '0';

    if (!relPath) {
      return res.status(400).json({ error: '缺少檔案路徑參數' });
    }

    const resolved = resolveKnowledgeBaseFilePath(relPath);
    if (!resolved || !fs.existsSync(resolved.resolvedPath)) {
      return res.status(404).json({ error: '找不到指定的範例檔案' });
    }

    const resolvedPath = resolved.resolvedPath;
    let downloadDisplayName = path.basename(resolvedPath);
    if (resolved.isCustom && resolved.storedName) {
      const meta = readCustomMetadata().find(m => m.storedFileName === resolved.storedName);
      downloadDisplayName = meta ? meta.originalName : resolved.storedName;
    }

    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
      return res.status(400).json({ error: '指定路徑不是檔案' });
    }

    const typeInfo = getFileTypeInfo(downloadDisplayName);
    const encodedName = encodeURIComponent(downloadDisplayName);

    res.setHeader('Content-Type', typeInfo.mime);
    res.setHeader('Content-Length', stat.size);
    if (isDownload) {
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedName}`);
    } else {
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodedName}`);
    }

    const stream = fs.createReadStream(resolvedPath);
    stream.pipe(res);
  } catch (error) {
    console.error('Failed to serve knowledge base file:', error);
    res.status(500).json({ error: '下載範例檔案失敗' });
  }
});

export default router;
