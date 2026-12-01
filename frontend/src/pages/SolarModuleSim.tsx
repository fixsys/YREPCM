import React, { useState, useMemo, useCallback, useEffect } from 'react';
import axios from 'axios';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import {
  Settings,
  Maximize,
  Zap,
  LayoutGrid,
  Info,
  ArrowRightLeft,
  ArrowUpDown,
  Shapes,
  Route,
  MousePointerClick,
  Box,
  Image as ImageIcon,
  X,
  ArrowLeft,
  Sun,
  CheckCircle2,
  FolderOpen,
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
      id: 'tpl_sport_double_court',
      productType: 'sport_court',
      label: '模板② 雙籃球場連跨大跨距型 (313kWp)',
      badge: '連跨模板 ②',
      siteWidth: 36.5,
      siteLength: 44.0,
      edgeClearance: 1.0,
      dripHeight: 7.2,
      tiltAngle: 6,
      slopeType: 'gable',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 590,
      panelSpacing: 0.04,
      orientation: 'landscape',
      hWalkwayCount: 1,
      hWalkwayWidth: 1.2,
      vWalkwayCount: 1,
      vWalkwayWidth: 1.0,
      scene3DPreset: 'sport_double_313kw',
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
      label: '模板① 后里牛稠坑山坡地單雙柱母版 (2,015kWp)',
      badge: '山坡地母版 ①',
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
      id: 'tpl_gm_flat_499',
      productType: 'ground_mount',
      label: '模板② 平地前後雙柱低壓併網型 (499kWp級)',
      badge: '平地雙柱 ②',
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
      label: '模板① 台南保時捷中心 406.35kWp（W型雙山形棚架+雙屋突母版）',
      badge: '保時捷母版 ①',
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
      label: '模板① 透光型有機蔬菜溫網室 (遮蔽率≤40%)',
      badge: '透光農棚 ①',
      siteWidth: 36.0,
      siteLength: 28.0,
      edgeClearance: 1.0,
      dripHeight: 4.2,
      tiltAngle: 10,
      slopeType: 'gable',
      panelWidth: 1.134,
      panelLength: 2.278,
      panelPower: 580,
      panelSpacing: 0.65,
      orientation: 'landscape',
      hWalkwayCount: 2,
      hWalkwayWidth: 1.8,
      vWalkwayCount: 2,
      vWalkwayWidth: 1.8,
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
  const [viewMode, setViewMode] = useState<'split' | '3d' | '2d'>('split');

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
        return {
          ...base,
          id: kt.id,
          productType,
          label: `${kt.shortName || kt.name}${kt.capacityKw ? ` (${kt.capacityKw})` : ''}`,
          badge: `知識庫自訂模板 #${idx + 1}`,
          scene3DPreset: kt.scene3DPreset || 'custom_kb',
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

  // --- 互動邏輯 ---
  const togglePanel = useCallback(
    (id: string) => {
      if (siteShape !== 'custom') return;
      setDisabledPanelIds(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [siteShape]
  );

  const clearAllPanels = useCallback((allIds: string[]) => {
    setDisabledPanelIds(new Set(allIds));
  }, []);

  const fillAllPanels = useCallback(() => {
    setDisabledPanelIds(new Set());
  }, []);

  // --- 核心計算邏輯 ---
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

  // --- 六大產品專屬 2D 剖面示意圖 (對齊 六大產品.png 之「剖面示意」) ---
  const renderProductCrossSection = () => {
    const cx = 50;
    const yGround = 44;
    const spanLeft = 18;
    const spanRight = 82;
    const spanW = spanRight - spanLeft;
    const rise = Math.min(10, Math.max(2, Math.tan((tiltAngle * Math.PI) / 180) * 28));

    if (productType === 'fish_outdoor') {
      // ① 魚電共生室外型：養殖池 + 4支立柱 + 單斜桁架屋頂
      const eaveH = 14;
      const yLow = yGround - 6 - eaveH;
      const yHigh = yLow - rise;
      return (
        <g>
          {/* 養殖池凹槽與水體 */}
          <path
            d={`M 10,${yGround - 5} L 15,${yGround - 5} L 18,${yGround} L 82,${yGround} L 85,${yGround - 5} L 90,${yGround - 5}`}
            fill="none"
            stroke="#475569"
            strokeWidth="1.2"
          />
          <polygon points={`16,${yGround - 3} 84,${yGround - 3} 82,${yGround} 18,${yGround}`} fill="#bae6fd" stroke="#0284c7" strokeWidth="0.5" />
          <text x={cx} y={yGround - 0.8} fontSize="2.8" fill="#0f172a" fontWeight="bold" textAnchor="middle">
            養殖池
          </text>
          {/* 柱位與斜樑 */}
          {[0, 0.33, 0.66, 1].map((t, idx) => {
            const px = spanLeft + t * spanW;
            const py = yLow - t * (yLow - yHigh);
            return (
              <g key={idx}>
                <line x1={px} y1={yGround} x2={px} y2={py} stroke="#334155" strokeWidth="1" />
                <rect x={px - 1.2} y={yGround - 2.2} width="2.4" height="2.2" fill="#94a3b8" />
              </g>
            );
          })}
          <line x1={spanLeft - 2} y1={yLow + 0.5} x2={spanRight + 2} y2={yHigh - 0.5} stroke="#334155" strokeWidth="1.2" />
          <line x1={spanLeft - 2} y1={yLow - 0.3} x2={spanRight + 2} y2={yHigh - 1.3} stroke="#2563eb" strokeWidth="1.8" />
          <text x={spanLeft - 4} y={yLow + 5} fontSize="2.4" fill="#475569">
            滴水 {dripHeight}m / 傾角 {tiltAngle}°
          </text>
        </g>
      );
    }

    if (productType === 'fish_indoor') {
      // ② 魚電共生室內型：室內養殖池 + 山形屋架溫室
      const yWallTop = yGround - 15;
      const yRidge = yWallTop - rise;
      return (
        <g>
          {/* 室內養殖池 */}
          <rect x={spanLeft} y={yGround - 6} width={spanW} height="6" fill="#bae6fd" stroke="#0284c7" strokeWidth="0.6" />
          <text x={cx} y={yGround - 2.2} fontSize="2.8" fill="#0f172a" fontWeight="bold" textAnchor="middle">
            養殖池（室內）
          </text>
          {/* 溫室圍牆與山形桁架 */}
          <line x1={spanLeft} y1={yGround} x2={spanLeft} y2={yWallTop} stroke="#334155" strokeWidth="1.2" />
          <line x1={spanRight} y1={yGround} x2={spanRight} y2={yWallTop} stroke="#334155" strokeWidth="1.2" />
          <line x1={spanLeft} y1={yWallTop} x2={spanRight} y2={yWallTop} stroke="#64748b" strokeWidth="0.7" strokeDasharray="1,1" />
          <polyline
            points={`${spanLeft - 2},${yWallTop + 0.4} ${cx},${yRidge} ${spanRight + 2},${yWallTop + 0.4}`}
            fill="none"
            stroke="#334155"
            strokeWidth="1.2"
          />
          <polyline
            points={`${spanLeft - 2},${yWallTop - 0.5} ${cx},${yRidge - 0.9} ${spanRight + 2},${yWallTop - 0.5}`}
            fill="none"
            stroke="#2563eb"
            strokeWidth="1.8"
          />
          <text x={cx} y={yRidge - 2.2} fontSize="2.4" fill="#475569" textAnchor="middle">
            雙斜溫室棚架 (滴水 {dripHeight}m / 傾角 {tiltAngle}°)
          </text>
        </g>
      );
    }

    if (productType === 'sport_court') {
      // ③ 風雨球場：挑高大跨距 + 籃球架示意
      const yWallTop = yGround - 18;
      const yRidge = slopeType === 'gable' ? yWallTop - rise : yWallTop - rise;
      return (
        <g>
          <line x1={spanLeft} y1={yGround} x2={spanLeft} y2={yWallTop} stroke="#1e293b" strokeWidth="1.4" />
          <line x1={spanRight} y1={yGround} x2={spanRight} y2={slopeType === 'gable' ? yWallTop : yRidge} stroke="#1e293b" strokeWidth="1.4" />
          {slopeType === 'gable' ? (
            <>
              <polyline
                points={`${spanLeft - 2},${yWallTop + 0.5} ${cx},${yRidge} ${spanRight + 2},${yWallTop + 0.5}`}
                fill="none"
                stroke="#334155"
                strokeWidth="1.2"
              />
              <polyline
                points={`${spanLeft - 2},${yWallTop - 0.4} ${cx},${yRidge - 0.9} ${spanRight + 2},${yWallTop - 0.4}`}
                fill="none"
                stroke="#2563eb"
                strokeWidth="1.8"
              />
            </>
          ) : (
            <>
              <line x1={spanLeft - 2} y1={yWallTop + 0.5} x2={spanRight + 2} y2={yRidge} stroke="#334155" strokeWidth="1.2" />
              <line x1={spanLeft - 2} y1={yWallTop - 0.4} x2={spanRight + 2} y2={yRidge - 0.9} stroke="#2563eb" strokeWidth="1.8" />
            </>
          )}
          {/* 球場地面與中央籃球架示意 */}
          <line x1={spanLeft} y1={yGround} x2={spanRight} y2={yGround} stroke="#2563eb" strokeWidth="1.5" />
          <line x1={cx} y1={yGround} x2={cx} y2={yGround - 9} stroke="#475569" strokeWidth="0.9" />
          <rect x={cx - 3.5} y={yGround - 12} width="7" height="4.2" fill="none" stroke="#334155" strokeWidth="0.7" />
          <text x={cx} y={yGround + 4} fontSize="2.6" fill="#334155" fontWeight="bold" textAnchor="middle">
            多功能風雨球場 (挑高 {dripHeight}m)
          </text>
        </g>
      );
    }

    if (productType === 'roof_canopy') {
      // ④ 屋頂棚架型：屋頂(平面) + 水泥基座 + 獨立棚架
      const yRoof = yGround - 12;
      const yLow = yRoof - 11;
      const yHigh = yLow - rise;
      return (
        <g>
          <rect x={spanLeft} y={yRoof} width={spanW} height="12" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.8" />
          <line x1={spanLeft - 1} y1={yRoof} x2={spanRight + 1} y2={yRoof} stroke="#334155" strokeWidth="1.5" />
          <text x={cx} y={yRoof + 7} fontSize="2.8" fill="#334155" fontWeight="bold" textAnchor="middle">
            屋頂（平面 RC 建物高 {buildingHeight}m）
          </text>
          {[0.08, 0.5, 0.92].map((t, idx) => {
            const px = spanLeft + t * spanW;
            const py = yLow - t * (yLow - yHigh);
            return (
              <g key={idx}>
                <line x1={px} y1={yRoof} x2={px} y2={py} stroke="#334155" strokeWidth="1.1" />
                <rect x={px - 1.5} y={yRoof - 2} width="3" height="2" fill="#94a3b8" stroke="#475569" strokeWidth="0.4" />
              </g>
            );
          })}
          <line x1={spanLeft - 2} y1={yLow} x2={spanRight + 2} y2={yHigh} stroke="#334155" strokeWidth="1.2" />
          <line x1={spanLeft - 2} y1={yLow - 0.8} x2={spanRight + 2} y2={yHigh - 0.8} stroke="#2563eb" strokeWidth="1.8" />
          <text x={cx} y={yHigh - 2} fontSize="2.4" fill="#475569" textAnchor="middle">
            獨立棚架 (滴水 {dripHeight}m / 傾角 {tiltAngle}°)
          </text>
        </g>
      );
    }

    if (productType === 'roof_flush') {
      // ⑤ 屋頂平鋪型：沿斜屋面鋪設模組 (約 5°~30°)
      const yWallLeft = yGround - 12;
      const yWallRight = slopeType === 'gable' ? yWallLeft : yWallLeft - rise * 1.3;
      const yPeak = yWallLeft - rise * 1.2;
      return (
        <g>
          {slopeType === 'gable' ? (
            <>
              <polygon
                points={`${spanLeft},${yGround} ${spanLeft},${yWallLeft} ${cx},${yPeak} ${spanRight},${yWallLeft} ${spanRight},${yGround}`}
                fill="#e2e8f0"
                stroke="#64748b"
                strokeWidth="0.8"
              />
              <polyline
                points={`${spanLeft - 2},${yWallLeft - 0.8} ${cx},${yPeak - 0.8} ${spanRight + 2},${yWallLeft - 0.8}`}
                fill="none"
                stroke="#2563eb"
                strokeWidth="2"
              />
            </>
          ) : (
            <>
              <polygon
                points={`${spanLeft},${yGround} ${spanLeft},${yWallLeft} ${spanRight},${yWallRight} ${spanRight},${yGround}`}
                fill="#e2e8f0"
                stroke="#64748b"
                strokeWidth="0.8"
              />
              <line x1={spanLeft - 2} y1={yWallLeft - 0.9} x2={spanRight + 2} y2={yWallRight - 0.9} stroke="#2563eb" strokeWidth="2" />
            </>
          )}
          <text x={cx} y={yGround - 4} fontSize="2.7" fill="#334155" fontWeight="bold" textAnchor="middle">
            沿斜屋面平鋪（屋面坡度 {tiltAngle}°，約 5°～30°）
          </text>
        </g>
      );
    }

    if (productType === 'agri_solar') {
      // ⑤ 農電共生：挑高農棚溫網室 + 作物土壟畦溝與透光模組排佈
      const yWallTop = yGround - 16;
      const yRidge = yWallTop - rise;
      return (
        <g>
          {/* 農業畦溝與作物示意 */}
          {[24, 34, 44, 56, 66, 76].map((bx, i) => (
            <g key={i}>
              <rect x={bx - 3} y={yGround - 2.2} width="6" height="2.2" rx="0.8" fill="#78350f" />
              <circle cx={bx - 1.2} cy={yGround - 3.2} r="1.4" fill="#16a34a" />
              <circle cx={bx + 1.2} cy={yGround - 3.4} r="1.5" fill="#22c55e" />
            </g>
          ))}
          <line x1={spanLeft} y1={yGround} x2={spanLeft} y2={yWallTop} stroke="#334155" strokeWidth="1.2" />
          <line x1={spanRight} y1={yGround} x2={spanRight} y2={slopeType === 'gable' ? yWallTop : yRidge} stroke="#334155" strokeWidth="1.2" />
          {slopeType === 'gable' ? (
            <>
              <polyline
                points={`${spanLeft - 2},${yWallTop + 0.4} ${cx},${yRidge} ${spanRight + 2},${yWallTop + 0.4}`}
                fill="none"
                stroke="#334155"
                strokeWidth="1.2"
              />
              <polyline
                points={`${spanLeft - 1},${yWallTop - 0.5} ${cx},${yRidge - 0.9} ${spanRight + 1},${yWallTop - 0.5}`}
                fill="none"
                stroke="#2563eb"
                strokeWidth="1.8"
                strokeDasharray="5,2.5"
              />
            </>
          ) : (
            <>
              <line x1={spanLeft - 2} y1={yWallTop + 0.4} x2={spanRight + 2} y2={yRidge} stroke="#334155" strokeWidth="1.2" />
              <line x1={spanLeft - 1} y1={yWallTop - 0.5} x2={spanRight + 1} y2={yRidge - 0.9} stroke="#2563eb" strokeWidth="1.8" strokeDasharray="5,2.5" />
            </>
          )}
          <text x={cx} y={yGround + 4} fontSize="2.6" fill="#334155" fontWeight="bold" textAnchor="middle">
            農電共生透光溫網室棚架（挑高 {dripHeight}m / 傾角 {tiltAngle}°）
          </text>
        </g>
      );
    }

    // ⑥ 地面型：於地面設置支架架設模組 (約 10°~30°)
    const yLow = yGround - 8;
    const yHigh = yLow - rise * 1.1;
    return (
      <g>
        {groundMountStyle === 'rows' ? (
          [0, 1, 2].map(i => {
            const rx1 = 20 + i * 22;
            const rx2 = rx1 + 16;
            const ry1 = yGround - 6;
            const ry2 = ry1 - Math.max(3, rise * 0.65);
            return (
              <g key={i}>
                <line x1={rx1 + 2} y1={yGround} x2={rx1 + 2} y2={ry1} stroke="#334155" strokeWidth="1" />
                <line x1={rx2 - 2} y1={yGround} x2={rx2 - 2} y2={ry2} stroke="#334155" strokeWidth="1" />
                <rect x={rx1 + 0.8} y={yGround - 1.5} width="2.4" height="1.5" fill="#94a3b8" />
                <rect x={rx2 - 3.2} y={yGround - 1.5} width="2.4" height="1.5" fill="#94a3b8" />
                <line x1={rx1} y1={ry1 - 0.5} x2={rx2} y2={ry2 - 0.5} stroke="#2563eb" strokeWidth="1.8" />
              </g>
            );
          })
        ) : (
          <>
            <line x1={spanLeft + 6} y1={yGround} x2={spanLeft + 6} y2={yLow} stroke="#334155" strokeWidth="1.1" />
            <line x1={spanRight - 6} y1={yGround} x2={spanRight - 6} y2={yHigh} stroke="#334155" strokeWidth="1.1" />
            <line x1={spanLeft} y1={yLow - 0.6} x2={spanRight} y2={yHigh - 0.6} stroke="#2563eb" strokeWidth="1.8" />
          </>
        )}
        <text x={cx} y={yGround + 4} fontSize="2.6" fill="#334155" fontWeight="bold" textAnchor="middle">
          地面支架系統（離地 {dripHeight}m / 傾角 {tiltAngle}°，約 10°～30°）
        </text>
      </g>
    );
  };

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
              元融集團 <span className="font-normal text-blue-200">| 六大太陽能產品 3D 案場與模組排佈模擬器</span>
            </h1>
            <p className="text-xs text-blue-200 mt-0.5">
              定義場域尺寸 × 選擇六大產品型態 × 即時 3D 案場建模與 2D 太陽能排佈計算
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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

        {/* 主工作區：左側參數控制 + 右側 3D / 2D 模擬視窗 */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 左側：控制面板 */}
          <div className="lg:col-span-4 space-y-5">
            {/* 場地尺寸與退縮 */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800 mb-3 pb-2 border-b">
                <Maximize size={18} className="text-blue-600" /> STEP 2. 定義場域大小 (公尺)
              </h2>
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">場地寬度 W (東西向)</label>
                    <input
                      type="number"
                      value={siteWidth}
                      onChange={e => setSiteWidth(Math.max(1, Number(e.target.value)))}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-semibold"
                      min="1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">場地長度 L (南北向)</label>
                    <input
                      type="number"
                      value={siteLength}
                      onChange={e => setSiteLength(Math.max(1, Number(e.target.value)))}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-semibold"
                      min="1"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">四周退縮距離 (m)</label>
                    <input
                      type="number"
                      value={edgeClearance}
                      onChange={e => setEdgeClearance(Math.max(0, Number(e.target.value)))}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                      min="0"
                      step="0.1"
                    />
                  </div>
                  <div className="bg-slate-50 rounded-lg px-3 py-2 border border-slate-200 flex flex-col justify-center">
                    <span className="text-[11px] text-slate-500">總場域面積</span>
                    <span className="text-sm font-bold text-slate-800">
                      {(siteWidth * siteLength).toFixed(1)} m² ({(siteWidth * siteLength * 0.3025).toFixed(1)} 坪)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 產品 3D 結構參數 */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800 mb-3 pb-2 border-b">
                <Box size={18} className="text-blue-600" /> {currentProductSpec.name} — 3D 結構參數
              </h2>
              <div className="space-y-3.5">
                <div className="p-2.5 rounded-lg bg-blue-50/80 border border-blue-100 text-xs text-slate-700 space-y-1">
                  <div>
                    <strong className="text-blue-800">產品特點：</strong>
                    {currentProductSpec.features}
                  </div>
                  <div>
                    <strong className="text-blue-800">適用場域：</strong>
                    {currentProductSpec.suitableFor}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {productType === 'ground_mount'
                        ? '支架前緣離地高 (m)'
                        : productType === 'roof_flush'
                        ? '軌道貼合高度 (m)'
                        : '滴水高度 / 柱高 (m)'}
                    </label>
                    <input
                      type="number"
                      value={dripHeight}
                      onChange={e => setDripHeight(Math.max(0.1, Number(e.target.value)))}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                      min="0.1"
                      step="0.2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {productType === 'roof_flush' ? '屋面坡度傾角 (°)' : '模組/棚架傾角 (°)'}
                    </label>
                    <input
                      type="number"
                      value={tiltAngle}
                      onChange={e => setTiltAngle(Math.max(0, Math.min(45, Number(e.target.value))))}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                      min="0"
                      max="45"
                      step="1"
                    />
                  </div>
                </div>

                {(productType === 'sport_court' ||
                  productType === 'roof_flush' ||
                  productType === 'agri_solar' ||
                  productType === 'fish_indoor') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">屋面斜度型態</label>
                    <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setSlopeType('single')}
                        className={`py-1.5 rounded text-xs font-bold transition-colors ${
                          slopeType === 'single' ? 'bg-white text-blue-700 shadow' : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        單斜屋面
                      </button>
                      <button
                        type="button"
                        onClick={() => setSlopeType('gable')}
                        className={`py-1.5 rounded text-xs font-bold transition-colors ${
                          slopeType === 'gable' ? 'bg-white text-blue-700 shadow' : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        雙斜山形屋面
                      </button>
                    </div>
                  </div>
                )}

                {(productType === 'roof_canopy' || productType === 'roof_flush') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">下方廠房/建築物高度 (m)</label>
                    <input
                      type="number"
                      value={buildingHeight}
                      onChange={e => setBuildingHeight(Math.max(3, Number(e.target.value)))}
                      className="w-full p-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                      min="3"
                      step="0.5"
                    />
                  </div>
                )}

                {productType === 'ground_mount' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">地面支架配置型式</label>
                    <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setGroundMountStyle('rows')}
                        className={`py-1.5 rounded text-xs font-bold transition-colors ${
                          groundMountStyle === 'rows'
                            ? 'bg-white text-blue-700 shadow'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        分排獨立支架陣列
                      </button>
                      <button
                        type="button"
                        onClick={() => setGroundMountStyle('canopy')}
                        className={`py-1.5 rounded text-xs font-bold transition-colors ${
                          groundMountStyle === 'canopy'
                            ? 'bg-white text-blue-700 shadow'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        整體連續大棚架
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 場地型態與自訂挖空 */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800 mb-3 pb-2 border-b">
                <Shapes size={18} className="text-blue-600" /> 場地輪廓與自由排佈
              </h2>
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSiteShape('rectangle')}
                    className={`py-1.5 rounded text-xs font-bold transition-colors ${
                      siteShape === 'rectangle' ? 'bg-white text-blue-700 shadow' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    矩形
                  </button>
                  <button
                    type="button"
                    onClick={() => setSiteShape('l-shape')}
                    className={`py-1.5 rounded text-xs font-bold transition-colors ${
                      siteShape === 'l-shape' ? 'bg-white text-blue-700 shadow' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    L型缺角
                  </button>
                  <button
                    type="button"
                    onClick={() => setSiteShape('u-shape')}
                    className={`py-1.5 rounded text-xs font-bold transition-colors ${
                      siteShape === 'u-shape' ? 'bg-white text-blue-700 shadow' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    U型缺口
                  </button>
                  <button
                    type="button"
                    onClick={() => setSiteShape('custom')}
                    className={`py-1.5 rounded text-xs font-bold transition-colors flex items-center justify-center gap-1 ${
                      siteShape === 'custom' ? 'bg-indigo-600 text-white shadow' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    <MousePointerClick size={13} /> 自訂(點擊挖空)
                  </button>
                </div>

                {(siteShape === 'l-shape' || siteShape === 'u-shape') && (
                  <div className="grid grid-cols-2 gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        {siteShape === 'l-shape' ? '右上缺角' : '上方缺口'}寬度
                      </label>
                      <input
                        type="number"
                        value={cutoutWidth}
                        onChange={e => setCutoutWidth(Number(e.target.value))}
                        className="w-full p-1.5 border rounded-md text-sm bg-white"
                        min="0"
                        step="1"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        {siteShape === 'l-shape' ? '右上缺角' : '上方缺口'}長度
                      </label>
                      <input
                        type="number"
                        value={cutoutLength}
                        onChange={e => setCutoutLength(Number(e.target.value))}
                        className="w-full p-1.5 border rounded-md text-sm bg-white"
                        min="0"
                        step="1"
                      />
                    </div>
                  </div>
                )}

                {siteShape === 'custom' && (
                  <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-200 space-y-2.5">
                    <p className="text-xs text-indigo-800 flex items-start gap-1.5">
                      <MousePointerClick size={16} className="shrink-0 mt-0.5" />
                      <span>
                        請在 <strong>2D 配置預覽圖</strong> 點擊任意太陽能模組以挖空或復原，<strong>3D 案場模型將即時同步更新</strong>！
                      </span>
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={fillAllPanels}
                        className="flex-1 py-1.5 bg-white border border-indigo-300 text-indigo-700 font-bold rounded text-xs hover:bg-indigo-100"
                      >
                        全選填滿
                      </button>
                      <button
                        type="button"
                        onClick={() => clearAllPanels(calculations.allIds)}
                        className="flex-1 py-1.5 bg-white border border-indigo-300 text-indigo-700 font-bold rounded text-xs hover:bg-indigo-100"
                      >
                        全部清空
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 走道與模組規格 */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800 pb-2 border-b">
                <Route size={18} className="text-blue-600" /> 維護走道與模組規格
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">橫向走道數量</label>
                  <select
                    value={hWalkwayCount}
                    onChange={e => setHWalkwayCount(Number(e.target.value))}
                    className="w-full p-2 border rounded-md text-sm bg-white"
                  >
                    <option value={0}>無 (0)</option>
                    <option value={1}>1 條走道</option>
                    <option value={2}>2 條走道</option>
                    <option value={3}>3 條走道</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">橫向走道寬度 (m)</label>
                  <input
                    type="number"
                    value={hWalkwayWidth}
                    disabled={hWalkwayCount === 0}
                    onChange={e => setHWalkwayWidth(Number(e.target.value))}
                    className="w-full p-2 border rounded-md text-sm disabled:bg-slate-100"
                    min="0.1"
                    step="0.1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">縱向走道數量</label>
                  <select
                    value={vWalkwayCount}
                    onChange={e => setVWalkwayCount(Number(e.target.value))}
                    className="w-full p-2 border rounded-md text-sm bg-white"
                  >
                    <option value={0}>無 (0)</option>
                    <option value={1}>1 條走道</option>
                    <option value={2}>2 條走道</option>
                    <option value={3}>3 條走道</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">縱向走道寬度 (m)</label>
                  <input
                    type="number"
                    value={vWalkwayWidth}
                    disabled={vWalkwayCount === 0}
                    onChange={e => setVWalkwayWidth(Number(e.target.value))}
                    className="w-full p-2 border rounded-md text-sm disabled:bg-slate-100"
                    min="0.1"
                    step="0.1"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">模組寬度 (m)</label>
                  <input
                    type="number"
                    value={panelWidth}
                    onChange={e => setPanelWidth(Number(e.target.value))}
                    className="w-full p-2 border rounded-md text-sm"
                    min="0.1"
                    step="0.01"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">模組長度 (m)</label>
                  <input
                    type="number"
                    value={panelLength}
                    onChange={e => setPanelLength(Number(e.target.value))}
                    className="w-full p-2 border rounded-md text-sm"
                    min="0.1"
                    step="0.01"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">單片瓦數 (W)</label>
                  <input
                    type="number"
                    value={panelPower}
                    onChange={e => setPanelPower(Number(e.target.value))}
                    className="w-full p-2 border rounded-md text-sm"
                    min="1"
                    step="5"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">模組間距 (m)</label>
                  <input
                    type="number"
                    value={panelSpacing}
                    onChange={e => setPanelSpacing(Number(e.target.value))}
                    className="w-full p-2 border rounded-md text-sm"
                    min="0"
                    step="0.01"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">模組擺放方向</label>
                <div className="flex bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setOrientation('portrait')}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-bold transition-colors ${
                      orientation === 'portrait' ? 'bg-white text-blue-700 shadow' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    <ArrowUpDown size={14} /> 直放 (Portrait)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-bold transition-colors ${
                      orientation === 'landscape'
                        ? 'bg-white text-blue-700 shadow'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    <ArrowRightLeft size={14} /> 橫放 (Landscape)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 右側：KPI 指標 + 3D 案場模擬 + 2D 模組排佈 + 剖面圖 */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            {/* 4 大即時計算指標 */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-center items-center">
                <span className="text-slate-500 text-xs font-medium mb-1">預估總裝置容量</span>
                <div className="text-2xl font-extrabold text-blue-600 flex items-baseline gap-1">
                  {calculations.totalCapacityKW.toFixed(2)} <span className="text-xs text-slate-500 font-normal">kWp</span>
                </div>
              </div>
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-center items-center">
                <span className="text-slate-500 text-xs font-medium mb-1">實際排佈數量</span>
                <div className="text-2xl font-extrabold text-slate-800 flex items-baseline gap-1">
                  {calculations.totalPanels} <span className="text-xs text-slate-500 font-normal">片</span>
                </div>
                <div className="text-[11px] text-slate-400">
                  最大網格: {calculations.cols} 行 × {calculations.rows} 列
                </div>
              </div>
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-center items-center">
                <span className="text-slate-500 text-xs font-medium mb-1">面積利用率</span>
                <div className="text-2xl font-extrabold text-emerald-600 flex items-baseline gap-1">
                  {calculations.utilizationRate.toFixed(1)} <span className="text-xs text-slate-500 font-normal">%</span>
                </div>
              </div>
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col justify-center items-center">
                <span className="text-slate-500 text-xs font-medium mb-1 flex items-center gap-1">
                  <Sun size={13} className="text-amber-500" /> 預估年發電量
                </span>
                <div className="text-2xl font-extrabold text-amber-600 flex items-baseline gap-1">
                  {calculations.estimatedAnnualKWh.toLocaleString()}{' '}
                  <span className="text-xs text-slate-500 font-normal">度/年</span>
                </div>
              </div>
            </div>

            {/* 檢視模式切換列 */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 pl-2">
                <span
                  className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold text-white bg-gradient-to-br ${currentProductSpec.badgeColor}`}
                >
                  {currentProductSpec.code}
                </span>
                <span className="font-bold text-sm text-slate-800">{currentProductSpec.name}</span>
                <span className="text-xs text-slate-500 hidden sm:inline">({currentProductSpec.application})</span>
              </div>
              <div className="flex bg-slate-100 p-1 rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                    viewMode === 'split' ? 'bg-blue-600 text-white shadow' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  3D + 2D 同步檢視
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                    viewMode === '3d' ? 'bg-blue-600 text-white shadow' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  僅顯示 3D 案場
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${
                    viewMode === '2d' ? 'bg-blue-600 text-white shadow' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  僅顯示 2D 排佈
                </button>
              </div>
            </div>

            {/* 3D 案場模擬視窗 */}
            {(viewMode === 'split' || viewMode === '3d') && (
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden">
                <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex justify-between items-center">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                    <Box size={16} className="text-blue-600" />
                    3D 案場實景模擬 — {currentProductSpec.name}
                  </h3>
                  <span className="text-xs text-slate-500">已結合 2D 太陽能排佈與走道配置</span>
                </div>
                <div className={viewMode === '3d' ? 'h-[620px]' : 'h-[480px]'}>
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
                  />
                </div>
              </div>
            )}

            {/* 2D 配置預覽圖 */}
            {(viewMode === 'split' || viewMode === '2d') && (
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden">
                <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex justify-between items-center">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                    <LayoutGrid size={16} className="text-blue-600" />
                    2D 太陽能模組排佈預覽圖
                    <div className="group relative cursor-help">
                      <Info size={15} className="text-slate-400" />
                      <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-60 p-2 bg-slate-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 text-center">
                        {siteShape === 'custom'
                          ? '自訂模式下：直接點擊藍色模組可挖空移除，點擊虛線框可加回，3D 視圖同步變化。'
                          : '灰色區域為總場地，藍色方塊為太陽能模組。'}
                      </div>
                    </div>
                  </h3>
                  <div className="text-xs text-slate-500">
                    {siteShape === 'custom' ? (
                      <span className="text-indigo-600 font-bold animate-pulse">◆ 點擊模組即可新增或挖空 (與3D連動)</span>
                    ) : (
                      '比例尺視窗自適應'
                    )}
                  </div>
                </div>

                <div className="p-6 flex items-center justify-center bg-slate-50 min-h-[360px] overflow-hidden relative">
                  {siteWidth > 0 && siteLength > 0 ? (
                    <div className="w-full h-full flex items-center justify-center">
                      <svg
                        viewBox={`0 0 ${siteWidth} ${siteLength}`}
                        className="max-w-full max-h-[520px] shadow-lg"
                        style={{
                          aspectRatio: `${siteWidth} / ${siteLength}`,
                          height: siteWidth > siteLength ? 'auto' : '100%',
                          width: siteWidth > siteLength ? '100%' : 'auto',
                        }}
                      >
                        {/* 場地背景 */}
                        {(() => {
                          const w = siteWidth;
                          const l = siteLength;
                          const cw = calculations.actualCutoutW;
                          const cl = calculations.actualCutoutL;
                          const strokeW = Math.max(0.05, siteWidth * 0.002);
                          const bgFill =
                            productType === 'fish_outdoor' || productType === 'fish_indoor' ? '#bae6fd' : '#e2e8f0';

                          if (siteShape === 'l-shape') {
                            const points = `0,0 0,${l} ${w},${l} ${w},${cl} ${w - cw},${cl} ${w - cw},0`;
                            return <polygon points={points} fill={bgFill} stroke="#94a3b8" strokeWidth={strokeW} />;
                          } else if (siteShape === 'u-shape') {
                            const cx1 = (w - cw) / 2;
                            const cx2 = cx1 + cw;
                            const points = `0,0 0,${l} ${w},${l} ${w},0 ${cx2},0 ${cx2},${cl} ${cx1},${cl} ${cx1},0`;
                            return <polygon points={points} fill={bgFill} stroke="#94a3b8" strokeWidth={strokeW} />;
                          }
                          return (
                            <rect x="0" y="0" width={w} height={l} fill={bgFill} stroke="#94a3b8" strokeWidth={strokeW} />
                          );
                        })()}

                        {/* 可建置區域退縮線 */}
                        {edgeClearance > 0 &&
                          calculations.availableWidth > 0 &&
                          calculations.availableLength > 0 &&
                          (() => {
                            const ec = edgeClearance;
                            const w = siteWidth;
                            const l = siteLength;
                            const cw = calculations.actualCutoutW;
                            const cl = calculations.actualCutoutL;
                            const strokeW = Math.max(0.05, siteWidth * 0.002);
                            const dash = `${Math.max(0.2, siteWidth * 0.01)}`;

                            if (siteShape === 'l-shape') {
                              const points = `${ec},${ec} ${ec},${l - ec} ${w - ec},${l - ec} ${w - ec},${cl + ec} ${
                                w - cw - ec
                              },${cl + ec} ${w - cw - ec},${ec}`;
                              return (
                                <polygon
                                  points={points}
                                  fill="none"
                                  stroke="#64748b"
                                  strokeWidth={strokeW}
                                  strokeDasharray={dash}
                                />
                              );
                            } else if (siteShape === 'u-shape') {
                              const cx1 = (w - cw) / 2;
                              const cx2 = cx1 + cw;
                              const points = `${ec},${ec} ${ec},${l - ec} ${w - ec},${l - ec} ${w - ec},${ec} ${
                                cx2 + ec
                              },${ec} ${cx2 + ec},${cl + ec} ${cx1 - ec},${cl + ec} ${cx1 - ec},${ec}`;
                              return (
                                <polygon
                                  points={points}
                                  fill="none"
                                  stroke="#64748b"
                                  strokeWidth={strokeW}
                                  strokeDasharray={dash}
                                />
                              );
                            }
                            return (
                              <rect
                                x={ec}
                                y={ec}
                                width={calculations.availableWidth}
                                height={calculations.availableLength}
                                fill="none"
                                stroke="#64748b"
                                strokeWidth={strokeW}
                                strokeDasharray={dash}
                              />
                            );
                          })()}

                        {/* 繪製模組 */}
                        {calculations.panelsData.map(panel => {
                          if (!panel.isActive && siteShape !== 'custom') return null;

                          return (
                            <g
                              key={panel.id}
                              onClick={() => togglePanel(panel.id)}
                              className={
                                siteShape === 'custom'
                                  ? 'cursor-pointer hover:opacity-70 transition-opacity duration-150'
                                  : ''
                              }
                            >
                              {panel.isActive ? (
                                <>
                                  <rect
                                    x={panel.x}
                                    y={panel.y}
                                    width={panel.w}
                                    height={panel.h}
                                    fill="#2563eb"
                                    stroke="#1e3a8a"
                                    strokeWidth={Math.max(0.02, siteWidth * 0.001)}
                                    rx={Math.max(0.01, siteWidth * 0.0005)}
                                  />
                                  <line
                                    x1={panel.x + panel.w * 0.33}
                                    y1={panel.y}
                                    x2={panel.x + panel.w * 0.33}
                                    y2={panel.y + panel.h}
                                    stroke="#60a5fa"
                                    strokeWidth={Math.max(0.01, siteWidth * 0.0005)}
                                    opacity="0.5"
                                  />
                                  <line
                                    x1={panel.x + panel.w * 0.66}
                                    y1={panel.y}
                                    x2={panel.x + panel.w * 0.66}
                                    y2={panel.y + panel.h}
                                    stroke="#60a5fa"
                                    strokeWidth={Math.max(0.01, siteWidth * 0.0005)}
                                    opacity="0.5"
                                  />
                                </>
                              ) : (
                                siteShape === 'custom' && (
                                  <rect
                                    x={panel.x}
                                    y={panel.y}
                                    width={panel.w}
                                    height={panel.h}
                                    fill="rgba(255, 255, 255, 0.45)"
                                    stroke="#94a3b8"
                                    strokeWidth={Math.max(0.02, siteWidth * 0.001)}
                                    strokeDasharray={String(Math.max(0.1, siteWidth * 0.005))}
                                    rx={Math.max(0.01, siteWidth * 0.0005)}
                                  />
                                )
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  ) : (
                    <div className="text-slate-400">請輸入有效的場地尺寸</div>
                  )}
                </div>
              </div>
            )}

            {/* 結構剖面示意圖 (對應六大產品之剖面示意) */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex justify-between items-center">
                <h3 className="font-bold text-slate-800 text-sm">
                  剖面結構示意圖 — {currentProductSpec.code}. {currentProductSpec.name}
                </h3>
                <span className="text-xs text-slate-500">實際結構依現場條件、法規與結構計算調整</span>
              </div>
              <div className="p-4 flex items-center justify-center bg-slate-50 min-h-[220px]">
                <svg viewBox="0 0 100 50" className="w-full max-h-[240px]">
                  <line x1="5" y1="44" x2="95" y2="44" stroke="#94a3b8" strokeWidth="1" />
                  {renderProductCrossSection()}
                </svg>
              </div>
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
