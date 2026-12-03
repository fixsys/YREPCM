import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import axios from 'axios';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import {
  Zap,
  Box,
  Image as ImageIcon,
  X,
  ArrowLeft,
  Sun,
  CheckCircle2,
  FolderOpen,
  Upload,
} from 'lucide-react';
import SolarSite3DView, { type ProductTypeId } from '../components/SolarSite3DView';

export interface SolarProductSpec {
  id: ProductTypeId;
  code: string;
  groupCode: string;
  name: string;
  subtitle: string;
  application: string;
  features: string;
  suitableFor: string;
  defaultDripHeight: number;
  defaultTiltAngle: number;
  defaultSlopeType: 'single' | 'gable';
  defaultBuildingHeight: number;
  defaultGroundStyle: 'rows' | 'canopy';
  badgeColor: string;
}

export interface TopSolarProductGroup {
  groupCode: string;
  name: string;
  subtitle: string;
  application: string;
  suitableFor: string;
  badgeColor: string;
  defaultId: ProductTypeId;
  subTypes?: Array<{
    id: ProductTypeId;
    label: string;
    shortDesc: string;
  }>;
}

export interface ProductTemplatePreset {
  id: string;
  productType: ProductTypeId;
  label: string;
  badge: string;
  siteWidth: number;
  siteLength: number;
  edgeClearance: number;
  dripHeight: number;
  tiltAngle: number;
  slopeType: 'single' | 'gable';
  buildingHeight?: number;
  groundMountStyle?: 'rows' | 'canopy';
  panelWidth: number;
  panelLength: number;
  panelPower: number;
  panelSpacing: number;
  orientation: 'portrait' | 'landscape';
  hWalkwayCount: number;
  hWalkwayWidth: number;
  vWalkwayCount: number;
  vWalkwayWidth: number;
  scene3DPreset?: string;
}

// 全部具體產品細項規格（含第 6 項魚電共生拆分為室外型 6-1 與室內型 6-2）
export const SOLAR_PRODUCTS: SolarProductSpec[] = [
  {
    id: 'sport_court',
    code: '1',
    groupCode: '1',
    name: '風雨球場',
    subtitle: '具頂棚遮蔽、可運動的多功能球場（支援單跨雙坡、雙球場連跨、單斜看台等多套模板）',
    application: '運動設施＋發電',
    features: '22m大跨距無中柱、雙坡山形鋼構、+4.5m設備平台、護籠爬梯與母索步道',
    suitableFor: '校園、社區、公園、企業園區',
    defaultDripHeight: 7.0,
    defaultTiltAngle: 6,
    defaultSlopeType: 'gable',
    defaultBuildingHeight: 0,
    defaultGroundStyle: 'canopy',
    badgeColor: 'from-indigo-600 to-blue-900',
  },
  {
    id: 'ground_mount',
    code: '2',
    groupCode: '2',
    name: '地面型',
    subtitle: '山坡地/平地 RC 基礎單雙柱支架與特高壓/低壓升壓併網',
    application: '大型地面/山坡地光電案場',
    features: 'A/B單柱順坡+C/D雙柱階梯、272座二次植筋加高柱墩、18×5m掛箱鋼棚(16逆變器)、2150kVA升壓站&開關站(MOF)、滯洪池DET1/2雙層溢水牆',
    suitableFor: '山坡地變更、閒置農牧/工業用地、大型特高壓併網案場',
    defaultDripHeight: 0.85,
    defaultTiltAngle: 6,
    defaultSlopeType: 'single',
    defaultBuildingHeight: 0,
    defaultGroundStyle: 'rows',
    badgeColor: 'from-emerald-600 to-green-800',
  },
  {
    id: 'roof_canopy',
    code: '3',
    groupCode: '3',
    name: '屋頂棚架型',
    subtitle: '在 RC 平屋頂上增設高架鋼構棚架（含台南保時捷中心 406.35kWp W型雙山形棚架+雙屋突母版）',
    application: '屋頂空間活化＋發電',
    features: 'SC1 RH200/SC2 RH250大跨距斜撐柱網、5°W型雙山形浪板棚架、6°雙屋突撐高架、SUS304護籠爬梯A/B',
    suitableFor: 'RC 平屋頂、汽車展間、廠房、倉庫、辦公大樓、公有廳舍',
    defaultDripHeight: 2.5,
    defaultTiltAngle: 5,
    defaultSlopeType: 'gable',
    defaultBuildingHeight: 7.8,
    defaultGroundStyle: 'canopy',
    badgeColor: 'from-slate-700 to-slate-900',
  },
  {
    id: 'roof_flush',
    code: '4',
    groupCode: '4',
    name: '屋頂平舖型',
    subtitle: '廠房斜屋頂平鋪模組（支援多棟廠區、轉折爬梯平台、通風球避讓等多套模板）',
    application: '大型鋼構廠房斜屋頂發電',
    features: 'C75平鋪軌+h/L腳座、11m高空+5.825m轉折爬梯平台、跨車道埋管、6台逆變器與300×100線槽',
    suitableFor: '鐵皮浪板廠房、多棟工業廠區、物流倉庫',
    defaultDripHeight: 0.24,
    defaultTiltAngle: 6,
    defaultSlopeType: 'gable',
    defaultBuildingHeight: 10.35,
    defaultGroundStyle: 'canopy',
    badgeColor: 'from-amber-600 to-orange-800',
  },
  {
    id: 'agri_solar',
    code: '5',
    groupCode: '5',
    name: '農電共生',
    subtitle: '結合農業溫網室、菇舍或透光型高架農棚（兼顧作物受光與農業容許遮蔽率）',
    application: '精緻農業耕作＋綠能發電',
    features: '挑高 ≥4.0m 利於農機耕作、透光排佈(遮蔽率≤40%)、結合防蟲網溫室與自動微霧噴灌系統',
    suitableFor: '有機蔬菜溫網室、茶園、香菇栽培寮、花卉育苗場、畜禽舍',
    defaultDripHeight: 4.2,
    defaultTiltAngle: 10,
    defaultSlopeType: 'gable',
    defaultBuildingHeight: 0,
    defaultGroundStyle: 'canopy',
    badgeColor: 'from-lime-600 to-emerald-800',
  },
  {
    id: 'fish_outdoor',
    code: '6-1',
    groupCode: '6',
    name: '魚電共生（室外型）',
    subtitle: '戶外養殖魚塭上方設置高抗風熱浸鍍鋅大跨距棚架',
    application: '戶外養殖漁業＋發電',
    features: '滴水 ≥4.5m 預留清淤怪手與飼料車動線、HDG ≥100μm 高防蝕、符合 ≤40% 遮蔽率規範',
    suitableFor: '戶外魚塭、文蛤池、虱目魚/吳郭魚混養池',
    defaultDripHeight: 4.5,
    defaultTiltAngle: 10,
    defaultSlopeType: 'single',
    defaultBuildingHeight: 0,
    defaultGroundStyle: 'canopy',
    badgeColor: 'from-sky-600 to-blue-800',
  },
  {
    id: 'fish_indoor',
    code: '6-2',
    groupCode: '6',
    name: '魚電共生（室內型）',
    subtitle: '結合室內雙斜山形溫室養殖棚與循環水圓桶養殖設施',
    application: '室內精緻養殖＋發電',
    features: '可控水溫與光照、防寒害強風、結合盛餘耐蝕浪板與採光通風帶',
    suitableFor: '室內白蝦養殖場、石斑育苗場、高值化循環水養殖棚',
    defaultDripHeight: 4.0,
    defaultTiltAngle: 12,
    defaultSlopeType: 'gable',
    defaultBuildingHeight: 0,
    defaultGroundStyle: 'canopy',
    badgeColor: 'from-teal-600 to-cyan-800',
  },
];

