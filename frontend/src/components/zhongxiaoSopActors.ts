import * as THREE from 'three';

export interface WorkerActor {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  role: 'worker' | 'supervisor' | 'rigger';
  action:
    | 'survey'
    | 'walk_patrol'
    | 'tie_rebar'
    | 'pour_concrete'
    | 'signal_crane'
    | 'bolt_overhead'
    | 'install_roof'
    | 'carry_pv'
    | 'wire_panel'
    | 'paint_court';
  basePos: THREE.Vector3;
  baseRotY: number;
  phase: number;
  stepMin: number;
  stepMax: number;
}

export interface ZhongxiaoSopActorRig {
  root: THREE.Group;
  excavator: {
    group: THREE.Group;
    upperCab: THREE.Group;
    boom: THREE.Group;
    stick: THREE.Group;
    bucket: THREE.Group;
  };
  mixerTruck: {
    group: THREE.Group;
    drum: THREE.Group;
    pourStream: THREE.Mesh;
  };
  crane25T: {
    group: THREE.Group;
    turret: THREE.Group;
    boomPivot: THREE.Group;
    cable: THREE.Mesh;
    hookGroup: THREE.Group;
    beamPayload: THREE.Mesh;
    roofPayload: THREE.Mesh;
  };
  scissorLifts: Array<{
    group: THREE.Group;
    platform: THREE.Group;
    scissorX: THREE.Group;
    stepMin: number;
    stepMax: number;
    targetH: number;
  }>;
  totalStation: THREE.Group;
  paintMachine: THREE.Group;
  workers: WorkerActor[];
  update: (active: boolean, step: number, timeSec: number, stepElapsedSec: number) => void;
  dispose: () => void;
}

function makeMat(color: number, roughness = 0.55, metalness = 0.15) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/**
 * Create an articulated 1.72m construction worker with safety helmet, reflective vest,
 * limbs, and optional handheld tool/wand.
 */
function createWorker(
  role: WorkerActor['role'],
  action: WorkerActor['action'],
  basePos: THREE.Vector3,
  baseRotY: number,
  phase: number,
  stepMin: number,
  stepMax: number
): WorkerActor {
  const root = new THREE.Group();
  root.position.copy(basePos);
  root.rotation.y = baseRotY;

  const skinMat = makeMat(0xf1c29b, 0.7, 0.0);
  const pantsMat = makeMat(0x1e3a5f, 0.85, 0.0);
  const bootMat = makeMat(0x262626, 0.75, 0.1);
  const vestColor = role === 'rigger' ? 0xff5a1f : role === 'supervisor' ? 0x38bdf8 : 0xeab308;
  const helmetColor = role === 'rigger' ? 0xdc2626 : role === 'supervisor' ? 0xf8fafc : 0xfacc15;
  const vestMat = makeMat(vestColor, 0.5, 0.05);
  const stripeMat = makeMat(0xe2e8f0, 0.25, 0.45);
  const helmetMat = makeMat(helmetColor, 0.3, 0.1);
  const shirtMat = makeMat(0x334155, 0.8, 0.0);

  // Legs (pivot at hip Y = 0.88)
  const makeLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.88, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.78, 0.16), pantsMat);
    thigh.position.y = -0.39;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.24), bootMat);
    boot.position.set(0, -0.81, 0.04);
    boot.castShadow = true;
    leg.add(thigh, boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);
  root.add(leftLeg, rightLeg);

  // Torso (pivot at waist Y = 0.88)
  const torso = new THREE.Group();
  torso.position.set(0, 0.88, 0);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), vestMat);
  chest.position.y = 0.28;
  chest.castShadow = true;
  // Reflective safety stripes
  const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.435, 0.05, 0.25), stripeMat);
  stripe1.position.y = 0.20;
  const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.435, 0.05, 0.25), stripeMat);
  stripe2.position.y = 0.36;
  torso.add(chest, stripe1, stripe2);

  // Head + Safety Helmet
  const head = new THREE.Group();
  head.position.set(0, 0.60, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), skinMat);
  skull.position.y = 0.10;
  skull.castShadow = true;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  dome.position.y = 0.13;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.02, 12), helmetMat);
  brim.position.set(0, 0.14, 0.02);
  head.add(skull, dome, brim);
  torso.add(head);

  // Arms (pivot at shoulder Y = 0.50)
  const makeArm = (xOff: number, isRight: boolean) => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 0.50, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.54, 0.12), shirtMat);
    sleeve.position.y = -0.25;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.10), skinMat);
    hand.position.y = -0.54;
    arm.add(sleeve, hand);

    // Role/Action props
    if (action === 'signal_crane') {
      const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8), makeMat(0xff4500, 0.3, 0.1));
      wand.position.set(0, -0.74, 0.06);
      arm.add(wand);
    } else if (isRight && (action === 'bolt_overhead' || action === 'install_roof')) {
      const drill = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.24), makeMat(0x0284c7, 0.4, 0.4));
      drill.position.set(0, -0.56, 0.14);
      arm.add(drill);
    } else if (isRight && action === 'pour_concrete') {
      const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 8), makeMat(0x1f2937, 0.8, 0.1));
      hose.position.set(0, -0.85, 0.25);
      hose.rotation.x = 0.4;
      arm.add(hose);
    } else if (isRight && action === 'supervisor') {
      const clipboard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.32), makeMat(0xf1f5f9, 0.6, 0.1));
      clipboard.position.set(-0.08, -0.52, 0.18);
      arm.add(clipboard);
    }
    return arm;
  };
  const leftArm = makeArm(-0.27, false);
  const rightArm = makeArm(0.27, true);
  torso.add(leftArm, rightArm);
  root.add(torso);

  return {
    root,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    role,
    action,
    basePos: basePos.clone(),
    baseRotY,
    phase,
    stepMin,
    stepMax,
  };
}

