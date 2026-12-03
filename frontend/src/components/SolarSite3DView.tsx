import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCcw, Camera, Eye, Play, Pause, Layers, Zap, Maximize2, Minimize2, Upload, Box, Film, SkipBack, SkipForward } from 'lucide-react';
import { createZhongxiaoSopActorRig, ZHONGXIAO_SOP_CAMERA_FOCUS, type ZhongxiaoSopActorRig } from './zhongxiaoSopActors';

const ZHONGXIAO_SOP_STEPS = [
  {
    step: 1,
    short: '1.圍籬放樣',
    title: 'Step 1｜假設工程、1.8m 全阻隔安全圍籬與放樣',
    period: '10/22 ~ 10/29',
    qc: '架設 1.8m 甲種全阻隔圍籬、設置材料暫存區（連桿＋三角錐＋警示燈）並完成全站儀基準放樣。',
  },
  {
    step: 2,
    short: '2.開挖綁筋',
    title: 'Step 2｜基礎開挖（GL-1300）、PC 打底與 F1 鋼筋預埋',
    period: '10/30 ~ 11/05',
    qc: '開挖 14 座基坑至 GL-1300、100mm PC 打底、綁紮 2×2m #4@15 底版筋＋16-#6 柱墩主筋並預埋 8-M25 L=600 錨栓。',
  },
  {
    step: 3,
    short: '3.基礎澆置',
    title: 'Step 3｜基礎混凝土澆置（3,000 psi）與回填養護',
    period: '11/06 ~ 11/12',
    qc: '澆置 210 kg/cm² 混凝土（取樣 3 顆圓柱試體 28 天抗壓試驗）、50mm 無收縮水泥砂漿整平與基坑回填。',
  },
  {
    step: 4,
    short: '4.鋼構吊裝',
    title: 'Step 4｜25T 吊車進場與主次鋼構吊裝組立',
    period: '11/13 ~ 11/18',
    qc: '25 噸移動式吊車進場，依序吊裝 14 支 SC RH300×300 主柱、7 榀 SG RH400×200 斜梁、UV-C 150×75 膝撐與 E1/CP/CC125@1m，鎖固 PL16+8-M20。',
  },
  {
    step: 5,
    short: '5.浪板欄杆',
    title: 'Step 5｜苔綠色鎂鋁鋅 760 浪板、中脊步道與 90cm 安全欄杆',
    period: '11/19 ~ 11/28',
    qc: '鋪設苔綠色鎂鋁鋅 760 浪板 K27（0.5mm）、安裝屋脊維修步道與四邊 90cm 熱浸鍍鋅安全欄杆（L-38×t2.3）防墜設施。',
  },
  {
    step: 6,
    short: '6.支架模組',
    title: 'Step 6｜鋁擠型導軌與 255 片元晶 595W 光電模組鋪設',
    period: '02/11 ~ 02/16',
    qc: '浪峰自攻釘＋7090 矽利康多層防水、架設鋁擠導軌，鋪設 255 片 WST-595NGX72-AB（151.725 kWp · 4 處上壓塊通過 5,400 Pa 檢核）。',
  },
  {
    step: 7,
    short: '7.機電照明',
    title: 'Step 7｜DC/AC 線槽配線、併網盤體與 LED 球場照明',
    period: '02/12 ~ 02/28',
    qc: '佈設熱浸鍍鋅線槽與交直流管線、安裝併網逆變器/AC 配電盤/KWH 電錶箱及球場夜間 LED 投光燈具。',
  },
  {
    step: 8,
    short: '8.復原掛錶',
    title: 'Step 8｜圍籬吊車撤場、籃球場壓克力地坪復原畫線與掛錶',
    period: '12/04 ~ 03/09',
    qc: '拆除 1.8m 臨時圍籬與暫存區，完成 FIBA 籃球場壓克力地坪復原畫線、籃球架安裝與台電併聯掛錶啟用。',
  },
] as const;

function applyZhongxiaoSopToRoot(root: THREE.Object3D, active: boolean, step: number, elapsedSec: number) {
  const t = Math.min(1, Math.max(0, elapsedSec / 0.85));
  const ease = 1 - Math.pow(1 - t, 3); // smooth cubic ease-out

  root.traverse(obj => {
    const nm = obj.name || '';
    if (!nm) return;
    if (obj.userData.basePosY === undefined) {
      obj.userData.basePosY = obj.position.y;
      obj.userData.basePosZ = obj.position.z;
    }
    const baseY = obj.userData.basePosY as number;
    const baseZ = obj.userData.basePosZ as number;

    // 非 SOP 模式：顯示完整竣工狀態，隱藏所有臨時工程物件
    if (!active) {
      if (nm.startsWith('SOP_ZX_')) {
        obj.visible = false;
      }
      obj.position.y = baseY;
      obj.position.z = baseZ;
      return;
    }

    // SOP 8 階段控制
    if (nm.startsWith('ENV_ZX_ParkGround')) {
      obj.visible = true;
      obj.position.y = baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('SOP_ZX_S1_SiteFence')) {
      obj.visible = step >= 1 && step <= 7;
      obj.position.y = step === 1 ? baseY - (1 - ease) * 1.9 : baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('SOP_ZX_S2_Excavation')) {
      obj.visible = step >= 2 && step <= 3;
      obj.position.y = step === 2 ? baseY - (1 - ease) * 1.2 : baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('ENV_ZX_RC_Footings')) {
      obj.visible = step >= 3;
      obj.position.y = step === 3 ? baseY - (1 - ease) * 0.9 : baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('SOP_ZX_S4_MobileCrane')) {
      // 由動態多軸連動 25T 吊車 (zhongxiaoSopActors) 接管，隱藏靜態版避免重疊
      obj.visible = false;
      obj.position.y = baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('STR_ZX_') || nm.startsWith('JOINT_ZX_')) {
      obj.visible = step >= 4;
      obj.position.y = step === 4 ? baseY + (1 - ease) * 7.5 : baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('MEP_ZX_Corrugated_RoofDeck') || nm.startsWith('MEP_ZX_RidgeWalkway')) {
      obj.visible = step >= 5;
      obj.position.y = step === 5 ? baseY + (1 - ease) * 5.5 : baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('MEP_ZX_AluRails') || nm.startsWith('PV_Mod_ZX_')) {
      obj.visible = step >= 6;
      obj.position.y = step === 6 ? baseY + (1 - ease) * 4.5 : baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('MEP_ZX_LED_') || nm.startsWith('MEP_ZX_Inverter_')) {
      obj.visible = step >= 7;
      obj.position.y = step === 7 ? baseY + (1 - ease) * 3.0 : baseY;
      obj.position.z = baseZ;
    } else if (nm.startsWith('ENV_ZX_BasketballCourt') || nm.startsWith('ENV_ZX_BasketballHoops')) {
      obj.visible = step >= 8;
      obj.position.y = step === 8 ? baseY - (1 - ease) * 0.6 : baseY;
      obj.position.z = baseZ;
    }
  });
}

function describeBimMember(rawName: string): string {
  if (!rawName) return '';
  if (rawName.startsWith('JOINT_RidgeSplice')) return `${rawName} ｜ 屋脊主梁接合詳圖 C-C/D-D：3,668mm 變斷面加腋 + PL19×380×682 (16-M20×80L) + 下翼貼板 PL16×200×458 (8-M20×70L) [P.11]`;
  if (rawName.startsWith('JOINT_ColTop')) return `${rawName} ｜ 梁柱柱頂剛接 B-B：雙層斜向蓋板 PL16×300×502 + 8-M20×70L + 柱頂連續加勁板 + 腹板加勁肋 PL8×96 [P.11]`;
  if (rawName.startsWith('JOINT_BasePlate')) return `${rawName} ｜ 柱底接合詳圖 A-A：PL20×500×500 + H=100mm 十字立式加勁肋板 + 8-M20×170L 化學錨栓墊片 [P.11]`;
  if (rawName.startsWith('JOINT_BaseGrout')) return `${rawName} ｜ 柱底 50mm 無收縮水泥砂漿灌漿墊層 [P.11 A-A]`;
  if (rawName.startsWith('JOINT_BeamShearTabs')) return `${rawName} ｜ 主次梁腹板魚尾剪力板：E梁 PL10×120×260 (4-M20×60L) / CP梁 PL10×120×200 (3-M20×60L) [P.11 詳圖二~四]`;
  if (rawName.startsWith('JOINT_PurlinCleats')) return `${rawName} ｜ C鋼檁托詳圖 E-E/F-F：全屋面 203 組 L105×70×4.5 角鐵托座 (單接110mm/續接220mm) + M12×25L [P.11]`;
  if (rawName.startsWith('JOINT_WindRod')) return `${rawName} ｜ 風拉桿細部詳圖：四角扇形節點隅板 + Ø16 圓鋼雙端六角花籃緊迫器 [P.11]`;
  if (rawName.startsWith('JOINT_Platform')) return `${rawName} ｜ +4.5m設備平台細部接合：托梁 PL10×150 (2-M16) + 縱梁 PL10×134/PL6×35 + BR1斜撐45°耳板 PL10×80 [P.12]`;
  if (rawName.startsWith('JOINT_HexBolts')) return `${rawName} ｜ 高強度六角螺栓組 (M20 / M16 / M12 / M8 含平華司、彈簧華司與六角螺帽) [P.9~P.12]`;
  if (rawName.startsWith('JOINT_PV_LFeet')) return `${rawName} ｜ 模組鋁支架詳圖：L型高腳座 + 軌道連接片(4-M8) + U型中壓塊49mm + Z型側壓塊42mm [P.9]`;
  if (rawName.startsWith('JOINT_PV_EPDM')) return `${rawName} ｜ 浪板波峰自攻釘 EPDM 黑色防水橡膠墊片 [P.9]`;
  if (rawName.startsWith('JOINT_Lifeline')) return `${rawName} ｜ 安全母索詳圖 A-A：H=1.0m 多孔角鋼立柱 + 水平底座角鋼 + 45°斜撐角鋼 + 3-M8×25L 螺栓 [P.10]`;
  if (rawName.startsWith('A5_SC')) return `${rawName} ｜ 主鋼柱 RH300×300×10×15 (SN400B)`;
  if (rawName.startsWith('A5_SG')) return `${rawName} ｜ 22m雙坡主斜梁 RH400×200×8×13 (SN400B)`;
  if (rawName.startsWith('A5_E')) return `${rawName} ｜ 縱向主繫梁 RH300×150×6.5×9 (SN400B)`;
  if (rawName.startsWith('A5_CP3') || rawName.startsWith('A5_CP4')) return `${rawName} ｜ +6.0m 抗風縱梁 RH250×125×6×9 (SN400B)`;
  if (rawName.startsWith('A5_CP')) return `${rawName} ｜ 屋面縱向次梁 RH250×125×6×9 (SN400B)`;
  if (rawName.startsWith('A5_PP_Purlin')) return `${rawName} ｜ 屋面檁條 C150×50×20×3.2 (K35 共29排)`;
  if (rawName.startsWith('A5_PP4')) return `${rawName} ｜ +4.5m平台設備掛架 C150×50×20×3.2 + 2-M12×80L 鎖柱 [P.12]`;
  if (rawName.startsWith('A5_F') || rawName.startsWith('A5_BR1')) return `${rawName} ｜ +4.5m懸挑平台梁/斜撐 RH150×75×5×7 (SN400B)`;
  if (rawName.startsWith('A5_D21')) return `${rawName} ｜ +4.5m設備平台鋪板 (5.0m × 1.5m 懸挑)`;
  if (rawName.startsWith('STR_WindRod')) return `${rawName} ｜ 屋面交叉風拉桿 Ø16 (配置於 A~B / C~D / F~G 跨)`;
  if (rawName.startsWith('PV_Mod_')) return `${rawName} ｜ 同昱 GTEC-550G9B6C 單晶模組 (550Wp · 共285片)`;
  if (rawName.startsWith('PV_AluRail')) return `${rawName} ｜ 鋁擠型側開軌道 40×40mm (鎖固於L型腳座) [P.9]`;
  if (rawName.startsWith('MEP_Inverter')) return `${rawName} ｜ 太陽光電併網逆變器 (掛載於軸5 A~B平台)`;
  if (rawName.startsWith('MEP_Lifeline') || rawName.startsWith('MEP_GableWire')) return `${rawName} ｜ SUS304 屋面雙索安全母索 (50cm / 100cm 雙鋼索) [P.10]`;
  if (rawName.startsWith('ENV_RC_GradeBeam')) return `${rawName} ｜ 連續基礎地梁 800×700mm (-0.7m) + 100mm PC層 [P.13~14]`;
  // 後寮國小地面型停車場 (60片 = 33.00kWp) 簽證圖 BIM 構件說明
  if (rawName.startsWith('STR_HL_SC1_') || rawName.startsWith('STR_HL_SC11_'))
    return `${rawName} ｜ 西側高柱 RH200×100×5.5×8 (SN400B · 柱頂 +3,952mm) [簽證圖 P.3~5]`;
  if (rawName.startsWith('STR_HL_SC2_') || rawName.startsWith('STR_HL_SC12_'))
    return `${rawName} ｜ 東側低柱 RH200×100×5.5×8 (SN400B · 6°單斜排水側) [簽證圖 P.3~5]`;
  if (rawName.startsWith('STR_HL_SB1_'))
    return `${rawName} ｜ 停車棚A 主斜梁 B-15-2-SB1：RH200×100×5.5×8 (L=4,215mm · 單斜6°) [簽證圖 P.3, P.5]`;
  if (rawName.startsWith('STR_HL_SB2_'))
    return `${rawName} ｜ 停車棚B 主斜梁 B-15-2-SB2：RH200×100×5.5×8 (L=4,363mm · 單斜6°) [簽證圖 P.3, P.5]`;
  if (rawName.startsWith('STR_HL_PP_'))
    return `${rawName} ｜ 屋面連續桁條 B-15-2-C01~C08：C150×50×20×3.2 (鎂鋁鋅 K35 · 共6排) [簽證圖 P.4, P.6]`;
  if (rawName.startsWith('STR_HL_Rebar_'))
    return `${rawName} ｜ 1000×1000×600 RC獨立基腳雙層 #4@15 鋼筋網 (保護層 7.5cm) [簽證圖 P.7]`;
  if (rawName.startsWith('JOINT_HL_Plates_'))
    return `${rawName} ｜ 柱頂接合鈑 PL8×300×200 / 柱腳底鈑 PL15×260×260 / C型鋼下鎖片 [簽證圖 P.6~7]`;
  if (rawName.startsWith('JOINT_HL_Bolts_'))
    return `${rawName} ｜ 柱腳 4-M16×140L 化學錨栓 & 柱頂 6-M12 螺栓組 & C鋼 2-M14/4-M12 魚尾螺絲 [簽證圖 P.6~7]`;
  if (rawName.startsWith('JOINT_HL_BaseGrout_'))
    return `${rawName} ｜ 柱底 50mm 無收縮水泥砂漿墊層 (+0 ~ +50mm) [簽證圖 P.5]`;
  if (rawName.startsWith('PV_Mod_HL_A_'))
    return `${rawName} ｜ 停車棚A 同昱 GTEC-550G9B6C 單晶模組 (550Wp · 13行×2列=26片) [簽證圖 P.4]`;
  if (rawName.startsWith('PV_Mod_HL_B_'))
    return `${rawName} ｜ 停車棚B 同昱 GTEC-550G9B6C 單晶模組 (550Wp · 17行×2列=34片) [簽證圖 P.4]`;
  if (rawName.startsWith('ENV_HL_RC_Footings_'))
    return `${rawName} ｜ RC獨立基礎 1,000×1,000×600mm (0 ~ -600mm · 共18座) [簽證圖 P.2, P.5, P.7]`;
  if (rawName.startsWith('ENV_HL_PC_Blinding_'))
    return `${rawName} ｜ 基礎底 100mm PC 混凝土打底層 (-600 ~ -700mm · 寬1,200mm) [簽證圖 P.5, P.7]`;
  if (rawName.startsWith('MEP_HL_'))
    return `${rawName} ｜ 30kW 併網型逆變器 / DC&AC 配電箱 / 熱浸鍍鋅線槽`;
  // 台中后里牛稠坑段 115-104 地號 (5,235片 = 2,015.475kWp · 468柱) 簽證圖 BIM 構件說明
  if (rawName.startsWith('PV_Mod_HK_ZoneA'))
    return `${rawName} ｜ A區陡坡順坡8° 茂迪 XN60CD-385-B (1755×1038×40mm · 22桌×8列=1,704片) [簽證圖 M-10, M-12~15]`;
  if (rawName.startsWith('PV_Mod_HK_ZoneB'))
    return `${rawName} ｜ B區陡坡順坡8° 茂迪 XN60CD-385-B (1755×1038×40mm · 19桌×8列=1,936片) [簽證圖 M-10, M-17~20]`;
  if (rawName.startsWith('PV_Mod_HK_ZoneC'))
    return `${rawName} ｜ C區緩坡朝南5° 茂迪 XN60CD-385-B (1755×1038×40mm · 12桌共1,345片) [簽證圖 M-10, M-22~28]`;
  if (rawName.startsWith('PV_Mod_HK_ZoneD'))
    return `${rawName} ｜ D區緩坡朝南5° 茂迪 XN60CD-385-B (1755×1038×40mm · 6桌共250片) [簽證圖 M-10, M-30~32]`;
  if (rawName.startsWith('STR_HK_SC_ZoneA'))
    return `${rawName} ｜ A區主鋼柱 SC：RH150×75×5×7 (SN400B · A1~A6 / LINE 1~44 共156柱) [簽證圖 M-11]`;
  if (rawName.startsWith('STR_HK_SC_ZoneB'))
    return `${rawName} ｜ B區主鋼柱 SC：RH150×75×5×7 (SN400B · B1~B9 / LINE 45~82 共168柱) [簽證圖 M-16]`;
  if (rawName.startsWith('STR_HK_SC_ZoneC'))
    return `${rawName} ｜ C區雙柱階梯鋼柱 SC：RH150×75×5×7 (SN400B · 北高1557/南低789mm · 共116柱) [簽證圖 M-21, M-23]`;
  if (rawName.startsWith('STR_HK_SC_ZoneD'))
    return `${rawName} ｜ D區雙柱階梯鋼柱 SC：RH150×75×5×7 (SN400B · D1~D11 / LINE 107~118 共28柱) [簽證圖 M-29, M-31]`;
  if (rawName.startsWith('STR_HK_SG_Rafters_SteepAB'))
    return `${rawName} ｜ A/B陡坡區東西向主斜梁 SG：RH150×75×5×7 (SN400B · 順坡8° · L=14.11m~26.465m) [簽證圖 M-13~20]`;
  if (rawName.startsWith('STR_HK_SG_Rafters_GentleCD'))
    return `${rawName} ｜ C/D緩坡區南北向主斜梁 SG：RH150×75×5×7 (SN400B · 朝南5° · L=8,815mm) [簽證圖 M-23, M-31]`;
  if (rawName.startsWith('STR_HK_SB_Purlins'))
    return `${rawName} ｜ 屋面連續小樑/桁條 SB：C125×50×20×2.3 (A36 · P1/P2 魚尾螺絲接合) [簽證圖 M-08]`;
  if (rawName.startsWith('STR_HK_Pedestals_CH'))
    return `${rawName} ｜ 二次植筋加高柱墩 400×400mm (C~H型式 H=530~1,280mm · 8-#4主筋+#4@150箍筋 · 植筋深110mm) [簽證圖 P.39~45]`;
  if (rawName.startsWith('STR_HK_Rebar_Cutaway'))
    return `${rawName} ｜ 基腳配筋剖視展示：1000×1000×650mm 雙層 #3(D10)@20cm + 45cm馬凳 + 8-#4加柱植筋 [簽證圖 M-33, P.44]`;
  if (rawName.startsWith('JOINT_HK_Plates'))
    return `${rawName} ｜ 柱底板 PL16×175×150 + 柱頂接合板 PL10×151×160 (TYPE-A 4-M12) / PL10×311×160 (TYPE-B 8-M12) [簽證圖 M-08]`;
  if (rawName.startsWith('JOINT_HK_Grout'))
    return `${rawName} ｜ 200×200mm 無收縮水泥墩座 (H=50~400mm) [簽證圖 M-08, M-34]`;
  if (rawName.startsWith('JOINT_HK_AnchorBolts'))
    return `${rawName} ｜ 柱底 4-M16 化學植筋牙條 (植筋深度 130mm) [簽證圖 M-08, M-34]`;
  if (rawName.startsWith('ENV_HK_Footings_Steep'))
    return `${rawName} ｜ 陡坡區重力式獨立基礎 1,000×1,000×650mm (RC 0.65m³/座 · A+B區共324座) [簽證圖 M-05, M-06, M-33]`;
  if (rawName.startsWith('ENV_HK_Footings_Gentle'))
    return `${rawName} ｜ 緩坡區重力式獨立基礎 1,000×1,000×650mm (RC 0.65m³/座 · C+D區共144座) [簽證圖 M-04, M-06, M-33]`;
  if (rawName.startsWith('ENV_HK_RetainingToeWall'))
    return `${rawName} ｜ 下邊坡底線擋土崁牆 (分隔東側8°陡坡區與西側2°緩坡區) [簽證圖 M-01~M-03]`;
  if (rawName.startsWith('ENV_HK_OverflowDitch') || rawName.startsWith('ENV_HK_SandbagBund'))
    return `${rawName} ｜ 地界周圍水保溢水溝與內外雙排沙袋護坡 [簽證圖 M-09]`;
  if (rawName.startsWith('ENV_HK_HillsideTerrain') || rawName.startsWith('ENV_HK_MaintenanceRoad'))
    return `${rawName} ｜ 后里區牛稠坑段 115-104 地號山坡地地形 (EL+302.5m ~ EL+308.2m · 全長約380m) [簽證圖 M-07]`;
  if (rawName.startsWith('MEP_HK_Inverters_16pcs'))
    return `${rawName} ｜ 雙面掛載 16台 PrimeVOLT PV-125KH-U 變流器 (INV1-1~2-8) + 16座 DC-BOX + 監控箱 [簽證圖 M-37]`;
  if (rawName.startsWith('MEP_HK_Canopy_'))
    return `${rawName} ｜ 18.0×5.0m 設備掛箱骨架雙坡鋼棚 (H=3,404mm · RH100×100×6×8 + C125×50 + 6尺鍍鋅菱形網) [簽證圖 M-37~38]`;
  if (rawName.startsWith('MEP_HK_Substation_2150kVA'))
    return `${rawName} ｜ 8.95×5.0m 自設變電站 (DS+PT + VCB + 3Φ 2150kVA 升壓變壓器 + AC1 + AC2 · 預計8,500kg) [簽證圖 M-35]`;
  if (rawName.startsWith('MEP_HK_MeterStation_MOF'))
    return `${rawName} ｜ 北口 6.4×5.0m 錶箱站體 (DS + MOF計量箱 + LBS) & 5.0×2.0m 台電配電場所基礎 [簽證圖 M-01, M-36]`;
  if (rawName.startsWith('MEP_HK_CableTrays'))
    return `${rawName} ｜ #C1/#C2 鋁線槽 300×100mm 與全區交直流主幹線槽 [簽證圖 M-09, M-35]`;
  // 台南保時捷中心 (945片 = 406.35kWp) 簽證圖 BIM 構件說明
  if (rawName.startsWith('PV_Mod_PC_MainRoof'))
    return `${rawName} ｜ 主屋頂撐高型 怡和 ED7G54M-MW-430 (1722×1134×35mm · 826片 = 355.18kWp) [簽證圖 P.1, P.12~14]`;
  if (rawName.startsWith('PV_Mod_PC_Penthouse'))
    return `${rawName} ｜ 雙屋突6°撐高型 怡和 ED7G54M-MW-430 (西R1F 72片 + 東北R2F 47片 = 119片 · 51.17kWp) [簽證圖 P.1, P.7]`;
  if (rawName.startsWith('STR_PC_SC1_'))
    return `${rawName} ｜ 主屋頂鋼柱 SC1：RH200×100×5.5×8 (SS400 · 車道層PL15×260+6-M12植筋) [簽證圖 P.2, P.5, P.8]`;
  if (rawName.startsWith('STR_PC_SC2_'))
    return `${rawName} ｜ 東翼轉向鋼柱 SC2：RH250×125×6×9 (SS400 · 鋼構轉向90° · PL15×310+6-M12植筋) [簽證圖 P.2, P.6, P.8]`;
  if (rawName.startsWith('STR_PC_Beams_RH200'))
    return `${rawName} ｜ 主屋頂 M型雙山形5° 主次鋼梁：RH200×100×5.5×8 (脊高GL+3.6m / 谷高GL+2.5m) [簽證圖 P.3, P.5]`;
  if (rawName.startsWith('STR_PC_Beams_RH250'))
    return `${rawName} ｜ 東翼主梁與 X7 軸斜撐補強：RH250×125×6×9 (SS400 · 含斜撐接合 PL9) [簽證圖 P.3, P.6, P.9]`;
  if (rawName.startsWith('STR_PC_Purlins_C150') || rawName.startsWith('STR_PC_Penthouse_C150'))
    return `${rawName} ｜ 屋面連續桁條 C150×50×20×3.2 (SS400 / 屋突鎂鋁鋅 · 魚尾螺栓接合) [簽證圖 P.4, P.7, P.8]`;
  if (rawName.startsWith('STR_PC_Penthouse_RH150'))
    return `${rawName} ｜ 屋突 A-A 6° 撐高鋼構：RH150×75×5×7 (跨距4,500mm · 前柱707mm/後柱1,180mm · 斜梁5,014mm) [簽證圖 P.7]`;
  if (rawName.startsWith('STR_PC_AluRails'))
    return `${rawName} ｜ EPDM防水墊片 + 自攻釘 + h型腳座 + 40×40側開鋁擠支架 + 上壓4點壓塊 [簽證圖 P.13~14]`;
  if (rawName.startsWith('JOINT_PC_Plates'))
    return `${rawName} ｜ 柱底鈑 PL15×260/310 + 柱頂端鈑 PL9×300/350 + 梁端結合鈑 [簽證圖 P.8~9]`;
  if (rawName.startsWith('JOINT_PC_WaterproofPads'))
    return `${rawName} ｜ 車道層/屋突層 +50mm 無收縮水泥澆柱防水墩 (表面塗佈防水漆) [簽證圖 P.8]`;
  if (rawName.startsWith('MEP_PC_CorrugatedDeck'))
    return `${rawName} ｜ 新設金屬烤漆浪板頂蓋 (支撐架結合新設頂蓋範圍) [簽證圖 P.1, P.10~13]`;
  if (rawName.startsWith('MEP_PC_ValleyGutter'))
    return `${rawName} ｜ X5 軸 (GL+2,500mm) 中央排水天溝水槽 [簽證圖 P.5, P.8, P.12]`;
  if (rawName.startsWith('MEP_PC_Walkways_FRP'))
    return `${rawName} ｜ 屋面 FRP 檢修步道 (西側主縱向步道 + 5條東西向橫向步道) [簽證圖 P.1]`;
  if (rawName.startsWith('MEP_PC_RedFirePipe'))
    return `${rawName} ｜ 屋頂女兒牆內側紅色消防水管環管 (西北護籠A跨越處 Ø55cm) [簽證圖 P.1, 護籠圖 P.1]`;
  if (rawName.startsWith('MEP_PC_SUS304_CageLadders'))
    return `${rawName} ｜ SUS304 白鐵安全爬梯：西北護籠A (H=385cm 登 R1F) & 東北護籠B (L=233cm 13°斜靠登 R2F) [護籠圖 V2.1 P.1~8]`;
  if (rawName.startsWith('ENV_PC_'))
    return `${rawName} ｜ 台南保時捷中心旗艦展間建物 (1FL~2FL~RFL +7.80m · 西屋突R1F +11.40m · 東北屋突R2F +12.50m) [簽證圖 P.10~11]`;
  // 高雄內門永吉段 597、598 地號 農電共生農棚 (A1-1平面實繪674片 · 表列700片=434.00kWp · 4,896m²) 簽證圖 BIM 構件說明
  if (rawName.startsWith('PV_Mod_NM_ZoneA'))
    return `${rawName} ｜ A區西南棟 晶科 66HL4M-BDV 620W (2382×1134mm橫擺 · 5群[2,2,3,2,2]×4坡面[2,3,3,2] = 110片) [簽證圖 A1-1 P.2]`;
  if (rawName.startsWith('PV_Mod_NM_ZoneB'))
    return `${rawName} ｜ B區中棟 晶科 66HL4M-BDV 620W (2382×1134mm橫擺 · 8群×2列 × 4坡面[3,5,5,3] = 256片) [簽證圖 A1-1 P.2]`;
  if (rawName.startsWith('PV_Mod_NM_ZoneC'))
    return `${rawName} ｜ C區東北棟 晶科 66HL4M-BDV 620W (2382×1134mm橫擺 · 7群×2列 × 4坡面[5,6,6,5] = 308片) [簽證圖 A1-1 P.2]`;
  if (rawName.startsWith('STR_NM_Columns_C1'))
    return `${rawName} ｜ C1主鋼柱 RH200×100×5.5×8 (SN400B · 簷高5.0m · A區45+B區60+C區77 = 182支主柱+山牆抗風柱) [簽證圖 P.6~8, P.12~14]`;
  if (rawName.startsWith('STR_NM_Rafters_G1'))
    return `${rawName} ｜ G1連跨雙坡屋架梁(5.0m→6.2m) & B1縱向繫梁：RH200×100×5.5×8 (SN400B · 跨距6.0m) [簽證圖 P.9~14]`;
  if (rawName.startsWith('STR_NM_Purlins_PN'))
    return `${rawName} ｜ PN屋面檁條 & GT四道牆面胴緣 C150×50×20×3.2@900 (A36) + 外牆斜撐拉桿 [簽證圖 P.9~14]`;
  if (rawName.startsWith('STR_NM_RC_Footings'))
    return `${rawName} ｜ RC獨立基腳 + 50mm無收縮水泥砂漿墊層 (182主柱基座 + 抗風柱基座) [簽證圖 P.15]`;
  if (rawName.startsWith('JOINT_NM_BasePlates'))
    return `${rawName} ｜ 柱腳底板 PL15×250×250 + 6-M16×300L (A325, 埋入170mm) + 柱頂接合板 PL10×250×250 [簽證圖 P.15]`;
  if (rawName.startsWith('MEP_NM_Skylight_Roof'))
    return `${rawName} ｜ 半透明採光浪板屋面 (與光電模組交錯配置 · 遮蔽率38.6% ≤ 40% · 透光率61.4%) [簽證圖 A1-1]`;
  if (rawName.startsWith('MEP_NM_Greenhouse_Sidewalls'))
    return `${rawName} ｜ 溫室防蟲網 / 半透明聚碳酸酯採光圍牆 (一層室內種植設施) [簽證圖 P.12~14]`;
  if (rawName.startsWith('MEP_NM_MgmtRoom'))
    return `${rawName} ｜ 附屬管理室與併網逆變器/配電盤區 [簽證圖 A1-1]`;
  if (rawName.startsWith('ENV_NM_Crop') || rawName.startsWith('ENV_NM_Indoor_Crops'))
    return `${rawName} ｜ 溫室內部高架種植畦床與綠意農作物 (總種植建築面積 4,896 m²) [簽證圖 A0-1]`;
  if (rawName.startsWith('ENV_NM_'))
    return `${rawName} ｜ 高雄市內門區永吉段 597、598 地號農地基地 (8,247.68 m² · 建蔽率59.36% < 60%) [簽證圖 A0-1, A1-1]`;
  // 臺南市永康區忠孝運動公園風雨球場 (Y26P009017 · TNN-110PV1060 · 7榀門架/14柱/280片=154.00kWp) 結構計算書 BIM 構件說明
  if (rawName.startsWith('STR_ZX_SC_'))
    return `${rawName} ｜ 主鋼柱 SC：RH 300×300×10×15 (SN400 · L=7.254m · 無側撐柱高5.854m · 共14支) [結構計算書 P.12]`;
  if (rawName.startsWith('STR_ZX_SG_'))
    return `${rawName} ｜ 雙坡主斜梁 SG：RH 400×200×8×13 (SN400 · 半跨9.470m/全跨18.80m · 7榀門架) [結構計算書 P.9]`;
  if (rawName.startsWith('STR_ZX_Brace_UVC_'))
    return `${rawName} ｜ 柱頭45°斜向膝撐 UV-C：C 150×75×6.5×10 (SN400 · L=2.212m · 14支) [結構計算書 P.13, P.15]`;
  if (rawName.startsWith('STR_ZX_E1_'))
    return `${rawName} ｜ 縱向繫梁 E1：RH 300×150×6.5×9 (SN400 · 柱距5.000m) [結構計算書 P.10]`;
  if (rawName.startsWith('STR_ZX_CP_'))
    return `${rawName} ｜ 屋面縱向次梁 CP：RH 250×125×6×9 (SN400 · 跨距5.000m) [結構計算書 P.11]`;
  if (rawName.startsWith('STR_ZX_Purlins_CC125'))
    return `${rawName} ｜ 屋面檁條 CC 125×50×20×3.2@1000 (SSC400 · 計算長4.650m) [結構計算書 P.14]`;
  if (rawName.startsWith('JOINT_ZX_ColBeam_'))
    return `${rawName} ｜ 梁柱剛接詳圖(一)：PL16×300 + 柱腹板加勁板 PL8×372 & 柱腳基座板含十字加勁肋板 [結構計算書 P.15~21]`;
  if (rawName.startsWith('JOINT_ZX_Bolts_'))
    return `${rawName} ｜ 梁柱 8-M20×70L (A325) 高強度螺栓 & 柱腳 8支基礎錨栓 (@200mm) [結構計算書 P.15~18]`;
  if (rawName.startsWith('ENV_ZX_RC_Footings'))
    return `${rawName} ｜ 獨立基礎 2.0×2.0m RC基腳 (#4@150 雙向配筋 · 共14座) [結構計算書 P.26~28]`;
  if (rawName.startsWith('MEP_ZX_Corrugated_RoofDeck'))
    return `${rawName} ｜ 苔綠色鎂鋁鋅 760 浪板 K27 (0.5mm · 雙坡6.5° · 設計風速42.5m/s) [施工計畫 P.22]`;
  if (rawName.startsWith('MEP_ZX_AluRails'))
    return `${rawName} ｜ 屋面鋁擠型支架軌道 + 浪峰不鏽鋼自攻釘/7090矽利康防水 + 4處上壓塊(5,400Pa) [施工計畫 P.24]`;
  if (rawName.startsWith('MEP_ZX_RidgeWalkway'))
    return `${rawName} ｜ 屋脊檢修步道 + 四邊 90cm 熱浸鍍鋅安全欄杆 (L-38×t2.3) [施工計畫 P.25~26 圖17]`;
  if (rawName.startsWith('MEP_ZX_LED_CourtLights'))
    return `${rawName} ｜ 風雨球場夜間 LED 投光照明系統`;
  if (rawName.startsWith('MEP_ZX_Inverter_'))
    return `${rawName} ｜ 併網逆變器、DC/AC 配電盤體、KWH 電錶箱與熱浸鍍鋅線槽 [施工計畫 P.27]`;
  if (rawName.startsWith('PV_Mod_ZX_'))
    return `${rawName} ｜ 元晶 WST-595NGX72-AB (595Wp · 255片 = 151.725kWp · 5,400Pa抗風檢核) [施工計畫 P.22 圖12]`;
  if (rawName.startsWith('SOP_ZX_S1_'))
    return `${rawName} ｜ 假設工程：1.8m 全阻隔甲種安全圍籬 + 材料暫存區 (連桿/三角錐) [施工計畫 P.14~16]`;
  if (rawName.startsWith('SOP_ZX_S2_'))
    return `${rawName} ｜ 基礎開挖 GL-1300 + 100mm PC + F1 鋼筋籠 (2×2m #4@15 底版 + 16-#6 柱墩 + 8-M25) [施工計畫 P.21 圖11]`;
  if (rawName.startsWith('SOP_ZX_S4_'))
    return `${rawName} ｜ 25 噸移動式起重機進場吊裝作業 [施工計畫 P.14 圖6]`;
  if (rawName.startsWith('ENV_ZX_'))
    return `${rawName} ｜ 臺南市永康區忠孝運動公園 FIBA 標準籃球場 (28m×15m · 復華里忠孝路250號) [結構計算書 P.1]`;
  return rawName;
}

export type ProductTypeId =
  | 'sport_court'
  | 'ground_mount'
  | 'roof_canopy'
  | 'roof_flush'
  | 'agri_solar'
  | 'fish_outdoor'
  | 'fish_indoor';

export interface PanelItem2D {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  isActive: boolean;
  isCutout: boolean;
}

export interface SolarSite3DProps {
  productType: ProductTypeId;
  activeTemplatePreset?: string;
  siteWidth: number;
  siteLength: number;
  edgeClearance: number;
  siteShape: string;
  cutoutWidth: number;
  cutoutLength: number;
  dripHeight: number;
  tiltAngle: number;
  slopeType: 'single' | 'gable';
  buildingHeight: number;
  groundMountStyle: 'rows' | 'canopy';
  panelsData: PanelItem2D[];
  totalPanels: number;
  totalCapacityKW: number;
  externalCustomGlb?: { url: string; name: string } | null;
  onClearExternalGlb?: () => void;
}

/**
 * Helper: Build a 3D beam/cylinder/box connecting point p1 to p2
 */