// 頂層「六大太陽能系統產品（1~6）」卡片定義（第 6 項魚電共生內建細分「室外型 / 室內型」）
export const TOP_SOLAR_PRODUCT_GROUPS: TopSolarProductGroup[] = [
  {
    groupCode: '1',
    name: '風雨球場',
    subtitle: '多功能運動球場頂棚光電（支援單跨雙坡、雙連跨、單斜看台等多套模板）',
    application: '運動設施＋發電',
    suitableFor: '校園、社區、公園、企業園區',
    badgeColor: 'from-indigo-600 to-blue-900',
    defaultId: 'sport_court',
  },
  {
    groupCode: '2',
    name: '地面型',
    subtitle: '山坡地/平地 RC 基礎單雙柱支架與特高壓/低壓升壓併網',
    application: '大型地面/山坡地光電案場',
    suitableFor: '山坡地變更、閒置農牧/工業用地',
    badgeColor: 'from-emerald-600 to-green-800',
    defaultId: 'ground_mount',
  },
  {
    groupCode: '3',
    name: '屋頂棚架型',
    subtitle: 'RC 平屋頂增設高架鋼構棚架架設模組（免雜照 ≤4.5m / 挑高型）',
    application: '屋頂空間活化＋發電',
    suitableFor: 'RC 平屋頂、廠房、辦公大樓',
    badgeColor: 'from-slate-700 to-slate-900',
    defaultId: 'roof_canopy',
  },
  {
    groupCode: '4',
    name: '屋頂平舖型',
    subtitle: '鋼構廠房斜屋頂平鋪模組（支援四棟廠區、轉折爬梯平台等多套模板）',
    application: '鋼構廠房斜屋頂發電',
    suitableFor: '鐵皮浪板廠房、多棟工業廠區、物流倉',
    badgeColor: 'from-amber-600 to-orange-800',
    defaultId: 'roof_flush',
  },
  {
    groupCode: '5',
    name: '農電共生',
    subtitle: '農業溫網室、菇舍與透光型高架農棚（兼顧作物日照與綠能收益）',
    application: '精緻農業耕作＋發電',
    suitableFor: '有機蔬菜溫網室、茶園、菇舍、育苗場',
    badgeColor: 'from-lime-600 to-emerald-800',
    defaultId: 'agri_solar',
  },
  {
    groupCode: '6',
    name: '魚電共生',
    subtitle: '細分為「室外型（戶外魚塭水車池）」與「室內型（室內溫室養殖棚）」',
    application: '水產養殖＋發電（室外/室內）',
    suitableFor: '戶外魚塭、室內白蝦/育苗循環水養殖場',
    badgeColor: 'from-sky-600 to-teal-800',
    defaultId: 'fish_outdoor',
    subTypes: [
      { id: 'fish_outdoor', label: '室外型', shortDesc: '戶外魚塭棚架' },
      { id: 'fish_indoor', label: '室內型', shortDesc: '室內養殖溫室' },
    ],
  },
];