/**
 * Create a 4-axis articulated 12T Crawler Excavator (履帶小怪手)
 */
function createExcavator(): ZhongxiaoSopActorRig['excavator'] {
  const group = new THREE.Group();
  // Positioned near East-South footing pit (Three.js: X=+6.2, Y=0, Z=+10.0)
  group.position.set(5.4, 0.0, 9.8);
  group.rotation.y = Math.PI * 0.5;

  const yellowMat = makeMat(0xf59e0b, 0.38, 0.45);
  const darkMat = makeMat(0x1f2937, 0.75, 0.35);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.55 });

  // Crawler tracks
  for (const sx of [-0.95, 0.95]) {
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 3.1), darkMat);
    track.position.set(sx, 0.31, 0);
    track.castShadow = true;
    group.add(track);
  }
  const undercarriage = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 2.2), darkMat);
  undercarriage.position.y = 0.52;
  group.add(undercarriage);

  // Rotating Upper Cab
  const upperCab = new THREE.Group();
  upperCab.position.y = 0.72;
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 2.6), yellowMat);
  body.position.set(0, 0.48, -0.35);
  body.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 1.45), glassMat);
  cabin.position.set(-0.55, 1.32, 0.1);
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 1.52), yellowMat);
  cabinRoof.position.set(-0.55, 2.02, 0.1);
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.85, 0.55), darkMat);
  counterweight.position.set(0, 0.52, -1.65);
  upperCab.add(body, cabin, cabinRoof, counterweight);

  // Boom (pivot at front-right of cab)
  const boom = new THREE.Group();
  boom.position.set(0.28, 0.75, 0.75);
  const boomArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 3.4), yellowMat);
  boomArm.position.set(0, 0.95, 1.35);
  boomArm.rotation.x = -0.58;
  boomArm.castShadow = true;
  boom.add(boomArm);

  // Stick (pivot at end of boom)
  const stick = new THREE.Group();
  stick.position.set(0, 1.88, 2.72);
  const stickArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 0.28), yellowMat);
  stickArm.position.set(0, -1.0, 0.2);
  stickArm.rotation.x = 0.18;
  stickArm.castShadow = true;
  stick.add(stickArm);

  // Bucket (pivot at end of stick)
  const bucket = new THREE.Group();
  bucket.position.set(0, -2.02, 0.38);
  const bucketBody = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.58, 0.72), darkMat);
  bucketBody.position.set(0, -0.25, 0.18);
  bucketBody.castShadow = true;
  bucket.add(bucketBody);

  stick.add(bucket);
  boom.add(stick);
  upperCab.add(boom);
  group.add(upperCab);

  return { group, upperCab, boom, stick, bucket };
}

