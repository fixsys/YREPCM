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
const TEMPLATE_OVERRIDES_FILE = path.join(CUSTOM_UPLOAD_DIR, 'template-overrides.json');
const FILE_OVERRIDES_FILE = path.join(CUSTOM_UPLOAD_DIR, 'file-overrides.json');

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
  version?: string;
  capacityKw?: string;
  structureType?: string;
  summary: string;
  scene3DPreset?: string;
  isBuiltIn: boolean;
  hasOverride?: boolean;
  createdAt: string;
  updatedAt?: string;
}

interface CustomUploadedEntry {
  id: string;
  originalName: string;
  storedFileName: string;
  categoryId: IndependentCategoryId;
  parentProductId?: IndependentCategoryId;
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
    shortName: '澎湖嵵裡國小',
    capacityKw: '156.75 kWp',
    structureType: '22m 雙柱無中柱 / 雙坡 6° / 簷高 7.0m',
    summary: '單座標準籃球場全套母版：依 0.設計規範 ~ 5.其他補充資料 六大階段完整歸檔（含285片模配、連續地梁簽證、Tekla拆料、機電送審與預算母版）。',
    scene3DPreset: 'sport_shili_156kw',
    isBuiltIn: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'tpl_sport_zhongxiao',
    categoryId: 'sport_court',
    name: 'Y26P009017-永康忠孝公園風雨球場（151.725kWp・Blender 1:1 含8步驟施工SOP動畫）',
    shortName: '永康忠孝公園',
    capacityKw: '151.725 kWp',
    structureType: '7榀門架 18.8m×30.0m / SC RH300 / SG RH400 / UV-C膝撐 / 苔綠760浪板+90cm安全欄杆',
    summary: '臺南市永康區忠孝運動公園風雨球場（備案編號 TNN-110PV1060，255片元晶595W = 151.725kWp，內建依施工計畫V3-1打造之 8 階段 3D 施工動畫 SOP、結構計算書與施工計畫書）。',
    scene3DPreset: 'sport_zhongxiao_glb',
    isBuiltIn: true,
    createdAt: '2026-12-03T00:00:00.000Z',
  },
  {
    id: 'tpl_gm_houli',
    categoryId: 'ground_mount',
    name: '台中后里牛稠坑 2,015.475kWp（山坡地A~D單雙柱・22.8kV升壓母版）',
    shortName: '台中后里牛稠坑',
    capacityKw: '2,015.475 kWp',
    structureType: 'A/B順坡單柱 + C/D階梯雙柱 / 468柱(272加高墩)',
    summary: '山坡地大型特高壓母版：依 0.設計規範 ~ 5.其他補充資料 完整歸檔（含模配、272座二次加高簽證、ABCD拆料、22.8kV升壓開關站機電圖與水保BOM補充資料）。',
    scene3DPreset: 'gm_houli_2015kw',
    isBuiltIn: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'tpl_gm_houliao',
    categoryId: 'ground_mount',
    name: '澎湖後寮國小停車場 33.00kWp（雙區單斜6°地面車棚・Blender 1:1 簽證圖模型）',
    shortName: '澎湖後寮國小',
    capacityKw: '33.00 kWp',
    structureType: 'RH200×100單斜6°車棚 (A棚3.6m跨26片 + B棚4.0m跨34片) + 18座1000×1000 RC基腳',
    summary: '澎湖縣後寮國民小學停車場地面型光電工程（同昱 GTEC-550G9B6C 550Wp × 60片 = 33.00kWp，含 Blender 5.3 1:1 簽證圖 BIM 模型與結構技師簽證設計圖）。',
    scene3DPreset: 'gm_houliao_33kw_glb',
    isBuiltIn: true,
    createdAt: '2026-12-02T00:00:00.000Z',
  },
  {
    id: 'tpl_1796027911657_6947',
    categoryId: 'roof_canopy',
    name: '台南保時捷中心 406.35kWp（W型雙山形5°浪板棚架＋雙屋突母版）',
    shortName: '台南保時捷',
    capacityKw: '406.35 kWp',
    structureType: 'W型雙山形5°浪板棚架(RH200/RH250) + R1F/R2F雙屋突 + SUS304護籠梯A/B',
    summary: '台南保時捷中心太陽光電系統工程（945片 430Wp / 406.35kWp：含 0.設計規範、1.收方與模配、2.簽證圖、3.護籠爬梯拆料圖）',
    scene3DPreset: 'rc_porsche_406kw',
    isBuiltIn: true,
    createdAt: '2026-11-30T08:38:31.657Z',
  },
  {
    id: 'tpl_rf_xinshi',
    categoryId: 'roof_flush',
    name: '台南新市三廠 496.78kWp（四棟廠房斜屋頂平鋪・11m轉折爬梯母版）',
    shortName: '台南新市三廠',
    capacityKw: '496.78 kWp',
    structureType: 'C75平鋪軌 + h/L腳座 / 11m高空轉折爬梯平台',
    summary: '500kW臨界免衝擊分析廠房母版：依 0.設計規範 ~ 5.其他補充資料 完整歸檔（含A~D四棟842片模配、腳座放樣簽證、70頁爬梯轉折平台拆料、跨棟機電與BOM補充資料）。',
    scene3DPreset: 'rf_xinshi_496kw',
    isBuiltIn: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'tpl_agri_greenhouse',
    categoryId: 'agri_solar',
    name: '高雄內門永吉段農棚 434.00kWp（遮蔽率38.6% 標準母版）',
    shortName: '高雄內門永吉段',
    capacityKw: '434.00 kWp (遮蔽率38.6%)',
    structureType: '三棟連跨雙坡溫室 4,896m² · 182主柱 RH200×100 + C150檁胴 + 700片晶科620W',
    summary: '農電共生 Blender 1:1 簽證圖標準母版（高雄市內門區永吉段 597、598 地號）：A區160片 + B區240片 + C區300片 = 700片 (434.00 kWp)，遮蔽率 38.6% ≤ 40%，支援 0~5 六大階段圖說歸檔。',
    scene3DPreset: 'agri_neimen_434kw_glb',
    isBuiltIn: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'tpl_fish_out_pond',
    categoryId: 'fish_outdoor',
    name: '戶外魚塭大跨距抗風重防蝕棚架（遮蔽率≤40% 標準母版）',
    shortName: '戶外魚塭棚架',
    capacityKw: '≤40% 遮蔽率',
    structureType: '滴水 ≥4.5m / HDG ≥100μm 重防蝕基樁棚架',
    summary: '魚電共生（室外型）標準母版：內建漁業容許遮蔽率與沿海 C 地況重防蝕設計規範，支援依 0~5 六大階段擴充上傳圖說。',
    isBuiltIn: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'tpl_fish_in_gable',
    categoryId: 'fish_indoor',
    name: '雙斜山形室內白蝦／育苗溫室養殖棚（標準母版）',
    shortName: '室內白蝦溫室棚',
    capacityKw: '室內設施型',
    structureType: '雙斜山形鋼構 + 耐鹽害烤漆浪板與採光通風器',
    summary: '魚電共生（室內型）標準母版：內建室內養殖高濕防蝕、採光通風與配電隔離設計規範，支援依 0~5 六大階段擴充上傳圖說。',
    isBuiltIn: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

// 隨 Git 倉庫同步之預設上傳檔案索引（當實體檔案存在時自動併入，避免部署端 metadata.json 衝突或遺失）
const SEEDED_CUSTOM_METADATA: CustomUploadedEntry[] = [
  {
    id: 'custom_sport_shili_lego_manual',
    originalName: '澎湖嵵裡國小風雨球場_樂高式土木鋼構組裝施工說明書.pdf',
    storedFileName: 'sport-shili-lego-assembly-manual.pdf',
    categoryId: 'sport_court',
    templateId: 'tpl_sport_shili',
    templateName: '嵵裡國小 156.75kWp（22m無中柱雙坡）',
    folderKey: '0.設計規範',
    subFolder: '',
    note: '元融科技品牌色全套 8 頁詳盡版土木與鋼構 DIY 組裝說明書（P.1 12大類零件圖鑑＋P.2 非等距柱網與1,114顆螺栓總表＋P.3~P.7 開挖溝槽/100mm PC/雙層鋼筋籠/800×700 RC連續地梁至285片光電全18步狀態同步組裝圖＋P.8 六大節點微距詳圖與品管簽認表）',
    sizeBytes: 9949398,
    uploadedAt: '2026-12-04T00:20:00.000Z',
  },
  {
    id: 'custom_sport_zhongxiao_plan_v3_1',
    originalName: '115.11.27-永康忠孝公園-風雨球場-施工計畫V3-1.pdf',
    storedFileName: 'sport-zhongxiao-construction-plan-v3-1.pdf',
    categoryId: 'sport_court',
    templateId: 'tpl_sport_zhongxiao',
    templateName: 'Y26P009017-永康忠孝公園風雨球場',
    folderKey: '5.其他補充資料',
    subFolder: '',
    note: '臺南市永康區忠孝公園風雨球場施工計畫書 V3-1（全套45頁：假設工程1.8m全阻隔圍籬/25T吊車、圖10工程進度表、圖11 F1基礎綁筋、圖12 255片595W模配、苔綠760浪板與圖17 90cm安全欄杆）',
    sizeBytes: 7233195,
    uploadedAt: '2026-12-03T20:08:00.000Z',
  },
  {
    id: 'custom_sport_zhongxiao_calc',
    originalName: 'S260926_永康-忠孝公園-風雨球場結構計算書.pdf',
    storedFileName: 'sport-zhongxiao-structural-calc.pdf',
    categoryId: 'sport_court',
    templateId: 'tpl_sport_zhongxiao',
    templateName: 'Y26P009017-永康忠孝公園風雨球場',
    folderKey: '2.簽證圖',
    subFolder: '',
    note: '臺南市永康區忠孝運動公園太陽能光電風雨球場結構計算書（全套35頁，TNN-110PV1060：SC RH300×300 / SG RH400×200 / UV-C150×75膝撐 / E1 / CP / CC125@1m / PL16+8-M20剛接 / 2×2m基腳與5,400Pa壓塊檢核）',
    sizeBytes: 2305378,
    uploadedAt: '2026-12-03T19:56:00.000Z',
  },
  {
    id: 'custom_agri_neimen_structural_v01',
    originalName: '260132.V01.結構簽證.pdf',
    storedFileName: 'agri-neimen-structural-v01.pdf',
    categoryId: 'agri_solar',
    templateId: 'tpl_agri_greenhouse',
    templateName: '高雄內門永吉段農棚 434kWp（標準母版）',
    folderKey: '2.簽證圖',
    subFolder: '',
    note: '高雄市內門區永吉段 597、598 地號農棚結構技師簽證圖全套 15 頁（A/B/C 三棟連跨溫室 4,896m²、700片晶科620W = 434.00kWp、遮蔽率38.6%≤40%、182主柱RH200×100、C150檁胴斜撐與PL15+6-M16柱腳接合詳圖）',
    sizeBytes: 1036109,
    uploadedAt: '2026-12-02T14:03:00.000Z',
  },
  {
    id: 'custom_gm_houli_structural_full50',
    originalName: '台中后里牛稠坑-簽證圖.pdf',
    storedFileName: 'gm-houli-structural-full50.pdf',
    categoryId: 'ground_mount',
    templateId: 'tpl_gm_houli',
    templateName: '后里牛稠坑 2,015kWp（山坡地單雙柱）',
    folderKey: '2.簽證圖',
    subFolder: '',
    note: '台中后里牛稠坑段 115-104 地號結構技師簽證設計圖全套 50 頁（M-00~M-38 含 ABCD 四區 468 柱、5,235 片模配、C~H 二次植筋加高柱墩、2150kVA 變電站、MOF 錶箱站與 18×5m 設備掛箱骨架）',
    sizeBytes: 20777177,
    uploadedAt: '2026-12-02T08:22:00.000Z',
  },
  {
    id: 'custom_gm_houliao_structural_0903',
    originalName: '後寮國小地面型-簽證圖0903.pdf',
    storedFileName: 'gm-houliao-structural-0903.pdf',
    categoryId: 'ground_mount',
    templateId: 'tpl_gm_houliao',
    templateName: '澎湖後寮國小 33kWp（停車場地面型）',
    folderKey: '2.簽證圖',
    subFolder: '',
    note: '澎湖後寮國小停車場地面型結構技師簽證圖（全套7頁：停車棚A 26片 + B 34片 = 60片 33kWp、RH200×100鋼構、C150鎂鋁鋅桁條與1000×1000×600基腳配筋）',
    sizeBytes: 2078425,
    uploadedAt: '2026-12-02T07:25:00.000Z',
  },
  {
    id: 'spec_roof_canopy_porsche',
    originalName: '00_屋頂棚架型標準設計規範與檢核表.md',
    storedFileName: 'spec-roof-canopy-porsche.md',
    categoryId: 'roof_canopy',
    templateId: 'tpl_1796027911657_6947',
    templateName: '台南保時捷',
    folderKey: '0.設計規範',
    subFolder: '',
    note: '台南保時捷中心 406.35kWp 免雜照雙山形 5° 棚架、梁柱對位防水墩與雙屋突標準設計規範',
    sizeBytes: 2450,
    uploadedAt: '2026-12-01T13:55:00.000Z',
  },
  {
    id: 'custom_1796028199790_11720',
    originalName: '1140225保時捷-模組配置圖v3.pdf',
    storedFileName: '1796028199779-22548639.pdf',
    categoryId: 'roof_canopy',
    templateId: 'tpl_1796027911657_6947',
    templateName: '台南保時捷',
    folderKey: '1.收方與模配',
    subFolder: '',
    note: '945片 430Wp 模組配置圖（主屋頂826片 + R1F/R2F雙屋突119片）',
    sizeBytes: 414131,
    uploadedAt: '2026-11-30T08:43:19.790Z',
  },
  {
    id: 'custom_1796028271068_934343',
    originalName: '1140410 保時捷中心-太陽光電系統工程-簽證圖.pdf',
    storedFileName: '1796028271047-47695532.pdf',
    categoryId: 'roof_canopy',
    templateId: 'tpl_1796027911657_6947',
    templateName: '台南保時捷',
    folderKey: '2.簽證圖',
    subFolder: '',
    note: '結構技師簽證設計圖（全套14頁：柱位軸網、W型雙山形剖面、屋突撐高架與柱腳詳圖）',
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
    folderKey: '2.簽證圖',
    subFolder: '',
    note: 'AutoCAD 結構配置與簽證原圖檔',
    sizeBytes: 53037701,
    uploadedAt: '2026-11-30T08:44:31.068Z',
  },
  {
    id: 'custom_1796028388809_520060',
    originalName: '1140425 保時捷 護籠爬梯位置圖 V2.1.pdf',
    storedFileName: '1796028388793-575398333.pdf',
    categoryId: 'roof_canopy',
    templateId: 'tpl_1796027911657_6947',
    templateName: '台南保時捷',
    folderKey: '3.拆料圖',
    subFolder: '',
    note: 'SUS304 護籠爬梯 A & B 位置與加工組裝詳圖（8頁）',
    sizeBytes: 659031,
    uploadedAt: '2026-11-30T08:46:28.809Z',
  },
  {
    id: 'spec_agri_solar_std',
    originalName: '00_農電共生標準設計規範與檢核表.md',
    storedFileName: 'spec-agri-solar.md',
    categoryId: 'agri_solar',
    templateId: 'tpl_agri_greenhouse',
    templateName: '透光型蔬菜溫網室（標準母版）',
    folderKey: '0.設計規範',
    subFolder: '',
    note: '農業容許遮蔽率 ≤40%、挑高 ≥4.0m 耕作淨空與溫網室介面標準規範',
    sizeBytes: 1650,
    uploadedAt: '2026-12-01T13:55:00.000Z',
  },
  {
    id: 'spec_fish_outdoor_std',
    originalName: '00_魚電共生室外型標準設計規範與檢核表.md',
    storedFileName: 'spec-fish-outdoor.md',
    categoryId: 'fish_outdoor',
    templateId: 'tpl_fish_out_pond',
    templateName: '戶外魚塭抗風棚架（標準母版）',
    folderKey: '0.設計規範',
    subFolder: '',
    note: '漁業容許遮蔽率 ≤40%、沿海重防蝕 HDG ≥100μm 與池岸清淤動線標準規範',
    sizeBytes: 1750,
    uploadedAt: '2026-12-01T13:55:00.000Z',
  },
  {
    id: 'spec_fish_indoor_std',
    originalName: '00_魚電共生室內型標準設計規範與檢核表.md',
    storedFileName: 'spec-fish-indoor.md',
    categoryId: 'fish_indoor',
    templateId: 'tpl_fish_in_gable',
    templateName: '雙斜山形室內白蝦溫室棚（標準母版）',
    folderKey: '0.設計規範',
    subFolder: '',
    note: '雙斜山形室內養殖棚、耐鹽害浪板採光通風與養殖供電隔離標準規範',
    sizeBytes: 1850,
    uploadedAt: '2026-12-01T13:55:00.000Z',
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

type TemplateOverrideMap = Record<
  string,
  Partial<Pick<KnowledgeTemplatePack, 'name' | 'shortName' | 'version' | 'capacityKw' | 'structureType' | 'summary' | 'scene3DPreset' | 'updatedAt'>>
>;

type FileOverrideMap = Record<
  string,
  { note?: string; folderKey?: string; subFolder?: string; templateId?: string; templateName?: string; updatedAt?: string }
>;

const readJsonRecord = <T extends Record<string, any>>(filePath: string): T => {
  try {
    if (!fs.existsSync(filePath)) return {} as T;
    const raw = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as T) : ({} as T);
  } catch {
    return {} as T;
  }
};

const writeJsonRecord = (filePath: string, data: Record<string, any>) => {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
};

const readTemplateOverrides = (): TemplateOverrideMap => readJsonRecord<TemplateOverrideMap>(TEMPLATE_OVERRIDES_FILE);
const writeTemplateOverrides = (data: TemplateOverrideMap) => writeJsonRecord(TEMPLATE_OVERRIDES_FILE, data);
const readFileOverrides = (): FileOverrideMap => readJsonRecord<FileOverrideMap>(FILE_OVERRIDES_FILE);
const writeFileOverrides = (data: FileOverrideMap) => writeJsonRecord(FILE_OVERRIDES_FILE, data);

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
  limits: { fileSize: 500 * 1024 * 1024 },
});