// 各產品內建多套範例模板預設參數（日後可無限擴充不同型式模板）
export const PRODUCT_TEMPLATE_PRESETS: Record<ProductTypeId, ProductTemplatePreset[]> = {
  sport_court: [
    {
      id: 'tpl_sport_shili',
      productType: 'sport_court',
      label: '模板① 嵵裡國小單座雙坡無中柱 (156.75kWp)',
      badge: '標準母版 ①',
      siteWidth: 35.8,
      siteLength: 23.2,
      edgeClearance: 0.95,
      dripHeight: 7.0,
      tiltAngle: 6,
      slopeType: 'gable',
      panelWidth: 1.34,
      panelLength: 1.72,
      panelPower: 550,
      panelSpacing: 0.04,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 1.0,
      vWalkwayCount: 0,
      vWalkwayWidth: 0.8,
      scene3DPreset: 'sport_shili_156kw',
    },
    {
      id: 'tpl_sport_zhongxiao',
      productType: 'sport_court',
      label: '模板② Y26P009017-永康忠孝公園風雨球場 151.725kWp（Blender 1:1 含8步驟施工SOP動畫）',
      badge: 'Blender SOP ②',
      siteWidth: 21.4,
      siteLength: 33.0,
      edgeClearance: 0.6,
      dripHeight: 7.25,
      tiltAngle: 6.5,
      slopeType: 'gable',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 595,
      panelSpacing: 0.03,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 1.0,
      vWalkwayCount: 0,
      vWalkwayWidth: 0.8,
      scene3DPreset: 'sport_zhongxiao_glb',
    },
    {
      id: 'tpl_sport_single_slope',
      productType: 'sport_court',
      label: '模板③ 單斜懸臂社區球場型 (132kWp)',
      badge: '單斜模板 ③',
      siteWidth: 32.0,
      siteLength: 20.0,
      edgeClearance: 0.8,
      dripHeight: 6.5,
      tiltAngle: 7,
      slopeType: 'single',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 580,
      panelSpacing: 0.03,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 0.9,
      vWalkwayCount: 0,
      vWalkwayWidth: 0.8,
      scene3DPreset: 'sport_single_132kw',
    },
  ],
  ground_mount: [
    {
      id: 'tpl_gm_houli',
      productType: 'ground_mount',
      label: '模板① 后里牛稠坑山坡地單雙柱母版 2,015.475kWp（Blender 1:1 簽證圖模型）',
      badge: 'Blender 1:1 母版 ①',
      siteWidth: 60.0,
      siteLength: 42.0,
      edgeClearance: 1.2,
      dripHeight: 0.85,
      tiltAngle: 6,
      slopeType: 'single',
      groundMountStyle: 'rows',
      panelWidth: 1.038,
      panelLength: 1.755,
      panelPower: 385,
      panelSpacing: 0.025,
      orientation: 'portrait',
      hWalkwayCount: 2,
      hWalkwayWidth: 2.4,
      vWalkwayCount: 1,
      vWalkwayWidth: 1.5,
      scene3DPreset: 'gm_houli_2015kw',
    },
    {
      id: 'tpl_gm_houliao',
      productType: 'ground_mount',
      label: '模板② 澎湖後寮國小停車場 33.00kWp（Blender 1:1 簽證圖模型）',
      badge: 'Blender 1:1 ②',
      siteWidth: 8.5,
      siteLength: 39.0,
      edgeClearance: 0.3,
      dripHeight: 3.5,
      tiltAngle: 6,
      slopeType: 'single',
      groundMountStyle: 'canopy',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 550,
      panelSpacing: 0.02,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 3.5,
      vWalkwayCount: 0,
      vWalkwayWidth: 0.8,
      scene3DPreset: 'gm_houliao_33kw_glb',
    },
    {
      id: 'tpl_gm_flat_499',
      productType: 'ground_mount',
      label: '模板③ 平地前後雙柱低壓併網型 (499kWp級)',
      badge: '平地雙柱 ③',
      siteWidth: 58.0,
      siteLength: 48.0,
      edgeClearance: 1.5,
      dripHeight: 0.9,
      tiltAngle: 12,
      slopeType: 'single',
      groundMountStyle: 'rows',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.03,
      orientation: 'portrait',
      hWalkwayCount: 3,
      hWalkwayWidth: 2.2,
      vWalkwayCount: 1,
      vWalkwayWidth: 1.5,
      scene3DPreset: 'gm_flat_499kw',
    },
  ],
  roof_canopy: [
    {
      id: 'tpl_1796027911657_6947',
      productType: 'roof_canopy',
      label: '模板① 台南保時捷中心 406.35kWp（Blender 1:1 簽證圖模型）',
      badge: 'Blender 1:1 母版 ①',
      siteWidth: 52.1,
      siteLength: 47.1,
      edgeClearance: 0.5,
      dripHeight: 2.5,
      tiltAngle: 5,
      slopeType: 'gable',
      buildingHeight: 7.8,
      panelWidth: 1.134,
      panelLength: 1.722,
      panelPower: 430,
      panelSpacing: 0.02,
      orientation: 'portrait',
      hWalkwayCount: 4,
      hWalkwayWidth: 0.6,
      vWalkwayCount: 1,
      vWalkwayWidth: 0.8,
      scene3DPreset: 'rc_porsche_406kw',
    },
    {
      id: 'tpl_rc_low_45m',
      productType: 'roof_canopy',
      label: '模板② 免雜照 4.5m 以下單斜平屋頂棚架',
      badge: '免雜照模板 ②',
      siteWidth: 32.0,
      siteLength: 20.0,
      edgeClearance: 0.8,
      dripHeight: 2.6,
      tiltAngle: 8,
      slopeType: 'single',
      buildingHeight: 9.0,
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.03,
      orientation: 'portrait',
      hWalkwayCount: 1,
      hWalkwayWidth: 0.8,
      vWalkwayCount: 1,
      vWalkwayWidth: 0.8,
    },
    {
      id: 'tpl_rc_high_9m',
      productType: 'roof_canopy',
      label: '模板③ 挑高 4.5m~9m 機電設備層高架棚',
      badge: '挑高雜照 ③',
      siteWidth: 42.0,
      siteLength: 26.0,
      edgeClearance: 1.0,
      dripHeight: 4.5,
      tiltAngle: 10,
      slopeType: 'single',
      buildingHeight: 12.0,
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.03,
      orientation: 'portrait',
      hWalkwayCount: 1,
      hWalkwayWidth: 1.0,
      vWalkwayCount: 1,
      vWalkwayWidth: 1.0,
    },
  ],
  roof_flush: [
    {
      id: 'tpl_rf_xinshi',
      productType: 'roof_flush',
      label: '模板① 新市三廠四棟廠房母版 (496.78kWp)',
      badge: '四棟母版 ①',
      siteWidth: 68.0,
      siteLength: 19.2,
      edgeClearance: 1.0,
      dripHeight: 0.24,
      tiltAngle: 6,
      slopeType: 'gable',
      buildingHeight: 10.35,
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.03,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 0.8,
      vWalkwayCount: 2,
      vWalkwayWidth: 0.35,
      scene3DPreset: 'rf_xinshi_496kw',
    },
    {
      id: 'tpl_rf_single_factory',
      productType: 'roof_flush',
      label: '模板② 單棟標準雙斜鋼構廠房型 (248kWp)',
      badge: '單棟廠房 ②',
      siteWidth: 48.0,
      siteLength: 28.0,
      edgeClearance: 0.9,
      dripHeight: 0.24,
      tiltAngle: 8,
      slopeType: 'gable',
      buildingHeight: 8.5,
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.03,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 0.8,
      vWalkwayCount: 1,
      vWalkwayWidth: 0.6,
      scene3DPreset: 'rf_single_248kw',
    },
  ],
  agri_solar: [
    {
      id: 'tpl_agri_greenhouse',
      productType: 'agri_solar',
      label: '模板① 高雄內門永吉段農棚 434.00kWp（Blender 1:1 簽證圖模型）',
      badge: 'Blender 1:1 母版 ①',
      siteWidth: 60.0,
      siteLength: 36.0,
      edgeClearance: 1.0,
      dripHeight: 5.0,
      tiltAngle: 11,
      slopeType: 'gable',
      panelWidth: 1.134,
      panelLength: 2.382,
      panelPower: 620,
      panelSpacing: 0.02,
      orientation: 'portrait',
      hWalkwayCount: 2,
      hWalkwayWidth: 1.8,
      vWalkwayCount: 2,
      vWalkwayWidth: 1.8,
      scene3DPreset: 'agri_neimen_434kw_glb',
    },
    {
      id: 'tpl_agri_mushroom',
      productType: 'agri_solar',
      label: '模板② 菇類栽培密閉環控農舍型',
      badge: '環控菇舍 ②',
      siteWidth: 40.0,
      siteLength: 22.0,
      edgeClearance: 0.8,
      dripHeight: 4.0,
      tiltAngle: 12,
      slopeType: 'gable',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.04,
      orientation: 'portrait',
      hWalkwayCount: 1,
      hWalkwayWidth: 1.0,
      vWalkwayCount: 1,
      vWalkwayWidth: 1.2,
    },
  ],
  fish_outdoor: [
    {
      id: 'tpl_fish_out_pond',
      productType: 'fish_outdoor',
      label: '模板① 戶外魚塭大跨距抗風棚架 (≤40%遮蔽)',
      badge: '魚塭棚架 ①',
      siteWidth: 45.0,
      siteLength: 32.0,
      edgeClearance: 1.2,
      dripHeight: 4.5,
      tiltAngle: 10,
      slopeType: 'single',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.45,
      orientation: 'portrait',
      hWalkwayCount: 2,
      hWalkwayWidth: 2.2,
      vWalkwayCount: 1,
      vWalkwayWidth: 1.5,
    },
    {
      id: 'tpl_fish_out_dike',
      productType: 'fish_outdoor',
      label: '模板② 魚塭池岸土堤帶狀架設型',
      badge: '池岸土堤 ②',
      siteWidth: 56.0,
      siteLength: 16.0,
      edgeClearance: 0.8,
      dripHeight: 4.2,
      tiltAngle: 10,
      slopeType: 'single',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.04,
      orientation: 'portrait',
      hWalkwayCount: 0,
      hWalkwayWidth: 1.0,
      vWalkwayCount: 1,
      vWalkwayWidth: 1.2,
    },
  ],
  fish_indoor: [
    {
      id: 'tpl_fish_in_gable',
      productType: 'fish_indoor',
      label: '模板① 雙斜山形室內白蝦/育苗溫室棚',
      badge: '室內溫室 ①',
      siteWidth: 38.0,
      siteLength: 24.0,
      edgeClearance: 0.8,
      dripHeight: 4.0,
      tiltAngle: 12,
      slopeType: 'gable',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.03,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 0.9,
      vWalkwayCount: 1,
      vWalkwayWidth: 0.9,
    },
    {
      id: 'tpl_fish_in_ras',
      productType: 'fish_indoor',
      label: '模板② 大型循環水養殖廠房型 (RAS)',
      badge: '循環水廠 ②',
      siteWidth: 52.0,
      siteLength: 28.0,
      edgeClearance: 1.0,
      dripHeight: 4.8,
      tiltAngle: 8,
      slopeType: 'gable',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.03,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 1.0,
      vWalkwayCount: 2,
      vWalkwayWidth: 0.8,
    },
  ],
};