/**
 * Create Concrete Mixer Truck (預拌混凝土攪拌車 with spinning drum & pour chute)
 */
function createMixerTruck(): ZhongxiaoSopActorRig['mixerTruck'] {
  const group = new THREE.Group();
  // Positioned backing up to East-South footing (Three.js: X=+4.8, Z=+10.0)
  group.position.set(4.2, 0.0, 10.0);
  group.rotation.y = -Math.PI * 0.5;

  const whiteMat = makeMat(0xf8fafc, 0.35, 0.2);
  const stripeMat = makeMat(0x0284c7, 0.35, 0.25);
  const darkMat = makeMat(0x1f2937, 0.75, 0.3);
  const concreteMat = makeMat(0x9ca3af, 0.9, 0.0);

  // Chassis & Wheels
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.45, 7.2), darkMat);
  chassis.position.set(0, 0.72, 0);
  chassis.castShadow = true;
  group.add(chassis);
  for (const wz of [-2.4, 1.2, 2.4]) {
    for (const wx of [-1.05, 1.05]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.35, 14), darkMat);
      wheel.rotation.z = Math.PI * 0.5;
      wheel.position.set(wx, 0.52, wz);
      group.add(wheel);
    }
  }
  // Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.85, 2.0), whiteMat);
  cab.position.set(0, 1.85, -2.5);
  cab.castShadow = true;
  group.add(cab);

  // Spinning Mixer Drum
  const drum = new THREE.Group();
  drum.position.set(0, 2.15, 0.9);
  drum.rotation.x = 0.24;
  const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 4.0, 16), whiteMat);
  drumBody.rotation.x = Math.PI * 0.5;
  drumBody.castShadow = true;
  const drumBand = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.12, 0.65, 16), stripeMat);
  drumBand.rotation.x = Math.PI * 0.5;
  drumBand.position.z = 0.4;
  const fin1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 3.2), stripeMat);
  const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 3.2), stripeMat);
  drum.add(drumBody, drumBand, fin1, fin2);
  group.add(drum);

  // Rear Pour Chute + Concrete Pour Stream
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 2.4), darkMat);
  chute.position.set(0, 1.25, 4.1);
  chute.rotation.x = 0.48;
  group.add(chute);

  const pourStream = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.4, 10), concreteMat);
  pourStream.position.set(0, 0.45, 5.15);
  group.add(pourStream);

  return { group, drum, pourStream };
}

/**
 * Create Articulated 25T Mobile Crane (25噸移動式起重機 with slewing boom & hoisted beam/roof)
 */
function createMobileCrane25T(): ZhongxiaoSopActorRig['crane25T'] {
  const group = new THREE.Group();
  // South construction bay (Three.js: X=0, Z=+17.5 -> Blender Y=-17.5)
  group.position.set(0, 0, 17.2);

  const yellowMat = makeMat(0xf59e0b, 0.35, 0.45);
  const darkMat = makeMat(0x1f2937, 0.72, 0.35);
  const steelMat = makeMat(0x94a3b8, 0.32, 0.8);
  const mossRoofMat = makeMat(0x335c3d, 0.42, 0.5);

  // Truck carrier + outriggers
  const carrier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 7.8), darkMat);
  carrier.position.set(0, 0.92, 0);
  carrier.castShadow = true;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.45, 2.0), yellowMat);
  cab.position.set(0, 1.9, 2.7);
  group.add(carrier, cab);

  for (const ox of [-2.4, 2.4]) {
    for (const oz of [-2.4, 2.4]) {
      const outrigger = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.36), yellowMat);
      outrigger.position.set(ox, 0.45, oz);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.6), darkMat);
      pad.position.set(ox * 1.15, 0.22, oz);
      group.add(outrigger, pad);
    }
  }

  // Slewing Turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.55, -0.6);
  const turretBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 3.0), yellowMat);
  turretBody.position.y = 0.65;
  turretBody.castShadow = true;
  turret.add(turretBody);

  // Telescopic Boom Pivot
  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, 1.25, 0.4);
  const boomMain = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 15.5), yellowMat);
  boomMain.position.set(0, 5.2, -5.8);
  boomMain.rotation.x = 0.72;
  boomMain.castShadow = true;
  boomPivot.add(boomMain);
  turret.add(boomPivot);

  // Vertical Hoist Cable & Hook Group (hung from boom tip at local (0, 10.6, -11.4))
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 8), darkMat);
  cable.position.set(0, 8.6, -11.4);
  turret.add(cable);

  const hookGroup = new THREE.Group();
  hookGroup.position.set(0, 6.8, -11.4);
  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.45), yellowMat);
  hookGroup.add(hookBlock);

  // Sling cables
  for (const sx of [-1.6, 1.6]) {
    const sling = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 6), darkMat);
    sling.position.set(sx * 0.5, -0.85, 0);
    sling.rotation.z = sx > 0 ? 0.58 : -0.58;
    hookGroup.add(sling);
  }

  // Hoisted RH400x200 Steel Rafter Payload (Step 4)
  const beamPayload = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.40, 0.22), steelMat);
  beamPayload.position.y = -1.75;
  beamPayload.castShadow = true;
  hookGroup.add(beamPayload);

  // Hoisted Moss-Green Roof Sheet Pack Payload (Step 5)
  const roofPayload = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.28, 1.4), mossRoofMat);
  roofPayload.position.y = -1.75;
  roofPayload.castShadow = true;
  hookGroup.add(roofPayload);

  turret.add(hookGroup);
  group.add(turret);

  return { group, turret, boomPivot, cable, hookGroup, beamPayload, roofPayload };
}

