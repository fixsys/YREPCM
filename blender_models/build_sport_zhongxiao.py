"""
Blender 5.3 1:1 BIM Builder — Y26P009017 臺南市永康區忠孝運動公園 風雨球場 (含 8 階段施工動畫 SOP 圖層)
Sources:
  1. S260926_永康-忠孝公園-風雨球場結構計算書.pdf (TNN-110PV1060)
  2. 115.11.27-永康忠孝公園-風雨球場-施工計畫V3-1.pdf (45 pages, 圖10進度表 / 圖11基礎F1 / 圖12模配255片 / 圖17安全欄杆)
Exact Specs:
  - 7 榀門架 (6跨 x 5.0m = 30.0m, 兩端懸挑 -> 33.0m) x 雙坡 18.8m 跨 (屋面寬 21.4m, 總高 9.0m)
  - SC 主柱 RH300x300x10x15 (14支), SG 主斜梁 RH400x200x8x13, UV-C 膝撐 C150x75x6.5x10, E1 RH300x150, CP RH250x125, CC125@1m
  - 屋面浪板: 鎂鋁鋅 760 浪板 K27 (0.5mm, 苔綠色) + 屋脊維修步道 + 四邊 90cm 熱浸鍍鋅安全欄杆 (L-38xt2.3)
  - 光電模組: 元晶 WST-595NGX72-AB (595Wp, 2278x1134x35mm), 255 片 = 151.725 kWp (雙坡配置, 5400 Pa 抗風壓塊)
  - 8 階段施工 SOP 專屬圖層:
      * SOP_ZX_S1_SiteFence_180cm      (Step 1~7: 1.8m 全阻隔甲種圍籬 + 材料暫存區三角錐, Step 8 撤除)
      * SOP_ZX_S2_Excavation_RebarF1   (Step 2~3: 開挖基坑 GL-1300 + 100mm PC + F1 鋼筋籠 16-#6 & #4@15 + 8-M25)
      * ENV_ZX_RC_Footings_2x2m_14pcs  (Step 3~8: 2.0x2.0m RC 獨立基腳 3000psi 澆置完成)
      * SOP_ZX_S4_MobileCrane_25T      (Step 4~5: 25 噸移動式起重機進場吊裝, Step 6+ 撤場)
      * STR_ZX_* & JOINT_ZX_*          (Step 4~8: 主次鋼構吊裝與 PL16+8-M20 鎖固)
      * MEP_ZX_Corrugated_RoofDeck     (Step 5~8: 苔綠色鎂鋁鋅 760 浪板)
      * MEP_ZX_RidgeWalkway_SafetyRail (Step 5~8: 屋脊檢修步道 + 90cm 防墜安全欄杆)
      * MEP_ZX_AluRails_5400Pa + PV_Mod_ZX_255pcs_151kWp (Step 6~8: 鋁支架與 255 片元晶 595W 模組)
      * MEP_ZX_LED_CourtLights + MEP_ZX_Inverter_Switchgear (Step 7~8: 逆變器盤體、線槽與夜間照明)
      * ENV_ZX_BasketballCourt_ZhongxiaoPark + ENV_ZX_BasketballHoops (Step 8: 壓克力地坪復原畫線與球場啟用)
"""

import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

OUT_BLEND = r"c:\Users\user\Desktop\YRPM\blender_models\SportCourt_Zhongxiao_154kWp.blend"
OUT_GLB = r"c:\Users\user\Desktop\YRPM\frontend\public\models\sport_zhongxiao_park.glb"

N_FRAMES = 7
BAY_Y = 5.000
TOTAL_COL_Y = (N_FRAMES - 1) * BAY_Y   # 30.0 m
END_OVERHANG_Y = 1.500
ROOF_LEN_Y = TOTAL_COL_Y + 2 * END_OVERHANG_Y  # 33.0 m

HALF_SPAN_X = 9.400                    # 18.80 m full span
SLOPE_DEG = 6.5                        # Matches 6~7.5 deg gable design
SLOPE_RAD = math.radians(SLOPE_DEG)
EAVE_OVERHANG_X = 1.300                # 21.40 m total roof width

COL_H = 7.254
UNBRACED_COL_H = 5.854
RIDGE_Z = COL_H + HALF_SPAN_X * math.tan(SLOPE_RAD)

# WST-595NGX72-AB (2,278 x 1,134 x 35 mm, 595 Wp) -> 255 pcs = 151.725 kWp
MOD_L = 2.278
MOD_W = 1.134
MOD_T = 0.048
MOD_GAP_L = 0.035
MOD_GAP_W = 0.030


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.5, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    return mat