function createMemberBetween(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  width: number,
  height: number,
  material: THREE.Material,
  isCylinder = false
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = isCylinder
    ? new THREE.CylinderGeometry(width / 2, width / 2, len, 10)
    : new THREE.BoxGeometry(width, height, len);

  const mesh = new THREE.Mesh(geo, material);
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  mesh.position.copy(mid);

  if (isCylinder) {
    const up = new THREE.Vector3(0, 1, 0);
    mesh.quaternion.setFromUnitVectors(up, dir.clone().normalize());
  } else {
    mesh.lookAt(p2);
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Helper: Build realistic H-Beam (I-Beam) with top flange, bottom flange, and web between p1 and p2
 */
function createHBeamBetween(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  H: number,
  B: number,
  tw: number,
  tf: number,
  material: THREE.Material
): THREE.Group {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const grp = new THREE.Group();
  if (len < 0.01) return grp;

  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  grp.position.copy(mid);
  grp.lookAt(p2);

  // Web (腹板)
  const webGeo = new THREE.BoxGeometry(tw, H - 2 * tf, len);
  const webMesh = new THREE.Mesh(webGeo, material);
  webMesh.castShadow = true;

  // Top flange (上翼板)
  const flGeo = new THREE.BoxGeometry(B, tf, len);
  const topFl = new THREE.Mesh(flGeo, material);
  topFl.position.y = (H - tf) / 2;
  topFl.castShadow = true;

  // Bottom flange (下翼板)
  const botFl = new THREE.Mesh(flGeo, material);
  botFl.position.y = -(H - tf) / 2;
  botFl.castShadow = true;

  grp.add(webMesh, topFl, botFl);
  return grp;
}

export default function SolarSite3DView({
  productType,
  activeTemplatePreset,
  siteWidth,
  siteLength,
  siteShape,
  cutoutWidth,
  cutoutLength,
  dripHeight,
  tiltAngle,
  slopeType,
  buildingHeight,
  groundMountStyle,
  panelsData,
  totalPanels,
  totalCapacityKW,
  externalCustomGlb,
  onClearExternalGlb,
}: SolarSite3DProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentGroupRef = useRef<THREE.Group | null>(null);
  const animFrameRef = useRef<number>(0);
  const glbInputRef = useRef<HTMLInputElement | null>(null);

  const [autoRotate, setAutoRotate] = useState(false);
  const [showStructure, setShowStructure] = useState(true);
  const [showMepAndRoof, setShowMepAndRoof] = useState(true);
  const [showEnvironment, setShowEnvironment] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cssFullscreenFallback, setCssFullscreenFallback] = useState(false);
  // 風雨球場專屬模式：'blender_a5_glb' = 嵵裡國小 156.75kWp；'blender_zhongxiao_glb' = Y26P009017 永康忠孝公園 151.725kWp；'custom_single' = 參數化模擬
  const [sportCourtSceneMode, setSportCourtSceneMode] = useState<'blender_a5_glb' | 'blender_zhongxiao_glb' | 'custom_single'>('blender_a5_glb');
  // 永康忠孝公園 8 階段施工動畫 SOP 狀態 (依施工計畫 V3-1)
  const [zxSopActive, setZxSopActive] = useState(false);
  const [zxSopStep, setZxSopStep] = useState<number>(8);
  const [zxSopPlaying, setZxSopPlaying] = useState(false);
  const [zxSopAutoCam, setZxSopAutoCam] = useState(true);
  const zxSopRootRef = useRef<THREE.Object3D | null>(null);
  const zxSopActorRigRef = useRef<ZhongxiaoSopActorRig | null>(null);
  const zxSopAnimStartRef = useRef<number>(performance.now());
  const zxSopStateRef = useRef<{ active: boolean; step: number }>({ active: false, step: 8 });

  useEffect(() => {
    zxSopStateRef.current = { active: zxSopActive, step: zxSopStep };
    zxSopAnimStartRef.current = performance.now();
    if (zxSopRootRef.current) {
      applyZhongxiaoSopToRoot(zxSopRootRef.current, zxSopActive, zxSopStep, 0);
    }
    if (zxSopActorRigRef.current) {
      zxSopActorRigRef.current.update(zxSopActive, zxSopStep, performance.now() / 1000, 0);
    }
    if (zxSopActive && zxSopAutoCam && cameraRef.current && controlsRef.current) {
      const focus = ZHONGXIAO_SOP_CAMERA_FOCUS[zxSopStep];
      if (focus) {
        cameraRef.current.position.set(...focus.pos);
        controlsRef.current.target.set(...focus.target);
        controlsRef.current.update();
      }
    }
  }, [zxSopActive, zxSopStep, zxSopAutoCam]);

  useEffect(() => {
    if (!zxSopActive || !zxSopPlaying) return;
    const timer = window.setInterval(() => {
      setZxSopStep(prev => {
        if (prev >= 8) {
          setZxSopPlaying(false);
          return 8;
        }
        return prev + 1;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [zxSopActive, zxSopPlaying]);

  useEffect(() => {
    if (productType !== 'sport_court' || sportCourtSceneMode !== 'blender_zhongxiao_glb') {
      setZxSopActive(false);
      setZxSopPlaying(false);
    }
  }, [productType, sportCourtSceneMode]);
  // 支援上傳任意自訂 Blender .glb 檔案即時預覽
  const [customGlbUrl, setCustomGlbUrl] = useState<string | null>(null);
  const [customGlbName, setCustomGlbName] = useState<string>('');
  const [glbLoading, setGlbLoading] = useState(false);
  const [selectedBimInfo, setSelectedBimInfo] = useState<string>('');
  // 屋頂平舖型專屬模式：'master_4bldgs' = 新市三廠四棟廠房 496.78kWp 標準母版全景 3D 演示；'custom_single' = 依左側自訂或切換其他模板模擬
  const [roofFlushSceneMode, setRoofFlushSceneMode] = useState<'master_4bldgs' | 'custom_single'>('master_4bldgs');
  // 地面型專屬模式：'master_houli' = 台中后里牛稠坑段山坡地 2,015.475kWp 標準母版全景；'blender_houliao_glb' = 澎湖後寮國小停車場 33kWp Blender 1:1 簽證圖模型；'custom_single' = 參數化模擬
  const [groundMountSceneMode, setGroundMountSceneMode] = useState<'master_houli' | 'blender_houliao_glb' | 'custom_single'>('master_houli');
  // 屋頂棚架型專屬模式：'master_porsche' = 台南保時捷中心 406.35kWp (945片) W型雙山形棚架+雙屋突 3D 演示；'custom_single' = 依左側自訂或切換其他模板模擬
  const [roofCanopySceneMode, setRoofCanopySceneMode] = useState<'master_porsche' | 'custom_single'>('master_porsche');
  // 農電共生專屬模式：'blender_neimen_glb' = 高雄內門永吉段 434.00kWp (700片/4,896m²) Blender 5.3 簽證圖 1:1 模型；'custom_single' = 參數化模擬
  const [agriSolarSceneMode, setAgriSolarSceneMode] = useState<'blender_neimen_glb' | 'custom_single'>('blender_neimen_glb');

  // 支援從外層頁面頂部按鈕直接匯入 Blender (.glb/.gltf)
  useEffect(() => {
    if (externalCustomGlb) {
      setCustomGlbUrl(externalCustomGlb.url);
      setCustomGlbName(externalCustomGlb.name);
      setSelectedBimInfo('');
    }
  }, [externalCustomGlb]);

  // 當外層切換不同範例模板預設時，自動同步 3D 母版全景 / Blender 1:1 模型 / 參數化模板模式
  useEffect(() => {
    setSelectedBimInfo('');
    if (!activeTemplatePreset) return;
    if (productType === 'sport_court') {
      if (activeTemplatePreset === 'sport_zhongxiao_glb' || activeTemplatePreset === 'tpl_sport_zhongxiao') {
        setSportCourtSceneMode('blender_zhongxiao_glb');
      } else if (activeTemplatePreset === 'sport_shili_156kw' || activeTemplatePreset === 'tpl_sport_shili') {
        setSportCourtSceneMode('blender_a5_glb');
      } else {
        setSportCourtSceneMode('custom_single');
      }
    } else if (productType === 'roof_flush') {
      setRoofFlushSceneMode(activeTemplatePreset === 'rf_xinshi_496kw' ? 'master_4bldgs' : 'custom_single');
    } else if (productType === 'ground_mount') {
      if (activeTemplatePreset === 'gm_houliao_33kw_glb' || activeTemplatePreset === 'tpl_gm_houliao') {
        setGroundMountSceneMode('blender_houliao_glb');
      } else if (activeTemplatePreset === 'gm_houli_2015kw') {
        setGroundMountSceneMode('master_houli');
      } else {
        setGroundMountSceneMode('custom_single');
      }
    } else if (productType === 'roof_canopy') {
      setRoofCanopySceneMode(activeTemplatePreset === 'rc_porsche_406kw' ? 'master_porsche' : 'custom_single');
    } else if (productType === 'agri_solar') {
      setAgriSolarSceneMode(
        activeTemplatePreset === 'agri_neimen_434kw_glb' || activeTemplatePreset === 'tpl_agri_greenhouse'
          ? 'blender_neimen_glb'
          : 'custom_single'
      );
    }
  }, [activeTemplatePreset, productType]);

  const W = Math.max(2, Number(siteWidth) || 20);
  const L = Math.max(2, Number(siteLength) || 15);
  const tiltRad = (Math.max(0, Math.min(45, Number(tiltAngle) || 6)) * Math.PI) / 180;
  const clearH = Math.max(0.2, Number(dripHeight) || 3);
  const bldgH = Math.max(3, Number(buildingHeight) || 7);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeaf2f8);
    scene.fog = new THREE.FogExp2(0xeaf2f8, 0.00065);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 1800);
    const maxDim = Math.max(W, L);
    camera.position.set(maxDim * 1.05, maxDim * 0.75, maxDim * 1.15);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 真實金屬與太陽能玻璃 PBR 環境反射貼圖 (IBL)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.62; // 允許由球場內部往仰角觀察 22m 屋脊斜隅與 +4.5m 設備平台
    controls.minDistance = 2;
    controls.maxDistance = 800;
    controls.target.set(0, 3.2, 0);
    controlsRef.current = controls;

    // 點擊 3D 構件進行 Raycast 檢視簽證圖構件編號與規格
    const raycaster = new THREE.Raycaster();
    const pointerDownPos = new THREE.Vector2();
    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos.set(ev.clientX, ev.clientY);
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y) > 5) return;
      if (!rendererRef.current || !cameraRef.current || !contentGroupRef.current) return;
      const rect = rendererRef.current.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, cameraRef.current);
      const hits = raycaster.intersectObjects(contentGroupRef.current.children, true);
      const hit = hits.find(h => h.object.visible && h.object.name);
      if (hit && hit.object.name) {
        setSelectedBimInfo(describeBimMember(hit.object.name));
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.78);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.5);
    hemiLight.position.set(0, 80, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    dirLight.position.set(60, 95, 55);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 350;
    const d = 85;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    scene.add(dirLight);

    const contentGroup = new THREE.Group();
    scene.add(contentGroup);
    contentGroupRef.current = contentGroup;

    const handleResize = () => {
      if (!mountRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      if (w <= 0 || h <= 0) return;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(container);

    const handleFullscreenChange = () => {
      const fsElem = document.fullscreenElement;
      setIsFullscreen(Boolean(fsElem && wrapperRef.current && fsElem === wrapperRef.current));
      window.setTimeout(handleResize, 60);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    const animate = () => {
      animFrameRef.current = requestAnimationFrame(animate);
      const nowMs = performance.now();
      if (zxSopStateRef.current.active) {
        const elapsedSec = (nowMs - zxSopAnimStartRef.current) / 1000;
        if (zxSopRootRef.current) {
          applyZhongxiaoSopToRoot(zxSopRootRef.current, true, zxSopStateRef.current.step, elapsedSec);
        }
        if (zxSopActorRigRef.current) {
          zxSopActorRigRef.current.update(true, zxSopStateRef.current.step, nowMs / 1000, elapsedSec);
        }
      } else if (zxSopActorRigRef.current) {
        zxSopActorRigRef.current.update(false, 8, nowMs / 1000, 1);
      }
      if (controlsRef.current) {
        controlsRef.current.update();
      }
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    };
    animate();

    return () => {
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      resizeObserver.disconnect();
      cancelAnimationFrame(animFrameRef.current);
      pmremGenerator.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Update autoRotate on controls
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
      controlsRef.current.autoRotateSpeed = 1.4;
    }
  }, [autoRotate]);

  // Auto-adjust camera distance nicely when switching productType or scene modes
  useEffect(() => {
    if (!cameraRef.current || !controlsRef.current) return;
    if (productType === 'sport_court' && sportCourtSceneMode === 'blender_a5_glb' && !customGlbUrl) {
      controlsRef.current.target.set(0, 4.5, 0);
      cameraRef.current.position.set(32, 22, 36);
    } else if (productType === 'sport_court' && sportCourtSceneMode === 'blender_zhongxiao_glb' && !customGlbUrl) {
      controlsRef.current.target.set(0, 4.2, 0);
      cameraRef.current.position.set(28, 19, 32);
    } else if (productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb' && !customGlbUrl) {
      controlsRef.current.target.set(-1.5, 2.2, 0);
      cameraRef.current.position.set(28, 16, 30);
    } else if (productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs') {
      controlsRef.current.target.set(0, 6.5, 0);
      cameraRef.current.position.set(58, 42, 68);
    } else if (productType === 'ground_mount' && groundMountSceneMode === 'master_houli' && !customGlbUrl) {
      controlsRef.current.target.set(2.0, 3.5, 5.0);
      cameraRef.current.position.set(-115, 92, 145);
    } else if (productType === 'roof_canopy' && roofCanopySceneMode === 'master_porsche') {
      controlsRef.current.target.set(0, 9.2, 0);
      cameraRef.current.position.set(52, 34, 62);
    } else if (productType === 'agri_solar' && agriSolarSceneMode === 'blender_neimen_glb' && !customGlbUrl) {
      controlsRef.current.target.set(0, 3.5, 0);
      cameraRef.current.position.set(78, 56, 94);
    } else {
      const maxDim = Math.max(W, L);
      const targetY = productType === 'roof_canopy' || productType === 'roof_flush' ? bldgH * 0.7 : 3.2;
      controlsRef.current.target.set(0, targetY, 0);
      cameraRef.current.position.set(maxDim * 0.95, maxDim * 0.65 + targetY, maxDim * 1.05);
    }
    controlsRef.current.update();
  }, [productType, sportCourtSceneMode, roofFlushSceneMode, groundMountSceneMode, roofCanopySceneMode, agriSolarSceneMode]);

  // Rebuild 3D geometry whenever parameters or layout change
  useEffect(() => {
    const group = contentGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0] as any;
      group.remove(child);
      if (child.geometry) child.geometry.dispose();
    }

    // ★ 若開啟「自訂上傳 .glb」或「Blender 5.3 簽證圖 1:1 模型 (.glb)」，直接透過 GLTFLoader 載入真實 Blender BIM 幾何
    const activeGlbPath =
      customGlbUrl ||
      (productType === 'sport_court' && sportCourtSceneMode === 'blender_a5_glb'
        ? '/models/a5_shili_sport_court.glb?v=2'
        : productType === 'sport_court' && sportCourtSceneMode === 'blender_zhongxiao_glb'
        ? '/models/sport_zhongxiao_park.glb?v=2'
        : productType === 'ground_mount' && groundMountSceneMode === 'master_houli'
        ? '/models/houli_ground_mount_2015kwp.glb?v=3'
        : productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb'
        ? '/models/houliao_ground_carport.glb?v=1'
        : productType === 'roof_canopy' && roofCanopySceneMode === 'master_porsche'
        ? '/models/porsche_roof_canopy_406kwp.glb?v=1'
        : productType === 'agri_solar' && agriSolarSceneMode === 'blender_neimen_glb'
        ? '/models/agri_solar_neimen_434kwp.glb?v=2'
        : null);

    if (activeGlbPath) {
      let cancelled = false;
      setGlbLoading(true);
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
      const gltfLoader = new GLTFLoader();
      gltfLoader.setDRACOLoader(dracoLoader);

      gltfLoader.load(
        activeGlbPath,
        gltf => {
          if (cancelled) return;
          setGlbLoading(false);
          const root = gltf.scene;

          // 自動依 Blender 物件命名前綴對應右上角三個圖層開關 (結構 / 浪板機電母索 / 場域環境)
          root.traverse(obj => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
            const nm = obj.name || '';
            if (nm.startsWith('SOP_ZX_')) {
              obj.visible = false;
            } else if (nm.startsWith('ENV_')) {
              obj.visible = showEnvironment;
            } else if (
              nm.startsWith('STR_') ||
              nm.startsWith('A5_SC') ||
              nm.startsWith('A5_SG') ||
              nm.startsWith('A5_E') ||
              nm.startsWith('A5_CP') ||
              nm.startsWith('A5_PP_Purlin') ||
              (nm.startsWith('JOINT_') && !nm.startsWith('JOINT_PV_') && !nm.startsWith('JOINT_Lifeline'))
            ) {
              obj.visible = showStructure;
            } else if (
              nm.startsWith('MEP_') ||
              nm.startsWith('JOINT_Lifeline') ||
              nm.startsWith('A5_F') ||
              nm.startsWith('A5_BR1') ||
              nm.startsWith('A5_D21') ||
              nm.startsWith('A5_PP4') ||
              nm.startsWith('PV_RoofDeck')
            ) {
              obj.visible = showMepAndRoof;
            }
          });

          if (zxSopActorRigRef.current) {
            zxSopActorRigRef.current.dispose();
            zxSopActorRigRef.current = null;
          }
          if (productType === 'sport_court' && sportCourtSceneMode === 'blender_zhongxiao_glb' && !customGlbUrl) {
            zxSopRootRef.current = root;
            applyZhongxiaoSopToRoot(root, zxSopStateRef.current.active, zxSopStateRef.current.step, 1);
            const rig = createZhongxiaoSopActorRig();
            rig.update(zxSopStateRef.current.active, zxSopStateRef.current.step, performance.now() / 1000, 1);
            zxSopActorRigRef.current = rig;
            group.add(rig.root);
          } else {
            zxSopRootRef.current = null;
          }

          // 若為使用者自行上傳之任意 .glb，自動計算邊界置中並貼齊地面 (Y=0) 與調整相機距離
          if (customGlbUrl) {
            const box = new THREE.Box3().setFromObject(root);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            root.position.set(-center.x, -box.min.y, -center.z);
            if (cameraRef.current && controlsRef.current) {
              const maxD = Math.max(size.x, size.y, size.z, 5);
              controlsRef.current.target.set(0, size.y * 0.35, 0);
              cameraRef.current.position.set(maxD * 0.95, maxD * 0.65, maxD * 1.1);
              controlsRef.current.update();
            }
          }

          group.add(root);
        },
        undefined,
        err => {
          console.error('GLB load failed:', err);
          if (!cancelled) setGlbLoading(false);
        }
      );

      return () => {
        cancelled = true;
        dracoLoader.dispose();
      };
    }

    const cw = Math.min(cutoutWidth, W);
    const cl = Math.min(cutoutLength, L);

    const isInsideFootprint = (px: number, py: number) => {
      if (siteShape === 'l-shape') {
        if (px > W - cw && py < cl) return false;
      } else if (siteShape === 'u-shape') {
        const cx1 = (W - cw) / 2;
        const cx2 = cx1 + cw;
        if (px > cx1 && px < cx2 && py < cl) return false;
      }
      return true;
    };

    const createFootprintShape = (inset = 0) => {
      const s = new THREE.Shape();
      const w0 = inset;
      const w1 = W - inset;
      const l0 = inset;
      const l1 = L - inset;
      if (siteShape === 'l-shape' && cw > 0 && cl > 0) {
        s.moveTo(w0 - W / 2, -(l0 - L / 2));
        s.lineTo(W - cw - inset - W / 2, -(l0 - L / 2));
        s.lineTo(W - cw - inset - W / 2, -(cl + inset - L / 2));
        s.lineTo(w1 - W / 2, -(cl + inset - L / 2));
        s.lineTo(w1 - W / 2, -(l1 - L / 2));
        s.lineTo(w0 - W / 2, -(l1 - L / 2));
        s.closePath();
      } else if (siteShape === 'u-shape' && cw > 0 && cl > 0) {
        const cx1 = (W - cw) / 2;
        const cx2 = cx1 + cw;
        s.moveTo(w0 - W / 2, -(l0 - L / 2));
        s.lineTo(cx1 - inset - W / 2, -(l0 - L / 2));
        s.lineTo(cx1 - inset - W / 2, -(cl + inset - L / 2));
        s.lineTo(cx2 + inset - W / 2, -(cl + inset - L / 2));
        s.lineTo(cx2 + inset - W / 2, -(l0 - L / 2));
        s.lineTo(w1 - W / 2, -(l0 - L / 2));
        s.lineTo(w1 - W / 2, -(l1 - L / 2));
        s.lineTo(w0 - W / 2, -(l1 - L / 2));
        s.closePath();
      } else {
        s.moveTo(w0 - W / 2, -(l0 - L / 2));
        s.lineTo(w1 - W / 2, -(l0 - L / 2));
        s.lineTo(w1 - W / 2, -(l1 - L / 2));
        s.lineTo(w0 - W / 2, -(l1 - L / 2));
        s.closePath();
      }
      return s;
    };

    const buildExtrudedSlab = (height: number, yBottom: number, color: number, inset = 0, opacity = 1) => {
      const shape = createFootprintShape(inset);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.7,
        metalness: 0.1,
        transparent: opacity < 1,
        opacity,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = yBottom;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      return mesh;
    };

    // =========================================================================
    // ★ 產品 3 專屬標準母版全景 3D 演示：台南保時捷中心 406.35kWp (945片) W型雙山形屋頂棚架 + 雙屋突 BIM
    //   嚴格依據《1140410 保時捷中心-太陽光電系統工程-簽證圖 (14P)》、《1140225模組配置圖v3》、《1140425 護籠爬梯位置圖 V2.1 (8P)》1:1 繪製：
    //   1. 保時捷 2F 現代 RC 展間建築 (1FL=0 / 2FL=+3.9m / RFL=+7.8m 屋頂停車甲板 + 1.5m 女兒牆 + 紅色Ø55cm消防環管 + 東南角斜切 + 東北汽車升降梯核心)
    //   2. 兩座既有屋突：西側 R1F 屋突 (+11.4m, 4.5×27m) 與 東北側 R2F 屋突 (+12.5m, 17.5×4.5m)
    //   3. 主屋頂 W/M 雙山形 5° 鋼構浪板棚架 (826片)：Y1~Y10 (52.1m) × X1~X10 (47.1m) 真實柱網，SC1 RH200×100 + 東側大跨 SC2 RH250×125 含斜撐、C150 檁條、X5 中央水槽、5 條粉紅維修步道
    //   4. 雙屋突 6° 撐高支架 (119片：R1F 72片 + R2F 47片)：RH150×75 柱梁 (前 707mm / 後 1180mm，斜梁 5,014mm) + C150 檁條
    //   5. 兩座 SUS304 護籠爬梯：護籠A (NW角跨紅消防管 3.85m 直立籠梯上 R1F) + 護籠B (NE側 2.33m 13°斜靠爬梯上 R2F)
    // =========================================================================
    if (productType === 'roof_canopy' && roofCanopySceneMode === 'master_porsche') {
      const to3DX = (e: number) => e - 26.05; // Y1=0 -> -26.05 (西), Y10=52.1 -> +26.05 (東)
      const to3DZ = (n: number) => -(n - 23.55); // X1=0 -> +23.55 (南), X10=47.1 -> -23.55 (北)

      const RFL = 7.8; // RFL 屋頂停車甲板高程 +7.80m (1FL=0, 2FL=+3.9m)
      const R1F_Y = 11.4; // 西側 R1F 屋突頂板 +11.40m (RFL + 3.60m)
      const R2F_Y = 12.5; // 東北 R2F 屋突頂板 +12.50m (RFL + 4.70m)
      const tilt5 = (5 * Math.PI) / 180;
      const tan5 = Math.tan(tilt5);
      const cos5 = Math.cos(tilt5);
      const sin5 = Math.sin(tilt5);
      const tilt6 = (6 * Math.PI) / 180;
      const tan6 = Math.tan(tilt6);
      const cos6 = Math.cos(tilt6);
      const sin6 = Math.sin(tilt6);

      // W/M 雙山形 5° 主屋架高程函數 (南 X1=0 → 脊1 X3=10.6 → 谷 X5=21.8 → 脊2 X7=33.4 → 北 X10=47.1)
      const getMainCanopyY = (n: number) => {
        const y0 = RFL + 2.5; // X1 南側滴水 +2.50m
        const yR1 = y0 + 10.6 * tan5; // X3 脊1 (+3.427m)
        const yVal = yR1 - (21.8 - 10.6) * tan5; // X5 中央谷線 (+2.447m)
        const yR2 = yVal + (33.4 - 21.8) * tan5; // X7 脊2 (+3.462m)
        if (n <= 10.6) return y0 + n * tan5;
        if (n <= 21.8) return yR1 - (n - 10.6) * tan5;
        if (n <= 33.4) return yVal + (n - 21.8) * tan5;
        return yR2 - (n - 33.4) * tan5;
      };

      const isInsideBuildingFootprint = (e: number, n: number) => {
        if (e < -0.1 || e > 52.2 || n < -0.1 || n > 47.2) return false;
        // 東南角斜切圓弧退縮 (X1~X3, Y7~Y9)
        if (n < 10.6 && e > 36.1 + (n / 10.6) * 15.8) return false;
        // 東北側汽車升降梯核心與 R2F 避讓區
        if (e > 34.0 && n > 37.5) return false;
        return true;
      };

      // 0. 基地地面與周邊道路
      const lotGeo = new THREE.PlaneGeometry(110, 100);
      lotGeo.rotateX(-Math.PI / 2);
      const lotMesh = new THREE.Mesh(lotGeo, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.92 }));
      lotMesh.position.y = -0.04;
      lotMesh.receiveShadow = true;
      group.add(lotMesh);

      const gridHelper = new THREE.GridHelper(110, 44, 0x64748b, 0xcbd5e1);
      gridHelper.position.y = -0.02;
      (gridHelper.material as THREE.Material).opacity = 0.28;
      (gridHelper.material as THREE.Material).transparent = true;
      group.add(gridHelper);

      // 1. 環境層：台南保時捷 2F RC 展間大樓、RFL 屋頂停車場、女兒牆、紅色消防管、R1F & R2F 雙屋突
      if (showEnvironment) {
        // 北安路一段道路與前庭柏油廣場
        const roadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
        const frontRoad = new THREE.Mesh(new THREE.BoxGeometry(108, 0.05, 13.5), roadMat);
        frontRoad.position.set(0, -0.015, to3DZ(-9.5));
        frontRoad.receiveShadow = true;
        group.add(frontRoad);

        // 車道黃/白標線
        const roadStripeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        for (let sx = -42; sx <= 42; sx += 8) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.02, 0.16), roadStripeMat);
          dash.position.set(sx, 0.02, to3DZ(-9.5));
          group.add(dash);
        }

        // 保時捷展間 2F 主體輪廓 Shape（ExtrudeGeometry rotateX(-PI/2) 後 Z = -shapeY，故 shapeY 須帶負號以維持 -to3DZ 方向）
        const bldgShape = new THREE.Shape();
        bldgShape.moveTo(to3DX(-4.8), -to3DZ(0.0));
        bldgShape.lineTo(to3DX(36.3), -to3DZ(0.0));
        bldgShape.lineTo(to3DX(52.1), -to3DZ(10.6)); // 東南斜切角
        bldgShape.lineTo(to3DX(52.1), -to3DZ(47.1));
        bldgShape.lineTo(to3DX(-4.8), -to3DZ(47.1));
        bldgShape.closePath();

        // 主結構樓體 (0 ~ +7.80m)
        const bldgGeo = new THREE.ExtrudeGeometry(bldgShape, { depth: RFL, bevelEnabled: false });
        bldgGeo.rotateX(-Math.PI / 2);
        const rcWallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, metalness: 0.18 });
        const bldgBody = new THREE.Mesh(bldgGeo, rcWallMat);
        bldgBody.position.y = 0;
        bldgBody.castShadow = true;
        bldgBody.receiveShadow = true;
        group.add(bldgBody);

        // 1F/2F 展間銀灰金屬鋁板飾帶與玻璃帷幕
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0x0ea5e9,
          metalness: 0.65,
          roughness: 0.15,
          transparent: true,
          opacity: 0.58,
        });
        const fasciaMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.35 });
        const southGlass = new THREE.Mesh(new THREE.BoxGeometry(36.0, 6.4, 0.25), glassMat);
        southGlass.position.set(to3DX(16.0), 3.4, to3DZ(-0.15));
        const southFascia = new THREE.Mesh(new THREE.BoxGeometry(42.0, 0.75, 1.4), fasciaMat);
        southFascia.position.set(to3DX(16.0), 7.42, to3DZ(-0.65));
        // 東南斜角玻璃與門廊
        const chamferLen = Math.hypot(52.1 - 36.3, 10.6);
        const chamferAngle = Math.atan2(10.6, 52.1 - 36.3);
        const chamferGlass = new THREE.Mesh(new THREE.BoxGeometry(chamferLen - 1.2, 6.4, 0.25), glassMat);
        chamferGlass.position.set(to3DX((36.3 + 52.1) / 2) + 0.1, 3.4, to3DZ(5.3) + 0.1);
        chamferGlass.rotation.y = chamferAngle;
        const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6.2, 34.0), glassMat);
        westGlass.position.set(to3DX(-4.92), 3.4, to3DZ(22.0));
        group.add(southGlass, southFascia, chamferGlass, westGlass);

        // RFL (+7.80m) 淺灰屋頂停車甲板與白色車位標線
        const rflDeckGeo = new THREE.ExtrudeGeometry(bldgShape, { depth: 0.08, bevelEnabled: false });
        rflDeckGeo.rotateX(-Math.PI / 2);
        const rflDeck = new THREE.Mesh(
          rflDeckGeo,
          new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 })
        );
        rflDeck.position.y = RFL;
        rflDeck.receiveShadow = true;
        group.add(rflDeck);

        // 屋頂停車格白線 (RFL 上方)
        const bayLineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
        for (let b = 4; b <= 34; b += 3.0) {
          const lineS = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 4.8), bayLineMat);
          lineS.position.set(to3DX(b), RFL + 0.09, to3DZ(5.5));
          const lineN = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 4.8), bayLineMat);
          lineN.position.set(to3DX(b), RFL + 0.09, to3DZ(30.5));
          group.add(lineS, lineN);
        }

        // 四周 1.50m RC 女兒牆 (+7.80m ~ +9.30m)
        const parapetMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
        const parapetSegs: Array<[number, number, number, number]> = [
          [-4.8, 0.0, 36.3, 0.0],
          [36.3, 0.0, 52.1, 10.6],
          [52.1, 10.6, 52.1, 47.1],
          [52.1, 47.1, -4.8, 47.1],
          [-4.8, 47.1, -4.8, 0.0],
        ];
        parapetSegs.forEach(([e1, n1, e2, n2]) => {
          const wall = createMemberBetween(
            new THREE.Vector3(to3DX(e1), RFL + 0.75, to3DZ(n1)),
            new THREE.Vector3(to3DX(e2), RFL + 0.75, to3DZ(n2)),
            0.22,
            1.5,
            parapetMat
          );
          group.add(wall);
        });

        // 屋頂外周紅色消防環管 (Ø55cm / 防火防碰撞示意管線，護籠A 須於 NW 角跨過此管)
        const firePipeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.45 });
        const firePipeSegs: Array<[number, number, number, number]> = [
          [-0.25, 0.4, -0.25, 46.6],
          [-0.25, 46.6, 51.6, 46.6],
          [51.6, 46.6, 51.6, 10.8],
          [-0.25, 0.4, 35.8, 0.4],
        ];
        firePipeSegs.forEach(([e1, n1, e2, n2]) => {
          const pipe = createMemberBetween(
            new THREE.Vector3(to3DX(e1), RFL + 0.38, to3DZ(n1)),
            new THREE.Vector3(to3DX(e2), RFL + 0.38, to3DZ(n2)),
            0.36,
            0.36,
            firePipeMat,
            true
          );
          group.add(pipe);
        });

        // 兩座既有 RC 屋突：西側 R1F (4.5×27m, +11.4m) 與 東北 R2F (17.5×4.5m, +12.5m)
        const penthouseMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 });
        const r1fBox = new THREE.Mesh(new THREE.BoxGeometry(4.5, R1F_Y - RFL, 27.0), penthouseMat);
        r1fBox.position.set(to3DX(-2.35), (RFL + R1F_Y) / 2, to3DZ(21.5));
        r1fBox.castShadow = true;
        r1fBox.receiveShadow = true;
        group.add(r1fBox);

        const r2fBox = new THREE.Mesh(new THREE.BoxGeometry(17.5, R2F_Y - RFL, 4.5), penthouseMat);
        r2fBox.position.set(to3DX(43.35), (RFL + R2F_Y) / 2, to3DZ(44.1));
        r2fBox.castShadow = true;
        r2fBox.receiveShadow = true;
        group.add(r2fBox);
      }

      // 2. 鋼構層：主屋頂 Y1~Y10 × X1~X10 柱網 (SC1 RH200×100 / SC2 RH250×125+斜撐)、W/M 雙山形 5° 主屋架、C150 檁條、雙屋突 6° 撐高架
      if (showStructure) {
        const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.58, roughness: 0.35 });
        const heavySteelMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.62, roughness: 0.32 });
        const braceMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.55, roughness: 0.38 });
        const purlinMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, metalness: 0.52, roughness: 0.4 });
        const pedMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.75 });
        const plateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.3 });

        const yGrid = [0, 6.0, 11.7, 17.1, 22.5, 27.9, 33.3, 38.7, 42.5, 44.1, 52.1];
        const xGrid = [0, 5.3, 10.6, 16.8, 21.8, 27.2, 33.4, 38.7, 44.0, 47.1];

        const pedPositions: THREE.Vector3[] = [];
        const platePositions: THREE.Vector3[] = [];

        yGrid.forEach(ePos => {
          const isHeavyEast = ePos >= 42.4; // SC2 大跨距區域 (Y8-2 ~ Y10)
          const colSizeW = isHeavyEast ? 0.25 : 0.2;
          const colSizeD = isHeavyEast ? 0.13 : 0.1;
          const colMat = isHeavyEast ? heavySteelMat : steelMat;

          const validNs: number[] = [];
          xGrid.forEach(nPos => {
            if (!isInsideBuildingFootprint(ePos, nPos)) return;
            validNs.push(nPos);

            const cx = to3DX(ePos);
            const cz = to3DZ(nPos);
            const topY = getMainCanopyY(nPos);

            // 防水無收縮水泥砂漿墩 (50mm+) 與 PL15 底板
            pedPositions.push(new THREE.Vector3(cx, RFL + 0.08, cz));
            platePositions.push(new THREE.Vector3(cx, RFL + 0.17, cz));

            // 鋼柱 SC1 / SC2
            const colMesh = createMemberBetween(
              new THREE.Vector3(cx, RFL + 0.18, cz),
              new THREE.Vector3(cx, topY, cz),
              colSizeW,
              colSizeD,
              colMat
            );
            group.add(colMesh);

            // 東側大跨距 SC2 柱頂斜撐接合 (Knee braces at Y10 / Y9)
            if (isHeavyEast && (nPos === 10.6 || nPos === 21.8 || nPos === 33.4)) {
              const bDir = nPos === 21.8 ? 1 : -1;
              const nBrace = Math.max(0, Math.min(47.1, nPos + bDir * 1.4));
              const brace = createMemberBetween(
                new THREE.Vector3(cx, topY - 0.85, cz),
                new THREE.Vector3(cx, getMainCanopyY(nBrace), to3DZ(nBrace)),
                0.09,
                0.09,
                braceMat
              );
              group.add(brace);
            }
          });

          // 南北向 W/M 雙山形 5° 主屋架斜梁 (沿有效柱線段連續連接)
          if (validNs.length >= 2) {
            const keyNodes = [validNs[0], 10.6, 21.8, 33.4, validNs[validNs.length - 1]].filter(
              (v, idx, arr) => v >= validNs[0] && v <= validNs[validNs.length - 1] && (idx === 0 || v > arr[idx - 1])
            );
            for (let i = 0; i < keyNodes.length - 1; i++) {
              const nA = keyNodes[i];
              const nB = keyNodes[i + 1];
              const p1 = new THREE.Vector3(to3DX(ePos), getMainCanopyY(nA) + 0.08, to3DZ(nA));
              const p2 = new THREE.Vector3(to3DX(ePos), getMainCanopyY(nB) + 0.08, to3DZ(nB));
              const rafter = createHBeamBetween(
                p1,
                p2,
                isHeavyEast ? 0.25 : 0.2,
                isHeavyEast ? 0.125 : 0.1,
                0.012,
                0.016,
                colMat
              );
              group.add(rafter);
            }
          }
        });

        // 批量渲染 RC 防水墩與 PL15 柱腳底板 (InstancedMesh)
        if (pedPositions.length > 0) {
          const pedInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.16, 0.42), pedMat, pedPositions.length);
          const pltInst = new THREE.InstancedMesh(
            new THREE.BoxGeometry(0.32, 0.025, 0.32),
            plateMat,
            platePositions.length
          );
          const dummy = new THREE.Object3D();
          pedPositions.forEach((p, idx) => {
            dummy.position.copy(p);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            pedInst.setMatrixAt(idx, dummy.matrix);
          });
          platePositions.forEach((p, idx) => {
            dummy.position.copy(p);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            pltInst.setMatrixAt(idx, dummy.matrix);
          });
          pedInst.instanceMatrix.needsUpdate = true;
          pltInst.instanceMatrix.needsUpdate = true;
          pedInst.castShadow = true;
          pedInst.receiveShadow = true;
          group.add(pedInst, pltInst);
        }

        // 東西向 C150×50×20×3.2 主檁條 (依 4 個坡面高程放置)
        for (let nPos = 0.8; nPos <= 46.2; nPos += 1.65) {
          let eStart = 0;
          let eEnd = 52.1;
          if (nPos < 10.6) {
            eEnd = Math.min(52.1, 36.1 + (nPos / 10.6) * 15.8);
          } else if (nPos > 37.5) {
            eEnd = 34.0;
          }
          if (eEnd - eStart > 2.0) {
            const p = createMemberBetween(
              new THREE.Vector3(to3DX(eStart), getMainCanopyY(nPos) + 0.16, to3DZ(nPos)),
              new THREE.Vector3(to3DX(eEnd), getMainCanopyY(nPos) + 0.16, to3DZ(nPos)),
              0.06,
              0.12,
              purlinMat
            );
            group.add(p);
          }
        }

        // 兩座屋突撐高架 (RH150×75×5×7 柱梁，6° 傾角，前柱 0.707m / 後柱 1.180m，斜梁 5,014mm + C150 檁條)
        // R1F 西側屋突 (+11.40m, 4.5×27m, 朝西 -X 下斜 6°)
        for (let nPos = 8.4; nPos <= 34.6; nPos += 4.35) {
          const pFront = new THREE.Vector3(to3DX(-4.45), R1F_Y + 0.71, to3DZ(nPos));
          const pRear = new THREE.Vector3(to3DX(-0.25), R1F_Y + 1.18, to3DZ(nPos));
          group.add(
            createMemberBetween(new THREE.Vector3(pFront.x, R1F_Y, pFront.z), pFront, 0.12, 0.12, steelMat),
            createMemberBetween(new THREE.Vector3(pRear.x, R1F_Y, pRear.z), pRear, 0.12, 0.12, steelMat),
            createHBeamBetween(
              new THREE.Vector3(to3DX(-4.85), R1F_Y + 0.71 - 0.4 * tan6, to3DZ(nPos)),
              new THREE.Vector3(to3DX(0.15), R1F_Y + 1.18 + 0.4 * tan6, to3DZ(nPos)),
              0.15,
              0.08,
              0.008,
              0.012,
              steelMat
            )
          );
        }
        [-4.2, -2.35, -0.5].forEach(ePos => {
          const yP = R1F_Y + 0.71 + (ePos + 4.45) * tan6 + 0.09;
          group.add(
            createMemberBetween(
              new THREE.Vector3(to3DX(ePos), yP, to3DZ(8.0)),
              new THREE.Vector3(to3DX(ePos), yP, to3DZ(35.2)),
              0.06,
              0.11,
              purlinMat
            )
          );
        });

        // R2F 東北屋突 (+12.50m, 17.5×4.5m, 朝南 +Z 下斜 6°)
        for (let ePos = 35.0; ePos <= 51.8; ePos += 3.35) {
          const pFront = new THREE.Vector3(to3DX(ePos), R2F_Y + 0.71, to3DZ(41.8));
          const pRear = new THREE.Vector3(to3DX(ePos), R2F_Y + 1.18, to3DZ(46.0));
          group.add(
            createMemberBetween(new THREE.Vector3(pFront.x, R2F_Y, pFront.z), pFront, 0.12, 0.12, steelMat),
            createMemberBetween(new THREE.Vector3(pRear.x, R2F_Y, pRear.z), pRear, 0.12, 0.12, steelMat),
            createHBeamBetween(
              new THREE.Vector3(to3DX(ePos), R2F_Y + 0.71 - 0.4 * tan6, to3DZ(41.4)),
              new THREE.Vector3(to3DX(ePos), R2F_Y + 1.18 + 0.4 * tan6, to3DZ(46.4)),
              0.15,
              0.08,
              0.008,
              0.012,
              steelMat
            )
          );
        }
        [42.0, 43.9, 45.8].forEach(nPos => {
          const yP = R2F_Y + 0.71 + (nPos - 41.8) * tan6 + 0.09;
          group.add(
            createMemberBetween(
              new THREE.Vector3(to3DX(34.6), yP, to3DZ(nPos)),
              new THREE.Vector3(to3DX(52.1), yP, to3DZ(nPos)),
              0.06,
              0.11,
              purlinMat
            )
          );
        });
      }

      // 3. 浪板頂蓋、中央水槽、5 條粉紅維修步道與 SUS304 護籠爬梯 (護籠A / 護籠B)
      if (showMepAndRoof) {
        const deckMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          metalness: 0.42,
          roughness: 0.48,
          side: THREE.DoubleSide,
        });
        const gutterMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.68, roughness: 0.32 });
        const walkwayMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55, metalness: 0.25 });
        const cageMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.25 });

        // W/M 雙山形 4 段浪板頂蓋 (分開西半主區 0~34.2m 與中東段 34.2~52.1m，避讓東北角汽車升降梯)
        const roofSlopes: Array<{ n1: number; n2: number; rotX: number; hasNE: boolean; hasSE: boolean }> = [
          { n1: 0.0, n2: 10.6, rotX: +tilt5, hasNE: true, hasSE: true },
          { n1: 10.6, n2: 21.8, rotX: -tilt5, hasNE: true, hasSE: false },
          { n1: 21.8, n2: 33.4, rotX: +tilt5, hasNE: true, hasSE: false },
          { n1: 33.4, n2: 47.1, rotX: -tilt5, hasNE: false, hasSE: false },
        ];

        roofSlopes.forEach(s => {
          const spanN = s.n2 - s.n1;
          const midN = (s.n1 + s.n2) / 2;
          const midY = getMainCanopyY(midN) + 0.23;
          const slopeLen = spanN / cos5;

          // 西側 0 ~ 34.2m 完整覆蓋
          const westDeck = new THREE.Mesh(new THREE.BoxGeometry(34.2, 0.045, slopeLen), deckMat);
          westDeck.position.set(to3DX(17.1), midY, to3DZ(midN));
          westDeck.rotation.x = s.rotX;
          westDeck.castShadow = true;
          westDeck.receiveShadow = true;
          group.add(westDeck);

          // 東側 34.2 ~ 52.1m (避讓 Slope 4 東北汽車升降梯 & Slope 1 東南斜角)
          if (s.hasSE) {
            // Slope 1 東南斜切梯形浪板 (rotateX(-PI/2) 後 finalZ = -shapeY，故南側 +halfLen 對應 shapeY = -halfLen)
            const trapShape = new THREE.Shape();
            const halfLen = slopeLen / 2;
            trapShape.moveTo(to3DX(34.2), -halfLen); // n=0 (south -> finalZ = +halfLen)
            trapShape.lineTo(to3DX(36.3), -halfLen);
            trapShape.lineTo(to3DX(52.1), +halfLen); // n=10.6 (north -> finalZ = -halfLen)
            trapShape.lineTo(to3DX(34.2), +halfLen);
            trapShape.closePath();
            const trapGeo = new THREE.ExtrudeGeometry(trapShape, { depth: 0.045, bevelEnabled: false });
            trapGeo.rotateX(-Math.PI / 2);
            const trapDeck = new THREE.Mesh(trapGeo, deckMat);
            trapDeck.position.set(0, midY - 0.02, to3DZ(midN));
            trapDeck.rotation.x = s.rotX;
            trapDeck.castShadow = true;
            trapDeck.receiveShadow = true;
            group.add(trapDeck);
          } else if (s.hasNE) {
            const eastDeck = new THREE.Mesh(new THREE.BoxGeometry(17.9, 0.045, slopeLen), deckMat);
            eastDeck.position.set(to3DX(34.2 + 8.95), midY, to3DZ(midN));
            eastDeck.rotation.x = s.rotX;
            eastDeck.castShadow = true;
            eastDeck.receiveShadow = true;
            group.add(eastDeck);
          } else {
            // Slope 4 東半 34.2~52.1 僅延伸至 n=37.6
            const subSpanN = 37.6 - 33.4;
            const subMidN = (33.4 + 37.6) / 2;
            const subDeck = new THREE.Mesh(new THREE.BoxGeometry(17.9, 0.045, subSpanN / cos5), deckMat);
            subDeck.position.set(to3DX(34.2 + 8.95), getMainCanopyY(subMidN) + 0.23, to3DZ(subMidN));
            subDeck.rotation.x = s.rotX;
            subDeck.receiveShadow = true;
            group.add(subDeck);
          }
        });

        // X5 中央山谷不鏽鋼集水天溝 (n=21.8, e=0~52.1)
        const valleyGutter = new THREE.Mesh(new THREE.BoxGeometry(52.2, 0.14, 0.42), gutterMat);
        valleyGutter.position.set(to3DX(26.05), getMainCanopyY(21.8) + 0.2, to3DZ(21.8));
        group.add(valleyGutter);

        // 5 條粉紅色維修步道：西側縱向 + 南緣 + X3 脊1 + X5 谷線 + X7 脊2
        [
          { n: 0.55, e1: 0.4, e2: 35.6 },
          { n: 10.6, e1: 0.4, e2: 51.6 },
          { n: 21.8, e1: 0.4, e2: 51.6 },
          { n: 33.4, e1: 0.4, e2: 51.6 },
        ].forEach(w => {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(w.e2 - w.e1, 0.04, 0.48), walkwayMat);
          strip.position.set(to3DX((w.e1 + w.e2) / 2), getMainCanopyY(w.n) + 0.28, to3DZ(w.n));
          group.add(strip);
        });
        // 西側縱向步道 (沿各坡度分段貼合)
        roofSlopes.forEach(s => {
          const midN = (s.n1 + s.n2) / 2;
          const spanLen = (s.n2 - s.n1) / cos5;
          const wStrip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, spanLen), walkwayMat);
          wStrip.position.set(to3DX(0.75), getMainCanopyY(midN) + 0.28, to3DZ(midN));
          wStrip.rotation.x = s.rotX;
          group.add(wStrip);
        });

        // 輔助：繪製 SUS304 安全護籠爬梯 (寬 50cm，含踏棍、安全護籠圓環與縱桿)
        const buildCagedLadder = (
          basePos: THREE.Vector3,
          totalH: number,
          cageStartH: number,
          tiltRadZ: number,
          yawY: number
        ) => {
          const ladGrp = new THREE.Group();
          ladGrp.position.copy(basePos);
          ladGrp.rotation.y = yawY;
          ladGrp.rotation.z = tiltRadZ;

          const W_LAD = 0.5;
          // 兩側直立主邊桿 (寬 50cm)
          [-W_LAD / 2, W_LAD / 2].forEach(lx => {
            const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, totalH, 8), cageMat);
            rail.position.set(lx, totalH / 2, 0);
            ladGrp.add(rail);
          });
          // 踏棍 (每 30cm 一階)
          for (let h = 0.3; h < totalH - 0.15; h += 0.3) {
            const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, W_LAD, 8), cageMat);
            rung.rotation.z = Math.PI / 2;
            rung.position.set(0, h, 0);
            ladGrp.add(rung);
          }
          // 天鵝頸頂部雙側扶手 (+45cm)
          [-W_LAD / 2, W_LAD / 2].forEach(lx => {
            const arch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.45, 0.45), cageMat);
            arch.position.set(lx, totalH + 0.15, -0.2);
            ladGrp.add(arch);
          });
          // SUS304 安全護籠圓環 + 5 根縱桿
          for (let h = cageStartH; h <= totalH; h += 0.55) {
            const hoopGeo = new THREE.TorusGeometry(0.36, 0.014, 6, 16);
            hoopGeo.rotateX(Math.PI / 2);
            const hoop = new THREE.Mesh(hoopGeo, cageMat);
            hoop.position.set(0, h, 0.32);
            ladGrp.add(hoop);
          }
          const cageHeight = Math.max(0.4, totalH - cageStartH);
          for (let a = 0; a < 5; a++) {
            const ang = (-60 + a * 30) * (Math.PI / 180);
            const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, cageHeight, 6), cageMat);
            bar.position.set(Math.sin(ang) * 0.36, cageStartH + cageHeight / 2, 0.32 + Math.cos(ang) * 0.36);
            ladGrp.add(bar);
          }
          group.add(ladGrp);
        };

        // 護籠A：西北角 RFL (+7.8m) → R1F (+11.4m)，總高 3.85m，底部留 60cm 跨越 Ø55cm 紅消防水管
        buildCagedLadder(
          new THREE.Vector3(to3DX(-0.25), RFL + 0.6, to3DZ(34.2)),
          3.45,
          1.4,
          0,
          Math.PI / 2
        );
        // 護籠B：東北側主屋頂棚架 (X8=38.7m, +10.8m) → R2F (+12.5m)，總高 2.33m，13° 斜靠角
        buildCagedLadder(
          new THREE.Vector3(to3DX(34.5), RFL + 2.75, to3DZ(41.2)),
          2.33,
          1.1,
          (13 * Math.PI) / 180,
          Math.PI / 2
        );
      }

      // 4. 精準排佈 945 片怡和 430Wp PV 模組 (主屋頂 W型棚架 826 片 + 雙屋突撐高架 R1F 72 + R2F 47 = 119 片)
      interface PvPlacement {
        x: number;
        y: number;
        z: number;
        rotX: number;
        rotZ: number;
        wX: number;
        lZ: number;
      }
      const placements: PvPlacement[] = [];

      // 4.1 主屋頂 4 個 5° 坡面 (826 片)
      const colsE: number[] = [];
      for (let e = 1.65; e <= 50.9; e += 1.165) colsE.push(e); // 43 cols

      const mainSlopeRows: Array<{ ns: number[]; rotX: number }> = [
        { ns: [1.5, 3.3, 5.1, 6.9, 8.7], rotX: +tilt5 }, // Slope 1: 南低北高 (+5°)
        { ns: [12.1, 13.9, 15.7, 17.5, 19.3], rotX: -tilt5 }, // Slope 2: 南高北低 (-5°)
        { ns: [23.3, 25.1, 26.9, 28.7, 30.5, 32.3], rotX: +tilt5 }, // Slope 3: 南低北高 (+5°)
        { ns: [34.8, 36.6, 38.4, 40.2, 42.0], rotX: -tilt5 }, // Slope 4: 南高北低 (-5°)
      ];

      mainSlopeRows.forEach(sr => {
        sr.ns.forEach(n => {
          colsE.forEach(e => {
            if (!isInsideBuildingFootprint(e, n)) return;
            const yRoof = getMainCanopyY(n) + 0.295; // 貼合浪板上方 +0.065m (鋁軌與 h 夾具高度)
            placements.push({
              x: to3DX(e),
              y: yRoof,
              z: to3DZ(n),
              rotX: sr.rotX,
              rotZ: 0,
              wX: 1.134,
              lZ: 1.722,
            });
          });
        });
      });

      // 4.2 西側屋突 R1F 6° 撐高架 (3 rows × 24 cols = 72 片，朝西 -X 下斜 6° → rotZ = +6°)
      const r1fRowsE = [-4.05, -2.3, -0.55];
      for (let c = 0; c < 24; c++) {
        const n = 8.4 + c * 1.15;
        r1fRowsE.forEach(e => {
          const yP = R1F_Y + 0.71 + (e + 4.45) * tan6 + 0.165;
          placements.push({
            x: to3DX(e),
            y: yP,
            z: to3DZ(n),
            rotX: 0,
            rotZ: +tilt6,
            wX: 1.722,
            lZ: 1.134,
          });
        });
      }

      // 4.3 東北屋突 R2F 6° 撐高架 (3 rows × 16 cols - 1 = 47 片，朝南 +Z 下斜 6° → rotX = +6°)
      const r2fRowsN = [42.05, 43.8, 45.55];
      for (let c = 0; c < 16; c++) {
        const e = 34.8 + c * 1.15;
        r2fRowsN.forEach((n, rIdx) => {
          if (c === 15 && rIdx === 0) return; // 東南隅避讓攀登口 (= 47 片)
          const yP = R2F_Y + 0.71 + (n - 41.8) * tan6 + 0.165;
          placements.push({
            x: to3DX(e),
            y: yP,
            z: to3DZ(n),
            rotX: +tilt6,
            rotZ: 0,
            wX: 1.134,
            lZ: 1.722,
          });
        });
      }

      // InstancedMesh 批次繪製全部 945 片太陽能模組 (鋁框 + 深藍矽晶電池片)
      const frameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.25 });
      const cellMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.18 });
      const unitFrameGeo = new THREE.BoxGeometry(1, 0.04, 1);
      const unitCellGeo = new THREE.BoxGeometry(0.95, 0.048, 0.96);

      const frameInst = new THREE.InstancedMesh(unitFrameGeo, frameMat, placements.length);
      const cellInst = new THREE.InstancedMesh(unitCellGeo, cellMat, placements.length);
      const pvDummy = new THREE.Object3D();

      placements.forEach((p, idx) => {
        pvDummy.position.set(p.x, p.y, p.z);
        pvDummy.rotation.set(p.rotX, 0, p.rotZ);
        pvDummy.scale.set(p.wX, 1, p.lZ);
        pvDummy.updateMatrix();
        frameInst.setMatrixAt(idx, pvDummy.matrix);
        cellInst.setMatrixAt(idx, pvDummy.matrix);
      });
      frameInst.instanceMatrix.needsUpdate = true;
      cellInst.instanceMatrix.needsUpdate = true;
      frameInst.castShadow = true;
      frameInst.receiveShadow = true;
      group.add(frameInst, cellInst);
      return;
    }

    // =========================================================================
    // ★ 產品 5 專屬標準母版全景 3D 演示：台南新市三廠 496.78kWp (842片) 四棟廠房全區 BIM
    //   嚴格依據《屋頂平鋪型設計模板》全套圖說 (收方圖、結構簽證、70頁11m轉折爬梯平台加工圖、台電送審跨棟施工圖) 1:1 繪製：
    //   1. A棟(19.2×68m, 366片)、B棟(18×60m, 272片 + 屋脊6顆圓形通風球與採光帶避讓)、D棟(25×14m, 102片)、C棟(25×14m, 102片)
    //   2. A區 & B區 2座 11m 高空爬梯與 +5.825m 轉折休息平台 (SC1~3 RH125×125 柱 + BS1 底板 4-M12錨栓、SG 梁、SV1 斜撐、PL3 花紋鋼板 D1~8、SUS304 40×20 護欄 HL1~3、DST1~4 四段白鐵沖孔護籠爬梯)
    //   3. C75×45×15×2.3 平鋪主軌 + 一般浪板綠色 h 腳座 (1658支) + 屋脊中脊橘色 L 腳座與增高片 (260支)
    //   4. 屋脊與橫向菱形網維修步道 (190m) + 四棟屋頂外周 1m 高角鐵安全母索圍籬含 50cm 內向斜撐 (450m)
    //   5. 跨廠區車道地下開挖埋管溝槽 (寬600×深750mm 埋 PVC Ø100+Ø52 覆 300mm 混凝土) + 1F 設備區 6台逆變器(490kW) + #A/#B 300×100鋁線槽 + AC-1總盤 + AUO監控箱 + KWH壁掛CT表箱 + 1000A受電箱 + 屋頂PVC清洗給水路
    // =========================================================================
    if (productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs') {
      // 座標原點平移：全區範圍 X = 0~54m (中心 27m), Y_plan = 0~86m (中心 43m -> Three.js Z = -(yPlan - 43))
      const to3DX = (xp: number) => xp - 27.0;
      const to3DZ = (yp: number) => -(yp - 43.0);

      // 0. 廠區柏油車道與基地地坪
      const siteGroundGeo = new THREE.PlaneGeometry(110, 130);
      siteGroundGeo.rotateX(-Math.PI / 2);
      const siteGround = new THREE.Mesh(
        siteGroundGeo,
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.92 })
      );
      siteGround.position.y = -0.06;
      siteGround.receiveShadow = true;
      group.add(siteGround);

      const siteGrid = new THREE.GridHelper(120, 40, 0x64748b, 0xcbd5e1);
      siteGrid.position.y = -0.04;
      (siteGrid.material as THREE.Material).opacity = 0.3;
      (siteGrid.material as THREE.Material).transparent = true;
      group.add(siteGrid);

      if (showEnvironment) {
        // 廠區柏油主車道 (A/B 棟之間南北向車道 X=19.2~32m，以及 A/B 與 C/D 棟之間東西向車道 Y=68~72m)
        const roadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
        const roadNS = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.04, 76), roadMat);
        roadNS.position.set(to3DX(25.6), -0.02, to3DZ(36));
        const roadEW = new THREE.Mesh(new THREE.BoxGeometry(62, 0.045, 4.2), roadMat);
        roadEW.position.set(to3DX(27), -0.015, to3DZ(70));
        group.add(roadNS, roadEW);

        // 車道白色標線
        const roadLineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
        for (let ry = 4; ry <= 64; ry += 6) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 2.6), roadLineMat);
          dash.position.set(to3DX(25.6), -0.01, to3DZ(ry));
          group.add(dash);
        }
      }

      // 四棟廠房幾何定義
      interface FactoryDef {
        id: 'A' | 'B' | 'C' | 'D';
        x1: number;
        x2: number;
        y1: number;
        y2: number;
        zEave: number;
        zRidge: number;
        dir: 'NS' | 'EW';
      }
      const factories: FactoryDef[] = [
        { id: 'A', x1: 0, x2: 19.2, y1: 0, y2: 68.0, zEave: 10.33, zRidge: 11.3, dir: 'NS' },
        { id: 'B', x1: 32.0, x2: 50.0, y1: 8.0, y2: 68.0, zEave: 10.35, zRidge: 11.3, dir: 'NS' },
        { id: 'D', x1: 0, x2: 25.0, y1: 72.0, y2: 86.0, zEave: 10.3, zRidge: 11.2, dir: 'EW' },
        { id: 'C', x1: 29.0, x2: 54.0, y1: 72.0, y2: 86.0, zEave: 10.3, zRidge: 11.2, dir: 'EW' },
      ];

      const wallCladMat = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.65,
        metalness: 0.2,
      });
      const wallTrimMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a8a,
        roughness: 0.5,
        metalness: 0.35,
      });
      const roofSheetMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.5,
        metalness: 0.4,
      });
      const skylightMat = new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.72,
        roughness: 0.2,
      });
      const ventMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.78,
        roughness: 0.22,
      });

      // 輔助：計算任一棟廠房屋面高度與坡角
      const getBldgRoofY = (b: FactoryDef, xp: number, yp: number) => {
        if (b.dir === 'NS') {
          const xm = (b.x1 + b.x2) / 2;
          const halfW = (b.x2 - b.x1) / 2;
          return b.zRidge - (Math.abs(xp - xm) / halfW) * (b.zRidge - b.zEave);
        } else {
          const ym = (b.y1 + b.y2) / 2;
          const halfW = (b.y2 - b.y1) / 2;
          return b.zRidge - (Math.abs(yp - ym) / halfW) * (b.zRidge - b.zEave);
        }
      };

      // 1. 繪製四棟既有鋼構雙坡廠房實體 + 鐵捲門 + 採光浪板帶 + B棟屋脊 6 顆圓形通風球
      if (showEnvironment) {
        factories.forEach(b => {
          const wX = b.x2 - b.x1;
          const lY = b.y2 - b.y1;
          const cx = to3DX((b.x1 + b.x2) / 2);
          const cz = to3DZ((b.y1 + b.y2) / 2);

          // 廠房牆體與藍色包邊收頭
          const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(wX, b.zEave, lY), wallCladMat);
          bodyMesh.position.set(cx, b.zEave / 2, cz);
          bodyMesh.castShadow = true;
          bodyMesh.receiveShadow = true;
          group.add(bodyMesh);

          const basePlinth = new THREE.Mesh(
            new THREE.BoxGeometry(wX + 0.16, 0.8, lY + 0.16),
            new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 })
          );
          basePlinth.position.set(cx, 0.4, cz);
          group.add(basePlinth);

          // 雙坡山牆與屋頂浪板
          if (b.dir === 'NS') {
            const halfW = wX / 2;
            const slopeAng = Math.atan2(b.zRidge - b.zEave, halfW);
            const slopeLen = Math.hypot(halfW + 0.3, b.zRidge - b.zEave);

            // 山牆三角面
            const gShape = new THREE.Shape();
            gShape.moveTo(-halfW, 0);
            gShape.lineTo(0, b.zRidge - b.zEave);
            gShape.lineTo(halfW, 0);
            gShape.closePath();
            const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: lY, bevelEnabled: false });
            const gMesh = new THREE.Mesh(gGeo, wallCladMat);
            gMesh.position.set(cx, b.zEave, cz - lY / 2);
            group.add(gMesh);

            // 左右兩坡屋頂浪板
            const westRoof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.1, lY + 0.4), roofSheetMat);
            westRoof.position.set(cx - halfW / 2, (b.zEave + b.zRidge) / 2, cz);
            westRoof.rotation.z = slopeAng;
            const eastRoof = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.1, lY + 0.4), roofSheetMat);
            eastRoof.position.set(cx + halfW / 2, (b.zEave + b.zRidge) / 2, cz);
            eastRoof.rotation.z = -slopeAng;
            westRoof.receiveShadow = true;
            eastRoof.receiveShadow = true;
            group.add(westRoof, eastRoof);

            // 既有廠房採光帶示意 (每 12m 一道 PC 透明採光浪板)
            for (let sy = b.y1 + 8; sy <= b.y2 - 8; sy += 14) {
              const skW = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.88, 0.12, 1.05), skylightMat);
              skW.position.set(cx - halfW / 2, (b.zEave + b.zRidge) / 2 + 0.01, to3DZ(sy));
              skW.rotation.z = slopeAng;
              const skE = skW.clone();
              skE.position.set(cx + halfW / 2, (b.zEave + b.zRidge) / 2 + 0.01, to3DZ(sy));
              skE.rotation.z = -slopeAng;
              group.add(skW, skE);
            }

            // 廠房大鐵捲門
            const doorMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.45, roughness: 0.5 });
            for (const dy of [b.y1 + 12, b.y2 - 14]) {
              const doorX = b.id === 'A' ? to3DX(b.x2 + 0.05) : to3DX(b.x1 - 0.05);
              const rollerDoor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.5, 4.8), doorMat);
              rollerDoor.position.set(doorX, 2.25, to3DZ(dy));
              group.add(rollerDoor);
            }
          } else {
            // ★ C、D 棟 (東西向長軸，屋脊沿 X 軸延伸，南北雙坡對稱山形屋頂 — 嚴格對齊 C,D 側視剖面圖)
            const halfW = lY / 2;
            const slopeAng = Math.atan2(b.zRidge - b.zEave, halfW);
            const slopeLen = Math.hypot(halfW + 0.15, b.zRidge - b.zEave);

            // 直接建立東西兩端山牆三角面 (避免 ExtrudeGeometry 旋轉偏移，確保 100% 精準封合東西山牆與雙坡屋頂！)
            const gableShapeYZ = new THREE.Shape();
            gableShapeYZ.moveTo(-halfW, 0);
            gableShapeYZ.lineTo(0, b.zRidge - b.zEave);
            gableShapeYZ.lineTo(halfW, 0);
            gableShapeYZ.closePath();
            const gableTriGeo = new THREE.ShapeGeometry(gableShapeYZ);
            gableTriGeo.rotateY(Math.PI / 2); // Shape X -> -Z, Shape Y -> +Y (對稱三角面無正負偏移)
            const doubleWallMat = wallCladMat.clone();
            doubleWallMat.side = THREE.DoubleSide;
            const westGable = new THREE.Mesh(gableTriGeo, doubleWallMat);
            westGable.position.set(cx - wX / 2, b.zEave, cz);
            const eastGable = new THREE.Mesh(gableTriGeo, doubleWallMat);
            eastGable.position.set(cx + wX / 2, b.zEave, cz);
            group.add(westGable, eastGable);

            // ★ 嚴格依據 Three.js 右手系繞 X 軸旋轉矩陣 y' = y*cos(θ) - z*sin(θ)：
            //   - 北坡 (位於 z = cz - halfW/2)：當 local z > 0 (朝向屋脊 cz) 時，高度 y' 必須上升 (+)，故 -z*sin(θ) > 0 => θ = -slopeAng！
            //   - 南坡 (位於 z = cz + halfW/2)：當 local z > 0 (朝向南簷 cz + halfW) 時，高度 y' 必須下降 (-)，故 -z*sin(θ) < 0 => θ = +slopeAng！
            const northRoof = new THREE.Mesh(new THREE.BoxGeometry(wX + 0.3, 0.1, slopeLen), roofSheetMat);
            northRoof.position.set(cx, (b.zEave + b.zRidge) / 2, cz - halfW / 2);
            northRoof.rotation.x = -slopeAng;

            const southRoof = new THREE.Mesh(new THREE.BoxGeometry(wX + 0.3, 0.1, slopeLen), roofSheetMat);
            southRoof.position.set(cx, (b.zEave + b.zRidge) / 2, cz + halfW / 2);
            southRoof.rotation.x = slopeAng;

            northRoof.receiveShadow = true;
            southRoof.receiveShadow = true;
            group.add(northRoof, southRoof);

            // 既有 C 型鋼檁條示意 (對齊 C,D 側視剖面圖：每坡 7 道東西向 C 型鋼緊貼於屋頂浪板正下方)
            const cPurlinMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 });
            for (const side of [-1, 1]) {
              // side = -1 為南坡 (ypPurlin < ym -> z > cz -> rotX = +slopeAng)
              // side = +1 為北坡 (ypPurlin > ym -> z < cz -> rotX = -slopeAng)
              const purlinRotX = side === -1 ? slopeAng : -slopeAng;
              for (let k = 0; k < 7; k++) {
                const ypPurlin = (b.y1 + b.y2) / 2 + side * (0.65 + k * 0.88);
                const py = getBldgRoofY(b, (b.x1 + b.x2) / 2, ypPurlin) - 0.06;
                const purlinBar = new THREE.Mesh(new THREE.BoxGeometry(wX + 0.05, 0.1, 0.06), cPurlinMat);
                purlinBar.position.set(cx, py, to3DZ(ypPurlin));
                purlinBar.rotation.x = purlinRotX;
                group.add(purlinBar);
              }
            }

            // 屋脊中脊蓋板收頭
            const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(wX + 0.32, 0.07, 0.42), roofSheetMat);
            ridgeCap.position.set(cx, b.zRidge + 0.03, cz);
            group.add(ridgeCap);
          }
        });

        // ★ B 棟屋脊 6 顆大型圓形自然通風球 (收方避讓關鍵重點：Ø1.6m × 高 0.95m)
        for (let i = 0; i < 6; i++) {
          const vy = 28.0 + i * 5.2;
          const vg = new THREE.Group();
          vg.position.set(to3DX(41.0), 11.3, to3DZ(vy));
          const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.45, 16), ventMat);
          neck.position.y = 0.22;
          const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.78, 0.68, 20), ventMat);
          dome.position.y = 0.72;
          const cap = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.22, 20), ventMat);
          cap.position.y = 1.15;
          vg.add(neck, dome, cap);
          group.add(vg);
        }
      }

      // 2. 鋼構工程：
      //    (A) A區 & B區 2座 11m 高空爬梯與 +5.825m 中繼轉折休息平台 (依 70頁加工圖 RH125×125 + SV1斜撐 + PL3花板 + SUS304護欄 + 4段式護籠爬梯)
      //    (B) 屋頂平鋪支架 C75×45×15×2.3 主軌 + 浪板波峰綠色 h 腳座 + 屋脊中脊橘色 L 腳座與增高片
      //    (C) 屋頂菱形擴張網維修步道 (190m) + 四棟屋頂外周 1m 安全母索圍籬含 50cm 內向斜撐 (450m)
      if (showStructure) {
        const hdgSteelMat = new THREE.MeshStandardMaterial({
          color: 0x3b82f6, // 熱浸鍍鋅 RH125×125 平台主構架
          metalness: 0.65,
          roughness: 0.28,
        });
        const checkerPlateMat = new THREE.MeshStandardMaterial({
          color: 0x64748b, // D1~D8 PL3 花紋鋼板
          metalness: 0.6,
          roughness: 0.4,
        });
        const susGuardMat = new THREE.MeshStandardMaterial({
          color: 0xf8fafc, // HL1~HL3 SUS304 白鐵 40×20 方管護欄
          metalness: 0.82,
          roughness: 0.2,
        });
        const ladderYellowMat = new THREE.MeshStandardMaterial({
          color: 0xfacc15, // DST1~DST4 四段式護籠安全爬梯
          metalness: 0.5,
          roughness: 0.3,
        });
        const c75RailMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b, // C75×45×15×2.3 黑鐵+ED黑色霧面烤漆平鋪主軌
          metalness: 0.55,
          roughness: 0.35,
        });
        const hFootMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, metalness: 0.6, roughness: 0.3 });
        const lFootMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.6, roughness: 0.25 });
        const catwalkMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.35 });

        // 輔助：建立單段含標準防墜護籠之垂直爬梯 (寬 500mm，踏棍間距 300mm)
        const buildCagedLadderSegment = (lx: number, lz: number, yBot: number, yTop: number, faceDirX: number) => {
          const lGrp = new THREE.Group();
          const railHalf = 0.25;
          // 兩支 2" 立管
          lGrp.add(
            createMemberBetween(
              new THREE.Vector3(lx, yBot, lz - railHalf),
              new THREE.Vector3(lx, yTop + 0.9, lz - railHalf),
              0.055,
              0.055,
              ladderYellowMat,
              true
            ),
            createMemberBetween(
              new THREE.Vector3(lx, yBot, lz + railHalf),
              new THREE.Vector3(lx, yTop + 0.9, lz + railHalf),
              0.055,
              0.055,
              ladderYellowMat,
              true
            )
          );
          // 1" 沖孔防滑踏棍 (@300mm)
          for (let ry = yBot + 0.3; ry <= yTop + 0.1; ry += 0.32) {
            lGrp.add(
              createMemberBetween(
                new THREE.Vector3(lx, ry, lz - railHalf),
                new THREE.Vector3(lx, ry, lz + railHalf),
                0.032,
                0.032,
                susGuardMat,
                true
              )
            );
          }
          // 防墜安全護籠 (離起點 2.2m 以上開始包覆，直徑 0.72m)
          const cageStart = Math.min(yTop - 0.4, yBot + 2.1);
          const cageCenterX = lx + faceDirX * 0.36;
          for (let cy = cageStart; cy <= yTop + 0.85; cy += 0.75) {
            const hoop = new THREE.Mesh(
              new THREE.TorusGeometry(0.36, 0.018, 8, 18, Math.PI * 1.45),
              ladderYellowMat
            );
            hoop.rotation.x = Math.PI / 2;
            hoop.rotation.z = faceDirX < 0 ? Math.PI * 0.28 : -Math.PI * 0.72;
            hoop.position.set(cageCenterX, cy, lz);
            lGrp.add(hoop);
          }
          for (const ang of [-0.9, -0.3, 0.3, 0.9]) {
            const vx = cageCenterX + faceDirX * Math.cos(ang) * 0.36;
            const vz = lz + Math.sin(ang) * 0.36;
            if (cageStart < yTop + 0.8) {
              lGrp.add(
                createMemberBetween(
                  new THREE.Vector3(vx, cageStart, vz),
                  new THREE.Vector3(vx, yTop + 0.85, vz),
                  0.02,
                  0.02,
                  ladderYellowMat,
                  true
                )
              );
            }
          }
          return lGrp;
        };

        // 2.1 建置 A 區 (A棟西側北端 X=-2.7~0, Y=63~66.9) 與 B 區 (B棟西側北端 X=29.3~32, Y=63~66.9) 兩座 11m 高空爬梯轉折休息平台
        for (const platCfg of [
          { wallX: 0.0, outDir: -1, yStart: 63.0 },
          { wallX: 32.0, outDir: -1, yStart: 63.0 },
        ]) {
          const platW = 2.67; // 2668mm
          const platL = 3.86; // 3855mm
          const platElev = 5.825; // +5825mm 中繼轉折平台高程
          const xInner = to3DX(platCfg.wallX);
          const xOuter = to3DX(platCfg.wallX + platCfg.outDir * platW);
          const xMid = (xInner + xOuter) / 2;
          const z1 = to3DZ(platCfg.yStart);
          const z2 = to3DZ(platCfg.yStart + platL);
          const zMid = (z1 + z2) / 2;

          // SC1~SC3 RH125×125×6.5×9 支撐鋼柱 + BS1: PL10×210×210 柱底板 (4-M12 化學錨栓)
          for (const [cx, cz] of [
            [xOuter, z1],
            [xOuter, z2],
            [xMid, z2],
          ]) {
            const bs1 = new THREE.Mesh(
              new THREE.BoxGeometry(0.28, 0.04, 0.28),
              new THREE.MeshStandardMaterial({ color: 0x0f172a })
            );
            bs1.position.set(cx, 0.02, cz);
            group.add(bs1);
            group.add(
              createHBeamBetween(
                new THREE.Vector3(cx, 0.04, cz),
                new THREE.Vector3(cx, platElev - 0.08, cz),
                0.15,
                0.15,
                0.02,
                0.028,
                hdgSteelMat
              )
            );
          }

          // SG1~SG9 平台外框與次梁 (RH125×125)
          const pA = new THREE.Vector3(xInner, platElev - 0.08, z1);
          const pB = new THREE.Vector3(xOuter, platElev - 0.08, z1);
          const pC = new THREE.Vector3(xOuter, platElev - 0.08, z2);
          const pD = new THREE.Vector3(xInner, platElev - 0.08, z2);
          group.add(
            createMemberBetween(pA, pB, 0.14, 0.14, hdgSteelMat),
            createMemberBetween(pB, pC, 0.14, 0.14, hdgSteelMat),
            createMemberBetween(pC, pD, 0.14, 0.14, hdgSteelMat),
            createMemberBetween(pD, pA, 0.14, 0.14, hdgSteelMat)
          );

          // SV1 / SV2 平台懸挑斜撐 (RH125×125)
          group.add(
            createMemberBetween(
              new THREE.Vector3(xOuter, 2.8, z1),
              new THREE.Vector3(xOuter, platElev - 0.1, zMid),
              0.11,
              0.11,
              hdgSteelMat
            ),
            createMemberBetween(
              new THREE.Vector3(xInner, 3.2, z1),
              new THREE.Vector3(xOuter, platElev - 0.1, z1),
              0.11,
              0.11,
              hdgSteelMat
            )
          );

          // D1~D8 熱浸鍍鋅花紋鋼板鋪面 (PL3)
          const deckMesh = new THREE.Mesh(
            new THREE.BoxGeometry(platW, 0.05, platL),
            checkerPlateMat
          );
          deckMesh.position.set(xMid, platElev, zMid);
          deckMesh.castShadow = true;
          group.add(deckMesh);

          // HL1~HL3 SUS304 白鐵 40×20 方管安全護欄 (高 900mm)
          const railTopY = platElev + 0.9;
          const railMidY = platElev + 0.45;
          for (const [postX, postZ] of [
            [xInner, z1],
            [xOuter, z1],
            [xOuter, zMid],
            [xOuter, z2],
            [xInner, z2],
          ]) {
            group.add(
              createMemberBetween(
                new THREE.Vector3(postX, platElev, postZ),
                new THREE.Vector3(postX, railTopY, postZ),
                0.045,
                0.045,
                susGuardMat
              )
            );
          }
          for (const hy of [railMidY, railTopY]) {
            group.add(
              createMemberBetween(new THREE.Vector3(xInner, hy, z1), new THREE.Vector3(xOuter, hy, z1), 0.04, 0.03, susGuardMat),
              createMemberBetween(new THREE.Vector3(xOuter, hy, z1), new THREE.Vector3(xOuter, hy, z2), 0.04, 0.03, susGuardMat)
            );
          }

          // DST1 第一段白鐵沖孔護籠爬梯 (1F 地面 0m -> +5.825m 轉折平台南側入口)
          group.add(buildCagedLadderSegment(xOuter - 0.12, z1 + 0.55, 0, platElev, -1));
          // DST3 第二段錯位白鐵沖孔護籠爬梯 (+5.825m 轉折平台北側 -> +10.35m 屋頂簷口女兒牆跨越平台)
          group.add(buildCagedLadderSegment(xInner - 0.22, z2 + 0.45, platElev, 10.45, -1));
          // 屋頂登頂轉接踏台 (DST4 跨越梯銜接屋頂橫向步道)
          const topBridge = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 1.1), catwalkMat);
          topBridge.position.set(xInner + 0.35, 10.55, z2 + 0.45);
          group.add(topBridge);
        }

        // 2.2 四棟屋頂 C75×45×15×2.3 平鋪主軌 + 一般浪板波峰 h 腳座 (綠) + 屋脊中脊板 L 腳座與增高片 (橘) + 菱形網維修步道
        factories.forEach(b => {
          const wX = b.x2 - b.x1;
          const lY = b.y2 - b.y1;
          const cx = to3DX((b.x1 + b.x2) / 2);
          const cz = to3DZ((b.y1 + b.y2) / 2);

          if (b.dir === 'NS') {
            const xm = (b.x1 + b.x2) / 2;
            const halfW = wX / 2;
            const slopeAng = Math.atan2(b.zRidge - b.zEave, halfW);
            // 南北向 C75 主軌 (每坡 6 道)
            for (const side of [-1, 1]) {
              for (let ic = 0; ic < 6; ic++) {
                const xp = xm + side * (1.25 + ic * 1.42);
                if (xp < b.x1 + 0.5 || xp > b.x2 - 0.5) continue;
                const rz = getBldgRoofY(b, xp, (b.y1 + b.y2) / 2) + 0.14;
                const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, lY - 1.8), c75RailMat);
                rail.position.set(to3DX(xp), rz, cz);
                rail.rotation.z = side === -1 ? slopeAng : -slopeAng;
                group.add(rail);

                // 一般浪板 h 型腳座 (每 2.8m 示意鎖固點)
                if (ic === 0 || ic === 3 || ic === 5) {
                  for (let fy = b.y1 + 2.0; fy <= b.y2 - 2.0; fy += 4.2) {
                    const hFoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), hFootMat);
                    hFoot.position.set(to3DX(xp), rz - 0.06, to3DZ(fy));
                    group.add(hFoot);
                  }
                }
              }
            }
            // 屋脊中脊板處橘色 L 型腳座 + 增高片 (260 支標準防呆重點)
            for (let fy = b.y1 + 1.8; fy <= b.y2 - 1.8; fy += 2.6) {
              for (const side of [-1, 1]) {
                const lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.16), lFootMat);
                lFoot.position.set(to3DX(xm + side * 0.55), b.zRidge + 0.12, to3DZ(fy));
                group.add(lFoot);
              }
            }
            // 屋脊中央 + 北端爬梯銜接處 60cm 寬熱浸鍍鋅菱形擴張網維修步道 (避開 B 棟通風球則偏置於 x = 42.3)
            const walkXp = b.id === 'B' ? xm + 1.15 : xm;
            const walkY = getBldgRoofY(b, walkXp, (b.y1 + b.y2) / 2) + 0.14;
            const mainWalk = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, lY - 1.2), catwalkMat);
            mainWalk.position.set(to3DX(walkXp), walkY, cz);
            // 北端山牆橫向連通步道 (銜接 11m 爬梯登頂處，完全不與模組重疊)
            const northCrossWalk = new THREE.Mesh(new THREE.BoxGeometry(wX - 1.2, 0.05, 0.62), catwalkMat);
            northCrossWalk.position.set(cx, (b.zEave + b.zRidge) / 2 + 0.16, to3DZ(b.y2 - 0.55));
            group.add(mainWalk, northCrossWalk);
          } else {
            // ★ C、D 棟平鋪支架、腳座與屋脊菱形網步道 — 100% 依據用戶提供之 C,D 側視圖與《平鋪鐵支架配置圖》(Page 3)：
            //   1. 既有 C 型鋼為東西向，鋁支架腳座沿斜坡鎖固於各排 C 型鋼波峰上 (每坡 7 道腳座支點)
            //   2. 鋁支架主軌順著南北兩側屋面斜坡方向連續鋪設 (北坡傾角 -slopeAng、南坡傾角 +slopeAng)，距既有浪板總高 241mm
            //   3. 屋脊正中央鋪設「步道菱形網」，南北兩坡太陽能板對稱貼合於鋁支架上方！
            const ym = (b.y1 + b.y2) / 2; // 79.0m
            const halfW = lY / 2; // 7.0m
            const slopeAng = Math.atan2(b.zRidge - b.zEave, halfW);

            // 沿東西向每列模組下方配置 2 道順坡向鋁支架主軌 + 7 排紅色/橘色腳座支點 (對齊 C,D 側視剖面圖！)
            for (let c = 0; c < 17; c++) {
              const xpBase = b.x1 + 1.35 + c * 1.32 + Math.floor(c / 6) * 0.32;
              for (const railOffX of [-0.38, 0.38]) {
                const rx = xpBase + railOffX;
                if (rx < b.x1 + 0.5 || rx > b.x2 - 0.5) continue;

                // 直接使用起點(屋脊端)與終點(簷口端)座標建立順坡向鋁支架 createMemberBetween，100% 保證與斜屋面絕對平行零反轉！
                const yN_Ridge = ym + 0.55;
                const yN_Eave = ym + halfW - 0.85;
                group.add(
                  createMemberBetween(
                    new THREE.Vector3(to3DX(rx), getBldgRoofY(b, rx, yN_Ridge) + 0.17, to3DZ(yN_Ridge)),
                    new THREE.Vector3(to3DX(rx), getBldgRoofY(b, rx, yN_Eave) + 0.17, to3DZ(yN_Eave)),
                    0.05,
                    0.05,
                    c75RailMat
                  )
                );

                const yS_Ridge = ym - 0.55;
                const yS_Eave = ym - halfW + 0.85;
                group.add(
                  createMemberBetween(
                    new THREE.Vector3(to3DX(rx), getBldgRoofY(b, rx, yS_Ridge) + 0.17, to3DZ(yS_Ridge)),
                    new THREE.Vector3(to3DX(rx), getBldgRoofY(b, rx, yS_Eave) + 0.17, to3DZ(yS_Eave)),
                    0.05,
                    0.05,
                    c75RailMat
                  )
                );

                // 側視圖所示每坡 7 排鋁支架腳座 (垂直於斜屋面連接浪板與鋁支架，第 1 排為橘色 L 型中脊腳座，其餘為紅色/綠色 h 型腳座)
                if (c % 2 === 0 || c === 16) {
                  for (const side of [-1, 1]) {
                    const footRotX = side === -1 ? slopeAng : -slopeAng;
                    for (let k = 0; k < 7; k++) {
                      const ypFoot = ym + side * (0.65 + k * 0.88);
                      const fzY = getBldgRoofY(b, rx, ypFoot) + 0.105;
                      const isRidgeFoot = k === 0;
                      const footMesh = new THREE.Mesh(
                        new THREE.BoxGeometry(0.06, 0.14, 0.06),
                        isRidgeFoot ? lFootMat : hFootMat
                      );
                      footMesh.position.set(to3DX(rx), fzY, to3DZ(ypFoot));
                      footMesh.rotation.x = footRotX;
                      group.add(footMesh);
                    }
                  }
                }
              }
            }

            // 屋脊正中央「步道菱形網」+ 東西向連通檢修步道 (對應 C,D 側視圖頂點標示「步道菱形網」)
            const ewRidgeWalk = new THREE.Mesh(
              new THREE.BoxGeometry(wX - 1.0, 0.05, 0.62),
              new THREE.MeshStandardMaterial({ color: 0x22c55e, metalness: 0.45, roughness: 0.35 })
            );
            ewRidgeWalk.position.set(cx, b.zRidge + 0.16, cz);
            group.add(ewRidgeWalk);
          }
        });
      }

      // 3. 屋面外周 450m 安全母索圍籬 + 500kW 級機電系統 (6台逆變器、300×100鋁線槽、跨車道地下埋管、CT電表箱、PVC清洗水路)
      if (showMepAndRoof) {
        const fencePostMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.45, roughness: 0.4 });
        const cableWireMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 });

        // 3.1 四棟廠房屋面四周封閉式 1.0m 高角鐵安全母索立柱 + 50cm 內向斜撐 (共 450m)
        factories.forEach(b => {
          const postH = 1.0;
          const xMin = b.x1 + 0.25;
          const xMax = b.x2 - 0.25;
          const yMin = b.y1 + 0.25;
          const yMax = b.y2 - 0.25;

          const perimPts: { x: number; y: number; inX: number; inY: number }[] = [];
          const nx = Math.max(3, Math.round((xMax - xMin) / 4.2));
          const ny = Math.max(3, Math.round((yMax - yMin) / 4.2));
          for (let i = 0; i <= nx; i++) {
            const xp = xMin + (i / nx) * (xMax - xMin);
            perimPts.push({ x: xp, y: yMin, inX: 0, inY: 1 });
          }
          for (let i = 1; i <= ny; i++) {
            const yp = yMin + (i / ny) * (yMax - yMin);
            perimPts.push({ x: xMax, y: yp, inX: -1, inY: 0 });
          }
          for (let i = nx - 1; i >= 0; i--) {
            const xp = xMin + (i / nx) * (xMax - xMin);
            perimPts.push({ x: xp, y: yMax, inX: 0, inY: -1 });
          }
          for (let i = ny - 1; i >= 1; i--) {
            const yp = yMin + (i / ny) * (yMax - yMin);
            perimPts.push({ x: xMin, y: yp, inX: 1, inY: 0 });
          }

          perimPts.forEach((pt, idx) => {
            const baseZ = getBldgRoofY(b, pt.x, pt.y) + 0.05;
            const pBase = new THREE.Vector3(to3DX(pt.x), baseZ, to3DZ(pt.y));
            const pTop = new THREE.Vector3(to3DX(pt.x), baseZ + postH, to3DZ(pt.y));
            // 50cm 內向斜撐
            const bx = pt.x + pt.inX * 0.45;
            const by = pt.y + pt.inY * 0.45;
            const pBraceFoot = new THREE.Vector3(to3DX(bx), getBldgRoofY(b, bx, by) + 0.05, to3DZ(by));
            const pBraceMid = new THREE.Vector3(to3DX(pt.x), baseZ + postH * 0.55, to3DZ(pt.y));
            group.add(
              createMemberBetween(pBase, pTop, 0.045, 0.045, fencePostMat),
              createMemberBetween(pBraceFoot, pBraceMid, 0.032, 0.032, fencePostMat)
            );

            const nxt = perimPts[(idx + 1) % perimPts.length];
            const nxtZ = getBldgRoofY(b, nxt.x, nxt.y) + 0.05;
            for (const dh of [0.5, 0.96]) {
              group.add(
                createMemberBetween(
                  new THREE.Vector3(to3DX(pt.x), baseZ + dh, to3DZ(pt.y)),
                  new THREE.Vector3(to3DX(nxt.x), nxtZ + dh, to3DZ(nxt.y)),
                  0.02,
                  0.02,
                  cableWireMat,
                  true
                )
              );
            }
          });
        });

        // 3.2 屋頂 200×100 / 100×100 鋁線槽 + 跨棟車道地下開挖埋管溝槽 (寬600×深750mm 內穿 PVC Ø100+Ø52 覆300mm混凝土) + 1F 300×100 主幹線槽
        const trayGoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.65, roughness: 0.25 });
        const trenchConcreteMat = new THREE.MeshStandardMaterial({
          color: 0xf97316,
          roughness: 0.7,
          transparent: true,
          opacity: 0.88,
        });
        const rsgConduitMat = new THREE.MeshStandardMaterial({ color: 0xea580c, metalness: 0.5, roughness: 0.35 });
        const waterPipeMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.3, metalness: 0.2 });

        // 四棟屋脊 DC 主鋁線槽
        group.add(
          createMemberBetween(new THREE.Vector3(to3DX(9.6), 11.48, to3DZ(1.5)), new THREE.Vector3(to3DX(9.6), 11.48, to3DZ(67.8)), 0.2, 0.12, trayGoldMat),
          createMemberBetween(new THREE.Vector3(to3DX(41.8), 11.45, to3DZ(9.2)), new THREE.Vector3(to3DX(41.8), 11.45, to3DZ(67.8)), 0.2, 0.12, trayGoldMat),
          createMemberBetween(new THREE.Vector3(to3DX(1.2), 11.38, to3DZ(79.0)), new THREE.Vector3(to3DX(24.0), 11.38, to3DZ(79.0)), 0.16, 0.12, trayGoldMat),
          createMemberBetween(new THREE.Vector3(to3DX(30.0), 11.38, to3DZ(79.0)), new THREE.Vector3(to3DX(53.0), 11.38, to3DZ(79.0)), 0.16, 0.12, trayGoldMat)
        );

        // 跨棟車道開挖埋管溝槽 (D->A、C->B 與 A->B 過車道 600×750mm 混凝土保護溝槽 + 下行鋁線槽)
        group.add(
          // A棟北端與 D棟南端過車道埋管 + 下引立管
          createMemberBetween(new THREE.Vector3(to3DX(9.6), 11.48, to3DZ(68.0)), new THREE.Vector3(to3DX(9.6), 0.1, to3DZ(68.0)), 0.18, 0.12, trayGoldMat),
          createMemberBetween(new THREE.Vector3(to3DX(9.6), 11.38, to3DZ(72.0)), new THREE.Vector3(to3DX(9.6), 0.1, to3DZ(72.0)), 0.16, 0.12, trayGoldMat),
          createMemberBetween(new THREE.Vector3(to3DX(9.6), 0.08, to3DZ(68.0)), new THREE.Vector3(to3DX(9.6), 0.08, to3DZ(72.0)), 0.6, 0.16, trenchConcreteMat),
          // A棟至 B棟跨中央大車道地下埋管溝槽 (X=9.6 -> X=41.8 at Y=68.2)
          createMemberBetween(new THREE.Vector3(to3DX(9.6), 0.08, to3DZ(68.2)), new THREE.Vector3(to3DX(41.8), 0.08, to3DZ(68.2)), 0.6, 0.16, trenchConcreteMat),
          // C棟至 B棟過車道埋管 + B棟北側下行 300×100 主幹線槽引至 B棟東側 1F 設備區
          createMemberBetween(new THREE.Vector3(to3DX(41.8), 11.38, to3DZ(72.0)), new THREE.Vector3(to3DX(41.8), 0.1, to3DZ(72.0)), 0.16, 0.12, trayGoldMat),
          createMemberBetween(new THREE.Vector3(to3DX(41.8), 0.08, to3DZ(68.0)), new THREE.Vector3(to3DX(41.8), 0.08, to3DZ(72.0)), 0.6, 0.16, trenchConcreteMat),
          createMemberBetween(new THREE.Vector3(to3DX(41.8), 11.45, to3DZ(68.0)), new THREE.Vector3(to3DX(41.8), 0.2, to3DZ(68.0)), 0.24, 0.14, trayGoldMat),
          createMemberBetween(new THREE.Vector3(to3DX(41.8), 2.4, to3DZ(68.0)), new THREE.Vector3(to3DX(50.35), 2.4, to3DZ(68.0)), 0.3, 0.14, trayGoldMat),
          createMemberBetween(new THREE.Vector3(to3DX(50.35), 2.4, to3DZ(68.0)), new THREE.Vector3(to3DX(50.35), 2.4, to3DZ(40.0)), 0.3, 0.14, trayGoldMat)
        );

        // 3.3 1F 設備區 (B棟東側外牆 X=50.3, Y=40~66m)：
        //     設備架雨遮 + 6台逆變器 (100KTL×4 + 50K×1 + 40K×1) + AC-1 總盤 + AUO 監控箱 + KWH 壁掛 CT 電表箱 + 4支 Ø82 RSG 管連至既有 1000A 受電箱
        const eqCanopy = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.08, 17.5),
          new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.35 })
        );
        eqCanopy.position.set(to3DX(50.7), 2.75, to3DZ(48.5));
        group.add(eqCanopy);

        const invRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.35 });
        const invWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.25 });
        for (let i = 0; i < 6; i++) {
          const iy = 41.0 + i * 2.15;
          const is100K = i >= 2;
          const invBox = new THREE.Mesh(
            new THREE.BoxGeometry(0.36, is100K ? 0.72 : 0.58, is100K ? 1.05 : 0.78),
            invWhiteMat
          );
          invBox.position.set(to3DX(50.25), 1.65, to3DZ(iy));
          const invStripe = new THREE.Mesh(
            new THREE.BoxGeometry(0.38, 0.14, is100K ? 1.02 : 0.75),
            invRedMat
          );
          invStripe.position.set(to3DX(50.26), 1.88, to3DZ(iy));
          group.add(invBox, invStripe);
        }

        // AC-1 交流總盤 (3P 800AT) + AUO 監控箱 + KWH 壁掛附 CT 電表箱 + 既有 1000A 受電箱
        const ac1Panel = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 1.85, 1.25),
          new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.5, roughness: 0.35 })
        );
        ac1Panel.position.set(to3DX(50.28), 1.15, to3DZ(55.5));
        const auoBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.85, 0.65),
          new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.4, roughness: 0.3 })
        );
        auoBox.position.set(to3DX(50.25), 1.65, to3DZ(57.5));
        const kwhCtBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 1.55, 0.95),
          new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.6, roughness: 0.28 })
        );
        kwhCtBox.position.set(to3DX(50.28), 1.5, to3DZ(63.5));
        const main1000ABox = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 2.15, 1.6),
          new THREE.MeshStandardMaterial({ color: 0x047857, metalness: 0.55, roughness: 0.35 })
        );
        main1000ABox.position.set(to3DX(46.8), 1.08, to3DZ(68.45));
        group.add(ac1Panel, auoBox, kwhCtBox, main1000ABox);

        // #B 責任分界點引接：4 支 Ø82mm (3") RSG 金屬管
        group.add(
          createMemberBetween(new THREE.Vector3(to3DX(50.35), 1.2, to3DZ(63.5)), new THREE.Vector3(to3DX(50.35), 0.15, to3DZ(68.45)), 0.16, 0.16, rsgConduitMat, true),
          createMemberBetween(new THREE.Vector3(to3DX(50.35), 0.15, to3DZ(68.45)), new THREE.Vector3(to3DX(46.8), 0.15, to3DZ(68.45)), 0.16, 0.16, rsgConduitMat, true)
        );

        // 3.4 屋頂 PVC 清洗水路系統 (216m 水管 + 1F 加壓馬達組)
        group.add(
          createMemberBetween(new THREE.Vector3(to3DX(0.2), 0.4, to3DZ(62.2)), new THREE.Vector3(to3DX(0.2), 10.5, to3DZ(62.2)), 0.06, 0.06, waterPipeMat, true),
          createMemberBetween(new THREE.Vector3(to3DX(9.1), 11.42, to3DZ(2.0)), new THREE.Vector3(to3DX(9.1), 11.42, to3DZ(67.0)), 0.05, 0.05, waterPipeMat, true),
          createMemberBetween(new THREE.Vector3(to3DX(32.2), 0.4, to3DZ(62.2)), new THREE.Vector3(to3DX(32.2), 10.5, to3DZ(62.2)), 0.06, 0.06, waterPipeMat, true),
          createMemberBetween(new THREE.Vector3(to3DX(42.7), 11.38, to3DZ(9.5)), new THREE.Vector3(to3DX(42.7), 11.38, to3DZ(67.0)), 0.05, 0.05, waterPipeMat, true)
        );
      }

      // 4. 842 片同昱 GTEC-590Wp (2.278 × 1.134m) 太陽能模組陣列 (InstancedMesh 高效精準繪製全數 842 片！)
      //    A棟: 366片 | B棟: 272片 (東坡精準避開 6 顆圓形通風球) | D棟: 102片 | C棟: 102片
      const pvPlacements: { x: number; y: number; z: number; rotX: number; rotZ: number; w: number; l: number }[] = [];

      // (1) A 棟：366 片 (東西兩坡各 6 列，預留中央屋脊步道與每 5 排 300mm 橫向檢修分隔帶)
      const bA = factories[0];
      const slopeAngA = Math.atan2(bA.zRidge - bA.zEave, (bA.x2 - bA.x1) / 2);
      let countA = 0;
      for (const side of [-1, 1]) {
        for (let c = 0; c < 6; c++) {
          const xp = 9.6 + side * (1.45 + c * 1.32);
          for (let r = 0; r < 31; r++) {
            if (countA >= 366) break;
            const yp = 1.6 + r * 2.02 + Math.floor(r / 6) * 0.35;
            if (yp > 66.5) continue;
            const rz = getBldgRoofY(bA, xp, yp) + 0.24;
            pvPlacements.push({
              x: to3DX(xp),
              y: rz,
              z: to3DZ(yp),
              rotX: 0,
              rotZ: side === -1 ? slopeAngA : -slopeAngA,
              w: 1.134,
              l: 1.96,
            });
            countA++;
          }
        }
      }

      // (2) B 棟：272 片 (西坡 6 列、東坡避開屋脊 6 顆圓形通風球與偏置步道設 5 列)
      const bB = factories[1];
      const slopeAngB = Math.atan2(bB.zRidge - bB.zEave, (bB.x2 - bB.x1) / 2);
      let countB = 0;
      for (const side of [-1, 1]) {
        const cols = side === -1 ? 6 : 5;
        const startOff = side === -1 ? 1.35 : 2.25; // 東坡退縮避開屋脊通風球與步道！
        for (let c = 0; c < cols; c++) {
          const xp = 41.0 + side * (startOff + c * 1.32);
          for (let r = 0; r < 26; r++) {
            if (countB >= 272) break;
            const yp = 9.6 + r * 2.1 + Math.floor(r / 5) * 0.32;
            if (yp > 66.5) continue;
            const rz = getBldgRoofY(bB, xp, yp) + 0.24;
            pvPlacements.push({
              x: to3DX(xp),
              y: rz,
              z: to3DZ(yp),
              rotX: 0,
              rotZ: side === -1 ? slopeAngB : -slopeAngB,
              w: 1.134,
              l: 1.98,
            });
            countB++;
          }
        }
      }

      // (3) D 棟 (102 片) & C 棟 (102 片)：各為南北兩坡 3 排 × 17 列 = 102 片
      //     ★ 嚴格對齊 Three.js 右手系繞 X 軸旋轉公式 y' = y*cos(rotX) - z*sin(rotX)，使模組 100% 平貼於 ∧ 型雙坡鋁支架與屋頂浪板：
      //       - side = -1 (南坡 yp < 79 -> z > cz)：往南簷 (+z) 高度下降 -> -z*sin(rotX) < 0 -> rotX = +slopeAngEW！
      //       - side = +1 (北坡 yp > 79 -> z < cz)：往屋脊 (+z) 高度上升 -> -z*sin(rotX) > 0 -> rotX = -slopeAngEW！
      for (const bEW of [factories[2], factories[3]]) {
        const slopeAngEW = Math.atan2(bEW.zRidge - bEW.zEave, (bEW.y2 - bEW.y1) / 2);
        let countEW = 0;
        for (const side of [-1, 1]) {
          for (let r = 0; r < 3; r++) {
            const yp = 79.0 + side * (1.32 + r * 1.88);
            for (let c = 0; c < 17; c++) {
              if (countEW >= 102) break;
              const xp = bEW.x1 + 1.35 + c * 1.32 + Math.floor(c / 6) * 0.32;
              const rz = getBldgRoofY(bEW, xp, yp) + 0.22; // 模組頂面距浪板高 = 220mm + 半厚 21mm = 241mm！
              pvPlacements.push({
                x: to3DX(xp),
                y: rz,
                z: to3DZ(yp),
                rotX: side === -1 ? slopeAngEW : -slopeAngEW,
                rotZ: 0,
                w: 1.134,
                l: 1.82,
              });
              countEW++;
            }
          }
        }
      }

      const instFrameGeo = new THREE.BoxGeometry(1, 0.045, 1);
      const instCellGeo = new THREE.BoxGeometry(0.94, 0.052, 0.96);
      const instFrameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.25 });
      const instCellMat = new THREE.MeshStandardMaterial({
        color: 0x172554,
        metalness: 0.5,
        roughness: 0.18,
        emissive: 0x0f172a,
        emissiveIntensity: 0.16,
      });
      const frameInst = new THREE.InstancedMesh(instFrameGeo, instFrameMat, pvPlacements.length);
      const cellInst = new THREE.InstancedMesh(instCellGeo, instCellMat, pvPlacements.length);
      frameInst.castShadow = true;
      frameInst.receiveShadow = true;

      const dummy = new THREE.Object3D();
      pvPlacements.forEach((item, idx) => {
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(item.rotX, 0, item.rotZ);
        dummy.scale.set(item.w, 1, item.l);
        dummy.updateMatrix();
        frameInst.setMatrixAt(idx, dummy.matrix);
        cellInst.setMatrixAt(idx, dummy.matrix);
      });
      frameInst.instanceMatrix.needsUpdate = true;
      cellInst.instanceMatrix.needsUpdate = true;
      group.add(frameInst, cellInst);

      return;
    }

    // =========================================================================
    // ★ 產品 6「地面型」標準母版全景模式：台中后里牛稠坑段 115-104 地號 (2,015.475 kWp / 5,235 片 / 468 柱)
    // 嚴格依據《地面型設計模板》全套圖說繪製：
    //   1. 山坡地順坡地形 (EL+302.60~EL+308.8) + 貫穿檢修農路 + U型水保排水溝 + 滯洪沉砂池 + 20座雙層溢水牆 (DET-1×9 圓孔Ø135 + DET-2×11 方孔350×180)
    //   2. A區(1,704片/156單柱) & B區(1,936片/168單柱) 順坡單柱構架 + C區(1,345片/116雙柱) & D區(250片/28雙柱) 階梯前後雙柱構架
    //   3. 468座 1.0×1.0×0.85m RC重力式獨立基礎 + 272座 C~H型式 300×300 二次植筋加高柱墩 (琥珀橘色高程補償標示) + RH150×75 支架與 C125 檁條
    //   4. 中央 18.0×5.0m 設備掛箱站雙坡鋼棚 (16台逆變器 INV1-1~2-8 + 16座DC箱 + 監控箱 + 6尺菱形網圍籬)
    //   5. 中央西側 8.95×5.0m 22.8kV 自設升壓站 (AC1/AC2 + 3770A匯流排 + 3Φ 2150kVA 非晶質油浸變壓器 + VCB + DS+PT + 6尺圍籬)
    //   6. 北側入口 6.4×5.0m 自設開關站 (DS + MOF計量箱 + LBS) + 5.0×2.0m 台電四路配電場所 + 200m 地下25kV高壓管溝 + #A~#J線槽與跨道路門型高架橋 V2.0
    // =========================================================================
    if (productType === 'ground_mount' && groundMountSceneMode === 'master_houli') {
      // 山坡地地形高程函數：北高(Z負, EL+308.8) 南低(Z正, EL+302.6)，東側(A/B區)坡度較陡、西側(C/D區)階梯緩坡，設備站與滯洪池局部整平
      const getBaseSlopeY = (x: number, z: number): number => {
        // 東西向平滑過渡權重 (x=-6..+5 為中央農路過渡帶)
        const tEast = THREE.MathUtils.clamp((x + 6) / 11, 0, 1);
        const yWest = 2.75 - z * 0.026; // 西側 C/D 緩坡台地 (北 ~4.2m -> 南 ~1.3m)
        const yEast = 4.05 - z * 0.058; // 東側 A/B 順坡山坡地 (北 ~7.3m -> 南 ~0.9m)
        let y = THREE.MathUtils.lerp(yWest, yEast, tEast);

        // 真實山坡地局部微起伏 (解釋為何現場需施作 272 座 C~H 型式二次植筋加高柱墩以維持支架梁面平順)
        const undulation = 0.24 * Math.sin(x * 0.16 + z * 0.13) + 0.14 * Math.cos(x * 0.27 - z * 0.19);
        // 農路與設備站周邊減小起伏
        const roadDist = Math.min(Math.abs(x - 0.5), Math.abs(z + 2.5));
        const undFactor = THREE.MathUtils.clamp((roadDist - 4.0) / 5.0, 0, 1);
        y += undulation * undFactor;

        // 1) 中央 18×5m 掛箱站整平平台 (x: 6..27, z: -7..2)
        if (x >= 5.5 && x <= 28.0 && z >= -7.2 && z <= 2.2) {
          return 4.15;
        }
        // 2) 西側 8.95×5m 升壓站整平平台 (x: -19..-6, z: -7..2)
        if (x >= -19.5 && x <= -5.5 && z >= -7.2 && z <= 2.2) {
          return 2.85;
        }
        // 3) 北側入口 6.4×5m 開關站 + 台電配電場所整平平台 (x: -24..-5, z: -61..-51)
        if (x >= -24.5 && x <= -4.5 && z >= -61.5 && z <= -50.5) {
          return 4.2;
        }
        // 4) 西南側水保滯洪沉砂池開挖盆地 (x: -68..-10, z: 34..57)
        if (x >= -68.5 && x <= -9.5 && z >= 34.0 && z <= 57.5) {
          const dx = Math.min(x - -68.5, -9.5 - x);
          const dz = Math.min(z - 34.0, 57.5 - z);
          const edgeDist = Math.min(dx, dz);
          if (edgeDist < 2.6) {
            return THREE.MathUtils.lerp(1.85, 0.35, edgeDist / 2.6);
          }
          return 0.35;
        }
        return Math.max(0.2, y);
      };

      // 1. 山坡地環境、農路、U型水保排水溝與滯洪沉砂池 (DET-1/DET-2 雙層溢水牆)
      if (showEnvironment) {
        // 外圍遠景基底草坡
        const outerGroundGeo = new THREE.PlaneGeometry(340, 290);
        outerGroundGeo.rotateX(-Math.PI / 2);
        const outerGround = new THREE.Mesh(
          outerGroundGeo,
          new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.96 })
        );
        outerGround.position.y = -0.35;
        outerGround.receiveShadow = true;
        group.add(outerGround);

        // 山坡地主地形網格 (204m × 140m, 頂點高程精準貼合 getBaseSlopeY + 頂點色彩區分草坡/碎石台地/池底)
        const terrainW = 204;
        const terrainL = 140;
        const segX = 88;
        const segZ = 64;
        const terrainGeo = new THREE.PlaneGeometry(terrainW, terrainL, segX, segZ);
        terrainGeo.rotateX(-Math.PI / 2);
        const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
        const colors: number[] = [];
        const cGrassSteep = new THREE.Color(0x65a30d);
        const cGrassGentle = new THREE.Color(0x84cc16);
        const cPadGravel = new THREE.Color(0x94a3b8);
        const cPondBasin = new THREE.Color(0x64748b);
        const tmpColor = new THREE.Color();

        for (let i = 0; i < posAttr.count; i++) {
          const vx = posAttr.getX(i) + 8; // 中心略偏東以涵蓋 A/B 廣域坡面 (x: -94..+110)
          const vz = posAttr.getZ(i);
          posAttr.setX(i, vx);
          const vy = getBaseSlopeY(vx, vz);
          posAttr.setY(i, vy);

          if (vx >= -68.5 && vx <= -9.5 && vz >= 34.0 && vz <= 57.5) {
            tmpColor.copy(cPondBasin);
          } else if (
            Math.abs(vx - 0.5) < 4.2 ||
            (vz >= -7.2 && vz <= 2.2 && vx >= -20 && vx <= 29) ||
            (vz >= -61.5 && vz <= -50.5 && vx >= -25 && vx <= -4)
          ) {
            tmpColor.copy(cPadGravel);
          } else {
            const tH = THREE.MathUtils.clamp((vy - 1.0) / 6.2, 0, 1);
            tmpColor.copy(cGrassGentle).lerp(cGrassSteep, tH);
          }
          colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
        }
        terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        terrainGeo.computeVertexNormals();
        const terrainMesh = new THREE.Mesh(
          terrainGeo,
          new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04 })
        );
        terrainMesh.receiveShadow = true;
        group.add(terrainMesh);

        // 貫穿南北向中央 6m 混凝土檢修農路 (順坡貼地分段鋪設) + 北側聯外道路
        const roadMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
        const ditchWallMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.8 });
        const ditchWaterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25 });
        for (let rz = -62; rz < 54; rz += 4) {
          const z1 = rz;
          const z2 = rz + 4;
          const y1 = (getBaseSlopeY(0.5, z1) + getBaseSlopeY(0.5, z1)) * 0.5 + 0.08;
          const y2 = getBaseSlopeY(0.5, z2) + 0.08;
          group.add(
            createMemberBetween(new THREE.Vector3(0.5, y1, z1), new THREE.Vector3(0.5, y2, z2), 5.6, 0.14, roadMat)
          );
          // 農路兩側水保 U 型混凝土排水明溝 (收集山坡逕流導入南側滯洪沉砂池)
          for (const dx of [-3.35, 3.35]) {
            group.add(
              createMemberBetween(
                new THREE.Vector3(0.5 + dx, y1 - 0.04, z1),
                new THREE.Vector3(0.5 + dx, y2 - 0.04, z2),
                0.75,
                0.22,
                ditchWallMat
              ),
              createMemberBetween(
                new THREE.Vector3(0.5 + dx, y1 + 0.03, z1),
                new THREE.Vector3(0.5 + dx, y2 + 0.03, z2),
                0.42,
                0.1,
                ditchWaterMat
              )
            );
          }
        }

        // 北側聯外柏油馬路 (連接開關站與台電配電場所)
        const northRoadY = getBaseSlopeY(0, -64) + 0.1;
        const northRoad = new THREE.Mesh(
          new THREE.BoxGeometry(196, 0.16, 7.0),
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
        );
        northRoad.position.set(6, northRoadY, -64.5);
        northRoad.receiveShadow = true;
        group.add(northRoad);
        const roadCenterLine = new THREE.Mesh(
          new THREE.BoxGeometry(190, 0.18, 0.18),
          new THREE.MeshBasicMaterial({ color: 0xfacc15 })
        );
        roadCenterLine.position.set(6, northRoadY + 0.01, -64.5);
        group.add(roadCenterLine);

        // =====================================================================
        // ★ 水保滯洪沉砂池 + 20 座雙層 RC 溢水牆 (DET-1 × 9 座 Ø135 圓孔SUS板 + DET-2 × 11 座 350×180 方孔SUS板)
        // =====================================================================
        const pondWater = new THREE.Mesh(
          new THREE.BoxGeometry(55.0, 0.75, 19.8),
          new THREE.MeshStandardMaterial({ color: 0x0284c7, transparent: true, opacity: 0.82, roughness: 0.18 })
        );
        pondWater.position.set(-39.0, 0.78, 45.8);
        group.add(pondWater);

        // 滯洪池四周 RC 護岸擋土牆
        const pondWallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
        const pwNorth = new THREE.Mesh(new THREE.BoxGeometry(57.6, 1.65, 0.35), pondWallMat);
        pwNorth.position.set(-39.0, 1.18, 35.6);
        const pwSouth = pwNorth.clone();
        pwSouth.position.set(-39.0, 1.18, 56.0);
        const pwWest = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.65, 20.8), pondWallMat);
        pwWest.position.set(-67.6, 1.18, 45.8);
        const pwEast = pwWest.clone();
        pwEast.position.set(-10.4, 1.18, 45.8);
        group.add(pwNorth, pwSouth, pwWest, pwEast);

        // 雙層 RC 溢水牆建構器 (嚴格依據 DET-1 160×230×15cm 圓孔Ø135mm & DET-2 200×180×15cm 方孔350×180mm 圖面)
        const rcWallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
        const susPlateMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 });
        const orificeHoleMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

        const buildDoubleOverflowWall = (wx: number, wy: number, wz: number, isDet1: boolean, rotY = 0) => {
          const wg = new THREE.Group();
          wg.position.set(wx, wy, wz);
          wg.rotation.y = rotY;
          const wallW = isDet1 ? 1.6 : 2.0;
          const wallH = isDet1 ? 2.3 : 1.8;
          const wallT = 0.15;
          const gap = 0.52; // 雙層牆淨距

          // 底版基礎
          const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(wallW + 0.4, 0.22, gap + wallT * 2 + 0.4), rcWallMat);
          baseSlab.position.y = 0.11;
          wg.add(baseSlab);

          // 前後雙層 RC 牆體 + 頂部溢流缺口 + 兩側翼牆連接版
          for (const side of [-1, 1]) {
            const zOff = side * (gap / 2 + wallT / 2);
            const mainWall = new THREE.Mesh(new THREE.BoxGeometry(wallW, wallH * 0.82, wallT), rcWallMat);
            mainWall.position.set(0, 0.22 + (wallH * 0.82) / 2, zOff);
            mainWall.castShadow = true;
            wg.add(mainWall);

            // 頂部兩側溢流肩牆 (形成中央矩形溢流堰口)
            for (const sx of [-1, 1]) {
              const shoulder = new THREE.Mesh(new THREE.BoxGeometry(wallW * 0.28, wallH * 0.18, wallT), rcWallMat);
              shoulder.position.set(sx * wallW * 0.36, 0.22 + wallH * 0.91, zOff);
              wg.add(shoulder);
            }
          }

          // 兩側封邊連牆
          for (const sx of [-1, 1]) {
            const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.15, wallH * 0.85, gap), rcWallMat);
            sideWall.position.set(sx * (wallW / 2 - 0.075), 0.22 + (wallH * 0.85) / 2, 0);
            wg.add(sideWall);
          }

          // 5mm SUS304 不鏽鋼節流孔口板 (DET-1: Ø135mm 圓孔；DET-2: 350×180mm 方孔)
          const susPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.03), susPlateMat);
          susPlate.position.set(0, 0.72, gap / 2 + wallT + 0.02);
          wg.add(susPlate);

          if (isDet1) {
            const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 18), orificeHoleMat);
            hole.rotation.x = Math.PI / 2;
            hole.position.set(0, 0.72, gap / 2 + wallT + 0.025);
            wg.add(hole);
          } else {
            const hole = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.05), orificeHoleMat);
            hole.position.set(0, 0.72, gap / 2 + wallT + 0.025);
            wg.add(hole);
          }
          return wg;
        };

        // 配置 9 座 DET-1 (滯洪沉砂池內部雙排分艙消能溢水牆)
        for (let i = 0; i < 9; i++) {
          const wx = -61.5 + i * 5.6;
          const wz = i % 2 === 0 ? 41.8 : 49.8;
          group.add(buildDoubleOverflowWall(wx, 0.35, wz, true, Math.PI / 2));
        }
        // 配置 11 座 DET-2 (沿山坡截水溝與沉砂池北側入流消能跌水牆)
        for (let i = 0; i < 11; i++) {
          const wx = -63.0 + i * 5.2;
          const wz = 35.8;
          group.add(buildDoubleOverflowWall(wx, 0.55, wz, false, 0));
        }
      }

      // =======================================================================
      // 2. 全場 A / B / C / D 四大分區：468 座 RC 基礎 + 272 座二次植筋加高柱墩 + 單/雙柱 RH150×75 鋼構 + 5,235 片模組
      // =======================================================================
      interface FootingInstance {
        x: number;
        groundY: number;
        z: number;
        pedHeight: number; // > 0 代表屬於 272 座 C~H 型式二次植筋加高柱墩
        postTopY: number;
      }
      interface PvModuleInstance {
        x: number;
        y: number;
        z: number;
        tiltX: number;
      }

      const footings: FootingInstance[] = [];
      const pvModules: PvModuleInstance[] = [];
      const rafterSegments: Array<{ p1: THREE.Vector3; p2: THREE.Vector3 }> = [];
      const purlinBoxes: Array<{ x: number; y: number; z: number; lenX: number; tiltX: number }> = [];

      const modW = 1.038;
      const modL = 1.755;
      const pitchX = 1.055;
      const pitchSlope = 1.775;

      // 輔助：統計並精準控制 272 座二次植筋加高柱墩數量 (C~H 型式: 530mm ~ 1,280mm)
      let secondaryPedestalCounter = 0;
      const TARGET_SECONDARY_PEDESTALS = 272;

      // -----------------------------------------------------------------------
      // (A) A區 & B區：順坡單柱構架 (Zones A & B Single-Post Sloped Racking)
      //   - A區：12 排 × 13 單柱 = 156 柱；12 排 × 71 列 × 2 層直鋪 = 1,704 片
      //   - B區：12 排 × 14 單柱 = 168 柱；(11排×81列 + 1排×77列) × 2 層直鋪 = 1,936 片
      // -----------------------------------------------------------------------
      const singleTiltRad = (8.0 * Math.PI) / 180; // 順坡單柱朝南 (+Z) 傾角 8° (北高南低, rotation.x = +singleTiltRad)

      const buildSinglePostZone = (
        rowsCount: number,
        postsPerRow: number,
        colsPerRowFn: (r: number) => number,
        xStart: number,
        zStart: number,
        rowStepZ: number,
        preferSecondaryMod: number
      ) => {
        for (let r = 0; r < rowsCount; r++) {
          const zCenter = zStart + r * rowStepZ;
          const cols = colsPerRowFn(r);
          const rowWidth = cols * pitchX;
          const xRowCenter = xStart + rowWidth / 2;

          // 計算該排基準線高程 (取該排各柱位最高地面高程 + 單柱標準淨高 1.35m，讓低窪處自然由二次植筋柱墩 C~H 補償！)
          const postXs: number[] = [];
          const postGroundYs: number[] = [];
          const postSpan = (rowWidth - 2.4) / Math.max(1, postsPerRow - 1);
          for (let ip = 0; ip < postsPerRow; ip++) {
            const px = xStart + 1.2 + ip * postSpan;
            postXs.push(px);
            postGroundYs.push(getBaseSlopeY(px, zCenter));
          }
          const maxGroundInRow = Math.max(...postGroundYs);
          const tableCenterY = maxGroundInRow + 1.32;

          // 建立本排單柱基礎、C~H 二次加高柱墩、SC: RH150×75 單立柱與 SG: RH150×75 順坡斜梁
          const halfChord = pitchSlope * 1.02; // 2P 單柱斜梁半長 ~1.81m
          for (let ip = 0; ip < postsPerRow; ip++) {
            const px = postXs[ip];
            const gy = postGroundYs[ip];
            const totalClear = tableCenterY - 0.14 - gy;

            let pedH = 0;
            const remainingSlots = 468 - footings.length;
            const neededPedestals = TARGET_SECONDARY_PEDESTALS - secondaryPedestalCounter;
            const shouldHavePedestal =
              neededPedestals > 0 &&
              (neededPedestals >= remainingSlots || (ip + r) % preferSecondaryMod !== 0 || totalClear > 1.38);

            if (shouldHavePedestal) {
              // C~H 型式二次植筋加高柱墩高度 0.53m ~ 1.28m
              pedH = THREE.MathUtils.clamp(0.53 + ((ip * 3 + r * 5) % 6) * 0.14, 0.53, Math.max(0.55, totalClear - 0.52));
              secondaryPedestalCounter++;
            }

            footings.push({
              x: px,
              groundY: gy,
              z: zCenter,
              pedHeight: pedH,
              postTopY: tableCenterY - 0.12,
            });

            // 順坡斜梁 SG (北高 -Z -> 南低 +Z，與模組傾角 +singleTiltRad 100% 平行貼合)
            const pNorth = new THREE.Vector3(
              px,
              tableCenterY - 0.11 + halfChord * Math.sin(singleTiltRad),
              zCenter - halfChord * Math.cos(singleTiltRad)
            );
            const pSouth = new THREE.Vector3(
              px,
              tableCenterY - 0.11 - halfChord * Math.sin(singleTiltRad),
              zCenter + halfChord * Math.cos(singleTiltRad)
            );
            rafterSegments.push({ p1: pNorth, p2: pSouth });
          }

          // 4 道 C125×50×20×2.3 橫向鍍鋅檁條
          for (const uFrac of [-0.72, -0.26, 0.26, 0.72]) {
            const u = uFrac * halfChord;
            purlinBoxes.push({
              x: xRowCenter,
              y: tableCenterY - 0.05 - u * Math.sin(singleTiltRad),
              z: zCenter + u * Math.cos(singleTiltRad),
              lenX: rowWidth,
              tiltX: singleTiltRad,
            });
          }

          // 2 層直鋪太陽能模組 (u = -0.5*pitchSlope 北上層, +0.5*pitchSlope 南下層)
          for (let tier = 0; tier < 2; tier++) {
            const u = (tier - 0.5) * pitchSlope;
            const py = tableCenterY + 0.02 - u * Math.sin(singleTiltRad);
            const pz = zCenter + u * Math.cos(singleTiltRad);
            for (let c = 0; c < cols; c++) {
              const px = xStart + (c + 0.5) * pitchX;
              pvModules.push({ x: px, y: py, z: pz, tiltX: singleTiltRad });
            }
          }
        }
      };

      // A區：北東側山坡 (12排 × 13柱 = 156柱；12 × 71 × 2 = 1,704片)
      buildSinglePostZone(12, 13, () => 71, 8.0, -54.0, 3.85, 3);
      // B區：南東側山坡 (12排 × 14柱 = 168柱；(11×81 + 77) × 2 = 1,936片)
      buildSinglePostZone(12, 14, r => (r < 11 ? 81 : 77), 8.0, 5.2, 3.95, 3);

      // -----------------------------------------------------------------------
      // (B) C區 & D區：階梯前後雙柱構架 (Zones C & D Stepped Double-Post Racking, 6° 傾角, 8,240mm 斜梁, 5層直鋪)
      //   - C區：5 排，共 58 榀雙柱 (4排×12榀 + 1排×10榀 = 116柱)；(4排×56列 + 1排×45列) × 5層 = 1,345 片
      //   - D區：2 排，共 14 榀雙柱 (2排×7榀 = 28柱)；2排 × 25列 × 5層 = 250 片
      // -----------------------------------------------------------------------
      const doubleTiltRad = (6.0 * Math.PI) / 180; // 朝南 (+Z) 傾角 6°：北側後長柱高、南側前短柱低

      const buildDoublePostZone = (
        rowSpecs: Array<{ zCenter: number; xStart: number; bents: number; cols: number }>
      ) => {
        const halfRafter = 4.42; // 8.84m 模組坡面 (8,240mm 主斜梁支撐 5 層直鋪模組)
        const uRear = -2.85; // 北側後長柱支撐點 (較高)
        const uFront = 2.85; // 南側前短柱支撐點 (較低)

        rowSpecs.forEach((spec, rIdx) => {
          const rowWidth = spec.cols * pitchX;
          const xRowCenter = spec.xStart + rowWidth / 2;
          const bentSpan = (rowWidth - 2.6) / Math.max(1, spec.bents - 1);

          // 決定本排階梯斜梁中心高程，確保南側前短柱離地 >= 0.78m、北側後長柱離地 ~1.55m
          let maxFrontGround = -Infinity;
          for (let ib = 0; ib < spec.bents; ib++) {
            const bx = spec.xStart + 1.3 + ib * bentSpan;
            const gyF = getBaseSlopeY(bx, spec.zCenter + uFront * Math.cos(doubleTiltRad));
            if (gyF > maxFrontGround) maxFrontGround = gyF;
          }
          const tableCenterY = maxFrontGround + 1.18 + uFront * Math.sin(doubleTiltRad);

          for (let ib = 0; ib < spec.bents; ib++) {
            const bx = spec.xStart + 1.3 + ib * bentSpan;

            // 北側後長柱 (Rear Tall Post) 與 南側前短柱 (Front Short Post)
            for (const uPost of [uRear, uFront]) {
              const pz = spec.zCenter + uPost * Math.cos(doubleTiltRad);
              const pyTop = tableCenterY - 0.12 - uPost * Math.sin(doubleTiltRad);
              const gy = getBaseSlopeY(bx, pz);
              const clearPost = pyTop - gy;

              let pedH = 0;
              const remainingSlots = 468 - footings.length;
              const neededPedestals = TARGET_SECONDARY_PEDESTALS - secondaryPedestalCounter;
              const shouldHavePedestal =
                neededPedestals > 0 &&
                (neededPedestals >= remainingSlots || (ib + rIdx + (uPost < 0 ? 1 : 0)) % 3 === 0);

              if (shouldHavePedestal) {
                pedH = THREE.MathUtils.clamp(0.53 + ((ib * 2 + rIdx) % 5) * 0.13, 0.53, Math.max(0.53, clearPost - 0.42));
                secondaryPedestalCounter++;
              }

              footings.push({
                x: bx,
                groundY: gy,
                z: pz,
                pedHeight: pedH,
                postTopY: pyTop,
              });
            }

            // 8,240mm RH150×75 雙柱主斜梁
            const pNorth = new THREE.Vector3(
              bx,
              tableCenterY - 0.11 + halfRafter * Math.sin(doubleTiltRad),
              spec.zCenter - halfRafter * Math.cos(doubleTiltRad)
            );
            const pSouth = new THREE.Vector3(
              bx,
              tableCenterY - 0.11 - halfRafter * Math.sin(doubleTiltRad),
              spec.zCenter + halfRafter * Math.cos(doubleTiltRad)
            );
            rafterSegments.push({ p1: pNorth, p2: pSouth });
          }

          // 8 道 C125×50×20×2.3 鍍鋅檁條
          for (let ip = 0; ip < 8; ip++) {
            const u = -3.85 + (ip / 7) * 7.7;
            purlinBoxes.push({
              x: xRowCenter,
              y: tableCenterY - 0.05 - u * Math.sin(doubleTiltRad),
              z: spec.zCenter + u * Math.cos(doubleTiltRad),
              lenX: rowWidth,
              tiltX: doubleTiltRad,
            });
          }

          // 5 層直鋪太陽能模組
          for (let tier = 0; tier < 5; tier++) {
            const u = (tier - 2.0) * pitchSlope;
            const py = tableCenterY + 0.02 - u * Math.sin(doubleTiltRad);
            const pz = spec.zCenter + u * Math.cos(doubleTiltRad);
            for (let c = 0; c < spec.cols; c++) {
              const px = spec.xStart + (c + 0.5) * pitchX;
              pvModules.push({ x: px, y: py, z: pz, tiltX: doubleTiltRad });
            }
          }
        });
      };

      // C區：北西側階梯台地 (第0排避開北側開關站，共 58 榀 = 116 柱；1,345 片)
      buildDoublePostZone([
        { zCenter: -53.5, xStart: -76.5, bents: 10, cols: 45 },
        { zCenter: -43.0, xStart: -76.5, bents: 12, cols: 56 },
        { zCenter: -32.5, xStart: -76.5, bents: 12, cols: 56 },
        { zCenter: -22.0, xStart: -76.5, bents: 12, cols: 56 },
        { zCenter: -11.8, xStart: -76.5, bents: 12, cols: 56 },
      ]);

      // D區：西南中段階梯台地，位於升壓站南側、滯洪沉砂池北側 (共 14 榀 = 28 柱；250 片)
      buildDoublePostZone([
        { zCenter: 10.5, xStart: -52.0, bents: 7, cols: 25 },
        { zCenter: 22.0, xStart: -52.0, bents: 7, cols: 25 },
      ]);

      // 2.1 使用 InstancedMesh 高效繪製 468 座 RC 重力基礎 + 272 座二次植筋加高柱墩 + 468 支 RH150×75 鋼柱 + 斜梁與檁條
      if (showStructure) {
        const fdnGeo = new THREE.BoxGeometry(1.0, 0.85, 1.0);
        const fdnMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.86 });
        const fdnInst = new THREE.InstancedMesh(fdnGeo, fdnMat, footings.length);
        fdnInst.receiveShadow = true;

        // 272 座 C~H 型式二次植筋加高柱墩 (300×300mm，以醒目琥珀橘混凝土色標示二次植筋加高段 + 頂部 PL16 基礎鐵件)
        const pedFootings = footings.filter(f => f.pedHeight > 0.01);
        const pedGeo = new THREE.BoxGeometry(0.32, 1.0, 0.32);
        const pedMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68 });
        const pedInst = new THREE.InstancedMesh(pedGeo, pedMat, Math.max(1, pedFootings.length));
        pedInst.castShadow = true;

        const collarGeo = new THREE.BoxGeometry(0.42, 0.06, 0.42);
        const collarMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.4, roughness: 0.4 });
        const collarInst = new THREE.InstancedMesh(collarGeo, collarMat, Math.max(1, pedFootings.length));

        const bpGeo = new THREE.BoxGeometry(0.22, 0.03, 0.2);
        const bpMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });
        const bpInst = new THREE.InstancedMesh(bpGeo, bpMat, footings.length);

        const postGeo = new THREE.BoxGeometry(0.1, 1.0, 0.16); // RH150×75 熱浸鍍鋅鋼柱
        const galvSteelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.68, roughness: 0.3 });
        const postInst = new THREE.InstancedMesh(postGeo, galvSteelMat, footings.length);
        postInst.castShadow = true;

        const dummyObj = new THREE.Object3D();
        let pedIdx = 0;
        footings.forEach((f, idx) => {
          // 1.0×1.0×0.85m RC 重力式基礎 (微露地面 0.18m 以利檢視柱位)
          const fdnTopY = f.groundY + 0.18;
          dummyObj.position.set(f.x, fdnTopY - 0.425, f.z);
          dummyObj.rotation.set(0, 0, 0);
          dummyObj.scale.set(1, 1, 1);
          dummyObj.updateMatrix();
          fdnInst.setMatrixAt(idx, dummyObj.matrix);

          const steelBaseY = fdnTopY + f.pedHeight;
          if (f.pedHeight > 0.01) {
            // 300×300mm 二次植筋加高柱墩
            dummyObj.position.set(f.x, fdnTopY + f.pedHeight / 2, f.z);
            dummyObj.scale.set(1, f.pedHeight, 1);
            dummyObj.updateMatrix();
            pedInst.setMatrixAt(pedIdx, dummyObj.matrix);

            // 8-#4 化學植筋交界環帶標記
            dummyObj.position.set(f.x, fdnTopY + 0.03, f.z);
            dummyObj.scale.set(1, 1, 1);
            dummyObj.updateMatrix();
            collarInst.setMatrixAt(pedIdx, dummyObj.matrix);
            pedIdx++;
          }

          // PL16×175×150 柱底板 + 4-M16 錨栓座
          dummyObj.position.set(f.x, steelBaseY + 0.015, f.z);
          dummyObj.scale.set(1, 1, 1);
          dummyObj.updateMatrix();
          bpInst.setMatrixAt(idx, dummyObj.matrix);

          // SC: RH150×75×5×7 立柱
          const postLen = Math.max(0.25, f.postTopY - steelBaseY);
          dummyObj.position.set(f.x, steelBaseY + postLen / 2, f.z);
          dummyObj.scale.set(1, postLen, 1);
          dummyObj.updateMatrix();
          postInst.setMatrixAt(idx, dummyObj.matrix);
        });

        fdnInst.instanceMatrix.needsUpdate = true;
        pedInst.instanceMatrix.needsUpdate = true;
        collarInst.instanceMatrix.needsUpdate = true;
        bpInst.instanceMatrix.needsUpdate = true;
        postInst.instanceMatrix.needsUpdate = true;
        group.add(fdnInst, pedInst, collarInst, bpInst, postInst);

        // SG: RH150×75 斜梁 InstancedMesh
        const rafterGeo = new THREE.BoxGeometry(0.08, 0.15, 1.0);
        const rafterInst = new THREE.InstancedMesh(rafterGeo, galvSteelMat, rafterSegments.length);
        const zAxis = new THREE.Vector3(0, 0, 1);
        rafterSegments.forEach((seg, idx) => {
          const dir = new THREE.Vector3().subVectors(seg.p2, seg.p1);
          const len = dir.length();
          dummyObj.position.addVectors(seg.p1, seg.p2).multiplyScalar(0.5);
          dummyObj.quaternion.setFromUnitVectors(zAxis, dir.normalize());
          dummyObj.scale.set(1, 1, len);
          dummyObj.updateMatrix();
          rafterInst.setMatrixAt(idx, dummyObj.matrix);
        });
        rafterInst.instanceMatrix.needsUpdate = true;
        group.add(rafterInst);

        // SB: C125×50×20×2.3 鍍鋅 C 型鋼檁條 InstancedMesh
        const purlinGeo = new THREE.BoxGeometry(1.0, 0.065, 0.055);
        const purlinMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.62, roughness: 0.32 });
        const purlinInst = new THREE.InstancedMesh(purlinGeo, purlinMat, purlinBoxes.length);
        purlinBoxes.forEach((pb, idx) => {
          dummyObj.position.set(pb.x, pb.y, pb.z);
          dummyObj.rotation.set(pb.tiltX, 0, 0);
          dummyObj.scale.set(pb.lenX, 1, 1);
          dummyObj.updateMatrix();
          purlinInst.setMatrixAt(idx, dummyObj.matrix);
        });
        purlinInst.instanceMatrix.needsUpdate = true;
        group.add(purlinInst);
      }

      // 2.2 繪製全場 5,235 片 385Wp 太陽能模組 (1755×1038×35mm，總容量 2,015.475 kWp)
      const gmFrameGeo = new THREE.BoxGeometry(modW, 0.04, modL);
      const gmCellGeo = new THREE.BoxGeometry(modW - 0.05, 0.046, modL - 0.05);
      const gmFrameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.24 });
      const gmCellMat = new THREE.MeshStandardMaterial({
        color: 0x172554,
        metalness: 0.5,
        roughness: 0.18,
        emissive: 0x0f172a,
        emissiveIntensity: 0.16,
      });
      const gmFrameInst = new THREE.InstancedMesh(gmFrameGeo, gmFrameMat, pvModules.length);
      const gmCellInst = new THREE.InstancedMesh(gmCellGeo, gmCellMat, pvModules.length);
      gmFrameInst.castShadow = true;
      gmFrameInst.receiveShadow = true;

      const pvDummy = new THREE.Object3D();
      pvModules.forEach((m, idx) => {
        pvDummy.position.set(m.x, m.y, m.z);
        pvDummy.rotation.set(m.tiltX, 0, 0);
        pvDummy.scale.set(1, 1, 1);
        pvDummy.updateMatrix();
        gmFrameInst.setMatrixAt(idx, pvDummy.matrix);
        gmCellInst.setMatrixAt(idx, pvDummy.matrix);
      });
      gmFrameInst.instanceMatrix.needsUpdate = true;
      gmCellInst.instanceMatrix.needsUpdate = true;
      group.add(gmFrameInst, gmCellInst);

      // =======================================================================
      // 3. 三大機電設備站 (18×5m掛箱站雙坡鋼棚 + 8.95×5m升壓站 + 6.4×5m開關站/台電配電室) + 6尺菱形網圍籬 + #A~#J線槽與跨路高架橋
      // =======================================================================
      if (showMepAndRoof) {
        const rcSlabMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 });
        const fencePostMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.28 });
        const fenceMeshMat = new THREE.MeshStandardMaterial({
          color: 0xd1d5db,
          metalness: 0.65,
          roughness: 0.35,
          transparent: true,
          opacity: 0.38,
          side: THREE.DoubleSide,
        });
        const trayMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.25 });

        // 共用輔助：建立 40cm RC 筏基台 + 6尺(1.85m)熱浸鍍鋅菱形網圍籬與雙開門
        const buildFencedStationPad = (cx: number, yGround: number, cz: number, w: number, l: number) => {
          const sg = new THREE.Group();
          sg.position.set(cx, yGround, cz);

          // 40cm RC 基礎版 + 入口階梯
          const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, l), rcSlabMat);
          slab.position.y = 0.2;
          slab.receiveShadow = true;
          slab.castShadow = true;
          const step = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 0.9), rcSlabMat);
          step.position.set(-w / 2 - 0.45, 0.1, 0);
          sg.add(slab, step);

          // 6尺 (1.85m) 鍍鋅菱形網圍籬
          const fH = 1.85;
          const corners: Array<[number, number]> = [
            [-w / 2 + 0.08, -l / 2 + 0.08],
            [w / 2 - 0.08, -l / 2 + 0.08],
            [w / 2 - 0.08, l / 2 - 0.08],
            [-w / 2 + 0.08, l / 2 - 0.08],
          ];
          for (let i = 0; i < 4; i++) {
            const [x1, z1] = corners[i];
            const [x2, z2] = corners[(i + 1) % 4];
            const segLen = Math.hypot(x2 - x1, z2 - z1);
            const steps = Math.max(2, Math.round(segLen / 2.2));
            for (let s = 0; s <= steps; s++) {
              const px = THREE.MathUtils.lerp(x1, x2, s / steps);
              const pz = THREE.MathUtils.lerp(z1, z2, s / steps);
              sg.add(
                createMemberBetween(
                  new THREE.Vector3(px, 0.4, pz),
                  new THREE.Vector3(px, 0.4 + fH, pz),
                  0.06,
                  0.06,
                  fencePostMat,
                  true
                )
              );
            }
            // 上下橫桿
            for (const ry of [0.4 + 0.12, 0.4 + fH * 0.52, 0.4 + fH]) {
              sg.add(
                createMemberBetween(
                  new THREE.Vector3(x1, ry, z1),
                  new THREE.Vector3(x2, ry, z2),
                  0.04,
                  0.04,
                  fencePostMat,
                  true
                )
              );
            }
            // 半透明鍍鋅菱形網面
            const panel = createMemberBetween(
              new THREE.Vector3(x1, 0.4 + fH / 2, z1),
              new THREE.Vector3(x2, 0.4 + fH / 2, z2),
              0.02,
              fH - 0.12,
              fenceMeshMat
            );
            sg.add(panel);
          }
          return sg;
        };

        // ---------------------------------------------------------------------
        // 3.1 中央 18.0m × 5.0m 設備掛箱站雙坡鋼棚 (16台逆變器 + 16座DC箱 + 監控箱)
        // ---------------------------------------------------------------------
        const canopyX = 16.8;
        const canopyZ = -2.5;
        const canopyBaseY = 4.15;
        const canopyStation = buildFencedStationPad(canopyX, canopyBaseY, canopyZ, 18.0, 5.0);

        const canopySteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.3 });
        const canopyRoofMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.45, roughness: 0.38 });
        // 4 跨 (4423+3888+3888+4423 = 16,622mm) × 寬 4,900mm 雙坡門型鋼架 (柱高 2.864m，屋脊 3.073m)
        const bayXs = [-8.311, -3.888, 0, 3.888, 8.311];
        bayXs.forEach(bx => {
          for (const bz of [-2.35, 2.35]) {
            canopyStation.add(
              createHBeamBetween(
                new THREE.Vector3(bx, 0.4, bz),
                new THREE.Vector3(bx, 0.4 + 2.86, bz),
                0.12,
                0.12,
                0.018,
                0.024,
                canopySteelMat
              )
            );
          }
          // 雙坡屋頂斜梁 SB1 / SB2 (RH100×100)
          canopyStation.add(
            createHBeamBetween(
              new THREE.Vector3(bx, 0.4 + 2.86, -2.55),
              new THREE.Vector3(bx, 0.4 + 3.12, 0),
              0.12,
              0.1,
              0.016,
              0.022,
              canopySteelMat
            ),
            createHBeamBetween(
              new THREE.Vector3(bx, 0.4 + 3.12, 0),
              new THREE.Vector3(bx, 0.4 + 2.86, 2.55),
              0.12,
              0.1,
              0.016,
              0.022,
              canopySteelMat
            )
          );
        });

        // 藍色雙坡烤漆浪板屋頂 (總高 3,404mm)
        const roofTilt = Math.atan2(0.26, 2.55);
        const roofSlopeLen = Math.hypot(2.65, 0.26);
        const roofNorth = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.07, roofSlopeLen), canopyRoofMat);
        roofNorth.position.set(0, 0.4 + 3.03, -1.32);
        roofNorth.rotation.x = -roofTilt;
        roofNorth.castShadow = true;
        const roofSouth = new THREE.Mesh(new THREE.BoxGeometry(17.4, 0.07, roofSlopeLen), canopyRoofMat);
        roofSouth.position.set(0, 0.4 + 3.03, 1.32);
        roofSouth.rotation.x = roofTilt;
        roofSouth.castShadow = true;
        canopyStation.add(roofNorth, roofSouth);

        // 中央 750mm 寬雙面 C125 掛箱背架 + 上下層 300×100mm DC/AC 鋁製線槽
        const rackFrame = new THREE.Mesh(
          new THREE.BoxGeometry(15.6, 2.25, 0.72),
          new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.35 })
        );
        rackFrame.position.set(0, 0.4 + 1.15, 0);
        const upperDcTray = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.14, 0.92), trayMat);
        upperDcTray.position.set(0, 0.4 + 2.42, 0);
        const lowerAcTray = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.14, 0.92), trayMat);
        lowerAcTray.position.set(0, 0.4 + 0.35, 0);
        canopyStation.add(rackFrame, upperDcTray, lowerAcTray);

        // 南北雙面共 16 台 PrimeVOLT 逆變器 (15×125kW + 1×75kW = 1,950kW AC) + 16 座 DC 箱 + 1 座監控箱
        const invBodyMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.25 });
        const invDoorMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 });
        const dcBoxMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.35 });
        const lcdMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

        for (let i = 0; i < 8; i++) {
          const ix = -6.6 + i * 1.88;
          for (const side of [-1, 1]) {
            // 逆變器主機 (INV 1-1~1-8 南面, INV 2-1~2-8 北面)
            const invBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.76, 0.34), invBodyMat);
            invBody.position.set(ix, 0.4 + 1.62, side * 0.54);
            invBody.castShadow = true;
            const invPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.04), invDoorMat);
            invPanel.position.set(ix, 0.4 + 1.64, side * 0.72);
            const lcd = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.05), lcdMat);
            lcd.position.set(ix, 0.4 + 1.72, side * 0.73);

            // 下方 DC 直流開關箱 (DC 1-1~2-8)
            const dcBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.26), dcBoxMat);
            dcBox.position.set(ix, 0.4 + 0.84, side * 0.5);
            canopyStation.add(invBody, invPanel, lcd, dcBox);
          }
        }
        // 西端監控箱 (Monitoring Box)
        const monBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 0.85, 0.35),
          new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 })
        );
        monBox.position.set(-7.65, 0.4 + 1.5, 0.55);
        canopyStation.add(monBox);
        group.add(canopyStation);

        // ---------------------------------------------------------------------
        // 3.2 中央西側 8.95m × 5.0m 22.8kV 自設升壓站 (AC2 -> AC1 -> 3770A匯流排 -> 2150kVA TR -> VCB -> DS+PT)
        // ---------------------------------------------------------------------
        const subX = -12.5;
        const subZ = -2.5;
        const subBaseY = 2.85;
        const subStation = buildFencedStationPad(subX, subBaseY, subZ, 8.95, 5.0);

        const panelLvMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.35 });
        const panelHvMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.32 });
        const trBodyMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.5, roughness: 0.38 });
        const bushingMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.25 });

        // AC2 & AC1 低壓盤 (各寬 1.15m × 深 1.2m × 高 2.1m)
        for (const [px, isAc1] of [
          [3.2, false],
          [1.85, true],
        ] as Array<[number, boolean]>) {
          const lvCub = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.1, 1.25), panelLvMat);
          lvCub.position.set(px, 0.4 + 1.05, 0);
          lvCub.castShadow = true;
          subStation.add(lvCub);
          if (isAc1) {
            // 3770A 銅匯流排槽 (Busbar Duct) 銜接至變壓器低壓側
            const busduct = new THREE.Mesh(
              new THREE.BoxGeometry(1.2, 0.36, 0.45),
              new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.25 })
            );
            busduct.position.set(0.95, 0.4 + 1.92, 0);
            subStation.add(busduct);
          }
        }

        // 3Φ 2,150 kVA 非晶質油浸式升壓變壓器 (480V -> 22.8kV，含兩側散熱鰭片、儲油枕與 3 支高壓瓷套管)
        const trCore = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.85, 1.55), trBodyMat);
        trCore.position.set(-0.05, 0.4 + 0.925, 0);
        trCore.castShadow = true;
        subStation.add(trCore);
        for (let fin = -3; fin <= 3; fin++) {
          const finMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.45, 1.88), trBodyMat);
          finMesh.position.set(-0.05 + fin * 0.2, 0.4 + 0.92, 0);
          subStation.add(finMesh);
        }
        const conservator = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.25, 16), trBodyMat);
        conservator.rotation.z = Math.PI / 2;
        conservator.position.set(-0.05, 0.4 + 2.12, -0.35);
        subStation.add(conservator);
        for (const bx of [-0.42, -0.05, 0.32]) {
          const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.48, 12), bushingMat);
          bush.position.set(bx, 0.4 + 2.08, 0.28);
          subStation.add(bush);
        }

        // VCB 真空斷路器盤 & DS+PT 隔離開關比壓器盤
        for (const px of [-1.75, -3.15]) {
          const hvCub = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.15, 1.45), panelHvMat);
          hvCub.position.set(px, 0.4 + 1.075, 0);
          hvCub.castShadow = true;
          const dangerBadge = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.22, 0.04),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
          );
          dangerBadge.position.set(px, 0.4 + 1.55, 0.74);
          subStation.add(hvCub, dangerBadge);
        }
        group.add(subStation);

        // ---------------------------------------------------------------------
        // 3.3 北側入口 6.4m × 5.0m 自設開關站 (DS + MOF計量箱 + LBS) + 5.0m × 2.0m 台電四路配電場所
        // ---------------------------------------------------------------------
        const swX = -10.5;
        const swZ = -56.0;
        const swBaseY = 4.2;
        const swStation = buildFencedStationPad(swX, swBaseY, swZ, 6.4, 5.0);

        // DS (1.2m) -> MOF (1.6m×1.8m×2.1m 綠色台電計量箱) -> LBS (1.2m)
        const dsCub = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.1, 1.55), panelHvMat);
        dsCub.position.set(1.75, 0.4 + 1.05, 0);
        const mofCub = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 2.15, 1.8),
          new THREE.MeshStandardMaterial({ color: 0x059669, metalness: 0.45, roughness: 0.35 })
        );
        mofCub.position.set(0, 0.4 + 1.075, 0);
        mofCub.castShadow = true;
        const lbsCub = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.1, 1.55), panelHvMat);
        lbsCub.position.set(-1.75, 0.4 + 1.05, 0);
        swStation.add(dsCub, mofCub, lbsCub);
        group.add(swStation);

        // 毗鄰 5.0m × 2.0m 台電配電場所 (RC 配電室 + 百葉鐵門 + 22.8kV 併網電桿)
        const tpRoom = new THREE.Group();
        tpRoom.position.set(-18.5, swBaseY, -56.0);
        const tpSlab = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.35, 2.6), rcSlabMat);
        tpSlab.position.y = 0.175;
        const tpBldg = new THREE.Mesh(
          new THREE.BoxGeometry(5.0, 2.9, 2.0),
          new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 })
        );
        tpBldg.position.y = 0.35 + 1.45;
        tpBldg.castShadow = true;
        const tpRoof = new THREE.Mesh(
          new THREE.BoxGeometry(5.35, 0.18, 2.35),
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 })
        );
        tpRoof.position.y = 0.35 + 2.99;
        const tpDoor = new THREE.Mesh(
          new THREE.BoxGeometry(1.8, 2.2, 0.08),
          new THREE.MeshStandardMaterial({ color: 0x047857, metalness: 0.5, roughness: 0.35 })
        );
        tpDoor.position.set(0, 0.35 + 1.1, 1.02);
        // 台電責任分界併網電桿
        const utilityPole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.22, 9.5, 14),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 })
        );
        utilityPole.position.set(-3.4, 4.75, -1.8);
        const crossArm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.12), canopySteelMat);
        crossArm.position.set(-3.4, 8.8, -1.8);
        tpRoom.add(tpSlab, tpBldg, tpRoof, tpDoor, utilityPole, crossArm);
        group.add(tpRoom);

        // ---------------------------------------------------------------------
        // 3.4 #A~#J 鋁製主幹線槽 + 2 座跨道路線槽門型高架橋 (V2.0) + 200m 地下 25kV 特高壓橘色管溝
        // ---------------------------------------------------------------------
        const gantrySteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.28 });
        const warnBarMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });

        // 跨道路線槽門型高架橋建構器 (淨高 4.2m 跨越中央 6m 農路，讓工程車通行)
        const buildRoadCrossingTrayBridge = (zPos: number, spanX1: number, spanX2: number) => {
          const bg = new THREE.Group();
          const y1 = getBaseSlopeY(spanX1, zPos);
          const y2 = getBaseSlopeY(spanX2, zPos);
          const topY = Math.max(y1, y2) + 4.35;

          for (const [px, py] of [
            [spanX1, y1],
            [spanX2, y2],
          ] as Array<[number, number]>) {
            const fdn = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.75), rcSlabMat);
            fdn.position.set(px, py + 0.15, zPos);
            bg.add(
              fdn,
              createHBeamBetween(
                new THREE.Vector3(px, py + 0.35, zPos),
                new THREE.Vector3(px, topY, zPos),
                0.16,
                0.16,
                0.02,
                0.028,
                gantrySteelMat
              )
            );
          }
          // 頂部跨路橫梁 + 300×200mm 雙層鋁線槽 + 限高 4.2m 黃色防撞警示桿
          bg.add(
            createHBeamBetween(
              new THREE.Vector3(spanX1, topY, zPos),
              new THREE.Vector3(spanX2, topY, zPos),
              0.18,
              0.15,
              0.02,
              0.028,
              gantrySteelMat
            ),
            createMemberBetween(
              new THREE.Vector3(spanX1, topY + 0.18, zPos),
              new THREE.Vector3(spanX2, topY + 0.18, zPos),
              0.42,
              0.22,
              trayMat
            ),
            createMemberBetween(
              new THREE.Vector3(spanX1 + 0.4, topY - 0.38, zPos),
              new THREE.Vector3(spanX2 - 0.4, topY - 0.38, zPos),
              0.08,
              0.08,
              warnBarMat,
              true
            )
          );
          return bg;
        };

        // 第 1 座跨道路高架線槽橋：連接中央 18×5m 掛箱站 (16台逆變器 AC 幹管) 跨越農路至 8.95×5m 升壓站 AC1/AC2
        group.add(buildRoadCrossingTrayBridge(-2.5, -5.2, 6.2));
        // 第 2 座跨道路高架線槽橋：匯集 C 區 / D 區 DC 串列線槽 (#E~#H) 跨越農路進入 18×5m 掛箱站
        group.add(buildRoadCrossingTrayBridge(-14.5, -5.2, 6.2));

        // 掛箱站與升壓站兩端線槽立管銜接段
        group.add(
          createMemberBetween(
            new THREE.Vector3(7.6, canopyBaseY + 2.6, -2.5),
            new THREE.Vector3(6.2, getBaseSlopeY(6.2, -2.5) + 4.5, -2.5),
            0.38,
            0.2,
            trayMat
          ),
          createMemberBetween(
            new THREE.Vector3(-5.2, getBaseSlopeY(-5.2, -2.5) + 4.5, -2.5),
            new THREE.Vector3(-8.2, subBaseY + 2.3, -2.5),
            0.38,
            0.2,
            trayMat
          )
        );

        // A/B/C/D 區主幹線槽 (#A~#J 300×200mm 沿農路兩側架高走線匯入 18×5m 掛箱站)
        for (let tz = -48; tz <= 44; tz += 6) {
          const zNext = Math.min(46, tz + 6);
          // 東側 A/B 區匯流線槽
          const ye1 = getBaseSlopeY(6.2, tz) + 1.05;
          const ye2 = getBaseSlopeY(6.2, zNext) + 1.05;
          group.add(
            createMemberBetween(new THREE.Vector3(6.2, ye1, tz), new THREE.Vector3(6.2, ye2, zNext), 0.32, 0.16, trayMat)
          );
          // 西側 C/D 區匯流線槽
          if (tz >= -48 && tz <= 22) {
            const yw1 = getBaseSlopeY(-6.2, tz) + 1.05;
            const yw2 = getBaseSlopeY(-6.2, zNext) + 1.05;
            group.add(
              createMemberBetween(
                new THREE.Vector3(-6.2, yw1, tz),
                new THREE.Vector3(-6.2, yw2, zNext),
                0.32,
                0.16,
                trayMat
              )
            );
          }
        }

        // 200m 地下 25kV XLPE 特高壓電纜管溝 (5"Ø PVC × 2，鮮橘色警示路徑：自升壓站 DS+PT 沿農路北上直達開關站 DS -> MOF -> LBS -> 台電配電室)
        const hvConduitMat = new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xea580c,
          emissiveIntensity: 0.25,
          roughness: 0.4,
        });
        const hvPts: THREE.Vector3[] = [
          new THREE.Vector3(-15.6, subBaseY + 0.22, -2.5),
          new THREE.Vector3(-4.2, getBaseSlopeY(-4.2, -5.0) + 0.18, -5.0),
        ];
        for (let hz = -10; hz >= -52; hz -= 6) {
          hvPts.push(new THREE.Vector3(-4.2, getBaseSlopeY(-4.2, hz) + 0.18, hz));
        }
        hvPts.push(
          new THREE.Vector3(-8.8, swBaseY + 0.22, -56.0),
          new THREE.Vector3(-12.5, swBaseY + 0.22, -56.0),
          new THREE.Vector3(-18.5, swBaseY + 0.22, -56.0),
          new THREE.Vector3(-21.9, swBaseY + 0.22, -57.8)
        );
        for (let i = 0; i < hvPts.length - 1; i++) {
          group.add(createMemberBetween(hvPts[i], hvPts[i + 1], 0.28, 0.14, hvConduitMat));
        }
      }

      return;
    }

    // Base surrounding ground plane
    const pad = Math.max(W, L) * 0.8 + 12;
    const worldGroundGeo = new THREE.PlaneGeometry(W + pad * 2, L + pad * 2);
    worldGroundGeo.rotateX(-Math.PI / 2);
    const worldGroundMat = new THREE.MeshStandardMaterial({
      color:
        productType === 'ground_mount' ||
        productType === 'sport_court' ||
        productType === 'agri_solar' ||
        productType === 'fish_outdoor'
          ? 0x86efac
          : 0xcbd5e1,
      roughness: 0.95,
    });
    const worldGround = new THREE.Mesh(worldGroundGeo, worldGroundMat);
    worldGround.position.y = -0.05;
    worldGround.receiveShadow = true;
    group.add(worldGround);

    const gridHelper = new THREE.GridHelper(Math.max(W, L) + pad, 30, 0x94a3b8, 0xcbd5e1);
    gridHelper.position.y = -0.03;
    (gridHelper.material as THREE.Material).opacity = 0.35;
    (gridHelper.material as THREE.Material).transparent = true;
    group.add(gridHelper);

    const isRoofProduct = productType === 'roof_canopy' || productType === 'roof_flush';
    const baseElevation = isRoofProduct ? bldgH : 0;

    const effectiveSlope: 'single' | 'gable' =
      productType === 'fish_indoor'
        ? 'gable'
        : productType === 'fish_outdoor' || productType === 'roof_canopy'
        ? 'single'
        : slopeType;

    // Height of canopy/roof surface at a given 2D y coordinate (0..L)
    const getCanopySurfaceY = (y2d: number) => {
      if (productType === 'ground_mount' && groundMountStyle === 'rows') {
        return baseElevation + clearH;
      }
      const eaveY = baseElevation + (productType === 'roof_flush' ? 0.25 : clearH);
      if (effectiveSlope === 'gable') {
        const distFromEdge = Math.min(y2d, L - y2d);
        return eaveY + distFromEdge * Math.tan(tiltRad);
      } else {
        return eaveY + (L - y2d) * Math.tan(tiltRad);
      }
    };

    const getCanopyTiltSigned = (y2d: number) => {
      if (productType === 'ground_mount' && groundMountStyle === 'rows') {
        return tiltRad;
      }
      if (effectiveSlope === 'gable') {
        return y2d >= L / 2 ? tiltRad : -tiltRad;
      }
      return tiltRad;
    };

    // =========================================================================
    // 1. ENVIRONMENT & BASE FACILITY PER PRODUCT TYPE
    // =========================================================================
    if (showEnvironment) {
      if (productType === 'fish_outdoor') {
        // ① 魚電共生室外型：戶外養殖池 + 池岸土堤 + 水車增氧機 + 走道棧橋
        const bankOuter = buildExtrudedSlab(0.7, 0, 0x94a3b8, -0.8);
        group.add(bankOuter);

        const waterSlab = buildExtrudedSlab(0.55, 0.02, 0x0284c7, 0.3, 0.84);
        group.add(waterSlab);

        const aeratorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
        const floatMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
        const foamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });

        const stepX = Math.max(6, W / 3);
        const stepZ = Math.max(6, L / 3);
        for (let ax = stepX * 0.6; ax < W - 2; ax += stepX) {
          for (let ay = stepZ * 0.6; ay < L - 2; ay += stepZ) {
            if (!isInsideFootprint(ax, ay)) continue;
            const ag = new THREE.Group();
            ag.position.set(ax - W / 2, 0.6, ay - L / 2);

            const f1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.15, 0.2), floatMat);
            f1.position.set(0, 0, -0.45);
            const f2 = f1.clone();
            f2.position.set(0, 0, 0.45);
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.7, 12), aeratorMat);
            wheel.rotation.x = Math.PI / 2;
            wheel.position.set(0, 0.15, 0);
            const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 0.08, 16), foamMat);
            foam.position.set(0.9, -0.02, 0);

            ag.add(f1, f2, wheel, foam);
            group.add(ag);
          }
        }
      } else if (productType === 'fish_indoor') {
        // ② 魚電共生室內型：室內溫室/養殖棚 + 半透明圍牆 + 捲門 + 室內圓形養殖桶與中央步道
        const floorSlab = buildExtrudedSlab(0.3, 0, 0xcbd5e1, 0);
        group.add(floorSlab);

        const tankMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 });
        const tankWaterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 });
        const tankRadius = Math.min(1.6, Math.max(0.8, Math.min(W, L) * 0.08));
        const spacing = tankRadius * 2.8;

        for (let tx = spacing; tx < W - spacing * 0.7; tx += spacing) {
          for (let ty = spacing; ty < L - spacing * 0.7; ty += spacing) {
            if (!isInsideFootprint(tx, ty)) continue;
            const tg = new THREE.Group();
            tg.position.set(tx - W / 2, 0.3, ty - L / 2);
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(tankRadius, tankRadius, 1.1, 24), tankMat);
            cyl.position.y = 0.55;
            cyl.castShadow = true;
            const topW = new THREE.Mesh(new THREE.CylinderGeometry(tankRadius * 0.94, tankRadius * 0.94, 0.05, 24), tankWaterMat);
            topW.position.y = 1.09;
            tg.add(cyl, topW);
            group.add(tg);
          }
        }

        const wallMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          transparent: true,
          opacity: 0.42,
          roughness: 0.2,
          side: THREE.DoubleSide,
        });
        const wallH = clearH;
        const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(W, wallH), wallMat);
        frontWall.position.set(0, wallH / 2, L / 2);
        const backWall = frontWall.clone();
        backWall.position.set(0, wallH / 2, -L / 2);
        const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(L, wallH), wallMat);
        leftWall.rotation.y = Math.PI / 2;
        leftWall.position.set(-W / 2, wallH / 2, 0);
        const rightWall = leftWall.clone();
        rightWall.position.set(W / 2, wallH / 2, 0);
        group.add(frontWall, backWall, leftWall, rightWall);

        const ridgeH = getCanopySurfaceY(L / 2) - wallH;
        if (ridgeH > 0.05) {
          const triShape = new THREE.Shape();
          triShape.moveTo(-L / 2, 0);
          triShape.lineTo(0, ridgeH);
          triShape.lineTo(L / 2, 0);
          triShape.closePath();
          const triGeo = new THREE.ShapeGeometry(triShape);
          const leftGable = new THREE.Mesh(triGeo, wallMat);
          leftGable.rotation.y = Math.PI / 2;
          leftGable.position.set(-W / 2, wallH, 0);
          const rightGable = new THREE.Mesh(triGeo, wallMat);
          rightGable.rotation.y = Math.PI / 2;
          rightGable.position.set(W / 2, wallH, 0);
          group.add(leftGable, rightGable);
        }

        const doorW = Math.min(3.5, W * 0.25);
        const doorH = Math.min(3.2, wallH * 0.85);
        const doorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, doorH, 0.12),
          new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.4 })
        );
        doorMesh.position.set(W / 2 - doorW * 0.8, doorH / 2, L / 2 + 0.02);
        group.add(doorMesh);
      } else if (productType === 'sport_court') {
        // =====================================================================
        // ③ 風雨球場：嚴格依據上傳之《風雨球場設計模板》(澎湖嵵裡國小 156.75kWp) 建模
        // 包含：外圍球場地坪、縱向 800×700 連續基礎地梁、標準籃球場線 (中圈/禁區/三分線/邊線)、2座籃球架
        // =====================================================================
        const outerApron = buildExtrudedSlab(0.15, 0, 0x15803d, -1.6);
        group.add(outerApron);
        const mainCourt = buildExtrudedSlab(0.18, 0.01, 0x1d4ed8, -0.3);
        group.add(mainCourt);

        // 標準籃球場尺寸比例 (沿長軸排佈球場)
        const alongX = W >= L;
        const cwCourt = alongX ? Math.max(6, W * 0.82) : Math.max(4, W * 0.72);
        const clCourt = alongX ? Math.max(4, L * 0.72) : Math.max(6, L * 0.82);
        const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
        const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
        const courtSurfaceMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 });

        // 球場主藍底與白色邊線框
        const courtBorder = new THREE.Mesh(new THREE.PlaneGeometry(cwCourt + 0.16, clCourt + 0.16), lineMat);
        courtBorder.rotation.x = -Math.PI / 2;
        courtBorder.position.set(0, 0.194, 0);
        const courtInner = new THREE.Mesh(new THREE.PlaneGeometry(cwCourt, clCourt), courtSurfaceMat);
        courtInner.rotation.x = -Math.PI / 2;
        courtInner.position.set(0, 0.196, 0);
        group.add(courtBorder, courtInner);

        // 中場白線與中圈
        const midLine = new THREE.Mesh(
          new THREE.PlaneGeometry(alongX ? 0.08 : cwCourt, alongX ? clCourt : 0.08),
          lineMat
        );
        midLine.rotation.x = -Math.PI / 2;
        midLine.position.set(0, 0.202, 0);
        const cRad = Math.min(cwCourt, clCourt) * 0.115;
        const centerCircle = new THREE.Mesh(new THREE.RingGeometry(cRad, cRad + 0.08, 36), lineMat);
        centerCircle.rotation.x = -Math.PI / 2;
        centerCircle.position.set(0, 0.203, 0);
        const centerFill = new THREE.Mesh(new THREE.CircleGeometry(cRad, 36), redMat);
        centerFill.rotation.x = -Math.PI / 2;
        centerFill.position.set(0, 0.201, 0);
        group.add(midLine, centerCircle, centerFill);

        // 兩端紅色禁區、罰球圈與三分球弧線
        const keyLen = (alongX ? cwCourt : clCourt) * 0.21;
        const keyWid = (alongX ? clCourt : cwCourt) * 0.33;
        const threePtRad = Math.min(cwCourt, clCourt) * 0.38;

        for (const side of [-1, 1]) {
          // 禁區白框 + 紅底
          const kx = alongX ? side * (cwCourt / 2 - keyLen / 2) : 0;
          const kz = alongX ? 0 : side * (clCourt / 2 - keyLen / 2);
          const keyBorder = new THREE.Mesh(
            new THREE.PlaneGeometry(
              (alongX ? keyLen : keyWid) + 0.12,
              (alongX ? keyWid : keyLen) + 0.12
            ),
            lineMat
          );
          keyBorder.rotation.x = -Math.PI / 2;
          keyBorder.position.set(kx, 0.201, kz);

          const keyFill = new THREE.Mesh(
            new THREE.PlaneGeometry(alongX ? keyLen : keyWid, alongX ? keyWid : keyLen),
            redMat
          );
          keyFill.rotation.x = -Math.PI / 2;
          keyFill.position.set(kx, 0.203, kz);

          // 罰球半圓
          const ftX = alongX ? side * (cwCourt / 2 - keyLen) : 0;
          const ftZ = alongX ? 0 : side * (clCourt / 2 - keyLen);
          const ftRing = new THREE.Mesh(new THREE.RingGeometry(keyWid * 0.35, keyWid * 0.35 + 0.07, 28), lineMat);
          ftRing.rotation.x = -Math.PI / 2;
          ftRing.position.set(ftX, 0.204, ftZ);

          // 三分線半圓弧
          const tpX = alongX ? side * (cwCourt / 2 - 1.2) : 0;
          const tpZ = alongX ? 0 : side * (clCourt / 2 - 1.2);
          const startAng = alongX
            ? side === -1
              ? -Math.PI / 2
              : Math.PI / 2
            : side === -1
            ? 0
            : Math.PI;
          const tpArc = new THREE.Mesh(
            new THREE.RingGeometry(threePtRad, threePtRad + 0.07, 36, 1, startAng, Math.PI),
            lineMat
          );
          tpArc.rotation.x = -Math.PI / 2;
          tpArc.position.set(tpX, 0.203, tpZ);

          group.add(keyBorder, keyFill, ftRing, tpArc);
        }

        // 兩端標準籃球架
        const buildHoop = (x: number, z: number, rotY: number) => {
          const hg = new THREE.Group();
          hg.position.set(x, 0.2, z);
          hg.rotation.y = rotY;
          const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.3 });
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.25, 0.24), postMat);
          post.position.set(0, 1.62, 0);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.2), postMat);
          arm.position.set(0, 3.05, 0.55);
          const boardFrame = new THREE.Mesh(
            new THREE.BoxGeometry(1.84, 1.08, 0.04),
            new THREE.MeshStandardMaterial({ color: 0x1e293b })
          );
          boardFrame.position.set(0, 3.05, 1.13);
          const board = new THREE.Mesh(
            new THREE.BoxGeometry(1.76, 1.0, 0.06),
            new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 })
          );
          board.position.set(0, 3.05, 1.15);
          const rim = new THREE.Mesh(
            new THREE.TorusGeometry(0.23, 0.025, 10, 24),
            new THREE.MeshStandardMaterial({ color: 0xea580c })
          );
          rim.rotation.x = Math.PI / 2;
          rim.position.set(0, 2.82, 1.42);
          hg.add(post, arm, boardFrame, board, rim);
          return hg;
        };
        if (alongX) {
          group.add(buildHoop(-cwCourt / 2 - 0.3, 0, Math.PI / 2));
          group.add(buildHoop(cwCourt / 2 + 0.3, 0, -Math.PI / 2));
        } else {
          group.add(buildHoop(0, -clCourt / 2 - 0.3, 0));
          group.add(buildHoop(0, clCourt / 2 + 0.3, Math.PI));
        }
      } else if (productType === 'roof_canopy') {
        const buildingMesh = buildExtrudedSlab(bldgH, 0, 0xd6d3d1, 0);
        group.add(buildingMesh);
        const roofTopMesh = buildExtrudedSlab(0.08, bldgH, 0x94a3b8, 0.25);
        group.add(roofTopMesh);
        const parapetOuter = buildExtrudedSlab(0.9, bldgH, 0xe7e5e4, 0);
        group.add(parapetOuter);
      } else if (productType === 'roof_flush') {
        const wallH = bldgH;
        const factoryBase = buildExtrudedSlab(wallH, 0, 0xcbd5e1, 0);
        group.add(factoryBase);

        const roofSamplesZ = 20;
        const roofStripLen = L / roofSamplesZ;
        const deckMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.35 });
        for (let i = 0; i < roofSamplesZ; i++) {
          const yCenter = (i + 0.5) * roofStripLen;
          const surfY = getCanopySurfaceY(yCenter) - 0.18;
          const tilt = getCanopyTiltSigned(yCenter);
          const stripGeo = new THREE.BoxGeometry(W + 0.4, 0.12, roofStripLen / Math.cos(Math.abs(tilt)) + 0.04);
          const stripMesh = new THREE.Mesh(stripGeo, deckMat);
          stripMesh.position.set(0, surfY, yCenter - L / 2);
          stripMesh.rotation.x = tilt;
          stripMesh.receiveShadow = true;
          stripMesh.castShadow = true;
          group.add(stripMesh);
        }
      } else if (productType === 'ground_mount') {
        const gravelPad = buildExtrudedSlab(0.12, 0, 0x9ca3af, -0.3);
        group.add(gravelPad);
      } else if (productType === 'agri_solar') {
        // =====================================================================
        // ⑤ 農電共生：農業耕作土壟畦溝 + 有機蔬菜/茶樹作物列 + 中央農機通道 + 自動噴灌水管 + 防蟲網溫網室圍網
        // =====================================================================
        const soilBase = buildExtrudedSlab(0.14, 0, 0x78350f, -0.4);
        group.add(soilBase);

        // 中央農機耕作與採收碎石通道
        const aisleMesh = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(2.6, W * 0.14), 0.16, L - 0.6),
          new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.88 })
        );
        aisleMesh.position.set(0, 0.09, 0);
        aisleMesh.receiveShadow = true;
        group.add(aisleMesh);

        // 東西兩側栽培土壟畦溝與綠色經濟作物列 + 懸吊微霧噴灌管線
        const ridgeBedMat = new THREE.MeshStandardMaterial({ color: 0x5c2d0c, roughness: 0.95 });
        const cropLeafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 });
        const cropLightMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.7 });
        const pipeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 });

        const halfAisle = Math.min(1.3, W * 0.07) + 0.6;
        const bedLenX = Math.max(1.5, W / 2 - halfAisle - 0.8);
        const bedPitchZ = 1.65;

        for (const sideX of [-1, 1]) {
          const bedCenterX = sideX * (halfAisle + bedLenX / 2);
          for (let bz = -L / 2 + 1.2; bz <= L / 2 - 1.2; bz += bedPitchZ) {
            const y2d = bz + L / 2;
            if (!isInsideFootprint(bedCenterX + W / 2, y2d)) continue;

            // 土壟畦床
            const bed = new THREE.Mesh(new THREE.BoxGeometry(bedLenX, 0.22, 0.92), ridgeBedMat);
            bed.position.set(bedCenterX, 0.22, bz);
            bed.receiveShadow = true;
            bed.castShadow = true;
            group.add(bed);

            // 作物植株叢
            const cropStepX = 0.95;
            for (let cx = bedCenterX - bedLenX / 2 + 0.45; cx <= bedCenterX + bedLenX / 2 - 0.45; cx += cropStepX) {
              const bush = new THREE.Mesh(
                new THREE.SphereGeometry(0.32, 8, 6),
                Math.abs(Math.round(cx + bz)) % 2 === 0 ? cropLeafMat : cropLightMat
              );
              bush.scale.set(1.1, 0.85, 1.0);
              bush.position.set(cx, 0.46, bz);
              bush.castShadow = true;
              group.add(bush);
            }
          }

          // 懸吊噴灌支管 (高度 2.3m)
          group.add(
            createMemberBetween(
              new THREE.Vector3(bedCenterX, Math.min(2.3, clearH * 0.62), -L / 2 + 0.8),
              new THREE.Vector3(bedCenterX, Math.min(2.3, clearH * 0.62), L / 2 - 0.8),
              0.045,
              0.045,
              pipeMat,
              true
            )
          );
        }

        // 四周半透明農業防蟲網圍網 (高度至簷高)
        const netMat = new THREE.MeshStandardMaterial({
          color: 0xecfccb,
          transparent: true,
          opacity: 0.24,
          roughness: 0.6,
          side: THREE.DoubleSide,
        });
        const netH = clearH;
        const frontNet = new THREE.Mesh(new THREE.PlaneGeometry(W, netH), netMat);
        frontNet.position.set(0, netH / 2, L / 2);
        const backNet = frontNet.clone();
        backNet.position.set(0, netH / 2, -L / 2);
        const leftNet = new THREE.Mesh(new THREE.PlaneGeometry(L, netH), netMat);
        leftNet.rotation.y = Math.PI / 2;
        leftNet.position.set(-W / 2, netH / 2, 0);
        const rightNet = leftNet.clone();
        rightNet.position.set(W / 2, netH / 2, 0);
        group.add(frontNet, backNet, leftNet, rightNet);
      }
    }

    // =========================================================================
    // 2. STEEL STRUCTURE & BIM DETAILS (依據《風雨球場設計模板》Tekla & FreeCAD 完整繪製)
    // =========================================================================
    if (showStructure) {
      if (productType === 'sport_court') {
        // =====================================================================
        // ★ 風雨球場專屬 Tekla 構件級 BIM 3D 模型 (22m 雙柱無中柱大跨距！)
        // =====================================================================
        const steelPrimaryMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          metalness: 0.62,
          roughness: 0.32,
        });
        const steelSecondaryMat = new THREE.MeshStandardMaterial({
          color: 0x475569,
          metalness: 0.55,
          roughness: 0.38,
        });
        const purlinMat = new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          metalness: 0.5,
          roughness: 0.4,
        });
        const fdnMat = new THREE.MeshStandardMaterial({
          color: 0x9ca3af,
          roughness: 0.85,
        });
        const basePlateMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.7,
          roughness: 0.3,
        });
        const safetyPadMat = new THREE.MeshStandardMaterial({
          color: 0xfacc15, // 鮮黃色鋼柱防撞護墊 (14座，高 2.0m)
          roughness: 0.5,
        });
        const braceRodMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.7,
          roughness: 0.25,
        });

        // 柱網設定：沿 X 向 (長邊 31.5m) 設 7 榀框架 (14 支柱)，兩側屋面各懸挑 overhangX
        // 沿 Z 向 (跨距 22m) 僅在兩端落柱 (zFront, zBack)，中央屋脊 (z=0) 絕不落中柱！
        const numFrames = 7; // 軸 A ~ G 共 7 榀 (6 跨)
        const overhangX = Math.min(2.0, W * 0.06);
        const overhangZ = Math.min(1.0, L * 0.045);
        const colStartX = overhangX;
        const colEndX = W - overhangX;
        const colSpanX = (colEndX - colStartX) / (numFrames - 1);

        const y2dBack = overhangZ; // 軸 1 (北/西側柱列)
        const y2dFront = L - overhangZ; // 軸 5 (南/東側柱列)
        const zBack = y2dBack - L / 2;
        const zFront = y2dFront - L / 2;

        // 1.1 縱向連續基礎地梁 (800×700mm, 沿兩側柱列貫通)
        for (const zCol of [zBack, zFront]) {
          const gradeBeam = new THREE.Mesh(
            new THREE.BoxGeometry(colEndX - colStartX + 1.6, 0.32, 0.8),
            fdnMat
          );
          gradeBeam.position.set(0, 0.14, zCol);
          gradeBeam.receiveShadow = true;
          group.add(gradeBeam);
        }

        const frameX3DList: number[] = [];

        // 1.2 建立 7 榀門型剛架：14 支 RH300×300 主鋼柱 (SC1~SC7) + 柱墩 + D1/D2 柱底板錨栓 + 14座防撞護墊 + SG1~SG6 RH400×200 大梁 + H10 斜隅加腋
        for (let ix = 0; ix < numFrames; ix++) {
          const x2d = colStartX + ix * colSpanX;
          const x3d = x2d - W / 2;
          frameX3DList.push(x3d);

          for (const y2dCol of [y2dBack, y2dFront]) {
            const zCol = y2dCol - L / 2;
            const eaveTopY = getCanopySurfaceY(y2dCol) - 0.22;

            // 混凝土柱墩 (600×600)
            const ped = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.62), fdnMat);
            ped.position.set(x3d, 0.19, zCol);
            group.add(ped);

            // 柱底板 D1 (PL20×500×500) + 8-M20 化學錨栓 + D2 加勁板
            const bp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.5), basePlateMat);
            bp.position.set(x3d, 0.4, zCol);
            group.add(bp);

            // 鋼柱防撞護墊 (14 座，高 2.0m 鮮黃色包覆)
            const padMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.9, 0.46), safetyPadMat);
            padMesh.position.set(x3d, 0.42 + 0.95, zCol);
            padMesh.castShadow = true;
            group.add(padMesh);

            // 主鋼柱 SC1~SC7 (RH300×300×10×15 真實 H 型鋼斷面)
            const pBot = new THREE.Vector3(x3d, 0.42, zCol);
            const pTop = new THREE.Vector3(x3d, eaveTopY, zCol);
            const hCol = createHBeamBetween(pBot, pTop, 0.32, 0.3, 0.025, 0.035, steelPrimaryMat);
            group.add(hCol);
          }

          // 橫向雙坡/單坡大梁 SG1~SG6 (RH400×200×8×13) + 兩端柱頭斜隅加腋 Haunch H10
          if (effectiveSlope === 'gable') {
            const pWestEave = new THREE.Vector3(x3d, getCanopySurfaceY(0) - 0.26, -L / 2);
            const pRidge = new THREE.Vector3(x3d, getCanopySurfaceY(L / 2) - 0.26, 0);
            const pEastEave = new THREE.Vector3(x3d, getCanopySurfaceY(L) - 0.26, L / 2);

            group.add(
              createHBeamBetween(pWestEave, pRidge, 0.4, 0.2, 0.022, 0.032, steelPrimaryMat),
              createHBeamBetween(pRidge, pEastEave, 0.4, 0.2, 0.022, 0.032, steelPrimaryMat)
            );

            // 屋脊中央端板螺栓對接板 (PL19×380×682)
            const splicePlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.06), basePlateMat);
            splicePlate.position.set(x3d, getCanopySurfaceY(L / 2) - 0.32, 0);
            group.add(splicePlate);

            // 兩端梁柱斜隅加腋 (Haunch H10，長 2.0m)
            const hLen = Math.min(2.1, L * 0.1);
            const pHaunchB1 = new THREE.Vector3(x3d, getCanopySurfaceY(y2dBack) - 0.58, zBack + 0.12);
            const pHaunchB2 = new THREE.Vector3(x3d, getCanopySurfaceY(y2dBack + hLen) - 0.32, zBack + hLen);
            const pHaunchF1 = new THREE.Vector3(x3d, getCanopySurfaceY(y2dFront) - 0.58, zFront - 0.12);
            const pHaunchF2 = new THREE.Vector3(x3d, getCanopySurfaceY(y2dFront - hLen) - 0.32, zFront - hLen);
            group.add(
              createMemberBetween(pHaunchB1, pHaunchB2, 0.18, 0.22, steelPrimaryMat),
              createMemberBetween(pHaunchF1, pHaunchF2, 0.18, 0.22, steelPrimaryMat)
            );
          } else {
            const pBack = new THREE.Vector3(x3d, getCanopySurfaceY(0) - 0.26, -L / 2);
            const pFront = new THREE.Vector3(x3d, getCanopySurfaceY(L) - 0.26, L / 2);
            group.add(createHBeamBetween(pBack, pFront, 0.4, 0.2, 0.022, 0.032, steelPrimaryMat));
          }
        }

        // 1.3 縱向主繫梁 E1~E4 (軸 1、軸 3 屋脊、軸 5) 與 中間次梁 CP1~CP2 (軸 2、軸 4) + 柱列下層抗風縱梁 CP3~CP4 (+6.0m)
        const xFirst = frameX3DList[0];
        const xLast = frameX3DList[frameX3DList.length - 1];
        const y2dAxes = [
          y2dBack,
          y2dBack + (L / 2 - y2dBack) * 0.5,
          L / 2,
          L / 2 + (y2dFront - L / 2) * 0.5,
          y2dFront,
        ];
        y2dAxes.forEach((yAxis, idx) => {
          const zAxis = yAxis - L / 2;
          const yElev = getCanopySurfaceY(yAxis) - 0.28;
          const isMainTie = idx === 0 || idx === 2 || idx === 4;
          group.add(
            createHBeamBetween(
              new THREE.Vector3(xFirst, yElev, zAxis),
              new THREE.Vector3(xLast, yElev, zAxis),
              isMainTie ? 0.3 : 0.24,
              0.15,
              0.018,
              0.025,
              steelSecondaryMat
            )
          );
        });

        // 柱列下層抗風縱梁 CP3, CP4 (標高約 clearH * 0.82，雙層縱梁抗風)
        const lowerBeamY = Math.max(2.5, clearH * 0.84);
        for (const zCol of [zBack, zFront]) {
          group.add(
            createHBeamBetween(
              new THREE.Vector3(xFirst, lowerBeamY, zCol),
              new THREE.Vector3(xLast, lowerBeamY, zCol),
              0.24,
              0.13,
              0.016,
              0.022,
              steelSecondaryMat
            )
          );
        }

        // 1.4 屋面交叉風拉桿 BK1, BK2 (Ø16 圓鋼，配置於第 1 跨、中央第 3 跨、最末第 6 跨的 4 個坡段區間 = 共 24 支交叉風拉桿)
        const bracedBays = [0, Math.floor((numFrames - 1) / 2), numFrames - 2];
        bracedBays.forEach(bayIdx => {
          if (bayIdx < 0 || bayIdx >= frameX3DList.length - 1) return;
          const xa = frameX3DList[bayIdx];
          const xb = frameX3DList[bayIdx + 1];
          for (let sIdx = 0; sIdx < y2dAxes.length - 1; sIdx++) {
            const ya = y2dAxes[sIdx];
            const yb = y2dAxes[sIdx + 1];
            const za = ya - L / 2;
            const zb = yb - L / 2;
            const elevA = getCanopySurfaceY(ya) - 0.24;
            const elevB = getCanopySurfaceY(yb) - 0.24;

            const p1 = new THREE.Vector3(xa, elevA, za);
            const p2 = new THREE.Vector3(xb, elevB, zb);
            const p3 = new THREE.Vector3(xa, elevB, zb);
            const p4 = new THREE.Vector3(xb, elevA, za);

            group.add(
              createMemberBetween(p1, p2, 0.035, 0.035, braceRodMat, true),
              createMemberBetween(p3, p4, 0.035, 0.035, braceRodMat, true)
            );
          }
        });

        // 1.5 屋面 22 排 C150×50 檁條 (PP1~PP3，貫穿全長 -W/2 ~ +W/2)
        const numPurlins = 22;
        for (let ip = 0; ip < numPurlins; ip++) {
          const y2d = 0.25 + (ip / (numPurlins - 1)) * (L - 0.5);
          // 避開屋脊正中央分界
          const z3d = y2d - L / 2;
          const y3d = getCanopySurfaceY(y2d) - 0.1;
          const purlinMesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, 0.06), purlinMat);
          purlinMesh.position.set(0, y3d, z3d);
          purlinMesh.rotation.x = getCanopyTiltSigned(y2d);
          group.add(purlinMesh);
        }

        // 1.6 +4.5m 懸挑設備平台 (軸 5 / A~B 柱間，向球場內側懸挑 1.5m，含 F1~F5 平台梁 + BR1 雙斜撐 + 花紋鋼板 + 安全護欄)
        const platX1 = frameX3DList[frameX3DList.length - 2];
        const platX2 = frameX3DList[frameX3DList.length - 1];
        const platMidX = (platX1 + platX2) / 2;
        const platSpanX = platX2 - platX1;
        const platY = Math.min(4.5, clearH * 0.65);
        const platDepth = 1.6;
        const zPlatOuter = zFront;
        const zPlatInner = zFront - platDepth;

        // 平台托梁 F1, F2, F5 與縱梁 F3, F4 + 斜撐 BR1 (2支)
        for (const px of [platX1, platMidX, platX2]) {
          group.add(
            createMemberBetween(
              new THREE.Vector3(px, platY, zPlatOuter),
              new THREE.Vector3(px, platY, zPlatInner),
              0.12,
              0.15,
              steelPrimaryMat
            )
          );
        }
        // BR1 雙斜撐 (由柱身 +3.0m 斜撐至平台前端)
        for (const px of [platX1, platX2]) {
          group.add(
            createMemberBetween(
              new THREE.Vector3(px, Math.max(1.8, platY - 1.5), zPlatOuter),
              new THREE.Vector3(px, platY - 0.05, zPlatInner + 0.1),
              0.12,
              0.12,
              steelPrimaryMat
            )
          );
        }
        // 平台花紋鋼板 D21/D22 與四周安全欄杆
        const deckMesh = new THREE.Mesh(
          new THREE.BoxGeometry(platSpanX + 0.2, 0.08, platDepth),
          new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.4 })
        );
        deckMesh.position.set(platMidX, platY + 0.08, (zPlatOuter + zPlatInner) / 2);
        group.add(deckMesh);

        const railMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.4, roughness: 0.4 });
        for (const rh of [0.55, 1.05]) {
          const frontRail = new THREE.Mesh(new THREE.BoxGeometry(platSpanX + 0.2, 0.04, 0.04), railMat);
          frontRail.position.set(platMidX, platY + 0.1 + rh, zPlatInner);
          group.add(frontRail);
        }
        for (const px of [platX1, platMidX, platX2]) {
          const postR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.05), railMat);
          postR.position.set(px, platY + 0.65, zPlatInner);
          group.add(postR);
        }

        // =====================================================================
        // 1.7 ★ 嚴格對齊《結構安裝圖 Page 1、2》：
        //     西南角護籠爬梯 (設於 G 軸南側山牆端 × 軸 1 交角 SC4 柱南側懸挑端，直通 G 軸南端橫向維修走道)
        // =====================================================================
        const ladderYellowMat = new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          metalness: 0.4,
          roughness: 0.3,
        });
        const ladderOrangeMat = new THREE.MeshStandardMaterial({
          color: 0xf97316,
          metalness: 0.45,
          roughness: 0.3,
        });
        const bracketMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.65,
          roughness: 0.3,
        });
        const catwalkFrameMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b, // 醒目工安橘黃色角鐵邊框與踢腳板
          metalness: 0.45,
          roughness: 0.35,
        });
        const catwalkMeshMat = new THREE.MeshStandardMaterial({
          color: 0x64748b, // 鍍鋅菱形擴張網底板
          metalness: 0.65,
          roughness: 0.35,
        });
        const catwalkGridMat = new THREE.MeshBasicMaterial({
          color: 0xe2e8f0, // 菱形網格高光格線
        });

        // 依據所有活性模組座標，精算出西側 G 軸山牆外緣與中央屋脊留空走道的真實無重疊區間
        const activeMods = panelsData.filter(p => p.isActive);
        const minPanelX2D = activeMods.length > 0 ? Math.min(...activeMods.map(p => p.x)) : 1.0;
        const maxPanelX2D = activeMods.length > 0 ? Math.max(...activeMods.map(p => p.x + p.w)) : W - 1.0;
        const minPanelX3D = minPanelX2D - W / 2;
        const maxPanelX3D = maxPanelX2D - W / 2;

        // 西端（對應圖面南端 G 軸山牆懸挑端）橫向維修走道中心 X 座標：完全位於西側屋面邊緣 (-W/2) 與第一排模組 (minPanelX3D) 之間的留空帶！
        const gEndWalkWidth = Math.min(0.68, Math.max(0.42, (minPanelX2D - 0.15) * 0.72));
        const gEndWalkX = -W / 2 + 0.12 + gEndWalkWidth / 2;

        // 護籠爬梯位置：嚴格設於西南角（G 軸山牆端外緣 x = -W/2 - 0.38，對齊軸 1 柱列 y2dBack，面向東側 G 軸山牆橫向維修走道登頂）
        const ladWidth = 0.6;
        const ladX = -W / 2 - 0.38; // 位於 G 軸山牆懸挑端外側
        const ladY2D = y2dBack + 0.35; // 緊鄰軸 1 / G 柱 (SC4) 位置
        const ladZ = ladY2D - L / 2;
        const roofAtLadderY = getCanopySurfaceY(ladY2D);
        const ladLandingY = roofAtLadderY + 0.06; // 與屋面 G 軸橫向走道齊平銜接
        const ladTopHandrailY = ladLandingY + 1.1; // 梯頂鵝頸安全扶手高程

        // (a) 左右兩支主立管 (沿 Z 軸寬度排開，人員面向 +X 攀爬直上 G 軸山牆橫向走道)
        const railL = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, ladTopHandrailY, 12),
          ladderYellowMat
        );
        railL.position.set(ladX, ladTopHandrailY / 2, ladZ - ladWidth / 2);
        railL.castShadow = true;
        const railR = railL.clone();
        railR.position.set(ladX, ladTopHandrailY / 2, ladZ + ladWidth / 2);
        group.add(railL, railR);

        // (b) 加密防滑踏棍 (間距 0.30m)
        for (let ry = 0.3; ry <= ladLandingY; ry += 0.3) {
          const rung = new THREE.Mesh(
            new THREE.CylinderGeometry(0.015, 0.015, ladWidth, 10),
            ladderOrangeMat
          );
          rung.rotation.x = Math.PI / 2;
          rung.position.set(ladX, ry, ladZ);
          group.add(rung);
        }

        // (c) 爬梯與 SC4 (軸 1/G 主鋼柱) 之間的鋼構固定支撐托架
        for (let by = 1.4; by <= roofAtLadderY - 0.2; by += 1.7) {
          for (const dz of [-ladWidth / 2, ladWidth / 2]) {
            group.add(
              createMemberBetween(
                new THREE.Vector3(xFirst, by, zBack),
                new THREE.Vector3(ladX, by, ladZ + dz),
                0.045,
                0.055,
                bracketMat
              )
            );
          }
          const tiePlate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, ladWidth + 0.06), bracketMat);
          tiePlate.position.set(ladX + 0.08, by, ladZ);
          group.add(tiePlate);
        }

        // (d) 立體防墜安全護籠 (自離地 2.2m 起至 ladTopHandrailY - 0.15m，包覆於爬梯外側 -X 方向)
        const cageStartY = 2.2;
        const cageEndY = ladTopHandrailY - 0.15;
        const cageRadius = 0.42;
        const cageCenterX = ladX - 0.34;
        const cageCenterZ = ladZ;

        for (let hy = cageStartY; hy <= cageEndY; hy += 0.6) {
          const hoop = new THREE.Mesh(
            new THREE.TorusGeometry(cageRadius, 0.018, 10, 24, Math.PI * 1.45),
            ladderYellowMat
          );
          hoop.rotation.x = Math.PI / 2;
          hoop.rotation.z = Math.PI * 0.275;
          hoop.position.set(cageCenterX, hy, cageCenterZ);
          hoop.castShadow = true;
          group.add(hoop);

          for (const side of [-1, 1]) {
            const pHoopEnd = new THREE.Vector3(
              cageCenterX + cageRadius * 0.65,
              hy,
              cageCenterZ + side * (cageRadius * 0.75)
            );
            const pRail = new THREE.Vector3(ladX, hy, ladZ + side * (ladWidth / 2));
            group.add(createMemberBetween(pHoopEnd, pRail, 0.022, 0.036, ladderYellowMat));
          }
        }

        // 8 支垂直護籠縱向扁鋼條
        const cageAngles = [-125, -90, -55, -20, 20, 55, 90, 125];
        cageAngles.forEach(deg => {
          const rad = (deg * Math.PI) / 180;
          const vx = cageCenterX - Math.cos(rad) * cageRadius;
          const vz = cageCenterZ + Math.sin(rad) * cageRadius;
          const vBar = new THREE.Mesh(
            new THREE.BoxGeometry(0.022, cageEndY - cageStartY, 0.036),
            ladderOrangeMat
          );
          vBar.position.set(vx, (cageStartY + cageEndY) / 2, vz);
          vBar.castShadow = true;
          group.add(vBar);
        });

        // (e) 爬梯頂部登頂轉接踏台與鵝頸扶手 (直接連通 G 軸南端山牆橫向維修走道起點)
        const landingLenX = Math.abs(gEndWalkX - ladX) + gEndWalkWidth / 2;
        const landingCenterX = (ladX + gEndWalkX) / 2;
        const landingPlatform = new THREE.Mesh(
          new THREE.BoxGeometry(landingLenX, 0.05, ladWidth + 0.16),
          catwalkMeshMat
        );
        landingPlatform.position.set(landingCenterX, ladLandingY, ladZ);
        group.add(landingPlatform);

        for (const side of [-1, 1]) {
          const zRail = ladZ + side * (ladWidth / 2 + 0.04);
          group.add(
            createMemberBetween(
              new THREE.Vector3(ladX, ladTopHandrailY, zRail),
              new THREE.Vector3(gEndWalkX, ladTopHandrailY, zRail),
              0.032,
              0.032,
              ladderYellowMat,
              true
            ),
            createMemberBetween(
              new THREE.Vector3(ladX, ladLandingY + 0.52, zRail),
              new THREE.Vector3(gEndWalkX, ladLandingY + 0.52, zRail),
              0.024,
              0.024,
              ladderOrangeMat,
              true
            ),
            createMemberBetween(
              new THREE.Vector3(gEndWalkX, ladLandingY, zRail),
              new THREE.Vector3(gEndWalkX, ladTopHandrailY, zRail),
              0.03,
              0.03,
              ladderYellowMat,
              true
            )
          );
        }

        // =====================================================================
        // 1.8 ★ 嚴格對齊《結構安裝圖 Page 1》：L 型兩條菱形擴張網維修走道 (60.8m，與模組 0 重疊！)
        //   ① G 軸南端山牆橫向維修走道：位於 G 軸懸挑端邊緣（第 19 排模組外側留空區，絕不壓在模組上），
        //      自西南角護籠爬梯登頂口 (ladY2D) 順坡向上直達中央屋脊 (L/2) 並延伸至軸 5 (y2dFront)。
        //   ② 軸 3 中央屋脊縱向主維修走道：位於東西兩坡模組陣列正中央的留空走道區 (z = 0)，
        //      自 G 軸橫向走道一路貫穿至北端 A 軸。
        // =====================================================================
        // 計算中央屋脊兩側模組的真實留空淨寬，確保屋脊走道完全落在模組間隙內，絕不與模組重疊
        const northHalfMods = activeMods.filter(p => p.y + p.h <= L / 2 + 0.05);
        const southHalfMods = activeMods.filter(p => p.y >= L / 2 - 0.05);
        const gapNorthZ =
          northHalfMods.length > 0
            ? Math.max(...northHalfMods.map(p => p.y + p.h)) - L / 2
            : -0.35;
        const gapSouthZ =
          southHalfMods.length > 0
            ? Math.min(...southHalfMods.map(p => p.y)) - L / 2
            : 0.35;
        const availableRidgeGap = Math.max(0.36, gapSouthZ - gapNorthZ - 0.08);
        const catwalkWidth = Math.min(0.62, availableRidgeGap);
        const ridgeWalkCenterZ = (gapNorthZ + gapSouthZ) / 2;
        const ridgeY = getCanopySurfaceY(L / 2) + 0.06;

        // --- ② 軸 3 中央屋脊縱向主維修走道 (沿 X 軸自 G 軸橫向走道 gEndWalkX 貫穿至東端 maxPanelX3D + 0.3) ---
        const ridgeStartX = gEndWalkX - gEndWalkWidth / 2;
        const ridgeEndX = Math.min(W / 2 - 0.25, maxPanelX3D + 0.35);
        const ridgeWalkLen = Math.max(1, ridgeEndX - ridgeStartX);
        const ridgeWalkCenterX = (ridgeStartX + ridgeEndX) / 2;

        const ridgeDeck = new THREE.Mesh(
          new THREE.BoxGeometry(ridgeWalkLen, 0.035, catwalkWidth),
          catwalkMeshMat
        );
        ridgeDeck.position.set(ridgeWalkCenterX, ridgeY, ridgeWalkCenterZ);
        ridgeDeck.castShadow = true;
        ridgeDeck.receiveShadow = true;
        group.add(ridgeDeck);

        // 屋脊走道雙側橘黃色角鐵邊框與踢腳板
        for (const side of [-1, 1]) {
          const zCurb = ridgeWalkCenterZ + side * (catwalkWidth / 2 + 0.018);
          const curb = new THREE.Mesh(
            new THREE.BoxGeometry(ridgeWalkLen, 0.085, 0.036),
            catwalkFrameMat
          );
          curb.position.set(ridgeWalkCenterX, ridgeY + 0.025, zCurb);
          group.add(curb);
        }

        // 屋脊走道菱形擴張網格肋條與下方中脊支撐鞍座
        const numRidgeCrossBars = Math.max(14, Math.round(ridgeWalkLen / 0.7));
        for (let ic = 0; ic <= numRidgeCrossBars; ic++) {
          const cx = ridgeStartX + (ic / numRidgeCrossBars) * ridgeWalkLen;
          const rib = new THREE.Mesh(
            new THREE.BoxGeometry(0.03, 0.044, catwalkWidth - 0.02),
            catwalkGridMat
          );
          rib.position.set(cx, ridgeY + 0.004, ridgeWalkCenterZ);
          group.add(rib);

          if (ic % 2 === 0) {
            const saddle = new THREE.Mesh(
              new THREE.BoxGeometry(0.07, 0.09, catwalkWidth + 0.08),
              bracketMat
            );
            saddle.position.set(cx, ridgeY - 0.045, ridgeWalkCenterZ);
            group.add(saddle);
          }
        }
        for (const zOff of [-catwalkWidth * 0.26, 0, catwalkWidth * 0.26]) {
          const longRib = new THREE.Mesh(
            new THREE.BoxGeometry(ridgeWalkLen, 0.042, 0.022),
            catwalkGridMat
          );
          longRib.position.set(ridgeWalkCenterX, ridgeY + 0.004, ridgeWalkCenterZ + zOff);
          group.add(longRib);
        }

        // --- ① G 軸南端山牆懸挑邊緣橫向維修走道 (位於模組外側 gEndWalkX，自爬梯口 ladY2D -> 屋脊 L/2 -> 軸 5 y2dFront) ---
        const gSlopeSegments: [number, number][] =
          effectiveSlope === 'gable'
            ? [
                [ladY2D, L / 2],
                [L / 2, y2dFront],
              ]
            : [[ladY2D, y2dFront]];

        gSlopeSegments.forEach(([yStart2D, yEnd2D]) => {
          const zStart = yStart2D - L / 2;
          const zEnd = yEnd2D - L / 2;
          const elevStart = getCanopySurfaceY(yStart2D) + 0.06;
          const elevEnd = getCanopySurfaceY(yEnd2D) + 0.06;

          const pStart = new THREE.Vector3(gEndWalkX, elevStart, zStart);
          const pEnd = new THREE.Vector3(gEndWalkX, elevEnd, zEnd);

          // 兩側橘黃色角鐵邊框
          for (const side of [-1, 1]) {
            const xSide = gEndWalkX + side * (gEndWalkWidth / 2);
            group.add(
              createMemberBetween(
                new THREE.Vector3(xSide, elevStart + 0.02, zStart),
                new THREE.Vector3(xSide, elevEnd + 0.02, zEnd),
                0.04,
                0.085,
                catwalkFrameMat
              )
            );
          }

          // 底部菱形擴張網走道板 + 水平防滑踏階
          group.add(
            createMemberBetween(pStart, pEnd, gEndWalkWidth - 0.03, 0.032, catwalkMeshMat)
          );

          const segHorizLen = Math.abs(yEnd2D - yStart2D);
          const stepCount = Math.max(6, Math.round(segHorizLen / 0.55));
          for (let is = 0; is <= stepCount; is++) {
            const t = is / stepCount;
            const yCurr2D = yStart2D + t * (yEnd2D - yStart2D);
            const zCurr = yCurr2D - L / 2;
            const elevCurr = getCanopySurfaceY(yCurr2D) + 0.08;

            const stepPlank = new THREE.Mesh(
              new THREE.BoxGeometry(gEndWalkWidth - 0.04, 0.03, 0.24),
              catwalkMeshMat
            );
            stepPlank.position.set(gEndWalkX, elevCurr, zCurr);

            const stepNose = new THREE.Mesh(
              new THREE.BoxGeometry(gEndWalkWidth - 0.02, 0.036, 0.035),
              ladderYellowMat
            );
            stepNose.position.set(gEndWalkX, elevCurr + 0.004, zCurr + (yEnd2D > yStart2D ? -0.11 : 0.11));
            group.add(stepPlank, stepNose);
          }
        });

        // =====================================================================
        // ★ 屋面清浪板、30cm白鐵水槽、菱形網維修步道、四周安全母索、鋁軌腳座、逆變器與1F附CT電表箱
        // =====================================================================
        if (showMepAndRoof) {
          // 3.1 半透明 0.6mm 四合一清浪板 + 屋脊中脊板
          const sheetMat = new THREE.MeshStandardMaterial({
            color: 0xcbd5e1,
            metalness: 0.35,
            roughness: 0.4,
            transparent: true,
            opacity: 0.48,
            side: THREE.DoubleSide,
          });
          if (effectiveSlope === 'gable') {
            const halfSlopeLen = (L / 2) / Math.cos(tiltRad);
            const sheetBack = new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, halfSlopeLen), sheetMat);
            sheetBack.position.set(0, getCanopySurfaceY(L * 0.25) - 0.03, -L * 0.25);
            sheetBack.rotation.x = -tiltRad;

            const sheetFront = new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, halfSlopeLen), sheetMat);
            sheetFront.position.set(0, getCanopySurfaceY(L * 0.75) - 0.03, L * 0.25);
            sheetFront.rotation.x = tiltRad;

            const ridgeCap = new THREE.Mesh(
              new THREE.BoxGeometry(W, 0.03, 0.6),
              new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5, roughness: 0.35 })
            );
            ridgeCap.position.set(0, getCanopySurfaceY(L / 2) - 0.01, 0);
            group.add(sheetBack, sheetFront, ridgeCap);
          }

          // 3.2 兩側屋簷 30cm 白鐵排水水槽
          const gutterMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.25 });
          for (const zG of [-L / 2 - 0.15, L / 2 + 0.15]) {
            const gMesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.28), gutterMat);
            gMesh.position.set(0, getCanopySurfaceY(0) - 0.12, zG);
            group.add(gMesh);
          }

          // ===================================================================
          // 3.4 ★ 嚴格對齊《結構安裝圖 Page 9：安全母鎖示意圖 (附件1)》與預算書 (115.8m 全周長)：
          //     屋面四周完整封閉之防墜安全母索圍籬 (轴 1 長邊 + 軸 5 長邊 + 軸 A 北山牆雙坡 + 軸 G 南山牆雙坡)
          //     - 立柱規格：高 1.0m (1米) 角鐵立柱，間距 2.5m (250cm)
          //     - 內側斜撐：每支立柱底部往屋面內側設 50cm 角鐵斜撐 (A-A 側視圖，底部水平角鐵座長 850~950mm)
          //     - 雙層母索：高 50cm 與 100cm 兩道不鏽鋼安全母索圍繞屋面全周長 (僅於西南角爬梯登頂入口留設開口)
          // ===================================================================
          const lifelinePostMat = new THREE.MeshStandardMaterial({
            color: 0xdc2626, // 醒目工安紅角鐵立柱與 50cm 內向斜撐
            metalness: 0.45,
            roughness: 0.35,
          });
          const lifelineCableMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15, // 高可視度黃色/不鏽鋼雙層安全母索鋼索
            metalness: 0.6,
            roughness: 0.25,
          });

          const postH = 1.0; // 圖面標示：1米
          const braceH = 0.5; // 圖面標示：50CM 斜撐
          const braceRun = 0.5;
          const marginX = 0.18;
          const marginY = 0.22;

          // (1) 南北兩長邊屋簷邊緣 (yEdge = marginY [軸 1 側] 與 yEdge = L - marginY [軸 5 側]，全長 W - 2*marginX)
          const postCountX = Math.max(8, Math.round((W - 2 * marginX) / 2.5));
          for (const isFrontEdge of [false, true]) {
            const yEdge = isFrontEdge ? L - marginY : marginY;
            const zEdge = yEdge - L / 2;
            const yBase = getCanopySurfaceY(yEdge);
            const inwardDirZ = isFrontEdge ? -1 : 1; // 斜撐朝向屋面內側 (如圖 Page 9 左下 1、5 軸剖面圖)

            const edgePosts: THREE.Vector3[] = [];
            for (let i = 0; i <= postCountX; i++) {
              const px = -W / 2 + marginX + (i / postCountX) * (W - 2 * marginX);
              edgePosts.push(new THREE.Vector3(px, yBase, zEdge));

              // 1.0m 垂直角鐵立柱
              const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, postH, 0.045), lifelinePostMat);
              post.position.set(px, yBase + postH / 2, zEdge);
              group.add(post);

              // 50cm 內向斜撐 + 850mm 底部水平角鐵固定座 (A-A 側視圖)
              const pBraceTop = new THREE.Vector3(px, yBase + braceH, zEdge);
              const pBraceBot = new THREE.Vector3(
                px,
                getCanopySurfaceY(yEdge + inwardDirZ * braceRun),
                zEdge + inwardDirZ * braceRun
              );
              const pBasePlateEnd = new THREE.Vector3(
                px,
                getCanopySurfaceY(yEdge + inwardDirZ * 0.85),
                zEdge + inwardDirZ * 0.85
              );
              group.add(
                createMemberBetween(pBraceTop, pBraceBot, 0.035, 0.035, lifelinePostMat),
                createMemberBetween(new THREE.Vector3(px, yBase + 0.02, zEdge), pBasePlateEnd, 0.04, 0.03, lifelinePostMat)
              );
            }

            // 穿設 50cm 與 100cm 雙層水平安全母索
            for (let i = 0; i < edgePosts.length - 1; i++) {
              const pA = edgePosts[i];
              const pB = edgePosts[i + 1];
              for (const dh of [0.5, 0.96]) {
                group.add(
                  createMemberBetween(
                    new THREE.Vector3(pA.x, pA.y + dh, pA.z),
                    new THREE.Vector3(pB.x, pB.y + dh, pB.z),
                    0.018,
                    0.018,
                    lifelineCableMat,
                    true
                  )
                );
              }
            }
          }

          // (2) 東西兩端山牆斜坡邊緣 (xEdge = -W/2 + marginX [G 軸南端山牆] 與 xEdge = +W/2 - marginX [A 軸北端山牆])
          const postCountZ = Math.max(6, Math.round((L - 2 * marginY) / 2.5));
          for (const isEastGable of [false, true]) {
            const xEdge = isEastGable ? W / 2 - marginX : -W / 2 + marginX;
            const inwardDirX = isEastGable ? -1 : 1; // 斜撐朝向屋面內側

            const gablePosts: { pos: THREE.Vector3; y2d: number }[] = [];
            for (let j = 0; j <= postCountZ; j++) {
              const y2d = marginY + (j / postCountZ) * (L - 2 * marginY);
              const zPos = y2d - L / 2;
              const yBase = getCanopySurfaceY(y2d);
              gablePosts.push({ pos: new THREE.Vector3(xEdge, yBase, zPos), y2d });

              // 若位於西南角爬梯登頂入口處 (G 軸山牆 & 靠近 ladY2D)，留設人員出入開口不立柱
              if (!isEastGable && Math.abs(y2d - ladY2D) < 0.55) {
                continue;
              }

              // 1.0m 垂直角鐵立柱
              const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, postH, 0.045), lifelinePostMat);
              post.position.set(xEdge, yBase + postH / 2, zPos);
              group.add(post);

              // 50cm 內向斜撐 + 底部角鐵座
              const pBraceTop = new THREE.Vector3(xEdge, yBase + braceH, zPos);
              const pBraceBot = new THREE.Vector3(xEdge + inwardDirX * braceRun, yBase, zPos);
              group.add(
                createMemberBetween(pBraceTop, pBraceBot, 0.035, 0.035, lifelinePostMat)
              );
            }

            // 沿山牆雙坡邊緣穿設 50cm 與 100cm 雙層安全母索 (自動順應雙坡屋脊折角，並避開爬梯登頂入口)
            for (let j = 0; j < gablePosts.length - 1; j++) {
              const ptA = gablePosts[j];
              const ptB = gablePosts[j + 1];
              // 爬梯出入口區段留空供人員進入 G 軸橫向走道
              if (
                !isEastGable &&
                (Math.abs(ptA.y2d - ladY2D) < 0.55 || Math.abs(ptB.y2d - ladY2D) < 0.55)
              ) {
                continue;
              }
              for (const dh of [0.5, 0.96]) {
                group.add(
                  createMemberBetween(
                    new THREE.Vector3(ptA.pos.x, ptA.pos.y + dh, ptA.pos.z),
                    new THREE.Vector3(ptB.pos.x, ptB.pos.y + dh, ptB.pos.z),
                    0.018,
                    0.018,
                    lifelineCableMat,
                    true
                  )
                );
              }
            }
          }

          // 3.5 設備平台上的新望變流器 INV-1 (110kW)、INV-2 (30kW)、DC-1/2、AC-1 盤、#A 屋脊鋁線槽、#C/#D 橘色 RSG 幹線管、1F 3P4W 附 CT 雙門電表箱
          const invBodyMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.3 });
          const panelBoxMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 });
          const conduitMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.4 });

          // INV-1 (110kW) & INV-2 (30kW) on platform
          const inv1 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.68, 0.35), invBodyMat);
          inv1.position.set(platMidX + 0.7, platY + 1.1, zPlatOuter - 0.25);
          const inv2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.54, 0.28), invBodyMat);
          inv2.position.set(platMidX - 0.8, platY + 1.05, zPlatOuter - 0.25);
          // DC-1, DC-2 & AC-1 boxes
          const dc1Box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.78, 0.25), panelBoxMat);
          dc1Box.position.set(platX2 - 0.5, platY + 1.0, zPlatOuter - 0.25);
          const ac1Box = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.98, 0.32), panelBoxMat);
          ac1Box.position.set(platMidX, platY + 0.7, zPlatInner + 0.25);
          group.add(inv1, inv2, dc1Box, ac1Box);

          // #A 屋脊中央 100×100mm DC 主幹鋁線槽
          const trayA = new THREE.Mesh(
            new THREE.BoxGeometry(W - 1.2, 0.1, 0.12),
            new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.3 })
          );
          trayA.position.set(0, getCanopySurfaceY(L / 2) + 0.08, 0.38);
          group.add(trayA);

          // 1F 東北側地面新設 3Φ4W 低壓附 CT 雙門不鏽鋼電表箱 (寬 1350 × 高 2150 × 深 500 mm)
          const meterX = xLast + 2.2;
          const meterZ = zFront - 0.4;
          const meterBox = new THREE.Mesh(
            new THREE.BoxGeometry(1.35, 2.15, 0.5),
            new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.3 })
          );
          meterBox.position.set(meterX, 1.08, meterZ);
          const meterWindow = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 0.3, 0.54),
            new THREE.MeshStandardMaterial({ color: 0xef4444 })
          );
          meterWindow.position.set(meterX - 0.3, 1.55, meterZ);
          group.add(meterBox, meterWindow);

          // #C & #D Ø82mm RSG 橘色金屬管幹線 (由平台 AC-1 沿東側最後一支鋼柱垂直下地再連至 1F 電表箱)
          group.add(
            createMemberBetween(
              new THREE.Vector3(platX2 + 0.18, platY + 0.3, zFront),
              new THREE.Vector3(platX2 + 0.18, 0.1, zFront),
              0.1,
              0.1,
              conduitMat,
              true
            ),
            createMemberBetween(
              new THREE.Vector3(platX2 + 0.18, 0.12, zFront),
              new THREE.Vector3(meterX, 0.12, meterZ),
              0.1,
              0.1,
              conduitMat,
              true
            )
          );
        }
      } else {
        // =====================================================================
        // 其他五大太陽能產品 (①魚電室外、②魚電室內、④屋頂棚架、⑤屋頂平鋪、⑥地面型) 鋼構與支架系統
        // =====================================================================
        const steelColor = productType === 'roof_flush' ? 0x94a3b8 : 0x475569;
        const steelMat = new THREE.MeshStandardMaterial({
          color: steelColor,
          metalness: 0.55,
          roughness: 0.35,
        });
        const pierMat = new THREE.MeshStandardMaterial({
          color: 0xd6d3d1,
          roughness: 0.85,
        });

        if (productType === 'roof_flush') {
          // 單棟自訂尺寸模式亦完整套用《屋頂平鋪型設計模板》標準構造：
          // C75×45 主軌 + 浪板波峰綠色 h 腳座 + 屋脊中脊橘色 L 腳座 + 屋脊菱形網步道 + 11m 兩段轉折爬梯平台 + 四周母索圍籬 + 1F 逆變器與表箱
          const c75Mat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.35 });
          const hFootMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, metalness: 0.6, roughness: 0.3 });
          const lFootMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.6, roughness: 0.25 });
          const walkMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.35 });
          const hdgPlatMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.65, roughness: 0.28 });
          const ladderYelMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.5, roughness: 0.3 });

          const colSpan = Math.max(2.2, W / 12);
          for (let x = 0.9; x <= W - 0.9; x += colSpan) {
            for (const seg of effectiveSlope === 'gable' ? [0.25, 0.75] : [0.5]) {
              const yMid = L * seg;
              if (!isInsideFootprint(x, yMid)) continue;
              const segLen = effectiveSlope === 'gable' ? L * 0.44 : L * 0.9;
              const tilt = getCanopyTiltSigned(yMid);
              const rail = new THREE.Mesh(
                new THREE.BoxGeometry(0.08, 0.06, segLen / Math.cos(Math.abs(tilt))),
                c75Mat
              );
              rail.position.set(x - W / 2, getCanopySurfaceY(yMid) - 0.05, yMid - L / 2);
              rail.rotation.x = tilt;
              group.add(rail);

              const hFoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), hFootMat);
              hFoot.position.set(x - W / 2, getCanopySurfaceY(yMid) - 0.1, yMid - L / 2);
              group.add(hFoot);
            }
            if (effectiveSlope === 'gable') {
              const lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.2), lFootMat);
              lFoot.position.set(x - W / 2, getCanopySurfaceY(L / 2) - 0.08, 0);
              group.add(lFoot);
            }
          }

          // 屋脊中央菱形網維修步道
          const ridgeWalk = new THREE.Mesh(new THREE.BoxGeometry(W - 1.2, 0.05, 0.6), walkMat);
          ridgeWalk.position.set(0, getCanopySurfaceY(L / 2) - 0.02, 0);
          group.add(ridgeWalk);

          // 西端山牆外 +5.825m 轉折休息平台與兩段式護籠爬梯 (當建物高 > 6m 自動設置轉折平台)
          const platElev = Math.min(bldgH * 0.56, 5.825);
          const pxOut = -W / 2 - 1.35;
          const pzMid = -L * 0.22;
          if (bldgH >= 5.5) {
            const pDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 3.6), hdgPlatMat);
            pDeck.position.set(pxOut, platElev, pzMid);
            group.add(
              pDeck,
              createHBeamBetween(new THREE.Vector3(pxOut - 1.1, 0, pzMid - 1.6), new THREE.Vector3(pxOut - 1.1, platElev, pzMid - 1.6), 0.15, 0.15, 0.02, 0.028, hdgPlatMat),
              createHBeamBetween(new THREE.Vector3(pxOut - 1.1, 0, pzMid + 1.6), new THREE.Vector3(pxOut - 1.1, platElev, pzMid + 1.6), 0.15, 0.15, 0.02, 0.028, hdgPlatMat),
              createMemberBetween(new THREE.Vector3(pxOut - 1.25, 0, pzMid - 1.2), new THREE.Vector3(pxOut - 1.25, platElev + 0.9, pzMid - 1.2), 0.18, 0.18, ladderYelMat, true),
              createMemberBetween(new THREE.Vector3(-W / 2 - 0.25, platElev, pzMid + 1.1), new THREE.Vector3(-W / 2 - 0.25, bldgH + 0.9, pzMid + 1.1), 0.18, 0.18, ladderYelMat, true)
            );
          } else {
            group.add(
              createMemberBetween(new THREE.Vector3(-W / 2 - 0.3, 0, pzMid), new THREE.Vector3(-W / 2 - 0.3, bldgH + 0.9, pzMid), 0.18, 0.18, ladderYelMat, true)
            );
          }

          if (showMepAndRoof) {
            // 四周安全母索圍籬 + 1F 設備區逆變器群與 CT 表箱
            const fPostMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.45, roughness: 0.4 });
            const cWireMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 });
            const stepP = 3.6;
            for (let x = -W / 2 + 0.3; x <= W / 2 - 0.3; x += stepP) {
              for (const y2d of [0.25, L - 0.25]) {
                const py = getCanopySurfaceY(y2d) - 0.12;
                const pz = y2d - L / 2;
                group.add(createMemberBetween(new THREE.Vector3(x, py, pz), new THREE.Vector3(x, py + 1.0, pz), 0.045, 0.045, fPostMat));
              }
            }
            for (const y2d of [0.25, L - 0.25]) {
              const py = getCanopySurfaceY(y2d) - 0.12 + 0.92;
              const pz = y2d - L / 2;
              group.add(createMemberBetween(new THREE.Vector3(-W / 2 + 0.3, py, pz), new THREE.Vector3(W / 2 - 0.3, py, pz), 0.02, 0.02, cWireMat, true));
            }
            // 東側外牆 1F 逆變器排與 CT 電表箱
            for (let i = 0; i < 4; i++) {
              const inv = new THREE.Mesh(
                new THREE.BoxGeometry(0.35, 0.7, 0.95),
                new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 })
              );
              inv.position.set(W / 2 + 0.25, 1.6, -3.5 + i * 1.8);
              group.add(inv);
            }
            const ctBox = new THREE.Mesh(
              new THREE.BoxGeometry(0.45, 1.6, 1.0),
              new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.55, roughness: 0.3 })
            );
            ctBox.position.set(W / 2 + 0.28, 1.4, 4.5);
            group.add(ctBox);
          }
        } else if (productType === 'ground_mount' && groundMountStyle === 'rows') {
          const activePanels = panelsData.filter(p => p.isActive);
          const rowsByY = new Map<string, PanelItem2D[]>();
          activePanels.forEach(p => {
            const key = p.y.toFixed(2);
            if (!rowsByY.has(key)) rowsByY.set(key, []);
            rowsByY.get(key)!.push(p);
          });

          const pedAmberMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68 });
          const bpDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });

          rowsByY.forEach((rowPanels, rowKey) => {
            if (rowPanels.length === 0) return;
            const minX = Math.min(...rowPanels.map(p => p.x));
            const maxX = Math.max(...rowPanels.map(p => p.x + p.w));
            const y0 = rowPanels[0].y;
            const ph = rowPanels[0].h;

            const lowH = clearH;
            const highH = clearH + ph * Math.sin(tiltRad);
            const zFront = y0 + ph * 0.82 - L / 2;
            const zBack = y0 + ph * 0.18 - L / 2;

            // 6.0m 標準柱距 (對齊《地面型設計模板》RH150×75 前後雙柱/二次植筋加高柱墩與 1.0×1.0m RC 基礎)
            const postStep = Math.max(3.2, (maxX - minX) / Math.max(1, Math.ceil((maxX - minX) / 5.8)));
            let colIdx = 0;
            for (let px = minX + 0.4; px <= maxX - 0.1; px += postStep) {
              const x3d = px - W / 2;
              const useSecondaryPed = (colIdx + Math.round(Number(rowKey))) % 2 === 0;
              const pedH = useSecondaryPed ? Math.min(0.45, lowH * 0.42) : 0.22;

              // 1.0×1.0m RC 基礎座 + 二次植筋加高柱墩
              const fdnF = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.85), pierMat);
              fdnF.position.set(x3d, 0.11, zFront);
              const pedF = new THREE.Mesh(
                new THREE.BoxGeometry(0.3, pedH, 0.3),
                useSecondaryPed ? pedAmberMat : pierMat
              );
              pedF.position.set(x3d, 0.22 + pedH / 2, zFront);
              const bpF = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.18), bpDarkMat);
              bpF.position.set(x3d, 0.22 + pedH + 0.015, zFront);

              const fdnB = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.85), pierMat);
              fdnB.position.set(x3d, 0.11, zBack);
              const pedB = new THREE.Mesh(
                new THREE.BoxGeometry(0.3, pedH, 0.3),
                useSecondaryPed ? pedAmberMat : pierMat
              );
              pedB.position.set(x3d, 0.22 + pedH / 2, zBack);
              const bpB = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.18), bpDarkMat);
              bpB.position.set(x3d, 0.22 + pedH + 0.015, zBack);

              // RH150×75 前短柱與後長柱 + 斜梁
              const postF = createHBeamBetween(
                new THREE.Vector3(x3d, 0.22 + pedH + 0.03, zFront),
                new THREE.Vector3(x3d, lowH, zFront),
                0.15,
                0.08,
                0.014,
                0.02,
                steelMat
              );
              const postB = createHBeamBetween(
                new THREE.Vector3(x3d, 0.22 + pedH + 0.03, zBack),
                new THREE.Vector3(x3d, highH, zBack),
                0.15,
                0.08,
                0.014,
                0.02,
                steelMat
              );
              const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, ph * 0.98), steelMat);
              rafter.position.set(x3d, (lowH + highH) / 2 - 0.05, y0 + ph / 2 - L / 2);
              rafter.rotation.x = tiltRad;

              group.add(fdnF, pedF, bpF, postF, fdnB, pedB, bpB, postB, rafter);
              colIdx++;
            }

            const rowSpan = maxX - minX;
            const purlin1 = new THREE.Mesh(new THREE.BoxGeometry(rowSpan, 0.065, 0.055), steelMat);
            purlin1.position.set((minX + maxX) / 2 - W / 2, lowH + (highH - lowH) * 0.22, zFront);
            purlin1.rotation.x = tiltRad;
            const purlin2 = new THREE.Mesh(new THREE.BoxGeometry(rowSpan, 0.065, 0.055), steelMat);
            purlin2.position.set((minX + maxX) / 2 - W / 2, lowH + (highH - lowH) * 0.78, zBack);
            purlin2.rotation.x = tiltRad;
            group.add(purlin1, purlin2);
          });

          if (showMepAndRoof) {
            // 自訂尺寸地面型外圍 6 尺鍍鋅菱形網圍籬 + 簡易掛箱逆變器與升壓設備台
            const fPostMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });
            const stepF = 4.0;
            for (let fx = -W / 2; fx <= W / 2; fx += stepF) {
              for (const fz of [-L / 2, L / 2]) {
                group.add(
                  createMemberBetween(
                    new THREE.Vector3(fx, 0, fz),
                    new THREE.Vector3(fx, 1.85, fz),
                    0.05,
                    0.05,
                    fPostMat,
                    true
                  )
                );
              }
            }
            for (const fz of [-L / 2, L / 2]) {
              group.add(
                createMemberBetween(
                  new THREE.Vector3(-W / 2, 1.82, fz),
                  new THREE.Vector3(W / 2, 1.82, fz),
                  0.035,
                  0.035,
                  fPostMat,
                  true
                )
              );
            }
            const eqPad = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.35, 3.2), pierMat);
            eqPad.position.set(W / 2 + 3.4, 0.175, 0);
            const trBox = new THREE.Mesh(
              new THREE.BoxGeometry(1.5, 1.75, 1.4),
              new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.5, roughness: 0.38 })
            );
            trBox.position.set(W / 2 + 2.6, 0.35 + 0.875, 0);
            const mofBox = new THREE.Mesh(
              new THREE.BoxGeometry(1.3, 1.9, 1.4),
              new THREE.MeshStandardMaterial({ color: 0x059669, metalness: 0.45, roughness: 0.35 })
            );
            mofBox.position.set(W / 2 + 4.4, 0.35 + 0.95, 0);
            group.add(eqPad, trBox, mofBox);
          }
        } else {
          // ① 魚電室外、② 魚電室內、④ 屋頂棚架、⑥ 地面型(連續棚架)
          const numColsX = Math.max(2, Math.round(W / 5.5) + 1);
          const numColsZ = Math.max(2, Math.round(L / 6) + 1);
          const colSpacingX = (W - 1.2) / (numColsX - 1);
          const colSpacingZ = (L - 1.2) / (numColsZ - 1);
          const colW = productType === 'fish_outdoor' ? 0.24 : 0.2;
          const pierH = productType === 'fish_outdoor' ? 1.1 : productType === 'roof_canopy' ? 0.65 : 0.45;

          for (let ix = 0; ix < numColsX; ix++) {
            const x2d = 0.6 + ix * colSpacingX;
            const x3d = x2d - W / 2;

            for (let iz = 0; iz < numColsZ; iz++) {
              const isBoundaryZ = iz === 0 || iz === numColsZ - 1;
              if (productType === 'fish_indoor' && !isBoundaryZ) {
                continue;
              }

              const y2d = 0.6 + iz * colSpacingZ;
              if (!isInsideFootprint(x2d, y2d)) continue;

              const topY = getCanopySurfaceY(y2d) - 0.14;
              const colHeight = Math.max(0.5, topY - baseElevation);
              const z3d = y2d - L / 2;

              const pier = new THREE.Mesh(new THREE.BoxGeometry(colW * 2.2, pierH, colW * 2.2), pierMat);
              pier.position.set(x3d, baseElevation + pierH / 2, z3d);
              pier.castShadow = true;
              group.add(pier);

              const hCol = createHBeamBetween(
                new THREE.Vector3(x3d, baseElevation + pierH, z3d),
                new THREE.Vector3(x3d, baseElevation + colHeight, z3d),
                colW,
                colW,
                0.02,
                0.03,
                steelMat
              );
              group.add(hCol);
            }

            if (effectiveSlope === 'gable') {
              const halfL = (L - 0.8) / 2;
              const hyp = halfL / Math.cos(tiltRad);
              const yMidF = L * 0.75;
              if (isInsideFootprint(x2d, yMidF)) {
                const rafF = new THREE.Mesh(new THREE.BoxGeometry(colW * 0.85, 0.24, hyp), steelMat);
                rafF.position.set(x3d, getCanopySurfaceY(yMidF) - 0.14, yMidF - L / 2);
                rafF.rotation.x = tiltRad;
                group.add(rafF);
              }
              const yMidB = L * 0.25;
              if (isInsideFootprint(x2d, yMidB)) {
                const rafB = new THREE.Mesh(new THREE.BoxGeometry(colW * 0.85, 0.24, hyp), steelMat);
                rafB.position.set(x3d, getCanopySurfaceY(yMidB) - 0.14, yMidB - L / 2);
                rafB.rotation.x = -tiltRad;
                group.add(rafB);
              }
            } else {
              const hyp = (L - 0.8) / Math.cos(tiltRad);
              const yMid = L * 0.5;
              if (isInsideFootprint(x2d, yMid)) {
                const raf = new THREE.Mesh(new THREE.BoxGeometry(colW * 0.85, 0.24, hyp), steelMat);
                raf.position.set(x3d, getCanopySurfaceY(yMid) - 0.14, 0);
                raf.rotation.x = tiltRad;
                group.add(raf);
              }
            }
          }

          const purlinCount = Math.max(6, Math.round(L / 1.5));
          for (let ip = 0; ip <= purlinCount; ip++) {
            const y2d = 0.5 + (ip / purlinCount) * (L - 1.0);
            let xStart = 0.4;
            let xEnd = W - 0.4;
            if (siteShape === 'l-shape' && y2d < cl) {
              xEnd = Math.max(xStart, W - cw - 0.4);
            }
            const spanW = xEnd - xStart;
            if (spanW > 0.5 && !(siteShape === 'u-shape' && y2d < cl)) {
              const purlin = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.08, 0.08), steelMat);
              purlin.position.set((xStart + xEnd) / 2 - W / 2, getCanopySurfaceY(y2d) - 0.04, y2d - L / 2);
              purlin.rotation.x = getCanopyTiltSigned(y2d);
              group.add(purlin);
            }
          }
        }
      }
    }

    // =========================================================================
    // 3. SOLAR MODULES (3D 太陽能模組陣列 — 與 2D 排佈完全同步)
    // =========================================================================
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.7,
      roughness: 0.25,
    });
    const cellMat = new THREE.MeshStandardMaterial({
      color: 0x172554,
      metalness: 0.48,
      roughness: 0.18,
      emissive: 0x0f172a,
      emissiveIntensity: 0.15,
    });
    const gridLineMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa });

    panelsData.forEach(panel => {
      if (!panel.isActive) return;

      const centerX2D = panel.x + panel.w / 2;
      const centerY2D = panel.y + panel.h / 2;
      const x3d = centerX2D - W / 2;
      const z3d = centerY2D - L / 2;

      let y3d = getCanopySurfaceY(centerY2D) + 0.05;
      let panelTilt = getCanopyTiltSigned(centerY2D);

      if (productType === 'ground_mount' && groundMountStyle === 'rows') {
        const lowH = clearH;
        const highH = clearH + panel.h * Math.sin(tiltRad);
        y3d = (lowH + highH) / 2 + 0.05;
        panelTilt = tiltRad;
      }

      const pg = new THREE.Group();
      pg.position.set(x3d, y3d, z3d);
      pg.rotation.x = panelTilt;

      const frameGeo = new THREE.BoxGeometry(panel.w, 0.045, panel.h);
      const frameMesh = new THREE.Mesh(frameGeo, frameMat);
      frameMesh.castShadow = true;
      frameMesh.receiveShadow = true;
      pg.add(frameMesh);

      const cellGeo = new THREE.BoxGeometry(Math.max(0.05, panel.w - 0.05), 0.052, Math.max(0.05, panel.h - 0.05));
      const cellMesh = new THREE.Mesh(cellGeo, cellMat);
      pg.add(cellMesh);

      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.056, panel.h - 0.06), gridLineMat);
      bar1.position.x = -panel.w * 0.17;
      const bar2 = bar1.clone();
      bar2.position.x = panel.w * 0.17;
      pg.add(bar1, bar2);

      group.add(pg);
    });
  }, [
    productType,
    W,
    L,
    siteShape,
    cutoutWidth,
    cutoutLength,
    clearH,
    tiltRad,
    slopeType,
    bldgH,
    groundMountStyle,
    panelsData,
    showStructure,
    showMepAndRoof,
    showEnvironment,
    sportCourtSceneMode,
    customGlbUrl,
    roofFlushSceneMode,
    groundMountSceneMode,
    roofCanopySceneMode,
    agriSolarSceneMode,
  ]);

  const handleUploadCustomGlb = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customGlbUrl) {
      URL.revokeObjectURL(customGlbUrl);
    }
    const blobUrl = URL.createObjectURL(file);
    setCustomGlbUrl(blobUrl);
    setCustomGlbName(file.name);
    setSelectedBimInfo('');
    e.target.value = '';
  };

  const clearCustomGlb = () => {
    if (customGlbUrl) {
      URL.revokeObjectURL(customGlbUrl);
    }
    setCustomGlbUrl(null);
    setCustomGlbName('');
    setSelectedBimInfo('');
    onClearExternalGlb?.();
  };

  const setCameraPreset = (
    preset:
      | 'iso'
      | 'front'
      | 'side'
      | 'top'
      | 'ladder'
      | 'sc_platform'
      | 'sc_ridge'
      | 'sc_joints'
      | 'sc_base_joint'
      | 'rf_mep'
      | 'rf_vent'
      | 'rf_cd'
      | 'gm_array'
      | 'gm_canopy'
      | 'gm_substation'
      | 'gm_sw_mof'
      | 'gm_pond'
      | 'hl_zone_a'
      | 'hl_zone_b'
      | 'hl_joint'
      | 'hl_footing'
      | 'rc_wroof'
      | 'rc_penthouse'
      | 'rc_ladders'
      | 'rc_building'
      | 'ag_zone_a'
      | 'ag_zone_b'
      | 'ag_zone_c'
      | 'ag_interior_crops'
      | 'zx_portal_brace'
      | 'zx_col_beam_joint'
      | 'zx_base_footing'
      | 'zx_court_interior'
  ) => {
    if (!cameraRef.current || !controlsRef.current) return;

    if (productType === 'sport_court' && sportCourtSceneMode === 'blender_zhongxiao_glb' && !customGlbUrl) {
      if (preset === 'zx_portal_brace') {
        controlsRef.current.target.set(0, 6.8, -5);
        cameraRef.current.position.set(0, 4.8, 13);
        controlsRef.current.update();
        return;
      }
      if (preset === 'zx_col_beam_joint') {
        controlsRef.current.target.set(9.0, 6.8, 5.0);
        cameraRef.current.position.set(4.5, 6.2, 10.2);
        controlsRef.current.update();
        return;
      }
      if (preset === 'zx_base_footing') {
        controlsRef.current.target.set(9.4, 0.35, 10.0);
        cameraRef.current.position.set(13.2, 2.2, 13.8);
        controlsRef.current.update();
        return;
      }
      if (preset === 'zx_court_interior') {
        controlsRef.current.target.set(0, 3.2, -10);
        cameraRef.current.position.set(-7.5, 2.4, 15.5);
        controlsRef.current.update();
        return;
      }
      controlsRef.current.target.set(0, 4.2, 0);
      if (preset === 'iso') {
        cameraRef.current.position.set(28, 19, 32);
      } else if (preset === 'front') {
        cameraRef.current.position.set(0, 8.5, 40);
      } else if (preset === 'side') {
        cameraRef.current.position.set(36, 9.5, 0);
      } else if (preset === 'top') {
        cameraRef.current.position.set(0, 52, 0.01);
      }
      controlsRef.current.update();
      return;
    }

    if (productType === 'agri_solar' && agriSolarSceneMode === 'blender_neimen_glb' && !customGlbUrl) {
      if (preset === 'ag_zone_a') {
        controlsRef.current.target.set(-36, 3.5, 38);
        cameraRef.current.position.set(-72, 24, 72);
        controlsRef.current.update();
        return;
      }
      if (preset === 'ag_zone_b') {
        controlsRef.current.target.set(-5.5, 3.5, 2.3);
        cameraRef.current.position.set(-46, 26, 42);
        controlsRef.current.update();
        return;
      }
      if (preset === 'ag_zone_c') {
        controlsRef.current.target.set(32.8, 3.5, -30.2);
        cameraRef.current.position.set(76, 28, -2);
        controlsRef.current.update();
        return;
      }
      if (preset === 'ag_interior_crops') {
        controlsRef.current.target.set(-12, 2.2, 18);
        cameraRef.current.position.set(-28, 6.2, 36);
        controlsRef.current.update();
        return;
      }
      controlsRef.current.target.set(0, 3.5, 0);
      if (preset === 'iso') {
        cameraRef.current.position.set(78, 56, 94);
      } else if (preset === 'front') {
        cameraRef.current.position.set(0, 26, 128);
      } else if (preset === 'side') {
        cameraRef.current.position.set(132, 26, 0);
      } else if (preset === 'top') {
        cameraRef.current.position.set(0, 168, 0.01);
      }
      controlsRef.current.update();
      return;
    }

    if (productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb' && !customGlbUrl) {
      if (preset === 'hl_zone_a') {
        controlsRef.current.target.set(-3.8, 3.2, -11.5);
        cameraRef.current.position.set(10.5, 6.8, -5.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'hl_zone_b') {
        controlsRef.current.target.set(-0.5, 3.2, 9.5);
        cameraRef.current.position.set(14.5, 6.8, 17.5);
        controlsRef.current.update();
        return;
      }
      if (preset === 'hl_joint') {
        controlsRef.current.target.set(1.5, 3.55, 19.6);
        cameraRef.current.position.set(4.1, 4.25, 22.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'hl_footing') {
        controlsRef.current.target.set(1.5, -0.15, 19.6);
        cameraRef.current.position.set(4.2, 1.25, 22.2);
        controlsRef.current.update();
        return;
      }
      controlsRef.current.target.set(-1.5, 2.2, 0);
      if (preset === 'iso') {
        cameraRef.current.position.set(28, 16, 30);
      } else if (preset === 'front') {
        cameraRef.current.position.set(-1.5, 6.5, 38);
      } else if (preset === 'side') {
        cameraRef.current.position.set(34, 6.5, 0);
      } else if (preset === 'top') {
        cameraRef.current.position.set(-1.5, 48, 0.01);
      }
      controlsRef.current.update();
      return;
    }

    if (productType === 'sport_court' && sportCourtSceneMode === 'blender_a5_glb' && !customGlbUrl) {
      if (preset === 'sc_joints') {
        // 微距聚焦於屋脊 C-C/D-D 16-M20×80L 端板、3668mm 變斷面斜隅加腋、L105×70 C鋼檁托與風拉桿緊迫器
        controlsRef.current.target.set(0.0, 8.28, -10.75);
        cameraRef.current.position.set(-2.5, 7.25, -7.6);
        controlsRef.current.update();
        return;
      }
      if (preset === 'sc_base_joint') {
        // 微距聚焦於柱底 A-A PL20×500 底板 + 8-M20×170L 雙螺帽錨栓 + H=100 十字加勁肋板
        controlsRef.current.target.set(-11.0, 0.18, 15.75);
        cameraRef.current.position.set(-9.3, 0.98, 14.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'sc_platform') {
        // 特寫聚焦於軸 5 A~B 跨 +4.50m 懸挑 1.5m 設備平台 (F1~F5 + BR1斜撐 + 4道PP4 C150掛架 + 逆變器)
        controlsRef.current.target.set(10.2, 5.2, -13.2);
        cameraRef.current.position.set(1.5, 4.2, -5.5);
        controlsRef.current.update();
        return;
      }
      if (preset === 'sc_ridge') {
        // 球場內部仰視 22m 無中柱 RH400×200 主斜梁、屋脊 3,668mm 斜隅加腋、29排 C150 檁條與 Ø16 交叉風拉桿
        controlsRef.current.target.set(0.0, 7.6, -4.0);
        cameraRef.current.position.set(-4.2, 2.8, 15.5);
        controlsRef.current.update();
        return;
      }
      if (preset === 'ladder') {
        // 西南角 G 軸 × 軸 1 護籠爬梯、G端橫向檢修走道與西側既有 2F 校舍階梯
        controlsRef.current.target.set(-11.5, 6.2, 16.5);
        cameraRef.current.position.set(-24.5, 11.5, 27.5);
        controlsRef.current.update();
        return;
      }
      controlsRef.current.target.set(0, 4.5, 0);
      if (preset === 'iso') {
        cameraRef.current.position.set(32, 22, 36);
      } else if (preset === 'front') {
        cameraRef.current.position.set(0, 8.5, 44);
      } else if (preset === 'side') {
        cameraRef.current.position.set(42, 10.5, 0);
      } else if (preset === 'top') {
        cameraRef.current.position.set(0, 56, 0.01);
      }
      controlsRef.current.update();
      return;
    }

    if (productType === 'roof_canopy' && roofCanopySceneMode === 'master_porsche' && !customGlbUrl) {
      if (preset === 'rc_wroof') {
        // 特寫聚焦於 M 型雙山形 5° 浪板棚架、東翼 SC2 RH250×125 轉向柱與 X7 斜撐、X5 中央天溝與粉紅步道 [P.5~6, P.12]
        controlsRef.current.target.set(16.0, 10.6, -4.0);
        cameraRef.current.position.set(44.0, 17.5, 16.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'rc_penthouse') {
        // 特寫聚焦於西屋突 R1F (+11.4m, 72片) 與東北屋突 R2F (+12.5m, 47片) 之 A-A 6° RH150×75 撐高架 [P.7]
        controlsRef.current.target.set(-8.0, 12.2, -12.0);
        cameraRef.current.position.set(-46.0, 22.5, -28.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'rc_ladders') {
        // 微距聚焦於西北角 SUS304 護籠爬梯A (H=385cm 跨越 Ø55cm 紅色消防水管登 R1F) 與東北護籠B [護籠圖 P.1~8]
        controlsRef.current.target.set(-27.0, 10.0, -17.5);
        cameraRef.current.position.set(-36.5, 14.2, -26.5);
        controlsRef.current.update();
        return;
      }
      if (preset === 'rc_building') {
        // 特寫聚焦於台南保時捷 2F 展間玻璃帷幕、保時捷紅飾帶、東南斜切立面與屋頂棚架全景 [P.10~11]
        controlsRef.current.target.set(4.0, 6.5, 8.0);
        cameraRef.current.position.set(45.0, 15.0, 52.0);
        controlsRef.current.update();
        return;
      }
      controlsRef.current.target.set(0, 9.2, 0);
      if (preset === 'iso') {
        cameraRef.current.position.set(52, 34, 62);
      } else if (preset === 'front') {
        cameraRef.current.position.set(0, 20, 74);
      } else if (preset === 'side') {
        cameraRef.current.position.set(74, 20, 0);
      } else if (preset === 'top') {
        cameraRef.current.position.set(0, 96, 0.01);
      }
      controlsRef.current.update();
      return;
    }

    if (productType === 'ground_mount' && groundMountSceneMode === 'master_houli' && !customGlbUrl) {
      if (preset === 'gm_array') {
        // 特寫聚焦於下邊坡底線擋土崁牆交界：東側 A/B 順坡 8° 單柱排 vs 西側 C/D 朝南 5° 雙柱階梯與 C~H 加高柱墩
        controlsRef.current.target.set(-4.0, 2.6, 18.0);
        cameraRef.current.position.set(-34.0, 14.5, 48.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'gm_canopy') {
        // 特寫聚焦於 B 區東側口袋區 18.0×5.0m 設備掛箱骨架雙坡鋼棚 (16台 PV-125KH-U 逆變器 + 16座DC箱 + 監控箱) [M-37]
        controlsRef.current.target.set(23.3, 5.4, 23.2);
        cameraRef.current.position.set(9.5, 9.8, 36.5);
        controlsRef.current.update();
        return;
      }
      if (preset === 'gm_substation') {
        // 特寫聚焦於 8.95×5.0m 自設變電站 (DS+PT + VCB + 3Φ 2150kVA 變壓器 + AC1 + AC2 + #C1/#C2 300×100鋁線槽) [M-35]
        controlsRef.current.target.set(23.3, 5.2, 8.2);
        cameraRef.current.position.set(11.5, 9.2, 18.5);
        controlsRef.current.update();
        return;
      }
      if (preset === 'gm_sw_mof') {
        // 特寫聚焦於 A 區北口 6.4×5.0m 錶箱站體 (DS + MOF + LBS) 與鄰接 5.0×2.0m 台電配電場所基礎 [M-01, M-36]
        controlsRef.current.target.set(3.0, 2.8, -211.0);
        cameraRef.current.position.set(-10.5, 8.5, -196.5);
        controlsRef.current.update();
        return;
      }
      if (preset === 'gm_pond') {
        // 微距聚焦於 C1/LINE 83 基腳配筋剖視 (#3@20cm雙層鋼筋+馬凳) 與 400×400 C~H 二次植筋加高柱墩 [M-33, P.44~45]
        controlsRef.current.target.set(-33.0, 0.75, -10.0);
        cameraRef.current.position.set(-38.2, 2.65, -5.2);
        controlsRef.current.update();
        return;
      }
      controlsRef.current.target.set(2.0, 3.5, 5.0);
      if (preset === 'iso') {
        cameraRef.current.position.set(-115, 92, 145);
      } else if (preset === 'front') {
        cameraRef.current.position.set(0, 52, 245);
      } else if (preset === 'side') {
        cameraRef.current.position.set(-175, 58, 5);
      } else if (preset === 'top') {
        cameraRef.current.position.set(0, 340, 5.01);
      }
      controlsRef.current.update();
      return;
    }

    if (productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs') {
      if (preset === 'rf_cd') {
        // 特寫聚焦於 C,D 棟東西山牆側視剖面 (對齊用戶提供之 C,D 正確版側視圖：雙坡山形 + 241mm 鋁支架腳座 + 屋脊菱形網步道 + 兩端三角安全母索立柱)
        controlsRef.current.target.set(14.5, 9.8, -36.0);
        cameraRef.current.position.set(-8.5, 11.4, -36.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'ladder') {
        // 特寫聚焦於 B 區 / A 區 11m 高空爬梯與 +5.825m 轉折休息平台 (RH125×125 + SV1 斜撐 + DST1~4 護籠梯)
        controlsRef.current.target.set(-28.3, 6.2, -22.0);
        cameraRef.current.position.set(-42.0, 11.5, -10.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'rf_mep') {
        // 特寫聚焦於 B 棟東側 1F 設備區 (6台逆變器 + 300×100鋁線槽 + AC-1 + KWH CT表箱 + 跨車道埋管溝槽)
        controlsRef.current.target.set(22.5, 3.2, -12.0);
        cameraRef.current.position.set(40.0, 10.5, 4.0);
        controlsRef.current.update();
        return;
      }
      if (preset === 'rf_vent') {
        // 特寫聚焦於 B 棟屋脊 6 顆大型圓形通風球避讓區、橘色 L 型腳座與偏置菱形網步道
        controlsRef.current.target.set(14.0, 11.6, 2.0);
        cameraRef.current.position.set(26.0, 18.5, 16.0);
        controlsRef.current.update();
        return;
      }
      controlsRef.current.target.set(0, 6.5, 0);
      if (preset === 'iso') {
        cameraRef.current.position.set(58, 42, 68);
      } else if (preset === 'front') {
        cameraRef.current.position.set(0, 26, 88);
      } else if (preset === 'side') {
        cameraRef.current.position.set(82, 24, 0);
      } else if (preset === 'top') {
        cameraRef.current.position.set(0, 118, 0.01);
      }
      controlsRef.current.update();
      return;
    }

    const maxDim = Math.max(W, L);
    const targetY = productType === 'roof_canopy' || productType === 'roof_flush' ? bldgH * 0.7 : 3.2;

    if (preset === 'ladder') {
      // 特寫聚焦於西南角安全護籠爬梯、登頂轉接踏台、西端斜坡階梯走道與屋脊主走道交會處
      controlsRef.current.target.set(-W * 0.36, clearH * 0.85, -L * 0.22);
      cameraRef.current.position.set(-W * 0.85, clearH * 1.45, -L * 0.75);
      controlsRef.current.update();
      return;
    }

    controlsRef.current.target.set(0, targetY, 0);

    if (preset === 'iso') {
      cameraRef.current.position.set(maxDim * 1.05, maxDim * 0.75 + targetY, maxDim * 1.15);
    } else if (preset === 'front') {
      cameraRef.current.position.set(0, targetY + maxDim * 0.25, maxDim * 1.35);
    } else if (preset === 'side') {
      cameraRef.current.position.set(maxDim * 1.35, targetY + maxDim * 0.22, 0);
    } else if (preset === 'top') {
      cameraRef.current.position.set(0, maxDim * 1.65 + targetY, 0.01);
    }
    controlsRef.current.update();
  };

  const handleCaptureImage = () => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return;
    rendererRef.current.render(sceneRef.current, cameraRef.current);
    const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `3D案場模擬_${productType}_${W}x${L}m_${totalCapacityKW.toFixed(1)}kWp.png`;
    a.click();
  };

  const activeFullscreen = isFullscreen || cssFullscreenFallback;

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
      setCssFullscreenFallback(false);
      return;
    }
    if (cssFullscreenFallback) {
      setCssFullscreenFallback(false);
      return;
    }
    if (el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        setCssFullscreenFallback(true);
      }
    } else {
      setCssFullscreenFallback(true);
    }
  };

  useEffect(() => {
    if (!cssFullscreenFallback) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCssFullscreenFallback(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cssFullscreenFallback]);

  return (
    <div
      ref={wrapperRef}
      className={
        cssFullscreenFallback
          ? 'fixed inset-0 z-[260] w-screen h-screen bg-slate-900 overflow-hidden flex flex-col'
          : 'relative w-full h-full min-h-[480px] bg-slate-900 rounded-b-xl overflow-hidden flex flex-col'
      }
    >
      {/* Top Floating Toolbar */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/80 backdrop-blur-md text-white px-3 py-1.5 rounded-lg border border-slate-700/80 pointer-events-auto text-xs shadow-lg">
          <span className="text-slate-300 font-semibold mr-1 flex items-center gap-1">
            <Eye size={14} className="text-sky-400" /> 視角：
          </span>
          <button
            type="button"
            onClick={() => setCameraPreset('iso')}
            className="px-2 py-1 rounded hover:bg-slate-700 transition-colors font-medium cursor-pointer"
          >
            3D 透視
          </button>
          <button
            type="button"
            onClick={() => setCameraPreset('front')}
            className="px-2 py-1 rounded hover:bg-slate-700 transition-colors font-medium cursor-pointer"
          >
            南向正視
          </button>
          <button
            type="button"
            onClick={() => setCameraPreset('side')}
            className="px-2 py-1 rounded hover:bg-slate-700 transition-colors font-medium cursor-pointer"
          >
            山牆剖面
          </button>
          <button
            type="button"
            onClick={() => setCameraPreset('top')}
            className="px-2 py-1 rounded hover:bg-slate-700 transition-colors font-medium cursor-pointer"
          >
            俯視平面
          </button>
          {productType === 'sport_court' && (
            <>
              {sportCourtSceneMode === 'blender_a5_glb' && !customGlbUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => setCameraPreset('sc_joints')}
                    className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
                  >
                    🔩 屋脊C-C螺栓&檁托微距
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraPreset('sc_base_joint')}
                    className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
                  >
                    🔩 柱腳8-M20錨栓微距
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraPreset('sc_ridge')}
                    className="px-2.5 py-1 rounded bg-sky-500/95 hover:bg-sky-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
                  >
                    🏗️ 22m大跨距全景仰視
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraPreset('sc_platform')}
                    className="px-2.5 py-1 rounded bg-rose-600/95 hover:bg-rose-500 text-white transition-colors font-extrabold cursor-pointer"
                  >
                    ⚡ +4.5m設備平台&PP4
                  </button>
                </>
              )}
              {sportCourtSceneMode === 'blender_zhongxiao_glb' && !customGlbUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!zxSopActive) {
                        setZxSopActive(true);
                        setZxSopStep(1);
                        setZxSopPlaying(true);
                      } else {
                        setZxSopPlaying(p => !p);
                      }
                    }}
                    className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
                      zxSopActive
                        ? 'bg-rose-500 hover:bg-rose-400 text-white'
                        : 'bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950'
                    }`}
                  >
                    <Film size={13} />
                    {!zxSopActive ? '🎬 施工動畫SOP (8步驟)' : zxSopPlaying ? '⏸ 暫停施工動畫' : '▶ 繼續施工動畫'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraPreset('zx_portal_brace')}
                    className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
                  >
                    🏗️ 18.8m門架&UV-C膝撐
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraPreset('zx_col_beam_joint')}
                    className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
                  >
                    🔩 PL16+8-M20梁柱剛接
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraPreset('zx_base_footing')}
                    className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
                  >
                    🧱 2×2m基腳&加勁肋板
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraPreset('zx_court_interior')}
                    className="px-2.5 py-1 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
                  >
                    🏀 忠孝公園球場視角
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setCameraPreset('ladder')}
                className="px-2.5 py-1 rounded bg-amber-500/90 hover:bg-amber-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🪜 爬梯與2F校舍階梯
              </button>
            </>
          )}
          {productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs' && (
            <>
              <button
                type="button"
                onClick={() => setCameraPreset('rf_cd')}
                className="px-2.5 py-1 rounded bg-emerald-500/95 hover:bg-emerald-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🏠 C,D棟屋頂側視特寫
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('ladder')}
                className="px-2.5 py-1 rounded bg-amber-500/90 hover:bg-amber-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🪜 11m轉折爬梯平台
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('rf_vent')}
                className="px-2.5 py-1 rounded bg-orange-500/90 hover:bg-orange-400 text-white transition-colors font-extrabold cursor-pointer"
              >
                🔍 屋脊L腳座&通風球避讓
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('rf_mep')}
                className="px-2.5 py-1 rounded bg-rose-600/90 hover:bg-rose-500 text-white transition-colors font-extrabold cursor-pointer"
              >
                ⚡ 6台逆變器&跨棟埋管
              </button>
            </>
          )}
          {productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb' && !customGlbUrl && (
            <>
              <button
                type="button"
                onClick={() => setCameraPreset('hl_zone_a')}
                className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🚗 停車棚A (3.6m跨·26片)
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('hl_zone_b')}
                className="px-2.5 py-1 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🚙 停車棚B (4.0m跨·34片)
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('hl_joint')}
                className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🔩 柱頂PL8&C150下鎖片微距
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('hl_footing')}
                className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🧱 1000×1000基腳&4-M16錨栓
              </button>
            </>
          )}
          {productType === 'ground_mount' && groundMountSceneMode === 'master_houli' && !customGlbUrl && (
            <>
              <button
                type="button"
                onClick={() => setCameraPreset('gm_array')}
                className="px-2.5 py-1 rounded bg-amber-500/95 hover:bg-amber-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                ⛰️ 陡坡8°&緩坡5°交界
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('gm_pond')}
                className="px-2.5 py-1 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🧱 C1/83配筋剖視&C~H加柱
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('gm_canopy')}
                className="px-2.5 py-1 rounded bg-blue-500/95 hover:bg-blue-400 text-white transition-colors font-extrabold cursor-pointer"
              >
                🏠 18×5m掛箱鋼棚(16逆變器)
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('gm_substation')}
                className="px-2.5 py-1 rounded bg-rose-600/95 hover:bg-rose-500 text-white transition-colors font-extrabold cursor-pointer"
              >
                ⚡ 2150kVA自設變電站
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('gm_sw_mof')}
                className="px-2.5 py-1 rounded bg-emerald-500/95 hover:bg-emerald-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🔌 北口錶箱站體(MOF)
              </button>
            </>
          )}
          {productType === 'roof_canopy' && roofCanopySceneMode === 'master_porsche' && (
            <>
              <button
                type="button"
                onClick={() => setCameraPreset('rc_wroof')}
                className="px-2.5 py-1 rounded bg-sky-500/95 hover:bg-sky-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🏗️ W型雙山形5°棚架
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('rc_penthouse')}
                className="px-2.5 py-1 rounded bg-indigo-500/95 hover:bg-indigo-400 text-white transition-colors font-extrabold cursor-pointer"
              >
                🏢 R1F/R2F雙屋突6°架
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('rc_ladders')}
                className="px-2.5 py-1 rounded bg-rose-600/95 hover:bg-rose-500 text-white transition-colors font-extrabold cursor-pointer"
              >
                🪜 護籠A/B爬梯&紅消防管
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('rc_building')}
                className="px-2.5 py-1 rounded bg-amber-500/95 hover:bg-amber-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🏎️ 保時捷展間&斜切立面
              </button>
            </>
          )}
          {productType === 'agri_solar' && agriSolarSceneMode === 'blender_neimen_glb' && !customGlbUrl && (
            <>
              <button
                type="button"
                onClick={() => setCameraPreset('ag_zone_a')}
                className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🌿 A區西南棟(110片)
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('ag_zone_b')}
                className="px-2.5 py-1 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🏡 B區中棟(256片)
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('ag_zone_c')}
                className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                ☀️ C區東北棟(308片)
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset('ag_interior_crops')}
                className="px-2.5 py-1 rounded bg-lime-400 hover:bg-lime-300 text-slate-950 transition-colors font-extrabold cursor-pointer"
              >
                🌱 室內種植床&柱腳接合
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setCameraPreset('iso')}
            title="重置視角"
            className="p-1 rounded hover:bg-slate-700 text-slate-300 hover:text-white transition-colors ml-1 cursor-pointer"
          >
            <RotateCcw size={14} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/80 backdrop-blur-md text-white px-3 py-1.5 rounded-lg border border-slate-700/80 pointer-events-auto text-xs shadow-lg">
          <input
            ref={glbInputRef}
            type="file"
            accept=".glb,.gltf"
            className="hidden"
            onChange={handleUploadCustomGlb}
          />
          {customGlbUrl ? (
            <button
              type="button"
              onClick={clearCustomGlb}
              className="px-2.5 py-1 rounded flex items-center gap-1 bg-rose-600 hover:bg-rose-500 text-white transition-colors font-extrabold cursor-pointer"
              title="關閉自訂 .glb 預覽，返回系統模型"
            >
              ✕ 關閉自訂GLB ({customGlbName})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => glbInputRef.current?.click()}
              className="px-2.5 py-1 rounded flex items-center gap-1 bg-violet-600 hover:bg-violet-500 text-white transition-colors font-bold cursor-pointer"
              title="從電腦選擇任意 Blender 匯出之 .glb 模型即時預覽"
            >
              <Upload size={13} /> 載入Blender(.glb)
            </button>
          )}
          {productType === 'sport_court' && !customGlbUrl && (
            <>
              <button
                type="button"
                onClick={() =>
                  setSportCourtSceneMode(m => (m === 'blender_a5_glb' ? 'custom_single' : 'blender_a5_glb'))
                }
                className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
                  sportCourtSceneMode === 'blender_a5_glb'
                    ? 'bg-orange-400 text-slate-950'
                    : 'bg-slate-700 text-orange-300 hover:bg-slate-600'
                }`}
                title="切換 Blender 5.3 依《A-5 嵵裡國小簽證圖》1:1 建模之 .glb 真實模型 或 參數化動態模擬"
              >
                <Box size={13} />
                {sportCourtSceneMode === 'blender_a5_glb'
                  ? '🎯 嵵裡國小Blender 1:1 (285片)'
                  : '📦 嵵裡國小Blender'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSportCourtSceneMode(m => (m === 'blender_zhongxiao_glb' ? 'custom_single' : 'blender_zhongxiao_glb'))
                }
                className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
                  sportCourtSceneMode === 'blender_zhongxiao_glb'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-slate-700 text-emerald-300 hover:bg-slate-600'
                }`}
                title="切換 Blender 5.3 依《永康忠孝公園結構計算書》1:1 建模之 .glb 真實模型"
              >
                <Box size={13} />
                {sportCourtSceneMode === 'blender_zhongxiao_glb'
                  ? '🎯 永康忠孝公園Blender 1:1 (255片)'
                  : '🏀 永康忠孝公園Blender'}
              </button>
            </>
          )}
          {productType === 'roof_flush' && (
            <button
              type="button"
              onClick={() =>
                setRoofFlushSceneMode(m => (m === 'master_4bldgs' ? 'custom_single' : 'master_4bldgs'))
              }
              className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
                roofFlushSceneMode === 'master_4bldgs'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-700 text-amber-300 hover:bg-slate-600'
              }`}
              title="切換新市三廠四棟母版全景演示 或 左側自訂尺寸單棟模擬"
            >
              {roofFlushSceneMode === 'master_4bldgs'
                ? '🏭 新市四棟母版全景 (842片)'
                : '📐 切換回四棟母版全景'}
            </button>
          )}
          {productType === 'ground_mount' && !customGlbUrl && (
            <>
              <button
                type="button"
                onClick={() =>
                  setGroundMountSceneMode(m =>
                    m === 'blender_houliao_glb' ? 'master_houli' : 'blender_houliao_glb'
                  )
                }
                className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
                  groundMountSceneMode === 'blender_houliao_glb'
                    ? 'bg-orange-400 text-slate-950'
                    : 'bg-slate-700 text-orange-300 hover:bg-slate-600'
                }`}
                title="切換澎湖後寮國小停車場 33.00kWp (60片) Blender 5.3 簽證圖 1:1 模型"
              >
                <Box size={13} />
                {groundMountSceneMode === 'blender_houliao_glb'
                  ? '🎯 後寮國小Blender 1:1模型 (60片)'
                  : '📦 切換後寮國小Blender模型 (60片)'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setGroundMountSceneMode(m => (m === 'master_houli' ? 'custom_single' : 'master_houli'))
                }
                className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
                  groundMountSceneMode === 'master_houli'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-slate-700 text-emerald-300 hover:bg-slate-600'
                }`}
                title="切換台中后里牛稠坑 2,015.475kWp (5,235片/468柱) Blender 5.3 簽證圖 1:1 模型 或 參數化單區模擬"
              >
                <Box size={13} />
                {groundMountSceneMode === 'master_houli'
                  ? '🎯 后里牛稠坑Blender 1:1母版 (5,235片)'
                  : '⛰️ 切換后里牛稠坑Blender母版'}
              </button>
            </>
          )}
          {productType === 'roof_canopy' && !customGlbUrl && (
            <button
              type="button"
              onClick={() =>
                setRoofCanopySceneMode(m => (m === 'master_porsche' ? 'custom_single' : 'master_porsche'))
              }
              className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
                roofCanopySceneMode === 'master_porsche'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-700 text-sky-300 hover:bg-slate-600'
              }`}
              title="切換台南保時捷中心 406.35kWp (945片) Blender 5.3 簽證圖 1:1 模型 或 參數化模擬"
            >
              <Box size={13} />
              {roofCanopySceneMode === 'master_porsche'
                ? '🎯 台南保時捷Blender 1:1母版 (945片)'
                : '🏎️ 切換保時捷Blender母版'}
            </button>
          )}
          {productType === 'agri_solar' && !customGlbUrl && (
            <button
              type="button"
              onClick={() =>
                setAgriSolarSceneMode(m => (m === 'blender_neimen_glb' ? 'custom_single' : 'blender_neimen_glb'))
              }
              className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
                agriSolarSceneMode === 'blender_neimen_glb'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-slate-700 text-emerald-300 hover:bg-slate-600'
              }`}
              title="切換高雄內門永吉段農棚 434.00kWp (700片/4,896m²) Blender 5.3 簽證圖 1:1 模型 或 參數化模擬"
            >
              <Box size={13} />
              {agriSolarSceneMode === 'blender_neimen_glb'
                ? '🎯 內門永吉農棚Blender 1:1母版 (700片)'
                : '🌿 切換內門農棚Blender母版'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowStructure(v => !v)}
            className={`px-2 py-1 rounded flex items-center gap-1 transition-colors font-medium cursor-pointer ${
              showStructure ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Layers size={13} />{' '}
            {productType === 'roof_flush'
              ? 'C75支架/轉折平台/爬梯'
              : productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb'
              ? '18柱RH200×100/6排C150/PL8&PL15接合'
              : productType === 'ground_mount'
              ? '468柱RC基礎/二次加高柱墩/RH150鋼構'
              : productType === 'roof_canopy'
              ? 'SC1/SC2柱網(RH200/250)/雙屋突RH150'
              : productType === 'agri_solar' && agriSolarSceneMode === 'blender_neimen_glb'
              ? '182柱RH200×100/C150檁胴/PL15錨栓'
              : 'SC/SG主次鋼構&29排C150檁條'}
          </button>
          {(productType === 'sport_court' ||
            productType === 'roof_flush' ||
            productType === 'ground_mount' ||
            productType === 'roof_canopy' ||
            productType === 'agri_solar') && (
            <button
              type="button"
              onClick={() => setShowMepAndRoof(v => !v)}
              className={`px-2 py-1 rounded flex items-center gap-1 transition-colors font-medium cursor-pointer ${
                showMepAndRoof ? 'bg-purple-600 text-white' : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Zap size={13} />{' '}
              {productType === 'roof_flush'
                ? '母索/300×100線槽/跨棟埋管/6逆變器'
                : productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb'
                ? '30kW逆變器/DC&AC配電箱/鍍鋅線槽'
                : productType === 'ground_mount'
                ? '掛箱鋼棚(16逆變器)/升壓站/MOF開關站/跨路線槽'
                : productType === 'roof_canopy'
                ? 'W型浪板/水槽/5粉紅步道/護籠爬梯A&B'
                : productType === 'agri_solar'
                ? '61.4%採光浪板/防蟲圍牆/管理室逆變器'
                : '浪板/+4.5m平台/母索/走道'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowEnvironment(v => !v)}
            className={`px-2 py-1 rounded flex items-center gap-1 transition-colors font-medium cursor-pointer ${
              showEnvironment ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            {productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb'
              ? '停車場車位/P.C.圍牆/18座1000×1000基腳'
              : productType === 'ground_mount'
              ? '山坡地形/468座基腳/擋土崁牆/溢水溝沙袋'
              : productType === 'roof_canopy'
              ? '保時捷2F展間/RFL車道/消防環管/R1F&R2F屋突'
              : productType === 'agri_solar'
              ? '永吉段597/598農地/農路/室內高架種植床'
              : '球場/2F校舍/800×700地梁'}
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate(v => !v)}
            className={`px-2 py-1 rounded flex items-center gap-1 transition-colors font-medium cursor-pointer ${
              autoRotate ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            {autoRotate ? <Pause size={13} /> : <Play size={13} />} 環繞展示
          </button>
          <button
            type="button"
            onClick={handleCaptureImage}
            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1 transition-colors font-medium ml-1 cursor-pointer"
          >
            <Camera size={13} /> 匯出3D截圖
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title={activeFullscreen ? '退出全螢幕 (Esc)' : '全螢幕檢視 3D 模擬'}
            className={`px-2.5 py-1 rounded flex items-center gap-1 transition-colors font-extrabold cursor-pointer ${
              activeFullscreen
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-sky-600 hover:bg-sky-500 text-white'
            }`}
          >
            {activeFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {activeFullscreen ? '退出全螢幕' : '全螢幕'}
          </button>
        </div>
      </div>

      {/* Loading or Clicked BIM Member Badge */}
      {(glbLoading || selectedBimInfo) && (
        <div className="absolute top-16 left-3 z-10 pointer-events-auto flex items-center gap-2 bg-slate-900/90 backdrop-blur-md text-white px-3.5 py-2 rounded-lg border border-amber-400/70 shadow-xl text-xs">
          {glbLoading ? (
            <span className="text-amber-300 font-bold animate-pulse">正在載入 Blender 1:1 BIM 模型 (.glb)...</span>
          ) : (
            <>
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-extrabold">構件資訊</span>
              <span className="font-mono font-bold text-sky-300">{selectedBimInfo}</span>
              <button
                type="button"
                onClick={() => setSelectedBimInfo('')}
                className="ml-1 text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </>
          )}
        </div>
      )}

      {/* 永康忠孝公園 8 階段施工動畫 SOP 控制台 (依施工計畫 V3-1) */}
      {productType === 'sport_court' && sportCourtSceneMode === 'blender_zhongxiao_glb' && !customGlbUrl && zxSopActive && (
        <div className="absolute bottom-14 left-3 right-3 z-20 pointer-events-auto bg-slate-950/92 backdrop-blur-md text-white px-4 py-3 rounded-xl border border-amber-400/60 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-extrabold text-xs">
                施工計畫 V3-1 SOP
              </span>
              <span className="font-bold text-sm text-amber-200">
                {ZHONGXIAO_SOP_STEPS[zxSopStep - 1]?.title}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-mono text-xs border border-slate-700">
                預定工期：{ZHONGXIAO_SOP_STEPS[zxSopStep - 1]?.period}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setZxSopPlaying(false);
                  setZxSopStep(s => Math.max(1, s - 1));
                }}
                disabled={zxSopStep <= 1}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
              >
                <SkipBack size={13} /> 上一步
              </button>
              <button
                type="button"
                onClick={() => {
                  if (zxSopStep >= 8 && !zxSopPlaying) {
                    setZxSopStep(1);
                    setZxSopPlaying(true);
                  } else {
                    setZxSopPlaying(p => !p);
                  }
                }}
                className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center gap-1 cursor-pointer"
              >
                {zxSopPlaying ? <Pause size={13} /> : <Play size={13} />}
                {zxSopPlaying ? '暫停連播' : zxSopStep >= 8 ? '重播全流程' : '自動連播'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setZxSopPlaying(false);
                  setZxSopStep(s => Math.min(8, s + 1));
                }}
                disabled={zxSopStep >= 8}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
              >
                下一步 <SkipForward size={13} />
              </button>
              <button
                type="button"
                onClick={() => setZxSopAutoCam(v => !v)}
                className={`px-2 py-1 rounded font-bold cursor-pointer ${
                  zxSopAutoCam ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
                title="切換步驟時自動將鏡頭聚焦於當前機具與工班作業點"
              >
                🎥 {zxSopAutoCam ? '鏡頭跟隨：開' : '鏡頭跟隨：關'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setZxSopPlaying(false);
                  setZxSopActive(false);
                  setZxSopStep(8);
                }}
                className="px-2.5 py-1 rounded bg-slate-700 hover:bg-rose-600 text-white font-bold ml-1 cursor-pointer"
              >
                ✕ 關閉SOP (回竣工全景)
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-300 mb-2.5">
            品管重點：{ZHONGXIAO_SOP_STEPS[zxSopStep - 1]?.qc}
          </p>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
            {ZHONGXIAO_SOP_STEPS.map(item => {
              const isCurr = zxSopStep === item.step;
              const isDone = zxSopStep > item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => {
                    setZxSopPlaying(false);
                    setZxSopStep(item.step);
                  }}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                    isCurr
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-md scale-[1.02]'
                      : isDone
                      ? 'bg-emerald-900/60 text-emerald-200 border-emerald-700/70 hover:bg-emerald-800/70'
                      : 'bg-slate-800/80 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {item.short}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Floating Info Overlay */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none text-xs">
        <div className="bg-slate-900/75 backdrop-blur-md text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700/70">
          操作提示：滑鼠<strong>左鍵拖曳</strong>旋轉 · <strong>右鍵拖曳</strong>平移 · <strong>滾輪</strong>縮放 · <strong>點擊3D構件</strong>可查看簽證圖規格
          {productType === 'sport_court' && sportCourtSceneMode === 'blender_a5_glb' && !customGlbUrl && (
            <span className="ml-2 text-orange-300 font-bold">
              （Blender 5.3 簽證圖1:1模型：非等距柱網5/5/5.5/5.5/5.5/5m · 左8右7共285片 · 29排C150檁條 · 3668mm屋脊加腋 · 軸5 A~B +4.5m平台）
            </span>
          )}
          {productType === 'sport_court' && sportCourtSceneMode === 'blender_zhongxiao_glb' && !customGlbUrl && (
            <span className="ml-2 text-emerald-300 font-bold">
              （Blender 5.3 施工計畫V3-1模型：7榀門架18.8×30m · SC RH300/SG RH400/UV-C膝撐 · 苔綠760浪板+90cm安全欄杆 · 255片元晶595W · 點擊「🎬 施工動畫SOP」觀看8步驟動畫）
            </span>
          )}
          {productType === 'sport_court' && sportCourtSceneMode === 'custom_single' && !customGlbUrl && (
            <span className="ml-2 text-amber-300 font-bold">
              （參數化動態模擬模式：依左側自訂尺寸即時計算）
            </span>
          )}
          {productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs' && (
            <span className="ml-2 text-amber-300 font-bold">
              （已套用新市三廠母版：A/B/C/D四棟廠房842片+B棟6通風球避讓+2座11m高空+5.825m轉折爬梯平台+跨車道埋管+6台逆變器）
            </span>
          )}
          {productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb' && !customGlbUrl && (
            <span className="ml-2 text-orange-300 font-bold">
              （Blender 5.3 簽證圖1:1模型：停車棚A 3.6m跨×26片 + 停車棚B 4.0m跨×34片 · 西高+3.952m單斜6° · RH200×100鋼構 · 6排C150鎂鋁鋅桁條 · 18座1000×1000×600基腳+4-M16錨栓）
            </span>
          )}
          {productType === 'ground_mount' && groundMountSceneMode === 'master_houli' && !customGlbUrl && (
            <span className="ml-2 text-emerald-300 font-bold">
              （Blender 5.3 簽證圖1:1模型：A/B陡坡8° 324柱[3,640片] + C/D緩坡5° 144柱[1,595片] = 468柱/5,235片 · C~H二次加高柱墩 · 18×5m掛箱鋼棚16逆變器 · 2150kVA變電站 · 北口MOF錶箱站）
            </span>
          )}
          {productType === 'roof_canopy' && roofCanopySceneMode === 'master_porsche' && !customGlbUrl && (
            <span className="ml-2 text-sky-300 font-bold">
              （Blender 5.3 簽證圖1:1模型：M型雙山形5°浪板棚架826片 + R1F西屋突72片/R2F東北屋突47片[6°架] = 945片 · SC1 RH200/SC2 RH250轉向柱&X7斜撐 · 5橫1縱粉紅步道 · SUS304護籠A&B）
            </span>
          )}
          {productType === 'agri_solar' && agriSolarSceneMode === 'blender_neimen_glb' && !customGlbUrl && (
            <span className="ml-2 text-emerald-300 font-bold">
              （Blender 5.3 A1-1 1:1模型：W型雙屋脊三棟 4,896m² · A區5群[110片] + B區8群[256片] + C區7群[308片] = 平面實繪674片/遮蔽率37.2% · 182主柱RH200×100 · C150檁胴&斜撐）
            </span>
          )}
        </div>
        <div className="bg-slate-900/80 backdrop-blur-md text-white px-3.5 py-1.5 rounded-lg border border-slate-700/70 flex items-center gap-3 font-medium">
          {productType === 'sport_court' && sportCourtSceneMode === 'blender_a5_glb' && !customGlbUrl ? (
            <>
              <span>場域：澎湖嵵裡國小 (屋面 36.3m × 24.2m · 柱距 31.5m × 22.0m)</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">同昱 GTEC-550G9B6C：285 片 (左8右7×19列)</span>
              <span className="text-slate-400">|</span>
              <span className="text-orange-400 font-bold">總容量：156.75 kWp</span>
            </>
          ) : productType === 'sport_court' && sportCourtSceneMode === 'blender_zhongxiao_glb' && !customGlbUrl ? (
            <>
              <span>場域：Y26P009017 永康忠孝運動公園 (柱網 18.8m × 30.0m · 苔綠浪板+90cm欄杆)</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">元晶 WST-595NGX72-AB：255 片 (595Wp)</span>
              <span className="text-slate-400">|</span>
              <span className="text-emerald-400 font-bold">總容量：151.725 kWp</span>
            </>
          ) : productType === 'ground_mount' && groundMountSceneMode === 'blender_houliao_glb' && !customGlbUrl ? (
            <>
              <span>場域：澎湖後寮國小停車場 (A棚15.1×3.6m + B棚20.1×4.0m)</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">同昱 GTEC-550G9B6C：60 片 (A棚26+B棚34)</span>
              <span className="text-slate-400">|</span>
              <span className="text-orange-400 font-bold">總容量：33.00 kWp</span>
            </>
          ) : productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs' ? (
            <>
              <span>場域：A/B/C/D 四棟廠房 (54m × 86m)</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">模組：842 片 (590Wp)</span>
              <span className="text-slate-400">|</span>
              <span className="text-amber-400 font-bold">總容量：496.78 kWp (&lt;500kW)</span>
            </>
          ) : productType === 'ground_mount' && groundMountSceneMode === 'master_houli' && !customGlbUrl ? (
            <>
              <span>場域：后里牛稠坑段115-104 (全長380m · 陡坡324座+緩坡144座=468柱)</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">茂迪 XN60CD-385-B：5,235 片 (385Wp)</span>
              <span className="text-slate-400">|</span>
              <span className="text-emerald-400 font-bold">總容量：2,015.475 kWp</span>
            </>
          ) : productType === 'roof_canopy' && roofCanopySceneMode === 'master_porsche' && !customGlbUrl ? (
            <>
              <span>場域：台南保時捷中心 (52.1m × 44.6m · M型雙山形+雙屋突)</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">怡和 ED7G54M-MW-430：945 片 (屋頂826+屋突119)</span>
              <span className="text-slate-400">|</span>
              <span className="text-amber-400 font-bold">總容量：406.35 kWp</span>
            </>
          ) : productType === 'agri_solar' && agriSolarSceneMode === 'blender_neimen_glb' && !customGlbUrl ? (
            <>
              <span>場域：高雄內門永吉段597/598 (三棟連跨溫室 4,896 m² · 高6.2m)</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">晶科 620W：700 片 (遮蔽率 38.6% ≤ 40%)</span>
              <span className="text-slate-400">|</span>
              <span className="text-emerald-400 font-bold">總容量：434.00 kWp</span>
            </>
          ) : (
            <>
              <span>場域：{W}m × {L}m</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">模組：{totalPanels} 片</span>
              <span className="text-slate-400">|</span>
              <span className="text-amber-400 font-bold">總容量：{totalCapacityKW.toFixed(2)} kWp</span>
            </>
          )}
        </div>
      </div>

      {/* Three.js Canvas Mount */}
      <div ref={mountRef} className="w-full flex-1 min-h-[480px] cursor-grab active:cursor-grabbing" />
    </div>
  );
}