/**
 * Create Elevated Scissor Lift (高空剪刀式作業車)
 */
function createScissorLift(x: number, z: number, targetH: number, stepMin: number, stepMax: number) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const blueMat = makeMat(0x0284c7, 0.4, 0.45);
  const darkMat = makeMat(0x1f2937, 0.7, 0.35);
  const yellowMat = makeMat(0xfacc15, 0.4, 0.3);

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 2.3), blueMat);
  base.position.y = 0.35;
  base.castShadow = true;
  group.add(base);

  const scissorX = new THREE.Group();
  scissorX.position.y = 0.62;
  // Simple scalable pantograph struts
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 1.8), darkMat);
  s1.position.set(-0.5, 0.5, 0);
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 1.8), darkMat);
  s2.position.set(0.5, 0.5, 0);
  scissorX.add(s1, s2);
  group.add(scissorX);

  const platform = new THREE.Group();
  platform.position.y = targetH;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 2.35), darkMat);
  platform.add(deck);
  // Safety guardrails around lift basket
  for (const gx of [-0.65, 0.65]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.35), yellowMat);
    rail.position.set(gx, 1.05, 0);
    platform.add(rail);
  }
  for (const gz of [-1.15, 1.15]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 0.05), yellowMat);
    rail.position.set(0, 1.05, gz);
    platform.add(rail);
  }
  group.add(platform);

  return { group, platform, scissorX, stepMin, stepMax, targetH };
}