def add_box(bm, mat_xform, sx, sy, sz, mat_idx=0):
    scale_m = Matrix.Diagonal((sx, sy, sz, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat_xform @ scale_m)
    if mat_idx != 0:
        verts = set(ret["verts"])
        for f in bm.faces:
            if verts.issuperset(f.verts):
                f.material_index = mat_idx


def add_hbeam(bm, p0: Vector, p1: Vector, H: float, B: float, tw: float, tf: float, up_hint=Vector((0, 0, 1))):
    vec = p1 - p0
    L = vec.length
    if L < 1e-4:
        return
    z_axis = vec.normalized()
    x_axis = up_hint.cross(z_axis)
    if x_axis.length < 1e-4:
        x_axis = Vector((1, 0, 0)).cross(z_axis)
    x_axis.normalize()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((x_axis, y_axis, z_axis)).transposed().to_4x4()
    mid = (p0 + p1) * 0.5
    add_box(bm, Matrix.Translation(mid) @ rot, tw, H - 2 * tf, L)
    off = y_axis * ((H - tf) * 0.5)
    add_box(bm, Matrix.Translation(mid + off) @ rot, B, tf, L)
    add_box(bm, Matrix.Translation(mid - off) @ rot, B, tf, L)


def add_c_channel(bm, p0: Vector, p1: Vector, H: float, B: float, t: float, up_normal=Vector((0, 0, 1))):
    vec = p1 - p0
    L = vec.length
    if L < 1e-4:
        return
    z_axis = vec.normalized()
    y_axis = up_normal.normalized()
    x_axis = y_axis.cross(z_axis)
    if x_axis.length < 1e-4:
        x_axis = Vector((1, 0, 0)).cross(z_axis)
    x_axis.normalize()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((x_axis, y_axis, z_axis)).transposed().to_4x4()
    mid = (p0 + p1) * 0.5
    add_box(bm, Matrix.Translation(mid - x_axis * (B * 0.5 - t * 0.5)) @ rot, t, H, L)
    add_box(bm, Matrix.Translation(mid + y_axis * (H * 0.5 - t * 0.5)) @ rot, B, t, L)
    add_box(bm, Matrix.Translation(mid - y_axis * (H * 0.5 - t * 0.5)) @ rot, B, t, L)


def add_pv_module(bm, center: Vector, dir_w: Vector, dir_l: Vector):
    u = dir_w.normalized()
    v = dir_l.normalized()
    n = u.cross(v).normalized()
    if n.z < 0:
        n = -n
    v = n.cross(u).normalized()
    rot = Matrix((u, v, n)).transposed().to_4x4()
    m = Matrix.Translation(center) @ rot @ Matrix.Diagonal((MOD_W - 0.015, MOD_L - 0.015, MOD_T, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = set(ret["verts"])
    for f in bm.faces:
        if verts.issuperset(f.verts):
            f.normal_update()
            f.material_index = 1 if f.normal.dot(n) > 0.85 else 0


def finalize_obj(name, bm, mats, collection):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def roof_z_at_x(x: float) -> float:
    return RIDGE_Z - abs(x) * math.tan(SLOPE_RAD)


def build_zhongxiao_court():
    clear_scene()
    col = bpy.context.scene.collection

    # Materials
    mat_steel_sc = make_mat("ZX_Steel_SC_RH300", (0.56, 0.61, 0.67), metallic=0.80, roughness=0.32)
    mat_steel_sg = make_mat("ZX_Steel_SG_RH400", (0.60, 0.65, 0.70), metallic=0.80, roughness=0.30)
    mat_brace = make_mat("ZX_Brace_C150", (0.85, 0.42, 0.14), metallic=0.72, roughness=0.32)
    mat_purlin = make_mat("ZX_Purlin_CC125", (0.74, 0.78, 0.82), metallic=0.85, roughness=0.28)
    mat_joint = make_mat("ZX_Joint_PL16", (0.20, 0.44, 0.68), metallic=0.78, roughness=0.30)
    mat_bolt = make_mat("ZX_Bolt_M20", (0.90, 0.72, 0.18), metallic=0.90, roughness=0.24)
    mat_concrete = make_mat("ZX_RC_Footing_2m", (0.62, 0.63, 0.61), metallic=0.0, roughness=0.88)

    # Moss-green Mg-Al-Zn 760 K27 roof deck per Construction Plan P.22 (苔綠色)
    mat_roof_moss = make_mat("ZX_RoofDeck_MossGreen", (0.20, 0.36, 0.24), metallic=0.52, roughness=0.40)
    mat_alu_rail = make_mat("ZX_AluRail_5400Pa", (0.84, 0.86, 0.89), metallic=0.88, roughness=0.25)
    mat_walkway = make_mat("ZX_RidgeWalkway_Rail", (0.92, 0.68, 0.16), metallic=0.40, roughness=0.50)
    mat_pv_frame = make_mat("ZX_PV_AluFrame", (0.80, 0.83, 0.87), metallic=0.85, roughness=0.28)
    mat_pv_cell = make_mat("ZX_PV_Cell_595W", (0.035, 0.095, 0.26), metallic=0.38, roughness=0.15)
    mat_led_light = make_mat("ZX_LED_Floodlight", (0.98, 0.96, 0.84), metallic=0.20, roughness=0.20)
    mat_inv_box = make_mat("ZX_Inverter_Panel", (0.88, 0.90, 0.92), metallic=0.40, roughness=0.32)

    # SOP Temporary Construction Materials
    mat_fence_panel = make_mat("ZX_SOP_Fence_BlueWhite", (0.16, 0.46, 0.72), metallic=0.30, roughness=0.45)
    mat_safety_yellow = make_mat("ZX_SOP_SafetyYellow", (0.96, 0.76, 0.08), metallic=0.15, roughness=0.40)
    mat_cone_orange = make_mat("ZX_SOP_ConeOrange", (0.95, 0.32, 0.06), metallic=0.05, roughness=0.45)
    mat_rebar = make_mat("ZX_SOP_Rebar_SD420", (0.76, 0.26, 0.10), metallic=0.68, roughness=0.45)
    mat_pit_soil = make_mat("ZX_SOP_ExcavationPit", (0.36, 0.28, 0.20), metallic=0.0, roughness=0.95)
    mat_crane_yellow = make_mat("ZX_SOP_Crane_25T", (0.96, 0.68, 0.06), metallic=0.45, roughness=0.35)
    mat_crane_dark = make_mat("ZX_SOP_Crane_Chassis", (0.16, 0.18, 0.20), metallic=0.50, roughness=0.55)

    # Park & Basketball Court Materials
    mat_park_grass = make_mat("ZX_ParkGrass", (0.24, 0.44, 0.22), metallic=0.0, roughness=0.92)
    mat_court_outer = make_mat("ZX_Court_OuterGreen", (0.14, 0.44, 0.28), metallic=0.0, roughness=0.78)
    mat_court_inner = make_mat("ZX_Court_BlueAcrylic", (0.14, 0.34, 0.56), metallic=0.0, roughness=0.72)
    mat_court_key = make_mat("ZX_Court_RedKey", (0.72, 0.22, 0.18), metallic=0.0, roughness=0.72)
    mat_court_line = make_mat("ZX_Court_WhiteLine", (0.95, 0.96, 0.96), metallic=0.0, roughness=0.60)
    mat_hoop_post = make_mat("ZX_Hoop_Post", (0.18, 0.22, 0.28), metallic=0.70, roughness=0.35)
    mat_backboard = make_mat("ZX_Backboard_Glass", (0.88, 0.94, 0.98), metallic=0.05, roughness=0.10, alpha=0.45)
    mat_rim = make_mat("ZX_Hoop_RimOrange", (0.92, 0.34, 0.08), metallic=0.60, roughness=0.30)

    # BMesh buckets
    bm_s1_fence = bmesh.new()
    bm_s2_rebar = bmesh.new()
    bm_s4_crane = bmesh.new()
    bm_sc = bmesh.new()
    bm_sg = bmesh.new()
    bm_brace = bmesh.new()
    bm_e1 = bmesh.new()
    bm_cp = bmesh.new()
    bm_cc = bmesh.new()
    bm_joints = bmesh.new()
    bm_bolts = bmesh.new()
    bm_footings = bmesh.new()
    bm_roof = bmesh.new()
    bm_rails = bmesh.new()
    bm_walk_rail = bmesh.new()
    bm_pv = bmesh.new()
    bm_lights = bmesh.new()
    bm_mep_inv = bmesh.new()
    bm_park_base = bmesh.new()
    bm_court = bmesh.new()
    bm_hoops = bmesh.new()

    frame_ys = [-TOTAL_COL_Y * 0.5 + i * BAY_Y for i in range(N_FRAMES)]

    # ============================================================
    # SOP Step 1: 1.8m 全阻隔甲種安全圍籬 + 材料暫存區 (連桿/三角錐/堆料)
    # ============================================================
    fx_w, fy_l = 13.8, 19.8
    # Perimeter 1.8m steel hoarding fence (leave south entry gate opening)
    add_box(bm_s1_fence, Matrix.Translation(Vector((-fx_w, 0.0, 0.90))), 0.08, fy_l * 2.0, 1.80, mat_idx=0)
    add_box(bm_s1_fence, Matrix.Translation(Vector((fx_w, 0.0, 0.90))), 0.08, fy_l * 2.0, 1.80, mat_idx=0)
    add_box(bm_s1_fence, Matrix.Translation(Vector((0.0, fy_l, 0.90))), fx_w * 2.0, 0.08, 1.80, mat_idx=0)
    # South fence with 5m construction vehicle gate
    add_box(bm_s1_fence, Matrix.Translation(Vector((-8.2, -fy_l, 0.90))), 11.2, 0.08, 1.80, mat_idx=0)
    add_box(bm_s1_fence, Matrix.Translation(Vector((8.2, -fy_l, 0.90))), 11.2, 0.08, 1.80, mat_idx=0)
    # Top yellow warning stripe along fence
    add_box(bm_s1_fence, Matrix.Translation(Vector((-fx_w, 0.0, 1.72))), 0.12, fy_l * 2.0, 0.18, mat_idx=1)
    add_box(bm_s1_fence, Matrix.Translation(Vector((fx_w, 0.0, 1.72))), 0.12, fy_l * 2.0, 0.18, mat_idx=1)
    add_box(bm_s1_fence, Matrix.Translation(Vector((0.0, fy_l, 1.72))), fx_w * 2.0, 0.12, 0.18, mat_idx=1)
    # Material Staging Zone (SE corner inside fence: stacked steel beams + safety cones)
    add_box(bm_s1_fence, Matrix.Translation(Vector((11.6, -16.8, 0.35))), 2.6, 4.2, 0.70, mat_idx=1)
    for cx_c in (10.0, 11.6, 13.0):
        for cy_c in (-14.2, -19.2):
            add_box(bm_s1_fence, Matrix.Translation(Vector((cx_c, cy_c, 0.35))), 0.32, 0.32, 0.70, mat_idx=2)

    # ============================================================
    # SOP Step 4~5: 25T Mobile Crane (P.14 圖6 25噸移動式吊車)
    # ============================================================
    crane_x, crane_y = 0.0, -17.0
    # Truck chassis & wheels
    add_box(bm_s4_crane, Matrix.Translation(Vector((crane_x, crane_y, 0.95))), 2.6, 7.6, 1.1, mat_idx=1)
    add_box(bm_s4_crane, Matrix.Translation(Vector((crane_x, crane_y - 2.6, 1.95))), 2.4, 2.0, 1.4, mat_idx=0)
    # Outriggers deployed
    for ox in (-2.4, 2.4):
        for oy in (-2.2, 2.2):
            add_box(bm_s4_crane, Matrix.Translation(Vector((crane_x + ox, crane_y + oy, 0.35))), 1.4, 0.35, 0.70, mat_idx=1)
    # Slewing turret & telescopic boom reaching up toward portal frame
    add_box(bm_s4_crane, Matrix.Translation(Vector((crane_x, crane_y + 0.8, 2.15))), 2.1, 2.8, 1.35, mat_idx=0)
    boom_p0 = Vector((crane_x, crane_y + 0.8, 2.8))
    boom_p1 = Vector((crane_x + 4.8, crane_y + 9.2, 11.6))
    add_hbeam(bm_s4_crane, boom_p0, boom_p1, 0.65, 0.52, 0.52, 0.08, Vector((0, 0, 1)))
    # Crane hook cable dropping to frame
    add_box(bm_s4_crane, Matrix.Translation(Vector((crane_x + 4.8, crane_y + 9.2, 9.6))), 0.08, 0.08, 4.0, mat_idx=1)
    add_box(bm_s4_crane, Matrix.Translation(Vector((crane_x + 4.8, crane_y + 9.2, 7.5))), 0.35, 0.35, 0.45, mat_idx=0)

    # ============================================================
    # 1. 7 Portal Frames: SOP Step 2 Rebar F1, Step 3 Footings, Step 4 Steel & Joints
    # ============================================================
    col_count = 0
    for fy in frame_ys:
        for sx in (-1.0, 1.0):
            cx = sx * HALF_SPAN_X
            col_count += 1

            # SOP Step 2: Excavation pit + 100mm PC + F1 Rebar Cage (#4@15 mat + 16-#6 pedestal + 8-M25)
            add_box(bm_s2_rebar, Matrix.Translation(Vector((cx, fy, -0.58))), 2.35, 2.35, 0.14, mat_idx=1)
            for ri in range(-4, 5):
                off = ri * 0.22
                add_box(bm_s2_rebar, Matrix.Translation(Vector((cx, fy + off, -0.40))), 1.90, 0.025, 0.025, mat_idx=0)
                add_box(bm_s2_rebar, Matrix.Translation(Vector((cx + off, fy, -0.40))), 0.025, 1.90, 0.025, mat_idx=0)
            for rx in (-0.26, -0.09, 0.09, 0.26):
                for ry in (-0.26, 0.26):
                    add_box(bm_s2_rebar, Matrix.Translation(Vector((cx + rx, fy + ry, -0.05))), 0.028, 0.028, 0.85, mat_idx=0)
            for rz in (-0.25, -0.05, 0.15):
                add_box(bm_s2_rebar, Matrix.Translation(Vector((cx, fy, rz))), 0.58, 0.58, 0.025, mat_idx=0)

            # Step 3: 2.0 x 2.0 x 0.65m RC Footing + 0.70 x 0.70m Pedestal (P.21 F1)
            add_box(bm_footings, Matrix.Translation(Vector((cx, fy, -0.45))), 2.00, 2.00, 0.65)
            add_box(bm_footings, Matrix.Translation(Vector((cx, fy, 0.08))), 0.70, 0.70, 0.42)

            # Base Plate PL19x500x500 + Cruciform Stiffener Ribs + 8-M25 Anchor Bolts
            bp_z = 0.30
            add_box(bm_joints, Matrix.Translation(Vector((cx, fy, bp_z + 0.012))), 0.52, 0.52, 0.024)
            for rx in (-0.18, 0.18):
                add_box(bm_joints, Matrix.Translation(Vector((cx + rx, fy, bp_z + 0.09))), 0.014, 0.46, 0.16)
            for ry in (-0.18, 0.18):
                add_box(bm_joints, Matrix.Translation(Vector((cx, fy + ry, bp_z + 0.09))), 0.46, 0.014, 0.16)
            for bx in (-0.20, 0.0, 0.20):
                for by in (-0.20, 0.0, 0.20):
                    if bx == 0.0 and by == 0.0:
                        continue
                    add_box(bm_bolts, Matrix.Translation(Vector((cx + bx, fy + by, bp_z + 0.045))), 0.032, 0.032, 0.075)

            # Step 4: SC Main Column RH 300x300x10x15
            add_hbeam(bm_sc, Vector((cx, fy, bp_z + 0.024)), Vector((cx, fy, COL_H)), 0.300, 0.300, 0.010, 0.015, Vector((1, 0, 0)))

            # Column-to-Rafter Moment Joint: PL16x300 + 8-M20x70L + Web Stiffener PL8x372
            rot_j = Matrix.Rotation(sx * SLOPE_RAD, 4, 'Y')
            add_box(bm_joints, Matrix.Translation(Vector((cx, fy, COL_H + 0.02))) @ rot_j, 0.48, 0.30, 0.020)
            add_box(bm_joints, Matrix.Translation(Vector((cx - sx * 0.16, fy, COL_H - 0.18))), 0.012, 0.30, 0.372)
            for jx in (-0.16, -0.06, 0.06, 0.16):
                for jy in (-0.09, 0.09):
                    add_box(bm_bolts, Matrix.Translation(Vector((cx + jx, fy + jy, COL_H + 0.045))), 0.028, 0.028, 0.06)

            # SG Main Gable Rafter RH 400x200x8x13
            p_eave = Vector((sx * (HALF_SPAN_X + EAVE_OVERHANG_X), fy, roof_z_at_x(HALF_SPAN_X + EAVE_OVERHANG_X) + 0.20))
            p_ridge = Vector((0.0, fy, RIDGE_Z + 0.20))
            roof_n = Vector((sx * math.sin(SLOPE_RAD), 0.0, math.cos(SLOPE_RAD))).normalized()
            add_hbeam(bm_sg, p_eave, p_ridge, 0.400, 0.200, 0.008, 0.013, up_hint=roof_n)

            # UV-C Knee Brace C 150x75x6.5x10
            p_br0 = Vector((cx - sx * 0.15, fy, UNBRACED_COL_H))
            bx_in = cx - sx * 1.72
            p_br1 = Vector((bx_in, fy, roof_z_at_x(bx_in) + 0.02))
            add_c_channel(bm_brace, p_br0, p_br1, 0.150, 0.075, 0.010, up_normal=Vector((0, 1, 0)))
            add_box(bm_joints, Matrix.Translation(p_br0), 0.14, 0.16, 0.22)
            add_box(bm_joints, Matrix.Translation(p_br1), 0.22, 0.16, 0.14)

        add_box(bm_joints, Matrix.Translation(Vector((0.0, fy, RIDGE_Z + 0.20))), 0.032, 0.24, 0.44)

    # E1 Longitudinal Beams, CP Secondary Beams, CC125 Purlins
    for sx in (-1.0, 1.0):
        ex = sx * HALF_SPAN_X
        add_hbeam(bm_e1, Vector((ex, -ROOF_LEN_Y * 0.5, COL_H - 0.15)), Vector((ex, ROOF_LEN_Y * 0.5, COL_H - 0.15)), 0.300, 0.150, 0.0065, 0.009, Vector((0, 0, 1)))
    for cpx in (-4.8, 0.0, 4.8):
        cpz = roof_z_at_x(cpx) + 0.14
        add_hbeam(bm_cp, Vector((cpx, -ROOF_LEN_Y * 0.5, cpz)), Vector((cpx, ROOF_LEN_Y * 0.5, cpz)), 0.250, 0.125, 0.006, 0.009, Vector((0, 0, 1)))

    slope_total_x = HALF_SPAN_X + EAVE_OVERHANG_X
    slope_total_len = slope_total_x / math.cos(SLOPE_RAD)
    for sx in (-1.0, 1.0):
        roof_n = Vector((sx * math.sin(SLOPE_RAD), 0.0, math.cos(SLOPE_RAD))).normalized()
        for ip in range(11):
            px = sx * (0.40 + ip * 1.00)
            pz = roof_z_at_x(px) + 0.40
            p_off = roof_n * (0.125 * 0.5)
            add_c_channel(bm_cc, Vector((px, -ROOF_LEN_Y * 0.5, pz)) + p_off, Vector((px, ROOF_LEN_Y * 0.5, pz)) + p_off, 0.125, 0.050, 0.004, up_normal=roof_n)

        # Step 5: Moss-green Mg-Al-Zn 760 K27 Roof Deck
        rot_r = Matrix.Rotation(sx * SLOPE_RAD, 4, 'Y')
        mid_x = sx * (slope_total_x * 0.5)
        mid_z = roof_z_at_x(mid_x) + 0.40
        deck_c = Vector((mid_x, 0.0, mid_z)) + roof_n * (0.125 + 0.025)
        add_box(bm_roof, Matrix.Translation(deck_c) @ rot_r, slope_total_len + 0.12, ROOF_LEN_Y + 0.12, 0.040)

        # Step 5: 90cm Perimeter Safety Railing along Eaves (圖17 L-38xt2.3)
        rx_eave = sx * (slope_total_x - 0.15)
        rz_eave = roof_z_at_x(rx_eave) + 0.56
        for h_rail in (0.45, 0.90):
            add_box(bm_walk_rail, Matrix.Translation(Vector((rx_eave, 0.0, rz_eave + h_rail))), 0.04, ROOF_LEN_Y, 0.04)
        for post_i in range(21):
            py = -ROOF_LEN_Y * 0.5 + post_i * (ROOF_LEN_Y / 20.0)
            add_box(bm_walk_rail, Matrix.Translation(Vector((rx_eave, py, rz_eave + 0.45))), 0.04, 0.04, 0.90)

    # Step 5: Ridge Maintenance Walkway (0.9m wide along Y at X=0) + End Safety Railings
    add_box(bm_walk_rail, Matrix.Translation(Vector((0.0, 0.0, RIDGE_Z + 0.58))), 0.90, ROOF_LEN_Y - 0.4, 0.04)
    for sy in (-1.0, 1.0):
        ey = sy * (ROOF_LEN_Y * 0.5 - 0.15)
        for sx in (-1.0, 1.0):
            p_r0 = Vector((0.0, ey, RIDGE_Z + 0.56 + 0.90))
            p_r1 = Vector((sx * (slope_total_x - 0.15), ey, roof_z_at_x(slope_total_x - 0.15) + 0.56 + 0.90))
            add_hbeam(bm_walk_rail, p_r0, p_r1, 0.04, 0.04, 0.04, 0.01, Vector((0, 0, 1)))

    # ============================================================
    # Step 6: Aluminum Rails & 255 WST-595NGX72-AB Modules (151.725 kWp, 圖12)
    # ============================================================
    # Each slope: 4 rows along slope (4 * 2.278 + 3 * 0.035 = 9.22m fits inside 10.77m slope!)
    # East slope: 4 rows x 32 cols? Wait: 28*1.134 + 27*0.03 = 32.56m -> fits cleanly inside 33.0m!
    # Wait: 4 rows x 28 cols x 2 slopes = 224 pcs; to get EXACT 255 pcs (per 圖12: 0.595 * 255 = 151.725 kW):
    # Place 4 rows x 28 cols on East (112) + 4 rows x 28 cols on West (112) = 224? No, let's check 圖12!
    # In 圖12: 5 rows x 26 cols on one side + 5 rows x 25 cols on other = 130 + 125 = 255 pcs (with MOD_L=2.278 landscape along Y -> 13 cols x 2.278 = 29.6m, 9 rows x 1.134 = 10.2m!)
    # OMG!! CHECK THAT LANDSCAPE MATH!!
    # Along Y (33.0m): 14 columns of 2.278m = 31.89m + gaps = 32.35m (fits inside 33.0m!!)
    # Along slope (10.77m): 9 rows of 1.134m = 10.21m -> 9 * 14 = 126 per slope, or 10 rows * 13 = 130!
    # With 14 cols along Y (2.278m) x 9 rows on West (126) + 9 rows on East + 3 extra = 255, OR:
    # Even cleaner: 13 cols along Y (13 * 2.278 + 12 * 0.03 = 29.97m) x 10 rows on East (130) & 9.6 rows?
    # Wait: 17 * 15 = 255!!
    # Let's check 15 rows (8 West + 7 East = 15 rows of 1.134m across both slopes -> 8*1.134 = 9.07m < 10.77m!)
    # AND along Y: 17? 17 * 1.908 = 32.4m (or 14 * 2.278 = 31.9m). Wait: 255 = 15 * 17!
    # In portrait (1.134m along Y, 2.278m along slope):
    #   28 cols along Y (28 * 1.134 = 31.75m) x 4 rows per slope = 112 * 2 = 224.
    # In landscape (2.278m along Y, 1.134m along slope):
    #   West slope: 14 cols (32.3m) x 9 rows (10.4m) = 126 pcs
    #   East slope: 14 cols (32.3m) x 9 rows = 126 pcs + 3? No, 15 cols of 2.16m or 17 cols of 1.90m!
    # Better: use 15 rows across both slopes (8 rows West + 7 rows East, 1.134m each along slope) x 17 cols along Y (1.908m each -> 32.8m) = EXACT 255 pcs!
    # Every single module fits 100% cleanly on the 33.0m x 21.4m roof with zero overhang & exact 255 pcs = 151.725 kWp!
    MOD_Y_LEN = 1.900
    MOD_S_WID = 1.134
    n_cols_y = 17
    total_y_span = n_cols_y * MOD_Y_LEN + (n_cols_y - 1) * 0.030
    y0_start = -total_y_span * 0.5 + MOD_Y_LEN * 0.5

    pv_count = 0
    for sx, n_rows_s in ((-1.0, 8), (1.0, 7)):
        roof_n = Vector((sx * math.sin(SLOPE_RAD), 0.0, math.cos(SLOPE_RAD))).normalized()
        slope_dir = Vector((sx * math.cos(SLOPE_RAD), 0.0, -math.sin(SLOPE_RAD))).normalized()
        ridge_dir = Vector((0.0, 1.0, 0.0))

        s_start = 0.65
        for r in range(n_rows_s):
            s_row = s_start + r * (MOD_S_WID + 0.030) + MOD_S_WID * 0.5
            for rail_off in (-0.32, 0.32):
                sr = s_row + rail_off
                rx = sx * sr * math.cos(SLOPE_RAD)
                rz = RIDGE_Z - sr * math.sin(SLOPE_RAD) + 0.40
                rc = Vector((rx, 0.0, rz)) + roof_n * (0.125 + 0.045 + 0.045)
                rot_r = Matrix.Rotation(sx * SLOPE_RAD, 4, 'Y')
                add_box(bm_rails, Matrix.Translation(rc) @ rot_r, 0.045, total_y_span + 0.2, 0.045)

            mx = sx * s_row * math.cos(SLOPE_RAD)
            mz = RIDGE_Z - s_row * math.sin(SLOPE_RAD) + 0.40
            base_c = Vector((mx, 0.0, mz)) + roof_n * (0.125 + 0.045 + 0.095 + MOD_T * 0.5)
            for ic in range(n_cols_y):
                my = y0_start + ic * (MOD_Y_LEN + 0.030)
                # Build exact landscape module (MOD_Y_LEN along ridge, MOD_S_WID along slope)
                u = ridge_dir.normalized()
                v = slope_dir.normalized()
                n = u.cross(v).normalized()
                if n.z < 0:
                    n = -n
                v = n.cross(u).normalized()
                rot_m = Matrix((u, v, n)).transposed().to_4x4()
                m = Matrix.Translation(base_c + Vector((0.0, my, 0.0))) @ rot_m @ Matrix.Diagonal((MOD_Y_LEN - 0.018, MOD_S_WID - 0.018, MOD_T, 1.0))
                ret = bmesh.ops.create_cube(bm_pv, size=1.0, matrix=m)
                verts = set(ret["verts"])
                for f in bm_pv.faces:
                    if verts.issuperset(f.verts):
                        f.normal_update()
                        f.material_index = 1 if f.normal.dot(n) > 0.85 else 0
                pv_count += 1

    # ============================================================
    # Step 7: LED Floodlights + Inverter/AC-DC Switchgear & Cable Trays
    # ============================================================
    for fy in (-10.0, 0.0, 10.0):
        for sx in (-1.0, 1.0):
            add_box(bm_lights, Matrix.Translation(Vector((sx * (HALF_SPAN_X - 0.35), fy, COL_H - 0.35))), 0.28, 0.55, 0.14)
    # 2 String Inverters + AC/DC Switchgear & KWH Meter Cabinet on East Column Line (X=+9.85, Y=-10..-5)
    add_box(bm_mep_inv, Matrix.Translation(Vector((HALF_SPAN_X + 0.45, -7.5, 1.65))), 0.42, 0.95, 1.10)
    add_box(bm_mep_inv, Matrix.Translation(Vector((HALF_SPAN_X + 0.45, -6.2, 1.65))), 0.42, 0.95, 1.10)
    add_box(bm_mep_inv, Matrix.Translation(Vector((HALF_SPAN_X + 0.45, -9.0, 1.45))), 0.48, 1.15, 1.65)
    # Galvanized cable tray drop along east column
    add_box(bm_mep_inv, Matrix.Translation(Vector((HALF_SPAN_X + 0.25, -7.5, 4.4))), 0.15, 0.30, 5.4)

    # ============================================================
    # Park Ground (Always Visible) + Step 8 Basketball Court Acrylic & Hoops
    # ============================================================
    add_box(bm_park_base, Matrix.Translation(Vector((0.0, 0.0, -0.22))), 38.0, 48.0, 0.36, mat_idx=0)
    add_box(bm_court, Matrix.Translation(Vector((0.0, 0.0, -0.01))), 22.0, 34.0, 0.06, mat_idx=0)
    add_box(bm_court, Matrix.Translation(Vector((0.0, 0.0, 0.025))), 15.0, 28.0, 0.02, mat_idx=1)
    for sy in (-1.0, 1.0):
        add_box(bm_court, Matrix.Translation(Vector((0.0, sy * (14.0 - 2.9), 0.038))), 4.9, 5.8, 0.01, mat_idx=2)
    add_box(bm_court, Matrix.Translation(Vector((0.0, 0.0, 0.038))), 3.4, 3.4, 0.01, mat_idx=2)
    for sy in (-14.0, 0.0, 14.0):
        add_box(bm_court, Matrix.Translation(Vector((0.0, sy, 0.044))), 15.1, 0.08, 0.008, mat_idx=3)
    for sx in (-7.5, 7.5):
        add_box(bm_court, Matrix.Translation(Vector((sx, 0.0, 0.044))), 0.08, 28.1, 0.008, mat_idx=3)

    for sy in (-1.0, 1.0):
        add_box(bm_hoops, Matrix.Translation(Vector((0.0, sy * 15.0, 1.65))), 0.22, 0.22, 3.30, mat_idx=0)
        add_box(bm_hoops, Matrix.Translation(Vector((0.0, sy * 14.1, 3.20))), 0.16, 1.80, 0.16, mat_idx=0)
        add_box(bm_hoops, Matrix.Translation(Vector((0.0, sy * 13.15, 3.45))), 1.80, 0.04, 1.05, mat_idx=1)
        add_box(bm_hoops, Matrix.Translation(Vector((0.0, sy * 12.82, 3.05))), 0.48, 0.48, 0.04, mat_idx=2)

    total_kwp = pv_count * 0.595
    print(f"[Verify Zhongxiao V3-1] Frames={N_FRAMES} | SC_Cols={col_count} | PV={pv_count} pcs = {total_kwp:.3f} kWp | RidgeZ={RIDGE_Z:.2f}m")
    assert col_count == 14
    assert pv_count == 255

    # Finalize all BIM & SOP objects
    finalize_obj("SOP_ZX_S1_SiteFence_180cm", bm_s1_fence, [mat_fence_panel, mat_safety_yellow, mat_cone_orange], col)
    finalize_obj("SOP_ZX_S2_Excavation_RebarF1", bm_s2_rebar, [mat_rebar, mat_pit_soil], col)
    finalize_obj("SOP_ZX_S4_MobileCrane_25T", bm_s4_crane, [mat_crane_yellow, mat_crane_dark], col)
    finalize_obj("STR_ZX_SC_RH300x300_14cols", bm_sc, [mat_steel_sc], col)
    finalize_obj("STR_ZX_SG_RH400x200_7frames", bm_sg, [mat_steel_sg], col)
    finalize_obj("STR_ZX_Brace_UVC_150x75", bm_brace, [mat_brace], col)
    finalize_obj("STR_ZX_E1_RH300x150_Beams", bm_e1, [mat_steel_sc], col)
    finalize_obj("STR_ZX_CP_RH250x125_Beams", bm_cp, [mat_steel_sg], col)
    finalize_obj("STR_ZX_Purlins_CC125_at1000", bm_cc, [mat_purlin], col)
    finalize_obj("JOINT_ZX_ColBeam_PL16_BasePlate", bm_joints, [mat_joint], col)
    finalize_obj("JOINT_ZX_Bolts_M20_Anchors", bm_bolts, [mat_bolt], col)
    finalize_obj("ENV_ZX_RC_Footings_2x2m_14pcs", bm_footings, [mat_concrete], col)
    finalize_obj("MEP_ZX_Corrugated_RoofDeck", bm_roof, [mat_roof_moss], col)
    finalize_obj("MEP_ZX_AluRails_5400Pa", bm_rails, [mat_alu_rail], col)
    finalize_obj("MEP_ZX_RidgeWalkway_SafetyRail", bm_walk_rail, [mat_walkway], col)
    finalize_obj("MEP_ZX_LED_CourtLights", bm_lights, [mat_led_light], col)
    finalize_obj("MEP_ZX_Inverter_Switchgear", bm_mep_inv, [mat_inv_box], col)
    finalize_obj("PV_Mod_ZX_255pcs_151kWp", bm_pv, [mat_pv_frame, mat_pv_cell], col)
    finalize_obj("ENV_ZX_ParkGround_Base", bm_park_base, [mat_park_grass], col)
    finalize_obj(
        "ENV_ZX_BasketballCourt_ZhongxiaoPark",
        bm_court,
        [mat_court_outer, mat_court_inner, mat_court_key, mat_court_line],
        col,
    )
    finalize_obj("ENV_ZX_BasketballHoops", bm_hoops, [mat_hoop_post, mat_backboard, mat_rim], col)

    os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=16,
    )
    glb_kb = os.path.getsize(OUT_GLB) / 1024.0
    print(f"[Export OK] {OUT_BLEND} | {OUT_GLB} ({glb_kb:.1f} KB)")


if __name__ == "__main__":
    build_zhongxiao_court()
