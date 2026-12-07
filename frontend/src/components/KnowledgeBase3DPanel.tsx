import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, ExternalLink, Layers, Sparkles, X } from 'lucide-react';
import SolarSite3DView, { type PanelItem2D, type ProductTypeId } from './SolarSite3DView';
import type { SolarProductSpec } from '../pages/SolarModuleSim';
import {
  ENGINEERING_DISCIPLINES,
  type EngineeringDisciplineId,
} from './EngineeringDiscipline3DModal';

export const SCENE_3D_PRESET_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: '自動（依產品類型預設 3D 參數模型）' },
  { value: 'sport_shili_156kw', label: '風雨球場｜嵵裡國小 156.75kWp（22m無中柱雙坡）' },
  { value: 'sport_zhongxiao_glb', label: '風雨球場｜永康忠孝公園 151.725kWp（含 8 步施工動畫 SOP）' },
  { value: 'gm_houli_2015kw', label: '地面型｜台中后里牛稠坑 2,015kWp（山坡地單雙柱）' },
  { value: 'gm_houliao_33kw_glb', label: '地面型｜澎湖後寮國小停車場 33kWp（Blender 1:1）' },
  { value: 'rc_porsche_406kw', label: '屋頂棚架型｜台南保時捷中心 406.35kWp（W型雙山形）' },
  { value: 'rf_xinshi_496kw', label: '屋頂平舖型｜台南新市三廠 496.78kWp（四棟廠房）' },
  { value: 'agri_neimen_434kw_glb', label: '農電共生｜高雄內門永吉段農棚 434kWp（Blender 1:1）' },
];

interface KnowledgeBase3DPanelProps {
  productSpec: SolarProductSpec;
  templateId?: string;
  templateName?: string;
  scene3DPreset?: string;
  capacityKw?: string;
  structureType?: string;
  variant: 'full' | 'drawer';
  onCloseDrawer?: () => void;
  onOpenDiscipline3D: (disc: EngineeringDisciplineId) => void;
}

const buildDefaultPanels = (w: number, l: number): PanelItem2D[] => {
  const pw = 1.134;
  const ph = 2.278;
  const gap = 0.03;
  const margin = 0.6;
  const cols = Math.max(1, Math.floor((w - margin * 2) / (pw + gap)));
  const rows = Math.max(1, Math.floor((l - margin * 2) / (ph + gap)));
  const startX = -((cols * (pw + gap) - gap) / 2);
  const startY = -((rows * (ph + gap) - gap) / 2);
  const items: PanelItem2D[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      items.push({
        id: `kb_p_${r}_${c}`,
        x: startX + c * (pw + gap),
        y: startY + r * (ph + gap),
        w: pw,
        h: ph,
        isActive: true,
        isCutout: false,
      });
    }
  }
  return items;
};

const KnowledgeBase3DPanel: React.FC<KnowledgeBase3DPanelProps> = ({
  productSpec,
  templateId,
  templateName,
  scene3DPreset,
  capacityKw,
  structureType,
  variant,
  onCloseDrawer,
  onOpenDiscipline3D,
}) => {
  const navigate = useNavigate();

  const siteW = productSpec.id === 'sport_court' ? 22 : productSpec.id === 'ground_mount' ? 40 : 28;
  const siteL = productSpec.id === 'sport_court' ? 32 : productSpec.id === 'ground_mount' ? 50 : 36;
  const panelsData = useMemo(() => buildDefaultPanels(siteW, siteL), [siteW, siteL]);
  const totalCapacityKW = Math.round(panelsData.length * 0.55 * 100) / 100;

  const simUrl =
    templateId && templateId !== 'ALL'
      ? `/simulators/solar?product=${productSpec.id}&template=${encodeURIComponent(templateId)}`
      : `/simulators/solar?product=${productSpec.id}`;

  return (
    <div
      className={`flex flex-col bg-white border border-slate-200 overflow-hidden ${
        variant === 'full' ? 'rounded-2xl shadow-sm' : 'h-full rounded-l-2xl shadow-2xl'
      }`}
    >
      {/* 精簡 3D 控制標題列 */}
      <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-[11px] font-bold">
              <Box size={12} /> 3D 建模即時演示
            </span>
            <h3 className="font-bold text-sm truncate">
              {templateName || `${productSpec.code}. ${productSpec.name}`}
            </h3>
          </div>
          {(capacityKw || structureType) && (
            <p className="text-[11px] text-slate-300 mt-0.5 truncate">
              {[capacityKw, structureType].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate(simUrl)}
            className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
            title="前往完整參數化 3D 排佈模擬器"
          >
            <ExternalLink size={12} /> 參數模擬器
          </button>
          {variant === 'drawer' && onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              title="收合 3D 對照抽屜"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* 三大工程專業（土木 / 鋼構 / 機電）3D 詳圖快捷切換條 */}
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <span className="text-slate-500 font-semibold flex items-center gap-1.5">
          <Layers size={13} className="text-indigo-500" />
          工程工項 3D 詳圖演示：
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {ENGINEERING_DISCIPLINES.map(d => (
            <button
              key={d.id}
              type="button"
              onClick={() => onOpenDiscipline3D(d.id)}
              className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-indigo-400 hover:text-indigo-700 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer"
            >
              {d.id === 'CIVIL' ? '🧱' : d.id === 'STEEL' ? '🏗️' : '⚡'} {d.name}
            </button>
          ))}
        </div>
      </div>

      {/* 內嵌真實 3D WebGL 畫布 */}
      <div
        className={`relative w-full flex flex-col ${
          variant === 'full' ? 'min-h-[660px]' : 'flex-1 min-h-[560px] overflow-y-auto'
        }`}
      >
        <SolarSite3DView
          productType={productSpec.id as ProductTypeId}
          activeTemplatePreset={scene3DPreset}
          siteWidth={siteW}
          siteLength={siteL}
          edgeClearance={0.5}
          siteShape="rectangle"
          cutoutWidth={0}
          cutoutLength={0}
          dripHeight={productSpec.defaultDripHeight || 4.5}
          tiltAngle={productSpec.defaultTiltAngle || 6}
          slopeType={productSpec.defaultSlopeType || 'gable'}
          buildingHeight={productSpec.defaultBuildingHeight || 0}
          groundMountStyle={productSpec.defaultGroundStyle || 'rows'}
          panelsData={panelsData}
          totalPanels={panelsData.length}
          totalCapacityKW={totalCapacityKW}
        />
      </div>

      {scene3DPreset === 'sport_zhongxiao_glb' && (
        <div className="px-4 py-2 bg-indigo-50 border-t border-indigo-200 text-[11px] text-indigo-800 font-semibold flex items-center gap-1.5 shrink-0">
          <Sparkles size={13} className="text-indigo-600 shrink-0" />
          提示：可於上方 3D 畫布工具列點擊「施工動畫 SOP」播放永康忠孝公園 8 階段機具與工班動畫。
        </div>
      )}
    </div>
  );
};

export default KnowledgeBase3DPanel;