export function createZhongxiaoSopActorRig(): ZhongxiaoSopActorRig {
  const root = new THREE.Group();
  root.name = 'SOP_ZX_DynamicActors_Rig';

  const excavator = createExcavator();
  const mixerTruck = createMixerTruck();
  const crane25T = createMobileCrane25T();
  const scissorLifts = [
    createScissorLift(7.6, 10.0, 5.5, 4, 4),  // East column-beam bolting lift (Step 4)
    createScissorLift(-7.6, 5.0, 5.5, 4, 4),  // West column-beam bolting lift (Step 4)
    createScissorLift(7.6, 0.0, 5.4, 7, 7),   // LED floodlight installation lift (Step 7)
  ];

  // Step 1: Total Station Tripod
  const totalStation = new THREE.Group();
  totalStation.position.set(0.0, 0.0, 8.0);
  const tripodMat = makeMat(0xf59e0b, 0.4, 0.4);
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 6), tripodMat);
    leg.position.set(Math.cos(ang) * 0.28, 0.68, Math.sin(ang) * 0.28);
    leg.rotation.z = Math.cos(ang) * 0.28;
    leg.rotation.x = -Math.sin(ang) * 0.28;
    totalStation.add(leg);
  }
  const headUnit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.20), makeMat(0x0ea5e9, 0.3, 0.4));
  headUnit.position.y = 1.45;
  totalStation.add(headUnit);

  // Step 8: Basketball Court Line-Striping / Acrylic Squeegee Machine
  const paintMachine = new THREE.Group();
  paintMachine.position.set(0, 0.05, 0);
  const paintCart = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.95), makeMat(0xfacc15, 0.4, 0.3));
  paintCart.position.y = 0.35;
  const paintBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.14), makeMat(0xf8fafc, 0.5, 0.1));
  paintBar.position.set(0, 0.06, -0.52);
  paintMachine.add(paintCart, paintBar);

  root.add(excavator.group, mixerTruck.group, crane25T.group, totalStation, paintMachine);
  scissorLifts.forEach(sl => root.add(sl.group));

  // Create Crew Workers across Steps 1..8
  const workers: WorkerActor[] = [
    // Step 1: Surveyor + Rodman + 2 Fence Installers
    createWorker('supervisor', 'survey', new THREE.Vector3(0.0, 0, 8.85), Math.PI, 0.0, 1, 1),
    createWorker('worker', 'walk_patrol', new THREE.Vector3(-9.4, 0, 10.0), 0.5, 1.2, 1, 1),
    createWorker('worker', 'walk_patrol', new THREE.Vector3(12.6, 0, -4.0), -Math.PI * 0.5, 2.4, 1, 1),
    createWorker('worker', 'walk_patrol', new THREE.Vector3(-12.6, 0, 4.0), Math.PI * 0.5, 3.7, 1, 1),

    // Step 2: 4 Rebar Workers crouching & tying F1 cages + 1 Supervisor
    createWorker('worker', 'tie_rebar', new THREE.Vector3(9.4, 0, 5.8), Math.PI, 0.0, 2, 2),
    createWorker('worker', 'tie_rebar', new THREE.Vector3(8.5, 0, 5.0), Math.PI * 0.5, 1.3, 2, 2),
    createWorker('worker', 'tie_rebar', new THREE.Vector3(-9.4, 0, 5.8), Math.PI, 2.1, 2, 2),
    createWorker('worker', 'tie_rebar', new THREE.Vector3(-8.5, 0, 10.0), -Math.PI * 0.5, 3.4, 2, 2),
    createWorker('supervisor', 'walk_patrol', new THREE.Vector3(2.2, 0, 6.0), 0.8, 0.5, 2, 2),

    // Step 3: 3 Concrete Pour/Vibrate Crew + 1 QC Cylinder Sampler
    createWorker('worker', 'pour_concrete', new THREE.Vector3(8.4, 0, 10.8), -Math.PI * 0.3, 0.0, 3, 3),
    createWorker('worker', 'pour_concrete', new THREE.Vector3(10.2, 0, 9.4), Math.PI * 0.8, 1.5, 3, 3),
    createWorker('worker', 'tie_rebar', new THREE.Vector3(9.4, 0, 5.8), Math.PI, 2.6, 3, 3),
    createWorker('supervisor', 'survey', new THREE.Vector3(6.8, 0, 12.2), Math.PI * 0.75, 0.8, 3, 3),

    // Step 4: Ground Crane Rigger (Red Helmet waving wands!) + 2 Steel Erectors on Scissor Lifts
    createWorker('rigger', 'signal_crane', new THREE.Vector3(3.6, 0, 12.5), Math.PI * 0.85, 0.0, 4, 5),
    createWorker('worker', 'bolt_overhead', new THREE.Vector3(7.6, 5.58, 10.0), Math.PI * 0.5, 0.5, 4, 4),
    createWorker('worker', 'bolt_overhead', new THREE.Vector3(-7.6, 5.58, 5.0), -Math.PI * 0.5, 1.8, 4, 4),
    createWorker('supervisor', 'walk_patrol', new THREE.Vector3(-3.5, 0, 11.5), 0.3, 2.2, 4, 4),

    // Step 5: 4 Roof Deck & Safety Rail Installers on Roof
    createWorker('worker', 'install_roof', new THREE.Vector3(4.5, 8.2, 6.0), -Math.PI * 0.5, 0.0, 5, 5),
    createWorker('worker', 'install_roof', new THREE.Vector3(4.5, 8.2, -3.0), -Math.PI * 0.5, 1.4, 5, 5),
    createWorker('worker', 'install_roof', new THREE.Vector3(-4.5, 8.2, 2.0), Math.PI * 0.5, 2.7, 5, 5),
    createWorker('worker', 'install_roof', new THREE.Vector3(-9.8, 7.6, 8.0), Math.PI * 0.5, 3.8, 5, 5),

    // Step 6: 6 PV Module Installation Crew on Both Slopes
    createWorker('worker', 'carry_pv', new THREE.Vector3(5.2, 8.35, 8.0), 0.0, 0.0, 6, 6),
    createWorker('worker', 'install_roof', new THREE.Vector3(5.2, 8.35, 1.5), -Math.PI * 0.5, 1.1, 6, 6),
    createWorker('worker', 'carry_pv', new THREE.Vector3(5.2, 8.35, -7.0), Math.PI, 2.2, 6, 6),
    createWorker('worker', 'carry_pv', new THREE.Vector3(-5.2, 8.35, 6.0), 0.0, 0.7, 6, 6),
    createWorker('worker', 'install_roof', new THREE.Vector3(-5.2, 8.35, -2.0), Math.PI * 0.5, 1.9, 6, 6),
    createWorker('worker', 'install_roof', new THREE.Vector3(-5.2, 8.35, -9.5), Math.PI * 0.5, 3.1, 6, 6),

    // Step 7: 2 Electrical Technicians at Inverter/AC-DC Cabinets + 1 Electrician on Scissor Lift (LED Lights)
    createWorker('worker', 'wire_panel', new THREE.Vector3(10.8, 0, 7.5), -Math.PI * 0.5, 0.0, 7, 7),
    createWorker('worker', 'wire_panel', new THREE.Vector3(10.8, 0, 6.1), -Math.PI * 0.5, 1.6, 7, 7),
    createWorker('worker', 'bolt_overhead', new THREE.Vector3(7.6, 5.48, 0.0), Math.PI * 0.5, 0.9, 7, 7),
    createWorker('supervisor', 'survey', new THREE.Vector3(11.6, 0, 9.2), -Math.PI * 0.75, 2.3, 7, 7),

    // Step 8: 2 Court Acrylic/Line-Striping Workers + 2 Inspection/Handover Supervisors
    createWorker('worker', 'paint_court', new THREE.Vector3(0.0, 0.05, 0.9), Math.PI, 0.0, 8, 8),
    createWorker('worker', 'walk_patrol', new THREE.Vector3(-4.2, 0.05, 5.0), 0.4, 1.5, 8, 8),
    createWorker('supervisor', 'walk_patrol', new THREE.Vector3(4.5, 0.05, 8.0), -0.6, 2.4, 8, 8),
  ];

  workers.forEach(w => root.add(w.root));

  const update = (active: boolean, step: number, timeSec: number, stepElapsedSec: number) => {
    root.visible = active;
    if (!active) return;

    // 1. Step 1 Total Station
    totalStation.visible = step === 1;

    // 2. Step 2 Excavator — 4-axis realistic digging cycle
    excavator.group.visible = step === 2;
    if (step === 2) {
      const cyc = (timeSec * 0.85) % (Math.PI * 2);
      excavator.upperCab.rotation.y = Math.sin(cyc) * 0.55;
      excavator.boom.rotation.x = Math.sin(cyc * 2) * 0.18 - 0.08;
      excavator.stick.rotation.x = Math.cos(cyc * 2) * 0.35 + 0.12;
      excavator.bucket.rotation.x = Math.sin(cyc * 2 + 0.7) * 0.55;
    }

    // 3. Step 3 Concrete Mixer Truck — spinning drum + pulsing concrete stream
    mixerTruck.group.visible = step === 3;
    if (step === 3) {
      mixerTruck.drum.rotation.z = timeSec * 2.2;
      const pulse = 0.88 + 0.16 * Math.sin(timeSec * 9.0);
      mixerTruck.pourStream.scale.set(pulse, 1.0, pulse);
    }

    // 4. Step 4 & 5: 25T Mobile Crane — slewing + hoisting steel beam / moss-green roof pack
    crane25T.group.visible = step === 4 || step === 5;
    if (step === 4 || step === 5) {
      const easeIn = Math.min(1, stepElapsedSec / 1.2);
      crane25T.turret.rotation.y = Math.sin(timeSec * 0.55) * 0.42;
      const hookY = 7.4 - easeIn * 1.4 + Math.sin(timeSec * 1.1) * 0.45;
      crane25T.hookGroup.position.y = hookY;
      const cableLen = Math.max(0.5, 10.6 - hookY);
      crane25T.cable.scale.y = cableLen;
      crane25T.cable.position.y = 10.6 - cableLen * 0.5;
      crane25T.beamPayload.visible = step === 4;
      crane25T.roofPayload.visible = step === 5;
    }

    // 5. Scissor Lifts (Step 4 & Step 7)
    scissorLifts.forEach(sl => {
      const vis = step >= sl.stepMin && step <= sl.stepMax;
      sl.group.visible = vis;
      if (vis) {
        const liftT = Math.min(1, stepElapsedSec / 1.0);
        const curH = 1.2 + (sl.targetH - 1.2) * (1 - Math.pow(1 - liftT, 3));
        sl.platform.position.y = curH;
        sl.scissorX.scale.y = Math.max(0.4, curH - 0.62);
      }
    });

    // 6. Step 8 Court Line-Striping Machine
    paintMachine.visible = step === 8;
    if (step === 8) {
      const sweepZ = Math.sin(timeSec * 0.65) * 8.5;
      paintMachine.position.set(0, 0.05, sweepZ);
    }

    // 7. Animate Every Articulated Worker Actor
    workers.forEach(w => {
      const vis = step >= w.stepMin && step <= w.stepMax;
      w.root.visible = vis;
      if (!vis) return;

      const t = timeSec * 3.2 + w.phase;
      // Reset base transforms
      w.root.position.copy(w.basePos);
      w.root.rotation.y = w.baseRotY;
      w.torso.rotation.set(0, 0, 0);
      w.head.rotation.set(0, 0, 0);
      w.leftArm.rotation.set(0, 0, 0);
      w.rightArm.rotation.set(0, 0, 0);
      w.leftLeg.rotation.set(0, 0, 0);
      w.rightLeg.rotation.set(0, 0, 0);

      switch (w.action) {
        case 'walk_patrol': {
          const walkOffset = Math.sin(timeSec * 0.7 + w.phase) * 2.8;
          const dir = Math.cos(timeSec * 0.7 + w.phase) >= 0 ? 0 : Math.PI;
          w.root.position.z = w.basePos.z + walkOffset;
          w.root.rotation.y = w.baseRotY + dir;
          w.leftLeg.rotation.x = Math.sin(t * 1.4) * 0.55;
          w.rightLeg.rotation.x = -Math.sin(t * 1.4) * 0.55;
          w.leftArm.rotation.x = -Math.sin(t * 1.4) * 0.45;
          w.rightArm.rotation.x = Math.sin(t * 1.4) * 0.45;
          break;
        }
        case 'survey': {
          w.torso.rotation.x = 0.14;
          w.head.rotation.y = Math.sin(timeSec * 0.9 + w.phase) * 0.35;
          w.leftArm.rotation.x = -0.65;
          w.rightArm.rotation.x = -0.85 + Math.sin(t) * 0.12;
          break;
        }
        case 'tie_rebar': {
          // Crouching & tying rebar with alternating hands
          w.root.position.y = w.basePos.y - 0.28;
          w.torso.rotation.x = 0.78 + Math.sin(t * 0.5) * 0.08;
          w.leftLeg.rotation.x = -0.45;
          w.rightLeg.rotation.x = -0.45;
          w.leftArm.rotation.x = -0.85 + Math.sin(t * 1.8) * 0.28;
          w.rightArm.rotation.x = -0.85 - Math.sin(t * 1.8) * 0.28;
          break;
        }
        case 'pour_concrete': {
          w.torso.rotation.x = 0.26;
          w.rightArm.rotation.x = -0.75 + Math.sin(t * 3.5) * 0.15;
          w.leftArm.rotation.x = -0.55;
          w.torso.rotation.y = Math.sin(timeSec * 1.2 + w.phase) * 0.25;
          break;
        }
        case 'signal_crane': {
          // Overhead rigger waving both orange signal wands!
          w.head.rotation.x = -0.45;
          w.leftArm.rotation.z = -2.35 + Math.sin(t * 1.6) * 0.45;
          w.rightArm.rotation.z = 2.35 - Math.sin(t * 1.6) * 0.45;
          break;
        }
        case 'bolt_overhead': {
          // Standing on scissor lift bolting overhead steel / LED lights
          const liftT = Math.min(1, stepElapsedSec / 1.0);
          const liftY = 1.28 + (w.basePos.y - 1.28) * (1 - Math.pow(1 - liftT, 3));
          w.root.position.y = liftY;
          w.head.rotation.x = -0.25;
          w.rightArm.rotation.x = -1.65 + Math.sin(t * 2.4) * 0.22;
          w.leftArm.rotation.x = -1.25;
          break;
        }
        case 'install_roof': {
          // Bent over roof deck fastening moss-green sheets / PV clamps
          w.torso.rotation.x = 0.55;
          w.rightArm.rotation.x = -0.95 + Math.sin(t * 2.5) * 0.22;
          w.leftArm.rotation.x = -0.70;
          break;
        }
        case 'carry_pv': {
          const shift = Math.sin(timeSec * 0.8 + w.phase) * 1.6;
          w.root.position.z = w.basePos.z + shift;
          w.leftLeg.rotation.x = Math.sin(t * 1.3) * 0.4;
          w.rightLeg.rotation.x = -Math.sin(t * 1.3) * 0.4;
          w.leftArm.rotation.x = -0.95;
          w.rightArm.rotation.x = -0.95;
          break;
        }
        case 'wire_panel': {
          w.torso.rotation.x = 0.12;
          w.leftArm.rotation.x = -1.15 + Math.sin(t * 1.5) * 0.18;
          w.rightArm.rotation.x = -1.25 + Math.cos(t * 1.8) * 0.22;
          break;
        }
        case 'paint_court': {
          const sweepZ = Math.sin(timeSec * 0.65) * 8.5;
          const movingNeg = Math.cos(timeSec * 0.65) < 0;
          w.root.position.set(0, 0.05, sweepZ + (movingNeg ? 0.95 : -0.95));
          w.root.rotation.y = movingNeg ? Math.PI : 0;
          w.torso.rotation.x = 0.22;
          w.leftArm.rotation.x = -0.85;
          w.rightArm.rotation.x = -0.85;
          w.leftLeg.rotation.x = Math.sin(t * 1.3) * 0.45;
          w.rightLeg.rotation.x = -Math.sin(t * 1.3) * 0.45;
          break;
        }
      }
    });
  };

  const dispose = () => {
    root.traverse(obj => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach(mt => mt.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
  };

  return {
    root,
    excavator,
    mixerTruck,
    crane25T,
    scissorLifts,
    totalStation,
    paintMachine,
    workers,
    update,
    dispose,
  };
}

/**
 * Best close-up camera focus for each of the 8 SOP construction steps
 */
export const ZHONGXIAO_SOP_CAMERA_FOCUS: Record<number, { pos: [number, number, number]; target: [number, number, number] }> = {
  1: { pos: [20, 14, 28], target: [0, 2.0, 4] },        // 1.8m fence, staging area & surveyor
  2: { pos: [14, 7.5, 19], target: [7.5, 1.0, 8.0] },   // Excavator digging + rebar crew tying F1
  3: { pos: [14, 7.5, 20], target: [7.2, 1.2, 9.8] },   // Spinning concrete mixer truck pouring
  4: { pos: [18, 12.5, 29], target: [1.5, 5.5, 10.0] }, // 25T crane hoisting beam + scissor lifts + rigger
  5: { pos: [20, 15.5, 24], target: [0, 7.2, 3.0] },    // Moss-green 760 roof deck + 90cm safety rail crew
  6: { pos: [19, 16.0, 21], target: [0, 8.0, 0.0] },    // 6-person roof crew installing 255 PV modules
  7: { pos: [19, 7.0, 14], target: [9.5, 2.8, 5.5] },   // Inverter/AC-DC wiring crew + LED scissor lift
  8: { pos: [22, 13.5, 26], target: [0, 3.2, 0.0] },    // Court line striping + completed handover
};