export default function SolarModuleSim() {
  const { token } = useAuthStore();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // --- 六大產品選擇狀態 (1.風雨球場 ~ 6.魚電共生[室外/室內]) ---
  const initialProduct = (searchParams.get('product') as ProductTypeId) || 'sport_court';
  const [productType, setProductType] = useState<ProductTypeId>(
    SOLAR_PRODUCTS.some(p => p.id === initialProduct) ? initialProduct : 'sport_court'
  );
  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    searchParams.get('template') || PRODUCT_TEMPLATE_PRESETS[initialProduct]?.[0]?.id || 'tpl_sport_shili'
  );
  const [kbTemplates, setKbTemplates] = useState<any[]>([]);
  const [showRefImageModal, setShowRefImageModal] = useState(false);
  const externalGlbInputRef = useRef<HTMLInputElement | null>(null);
  const [externalCustomGlb, setExternalCustomGlb] = useState<{ url: string; name: string } | null>(null);

  const handleExternalGlbUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExternalCustomGlb(prev => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return { url: URL.createObjectURL(file), name: file.name };
    });
    e.target.value = '';
  }, []);

  // --- 場地參數 (公尺) ---
  const [siteWidth, setSiteWidth] = useState(24);
  const [siteLength, setSiteLength] = useState(16);
  const [edgeClearance, setEdgeClearance] = useState(0.5);

  // 場地型態擴充
  const [siteShape, setSiteShape] = useState('rectangle'); // rectangle, l-shape, u-shape, custom
  const [cutoutWidth, setCutoutWidth] = useState(5);
  const [cutoutLength, setCutoutLength] = useState(5);

  // 產品結構與3D參數
  const [dripHeight, setDripHeight] = useState(4.5); // 滴水高度 / 最低離地高度 (公尺)
  const [tiltAngle, setTiltAngle] = useState(10); // 屋面/支架傾角 (度)
  const [slopeType, setSlopeType] = useState<'single' | 'gable'>('single'); // 單斜 / 雙斜山形
  const [buildingHeight, setBuildingHeight] = useState(8.0); // 建物高度 (屋頂型適用)
  const [groundMountStyle, setGroundMountStyle] = useState<'rows' | 'canopy'>('rows'); // 地面型支架模式

  // 自由排佈模式：記錄被使用者手動點擊隱藏的模組 ID 集合
  const [disabledPanelIds, setDisabledPanelIds] = useState<Set<string>>(new Set());

  // 走道配置
  const [vWalkwayCount, setVWalkwayCount] = useState(0);
  const [vWalkwayWidth, setVWalkwayWidth] = useState(1);
  const [hWalkwayCount, setHWalkwayCount] = useState(0);
  const [hWalkwayWidth, setHWalkwayWidth] = useState(1);

  // 模組參數 (公尺)
  const [panelWidth, setPanelWidth] = useState(1.13);
  const [panelLength, setPanelLength] = useState(1.72);
  const [panelPower, setPanelPower] = useState(400);
  const [panelSpacing, setPanelSpacing] = useState(0.02);

  // 配置設定
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');

  const currentProductSpec = useMemo(
    () => SOLAR_PRODUCTS.find(p => p.id === productType) || SOLAR_PRODUCTS[0],
    [productType]
  );

  // 載入知識庫中各產品已建立的多套範例模板清單（讓知識庫新增的模板也能在模擬器顯示）
  useEffect(() => {
    if (!token) return;
    axios
      .get('/api/knowledge-base', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => {
        if (Array.isArray(res.data?.templates)) {
          setKbTemplates(res.data.templates);
        }
      })
      .catch(() => {});
  }, [token]);

  const applyTemplatePreset = useCallback((tpl: ProductTemplatePreset) => {
    setExternalCustomGlb(prev => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    setProductType(tpl.productType);
    setActiveTemplateId(tpl.id);
    setSiteWidth(tpl.siteWidth);
    setSiteLength(tpl.siteLength);
    setEdgeClearance(tpl.edgeClearance);
    setDripHeight(tpl.dripHeight);
    setTiltAngle(tpl.tiltAngle);
    setSlopeType(tpl.slopeType);
    if (tpl.buildingHeight !== undefined && tpl.buildingHeight > 0) {
      setBuildingHeight(tpl.buildingHeight);
    }
    if (tpl.groundMountStyle) {
      setGroundMountStyle(tpl.groundMountStyle);
    }
    setPanelWidth(tpl.panelWidth);
    setPanelLength(tpl.panelLength);
    setPanelPower(tpl.panelPower);
    setPanelSpacing(tpl.panelSpacing);
    setOrientation(tpl.orientation);
    setHWalkwayCount(tpl.hWalkwayCount);
    setHWalkwayWidth(tpl.hWalkwayWidth);
    setVWalkwayCount(tpl.vWalkwayCount);
    setVWalkwayWidth(tpl.vWalkwayWidth);
  }, []);

  // 當切換產品時，自動套用該產品第一套範例母版參數
  const handleSelectProduct = useCallback(
    (prod: SolarProductSpec, preferredTemplateId?: string) => {
      const presets = PRODUCT_TEMPLATE_PRESETS[prod.id] || [];
      const targetPreset =
        (preferredTemplateId && presets.find(t => t.id === preferredTemplateId)) || presets[0];
      if (targetPreset) {
        applyTemplatePreset(targetPreset);
        if (preferredTemplateId) {
          setActiveTemplateId(preferredTemplateId);
        }
        return;
      }
      setProductType(prod.id);
      setDripHeight(prod.defaultDripHeight);
      setTiltAngle(prod.defaultTiltAngle);
      setSlopeType(prod.defaultSlopeType);
      if (prod.defaultBuildingHeight > 0) {
        setBuildingHeight(prod.defaultBuildingHeight);
      }
      setGroundMountStyle(prod.defaultGroundStyle);
    },
    [applyTemplatePreset]
  );

  useEffect(() => {
    const paramProd = (searchParams.get('product') as ProductTypeId) || 'sport_court';
    const paramTpl = searchParams.get('template') || undefined;
    const found = SOLAR_PRODUCTS.find(p => p.id === paramProd) || SOLAR_PRODUCTS[0];
    if (found) {
      handleSelectProduct(found, paramTpl);
    }
  }, [searchParams, handleSelectProduct]);

  // 合併內建範例模板與知識庫自訂新增之模板套組
  const availableTemplatesForCurrentProduct = useMemo(() => {
    const builtIns = PRODUCT_TEMPLATE_PRESETS[productType] || [];
    const builtInIds = new Set(builtIns.map(b => b.id));
    const extraKbTpls: ProductTemplatePreset[] = kbTemplates
      .filter(kt => kt.categoryId === productType && !builtInIds.has(kt.id))
      .map((kt, idx) => {
        const base = builtIns[0] || PRODUCT_TEMPLATE_PRESETS.sport_court[0];
        const rawLabel = `${kt.shortName || kt.name}`;
        const isZhongxiao = rawLabel.includes('Y26P009017') || rawLabel.includes('忠孝');
        return {
          ...base,
          id: kt.id,
          productType,
          label: `${rawLabel}${kt.capacityKw ? ` (${kt.capacityKw})` : ''}`,
          badge: isZhongxiao ? 'Blender 1:1 ②' : `知識庫自訂模板 #${idx + 1}`,
          scene3DPreset: kt.scene3DPreset || (isZhongxiao ? 'sport_zhongxiao_glb' : 'custom_kb'),
        };
      });
    return [...builtIns, ...extraKbTpls];
  }, [productType, kbTemplates]);

  const currentActiveTemplate = useMemo(
    () =>
      availableTemplatesForCurrentProduct.find(t => t.id === activeTemplateId) ||
      availableTemplatesForCurrentProduct[0],
    [availableTemplatesForCurrentProduct, activeTemplateId]
  );

  // --- 核心計算邏輯（供參數化範例模板 3D 排佈使用） ---
  const calculations = useMemo(() => {
    const actualPanelWidth = orientation === 'portrait' ? panelWidth : panelLength;
    const actualPanelLength = orientation === 'portrait' ? panelLength : panelWidth;

    const availableWidth = Math.max(0, siteWidth - 2 * edgeClearance);
    const availableLength = Math.max(0, siteLength - 2 * edgeClearance);

    const calc1DLayout = (availSize: number, panelSize: number, spacing: number, wCount: number, wWidth: number) => {
      const blocks = wCount + 1;
      const blockAvail = (availSize - wCount * wWidth) / blocks;
      if (blockAvail <= 0) return [];

      const itemsPerBlock = Math.floor((blockAvail + spacing) / (panelSize + spacing));
      if (itemsPerBlock <= 0) return [];

      const usedBlockSize = itemsPerBlock * panelSize + Math.max(0, itemsPerBlock - 1) * spacing;
      const totalUsedSize = usedBlockSize * blocks + wCount * wWidth;
      const startOffset = (availSize - totalUsedSize) / 2;

      const pos: number[] = [];
      let curr = startOffset;
      for (let b = 0; b < blocks; b++) {
        for (let i = 0; i < itemsPerBlock; i++) {
          pos.push(curr);
          curr += panelSize + spacing;
        }
        curr = curr - spacing + wWidth;
      }
      return pos;
    };

    const xPositions = calc1DLayout(availableWidth, actualPanelWidth, panelSpacing, vWalkwayCount, vWalkwayWidth);
    const yPositions = calc1DLayout(availableLength, actualPanelLength, panelSpacing, hWalkwayCount, hWalkwayWidth);

    const actualCutoutW = Math.min(cutoutWidth, siteWidth);
    const actualCutoutL = Math.min(cutoutLength, siteLength);

    const panelsData: {
      id: string;
      x: number;
      y: number;
      w: number;
      h: number;
      isActive: boolean;
      isCutout: boolean;
    }[] = [];
    const allIds: string[] = [];
    let activePanelsCount = 0;

    yPositions.forEach((y, rIdx) => {
      xPositions.forEach((x, cIdx) => {
        const id = `${rIdx}-${cIdx}`;
        allIds.push(id);

        const absX = edgeClearance + x;
        const absY = edgeClearance + y;
        const w = actualPanelWidth;
        const h = actualPanelLength;

        let isCutout = false;
        if (siteShape === 'l-shape') {
          const cutoutX = siteWidth - actualCutoutW;
          if (absX + w > cutoutX - edgeClearance && absY < actualCutoutL + edgeClearance) isCutout = true;
        } else if (siteShape === 'u-shape') {
          const cx1 = (siteWidth - actualCutoutW) / 2;
          const cx2 = cx1 + actualCutoutW;
          if (absX + w > cx1 - edgeClearance && absX < cx2 + edgeClearance && absY < actualCutoutL + edgeClearance)
            isCutout = true;
        }

        let isActive = true;
        if (siteShape === 'custom') {
          isActive = !disabledPanelIds.has(id);
        } else {
          isActive = !isCutout;
        }

        panelsData.push({ id, x: absX, y: absY, w, h, isActive, isCutout });
        if (isActive) activePanelsCount++;
      });
    });

    const totalCapacityKW = (activePanelsCount * panelPower) / 1000;

    let totalSiteArea = siteWidth * siteLength;
    if (siteShape === 'l-shape' || siteShape === 'u-shape') {
      totalSiteArea -= actualCutoutW * actualCutoutL;
    }

    const totalPanelArea = activePanelsCount * (panelWidth * panelLength);
    const utilizationRate = totalSiteArea > 0 ? (totalPanelArea / totalSiteArea) * 100 : 0;
    // 預估年發電量 (以平均每日等效日照 3.55 小時 × 365 天估算)
    const estimatedAnnualKWh = Math.round(totalCapacityKW * 3.55 * 365);

    return {
      cols: xPositions.length,
      rows: yPositions.length,
      totalPanels: activePanelsCount,
      totalCapacityKW,
      utilizationRate,
      estimatedAnnualKWh,
      panelsData,
      allIds,
      availableWidth,
      availableLength,
      actualCutoutW,
      actualCutoutL,
    };
  }, [
    siteWidth,
    siteLength,
    edgeClearance,
    panelWidth,
    panelLength,
    panelPower,
    panelSpacing,
    orientation,
    siteShape,
    cutoutWidth,
    cutoutLength,
    vWalkwayCount,
    vWalkwayWidth,
    hWalkwayCount,
    hWalkwayWidth,
    disabledPanelIds,
  ]);

  // 對齊標準 3D BIM 母版之真實工程容量、片數與場域資訊
  const displayMetrics = useMemo(() => {
    const preset = currentActiveTemplate?.scene3DPreset;
    if (preset === 'sport_shili_156kw') {
      const cap = 156.75;
      return {
        capacityKW: cap,
        panels: 285,
        panelSpecLabel: '單片 550 Wp（19排 × 15列）',
        siteScaleLabel: '22.0m × 31.5m（單座籃球場）',
        annualKWh: Math.round(cap * 3.55 * 365),
      };
    }
    if (preset === 'sport_zhongxiao_glb') {
      const cap = 151.725;
      return {
        capacityKW: cap,
        panels: 255,
        panelSpecLabel: '元晶 595 Wp（WST-595NGX72-AB · 5,400Pa）',
        siteScaleLabel: '18.8m × 30.0m 柱網（苔綠760浪板 · 8步驟SOP）',
        annualKWh: Math.round(cap * 3.55 * 365),
      };
    }
    if (preset === 'gm_houli_2015kw') {
      const cap = 2015.475;
      return {
        capacityKW: cap,
        panels: 5235,
        panelSpecLabel: '單片 385 Wp（A~D 四區 468 柱）',
        siteScaleLabel: '17,631 m²（山坡地單雙柱）',
        annualKWh: Math.round(cap * 3.55 * 365),
      };
    }
    if (preset === 'gm_houliao_33kw_glb') {
      const cap = 33.0;
      return {
        capacityKW: cap,
        panels: 60,
        panelSpecLabel: '單片 550 Wp（停車棚A 26片 + B 34片）',
        siteScaleLabel: 'A棚 15.1×3.6m + B棚 20.1×4.0m',
        annualKWh: Math.round(cap * 3.55 * 365),
      };
    }
    if (preset === 'rc_porsche_406kw') {
      const cap = 406.35;
      return {
        capacityKW: cap,
        panels: 945,
        panelSpecLabel: '單片 430 Wp（屋頂826 + 屋突119）',
        siteScaleLabel: '52.1m × 47.1m（雙山形+雙屋突）',
        annualKWh: Math.round(cap * 3.55 * 365),
      };
    }
    if (preset === 'agri_neimen_434kw_glb') {
      const cap = 434.0;
      return {
        capacityKW: cap,
        panels: 700,
        panelSpecLabel: '單片 620 Wp（A1-1實繪 A110+B256+C308 · 遮蔽率37.2%）',
        siteScaleLabel: '4,896 m²（三棟W型雙屋脊溫室 · 高6.2m）',
        annualKWh: Math.round(cap * 3.55 * 365),
      };
    }
    if (preset === 'rf_xinshi_496kw') {
      const cap = 496.78;
      return {
        capacityKW: cap,
        panels: 842,
        panelSpecLabel: '單片 590 Wp（A/B/C/D 四棟廠房）',
        siteScaleLabel: '54.0m × 86.0m（四棟廠區）',
        annualKWh: Math.round(cap * 3.55 * 365),
      };
    }
    return {
      capacityKW: calculations.totalCapacityKW,
      panels: calculations.totalPanels,
      panelSpecLabel: `單片 ${panelPower} Wp（${calculations.cols}行 × ${calculations.rows}列）`,
      siteScaleLabel: `${siteWidth}m × ${siteLength}m（利用率 ${calculations.utilizationRate.toFixed(1)}%）`,
      annualKWh: calculations.estimatedAnnualKWh,
    };
  }, [currentActiveTemplate, calculations, panelPower, siteWidth, siteLength]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans pb-10">
      {/* 頂部導覽列 */}
      <header className="bg-gradient-to-r from-slate-900 via-blue-900 to-indigo-900 text-white px-4 py-3.5 shadow-md flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(`/simulators?product=${productType}`)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs md:text-sm font-medium flex items-center gap-1.5 border border-white/20 transition-colors cursor-pointer"
            title="返回設計知識庫與範例下載"
          >
            <ArrowLeft size={16} /> 返回知識庫與範例下載
          </button>
          <Zap className="text-yellow-400 shrink-0" size={26} fill="currentColor" />
          <div>
            <h1 className="text-lg md:text-xl font-bold flex items-center gap-2">
              元融集團 <span className="font-normal text-blue-200">| 六大太陽能產品 3D 案場模擬器</span>
            </h1>
            <p className="text-xs text-blue-200 mt-0.5">
              選擇六大太陽能系統產品與範例模板 × 全景 3D BIM 案場互動演示
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={externalGlbInputRef}
            type="file"
            accept=".glb,.gltf"
            className="hidden"
            onChange={handleExternalGlbUpload}
          />
          <button
            type="button"
            onClick={() => externalGlbInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs md:text-sm font-bold flex items-center gap-1.5 border border-violet-400/50 shadow-sm transition-colors cursor-pointer"
            title="從電腦選取 Blender 匯出之 .glb / .gltf 3D 模型進行即時預覽與構件檢視"
          >
            <Upload size={15} /> 匯入 Blender 模型 (.glb)
          </button>
          <button
            type="button"
            onClick={() => setShowRefImageModal(true)}
            className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs md:text-sm font-medium flex items-center gap-1.5 border border-white/20 transition-colors cursor-pointer"
          >
            <ImageIcon size={16} /> 參閱「六大產品建模示意圖」
          </button>
        </div>
      </header>

      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-5 space-y-5">
        {/* 步驟 1：六大太陽能系統型態選擇器（1.風雨球場 ~ 6.魚電共生[室外/室內]）+ 多套範例模板切換 */}
        <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Box size={18} className="text-blue-600" />
              STEP 1. 選擇太陽能系統產品型態（六大產品）與範例模板
            </h2>
            <span className="text-xs text-slate-500">
              目前選用：<strong className="text-blue-700">{currentProductSpec.code}. {currentProductSpec.name}</strong>
              {currentActiveTemplate ? ` ｜ 範例模板：${currentActiveTemplate.label}` : ''}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {TOP_SOLAR_PRODUCT_GROUPS.map(grp => {
              const isGroupSelected = currentProductSpec.groupCode === grp.groupCode;
              const targetSpec = SOLAR_PRODUCTS.find(p => p.id === grp.defaultId) || SOLAR_PRODUCTS[0];

              return (
                <div
                  key={grp.groupCode}
                  onClick={() => {
                    if (!grp.subTypes) {
                      handleSelectProduct(targetSpec);
                    } else if (!isGroupSelected) {
                      handleSelectProduct(targetSpec);
                    }
                  }}
                  className={`text-left rounded-xl p-3 border transition-all relative flex flex-col justify-between cursor-pointer ${
                    isGroupSelected
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/30 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-extrabold text-white bg-gradient-to-br ${grp.badgeColor}`}
                      >
                        {grp.groupCode}
                      </span>
                      {isGroupSelected && <CheckCircle2 size={16} className="text-blue-600 shrink-0" />}
                    </div>
                    <div className="font-bold text-sm text-slate-800 leading-snug">{grp.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{grp.subtitle}</div>

                    {/* 第 6 項「魚電共生」內建室外型 / 室內型細分切換鈕 */}
                    {grp.subTypes && grp.subTypes.length > 0 && (
                      <div className="mt-2 grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
                        {grp.subTypes.map(sub => {
                          const subActive = productType === sub.id;
                          const subSpec = SOLAR_PRODUCTS.find(p => p.id === sub.id)!;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleSelectProduct(subSpec);
                              }}
                              className={`py-1 px-1.5 rounded text-[11px] font-extrabold transition-all cursor-pointer ${
                                subActive
                                  ? 'bg-blue-600 text-white shadow-2xs'
                                  : 'text-slate-600 hover:bg-white hover:text-blue-700'
                              }`}
                            >
                              {sub.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-600 space-y-0.5">
                    <div className="truncate">
                      <span className="font-semibold text-slate-700">應用：</span>
                      {grp.application}
                    </div>
                    <div className="truncate">
                      <span className="font-semibold text-slate-700">適用：</span>
                      {grp.suitableFor}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 同一產品之多套範例模板切換列 */}
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1 mr-1">
                <FolderOpen size={14} className="text-indigo-600" />
                【{currentProductSpec.name}】範例模板切換（共 {availableTemplatesForCurrentProduct.length} 套）：
              </span>
              {availableTemplatesForCurrentProduct.map(tpl => {
                const isTplActive = currentActiveTemplate?.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplatePreset(tpl)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                      isTplActive
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50'
                    }`}
                  >
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-extrabold ${
                        isTplActive ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      {tpl.badge}
                    </span>
                    <span>{tpl.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => navigate(`/simulators?product=${productType}&template=${currentActiveTemplate?.id || 'ALL'}`)}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
            >
              前往知識庫管理/上傳更多【{currentProductSpec.name}】模板圖說 ➔
            </button>
          </div>

          {/* 對應設計知識庫「0.設計規範 ~ 5.其他補充資料」六大階段直達列 */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-bold mr-1">📂 此模板知識庫圖說直達：</span>
            {[
              '0.設計規範',
              '1.收方與模配',
              '2.簽證圖',
              '3.拆料圖',
              '4.機電相關圖',
              '5.其他補充資料',
            ].map(stKey => (
              <button
                key={stKey}
                type="button"
                onClick={() =>
                  navigate(
                    `/simulators?product=${productType}&template=${encodeURIComponent(
                      currentActiveTemplate?.id || 'ALL'
                    )}&stage=${encodeURIComponent(stKey)}`
                  )
                }
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 font-bold transition-colors cursor-pointer"
              >
                {stKey}
              </button>
            ))}
          </div>
        </section>

        {/* 全寬主工作區：4 大指標卡 + 全景 3D 案場實景模擬視窗 */}
        <main className="flex flex-col gap-5">
          {/* 4 大工程指標 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-center items-center">
              <span className="text-slate-500 text-xs font-medium mb-1">總裝置容量</span>
              <div className="text-2xl font-extrabold text-blue-600 flex items-baseline gap-1">
                {displayMetrics.capacityKW.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 3,
                })}{' '}
                <span className="text-xs text-slate-500 font-normal">kWp</span>
              </div>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-center items-center">
              <span className="text-slate-500 text-xs font-medium mb-1">太陽能模組總數</span>
              <div className="text-2xl font-extrabold text-slate-800 flex items-baseline gap-1">
                {displayMetrics.panels.toLocaleString()} <span className="text-xs text-slate-500 font-normal">片</span>
              </div>
              <div className="text-[11px] text-slate-400 text-center">{displayMetrics.panelSpecLabel}</div>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-center items-center text-center">
              <span className="text-slate-500 text-xs font-medium mb-1">案場規模</span>
              <div className="text-sm sm:text-base font-extrabold text-emerald-700 leading-snug">
                {displayMetrics.siteScaleLabel}
              </div>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-center items-center">
              <span className="text-slate-500 text-xs font-medium mb-1 flex items-center gap-1">
                <Sun size={13} className="text-amber-500" /> 預估年發電量
              </span>
              <div className="text-2xl font-extrabold text-amber-600 flex items-baseline gap-1">
                {displayMetrics.annualKWh.toLocaleString()}{' '}
                <span className="text-xs text-slate-500 font-normal">度/年</span>
              </div>
            </div>
          </div>

          {/* 全寬 3D 案場模擬視窗 */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden">
            <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex flex-wrap justify-between items-center gap-2">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                <Box size={16} className="text-blue-600" />
                3D 案場實景模擬 — {currentProductSpec.code}. {currentProductSpec.name}
                {externalCustomGlb
                  ? `（自訂匯入 Blender 模型：${externalCustomGlb.name}）`
                  : currentActiveTemplate
                  ? `（${currentActiveTemplate.label}）`
                  : ''}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500 hidden lg:inline">{currentProductSpec.features}</span>
                {externalCustomGlb ? (
                  <button
                    type="button"
                    onClick={() =>
                      setExternalCustomGlb(prev => {
                        if (prev?.url) URL.revokeObjectURL(prev.url);
                        return null;
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <X size={13} /> 關閉自訂 GLB ({externalCustomGlb.name})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => externalGlbInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Upload size={13} /> 匯入 Blender (.glb/.gltf)
                  </button>
                )}
              </div>
            </div>
            <div className="h-[660px]">
              <SolarSite3DView
                productType={productType}
                activeTemplatePreset={currentActiveTemplate?.scene3DPreset}
                siteWidth={siteWidth}
                siteLength={siteLength}
                edgeClearance={edgeClearance}
                siteShape={siteShape}
                cutoutWidth={cutoutWidth}
                cutoutLength={cutoutLength}
                dripHeight={dripHeight}
                tiltAngle={tiltAngle}
                slopeType={slopeType}
                buildingHeight={buildingHeight}
                groundMountStyle={groundMountStyle}
                panelsData={calculations.panelsData}
                totalPanels={calculations.totalPanels}
                totalCapacityKW={calculations.totalCapacityKW}
                externalCustomGlb={externalCustomGlb}
                onClearExternalGlb={() =>
                  setExternalCustomGlb(prev => {
                    if (prev?.url) URL.revokeObjectURL(prev.url);
                    return null;
                  })
                }
              />
            </div>
          </div>
        </main>
      </div>

      {/* 六大產品參考圖 Modal */}
      {showRefImageModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowRefImageModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-6xl w-full max-h-[92vh] overflow-hidden shadow-2xl flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-800 text-base">
                六種太陽能系統型態 — 建模示意圖（點擊下方產品可直接套用）
              </h3>
              <button
                type="button"
                onClick={() => setShowRefImageModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-4">
              <img
                src="/six-products.png"
                alt="六種太陽能系統型態建模示意圖"
                className="w-full h-auto rounded-xl border border-slate-200"
              />
              <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                {SOLAR_PRODUCTS.map(prod => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => {
                      handleSelectProduct(prod);
                      setShowRefImageModal(false);
                    }}
                    className="py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    套用 {prod.code}. {prod.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
