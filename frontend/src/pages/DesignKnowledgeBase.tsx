import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { usePermission } from '../utils/permissions';
import {
  SOLAR_PRODUCTS,
  TOP_SOLAR_PRODUCT_GROUPS,
  type SolarProductSpec,
} from './SolarModuleSim';
import type { ProductTypeId } from '../components/SolarSite3DView';
import {
  Download,
  FolderOpen,
  Search,
  Zap,
  Box,
  Eye,
  X,
  CheckCircle2,
  Compass,
  Image as ImageIcon,
  ArrowRight,
  Sparkles,
  Upload,
  Trash2,
  Layers,
  Plus,
  FolderPlus,
} from 'lucide-react';
import EngineeringDiscipline3DModal, {
  ENGINEERING_DISCIPLINES,
  type EngineeringDisciplineId,
  type DisciplineMeta,
} from '../components/EngineeringDiscipline3DModal';

/**
 * 獨立知識庫分類 ID：
 * - 六大太陽能系統產品（第 6 項魚電共生細分為室外型與室內型）：
 *   1. 'sport_court'  (風雨球場)
 *   2. 'ground_mount' (地面型)
 *   3. 'roof_canopy'  (屋頂棚架型)
 *   4. 'roof_flush'   (屋頂平舖型)
 *   5. 'agri_solar'   (農電共生)
 *   6-1. 'fish_outdoor' (魚電共生 - 室外型)
 *   6-2. 'fish_indoor'  (魚電共生 - 室內型)
 * - 三大工程項目 (C/S/E)：'CIVIL' | 'STEEL' | 'MEP'
 */
export type IndependentCategoryId = ProductTypeId | EngineeringDisciplineId;

