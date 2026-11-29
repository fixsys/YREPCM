import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Camera, Eye, Play, Pause, Layers, Zap, Maximize2, Minimize2 } from 'lucide-react';

export type ProductTypeId =
  | 'fish_outdoor'
  | 'fish_indoor'
  | 'sport_court'
  | 'roof_canopy'
  | 'roof_flush'
  | 'ground_mount';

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
}: SolarSite3DProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentGroupRef = useRef<THREE.Group | null>(null);
  const animFrameRef = useRef<number>(0);

  const [autoRotate, setAutoRotate] = useState(false);
  const [showStructure, setShowStructure] = useState(true);
  const [showMepAndRoof, setShowMepAndRoof] = useState(true);
  const [showEnvironment, setShowEnvironment] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cssFullscreenFallback, setCssFullscreenFallback] = useState(false);
  // 屋頂平鋪型專屬模式：'master_4bldgs' = 新市三廠四棟廠房 496.78kWp 標準母版全景 3D 演示；'custom_single' = 依左側自訂尺寸單棟即時模擬
  const [roofFlushSceneMode, setRoofFlushSceneMode] = useState<'master_4bldgs' | 'custom_single'>('master_4bldgs');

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
    scene.fog = new THREE.FogExp2(0xeaf2f8, 0.0022);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 2000);
    const maxDim = Math.max(W, L);
    camera.position.set(maxDim * 1.05, maxDim * 0.75, maxDim * 1.15);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.01;
    controls.minDistance = 3;
    controls.maxDistance = 800;
    controls.target.set(0, 3.2, 0);
    controlsRef.current = controls;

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
      if (controlsRef.current) {
        controlsRef.current.update();
      }
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    };
    animate();

    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      resizeObserver.disconnect();
      cancelAnimationFrame(animFrameRef.current);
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

  // Auto-adjust camera distance nicely when switching productType or roofFlushSceneMode
  useEffect(() => {
    if (!cameraRef.current || !controlsRef.current) return;
    if (productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs') {
      controlsRef.current.target.set(0, 6.5, 0);
      cameraRef.current.position.set(58, 42, 68);
    } else {
      const maxDim = Math.max(W, L);
      const targetY = productType === 'roof_canopy' || productType === 'roof_flush' ? bldgH * 0.7 : 3.2;
      controlsRef.current.target.set(0, targetY, 0);
      cameraRef.current.position.set(maxDim * 0.95, maxDim * 0.65 + targetY, maxDim * 1.05);
    }
    controlsRef.current.update();
  }, [productType, roofFlushSceneMode]);

  // Rebuild 3D geometry whenever parameters or layout change
  useEffect(() => {
    const group = contentGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0] as any;
      group.remove(child);
      if (child.geometry) child.geometry.dispose();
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

    // Base surrounding ground plane
    const pad = Math.max(W, L) * 0.8 + 12;
    const worldGroundGeo = new THREE.PlaneGeometry(W + pad * 2, L + pad * 2);
    worldGroundGeo.rotateX(-Math.PI / 2);
    const worldGroundMat = new THREE.MeshStandardMaterial({
      color: productType === 'ground_mount' || productType === 'sport_court' || productType === 'fish_outdoor' ? 0x86efac : 0xcbd5e1,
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

          rowsByY.forEach(rowPanels => {
            if (rowPanels.length === 0) return;
            const minX = Math.min(...rowPanels.map(p => p.x));
            const maxX = Math.max(...rowPanels.map(p => p.x + p.w));
            const y0 = rowPanels[0].y;
            const ph = rowPanels[0].h;

            const lowH = clearH;
            const highH = clearH + ph * Math.sin(tiltRad);
            const zFront = y0 + ph * 0.82 - L / 2;
            const zBack = y0 + ph * 0.18 - L / 2;

            const postStep = Math.max(2.5, (maxX - minX) / Math.max(1, Math.ceil((maxX - minX) / 3.5)));
            for (let px = minX + 0.3; px <= maxX - 0.1; px += postStep) {
              const x3d = px - W / 2;
              const pierF = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.35), pierMat);
              pierF.position.set(x3d, 0.15, zFront);
              const postF = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, lowH, 8), steelMat);
              postF.position.set(x3d, lowH / 2, zFront);

              const pierB = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.35), pierMat);
              pierB.position.set(x3d, 0.15, zBack);
              const postB = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, highH, 8), steelMat);
              postB.position.set(x3d, highH / 2, zBack);

              const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, ph * 0.95), steelMat);
              rafter.position.set(x3d, (lowH + highH) / 2 - 0.04, y0 + ph / 2 - L / 2);
              rafter.rotation.x = tiltRad;

              group.add(pierF, postF, pierB, postB, rafter);
            }

            const rowSpan = maxX - minX;
            const purlin1 = new THREE.Mesh(new THREE.BoxGeometry(rowSpan, 0.06, 0.06), steelMat);
            purlin1.position.set((minX + maxX) / 2 - W / 2, lowH + (highH - lowH) * 0.25, zFront);
            const purlin2 = new THREE.Mesh(new THREE.BoxGeometry(rowSpan, 0.06, 0.06), steelMat);
            purlin2.position.set((minX + maxX) / 2 - W / 2, lowH + (highH - lowH) * 0.75, zBack);
            group.add(purlin1, purlin2);
          });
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
    roofFlushSceneMode,
  ]);

  const setCameraPreset = (
    preset: 'iso' | 'front' | 'side' | 'top' | 'ladder' | 'rf_mep' | 'rf_vent' | 'rf_cd'
  ) => {
    if (!cameraRef.current || !controlsRef.current) return;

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
            <button
              type="button"
              onClick={() => setCameraPreset('ladder')}
              className="px-2.5 py-1 rounded bg-amber-500/90 hover:bg-amber-400 text-slate-950 transition-colors font-extrabold cursor-pointer"
            >
              🪜 爬梯與走道特寫
            </button>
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
          <button
            type="button"
            onClick={() => setShowStructure(v => !v)}
            className={`px-2 py-1 rounded flex items-center gap-1 transition-colors font-medium cursor-pointer ${
              showStructure ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Layers size={13} /> {productType === 'roof_flush' ? 'C75支架/轉折平台/爬梯' : 'Tekla 鋼構與平台'}
          </button>
          {(productType === 'sport_court' || productType === 'roof_flush') && (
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
                : '浪板/母索/機電表箱'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowEnvironment(v => !v)}
            className={`px-2 py-1 rounded flex items-center gap-1 transition-colors font-medium cursor-pointer ${
              showEnvironment ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            場域環境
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

      {/* Bottom Floating Info Overlay */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none text-xs">
        <div className="bg-slate-900/75 backdrop-blur-md text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700/70">
          操作提示：滑鼠<strong>左鍵拖曳</strong>旋轉視角 · <strong>右鍵拖曳</strong>平移 · <strong>滾輪</strong>縮放
          {productType === 'sport_court' && (
            <span className="ml-2 text-amber-300 font-bold">
              （已套用嵵裡國小母版：22m無中柱雙坡大梁+H10斜隅+14座防撞墊+4.5m設備平台+護籠爬梯+CT表箱）
            </span>
          )}
          {productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs' && (
            <span className="ml-2 text-amber-300 font-bold">
              （已套用新市三廠母版：A/B/C/D四棟廠房842片+B棟6通風球避讓+2座11m高空+5.825m轉折爬梯平台+跨車道埋管+6台逆變器）
            </span>
          )}
        </div>
        <div className="bg-slate-900/80 backdrop-blur-md text-white px-3.5 py-1.5 rounded-lg border border-slate-700/70 flex items-center gap-3 font-medium">
          {productType === 'roof_flush' && roofFlushSceneMode === 'master_4bldgs' ? (
            <>
              <span>場域：A/B/C/D 四棟廠房 (54m × 86m)</span>
              <span className="text-slate-400">|</span>
              <span className="text-sky-400">模組：842 片 (590Wp)</span>
              <span className="text-slate-400">|</span>
              <span className="text-amber-400 font-bold">總容量：496.78 kWp (&lt;500kW)</span>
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