const STAGE_DESCRIPTIONS: Record<
  string,
  { title: string; subtitle: string; badge: string; order: number; checkPoint: string }
> = {
  '0.設計規範': {
    title: '0. 設計規範（標準設計準則與審圖檢核表）',
    subtitle: '各產品標準設計規範與檢核表 (.md/.pdf)、法規高度與遮蔽率標準、結構風壓耐震與重防蝕鍍鋅規範書',
    badge: '0. 設計規範',
    order: 0,
    checkPoint: '開案設計前先行核對法規退縮、免雜照高度（≤4.5m）、農漁業容許遮蔽率（≤40%）、防蝕等級與安全母索/爬梯規範。',
  },
  '1.收方與模配': {
    title: '1. 收方與模配（現場收方套圖、模組配置圖與排佈模型）',
    subtitle: '現場收方及柱位套圖 (.dwg/.pdf)、模組配置圖 (.dwg/.pdf)、航拍底圖 (.png) 與 SketchUp 排佈模型 (.skp)',
    badge: '1. 收方與模配',
    order: 1,
    checkPoint: '套疊地籍圖與收方邊界、確認指北針方位、周邊遮陰退縮、模組排佈片數、留設檢修步道與安全爬梯登頂位置。',
  },
  '2.簽證圖': {
    title: '2. 簽證圖（業主簽確圖、結構技師簽證圖與結構計算書）',
    subtitle: '業主/校方簽確圖 (.pdf)、結構技師簽證設計圖 (.dwg/.pdf)、結構計算書定稿 (.pdf) 與基礎二次加高補強圖說',
    badge: '2. 簽證圖',
    order: 2,
    checkPoint: '先出「簽確圖」供業主確認跨距與高程；再由結構技師出具結構計算書、免雜照簽證表與柱腳/基礎補強簽證圖。',
  },
  '3.拆料圖': {
    title: '3. 拆料圖（Tekla 鋼構拆料、加工製造圖、爬梯平台與支架分料單）',
    subtitle: '鋼構拆料總圖 (.dwg)、一次/二次/板加工製造圖 (.pdf)、結構組裝圖、高空爬梯轉折平台/護籠爬梯圖與鋁支架分料單',
    badge: '3. 拆料圖',
    order: 3,
    checkPoint: '一次加工圖標示型鋼單件切鑽；板加工圖標示連接板；二次加工圖標示組焊與螺栓清單；確認浪板 h/L 腳座與鋁軌分料。',
  },
  '4.機電相關圖': {
    title: '4. 機電相關圖（台電送審/審訖圖、機電施工圖、單線串併與盤體圖說）',
    subtitle: '台電送審圖與審訖圖 (.dwg/.pdf)、機電施工圖、串併及線槽填充率檢討表 (.xlsx)、電力計算書、高低壓埋管與 CT/AC/DC/MOF 盤體圖',
    badge: '4. 機電相關圖',
    order: 4,
    checkPoint: '檢核遮陰短串獨立 MPPT、DC/AC 線槽填充率 (<20%)、跨棟/跨路保護管槽，以及低壓附 CT 表箱或 22.8kV 升壓/開關站配置。',
  },
  '5.其他補充資料': {
    title: '5. 其他補充資料（工程預算書、請購 BOM 清單、水保測量、合約與竣工參考）',
    subtitle: '參數化工程預算書 (.xlsx)、通用請購單與 BOM 材料清單 (.xlsx/.pdf)、水保計畫與 RTK 座標表、模組 VPC 證書、合約與竣工掛錶紀錄',
    badge: '5. 其他補充資料',
    order: 5,
    checkPoint: '核對預算書計價公式、型鋼/鋼筋/機電總材料 BOM 表、水保滯洪與 RTK 高程收測紀錄及竣工歸檔必備文件。',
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
      return { ext: 'MD', category: '設計規範文件', previewable: true, mime: 'text/plain; charset=utf-8' };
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
  parentProductId?: IndependentCategoryId;
  templateId?: string;
  templateName?: string;
  isCustomUpload?: boolean;
  note?: string;
}

// 將新舊資料夾名稱或舊版上傳紀錄的 folderKey 統一正規化至新版「0.設計規範 ~ 5.其他補充資料」六大階段
const normalizeStageFolderKey = (folderNameOrKey: string, fileName = ''): string => {
  const key = (folderNameOrKey || '').trim();
  if (STAGE_DESCRIPTIONS[key]) return key;

  const fn = fileName.toLowerCase();
  if (key.startsWith('0.') || fn.includes('設計規範') || fn.includes('施工規範書') || fn.startsWith('00_')) {
    return '0.設計規範';
  }
  if (key === '1.收方與模配' || key === '1.模配圖' || key === '7.收方圖') return '1.收方與模配';
  if (key === '1.預算書及模配圖') {
    return fn.includes('預算書') || fn.includes('規格書') ? '5.其他補充資料' : '1.收方與模配';
  }
  if (key === '4.結構簽證圖' || key.startsWith('4.結構簽證') || key === '2.簽證圖') return '2.簽證圖';
  if (key.startsWith('5.拆料圖') || key === '3.拆料圖') return '3.拆料圖';
  if (key.startsWith('3.台電送審') || key === '4.機電相關圖') return '4.機電相關圖';
  if (
    key.startsWith('2.客戶資料') ||
    key.startsWith('2.水保') ||
    key.startsWith('6.') ||
    key.startsWith('7.') ||
    key === '5.其他補充資料'
  ) {
    if (fn.includes('簽證') || fn.includes('結構計算書')) return '2.簽證圖';
    if (fn.includes('台電審訖') || fn.includes('電力系統計算書') || fn.includes('電錶箱') || fn.includes('監控箱')) {
      return '4.機電相關圖';
    }
    if (fn.includes('收方')) return '1.收方與模配';
    return '5.其他補充資料';
  }

  if (key.startsWith('1.')) return '1.收方與模配';
  if (key.startsWith('2.')) return '2.簽證圖';
  if (key.startsWith('3.')) return '3.拆料圖';
  if (key.startsWith('4.')) return '4.機電相關圖';
  if (key.startsWith('5.')) return '5.其他補充資料';
  return '5.其他補充資料';
};

const scanFilesRecursive = (
  rootBasePath: string,
  relPrefix: string,
  dirPath: string,
  folderKey: string,
  categoryId: IndependentCategoryId,
  baseRel = '',
  templateId?: string,
  templateName?: string,
  parentProductId?: IndependentCategoryId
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
          templateName,
          parentProductId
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
        parentProductId: isDiscipline ? parentProductId : undefined,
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
    const fullDir = path.join(templateRootPath, entry.name);

    // 若模板根目錄直接放有 00_*.md 設計規範檔，亦自動歸入 0.設計規範
    if (entry.isFile()) {
      if (entry.name.endsWith('.md') || entry.name.includes('設計規範')) {
        const stat = fs.statSync(fullDir);
        const typeInfo = getFileTypeInfo(entry.name);
        const rawRel = path.relative(templateRootPath, fullDir).replace(/\\/g, '/');
        const relWithPrefix = relPrefix ? `${relPrefix}:${rawRel}` : rawRel;
        folders.find(f => f.key === '0.設計規範')?.files.push({
          id: Buffer.from(relWithPrefix, 'utf8').toString('base64url'),
          name: entry.name,
          relativePath: relWithPrefix,
          folderKey: '0.設計規範',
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
      continue;
    }

    if (!entry.isDirectory()) continue;
    const folderName = entry.name;
    if (folderName.startsWith('8.')) continue;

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
            ...scanFilesRecursive(
              templateRootPath,
              relPrefix,
              discDir,
              '知識庫',
              dm.catId,
              '',
              undefined,
              undefined,
              categoryId
            )
          );
        }
      }
      continue;
    }

    const mappedKey = normalizeStageFolderKey(folderName);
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

// 彙整知識庫完整快照（供 GET / 與 GET /export-zip 共用）
const buildKnowledgeBaseSnapshot = () => {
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
  const tplOverrides = readTemplateOverrides();
  const fileOverrides = readFileOverrides();
  const allTemplates: KnowledgeTemplatePack[] = [...BUILTIN_TEMPLATES, ...customTemplates].map(t => {
    const ov = tplOverrides[t.id];
    if (!ov) return { ...t, version: t.version || 'v1.0' };
    return {
      ...t,
      ...ov,
      version: ov.version || t.version || 'v1.0',
      hasOverride: t.isBuiltIn ? true : undefined,
    };
  });

  // 1. 載入內建三大實體磁碟產品母版套組 (1.風雨球場-嵵裡國小[0] / 2.地面型-后里牛稠坑[1] / 4.屋頂平舖型-新市三廠[3])
  const sportTpl = allTemplates.find(t => t.id === 'tpl_sport_shili')!;
  const gmTpl = allTemplates.find(t => t.id === 'tpl_gm_houli')!;
  const rfTpl = allTemplates.find(t => t.id === 'tpl_rf_xinshi')!;

  loadTemplateDirectoryIntoFolders(
    SPORT_SHILI_ROOT,
    '',
    'sport_court',
    sportTpl,
    folders,
    builtInDisciplineFiles
  );
  loadTemplateDirectoryIntoFolders(
    GROUND_MOUNT_HOULI_ROOT,
    'ground_mount',
    'ground_mount',
    gmTpl,
    folders,
    builtInDisciplineFiles
  );
  loadTemplateDirectoryIntoFolders(
    ROOF_FLUSH_XINSHI_ROOT,
    'roof_flush',
    'roof_flush',
    rfTpl,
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

    const normalizedFolder = isDiscipline
      ? '知識庫'
      : normalizeStageFolderKey(item.folderKey || '1.收方與模配', item.originalName);

    const kbItem: KnowledgeFileItem = {
      id: item.id,
      name: item.originalName,
      relativePath: `custom:${item.storedFileName}`,
      folderKey: normalizedFolder,
      subFolder: item.subFolder || '',
      sizeBytes: item.sizeBytes,
      updatedAt: item.uploadedAt,
      ext: tInfo.ext,
      typeCategory: tInfo.category,
      previewable: tInfo.previewable,
      categoryId: item.categoryId,
      parentProductId: isDiscipline ? item.parentProductId || 'sport_court' : undefined,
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

  // 4. 套用內建磁碟檔之屬性覆寫（備註、階段資料夾、子資料夾、所屬模板）
  if (Object.keys(fileOverrides).length > 0) {
    const allStageFiles = folders.flatMap(f => f.files);
    folders.forEach(f => (f.files = []));
    for (const fItem of allStageFiles) {
      const ov = fileOverrides[fItem.relativePath];
      if (ov) {
        if (ov.note !== undefined) fItem.note = ov.note;
        if (ov.subFolder !== undefined) fItem.subFolder = ov.subFolder;
        if (ov.folderKey) fItem.folderKey = normalizeStageFolderKey(ov.folderKey, fItem.name);
        if (ov.templateId) {
          fItem.templateId = ov.templateId;
          const mTpl = allTemplates.find(t => t.id === ov.templateId);
          fItem.templateName = mTpl ? mTpl.shortName || mTpl.name : ov.templateName || fItem.templateName;
        }
      }
      const dest = folders.find(fd => fd.key === fItem.folderKey) || folders[folders.length - 1];
      dest?.files.push(fItem);
    }
    for (const dItem of builtInDisciplineFiles) {
      const ov = fileOverrides[dItem.relativePath];
      if (ov && ov.note !== undefined) dItem.note = ov.note;
    }
  }

  folders.sort((a, b) => a.order - b.order);
  const allFiles = [...customDirectFiles, ...builtInDisciplineFiles, ...folders.flatMap(f => f.files)];
  return { templates: allTemplates, folders, allFiles };
};

// GET /api/knowledge-base - 取得設計知識庫結構、所有範例模板套組與獨立分類檔案
router.get('/', authenticateToken, async (_req, res) => {
  try {
    const { templates, folders, allFiles } = buildKnowledgeBaseSnapshot();
    res.json({
      templateName: '元融集團 設計知識庫與 3D 模擬中心',
      totalFiles: allFiles.length,
      templates,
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

// PUT /api/knowledge-base/templates/:id - 編輯母版（同時支援「內建標準母版」與「自訂擴充母版」）
router.put('/templates/:id', authenticateToken, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: '缺少模板 ID' });

    const { name, shortName, version, capacityKw, structureType, summary, scene3DPreset, resetToDefault } =
      req.body || {};

    const customList = readCustomTemplates();
    const customIdx = customList.findIndex(t => t.id === id);

    if (customIdx >= 0) {
      const cur = customList[customIdx];
      const nextName = String(name ?? cur.name).trim();
      if (!nextName) return res.status(400).json({ error: '模板名稱不可為空' });
      const updated: KnowledgeTemplatePack = {
        ...cur,
        name: nextName,
        shortName: String(shortName ?? nextName).trim() || nextName,
        version: String(version ?? cur.version ?? 'v1.0').trim() || 'v1.0',
        capacityKw: capacityKw !== undefined ? String(capacityKw).trim() || undefined : cur.capacityKw,
        structureType:
          structureType !== undefined ? String(structureType).trim() || undefined : cur.structureType,
        summary: summary !== undefined ? String(summary).trim() : cur.summary,
        scene3DPreset:
          scene3DPreset !== undefined ? String(scene3DPreset).trim() || undefined : cur.scene3DPreset,
        updatedAt: new Date().toISOString(),
      };
      customList[customIdx] = updated;
      writeCustomTemplates(customList);
      return res.json({ message: `已更新母版「${updated.shortName}」`, template: updated });
    }

    // 內建標準母版或磁碟自動載入母版：寫入 template-overrides.json 持久化覆寫
    const { templates } = buildKnowledgeBaseSnapshot();
    const existing = templates.find(t => t.id === id);
    if (!existing) {
      return res.status(404).json({ error: '找不到指定的母版套組' });
    }

    const overrides = readTemplateOverrides();
    if (resetToDefault) {
      delete overrides[id];
      writeTemplateOverrides(overrides);
      const refreshed = buildKnowledgeBaseSnapshot().templates.find(t => t.id === id);
      return res.json({ message: '已還原為系統預設母版設定', template: refreshed });
    }

    const nextName = String(name ?? existing.name).trim();
    if (!nextName) return res.status(400).json({ error: '模板名稱不可為空' });

    overrides[id] = {
      name: nextName,
      shortName: String(shortName ?? nextName).trim() || nextName,
      version: String(version ?? existing.version ?? 'v1.0').trim() || 'v1.0',
      capacityKw: capacityKw !== undefined ? String(capacityKw).trim() || undefined : existing.capacityKw,
      structureType:
        structureType !== undefined ? String(structureType).trim() || undefined : existing.structureType,
      summary: summary !== undefined ? String(summary).trim() : existing.summary,
      scene3DPreset:
        scene3DPreset !== undefined ? String(scene3DPreset).trim() || undefined : existing.scene3DPreset,
      updatedAt: new Date().toISOString(),
    };
    writeTemplateOverrides(overrides);

    const refreshed = buildKnowledgeBaseSnapshot().templates.find(t => t.id === id);
    res.json({ message: `已儲存母版「${overrides[id].shortName}」設定`, template: refreshed });
  } catch (error) {
    console.error('Failed to update template pack:', error);
    res.status(500).json({ error: '更新母版設定失敗' });
  }
});

// PUT /api/knowledge-base/file-meta - 編輯單一圖檔的備註、所屬階段資料夾、子資料夾或所屬母版（免刪檔重傳）
router.put('/file-meta', authenticateToken, async (req, res) => {
  try {
    const { id, relativePath, note, folderKey, subFolder, templateId } = req.body || {};
    if (!id && !relativePath) {
      return res.status(400).json({ error: '缺少檔案識別參數' });
    }

    const { templates } = buildKnowledgeBaseSnapshot();
    const matchedTpl = templateId ? templates.find(t => t.id === templateId) : undefined;

    // 1. 自訂上傳檔：直接更新 metadata.json
    const metaList = readCustomMetadata();
    const metaIdx = metaList.findIndex(
      m => (id && m.id === id) || (relativePath && `custom:${m.storedFileName}` === relativePath)
    );
    if (metaIdx >= 0) {
      const cur = metaList[metaIdx];
      const isDisc = cur.categoryId === 'CIVIL' || cur.categoryId === 'STEEL' || cur.categoryId === 'MEP';
      metaList[metaIdx] = {
        ...cur,
        note: note !== undefined ? String(note).trim() : cur.note,
        folderKey: !isDisc && folderKey ? normalizeStageFolderKey(String(folderKey), cur.originalName) : cur.folderKey,
        subFolder: !isDisc && subFolder !== undefined ? String(subFolder).trim() : cur.subFolder,
        templateId: !isDisc && templateId ? String(templateId) : cur.templateId,
        templateName: !isDisc && matchedTpl ? matchedTpl.shortName || matchedTpl.name : cur.templateName,
      };
      writeCustomMetadata(metaList);
      return res.json({ message: '已更新檔案屬性', entry: metaList[metaIdx] });
    }

    // 2. 內建磁碟檔：寫入 file-overrides.json
    const relKey = String(relativePath || '').trim();
    if (!relKey) return res.status(404).json({ error: '找不到指定檔案' });

    const overrides = readFileOverrides();
    const prev = overrides[relKey] || {};
    overrides[relKey] = {
      ...prev,
      ...(note !== undefined ? { note: String(note).trim() } : {}),
      ...(folderKey ? { folderKey: normalizeStageFolderKey(String(folderKey)) } : {}),
      ...(subFolder !== undefined ? { subFolder: String(subFolder).trim() } : {}),
      ...(templateId
        ? {
            templateId: String(templateId),
            templateName: matchedTpl ? matchedTpl.shortName || matchedTpl.name : prev.templateName,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    writeFileOverrides(overrides);
    res.json({ message: '已更新母版檔案屬性', override: overrides[relKey] });
  } catch (error) {
    console.error('Failed to update file metadata:', error);
    res.status(500).json({ error: '更新檔案屬性失敗' });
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
    const parentProductId = isDiscipline
      ? ((String(req.body.parentProductId || 'sport_court').trim() as IndependentCategoryId) || 'sport_court')
      : undefined;
    const folderKey = isDiscipline ? '知識庫' : normalizeStageFolderKey(req.body.folderKey || '1.收方與模配');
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
        parentProductId,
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

const CATEGORY_DISPLAY_LABELS: Record<string, string> = {
  sport_court: '1.風雨球場',
  ground_mount: '2.地面型',
  roof_canopy: '3.屋頂棚架型',
  roof_flush: '4.屋頂平舖型',
  agri_solar: '5.農電共生',
  fish_outdoor: '6-1.魚電共生(室外型)',
  fish_indoor: '6-2.魚電共生(室內型)',
};

// GET /api/knowledge-base/template-zip - 下載內含「0.設計規範 ~ 5.其他補充資料」標準空資料夾結構之範例模板.zip
router.get('/template-zip', async (req, res) => {
  try {
    const JSZip = require('jszip');
    const cat = String(req.query.category || '').trim();
    const catLabel = CATEGORY_DISPLAY_LABELS[cat] || '六大太陽能產品';
    const rootFolderName = `範例模板_${catLabel.replace(/[\\/:"*?<>|]/g, '_')}`;

    const zip = new JSZip();
    const root = zip.folder(rootFolderName);

    const stageGuides: Array<{ folder: string; hint: string }> = [
      {
        folder: '0.設計規範',
        hint: '請將【設計規範、法規退縮/免雜照/遮蔽率檢核表、施工規範書 (.md/.pdf/.docx)】放入此資料夾。',
      },
      {
        folder: '1.收方與模配',
        hint: '請將【現場收方套圖、柱位圖、模組配置排佈圖、航拍底圖、SketchUp模型 (.dwg/.pdf/.png/.skp)】放入此資料夾。',
      },
      {
        folder: '2.簽證圖',
        hint: '請將【業主簽確圖、結構技師簽證設計圖、結構計算書、基礎補強圖 (.dwg/.pdf)】放入此資料夾。',
      },
      {
        folder: '3.拆料圖',
        hint: '請將【Tekla拆料總圖、一二次與板加工圖、組裝圖、爬梯平台圖、支架分料單 (.dwg/.pdf)】放入此資料夾。',
      },
      {
        folder: '4.機電相關圖',
        hint: '請將【台電送審/審訖圖、機電施工圖、單線串併與線槽填充檢討表、各類盤體圖 (.dwg/.pdf/.xlsx)】放入此資料夾。',
      },
      {
        folder: '5.其他補充資料',
        hint: '請將【工程預算書、請購單與BOM材料清單、水保RTK測量、模組證書、合約與竣工參考 (.xlsx/.pdf/.docx/.csv)】放入此資料夾。',
      },
    ];

    root.file(
      '_歸檔說明(上傳時系統自動略過本說明檔).txt',
      [
        `【元融集團 — ${catLabel} 標準設計資料夾範例模板】`,
        '',
        '使用步驟：',
        '1. 解壓縮本 ZIP 檔後，請將專案各階段圖說檔案分別放入以下 6 個標準資料夾（支援在內部自建子資料夾）：',
        '   - 0.設計規範',
        '   - 1.收方與模配',
        '   - 2.簽證圖',
        '   - 3.拆料圖',
        '   - 4.機電相關圖',
        '   - 5.其他補充資料',
        '2. 放完檔案後，您可選擇以下任一種方式上傳，系統會「自動辨識資料夾並完成歸檔」：',
        '   方式 A：將整個資料夾重新壓縮為 .zip 後上傳',
        '   方式 B：免重新壓縮，直接於上傳視窗選擇「直接上傳整個資料夾」',
        '',
        '※ 所有以底線「_」開頭的說明檔於上傳時系統皆會自動略過，無須手動刪除。',
      ].join('\r\n')
    );

    for (const sg of stageGuides) {
      const f = root.folder(sg.folder);
      f.file(`_請放【${sg.folder}】相關檔案(系統上傳自動略過).txt`, sg.hint);
    }

    const zipBuffer: Buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const downloadName = encodeURIComponent(`${rootFolderName}.zip`);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', zipBuffer.length);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${downloadName}`);
    res.send(zipBuffer);
  } catch (error) {
    console.error('Failed to generate template zip:', error);
    res.status(500).json({ error: '產生範例模板 ZIP 失敗' });
  }
});

const STANDARD_STAGE_FOLDERS = [
  '0.設計規範',
  '1.收方與模配',
  '2.簽證圖',
  '3.拆料圖',
  '4.機電相關圖',
  '5.其他補充資料',
] as const;

const sanitizeZipSegment = (name: string) =>
  String(name || '未命名')
    .replace(/[\\/:"*?<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

const addDeduplicatedFileToZip = (
  zipFolder: any,
  usedPaths: Set<string>,
  prefixKey: string,
  fileName: string,
  content: Buffer
) => {
  const safeName = sanitizeZipSegment(fileName) || 'file';
  const ext = path.extname(safeName);
  const stem = ext ? safeName.slice(0, -ext.length) : safeName;
  let candidate = safeName;
  let seq = 2;
  while (usedPaths.has(`${prefixKey}/${candidate}`.toLowerCase())) {
    candidate = `${stem}_${seq}${ext}`;
    seq += 1;
  }
  usedPaths.add(`${prefixKey}/${candidate}`.toLowerCase());
  zipFolder.file(candidate, content);
};

// GET /api/knowledge-base/export-zip - 打包下載指定模板（或整個產品分類）內的所有實體圖檔，完整保留 0.設計規範 ~ 5.其他補充資料 結構
router.get('/export-zip', authenticateToken, async (req, res) => {
  try {
    const JSZip = require('jszip');
    const category = String(req.query.category || '').trim() as IndependentCategoryId;
    const templateId = String(req.query.templateId || 'ALL').trim();

    if (!category || !CATEGORY_DISPLAY_LABELS[category]) {
      return res.status(400).json({ error: '缺少或無效的產品分類參數 (category)' });
    }

    const { templates, allFiles } = buildKnowledgeBaseSnapshot();
    const catLabel = CATEGORY_DISPLAY_LABELS[category];
    const catTemplates = templates.filter(t => t.categoryId === category);
    const catProductFiles = allFiles.filter(f => f.categoryId === category);

    const zip = new JSZip();
    const usedPaths = new Set<string>();

    const packSingleTemplate = (
      targetZipFolder: any,
      folderPrefix: string,
      files: KnowledgeFileItem[]
    ) => {
      // 永遠建立完整 0.設計規範 ~ 5.其他補充資料 六個標準資料夾
      const stageFolderMap: Record<string, any> = {};
      for (const stage of STANDARD_STAGE_FOLDERS) {
        stageFolderMap[stage] = targetZipFolder.folder(stage);
      }

      for (const file of files) {
        const resolved = resolveKnowledgeBaseFilePath(file.relativePath);
        if (!resolved || !fs.existsSync(resolved.resolvedPath)) continue;
        let stat: fs.Stats;
        try {
          stat = fs.statSync(resolved.resolvedPath);
        } catch {
          continue;
        }
        if (!stat.isFile()) continue;

        const stageKey = STANDARD_STAGE_FOLDERS.includes(file.folderKey as any)
          ? file.folderKey
          : normalizeStageFolderKey(file.folderKey, file.name);

        let destFolder = stageFolderMap[stageKey] || targetZipFolder.folder(stageKey);
        let pathPrefix = `${folderPrefix}/${stageKey}`;

        if (file.subFolder) {
          const subSegments = file.subFolder
            .split(/[\/\\]+/)
            .map(s => sanitizeZipSegment(s))
            .filter(Boolean);
          for (const seg of subSegments) {
            destFolder = destFolder.folder(seg);
            pathPrefix += `/${seg}`;
          }
        }

        const buf = fs.readFileSync(resolved.resolvedPath);
        addDeduplicatedFileToZip(destFolder, usedPaths, pathPrefix, file.name, buf);
      }
    };

    let zipTitle = '';

    if (templateId && templateId !== 'ALL') {
      const targetTpl = catTemplates.find(t => t.id === templateId);
      if (!targetTpl) {
        return res.status(404).json({ error: '找不到指定的模板套組' });
      }
      const tplFiles = catProductFiles.filter(f => f.templateId === targetTpl.id);
      const rootName = sanitizeZipSegment(`${catLabel}_${targetTpl.shortName || targetTpl.name}`);
      const rootFolder = zip.folder(rootName);
      packSingleTemplate(rootFolder, rootName, tplFiles);
      zipTitle = rootName;
    } else {
      // 打包該產品分類底下全部模板（每套模板各自一層資料夾，內含 0~5 結構）+ 該產品專屬土木/鋼構/機電資料夾
      const rootName = sanitizeZipSegment(`${catLabel}_全模板完整圖說包`);
      const rootFolder = zip.folder(rootName);

      if (catTemplates.length === 0) {
        packSingleTemplate(rootFolder, rootName, catProductFiles);
      } else {
        for (const tpl of catTemplates) {
          const tplName = sanitizeZipSegment(tpl.shortName || tpl.name);
          const tplFolder = rootFolder.folder(tplName);
          const tplFiles = catProductFiles.filter(f => f.templateId === tpl.id);
          packSingleTemplate(tplFolder, `${rootName}/${tplName}`, tplFiles);
        }
      }

      // 若該產品底下有專屬土木/鋼構/機電母版，一併附在「工程專業知識庫(土木_鋼構_機電)」
      const discFiles = allFiles.filter(
        f =>
          (f.categoryId === 'CIVIL' || f.categoryId === 'STEEL' || f.categoryId === 'MEP') &&
          f.parentProductId === category
      );
      if (discFiles.length > 0) {
        const discLabels: Record<string, string> = {
          CIVIL: '01_土木工程',
          STEEL: '02_鋼構工程',
          MEP: '03_機電工程',
        };
        const discRoot = rootFolder.folder('工程專業知識庫(土木_鋼構_機電)');
        for (const df of discFiles) {
          const resolved = resolveKnowledgeBaseFilePath(df.relativePath);
          if (!resolved || !fs.existsSync(resolved.resolvedPath)) continue;
          const subLabel = discLabels[df.categoryId] || df.categoryId;
          const dest = discRoot.folder(subLabel);
          const buf = fs.readFileSync(resolved.resolvedPath);
          addDeduplicatedFileToZip(
            dest,
            usedPaths,
            `${rootName}/工程專業知識庫/${subLabel}`,
            df.name,
            buf
          );
        }
      }

      zipTitle = rootName;
    }

    const zipBuffer: Buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const downloadName = encodeURIComponent(`${zipTitle}.zip`);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', zipBuffer.length);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${downloadName}`);
    res.send(zipBuffer);
  } catch (error) {
    console.error('Failed to export template zip:', error);
    res.status(500).json({ error: '打包下載模板檔案失敗' });
  }
});

// GET /api/knowledge-base/export-inventory-excel - 匯出全設計知識庫「各模板檔案狀態與缺件盤點總表 (.xlsx)」
router.get('/export-inventory-excel', authenticateToken, async (_req, res) => {
  try {
    const ExcelJS = require('exceljs');
    const { templates, allFiles } = buildKnowledgeBaseSnapshot();

    const PRODUCT_ORDER: IndependentCategoryId[] = [
      'sport_court',
      'ground_mount',
      'roof_canopy',
      'roof_flush',
      'agri_solar',
      'fish_outdoor',
      'fish_indoor',
    ];

    const STAGE_MISSING_HINTS: Record<string, string> = {
      '0.設計規範': '設計規範/檢核表',
      '1.收方與模配': '收方柱位/模配圖',
      '2.簽證圖': '結構簽證圖/計算書',
      '3.拆料圖': '鋼構或支架拆料加工圖',
      '4.機電相關圖': '台電送審/機電施工圖',
      '5.其他補充資料': '工程預算書/施工計畫或補充資料',
    };

    const sortedTemplates = [...templates].sort((a, b) => {
      const ia = PRODUCT_ORDER.indexOf(a.categoryId);
      const ib = PRODUCT_ORDER.indexOf(b.categoryId);
      if (ia !== ib) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      return (a.isBuiltIn === b.isBuiltIn ? 0 : a.isBuiltIn ? -1 : 1);
    });

    const wb = new ExcelJS.Workbook();
    wb.creator = '元融集團 YRPM 設計知識庫';
    wb.created = new Date();

    const now = new Date();
    const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const timeLabel = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(
      now.getDate()
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const thinBorder = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };

    const formatBytes = (b: number) => {
      if (!b || b < 1024) return `${b || 0} B`;
      const kb = b / 1024;
      return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(2)} MB`;
    };

    // =========================================================================
    // Sheet 1：1.各模板缺件盤點總覽
    // =========================================================================
    const ws1 = wb.addWorksheet('1.各模板缺件盤點總覽', {
      views: [{ state: 'frozen', xSplit: 3, ySplit: 3 }],
    });

    ws1.mergeCells('A1:P1');
    const titleCell1 = ws1.getCell('A1');
    titleCell1.value = '元融集團 — 設計知識庫「各產品模板檔案狀態與缺件盤點總表」';
    titleCell1.font = { name: 'Microsoft JhengHei', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF195670' } };
    titleCell1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws1.getRow(1).height = 30;

    ws1.mergeCells('A2:P2');
    const subCell1 = ws1.getCell('A2');
    subCell1.value = `匯出時間：${timeLabel} ｜ 總納管模板：${sortedTemplates.length} 套 ｜ 總檔案數：${allFiles.length} 份 ｜ 紅底「❌ 缺件」代表該模板於該階段尚無任何檔案，請優先補齊`;
    subCell1.font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    subCell1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF7F6' } };
    subCell1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws1.getRow(2).height = 22;

    const s1Headers = [
      '序號',
      '產品分類',
      '案場模板名稱',
      '完整母版說明標題',
      '版本',
      '屬性',
      '3D 模型綁定',
      '總檔案數',
      '階段齊備率',
      ...STANDARD_STAGE_FOLDERS,
      '目前缺少階段與建議補齊清單',
    ];

    const headerRow1 = ws1.getRow(3);
    s1Headers.forEach((h, idx) => {
      const c = headerRow1.getCell(idx + 1);
      c.value = h;
      c.font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B88B3' } };
      c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      c.border = thinBorder;
    });
    headerRow1.height = 26;

    const stageReadyTplCounts: Record<string, number> = {};
    STANDARD_STAGE_FOLDERS.forEach(s => (stageReadyTplCounts[s] = 0));

    sortedTemplates.forEach((tpl, idx) => {
      const tplFiles = allFiles.filter(f => f.categoryId === tpl.categoryId && f.templateId === tpl.id);
      const stageCounts: Record<string, number> = {};
      const missingStages: string[] = [];
      let readyStageCount = 0;

      for (const stage of STANDARD_STAGE_FOLDERS) {
        const cnt = tplFiles.filter(f => f.folderKey === stage).length;
        stageCounts[stage] = cnt;
        if (cnt > 0) {
          readyStageCount++;
          stageReadyTplCounts[stage]++;
        } else {
          missingStages.push(`${stage}(${STAGE_MISSING_HINTS[stage]})`);
        }
      }

      const pct = Math.round((readyStageCount / STANDARD_STAGE_FOLDERS.length) * 100);
      const row = ws1.addRow([
        idx + 1,
        CATEGORY_DISPLAY_LABELS[tpl.categoryId] || tpl.categoryId,
        tpl.shortName || tpl.name,
        tpl.name,
        tpl.version || 'v1.0',
        tpl.isBuiltIn ? '標準母版' : '自訂擴充',
        tpl.scene3DPreset ? '✅ 專屬3D模型' : '⚠️ 預設參數3D',
        tplFiles.length,
        `${readyStageCount} / 6 (${pct}%)`,
        ...STANDARD_STAGE_FOLDERS.map(s =>
          stageCounts[s] > 0 ? `✅ 已建 (${stageCounts[s]}檔)` : '❌ 缺件 (0檔)'
        ),
        missingStages.length === 0 ? '🎉 六大階段皆已齊備' : `缺 ${missingStages.length} 階段：${missingStages.join('、')}`,
      ]);
      row.height = 24;

      row.eachCell((cell: any, colNum: number) => {
        cell.font = { name: 'Microsoft JhengHei', size: 9.5, color: { argb: 'FF1E293B' } };
        cell.border = thinBorder;
        cell.alignment = {
          vertical: 'middle',
          horizontal: colNum === 3 || colNum === 4 || colNum === 16 ? 'left' : 'center',
          wrapText: colNum === 4 || colNum === 16,
        };
      });

      row.getCell(3).font = { name: 'Microsoft JhengHei', size: 10, bold: true, color: { argb: 'FF0F172A' } };

      // 齊備率顏色
      const pctCell = row.getCell(9);
      if (readyStageCount === 6) {
        pctCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
        pctCell.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FF166534' } };
      } else if (readyStageCount >= 3) {
        pctCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        pctCell.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FF92400E' } };
      } else {
        pctCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        pctCell.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FFB91C1C' } };
      }

      // 0~5 各階段紅/綠色塊
      STANDARD_STAGE_FOLDERS.forEach((s, sIdx) => {
        const c = row.getCell(10 + sIdx);
        if (stageCounts[s] > 0) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
          c.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FF047857' } };
        } else {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          c.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FFDC2626' } };
        }
      });

      const summaryCell = row.getCell(16);
      if (missingStages.length === 0) {
        summaryCell.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FF15803D' } };
      } else {
        summaryCell.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FFB91C1C' } };
      }
    });

    // 底部統計列
    const totalTplFiles = sortedTemplates.reduce(
      (acc, t) => acc + allFiles.filter(f => f.categoryId === t.categoryId && f.templateId === t.id).length,
      0
    );
    const footerRow1 = ws1.addRow([
      '',
      '全庫合計 / 階段涵蓋率',
      `共 ${sortedTemplates.length} 套模板`,
      '',
      '',
      '',
      '',
      totalTplFiles,
      '',
      ...STANDARD_STAGE_FOLDERS.map(
        s => `已建 ${stageReadyTplCounts[s]}/${sortedTemplates.length} 套`
      ),
      `尚有缺件模板：${
        sortedTemplates.filter(t => {
          const fsList = allFiles.filter(f => f.categoryId === t.categoryId && f.templateId === t.id);
          return STANDARD_STAGE_FOLDERS.some(s => !fsList.some(f => f.folderKey === s));
        }).length
      } 套`,
    ]);
    footerRow1.height = 24;
    footerRow1.eachCell((c: any) => {
      c.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FF195670' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      c.border = thinBorder;
      c.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    ws1.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: 3 + sortedTemplates.length, column: 16 },
    };

    ws1.columns = [
      { width: 7 },
      { width: 20 },
      { width: 18 },
      { width: 38 },
      { width: 8 },
      { width: 11 },
      { width: 15 },
      { width: 11 },
      { width: 15 },
      { width: 15 },
      { width: 15 },
      { width: 15 },
      { width: 15 },
      { width: 15 },
      { width: 16 },
      { width: 54 },
    ];

    // =========================================================================
    // Sheet 2：2.核心必備圖說細項檢核（防呆抓出缺 DWG / 缺計算書 / 缺模配等細項）
    // =========================================================================
    const CORE_CHECKS: Array<{
      label: string;
      match: (files: KnowledgeFileItem[]) => KnowledgeFileItem | undefined;
    }> = [
      {
        label: '0-1 設計規範/說明書',
        match: fsList =>
          fsList.find(f => f.folderKey === '0.設計規範' || /規範|說明書|檢核/.test(f.name)),
      },
      {
        label: '1-1 收方/柱位/地形圖',
        match: fsList => fsList.find(f => /收方|柱位|地形|現況/.test(f.name)),
      },
      {
        label: '1-2 模組配置排佈圖',
        match: fsList => fsList.find(f => /模配|模組配置|排佈/.test(f.name)),
      },
      {
        label: '2-1 結構技師簽證圖',
        match: fsList => fsList.find(f => /簽證/.test(f.name)),
      },
      {
        label: '2-2 結構計算書',
        match: fsList => fsList.find(f => /結構計算|計算書/.test(f.name)),
      },
      {
        label: '3-1 鋼構/支架拆料加工圖',
        match: fsList =>
          fsList.find(f => f.folderKey === '3.拆料圖' || /拆料|加工|安裝|爬梯|支架/.test(f.name)),
      },
      {
        label: '4-1 台電送審/審訖/單線圖',
        match: fsList => fsList.find(f => /台電|送審|審訖|單線/.test(f.name)),
      },
      {
        label: '4-2 機電施工/線槽/盤體圖',
        match: fsList =>
          fsList.find(f => /機電|施工圖|串併|線槽|電錶|變電/.test(f.name)),
      },
      {
        label: '5-1 工程預算書/BOM(.xlsx)',
        match: fsList =>
          fsList.find(
            f =>
              (f.ext === 'XLSX' || f.ext === 'XLS') &&
              (f.folderKey === '5.其他補充資料' || /預算|BOM|材料|請購/.test(f.name))
          ),
      },
      {
        label: '原生 CAD 圖檔 (.dwg)',
        match: fsList => fsList.find(f => f.ext === 'DWG'),
      },
    ];

    const ws2 = wb.addWorksheet('2.核心必備圖說細項檢核', {
      views: [{ state: 'frozen', xSplit: 3, ySplit: 3 }],
    });

    const totalCols2 = 4 + CORE_CHECKS.length;
    ws2.mergeCells(1, 1, 1, totalCols2);
    const titleCell2 = ws2.getCell('A1');
    titleCell2.value = '元融集團 — 各案場模板「10 大核心工程交付物」細項檢核表（含 CAD .dwg 原圖與計算書檢核）';
    titleCell2.font = { name: 'Microsoft JhengHei', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF195670' } };
    titleCell2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws2.getRow(1).height = 28;

    ws2.mergeCells(2, 1, 2, totalCols2);
    const subCell2 = ws2.getCell('A2');
    subCell2.value = '說明：即使階段資料夾內已有部分檔案，本表仍會進一步檢查是否具備「結構計算書」、「模配圖」、「原生 .dwg 圖檔」等關鍵細項，方便維護人員精準補件。';
    subCell2.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FF334155' } };
    subCell2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF7F6' } };
    subCell2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws2.getRow(2).height = 22;

    const s2Headers = ['序號', '產品分類', '案場模板名稱', ...CORE_CHECKS.map(c => c.label), '缺少之核心細項清單'];
    const headerRow2 = ws2.getRow(3);
    s2Headers.forEach((h, idx) => {
      const c = headerRow2.getCell(idx + 1);
      c.value = h;
      c.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF439694' } };
      c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      c.border = thinBorder;
    });
    headerRow2.height = 28;

    sortedTemplates.forEach((tpl, idx) => {
      const tplFiles = allFiles.filter(f => f.categoryId === tpl.categoryId && f.templateId === tpl.id);
      const missingItems: string[] = [];
      const checkResults = CORE_CHECKS.map(chk => {
        const hit = chk.match(tplFiles);
        if (!hit) {
          missingItems.push(chk.label);
          return { ok: false, text: '❌ 待補' };
        }
        return { ok: true, text: `✅ 已有 (${hit.ext})` };
      });

      const r = ws2.addRow([
        idx + 1,
        CATEGORY_DISPLAY_LABELS[tpl.categoryId] || tpl.categoryId,
        tpl.shortName || tpl.name,
        ...checkResults.map(cr => cr.text),
        missingItems.length === 0 ? '🎉 10 項核心圖說全齊' : `待補 ${missingItems.length} 項：${missingItems.join('、')}`,
      ]);
      r.height = 23;
      r.eachCell((cell: any, colNum: number) => {
        cell.font = { name: 'Microsoft JhengHei', size: 9.5, color: { argb: 'FF1E293B' } };
        cell.border = thinBorder;
        cell.alignment = {
          vertical: 'middle',
          horizontal: colNum === 3 || colNum === totalCols2 ? 'left' : 'center',
          wrapText: colNum === totalCols2,
        };
      });
      r.getCell(3).font = { name: 'Microsoft JhengHei', size: 10, bold: true };

      checkResults.forEach((cr, cIdx) => {
        const cell = r.getCell(4 + cIdx);
        if (cr.ok) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
          cell.font = { name: 'Microsoft JhengHei', size: 9, bold: true, color: { argb: 'FF047857' } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.font = { name: 'Microsoft JhengHei', size: 9, bold: true, color: { argb: 'FFDC2626' } };
        }
      });

      const lastC = r.getCell(totalCols2);
      lastC.font = {
        name: 'Microsoft JhengHei',
        size: 9.5,
        bold: true,
        color: { argb: missingItems.length === 0 ? 'FF15803D' : 'FFB91C1C' },
      };
    });

    ws2.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: 3 + sortedTemplates.length, column: totalCols2 },
    };

    ws2.columns = [
      { width: 7 },
      { width: 20 },
      { width: 18 },
      ...CORE_CHECKS.map(() => ({ width: 17 })),
      { width: 56 },
    ];

    // =========================================================================
    // Sheet 3：3.全庫檔案清冊明細（含所有模板檔案與土木/鋼構/機電專業檔案）
    // =========================================================================
    const ws3 = wb.addWorksheet('3.全庫檔案清冊明細', {
      views: [{ state: 'frozen', xSplit: 0, ySplit: 2 }],
    });

    ws3.mergeCells('A1:K1');
    const titleCell3 = ws3.getCell('A1');
    titleCell3.value = `元融集團 — 設計知識庫全庫檔案清冊明細（共 ${allFiles.length} 份檔案｜匯出時間：${timeLabel}）`;
    titleCell3.font = { name: 'Microsoft JhengHei', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF195670' } };
    titleCell3.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws3.getRow(1).height = 28;

    const s3Headers = [
      '序號',
      '產品分類',
      '案場模板 / 工程專業',
      '階段資料夾',
      '內層子資料夾',
      '檔案名稱',
      '格式',
      '檔案大小',
      '檔案來源',
      '最後更新日期',
      '備註說明',
    ];
    const headerRow3 = ws3.getRow(2);
    s3Headers.forEach((h, idx) => {
      const c = headerRow3.getCell(idx + 1);
      c.value = h;
      c.font = { name: 'Microsoft JhengHei', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
      c.alignment = { vertical: 'middle', horizontal: 'center' };
      c.border = thinBorder;
    });
    headerRow3.height = 24;

    const DISC_LABELS: Record<string, string> = {
      CIVIL: '工程專業｜土木與基礎工程',
      STEEL: '工程專業｜鋼構與支架工程',
      MEP: '工程專業｜機電與台電併網工程',
    };

    const sortedAllFiles = [...allFiles].sort((a, b) => {
      const prodA = a.parentProductId || a.categoryId;
      const prodB = b.parentProductId || b.categoryId;
      const ia = PRODUCT_ORDER.indexOf(prodA);
      const ib = PRODUCT_ORDER.indexOf(prodB);
      if (ia !== ib) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      const ta = a.templateName || DISC_LABELS[a.categoryId] || '';
      const tb = b.templateName || DISC_LABELS[b.categoryId] || '';
      if (ta !== tb) return ta.localeCompare(tb, 'zh-Hant');
      if (a.folderKey !== b.folderKey) return a.folderKey.localeCompare(b.folderKey, 'zh-Hant');
      return a.name.localeCompare(b.name, 'zh-Hant');
    });

    sortedAllFiles.forEach((f, idx) => {
      const isDisc = f.categoryId === 'CIVIL' || f.categoryId === 'STEEL' || f.categoryId === 'MEP';
      const prodKey = isDisc ? f.parentProductId || 'sport_court' : f.categoryId;
      const d = f.updatedAt ? new Date(f.updatedAt) : null;
      const dateStr =
        d && !Number.isNaN(d.getTime())
          ? `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
          : '-';

      const r = ws3.addRow([
        idx + 1,
        CATEGORY_DISPLAY_LABELS[prodKey] || prodKey,
        isDisc ? DISC_LABELS[f.categoryId] : f.templateName || '-',
        f.folderKey,
        f.subFolder || '-',
        f.name,
        f.ext,
        formatBytes(f.sizeBytes),
        f.isCustomUpload ? '自訂上傳' : '內建母版',
        dateStr,
        f.note || '',
      ]);
      r.height = 21;
      r.eachCell((cell: any, colNum: number) => {
        cell.font = { name: 'Microsoft JhengHei', size: 9, color: { argb: 'FF1E293B' } };
        cell.border = thinBorder;
        cell.alignment = {
          vertical: 'middle',
          horizontal: [3, 6, 11].includes(colNum) ? 'left' : 'center',
        };
      });
    });

    ws3.autoFilter = {
      from: { row: 2, column: 1 },
      to: { row: 2 + sortedAllFiles.length, column: 11 },
    };

    ws3.columns = [
      { width: 7 },
      { width: 20 },
      { width: 24 },
      { width: 16 },
      { width: 16 },
      { width: 44 },
      { width: 9 },
      { width: 12 },
      { width: 11 },
      { width: 14 },
      { width: 46 },
    ];

    const buffer = await wb.xlsx.writeBuffer();
    const fileName = `元融設計知識庫_模板檔案狀態盤點總表_${dateStamp}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    res.send(Buffer.from(buffer));
  } catch (error) {
    console.error('Failed to export knowledge base inventory excel:', error);
    res.status(500).json({ error: '匯出設計知識庫盤點總表失敗' });
  }
});

// 輔助：解析 ZIP 內部或資料夾上傳之相對路徑，自動拆出「外層模板名、0~5 標準階段、內層子資料夾、檔名」
const parseTemplatePackEntryPath = (
  rawEntryPath: string
): { stageKey: string; subFolder: string; fileName: string; outerRootName?: string } | null => {
  const cleaned = String(rawEntryPath || '')
    .replace(/\\/g, '/')
    .split('/')
    .map(s => s.trim())
    .filter(Boolean);

  if (cleaned.length === 0) return null;
  if (cleaned.some(seg => seg === '__MACOSX' || seg === '.git')) return null;

  const fileName = cleaned[cleaned.length - 1];
  const lowerFile = fileName.toLowerCase();
  if (
    fileName.startsWith('_') ||
    fileName.startsWith('~$') ||
    fileName === '.DS_Store' ||
    lowerFile === 'thumbs.db' ||
    lowerFile === 'desktop.ini' ||
    lowerFile === '.keep' ||
    lowerFile.endsWith('.fcbak')
  ) {
    return null;
  }

  const dirSegments = cleaned.slice(0, -1);
  // 尋找哪一層目錄對應 0 ~ 5 階段（例如 '0.設計規範'、'1.收方與模配'、'2.簽證圖' 等）
  let stageIdx = -1;
  let resolvedStage = '';

  for (let i = 0; i < dirSegments.length; i++) {
    const seg = dirSegments[i];
    if (STAGE_DESCRIPTIONS[seg] || /^[0-5][\.\s、_-]/.test(seg)) {
      stageIdx = i;
      resolvedStage = normalizeStageFolderKey(seg, fileName);
      break;
    }
  }

  if (stageIdx >= 0) {
    const outerRootName = stageIdx > 0 ? dirSegments[0] : undefined;
    const innerSub = dirSegments.slice(stageIdx + 1).join(' / ');
    return {
      stageKey: resolvedStage,
      subFolder: innerSub,
      fileName,
      outerRootName,
    };
  }

  // 若使用者未放在 0~5 子資料夾內，仍依檔名智慧歸類，不丟失任何檔案
  const outerRootName = dirSegments.length > 0 ? dirSegments[0] : undefined;
  const fallbackStage = normalizeStageFolderKey('', fileName);
  const subFolder = dirSegments.length > 1 ? dirSegments.slice(1).join(' / ') : '';
  return {
    stageKey: fallbackStage,
    subFolder,
    fileName,
    outerRootName,
  };
};

// 支援 UTF-8 與台灣 Windows 檔案總管預設 Big5/CP950 壓縮檔名解碼
const decodeZipEntryFileName = (bytes: Uint8Array | Buffer): string => {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(u8);
  } catch {
    try {
      return new TextDecoder('big5').decode(u8);
    } catch {
      return Buffer.from(u8).toString('utf8');
    }
  }
};

// POST /api/knowledge-base/upload-template-pack - 上傳整包「範例模板.zip」或「整個資料夾」自動依 0~5 資料夾解壓歸檔
router.post('/upload-template-pack', authenticateToken, upload.any(), async (req, res) => {
  const uploadedFiles = (req.files as Express.Multer.File[]) || [];
  try {
    if (uploadedFiles.length === 0) {
      return res.status(400).json({ error: '請選擇要上傳的 .zip 壓縮檔或資料夾' });
    }

    const categoryId = (req.body.categoryId as IndependentCategoryId) || 'sport_court';
    const isDiscipline = categoryId === 'CIVIL' || categoryId === 'STEEL' || categoryId === 'MEP';
    if (isDiscipline) {
      return res.status(400).json({ error: '整包 0~5 階段模板歸檔僅適用於六大太陽能系統產品' });
    }

    const note = String(req.body.note || '').trim();
    let templateId = String(req.body.templateId || '').trim() || undefined;
    let templateName = String(req.body.templateName || '').trim() || undefined;
    let newTemplateName = String(req.body.newTemplateName || '').trim();

    // 解析待匯入項目清單（支援單一/多個 .zip 自動解壓，或資料夾多檔搭配 relativePaths）
    interface PendingExtractedFile {
      originalName: string;
      storedFileName: string;
      sizeBytes: number;
      stageKey: string;
      subFolder: string;
      outerRootName?: string;
    }
    const pendingItems: PendingExtractedFile[] = [];

    let relativePathsArr: string[] = [];
    if (req.body.relativePaths) {
      try {
        const parsed = JSON.parse(String(req.body.relativePaths));
        if (Array.isArray(parsed)) relativePathsArr = parsed.map(String);
      } catch {
        relativePathsArr = [];
      }
    }

    const JSZip = require('jszip');

    for (let idx = 0; idx < uploadedFiles.length; idx++) {
      const fileObj = uploadedFiles[idx];
      const rawUploadName = Buffer.from(fileObj.originalname, 'latin1').toString('utf8') || fileObj.originalname;
      const isZip = path.extname(rawUploadName).toLowerCase() === '.zip';

      if (isZip) {
        const zipBuf = fs.readFileSync(fileObj.path);
        // 讀取完畢立即移除暫存 .zip 原檔，避免佔空間
        if (fs.existsSync(fileObj.path)) {
          fs.unlinkSync(fileObj.path);
        }

        const zip = await JSZip.loadAsync(zipBuf, {
          decodeFileName: decodeZipEntryFileName,
        });

        const zipBaseName = path.basename(rawUploadName, path.extname(rawUploadName));
        const entryNames = Object.keys(zip.files);

        for (const entryKey of entryNames) {
          const zipEntry = zip.files[entryKey];
          if (!zipEntry || zipEntry.dir) continue;

          const parsedInfo = parseTemplatePackEntryPath(zipEntry.name);
          if (!parsedInfo) continue;

          const contentBuf: Buffer = await zipEntry.async('nodebuffer');
          const ext = path.extname(parsedInfo.fileName);
          const storedFileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
          const targetDiskPath = path.join(CUSTOM_UPLOAD_DIR, storedFileName);
          fs.writeFileSync(targetDiskPath, contentBuf);

          pendingItems.push({
            originalName: parsedInfo.fileName,
            storedFileName,
            sizeBytes: contentBuf.length,
            stageKey: parsedInfo.stageKey,
            subFolder: parsedInfo.subFolder,
            outerRootName: parsedInfo.outerRootName || zipBaseName,
          });
        }
      } else {
        // 資料夾直接上傳模式 (webkitRelativePath)
        const relPath = relativePathsArr[idx] || rawUploadName;
        const parsedInfo = parseTemplatePackEntryPath(relPath);
        if (!parsedInfo) {
          if (fs.existsSync(fileObj.path)) fs.unlinkSync(fileObj.path);
          continue;
        }
        pendingItems.push({
          originalName: parsedInfo.fileName,
          storedFileName: fileObj.filename,
          sizeBytes: fileObj.size,
          stageKey: parsedInfo.stageKey,
          subFolder: parsedInfo.subFolder,
          outerRootName: parsedInfo.outerRootName,
        });
      }
    }

    if (pendingItems.length === 0) {
      return res.status(400).json({
        error: '壓縮檔或資料夾內未偵測到任何有效圖說檔案（請先將圖檔放入 0.設計規範 ~ 5.其他補充資料 資料夾內再行上傳）',
      });
    }

    // 若使用者選擇建立新模板但未填名稱，自動以壓縮包/外層資料夾名稱命名
    if (!templateId && !newTemplateName) {
      const inferred = pendingItems.find(p => p.outerRootName)?.outerRootName;
      newTemplateName = inferred || `自訂匯入模板_${new Date().toISOString().slice(0, 10)}`;
    }

    if (newTemplateName) {
      const createdTpl: KnowledgeTemplatePack = {
        id: `tpl_${Date.now()}_${Math.round(Math.random() * 1e5)}`,
        categoryId,
        name: newTemplateName,
        shortName: newTemplateName,
        capacityKw: String(req.body.newTemplateCapacity || '').trim() || undefined,
        structureType: String(req.body.newTemplateStructure || '').trim() || undefined,
        summary: String(req.body.newTemplateSummary || note || '依標準 0~5 範例模板結構整包匯入歸檔').trim(),
        isBuiltIn: false,
        createdAt: new Date().toISOString(),
      };
      const tplList = readCustomTemplates();
      tplList.push(createdTpl);
      writeCustomTemplates(tplList);
      templateId = createdTpl.id;
      templateName = createdTpl.shortName;
    } else if (templateId) {
      const allTpls = [...BUILTIN_TEMPLATES, ...readCustomTemplates()];
      const found = allTpls.find(t => t.id === templateId);
      if (found) {
        templateName = found.shortName;
      }
    }

    const metaList = readCustomMetadata();
    const stageSummary: Record<string, number> = {};
    const nowIso = new Date().toISOString();

    for (const item of pendingItems) {
      stageSummary[item.stageKey] = (stageSummary[item.stageKey] || 0) + 1;
      const newEntry: CustomUploadedEntry = {
        id: `custom_${Date.now()}_${Math.round(Math.random() * 1e6)}_${Math.round(Math.random() * 999)}`,
        originalName: item.originalName,
        storedFileName: item.storedFileName,
        categoryId,
        templateId,
        templateName,
        folderKey: item.stageKey,
        subFolder: item.subFolder,
        note,
        sizeBytes: item.sizeBytes,
        uploadedAt: nowIso,
      };
      metaList.unshift(newEntry);
    }

    writeCustomMetadata(metaList);

    res.json({
      message: `成功整包匯入並自動歸檔 ${pendingItems.length} 份檔案至【${templateName || categoryId}】`,
      totalImported: pendingItems.length,
      stageSummary,
      templateId,
      templateName,
    });
  } catch (error: any) {
    console.error('Failed to import template pack:', error);
    res.status(500).json({ error: error?.message || '整包解析與自動歸檔失敗' });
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

    const userLevel = Number(req.user?.level || 0);
    const isManagerOrAbove = userLevel >= 50 || req.user?.role === 'SystemAdmin';
    const resolved = resolveKnowledgeBaseFilePath(relPath);
    if (!resolved) {
      return res.status(400).json({ error: '無效的檔案路徑' });
    }

    // 內建設計庫母版檔案限部門主管以上（且具 simulators.delete）刪除；自訂上傳檔案依 simulators.delete 放行
    if (!resolved.isCustom && !isManagerOrAbove) {
      return res.status(403).json({ error: '權限不足：一般人員（Level < 50）不可刪除設計庫內建母版檔案' });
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