interface KnowledgeTemplatePack {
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

interface KnowledgeFileItem {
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

interface KnowledgeFolder {
  key: string;
  title: string;
  subtitle: string;
  badge: string;
  order: number;
  checkPoint: string;
  files: KnowledgeFileItem[];
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
};

const isDisciplineCategory = (id: IndependentCategoryId): id is EngineeringDisciplineId =>
  id === 'CIVIL' || id === 'STEEL' || id === 'MEP';

// 各獨立分類之設計基準規格與檢核重點（支援單一產品擁有多套不同型式範例模板）
const CATEGORY_KNOWLEDGE_CONFIG: Record<
  IndependentCategoryId,
  {
    benchmarkCase: string;
    specs: { category: string; item: string; baseline: string; rule: string; color: string }[];
    keyPoints: string[];
  }
> = {
  sport_court: {
    benchmarkCase: '1. 風雨球場多模板圖庫（內建模板①：澎湖嵵裡國小 156.75kWp 雙柱無中柱母版，支援擴充多套球場模板）',
    specs: [
      {
        category: '多模板適用範圍',
        item: '單跨無中柱 / 雙球場連跨 / 單斜看台式',
        baseline: '單座標準籃球場 156.75kWp ｜ 雙連跨 310kWp+ ｜ 單斜社區型',
        rule: '可於上方「範例模板套組庫」自由切換或新增不同跨距、單雙坡與基礎型式的風雨球場範例圖組',
        color: 'bg-blue-50 text-blue-800 border-blue-200',
      },
      {
        category: '空間幾何 (母版①)',
        item: '柱距配置 (X × Y)',
        baseline: '跨距 22.0 m（雙柱無中柱）× 縱向 31.5 m（7 跨）',
        rule: 'X 向軸距：5.5m × 4（軸 1~5，僅 1、5 軸落柱）｜Y 向軸距：5.0m + 5.0m + 5.5m + 5.5m + 5.5m + 5.0m（軸 A~G）',
        color: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      },
      {
        category: '高程設計',
        item: '簷高 / 脊高 / 坡度',
        baseline: '柱頂 +7.0m（淨高 >6.0m）/ 脊高 +8.5m~+9.0m / 6°',
        rule: '確保籃球拋物線淨空；設備平台設於 +4.5m（軸 5 / A~B 柱間，向內懸挑 1.5m）',
        color: 'bg-teal-50 text-teal-800 border-teal-200',
      },
      {
        category: '基礎型式',
        item: '鋼筋混凝土基礎',
        baseline: '縱向連續地梁基礎（斷面 800 × 700 mm，深 -800mm）或獨立基腳',
        rule: '主筋 8-#6、箍筋 #4@15；柱底採 8-M20×170L 化學錨栓 + 鋼柱 2m 高防撞護墊',
        color: 'bg-amber-50 text-amber-800 border-amber-200',
      },
      {
        category: '屋面與機電',
        item: '浪板鋁軌 / 變流器與 CT 表箱',
        baseline: '0.6mm 清板 + 40×40 側開鋁軌 ｜ 3Φ4W 附 CT 雙門電表箱',
        rule: '浪板區採 h 型腳座、中脊採 L 型腳座；遮陰短串獨立接入專用 MPPT',
        color: 'bg-purple-50 text-purple-800 border-purple-200',
      },
    ],
    keyPoints: [
      '支援「多套範例模板套組」管理：除內建「模板① 澎湖嵵裡國小 156.75kWp」外，日後若有雙球場連跨、排球場、單斜懸臂或不同縣市標準圖，可點擊「＋ 新增範例模板套組」獨立建檔歸類。',
      '雙柱無中柱大跨距設計務必確認柱頂簷高 ≥7.0m 淨空與柱身 2m 防撞護墊，屋脊平板處腳座改用 L 型腳座。',
    ],
  },
  ground_mount: {
    benchmarkCase: '2. 地面型多模板圖庫（內建模板①：台中后里牛稠坑 2,015.475kWp 山坡地單雙柱母版，支援擴充平地/農地模板）',
    specs: [
      {
        category: '地形分區與模板',
        item: '山坡地順坡單雙柱 / 平地雙柱陣列',
        baseline: '山坡地 17,631m² (A/B單柱 + C/D雙柱) ｜ 平地規則矩陣雙柱',
        rule: '附山坡地水保計畫、20 座雙層 RC 滯洪溢水牆 (DET-1/DET-2) 與 468 柱 RTK 座標表',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      },
      {
        category: '土木基礎與二次加高',
        item: '獨立RC基礎 + 二次植筋加高柱墩 (C~H型式)',
        baseline: '緩坡 1.0×1.0×0.85m / 陡坡 0.75×0.75×1.2m｜300×300柱墩二次植筋加高 530~1280mm',
        rule: '8-#4 主筋植深 110mm (拉拔 ≥ 1.25Fy)；柱頭偏移 >5cm 或漏箍筋增設點銲鋼網外包補強',
        color: 'bg-amber-50 text-amber-800 border-amber-200',
      },
      {
        category: '鋼構與設備掛箱站',
        item: 'RH150×75 主構架 + C125 檁條 + 18×5m 雙坡掛箱站',
        baseline: '立柱468支 + 斜梁314支 + C125檁條1,450支｜18×5m 雙坡鋼棚掛載16台逆變器',
        rule: '跨場內農路與排水溝區段必設獨立熱浸鍍鋅「跨道路線槽龍門支架 (V2.0)」',
        color: 'bg-blue-50 text-blue-800 border-blue-200',
      },
      {
        category: '22.8kV 升壓與開關站',
        item: '2,150kVA 升壓站 + 200m 高壓埋管 + 開關站 (MOF)',
        baseline: 'AC1/AC2 (3770A BUSBAR) → 2150kVA TR (480V/22.8kV) → DS+MOF+LBS',
        rule: '#A~#J 鋁線槽填充率 ≤ 18.9% (<20%)；25kV XLPE 穿 5"Ø×2 埋地銜接至入口開關站',
        color: 'bg-purple-50 text-purple-800 border-purple-200',
      },
    ],
    keyPoints: [
      '內建「模板① 台中后里牛稠坑 2,015kWp 山坡地母版（61份圖檔）」；日後若有平地型、基樁打設型或低壓併網地面型案件，可直接新增第 2、3 套地面型模板套組。',
      '山坡地第一階段基礎澆置後務必以 RTK 收測柱頂高程，高差處套用 C~H 型式二次植筋加高詳圖。',
    ],
  },
  roof_canopy: {
    benchmarkCase: '3. 屋頂棚架型多模板圖庫（內建模板①：台南保時捷中心 406.35kWp W型雙山形5°棚架＋雙屋突母版）',
    specs: [
      {
        category: '法規與雙山形幾何',
        item: '免雜照 ≤4.5m W型雙山形 5° 棚架 / 挑高 ≤9.0m 型',
        baseline: '台南保時捷基準：RFL+0 起算最高 +3.978m (<4.5m)｜945片×430Wp (主屋頂826+雙屋突119)',
        rule: '大面積平屋頂採 W 型雙山形 5° 壓低脊高，符合免請領雜項執照 4.5m 上限；X5 中央山谷設集水天溝',
        color: 'bg-slate-100 text-slate-800 border-slate-300',
      },
      {
        category: '柱網生根與防水',
        item: 'SC1 (RH200×100) / SC2 (RH250×125+斜撐) + 50mm無收縮水泥防水墩',
        baseline: 'PL15 底板 + 6-M12 化學錨栓植筋入既有 RC 梁柱 + 複合防水塗層包覆',
        rule: '柱位嚴格套疊原建物結構平面圖落於梁柱交點；屋突採 RH150×75 6° 撐高架並配置 SUS304 護籠爬梯跨越消防管線',
        color: 'bg-amber-50 text-amber-800 border-amber-200',
      },
    ],
    keyPoints: [
      '內建「模板① 台南保時捷中心 406.35kWp 母版（依 0.設計規範 ~ 5.其他補充資料 歸檔）」，並可擴充挑高雜照型或公有廳舍防水棚架模板。',
      '柱位排佈務必套疊原建物「結構梁柱平面圖」，確保每一支鋼柱皆落於既有 RC 柱頭或主梁中心線。',
    ],
  },
  roof_flush: {
    benchmarkCase: '4. 屋頂平舖型多模板圖庫（內建模板①：台南新市三廠 496.78kWp 四棟廠房母版，支援擴充各類浪板平鋪模板）',
    specs: [
      {
        category: '法規與容量控制',
        item: '500kW 臨界容量控制 / 設置高程',
        baseline: '實設 496.78 kWp < 500 kW（842片 × 590Wp）｜距浪板高 234~241mm',
        rule: '裝置容量控制在 500kW 以下免除台電系統衝擊分析；平鋪高程遠低於免雜照 4.5m 上限',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      },
      {
        category: '平鋪支架系統',
        item: 'C75 型鋼 / 40×40 側開鋁軌 + 腳座放樣',
        baseline: '一般浪板 h 腳座 1,658支 + 屋脊中脊 L 腳座 260支（配增高片）',
        rule: '支援三合一螺絲浪板、直立鎖邊夾具（免穿孔）等不同浪板型式分設範例模板套組',
        color: 'bg-amber-50 text-amber-800 border-amber-200',
      },
      {
        category: '11m 高空爬梯平台',
        item: 'RH125×125 熱浸鍍鋅轉折平台 (+5825mm) + 四段護籠梯',
        baseline: '廠房簷高 > 6m 必設中繼轉折平台（內附 70 頁一二次及板加工圖與 CP 下料表）',
        rule: '搭配屋面安全母索立柱、通風球避讓退縮與屋頂清洗水路加壓馬達',
        color: 'bg-blue-50 text-blue-800 border-blue-200',
      },
    ],
    keyPoints: [
      '內建「模板① 台南新市三廠 496.78kWp 母版（33份圖檔）」；日後若有直立鎖邊夾具型、RC 斜屋頂型或單棟小型廠房模板，可新增第 2、3 套模板套組獨立管理。',
    ],
  },
  agri_solar: {
    benchmarkCase: '5. 農電共生多模板圖庫（透光型蔬菜溫網室 / 菇類栽培環控農舍 / 畜禽舍屋頂光電）',
    specs: [
      {
        category: '農業容許與透光率',
        item: '遮蔽率檢核 / 棋盤交錯透光排佈',
        baseline: '農業容許遮蔽率 ≤ 40%（透光型農棚）｜密閉環控菇舍依農業設施容許規範',
        rule: '模配圖須標示農地面積、模組投影面積、行列間距與作物受光均勻度配置，確保下方作物正常行光合作用',
        color: 'bg-lime-50 text-lime-900 border-lime-300',
      },
      {
        category: '農機淨空與環控',
        item: '挑高 ≥ 4.0m 耕作淨空 + 防蟲網與噴灌系統',
        baseline: '滴水高度 4.0m ~ 4.5m / 柱距 ≥ 5.0m 利於中耕機與採收車通行',
        rule: '主構架預留防蟲網固定槽、捲揚器開窗機構與懸吊式自動微霧噴灌水路吊點',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      },
      {
        category: '基礎與防蝕設計',
        item: '免破壞耕作土層基樁 / 獨立小基腳',
        baseline: '螺旋基樁、預鑄基樁或埋入式獨立 RC 基礎墩（頂面不影響翻土犁田）',
        rule: '全構件採熱浸鍍鋅防潮耐肥份腐蝕處理，排水天溝集中導流避免沖刷下方作物土壟',
        color: 'bg-amber-50 text-amber-800 border-amber-200',
      },
    ],
    keyPoints: [
      '「5. 農電共生」支援依不同農業型態（如：模板① 透光型蔬菜溫網室、模板② 菇類環控栽培寮、模板③ 茶園/果園防風農棚、模板④ 畜牧禽舍型）分別建立範例模板套組。',
      '點擊右上角「啟動 3D 排佈模擬器」可即時模擬挑高溫網室、下方作物土壟畦溝、農機通道與透光模組排佈。',
    ],
  },
  fish_outdoor: {
    benchmarkCase: '6-1. 魚電共生（室外型）多模板圖庫 — 戶外魚塭大跨距高抗風棚架與池岸土堤型',
    specs: [
      {
        category: '空間幾何與動線',
        item: '滴水高度 / 清淤飼料動線',
        baseline: '滴水高度 ≥ 4.5m / 單斜傾角 10°',
        rule: '預留抓魚吊車、飼料車與清淤怪手動線淨高；池中落柱配合預鑄 PC 樁或池岸土堤基座',
        color: 'bg-sky-50 text-sky-800 border-sky-200',
      },
      {
        category: '高鹽害防蝕與遮蔽率',
        item: 'HDG ≥ 100μm 熱浸鍍鋅 / 漁業容許遮蔽率 ≤ 40%',
        baseline: '沿海地況 C 高抗風 ｜ 水體與土地遮蔽率 ≤ 40%',
        rule: '全構件採重防蝕熱浸鍍鋅與 SUS304/316 扣件；模配圖須完整列示水體面積、土堤面積與 40% 遮蔽率檢核式',
        color: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      },
    ],
    keyPoints: [
      '此為「6. 魚電共生 — 室外型」專屬圖庫，可依「池中立樁大跨距型」、「池岸土堤帶狀型」、「水面浮力式」分別建立多套範例模板套組。',
    ],
  },
  fish_indoor: {
    benchmarkCase: '6-2. 魚電共生（室內型）多模板圖庫 — 雙斜山形室內養殖溫室與循環水養殖廠 (RAS)',
    specs: [
      {
        category: '溫室結構與跨距',
        item: '雙斜山形鋼構棚架 / 室內無柱大空間',
        baseline: '雙斜山形 RH 型鋼構架 / 滴水高度 4.0m ~ 4.8m / 傾角 8°~12°',
        rule: '配合室內圓形循環水養殖桶或水泥養殖池動線配置大跨距門型剛架',
        color: 'bg-teal-50 text-teal-800 border-teal-200',
      },
      {
        category: '耐蝕屋面與採光通風',
        item: '高耐蝕烤漆浪板 + PC 採光帶 + 屋脊通風器',
        baseline: '盛餘/燁輝耐鹽害浪板 + 採光浪板交錯配置',
        rule: '依白蝦、石斑育苗或文蛤室內養殖需求留設太子樓通風器、保溫捲簾與水電迴路走廊',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      },
    ],
    keyPoints: [
      '此為「6. 魚電共生 — 室內型」專屬圖庫（與室外型獨立分流），可依「室內白蝦溫室棚」、「育苗繁殖場」、「大型 RAS 循環水廠房」分別建立多套範例模板套組。',
    ],
  },
  CIVIL: {
    benchmarkCase: '🧱 土木與基礎工程（基礎鋼筋綁紮示意圖 F1 標準母版與由下而上 3D 施工工序演示）',
    specs: [
      {
        category: '基礎底版 (GL-1300)',
        item: '2000×2000×300mm RC 底版 + 上下兩層獨立 #4@15 鋼筋地網',
        baseline: 'GL+0 為地面位置；總開挖深度 GL-1300mm（100mm PC 打底 + 300mm RC 底版，保護層 50mm）',
        rule: '1900×1900mm 範圍配置「下層 + 上層」兩層獨立 #4@15cm 直筋地網（十字交疊鐵絲綁紮，上下兩層分離不互連）',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      },
      {
        category: '柱墩鋼筋籠 (700×700)',
        item: '#6主筋16支 + #4箍筋5支(雙135°鉤) + #3耐震繫筋30支(135°/90°鉤)',
        baseline: '柱墩高 700mm (GL-200 ~ GL-900)，保護層 50mm (箍筋外框 600×600mm)',
        rule: '垂直主筋 16 支 #6 落地 L 鉤錨定於下層網；每層 6 支雙向 #3 繫筋採「一端 135° 斜鉤、另一端 90° 直角鉤」',
        color: 'bg-amber-50 text-amber-800 border-amber-200',
      },
      {
        category: '基礎螺栓與柱底板',
        item: 'A.B 8-M25 (L=600) + PL-19×500×500 + 5cm無收縮水泥 + GL+0回填',
        baseline: '柱墩頂 GL-200 + 5cm 無收縮水泥土 + PL-19×500×500 + RH300×300 穿出 GL+0 地面',
        rule: '8 支 M25 基礎螺栓預埋於柱墩鋼筋籠內，安裝鋼柱後回填夯實至 GL+0 地面位置',
        color: 'bg-stone-100 text-stone-800 border-stone-300',
      },
    ],
    keyPoints: [
      '點擊右側「啟動【土木與基礎工程】3D 結構與工序互動演示」可一鍵播放 Step 1 ~ Step 7 由下而上基礎施工動畫。',
    ],
  },
  STEEL: {
    benchmarkCase: '🏗️ 鋼構與支架工程（獨立專業圖說母版與 3D 構件演示專區）',
    specs: [
      {
        category: '主次鋼構系統',
        item: '主柱 SC / 雙坡大梁 SG / 斜隅加腋 H10',
        baseline: 'SC (RH300×300) + SG (RH400×200) + 梁柱斜隅加腋 Haunch H10',
        rule: '屋脊中央以 PL19×380×682 端板與 24-M20 高張力螺栓對接；屋面設 Ø16 交叉風拉桿 BK1/BK2',
        color: 'bg-blue-50 text-blue-800 border-blue-200',
      },
      {
        category: '屋面與鋁支架',
        item: 'C150×50 檁條 + 浪板 h 腳座 / 屋脊 L 腳座',
        baseline: '一般浪板波峰採 h 型腳座｜屋脊中脊平板處必換 L 型腳座',
        rule: '腳座底部鋪設 EPDM 防水橡膠墊片 + M8 六角鑽尾自攻釘，40×40 側開鋁軌 6 點上壓',
        color: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      },
      {
        category: '平台與維運安全',
        item: '+4.5m 設備平台 / 護籠爬梯 / 走道 / 四周母索',
        baseline: 'RH150×75 平台 + BR1 雙斜撐｜山牆爬梯 + L 型走道 + 四周 1m 母索立柱',
        rule: '屋面四邊每 2.5m 設 1.0m 高角鐵母索立柱與雙層不鏽鋼安全母索',
        color: 'bg-amber-50 text-amber-800 border-amber-200',
      },
    ],
    keyPoints: [
      '專供上傳與下載 Tekla 拆料總圖、一次/二次/板加工圖、鋁支架分料單與高空爬梯母索母版。',
    ],
  },
  MEP: {
    benchmarkCase: '⚡ 機電與台電併網工程（獨立專業圖說母版與 3D 管槽演示專區）',
    specs: [
      {
        category: '串併與遮陰分離',
        item: '無遮陰主串 vs 遮陰區獨立短串 MPPT',
        baseline: '主串 16~18 串｜受周邊建物遮陰區獨立 11~12 短串接入專用 MPPT',
        rule: '嚴禁將遮陰短串與高日照長串並聯，確保整組變流器 MPPT 追蹤效率',
        color: 'bg-purple-50 text-purple-800 border-purple-200',
      },
      {
        category: '線槽填充率檢討',
        item: '#A DC 主幹鋁線槽 / #B AC 分路鋁線槽',
        baseline: '100×100 ~ 300×200 mm 鋁線槽（填充率必須 < 20% 法規上限）',
        rule: '跨道路或跨棟區段搭配架空龍門線槽橋或地下 750mm RC 保護埋管',
        color: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
      },
      {
        category: '電表箱與升壓併網',
        item: '3Φ4W 附 CT 雙門電表箱 / 22.8kV 升壓站與 MOF 開關站',
        baseline: '低壓併網採 SUS304 附 CT 表箱｜特高壓併網採 VCB + TR + MOF + LBS',
        rule: '設備接地 E22 (R<10Ω)、系統接地 E30 (R<50Ω)',
        color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      },
    ],
    keyPoints: [
      '專供上傳與下載台電送審圖、單線圖、串併線槽檢討表、升壓站/MOF開關站與附 CT 電表箱母版。',
    ],
  },
};

const DesignKnowledgeBase: React.FC = () => {
  const { token } = useAuthStore();
  const perm = usePermission('simulators');
  const isSuperAdmin = perm.isSuperAdmin;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<KnowledgeTemplatePack[]>([]);
  const [folders, setFolders] = useState<KnowledgeFolder[]>([]);
  const [allFiles, setAllFiles] = useState<KnowledgeFileItem[]>([]);

  // 預設選中第 1 項產品「1. 風雨球場 (sport_court)」
  const initialParam = (searchParams.get('product') as IndependentCategoryId) || 'sport_court';
  const [selectedCategoryId, setSelectedCategoryId] = useState<IndependentCategoryId>(
    SOLAR_PRODUCTS.some(p => p.id === initialParam) || isDisciplineCategory(initialParam)
      ? initialParam
      : 'sport_court'
  );
  // 記錄目前選中的「六大太陽能系統產品」ID（土木/鋼構/機電皆隸屬於此產品之下）
  const [activeProductId, setActiveProductId] = useState<IndependentCategoryId>(
    SOLAR_PRODUCTS.some(p => p.id === initialParam) ? initialParam : 'sport_court'
  );
  const [exportingZipKey, setExportingZipKey] = useState<string | null>(null);
  // 記錄第 6 項「魚電共生」卡片目前啟用的子型態 ('fish_outdoor' | 'fish_indoor')
  const [activeFishSubType, setActiveFishSubType] = useState<'fish_outdoor' | 'fish_indoor'>(
    initialParam === 'fish_indoor' ? 'fish_indoor' : 'fish_outdoor'
  );

  // 當前產品底下選中的「範例模板套組 ID」（'ALL' 代表檢視該產品全部模板）
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    searchParams.get('template') || 'ALL'
  );

  const [showSixProductsDiagramModal, setShowSixProductsDiagramModal] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'FILES' | 'SPECS'>('FILES');

  // 篩選條件（支援網址 ?stage=0.設計規範 ~ 5.其他補充資料 直接跳轉）
  const [selectedFolderKey, setSelectedFolderKey] = useState<string>(
    searchParams.get('stage') || 'ALL'
  );
  const [selectedFileExt, setSelectedFileExt] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // 三大工程項目 3D 互動演示 Modal
  const [discipline3DModalTarget, setDiscipline3DModalTarget] = useState<EngineeringDisciplineId | null>(null);

  // 新增範例模板套組 Modal state
  const [showNewTemplateModal, setShowNewTemplateModal] = useState<boolean>(false);
  const [newTplCategoryId, setNewTplCategoryId] = useState<IndependentCategoryId>('sport_court');
  const [newTplName, setNewTplName] = useState<string>('');
  const [newTplCapacity, setNewTplCapacity] = useState<string>('');
  const [newTplStructure, setNewTplStructure] = useState<string>('');
  const [newTplSummary, setNewTplSummary] = useState<string>('');
  const [creatingTemplate, setCreatingTemplate] = useState<boolean>(false);

  // 上傳圖說母版 Modal state（支援「依 0~5 範例模板整包上傳自動歸檔 (.zip/資料夾)」與「單一階段批次上傳」）
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [uploadMethod, setUploadMethod] = useState<'template_pack' | 'single_folder'>('template_pack');
  const [uploadCategoryId, setUploadCategoryId] = useState<IndependentCategoryId>('sport_court');
  const [uploadTemplateMode, setUploadTemplateMode] = useState<'existing' | 'create_new'>('existing');
  const [uploadTemplateId, setUploadTemplateId] = useState<string>('');
  const [uploadNewTplName, setUploadNewTplName] = useState<string>('');
  const [uploadNewTplCapacity, setUploadNewTplCapacity] = useState<string>('');
  const [uploadNewTplStructure, setUploadNewTplStructure] = useState<string>('');
  const [uploadFolderKey, setUploadFolderKey] = useState<string>('1.收方與模配');
  const [uploadSubFolder, setUploadSubFolder] = useState<string>('');
  const [uploadNote, setUploadNote] = useState<string>('');
  const [uploadFileList, setUploadFileList] = useState<File[]>([]);
  const [uploading, setUploading] = useState<boolean>(false);

  // 線上預覽 Modal state
  const [previewFile, setPreviewFile] = useState<KnowledgeFileItem | null>(null);

  const isCurrentDiscipline = isDisciplineCategory(selectedCategoryId);
  const activeProductSpec: SolarProductSpec = useMemo(
    () => SOLAR_PRODUCTS.find(p => p.id === activeProductId) || SOLAR_PRODUCTS[0],
    [activeProductId]
  );
  const currentProductSpec: SolarProductSpec | null = useMemo(
    () => (!isCurrentDiscipline ? activeProductSpec : null),
    [activeProductSpec, isCurrentDiscipline]
  );
  const currentDisciplineMeta: DisciplineMeta | null = useMemo(
    () => (isCurrentDiscipline ? ENGINEERING_DISCIPLINES.find(d => d.id === selectedCategoryId) || null : null),
    [selectedCategoryId, isCurrentDiscipline]
  );

  const activeProductTitle = `${activeProductSpec.code}. ${activeProductSpec.name}`;
  const currentCategoryTitle = useMemo(() => {
    if (currentDisciplineMeta) return `${activeProductSpec.name} › ${currentDisciplineMeta.code} 類｜${currentDisciplineMeta.name}`;
    if (currentProductSpec) return `${currentProductSpec.code}. ${currentProductSpec.name}`;
    return '1. 風雨球場';
  }, [currentProductSpec, currentDisciplineMeta, activeProductSpec]);

  const currentCategoryShortName = useMemo(() => {
    if (currentDisciplineMeta) return `${activeProductSpec.name}・${currentDisciplineMeta.name}`;
    if (currentProductSpec) return currentProductSpec.name;
    return '風雨球場';
  }, [currentProductSpec, currentDisciplineMeta, activeProductSpec]);

  const currentCategoryKb = useMemo(
    () => CATEGORY_KNOWLEDGE_CONFIG[selectedCategoryId] || CATEGORY_KNOWLEDGE_CONFIG.sport_court,
    [selectedCategoryId]
  );

  const fetchKb = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/knowledge-base', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setTemplates(res.data.templates || []);
      setFolders(res.data.folders || []);
      setAllFiles(res.data.allFiles || []);
    } catch (err) {
      console.error('Failed to load design knowledge base:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) fetchKb();
  }, [token]);

  // 當前選中產品底下的所有範例模板套組（即使切換到該產品底下的土木/鋼構/機電，上方模板庫仍維持該產品）
  const categoryTemplates = useMemo(
    () => templates.filter(t => t.categoryId === activeProductId),
    [templates, activeProductId]
  );

  // 若切換至其他產品後，原先選中之 templateId 不屬於新產品，自動回到 'ALL'
  useEffect(() => {
    if (!isDisciplineCategory(selectedCategoryId)) {
      setActiveProductId(selectedCategoryId);
    }
    if (selectedCategoryId === 'fish_outdoor' || selectedCategoryId === 'fish_indoor') {
      setActiveFishSubType(selectedCategoryId);
    }
    if (
      templates.length > 0 &&
      selectedTemplateId !== 'ALL' &&
      !categoryTemplates.some(t => t.id === selectedTemplateId)
    ) {
      setSelectedTemplateId('ALL');
    }
  }, [selectedCategoryId, templates, categoryTemplates, selectedTemplateId]);
  useEffect(() => {
    const p = searchParams.get('product') as IndependentCategoryId | null;
    const t = searchParams.get('template');
    const st = searchParams.get('stage');
    if (p && (SOLAR_PRODUCTS.some(sp => sp.id === p) || isDisciplineCategory(p))) {
      setSelectedCategoryId(p);
      if (p === 'fish_outdoor' || p === 'fish_indoor') {
        setActiveFishSubType(p);
      }
    }
    if (t) setSelectedTemplateId(t);
    if (st) setSelectedFolderKey(st);
  }, [searchParams]);

  const getDefaultFolderForCategory = (catId: IndependentCategoryId) => {
    if (catId === 'CIVIL') return '1.收方與模配';
    if (catId === 'STEEL') return '3.拆料圖';
    if (catId === 'MEP') return '4.機電相關圖';
    return '1.收方與模配';
  };

  const handleOpenNewTemplateModal = (catId: IndependentCategoryId) => {
    if (!perm.canCreate) {
      alert('權限不足：您的帳號缺少「設計知識庫與模擬器」的【新增】權限');
      return;
    }
    setNewTplCategoryId(catId);
    setNewTplName('');
    setNewTplCapacity('');
    setNewTplStructure('');
    setNewTplSummary('');
    setShowNewTemplateModal(true);
  };

  const handleCreateTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTplName.trim()) {
      alert('請輸入範例模板名稱（例如：雙球場連跨式 310kWp 母版）');
      return;
    }
    setCreatingTemplate(true);
    try {
      const res = await axios.post(
        '/api/knowledge-base/templates',
        {
          categoryId: newTplCategoryId,
          name: newTplName.trim(),
          shortName: newTplName.trim(),
          capacityKw: newTplCapacity.trim(),
          structureType: newTplStructure.trim(),
          summary: newTplSummary.trim(),
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const createdId = res.data?.template?.id;
      setShowNewTemplateModal(false);
      setSelectedCategoryId(newTplCategoryId);
      await fetchKb();
      if (createdId) {
        setSelectedTemplateId(createdId);
      }
    } catch (err: any) {
      alert(err?.response?.data?.error || '建立範例模板套組失敗');
    } finally {
      setCreatingTemplate(false);
    }
  };

  const handleDeleteTemplatePack = async (tpl: KnowledgeTemplatePack) => {
    if (tpl.isBuiltIn) return;
    if (
      !window.confirm(
        `確定要刪除自訂範例模板套組「${tpl.name}」及其底下上傳的圖檔嗎？此動作無法復原。`
      )
    ) {
      return;
    }
    try {
      await axios.delete(`/api/knowledge-base/templates/${encodeURIComponent(tpl.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (selectedTemplateId === tpl.id) {
        setSelectedTemplateId('ALL');
      }
      await fetchKb();
    } catch (err: any) {
      alert(err?.response?.data?.error || '刪除模板套組失敗');
    }
  };

  const handleDownloadTemplateZip = (catId?: IndependentCategoryId) => {
    const targetCat = catId && !isDisciplineCategory(catId) ? catId : 'sport_court';
    const url = `/api/knowledge-base/template-zip?category=${encodeURIComponent(targetCat)}`;
    const link = document.createElement('a');
    link.href = url;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleOpenUploadForCategory = (
    catId: IndependentCategoryId,
    preselectedTplId?: string,
    preselectedFolderKey?: string,
    preferredMethod?: 'template_pack' | 'single_folder'
  ) => {
    if (!perm.canCreate) {
      alert('權限不足：您的帳號缺少「設計知識庫與模擬器」的【新增】權限');
      return;
    }
    const isDisc = isDisciplineCategory(catId);
    setUploadCategoryId(catId);
    setUploadMethod(
      isDisc ? 'single_folder' : preferredMethod || (preselectedFolderKey ? 'single_folder' : 'template_pack')
    );
    setUploadFolderKey(preselectedFolderKey || getDefaultFolderForCategory(catId));
    setUploadFileList([]);
    setUploadNote('');
    setUploadNewTplName('');
    setUploadNewTplCapacity('');
    setUploadNewTplStructure('');

    if (!isDisc) {
      const catTpls = templates.filter(t => t.categoryId === catId);
      if (preselectedTplId && preselectedTplId !== 'ALL') {
        setUploadTemplateMode('existing');
        setUploadTemplateId(preselectedTplId);
      } else if (preferredMethod === 'template_pack' || !preselectedFolderKey) {
        // 整包模板上傳預設引導建立一套新模板套組（亦可一鍵切換歸入既有模板）
        setUploadTemplateMode('create_new');
        setUploadTemplateId(catTpls[0]?.id || '');
      } else if (catTpls.length > 0) {
        setUploadTemplateMode('existing');
        setUploadTemplateId(catTpls[0].id);
      } else {
        setUploadTemplateMode('create_new');
        setUploadTemplateId('');
      }
    }
    setShowUploadModal(true);
  };

  const handleSelectPackFiles = (files: FileList | null) => {
    if (!files || files.length === 0) {
      setUploadFileList([]);
      return;
    }
    const arr = Array.from(files).filter(f => {
      const n = f.name;
      const lower = n.toLowerCase();
      if (
        n.startsWith('_') ||
        n.startsWith('~$') ||
        n === '.DS_Store' ||
        lower === 'thumbs.db' ||
        lower === 'desktop.ini' ||
        lower === '.keep' ||
        lower.endsWith('.fcbak')
      ) {
        return false;
      }
      return true;
    });
    setUploadFileList(arr);

    // 若處於「建立新模板套組」且名稱尚未填寫，自動帶入 ZIP 檔名或外層資料夾名稱
    if (uploadTemplateMode === 'create_new' && !uploadNewTplName.trim() && arr.length > 0) {
      const first = arr[0] as File & { webkitRelativePath?: string };
      if (first.name.toLowerCase().endsWith('.zip')) {
        const base = first.name.replace(/\.zip$/i, '').replace(/^範例模板_/, '');
        if (base) setUploadNewTplName(base);
      } else if (first.webkitRelativePath) {
        const outer = first.webkitRelativePath.split('/')[0];
        if (outer && !/^[0-5][\.\s、_-]/.test(outer)) {
          setUploadNewTplName(outer.replace(/^範例模板_/, ''));
        }
      }
    }
  };

  // 資料夾直傳模式下，即時預覽偵測到的 0~5 各階段檔案數
  const packPreviewSummary = useMemo(() => {
    if (uploadMethod !== 'template_pack' || uploadFileList.length === 0) return null;
    const isZipMode = uploadFileList.some(f => f.name.toLowerCase().endsWith('.zip'));
    if (isZipMode) {
      return { isZipMode: true, counts: {} as Record<string, number> };
    }
    const counts: Record<string, number> = {};
    uploadFileList.forEach(f => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      const parts = rel.split('/').filter(Boolean);
      const stagePart = parts.slice(0, -1).find(seg => /^[0-5][\.\s、_-]/.test(seg));
      let key = '自動依檔名歸類';
      if (stagePart) {
        if (stagePart.startsWith('0')) key = '0.設計規範';
        else if (stagePart.startsWith('1')) key = '1.收方與模配';
        else if (stagePart.startsWith('2')) key = '2.簽證圖';
        else if (stagePart.startsWith('3')) key = '3.拆料圖';
        else if (stagePart.startsWith('4')) key = '4.機電相關圖';
        else if (stagePart.startsWith('5')) key = '5.其他補充資料';
      }
      counts[key] = (counts[key] || 0) + 1;
    });
    return { isZipMode: false, counts };
  }, [uploadMethod, uploadFileList]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadFileList.length === 0) {
      alert(
        uploadMethod === 'template_pack'
          ? '請選擇放好圖檔的「.zip 壓縮檔」或「整個範例模板資料夾」'
          : '請先選擇要上傳的圖說或母版檔案（支援多選批次上傳）'
      );
      return;
    }
    const isDisc = isDisciplineCategory(uploadCategoryId);
    if (!isDisc && uploadTemplateMode === 'create_new' && !uploadNewTplName.trim() && uploadMethod !== 'template_pack') {
      alert('請輸入要新建的「範例模板套組名稱」');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      uploadFileList.forEach(f => {
        formData.append('files', f);
      });
      formData.append('categoryId', uploadCategoryId);
      formData.append('note', uploadNote);

      if (!isDisc) {
        if (uploadTemplateMode === 'create_new') {
          formData.append('newTemplateName', uploadNewTplName.trim());
          formData.append('newTemplateCapacity', uploadNewTplCapacity.trim());
          formData.append('newTemplateStructure', uploadNewTplStructure.trim());
        } else if (uploadTemplateId) {
          formData.append('templateId', uploadTemplateId);
        }
      }

      if (!isDisc && uploadMethod === 'template_pack') {
        const relPaths = uploadFileList.map(
          f => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name
        );
        formData.append('relativePaths', JSON.stringify(relPaths));

        const res = await axios.post('/api/knowledge-base/upload-template-pack', formData, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
          },
        });

        await fetchKb();
        setShowUploadModal(false);
        setSelectedCategoryId(uploadCategoryId);
        setSelectedFolderKey('ALL');
        setActiveTab('FILES');
        if (res.data?.templateId) {
          setSelectedTemplateId(res.data.templateId);
        }
        const summaryObj = (res.data?.stageSummary || {}) as Record<string, number>;
        const summaryLines = Object.entries(summaryObj)
          .map(([k, v]) => `  • ${k}：${v} 份`)
          .join('\n');
        alert(`${res.data?.message || '整包自動歸檔完成！'}\n\n各階段自動歸檔統計：\n${summaryLines}`);
        return;
      }

      formData.append('folderKey', uploadFolderKey);
      formData.append('subFolder', uploadSubFolder);
      if (isDisciplineCategory(uploadCategoryId)) {
        formData.append('parentProductId', activeProductId);
      }

      const res = await axios.post('/api/knowledge-base/upload', formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      });
      setShowUploadModal(false);
      setSelectedCategoryId(uploadCategoryId);
      setSelectedFolderKey('ALL');
      setActiveTab('FILES');
      await fetchKb();
      if (res.data?.templateId) {
        setSelectedTemplateId(res.data.templateId);
      }
    } catch (err: any) {
      alert(err?.response?.data?.error || '上傳失敗，請稍後再試');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteCustomFile = async (file: KnowledgeFileItem) => {
    const confirmMsg = file.isCustomUpload
      ? `確定要刪除自訂上傳的母版檔案「${file.name}」嗎？`
      : `【最高權限管理員】確定要永久刪除設計庫檔案「${file.name}」嗎？此操作無法復原。`;
    if (!window.confirm(confirmMsg)) return;
    try {
      if (file.isCustomUpload) {
        await axios.delete(`/api/knowledge-base/upload/${encodeURIComponent(file.id)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      } else {
        await axios.delete(`/api/knowledge-base/file?path=${encodeURIComponent(file.relativePath)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      await fetchKb();
    } catch (err: any) {
      alert(err?.response?.data?.error || '刪除失敗');
    }
  };

  const handleDownloadFile = (file: KnowledgeFileItem) => {
    const url = `/api/knowledge-base/file?path=${encodeURIComponent(file.relativePath)}&download=1`;
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', file.name);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  // 打包下載指定模板（或該產品全模板）之完整實體檔案 ZIP（嚴格保留 0.設計規範 ~ 5.其他補充資料 結構）
  const handleExportTemplateZip = async (
    productCatId: IndependentCategoryId,
    templateId: string,
    label: string
  ) => {
    const key = `${productCatId}:${templateId}`;
    setExportingZipKey(key);
    try {
      const res = await axios.get('/api/knowledge-base/export-zip', {
        params: { category: productCatId, templateId },
        responseType: 'blob',
        headers: { Authorization: `Bearer ${token}` },
      });
      const blob = new Blob([res.data], { type: 'application/zip' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      const safeLabel = label.replace(/[\\/:"*?<>|]/g, '_');
      link.setAttribute('download', `${safeLabel}.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err: any) {
      let msg = '打包下載模板失敗';
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed?.error) msg = parsed.error;
        } catch {}
      } else if (err?.response?.data?.error) {
        msg = err.response.data.error;
      }
      alert(msg);
    } finally {
      setExportingZipKey(null);
    }
  };

  const getPreviewUrl = (file: KnowledgeFileItem) =>
    `/api/knowledge-base/file?path=${encodeURIComponent(file.relativePath)}&download=0`;

  // 統計各分類檔案數量與模板套數
  const categoryFileCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    SOLAR_PRODUCTS.forEach(p => {
      counts[p.id] = 0;
    });
    ENGINEERING_DISCIPLINES.forEach(d => {
      counts[d.id] = 0;
    });
    allFiles.forEach(f => {
      if (f.categoryId && counts[f.categoryId] !== undefined) {
        counts[f.categoryId]++;
      }
    });
    return counts;
  }, [allFiles]);

  const categoryTemplateCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    SOLAR_PRODUCTS.forEach(p => {
      counts[p.id] = 0;
    });
    templates.forEach(t => {
      if (counts[t.categoryId] !== undefined) {
        counts[t.categoryId]++;
      }
    });
    return counts;
  }, [templates]);

  // 當前產品底下的「土木 / 鋼構 / 機電」專屬檔案數
  const activeProductDisciplineCounts = useMemo(() => {
    const counts: Record<EngineeringDisciplineId, number> = { CIVIL: 0, STEEL: 0, MEP: 0 };
    allFiles.forEach(f => {
      if (
        (f.categoryId === 'CIVIL' || f.categoryId === 'STEEL' || f.categoryId === 'MEP') &&
        (f.parentProductId || 'sport_court') === activeProductId
      ) {
        counts[f.categoryId]++;
      }
    });
    return counts;
  }, [allFiles, activeProductId]);

  // 當前產品底下的 0~5 模板檔案清單
  const activeProductFiles = useMemo(
    () => allFiles.filter(f => f.categoryId === activeProductId),
    [allFiles, activeProductId]
  );

  // 該分類底下（若選中土木/鋼構/機電則自動限定在目前產品 activeProductId 之下）的檔案清單
  const categoryAllFiles = useMemo(() => {
    if (isCurrentDiscipline) {
      return allFiles.filter(
        f => f.categoryId === selectedCategoryId && (f.parentProductId || 'sport_court') === activeProductId
      );
    }
    return activeProductFiles;
  }, [allFiles, selectedCategoryId, isCurrentDiscipline, activeProductId, activeProductFiles]);

  const categoryScopedFiles = useMemo(() => {
    if (isCurrentDiscipline || selectedTemplateId === 'ALL') {
      return categoryAllFiles;
    }
    return categoryAllFiles.filter(f => f.templateId === selectedTemplateId);
  }, [categoryAllFiles, isCurrentDiscipline, selectedTemplateId]);

  const templateFileCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    activeProductFiles.forEach(f => {
      if (f.templateId) {
        map[f.templateId] = (map[f.templateId] || 0) + 1;
      }
    });
    return map;
  }, [activeProductFiles]);

  const filteredFiles = useMemo(() => {
    return categoryScopedFiles.filter(f => {
      if (selectedFolderKey !== 'ALL' && f.folderKey !== selectedFolderKey) return false;
      if (selectedFileExt !== 'ALL' && f.ext !== selectedFileExt) return false;
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        return (
          f.name.toLowerCase().includes(q) ||
          f.folderKey.toLowerCase().includes(q) ||
          f.subFolder.toLowerCase().includes(q) ||
          f.typeCategory.toLowerCase().includes(q) ||
          (f.templateName && f.templateName.toLowerCase().includes(q)) ||
          (f.note && f.note.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [categoryScopedFiles, selectedFolderKey, selectedFileExt, searchQuery]);

  const extCounts = useMemo(() => {
    const map: Record<string, number> = {};
    categoryScopedFiles.forEach(f => {
      map[f.ext] = (map[f.ext] || 0) + 1;
    });
    return map;
  }, [categoryScopedFiles]);

  const getExtBadgeClass = (ext: string) => {
    switch (ext) {
      case 'PDF':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'DWG':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'XLSX':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'DOCX':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'PNG':
      case 'JPG':
        return 'bg-sky-100 text-sky-800 border-sky-200';
      case 'FCStd':
      case 'STEP':
      case 'SKP':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'CSV':
        return 'bg-teal-100 text-teal-800 border-teal-300';
      case 'PY':
      case 'MD':
        return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const activeTemplateObj = useMemo(
    () =>
      selectedTemplateId !== 'ALL'
        ? categoryTemplates.find(t => t.id === selectedTemplateId) || null
        : null,
    [categoryTemplates, selectedTemplateId]
  );

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600" />
          <p className="text-slate-500 text-sm font-bold">載入設計知識庫與多模板 3D 模擬中心...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* 頂部主視覺 Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-indigo-500/30 border border-indigo-400/40 rounded-full text-xs font-extrabold text-indigo-200 flex items-center gap-1.5">
                <Sparkles size={13} /> 設計知識庫 × 3D 模擬器（六大產品多套範例模板架構 & 三大工程專區）
              </span>
              <span className="px-3 py-1 bg-emerald-500/20 border border-emerald-400/30 rounded-full text-xs font-bold text-emerald-200">
                目前檢視：【{currentCategoryTitle}】
                {!isCurrentDiscipline && `（${categoryTemplates.length} 套模板 · ${categoryAllFiles.length} 份檔案）`}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              設計知識庫與 3D 模擬器 — 多模板圖說母版中心
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              依序分為<strong>「1.風雨球場、2.地面型、3.屋頂棚架型、4.屋頂平舖型、5.農電共生、6.魚電共生（室外型／室內型）」</strong>六大產品，且<strong>每一種產品皆支援建立與切換多套不同型式的範例模板套組</strong>（例如多種不同跨距或屋頂型式的風雨球場模板）。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!isCurrentDiscipline && (
              <button
                type="button"
                onClick={() => handleDownloadTemplateZip(selectedCategoryId)}
                className="px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-lg shadow-sky-950/30 transition-all cursor-pointer"
                title="下載內含 0.設計規範 ~ 5.其他補充資料 六大空白資料夾的標準範例模板.zip"
              >
                <Download size={16} /> 下載範例模板.zip
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                handleOpenUploadForCategory(
                  selectedCategoryId,
                  selectedTemplateId,
                  undefined,
                  isCurrentDiscipline ? 'single_folder' : 'template_pack'
                )
              }
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg shadow-emerald-950/30 transition-all cursor-pointer"
            >
              <Upload size={16} />{' '}
              {isCurrentDiscipline ? `上傳【${currentCategoryShortName}】母版` : '依模板整包上傳 / 歸檔'}
            </button>
            {!isCurrentDiscipline && (
              <button
                type="button"
                onClick={() => handleOpenNewTemplateModal(selectedCategoryId)}
                className="px-3.5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-lg shadow-indigo-950/30 transition-all cursor-pointer"
              >
                <FolderPlus size={16} /> 新增空模板
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSixProductsDiagramModal(true)}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ImageIcon size={16} className="text-sky-300" /> 六大產品示意圖
            </button>
            {isCurrentDiscipline ? (
              <button
                type="button"
                onClick={() => setDiscipline3DModalTarget(selectedCategoryId as EngineeringDisciplineId)}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg shadow-orange-900/30 transition-all cursor-pointer"
              >
                <Box size={16} /> 啟動【{currentCategoryShortName}】3D 互動演示 ➔
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/simulators/solar?product=${selectedCategoryId}${
                      selectedTemplateId !== 'ALL' ? `&template=${encodeURIComponent(selectedTemplateId)}` : ''
                    }`
                  )
                }
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg shadow-orange-900/30 transition-all cursor-pointer"
              >
                <Zap size={16} fill="currentColor" /> 啟動【{currentCategoryShortName}】3D 模擬器 ➔
              </button>
            )}
          </div>
        </div>
      </div>

      {/* =====================================================================
          第一區：六大太陽能系統產品分類（1.風雨球場 ~ 6.魚電共生[室外/室內]）
      ===================================================================== */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-800 flex items-center gap-2">
              <Box size={20} className="text-indigo-600" />
              一、六大太陽能系統產品分類（各產品獨立歸檔・支援多套範例模板）
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              1.風雨球場 ｜ 2.地面型 ｜ 3.屋頂棚架型 ｜ 4.屋頂平舖型 ｜ 5.農電共生 ｜ 6.魚電共生（細分為室外型及室內型）
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {TOP_SOLAR_PRODUCT_GROUPS.map(grp => {
            const isFishGroup = Boolean(grp.subTypes && grp.subTypes.length > 0);
            const effectiveLeafId: ProductTypeId = isFishGroup ? activeFishSubType : grp.defaultId;
            const leafSpec = SOLAR_PRODUCTS.find(p => p.id === effectiveLeafId) || SOLAR_PRODUCTS[0];

            const isSelected = isFishGroup
              ? activeProductId === 'fish_outdoor' || activeProductId === 'fish_indoor'
              : activeProductId === grp.defaultId;

            const totalFilesForCard = isFishGroup
              ? (categoryFileCounts.fish_outdoor || 0) + (categoryFileCounts.fish_indoor || 0)
              : categoryFileCounts[grp.defaultId] || 0;

            const totalTplsForCard = isFishGroup
              ? (categoryTemplateCounts.fish_outdoor || 0) + (categoryTemplateCounts.fish_indoor || 0)
              : categoryTemplateCounts[grp.defaultId] || 0;

            return (
              <div
                key={grp.groupCode}
                onClick={() => {
                  setActiveProductId(effectiveLeafId);
                  setSelectedCategoryId(effectiveLeafId);
                  setSelectedFolderKey('ALL');
                }}
                className={`rounded-xl border-2 p-3.5 transition-all cursor-pointer flex flex-col justify-between relative overflow-hidden group ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20 shadow-md -translate-y-0.5'
                    : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-black text-white bg-gradient-to-br ${grp.badgeColor} shadow-2xs shrink-0`}
                    >
                      {grp.groupCode}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                        totalFilesForCard > 0 || totalTplsForCard > 0
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {totalTplsForCard > 0 ? `${totalTplsForCard}套模板 · ` : ''}檔案({totalFilesForCard})
                    </span>
                  </div>

                  <h3 className="font-extrabold text-sm sm:text-base text-slate-800 group-hover:text-indigo-700 transition-colors">
                    {grp.name}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{grp.subtitle}</p>

                  {/* 第 6 項「魚電共生」：內建「室外型 / 室內型」細分切換器 */}
                  {isFishGroup && grp.subTypes && (
                    <div className="mt-2 grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200/80">
                      {grp.subTypes.map(sub => {
                        const isSubActive =
                          (activeProductId === 'fish_outdoor' || activeProductId === 'fish_indoor')
                            ? activeProductId === sub.id
                            : activeFishSubType === sub.id;
                        const subCount = categoryFileCounts[sub.id] || 0;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              setActiveFishSubType(sub.id as 'fish_outdoor' | 'fish_indoor');
                              setActiveProductId(sub.id);
                              setSelectedCategoryId(sub.id);
                              setSelectedFolderKey('ALL');
                            }}
                            className={`py-1 px-1 rounded text-[10px] font-extrabold transition-all cursor-pointer truncate ${
                              isSubActive
                                ? 'bg-indigo-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-white hover:text-indigo-700'
                            }`}
                            title={`${sub.label}（${subCount} 份檔案）`}
                          >
                            {sub.label} ({subCount})
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-2.5 pt-2 border-t border-slate-200/70 text-[11px] text-slate-600 space-y-0.5">
                    <div className="truncate">
                      <strong className="text-slate-700">應用：</strong>
                      {grp.application}
                    </div>
                    <div className="truncate">
                      <strong className="text-slate-700">預設：</strong>滴水 {leafSpec.defaultDripHeight}m / 傾角{' '}
                      {leafSpec.defaultTiltAngle}°
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-center justify-between gap-1">
                  <span className="text-[11px] font-extrabold text-indigo-700 truncate">
                    {isSelected
                      ? isFishGroup
                        ? `● ${activeProductId === 'fish_indoor' ? '室內型' : '室外型'}`
                        : '● 目前檢視中'
                      : '切換至此產品'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleOpenUploadForCategory(effectiveLeafId);
                      }}
                      className="p-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md transition-colors cursor-pointer"
                      title={`上傳 ${leafSpec.name} 範例檔案`}
                    >
                      <Upload size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        navigate(`/simulators/solar?product=${effectiveLeafId}`);
                      }}
                      className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[10px] font-extrabold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                      title={`開啟 ${leafSpec.name} 3D 排佈模擬器`}
                    >
                      <Zap size={11} /> 3D 模擬
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ★ 當前產品之「多套範例模板套組選擇與管理區」（永遠顯示在六大產品下方，並支援各模板 0~5 結構打包下載） */}
        <div className="mt-2 pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-extrabold">
                📚 【{activeProductTitle}】範例模板套組庫
              </span>
              <span className="text-xs text-slate-600">
                同一產品可建立多套不同跨距、結構或併網型式的範例模板，並支援依「0.設計規範 ~ 5.其他補充資料」原結構一鍵打包下載
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeProductId === 'fish_outdoor' || activeProductId === 'fish_indoor' ? (
                <div className="flex items-center gap-1 bg-sky-50 border border-sky-200 p-1 rounded-lg text-xs">
                  <span className="font-bold text-sky-900 px-1.5">魚電細分：</span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveProductId('fish_outdoor');
                      setSelectedCategoryId('fish_outdoor');
                    }}
                    className={`px-2.5 py-1 rounded font-extrabold cursor-pointer transition-colors ${
                      activeProductId === 'fish_outdoor'
                        ? 'bg-sky-600 text-white'
                        : 'text-sky-800 hover:bg-white'
                    }`}
                  >
                    🌊 室外型 ({categoryFileCounts.fish_outdoor || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveProductId('fish_indoor');
                      setSelectedCategoryId('fish_indoor');
                    }}
                    className={`px-2.5 py-1 rounded font-extrabold cursor-pointer transition-colors ${
                      activeProductId === 'fish_indoor'
                        ? 'bg-teal-600 text-white'
                        : 'text-teal-800 hover:bg-white'
                    }`}
                  >
                    🏠 室內型 ({categoryFileCounts.fish_indoor || 0})
                  </button>
                </div>
              ) : null}

              {perm.canCreate && (
                <button
                  type="button"
                  onClick={() => handleOpenNewTemplateModal(activeProductId)}
                  className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-extrabold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus size={14} /> 新增一套【{activeProductSpec.name}】範例模板
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 全部模板總覽卡片 */}
            <div
              onClick={() => {
                setSelectedCategoryId(activeProductId);
                setSelectedTemplateId('ALL');
              }}
              className={`rounded-xl border p-3.5 cursor-pointer transition-all flex flex-col justify-between ${
                !isCurrentDiscipline && selectedTemplateId === 'ALL'
                  ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20 shadow-2xs'
                  : 'border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-white'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-extrabold">
                    全部模板總覽
                  </span>
                  <span className="text-[11px] font-mono font-bold text-slate-600">
                    共 {categoryTemplates.length} 套 · {activeProductFiles.length} 檔
                  </span>
                </div>
                <div className="font-extrabold text-sm text-slate-800 mt-1">
                  檢視【{activeProductSpec.name}】所有模板圖檔
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  合併顯示此產品底下所有範例模板套組的檔案，或一鍵打包下載整類完整結構 ZIP。
                </p>
              </div>
              <div className="mt-2.5 pt-2 border-t border-slate-200/70 flex items-center justify-between gap-1">
                <span className="text-[11px] font-extrabold text-indigo-700">
                  {!isCurrentDiscipline && selectedTemplateId === 'ALL' ? '● 目前顯示全部模板' : '點擊顯示全部模板'}
                </span>
                <button
                  type="button"
                  disabled={exportingZipKey === `${activeProductId}:ALL`}
                  onClick={e => {
                    e.stopPropagation();
                    handleExportTemplateZip(activeProductId, 'ALL', `${activeProductTitle}_全模板圖說包`);
                  }}
                  className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  title="打包下載此產品全部模板（含 0~5 完整資料夾結構）"
                >
                  <Download size={11} /> {exportingZipKey === `${activeProductId}:ALL` ? '打包中...' : '整類打包'}
                </button>
              </div>
            </div>

            {/* 各套獨立範例模板卡片 */}
            {categoryTemplates.map((tpl, idx) => {
              const isTplSelected = !isCurrentDiscipline && selectedTemplateId === tpl.id;
              const tplCount = templateFileCountMap[tpl.id] || 0;
              const zipKey = `${activeProductId}:${tpl.id}`;
              const isPackingThis = exportingZipKey === zipKey;
              return (
                <div
                  key={tpl.id}
                  onClick={() => {
                    setSelectedCategoryId(activeProductId);
                    setSelectedTemplateId(tpl.id);
                  }}
                  className={`rounded-xl border p-3.5 cursor-pointer transition-all flex flex-col justify-between ${
                    isTplSelected
                      ? 'border-indigo-600 bg-indigo-50/80 ring-2 ring-indigo-500/25 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5 mb-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                          tpl.isBuiltIn
                            ? 'bg-indigo-600 text-white'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        模板 #{idx + 1} {tpl.isBuiltIn ? '(標準母版)' : '(自訂擴充)'}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-extrabold">
                          {tplCount} 份圖檔
                        </span>
                        {!tpl.isBuiltIn && perm.canDelete && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleDeleteTemplatePack(tpl);
                            }}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                            title="刪除此自訂模板套組"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="font-extrabold text-sm text-slate-800 leading-snug line-clamp-2" title={tpl.name}>
                      {tpl.shortName || tpl.name}
                    </div>

                    {(tpl.capacityKw || tpl.structureType) && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {tpl.capacityKw && (
                          <span className="px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded text-[10px] font-bold">
                            ⚡ {tpl.capacityKw}
                          </span>
                        )}
                        {tpl.structureType && (
                          <span className="px-1.5 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded text-[10px] font-bold truncate max-w-full">
                            🏗️ {tpl.structureType}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500 mt-1.5 line-clamp-2">{tpl.summary}</p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-extrabold text-indigo-700 truncate">
                      {isTplSelected ? '● 目前檢視此模板' : '切換至此模板'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isPackingThis}
                        onClick={e => {
                          e.stopPropagation();
                          handleExportTemplateZip(activeProductId, tpl.id, `${activeProductTitle}_${tpl.shortName || tpl.name}`);
                        }}
                        className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="打包下載此模板（含 0.設計規範 ~ 5.其他補充資料 完整結構）"
                      >
                        <Download size={11} /> {isPackingThis ? '打包中' : '打包下載'}
                      </button>
                      {perm.canCreate && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleOpenUploadForCategory(activeProductId, tpl.id);
                          }}
                          className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[10px] font-extrabold flex items-center gap-1 cursor-pointer"
                          title="上傳圖檔至此模板套組"
                        >
                          <Upload size={11} /> 傳圖
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          navigate(
                            `/simulators/solar?product=${activeProductId}&template=${encodeURIComponent(tpl.id)}`
                          );
                        }}
                        className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <Zap size={11} /> 3D
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* 快速新增下一套模板虛線卡片 */}
            {perm.canCreate && (
              <button
                type="button"
                onClick={() => handleOpenNewTemplateModal(activeProductId)}
                className="rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 p-4 flex flex-col items-center justify-center gap-1.5 text-slate-500 hover:text-indigo-700 transition-all cursor-pointer min-h-[136px]"
              >
                <FolderPlus size={22} />
                <span className="text-xs font-extrabold">＋ 新增【{activeProductSpec.name}】新模板套組</span>
                <span className="text-[11px] text-slate-400 text-center">
                  例如不同跨距、屋面或新案場標準圖組
                </span>
              </button>
            )}
          </div>
        </div>

        {/* ★ 隸屬於當前六大產品之下的「三大工程專業項目（土木工程 × 鋼構工程 × 機電工程）」 */}
        <div className="mt-2 pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-xs font-extrabold flex items-center gap-1.5">
                <Layers size={14} /> 【{activeProductTitle}】三大工程專業項目（土木 × 鋼構 × 機電）
              </span>
              <span className="text-xs text-slate-500">
                點擊卡片即可檢視【{activeProductSpec.name}】專屬之土木、鋼構或機電圖說母版與 3D 工程演示
              </span>
            </div>
            {isCurrentDiscipline && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId(activeProductId);
                  setSelectedFolderKey('ALL');
                }}
                className="px-3 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-extrabold cursor-pointer"
              >
                ← 返回【{activeProductSpec.name}】0~5 階段模板圖檔
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {ENGINEERING_DISCIPLINES.map(disc => {
              const isSelected = selectedCategoryId === disc.id;
              const count = activeProductDisciplineCounts[disc.id] || 0;
              const iconEmoji = disc.id === 'CIVIL' ? '🧱' : disc.id === 'STEEL' ? '🏗️' : '⚡';

              return (
                <div
                  key={disc.id}
                  onClick={() => {
                    if (isSelected) {
                      setSelectedCategoryId(activeProductId);
                    } else {
                      setSelectedCategoryId(disc.id);
                    }
                    setSelectedFolderKey('ALL');
                  }}
                  className={`rounded-xl border-2 p-4 transition-all cursor-pointer flex flex-col justify-between relative overflow-hidden ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20 shadow-md -translate-y-0.5'
                      : 'border-slate-200 bg-slate-50/40 hover:border-indigo-300 hover:bg-white'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-xs font-black text-white bg-gradient-to-r ${disc.badgeColor} shadow-2xs`}
                      >
                        {iconEmoji} {disc.code} 類｜{disc.name}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                          count > 0
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        專屬檔案 ({count})
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{disc.summary}</p>

                    <div className="pt-1 flex flex-wrap gap-1.5">
                      {disc.checkpoints.map((cp, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[11px] font-bold truncate max-w-full"
                        >
                          • {cp.title.replace(/^\d+\.\s*/, '')}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-3.5 pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-indigo-700">
                      {isSelected ? `● 檢視【${activeProductSpec.name}・${disc.name}】` : `檢視【${activeProductSpec.name}】此工項`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {perm.canCreate && (
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleOpenUploadForCategory(disc.id);
                          }}
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-extrabold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Upload size={12} /> 上傳母版
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setDiscipline3DModalTarget(disc.id);
                        }}
                        className={`px-3 py-1.5 bg-gradient-to-r ${disc.badgeColor} hover:opacity-90 text-white rounded-lg text-xs font-extrabold flex items-center gap-1 shadow-sm transition-all cursor-pointer`}
                      >
                        <Box size={13} /> 3D 演示
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 當前選中分類／範例模板的設計重點提示與快捷操作列 */}
      <div className="p-4 bg-gradient-to-r from-indigo-50/90 via-blue-50/60 to-slate-50 border border-indigo-200/80 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5 flex-1 min-w-[260px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded-md text-xs font-extrabold">
              目前分類：{currentCategoryTitle}
            </span>
            {activeTemplateObj && (
              <span className="px-2.5 py-0.5 bg-emerald-600 text-white rounded-md text-xs font-extrabold">
                檢視模板：{activeTemplateObj.shortName}
              </span>
            )}
            <span className="text-xs font-extrabold text-slate-800">
              {activeTemplateObj ? activeTemplateObj.name : currentCategoryKb.benchmarkCase}
            </span>
          </div>
          {activeTemplateObj ? (
            <p className="text-xs text-slate-700 leading-relaxed">{activeTemplateObj.summary}</p>
          ) : (
            <ul className="text-xs text-slate-700 space-y-1 list-disc list-inside">
              {currentCategoryKb.keyPoints.map((pt, i) => (
                <li key={i}>{pt}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isCurrentDiscipline && (
            <button
              type="button"
              disabled={exportingZipKey === `${activeProductId}:${selectedTemplateId}`}
              onClick={() =>
                handleExportTemplateZip(
                  activeProductId,
                  selectedTemplateId,
                  activeTemplateObj
                    ? `${activeProductTitle}_${activeTemplateObj.shortName}`
                    : `${activeProductTitle}_全模板圖說包`
                )
              }
              className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />{' '}
              {exportingZipKey === `${activeProductId}:${selectedTemplateId}`
                ? '打包壓縮中...'
                : activeTemplateObj
                ? `打包下載【${activeTemplateObj.shortName}】(.zip)`
                : `打包下載【${activeProductSpec.name}】全模板 (.zip)`}
            </button>
          )}
          {perm.canCreate && (
            <button
              type="button"
              onClick={() => handleOpenUploadForCategory(selectedCategoryId, selectedTemplateId)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Upload size={14} /> 上傳圖檔至{activeTemplateObj ? `【${activeTemplateObj.shortName}】` : `【${currentCategoryShortName}】`}
            </button>
          )}
          {isCurrentDiscipline ? (
            <button
              type="button"
              onClick={() => setDiscipline3DModalTarget(selectedCategoryId as EngineeringDisciplineId)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Box size={14} /> 啟動【{currentCategoryShortName}】3D 工程演示 ➔
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                navigate(
                  `/simulators/solar?product=${selectedCategoryId}${
                    selectedTemplateId !== 'ALL' ? `&template=${encodeURIComponent(selectedTemplateId)}` : ''
                  }`
                )
              }
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Zap size={14} /> 進入【{currentCategoryShortName}】3D 模擬器 ➔
            </button>
          )}
        </div>
      </div>

      {/* 知識庫子分頁導覽列 */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-2 flex gap-1.5 overflow-x-auto">
        {[
          {
            id: 'FILES',
            label: `📂 【${currentCategoryShortName}${activeTemplateObj ? `・${activeTemplateObj.shortName}` : ''}】圖說檔案下載 (${categoryScopedFiles.length})`,
            icon: FolderOpen,
          },
          { id: 'SPECS', label: `📐 【${currentCategoryShortName}】基準規格與 SOP`, icon: Compass },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === tab.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* =====================================================================
          TAB 1: 圖說檔案下載中心（支援依模板套組與設計階段雙重篩選）
      ===================================================================== */}
      {activeTab === 'FILES' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={`在【${currentCategoryShortName}】圖說與模板中搜尋檔名、階段或備註...`}
                  className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedFileExt('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                    selectedFileExt === 'ALL'
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  全部格式 ({categoryScopedFiles.length})
                </button>
                {Object.entries(extCounts).map(([ext, count]) => (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => setSelectedFileExt(ext === selectedFileExt ? 'ALL' : ext)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                      selectedFileExt === ext
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : `${getExtBadgeClass(ext)} hover:opacity-85`
                    }`}
                  >
                    .{ext} ({count})
                  </button>
                ))}
              </div>
            </div>

            {!isCurrentDiscipline && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-500 mr-1">依設計階段篩選：</span>
                <button
                  type="button"
                  onClick={() => setSelectedFolderKey('ALL')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    selectedFolderKey === 'ALL'
                      ? 'bg-indigo-100 text-indigo-800 font-extrabold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  顯示全部階段 ({categoryScopedFiles.length})
                </button>
                {folders.map(fd => {
                  const countInCat = categoryScopedFiles.filter(f => f.folderKey === fd.key).length;
                  return (
                    <button
                      key={fd.key}
                      type="button"
                      onClick={() => setSelectedFolderKey(fd.key === selectedFolderKey ? 'ALL' : fd.key)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                        selectedFolderKey === fd.key
                          ? 'bg-indigo-100 text-indigo-800 font-extrabold'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {fd.key} ({countInCat})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {categoryScopedFiles.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
                <FolderOpen size={28} />
              </div>
              <div className="space-y-1 max-w-lg mx-auto">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-800">
                  {activeTemplateObj
                    ? `模板【${activeTemplateObj.name}】目前尚無上傳檔案`
                    : `【${currentCategoryTitle}】目前尚無範例模板圖檔`}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  可點擊下方按鈕一次選取多個圖檔（.dwg / .pdf / .xlsx 等）批次上傳至此範例模板套組；日後亦可為【{currentCategoryShortName}】新增多套不同型式的模板！
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {!isCurrentDiscipline && !activeTemplateObj && (
                  <button
                    type="button"
                    onClick={() => handleOpenNewTemplateModal(selectedCategoryId)}
                    className="px-4 py-2.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-300 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-2xs cursor-pointer"
                  >
                    <FolderPlus size={16} /> 先建立新範例模板套組
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenUploadForCategory(selectedCategoryId, selectedTemplateId)}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <Upload size={16} /> 批次上傳圖說母版檔案
                </button>
                {isCurrentDiscipline ? (
                  <button
                    type="button"
                    onClick={() => setDiscipline3DModalTarget(selectedCategoryId as EngineeringDisciplineId)}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Box size={16} /> 開啟【{currentCategoryShortName}】3D 互動演示
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate(`/simulators/solar?product=${selectedCategoryId}`)}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Zap size={16} /> 開啟【{currentCategoryShortName}】3D 排佈模擬器
                  </button>
                )}
              </div>
            </div>
          ) : isCurrentDiscipline ? (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-50 via-indigo-50/30 to-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded-md text-xs font-extrabold">
                      工程知識庫
                    </span>
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-800">
                      【{currentCategoryTitle}】知識庫圖說與母版清單
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{currentCategoryKb.benchmarkCase}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                    共 {filteredFiles.length} 個知識庫檔案
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenUploadForCategory(selectedCategoryId)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload size={13} /> 批次上傳檔案
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredFiles.map(file => (
                  <div
                    key={file.id}
                    className="p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 hover:bg-indigo-50/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-black font-mono border shrink-0 min-w-[54px] text-center ${getExtBadgeClass(
                          file.ext
                        )}`}
                      >
                        .{file.ext}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-800 break-all" title={file.name}>
                            {file.name}
                          </span>
                          <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[10px] font-extrabold">
                            {currentCategoryShortName} 知識庫
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-0.5">
                          <span>類型：{file.typeCategory}</span>
                          <span>大小：{formatFileSize(file.sizeBytes)}</span>
                          {file.note && <span className="text-indigo-600 font-semibold">說明：{file.note}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {perm.canDelete && (file.isCustomUpload || perm.isManager || isSuperAdmin) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomFile(file)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                          title={file.isCustomUpload ? '刪除此檔案' : '刪除設計庫母版檔案'}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                      {file.previewable && (
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="px-3 py-1.5 bg-white border border-slate-300 hover:border-indigo-400 hover:text-indigo-600 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                        >
                          <Eye size={14} /> 線上預覽
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownloadFile(file)}
                        className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                      >
                        <Download size={14} /> 下載檔案
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* 六大太陽能產品：依設計階段分組顯示當前模板（或全部模板）之檔案 */
            <div className="space-y-5">
              {folders
                .filter(fd => selectedFolderKey === 'ALL' || fd.key === selectedFolderKey)
                .map(fd => {
                  const folderFilteredFiles = filteredFiles.filter(f => f.folderKey === fd.key);
                  const shouldAlwaysShowStage =
                    !searchQuery.trim() && selectedFileExt === 'ALL';
                  if (folderFilteredFiles.length === 0 && !shouldAlwaysShowStage) {
                    return null;
                  }

                  return (
                    <div
                      key={fd.key}
                      className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden"
                    >
                      <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-50 via-indigo-50/30 to-slate-50 border-b border-slate-200">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded-md text-xs font-extrabold">
                                {fd.badge}
                              </span>
                              <h3 className="text-base sm:text-lg font-extrabold text-slate-800">{fd.title}</h3>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">{fd.subtitle}</p>
                          </div>
                          <span className="text-xs font-mono font-bold text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                            共 {folderFilteredFiles.length} 個檔案
                          </span>
                        </div>

                        {fd.checkPoint && (
                          <div className="mt-3 p-2.5 bg-amber-50/80 border border-amber-200/80 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                            <CheckCircle2 size={15} className="text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <strong className="font-extrabold">本階段設計檢核點：</strong>
                              {fd.checkPoint}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="divide-y divide-slate-100">
                        {folderFilteredFiles.length === 0 ? (
                          <div className="p-6 text-center bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3">
                            <div className="text-xs text-slate-500 text-left">
                              目前此階段（<strong className="text-slate-700">{fd.title}</strong>）尚無上傳檔案，可點擊右側按鈕直接上傳規範或圖說文件。
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenUploadForCategory(selectedCategory, selectedTemplateId, fd.key)
                              }
                              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
                            >
                              <Upload size={14} /> 上傳至 {fd.key}
                            </button>
                          </div>
                        ) : (
                          folderFilteredFiles.map(file => (
                          <div
                            key={file.id}
                            className="p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 hover:bg-indigo-50/30 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span
                                className={`px-2.5 py-1 rounded-lg text-xs font-black font-mono border shrink-0 min-w-[54px] text-center ${getExtBadgeClass(
                                  file.ext
                                )}`}
                              >
                                .{file.ext}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-sm text-slate-800 break-all" title={file.name}>
                                    {file.name}
                                  </span>
                                  {file.templateName && (
                                    <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 border border-indigo-200 rounded text-[10px] font-extrabold">
                                      📚 模板：{file.templateName}
                                    </span>
                                  )}
                                  {file.isCustomUpload && (
                                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-[10px] font-extrabold">
                                      ★ 自訂上傳
                                    </span>
                                  )}
                                  {file.subFolder && (
                                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[11px] font-bold">
                                      子目錄：{file.subFolder}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-0.5">
                                  <span>類型：{file.typeCategory}</span>
                                  <span>大小：{formatFileSize(file.sizeBytes)}</span>
                                  {file.note && (
                                    <span className="text-indigo-600 font-semibold">備註：{file.note}</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {perm.canDelete && (file.isCustomUpload || perm.isManager || isSuperAdmin) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCustomFile(file)}
                                  className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                                  title={file.isCustomUpload ? '刪除此自訂上傳檔案' : '刪除設計庫母版檔案'}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                              {file.previewable && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(file)}
                                  className="px-3 py-1.5 bg-white border border-slate-300 hover:border-indigo-400 hover:text-indigo-600 text-slate-700 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                                >
                                  <Eye size={14} /> 線上預覽
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownloadFile(file)}
                                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                              >
                                <Download size={14} /> 下載檔案
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: 基準規格與標準設計作業流程
      ===================================================================== */}
      {activeTab === 'SPECS' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
              <Compass size={20} className="text-indigo-600" />
              標準設計作業流程與圖件交付物 (SOP & Deliverables)
            </h3>
            <p className="text-xs text-slate-500">點擊任一階段可直接跳轉至「圖說檔案下載中心」對應階段資料夾。</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2">
              {[
                { step: 'STAGE 0', title: '0. 設計規範', folder: '0.設計規範', desc: '核對法規退縮、免雜照高度、遮蔽率、結構風壓耐震與重防蝕檢核表' },
                { step: 'STAGE 1', title: '1. 收方與模配', folder: '1.收方與模配', desc: '現場收方套圖、模組排佈配置圖、航拍底圖與檢修步道/爬梯定位' },
                { step: 'STAGE 2', title: '2. 簽證圖', folder: '2.簽證圖', desc: '業主簽確圖、結構技師簽證設計圖、結構計算書與基礎加高補強圖' },
                { step: 'STAGE 3', title: '3. 拆料圖', folder: '3.拆料圖', desc: 'Tekla鋼構拆料總圖、一二次/板加工製造圖、爬梯平台圖與支架分料單' },
                { step: 'STAGE 4', title: '4. 機電相關圖', folder: '4.機電相關圖', desc: '台電送審/審訖圖、機電施工圖、單線串併線槽檢討與各類盤體圖' },
                { step: 'STAGE 5', title: '5. 其他補充資料', folder: '5.其他補充資料', desc: '工程預算書母版、請購單與BOM材料清單、水保RTK測量、合約與竣工參考' },
              ].map(s => (
                <div
                  key={s.step}
                  onClick={() => {
                    setSelectedFolderKey(s.folder);
                    setActiveTab('FILES');
                  }}
                  className="group bg-slate-50 hover:bg-indigo-50/60 border border-slate-200 hover:border-indigo-300 rounded-xl p-3.5 cursor-pointer transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-black text-indigo-600 mb-1">
                      <span>{s.step}</span>
                      <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
                    </div>
                    <div className="font-extrabold text-sm text-slate-800 mb-1">{s.title}</div>
                    <p className="text-xs text-slate-500 leading-relaxed">{s.desc}</p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-200/70 text-[11px] font-mono font-bold text-indigo-700 truncate">
                    📁 {s.folder}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-slate-800">
                【{currentCategoryTitle}】設計基準規格速查表 — {currentCategoryKb.benchmarkCase}
              </h3>
              {isCurrentDiscipline ? (
                <button
                  type="button"
                  onClick={() => setDiscipline3DModalTarget(selectedCategoryId as EngineeringDisciplineId)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Box size={13} /> 開啟此工程分類 3D 互動演示
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate(`/simulators/solar?product=${selectedCategoryId}`)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Zap size={13} /> 開啟此產品 3D 模擬器
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-max min-w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                    <th className="p-3.5 whitespace-nowrap">類別</th>
                    <th className="p-3.5 whitespace-nowrap">項目</th>
                    <th className="p-3.5 whitespace-nowrap">基準數值 / 規格</th>
                    <th className="p-3.5 min-w-[320px]">模板化設計原則 / 備註</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {currentCategoryKb.specs.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80">
                      <td className="p-3.5 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-md text-xs font-extrabold border ${row.color}`}>
                          {row.category}
                        </span>
                      </td>
                      <td className="p-3.5 font-bold text-slate-800 whitespace-nowrap">{row.item}</td>
                      <td className="p-3.5 font-extrabold text-indigo-900 whitespace-nowrap">{row.baseline}</td>
                      <td className="p-3.5 text-slate-600 leading-relaxed">{row.rule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 三大工程專業項目 3D 互動演示 Modal */}
      {discipline3DModalTarget && (
        <EngineeringDiscipline3DModal
          initialDiscipline={discipline3DModalTarget}
          onClose={() => setDiscipline3DModalTarget(null)}
          onOpenUploadModal={disc => handleOpenUploadForCategory(disc)}
          onFilterFilesByDiscipline={disc => {
            setSelectedCategoryId(disc);
            setSelectedFolderKey('ALL');
            setActiveTab('FILES');
          }}
        />
      )}

      {/* ★ 新增「範例模板套組」Modal（支援同產品建立無限套不同型式之圖面模板） */}
      {showNewTemplateModal && (
        <div
          className="fixed inset-0 z-[215] bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowNewTemplateModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderPlus size={18} className="text-amber-400" />
                <h3 className="font-black text-base">新增產品範例模板套組（支援多套圖面形式）</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNewTemplateModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateTemplateSubmit} className="p-5 space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-extrabold text-slate-700 mb-1.5">
                  1. 所屬太陽能系統產品（含魚電室外/室內細分）
                </label>
                <select
                  value={newTplCategoryId}
                  onChange={e => setNewTplCategoryId(e.target.value as IndependentCategoryId)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {SOLAR_PRODUCTS.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.code}. {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-extrabold text-slate-700 mb-1">
                  2. 新範例模板名稱 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newTplName}
                  onChange={e => setNewTplName(e.target.value)}
                  placeholder="例如：台中〇〇高中雙球場連跨 310kWp 母版 / 單斜懸臂球場模板"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-extrabold text-slate-700 mb-1">參考裝置容量（選填）</label>
                  <input
                    type="text"
                    value={newTplCapacity}
                    onChange={e => setNewTplCapacity(e.target.value)}
                    placeholder="例如：310.5 kWp"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-extrabold text-slate-700 mb-1">結構 / 併網型式標籤（選填）</label>
                  <input
                    type="text"
                    value={newTplStructure}
                    onChange={e => setNewTplStructure(e.target.value)}
                    placeholder="例如：雙連跨中柱 / 單斜懸臂"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-extrabold text-slate-700 mb-1">模板設計特色說明（選填）</label>
                <textarea
                  rows={2}
                  value={newTplSummary}
                  onChange={e => setNewTplSummary(e.target.value)}
                  placeholder="簡述此套範例模板適用的地形、跨距、浪板或台電併網條件..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewTemplateModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={creatingTemplate}
                  className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <FolderPlus size={15} /> {creatingTemplate ? '建立中...' : '建立範例模板套組'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ★ 上傳圖說與母版 Modal（支援選擇/新建範例模板套組 + 多檔批次上傳） */}
      {showUploadModal && (
        <div
          className="fixed inset-0 z-[210] bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowUploadModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <Upload size={18} className="text-emerald-400" />
                <h3 className="font-black text-base">依標準模板上傳與自動歸檔（支援 .zip / 整個資料夾 / 單階段上傳）</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-5 space-y-4 text-xs sm:text-sm">
              {/* 上傳方式切換（針對六大太陽能產品提供「依模板整包自動歸檔」與「單一階段上傳」） */}
              {!isDisciplineCategory(uploadCategoryId) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadMethod('template_pack');
                      setUploadFileList([]);
                    }}
                    className={`py-2 px-3 rounded-lg font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      uploadMethod === 'template_pack'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    📦 依範例模板整包自動歸檔（推薦）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadMethod('single_folder');
                      setUploadFileList([]);
                    }}
                    className={`py-2 px-3 rounded-lg font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      uploadMethod === 'single_folder'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    📄 單一階段上傳（手動指定資料夾）
                  </button>
                </div>
              )}

              {/* 整包模板模式：Step 0 一鍵下載範例模板.zip 提示區塊 */}
              {!isDisciplineCategory(uploadCategoryId) && uploadMethod === 'template_pack' && (
                <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-extrabold text-sky-950 text-xs sm:text-sm">
                      先下載空白「範例模板.zip」，放入圖檔後即可一鍵自動歸檔！
                    </div>
                    <p className="text-[11px] text-sky-800 leading-relaxed">
                      內含標準六大資料夾：<strong>0.設計規範 · 1.收方與模配 · 2.簽證圖 · 3.拆料圖 · 4.機電相關圖 · 5.其他補充資料</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadTemplateZip(uploadCategoryId)}
                    className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-2xs shrink-0 cursor-pointer"
                  >
                    <Download size={14} /> 下載範例模板.zip
                  </button>
                </div>
              )}

              {/* 1. 選擇歸屬產品或工程分類 */}
              <div className="space-y-2.5">
                <label className="block font-extrabold text-slate-700">
                  1. 選擇歸屬分類（六大產品［含魚電室外/室內］ 或 三大工程項目） <span className="text-rose-500">*</span>
                </label>

                <div className="text-xs font-bold text-slate-500">A. 六大太陽能系統產品：</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SOLAR_PRODUCTS.map(prod => {
                    const active = uploadCategoryId === prod.id;
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          setUploadCategoryId(prod.id);
                          setUploadFolderKey('1.收方與模配');
                          const tpls = templates.filter(t => t.categoryId === prod.id);
                          if (tpls.length > 0) {
                            setUploadTemplateMode('existing');
                            setUploadTemplateId(tpls[0].id);
                          } else {
                            setUploadTemplateMode('create_new');
                            setUploadTemplateId('');
                          }
                        }}
                        className={`p-2 rounded-xl border-2 font-extrabold text-xs text-center transition-all cursor-pointer ${
                          active
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-2xs'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {prod.code}. {prod.name}
                      </button>
                    );
                  })}
                </div>

                <div className="text-xs font-bold text-slate-500 pt-1">B. 三大工程專業項目：</div>
                <div className="grid grid-cols-3 gap-2">
                  {ENGINEERING_DISCIPLINES.map(d => {
                    const active = uploadCategoryId === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setUploadCategoryId(d.id);
                          setUploadMethod('single_folder');
                          setUploadFileList([]);
                          setUploadFolderKey(getDefaultFolderForCategory(d.id));
                        }}
                        className={`p-2.5 rounded-xl border-2 font-extrabold text-center transition-all cursor-pointer ${
                          active
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-2xs'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {d.id === 'CIVIL' ? '🧱 土木工程' : d.id === 'STEEL' ? '🏗️ 鋼構工程' : '⚡ 機電工程'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. 選擇要歸入哪一套範例模板套組（僅針對六大產品顯示） */}
              {!isDisciplineCategory(uploadCategoryId) && (() => {
                const uploadCatTemplates = templates.filter(t => t.categoryId === uploadCategoryId);
                return (
                  <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-extrabold text-slate-800">
                        2. 選擇要歸入的「範例模板套組」 <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-xs">
                        {uploadCatTemplates.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setUploadTemplateMode('existing')}
                            className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                              uploadTemplateMode === 'existing'
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            歸入既有模板 ({uploadCatTemplates.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setUploadTemplateMode('create_new')}
                          className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                            uploadTemplateMode === 'create_new'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          ＋ 建立新模板套組
                        </button>
                      </div>
                    </div>

                    {uploadTemplateMode === 'existing' && uploadCatTemplates.length > 0 ? (
                      <select
                        value={uploadTemplateId}
                        onChange={e => setUploadTemplateId(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {uploadCatTemplates.map((t, i) => (
                          <option key={t.id} value={t.id}>
                            模板 #{i + 1}：{t.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={uploadNewTplName}
                          onChange={e => setUploadNewTplName(e.target.value)}
                          placeholder={
                            uploadMethod === 'template_pack'
                              ? '請輸入新模板名稱（若留白將自動以 .zip 或外層資料夾名稱命名）'
                              : '請輸入新範例模板名稱（例如：高雄〇〇國小雙連跨風雨球場 298kWp）'
                          }
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={uploadNewTplCapacity}
                            onChange={e => setUploadNewTplCapacity(e.target.value)}
                            placeholder="裝置容量（選填，如 298kWp）"
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none"
                          />
                          <input
                            type="text"
                            value={uploadNewTplStructure}
                            onChange={e => setUploadNewTplStructure(e.target.value)}
                            placeholder="結構型式（選填，如 雙連跨中柱式）"
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {uploadMethod === 'single_folder' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-xs">歸檔設計階段資料夾</label>
                          <select
                            value={uploadFolderKey}
                            onChange={e => setUploadFolderKey(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            {folders.map(f => (
                              <option key={f.key} value={f.key}>
                                {f.title}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1 text-xs">子目錄標籤（選填）</label>
                          <input
                            type="text"
                            value={uploadSubFolder}
                            onChange={e => setUploadSubFolder(e.target.value)}
                            placeholder="例如：模配圖、一次加工圖..."
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 3. 選擇檔案：區分「依範例模板整包上傳 (.zip / 整個資料夾)」與「單一階段批次多選」 */}
              {!isDisciplineCategory(uploadCategoryId) && uploadMethod === 'template_pack' ? (
                <div className="space-y-3">
                  <label className="block font-extrabold text-slate-700">
                    3. 上傳放好圖檔的「.zip 壓縮包」或「整個資料夾」（二擇一，系統自動依 0~5 資料夾歸檔）{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="p-3.5 rounded-xl border-2 border-dashed border-emerald-400 bg-emerald-50/50 hover:bg-emerald-50 transition-colors cursor-pointer flex flex-col items-center justify-center text-center gap-1.5">
                      <span className="font-extrabold text-emerald-900 text-xs sm:text-sm">
                        🗜️ 方式 A：上傳 .zip 壓縮檔
                      </span>
                      <span className="text-[11px] text-emerald-700">
                        將放好圖檔的資料夾壓成 .zip 上傳（支援 Windows 右鍵壓縮與 7-Zip）
                      </span>
                      <input
                        type="file"
                        accept=".zip,application/zip,application/x-zip-compressed"
                        onChange={e => handleSelectPackFiles(e.target.files)}
                        className="hidden"
                      />
                    </label>

                    <label className="p-3.5 rounded-xl border-2 border-dashed border-indigo-400 bg-indigo-50/50 hover:bg-indigo-50 transition-colors cursor-pointer flex flex-col items-center justify-center text-center gap-1.5">
                      <span className="font-extrabold text-indigo-900 text-xs sm:text-sm">
                        📂 方式 B：免壓縮！直接選整個資料夾
                      </span>
                      <span className="text-[11px] text-indigo-700">
                        直接選取解壓縮並放好圖檔的範例模板母資料夾
                      </span>
                      <input
                        type="file"
                        multiple
                        {...({ webkitdirectory: '', directory: '' } as any)}
                        onChange={e => handleSelectPackFiles(e.target.files)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {uploadFileList.length > 0 && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs">
                      {packPreviewSummary?.isZipMode ? (
                        <div className="font-extrabold text-emerald-900">
                          ✅ 已選取壓縮檔：{uploadFileList[0].name}（{formatFileSize(uploadFileList[0].size)}）— 送出後將自動解壓並依 0~5 資料夾歸檔
                        </div>
                      ) : (
                        <>
                          <div className="font-extrabold text-emerald-900">
                            ✅ 已從資料夾偵測到 {uploadFileList.length} 份有效圖說檔案，預覽自動歸檔分佈：
                          </div>
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {Object.entries(packPreviewSummary?.counts || {}).map(([st, cnt]) => (
                              <span
                                key={st}
                                className="px-2 py-0.5 rounded bg-white border border-emerald-300 text-emerald-800 font-bold text-[11px]"
                              >
                                {st}：{cnt} 份
                              </span>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block font-extrabold text-slate-700 mb-1">
                    {isDisciplineCategory(uploadCategoryId) ? '2.' : '3.'} 選擇圖說或母版檔案（可按住 Ctrl / Shift 一次多選批次上傳）{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="file"
                    multiple
                    required
                    onChange={e => setUploadFileList(e.target.files ? Array.from(e.target.files) : [])}
                    className="w-full px-3 py-2.5 border border-dashed border-indigo-300 bg-indigo-50/40 rounded-xl text-xs sm:text-sm cursor-pointer"
                  />
                  {uploadFileList.length > 0 && (
                    <p className="text-xs font-bold text-emerald-700 mt-1">
                      已選取 {uploadFileList.length} 個檔案準備上傳
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block font-extrabold text-slate-700 mb-1">
                  {isDisciplineCategory(uploadCategoryId) ? '3.' : '4.'} 圖說說明或設計檢核備註（選填）
                </label>
                <input
                  type="text"
                  value={uploadNote}
                  onChange={e => setUploadNote(e.target.value)}
                  placeholder="例如：雙球場連跨中柱基礎配筋圖、透光農棚 40% 遮蔽率模配圖..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Upload size={15} />{' '}
                  {uploading
                    ? '解析與自動歸檔中...'
                    : uploadMethod === 'template_pack' && !isDisciplineCategory(uploadCategoryId)
                    ? '開始自動解析並歸檔'
                    : '確認上傳歸檔'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 六大產品建模示意圖 Modal */}
      {showSixProductsDiagramModal && (
        <div
          className="fixed inset-0 z-[200] bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSixProductsDiagramModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-6xl w-full max-h-[92vh] overflow-hidden shadow-2xl flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-800 text-base">六大太陽能系統產品型態 — 建模示意圖總覽</h3>
              <button
                type="button"
                onClick={() => setShowSixProductsDiagramModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto">
              <img
                src="/six-products.png"
                alt="六種太陽能系統型態建模示意圖"
                className="w-full h-auto rounded-xl border border-slate-200"
              />
            </div>
          </div>
        </div>
      )}

      {/* 線上預覽 Modal */}
      {previewFile && (
        <div
          className="fixed inset-0 z-[200] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-2 py-0.5 bg-indigo-600 rounded text-xs font-mono font-bold">
                  .{previewFile.ext}
                </span>
                <span className="font-bold text-sm truncate">{previewFile.name}</span>
                {previewFile.templateName && (
                  <span className="px-2 py-0.5 bg-white/15 rounded text-xs font-bold shrink-0">
                    {previewFile.templateName}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadFile(previewFile)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} /> 下載此檔案
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 text-slate-300 hover:text-white rounded-lg cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-2 sm:p-4">
              {previewFile.ext === 'PDF' ? (
                <iframe
                  src={getPreviewUrl(previewFile)}
                  title={previewFile.name}
                  className="w-full h-full rounded-lg bg-white border border-slate-300"
                />
              ) : previewFile.ext === 'PNG' || previewFile.ext === 'JPG' ? (
                <img
                  src={getPreviewUrl(previewFile)}
                  alt={previewFile.name}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                />
              ) : (
                <iframe
                  src={getPreviewUrl(previewFile)}
                  title={previewFile.name}
                  className="w-full h-full rounded-lg bg-white border border-slate-300 p-4"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DesignKnowledgeBase;
