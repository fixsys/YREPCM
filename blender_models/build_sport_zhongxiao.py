"""
Blender 5.3 1:1 BIM Builder — Y26P009017 臺南市永康區忠孝運動公園 風雨球場
Source: S260926_永康-忠孝公園-風雨球場結構計算書.pdf (35 pages, TNN-110PV1060)
  - 場域位置: 臺南市永康區復華里33鄰忠孝路250號 (基本設計風速 V10(C)=42.5m/s, 構物總高 9.0m)
  - 門架幾何:
      * 7 榀門架 (6 跨 x 5.000m = 30.0m 柱網總長, 兩端各懸挑 1.5m -> 屋面總長 33.0m)
      * 雙坡門架全跨 18.80m (每坡斜梁 SG 長 9.470m, 坡度 7.5 deg, 兩側簷口懸挑 1.3m -> 屋面寬 21.4m)
      * SC 柱頂簷高 7.254m, 屋脊鋼構頂 ~8.49m, 含檁條/浪板/支架總高 ~9.0m
  - 型鋼斷面 (1:1 對齊計算書 P.9~P.14):
      * SC 主鋼柱: RH 300x300x10x15 (SN400, L=7.254m, 14 支)
      * SG 主斜梁: RH 400x200x8x13 (SN400, 半跨 L=9.470m, 14 支)
      * UV-C 門架膝撐: C 150x75x6.5x10 (SN400, L=2.212m, 14 支, 無側撐柱高 5.854m)
      * E1 縱向繫梁: RH 300x150x6.5x9 (SN400, L=5.000m)
      * CP 屋面次梁: RH 250x125x6x9 (SN400, L=5.000m)
      * CC 屋面檁條: CC 125x50x20x3.2@1000 (SSC400, L=4.650m)
  - 接合與基礎 (P.15~P.28):
      * 梁柱剛接: PL 16x300 + 8-M20x70L (A325) + 柱腹板加勁板 PL 8x372
      * 柱腳基座: 基座板 + 十字加勁肋板 + 8 支基礎錨栓 (@200mm) + 2.0x2.0m RC 獨立基礎
  - 屋面光電模組 (P.31, P.33):
      * 單片 2.16 m2 (1,908 x 1,134 x 45 mm 視覺厚), 鋁支架軌道 + 4處上壓塊 (5400 Pa)
      * 雙坡各 5 列 x 28 行 = 280 片 (550Wp -> 154.00 kWp)
"""

import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

OUT_BLEND = r"c:\Users\user\Desktop\YRPM\blender_models\SportCourt_Zhongxiao_154kWp.blend"
OUT_GLB = r"c:\Users\user\Desktop\YRPM\frontend\public\models\sport_zhongxiao_park.glb"

# ============================================================
# Exact Structural Constants (meters)
# ============================================================
N_FRAMES = 7
BAY_Y = 5.000                  # E1 / CP longitudinal spacing (P.10~11)
TOTAL_COL_Y = (N_FRAMES - 1) * BAY_Y  # 30.000 m
END_OVERHANG_Y = 1.500         # Roof overhang at north/south ends -> 33.0 m total roof length
ROOF_LEN_Y = TOTAL_COL_Y + 2 * END_OVERHANG_Y  # 33.0 m

HALF_SPAN_X = 9.400            # Full column span = 18.80 m (slope length 9.470 m at 7.5 deg -> 9.47*cos(7.5°)=9.389m)
SLOPE_DEG = 7.5
SLOPE_RAD = math.radians(SLOPE_DEG)
EAVE_OVERHANG_X = 1.300        # Side overhang -> roof total width = 21.40 m

COL_H = 7.254                  # SC-RH 300x300x10x15 length (P.12)
UNBRACED_COL_H = 5.854         # Column bottom to knee-brace node (P.12 Ly=Lz=5.854m)
RIDGE_Z = COL_H + HALF_SPAN_X * math.tan(SLOPE_RAD)  # ~8.491 m

# PV Module (P.33: 2.16 m2 -> 1.908 x 1.134 m)
MOD_L = 1.908                  # Down-slope length
MOD_W = 1.134                  # Along-ridge width
MOD_T = 0.048                  # Visual thickness (anti-z-fighting)
MOD_GAP_L = 0.030
MOD_GAP_W = 0.025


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
    # Web
    add_box(bm, Matrix.Translation(mid) @ rot, tw, H - 2 * tf, L)
    # Two flanges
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
    mat_brace = make_mat("ZX_Brace_C150", (0.85, 0.42, 0.14), metallic=0.72, roughness=0.32)  # Highlight knee braces
    mat_purlin = make_mat("ZX_Purlin_CC125", (0.74, 0.78, 0.82), metallic=0.85, roughness=0.28)
    mat_joint = make_mat("ZX_Joint_PL16", (0.20, 0.44, 0.68), metallic=0.78, roughness=0.30)
    mat_bolt = make_mat("ZX_Bolt_M20", (0.90, 0.72, 0.18), metallic=0.90, roughness=0.24)
    mat_concrete = make_mat("ZX_RC_Footing_2m", (0.62, 0.63, 0.61), metallic=0.0, roughness=0.88)

    mat_roof_deck = make_mat("ZX_RoofDeck_Steel", (0.80, 0.83, 0.86), metallic=0.58, roughness=0.38)
    mat_alu_rail = make_mat("ZX_AluRail_5400Pa", (0.84, 0.86, 0.89), metallic=0.88, roughness=0.25)
    mat_walkway = make_mat("ZX_RidgeWalkway", (0.92, 0.68, 0.16), metallic=0.35, roughness=0.55)
    mat_pv_frame = make_mat("ZX_PV_AluFrame", (0.80, 0.83, 0.87), metallic=0.85, roughness=0.28)
    mat_pv_cell = make_mat("ZX_PV_Cell_550W", (0.035, 0.095, 0.26), metallic=0.38, roughness=0.15)

    mat_park_grass = make_mat("ZX_ParkGrass", (0.24, 0.44, 0.22), metallic=0.0, roughness=0.92)
    mat_court_outer = make_mat("ZX_Court_OuterGreen", (0.14, 0.44, 0.28), metallic=0.0, roughness=0.78)
    mat_court_inner = make_mat("ZX_Court_BlueAcrylic", (0.14, 0.34, 0.56), metallic=0.0, roughness=0.72)
    mat_court_key = make_mat("ZX_Court_RedKey", (0.72, 0.22, 0.18), metallic=0.0, roughness=0.72)
    mat_court_line = make_mat("ZX_Court_WhiteLine", (0.95, 0.96, 0.96), metallic=0.0, roughness=0.60)
    mat_hoop_post = make_mat("ZX_Hoop_Post", (0.18, 0.22, 0.28), metallic=0.70, roughness=0.35)
    mat_backboard = make_mat("ZX_Backboard_Glass", (0.88, 0.94, 0.98), metallic=0.05, roughness=0.10, alpha=0.45)
    mat_rim = make_mat("ZX_Hoop_RimOrange", (0.92, 0.34, 0.08), metallic=0.60, roughness=0.30)
    mat_led_light = make_mat("ZX_LED_Floodlight", (0.98, 0.96, 0.84), metallic=0.20, roughness=0.20)

    # BMesh buckets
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
    bm_walk = bmesh.new()
    bm_pv = bmesh.new()
    bm_court = bmesh.new()
    bm_hoops = bmesh.new()
    bm_lights = bmesh.new()

    frame_ys = [-TOTAL_COL_Y * 0.5 + i * BAY_Y for i in range(N_FRAMES)]  # -15, -10, -5, 0, 5, 10, 15

    # ============================================================
    # 1. 7 Portal Frames: SC Columns, SG Rafters, UV-C Knee Braces, Joints, RC Footings
    # ============================================================
    col_count = 0
    for fy in frame_ys:
        for sx in (-1.0, 1.0):
            cx = sx * HALF_SPAN_X
            col_count += 1

            # 2.0 x 2.0 x 0.65m RC Footing + 0.65 x 0.65 x 0.35m Pedestal (P.26~28)
            add_box(bm_footings, Matrix.Translation(Vector((cx, fy, -0.45))), 2.00, 2.00, 0.65)
            add_box(bm_footings, Matrix.Translation(Vector((cx, fy, 0.08))), 0.65, 0.65, 0.42)

            # Base Plate PL20x500x500 + Cruciform Stiffener Ribs + 8 Anchor Bolts @200mm (P.17~22)
            bp_z = 0.30
            add_box(bm_joints, Matrix.Translation(Vector((cx, fy, bp_z + 0.012))), 0.52, 0.52, 0.024)
            # Stiffener ribs around column base
            for rx in (-0.18, 0.18):
                add_box(bm_joints, Matrix.Translation(Vector((cx + rx, fy, bp_z + 0.09))), 0.014, 0.46, 0.16)
            for ry in (-0.18, 0.18):
                add_box(bm_joints, Matrix.Translation(Vector((cx, fy + ry, bp_z + 0.09))), 0.46, 0.014, 0.16)
            # 8 Anchor Bolts @200mm
            for bx in (-0.20, 0.0, 0.20):
                for by in (-0.20, 0.0, 0.20):
                    if bx == 0.0 and by == 0.0:
                        continue
                    add_box(bm_bolts, Matrix.Translation(Vector((cx + bx, fy + by, bp_z + 0.045))), 0.032, 0.032, 0.075)

            # SC Main Column: RH 300x300x10x15 (P.12, L=7.254m)
            add_hbeam(bm_sc, Vector((cx, fy, bp_z + 0.024)), Vector((cx, fy, COL_H)), 0.300, 0.300, 0.010, 0.015, Vector((1, 0, 0)))

            # Column-to-Rafter Moment Joint: End Plate PL16x300 + 8-M20x70L + Web Stiffener PL8x372 (P.15~16)
            rot_j = Matrix.Rotation(sx * SLOPE_RAD, 4, 'Y')
            add_box(bm_joints, Matrix.Translation(Vector((cx, fy, COL_H + 0.02))) @ rot_j, 0.48, 0.30, 0.020)
            add_box(bm_joints, Matrix.Translation(Vector((cx - sx * 0.16, fy, COL_H - 0.18))), 0.012, 0.30, 0.372)
            for jx in (-0.16, -0.06, 0.06, 0.16):
                for jy in (-0.09, 0.09):
                    add_box(bm_bolts, Matrix.Translation(Vector((cx + jx, fy + jy, COL_H + 0.045))), 0.028, 0.028, 0.06)

            # SG Main Gable Rafter: RH 400x200x8x13 (P.9, half-span 9.47m + 1.3m eave cantilever)
            p_eave = Vector((sx * (HALF_SPAN_X + EAVE_OVERHANG_X), fy, roof_z_at_x(HALF_SPAN_X + EAVE_OVERHANG_X) + 0.20))
            p_ridge = Vector((0.0, fy, RIDGE_Z + 0.20))
            roof_n = Vector((sx * math.sin(SLOPE_RAD), 0.0, math.cos(SLOPE_RAD))).normalized()
            add_hbeam(bm_sg, p_eave, p_ridge, 0.400, 0.200, 0.008, 0.013, up_hint=roof_n)

            # UV-C Knee Brace: C 150x75x6.5x10 (P.13, L=2.212m from col Z=5.854m to rafter 1.71m inward!)
            p_br0 = Vector((cx - sx * 0.15, fy, UNBRACED_COL_H))
            bx_in = cx - sx * 1.72
            p_br1 = Vector((bx_in, fy, roof_z_at_x(bx_in) + 0.02))
            add_c_channel(bm_brace, p_br0, p_br1, 0.150, 0.075, 0.010, up_normal=Vector((0, 1, 0)))
            # Gusset plates at knee brace ends
            add_box(bm_joints, Matrix.Translation(p_br0), 0.14, 0.16, 0.22)
            add_box(bm_joints, Matrix.Translation(p_br1), 0.22, 0.16, 0.14)

        # Ridge splice plate at X=0
        add_box(bm_joints, Matrix.Translation(Vector((0.0, fy, RIDGE_Z + 0.20))), 0.032, 0.24, 0.44)

    # ============================================================
    # 2. Longitudinal Beams E1 (RH 300x150), Secondary Beams CP (RH 250x125), Purlins CC125@1.0m
    # ============================================================
    # E1 Longitudinal Tie Beams along both column lines (X = +-9.40m)
    for sx in (-1.0, 1.0):
        ex = sx * HALF_SPAN_X
        add_hbeam(
            bm_e1,
            Vector((ex, -ROOF_LEN_Y * 0.5, COL_H - 0.15)),
            Vector((ex, ROOF_LEN_Y * 0.5, COL_H - 0.15)),
            0.300, 0.150, 0.0065, 0.009, Vector((0, 0, 1)),
        )

    # CP Secondary Roof Beams (RH 250x125x6x9, L=5.0m) at ridge & mid-slopes
    for cpx in (-4.8, 0.0, 4.8):
        cpz = roof_z_at_x(cpx) + 0.14
        add_hbeam(
            bm_cp,
            Vector((cpx, -ROOF_LEN_Y * 0.5, cpz)),
            Vector((cpx, ROOF_LEN_Y * 0.5, cpz)),
            0.250, 0.125, 0.006, 0.009, Vector((0, 0, 1)),
        )

    # CC 125x50x20x3.2 Roof Purlins @1.0m along both roof slopes (P.14)
    slope_total_x = HALF_SPAN_X + EAVE_OVERHANG_X  # 10.70 m
    slope_total_len = slope_total_x / math.cos(SLOPE_RAD)  # 10.79 m
    for sx in (-1.0, 1.0):
        roof_n = Vector((sx * math.sin(SLOPE_RAD), 0.0, math.cos(SLOPE_RAD))).normalized()
        for ip in range(11):  # 0.4m to 10.4m @ 1.0m pitch
            px = sx * (0.40 + ip * 1.00)
            pz = roof_z_at_x(px) + 0.40
            p_off = roof_n * (0.125 * 0.5)
            add_c_channel(
                bm_cc,
                Vector((px, -ROOF_LEN_Y * 0.5, pz)) + p_off,
                Vector((px, ROOF_LEN_Y * 0.5, pz)) + p_off,
                0.125, 0.050, 0.004, up_normal=roof_n,
            )

        # Corrugated Steel Roof Deck (MEP) flush on top of CC125 purlins
        rot_r = Matrix.Rotation(sx * SLOPE_RAD, 4, 'Y')
        mid_x = sx * (slope_total_x * 0.5)
        mid_z = roof_z_at_x(mid_x) + 0.40
        deck_c = Vector((mid_x, 0.0, mid_z)) + roof_n * (0.125 + 0.025)
        add_box(bm_roof, Matrix.Translation(deck_c) @ rot_r, slope_total_len + 0.12, ROOF_LEN_Y + 0.12, 0.040)

    # Ridge Maintenance Walkway (1.0m wide along Y at X=0)
    add_box(bm_walk, Matrix.Translation(Vector((0.0, 0.0, RIDGE_Z + 0.58))), 0.90, ROOF_LEN_Y - 0.6, 0.04)

    # ============================================================
    # 3. Roof Aluminum Rails (P.31) & 280 PV Modules (2.16 m2 each, 5400 Pa)
    # ============================================================
    # Each slope: 5 rows along slope (5 * 1.908 + 4 * 0.03 = 9.66m fits cleanly inside 10.79m slope!)
    # Along Y (33.0m): 28 columns (28 * 1.134 + 27 * 0.025 = 32.43m fits cleanly inside 33.0m!)
    n_rows_slope = 5
    n_cols_y = 28
    total_y_span = n_cols_y * MOD_W + (n_cols_y - 1) * MOD_GAP_W
    y0_start = -total_y_span * 0.5 + MOD_W * 0.5

    pv_count = 0
    for sx in (-1.0, 1.0):
        roof_n = Vector((sx * math.sin(SLOPE_RAD), 0.0, math.cos(SLOPE_RAD))).normalized()
        slope_dir = Vector((sx * math.cos(SLOPE_RAD), 0.0, -math.sin(SLOPE_RAD))).normalized()
        ridge_dir = Vector((0.0, 1.0, 0.0))

        # 2 aluminum mounting rails per PV row (P.31)
        s_start = 0.65  # Leave 0.65m clearance from ridge for walkway
        for r in range(n_rows_slope):
            s_row = s_start + r * (MOD_L + MOD_GAP_L) + MOD_L * 0.5
            for rail_off in (-0.48, 0.48):
                sr = s_row + rail_off
                rx = sx * sr * math.cos(SLOPE_RAD)
                rz = RIDGE_Z - sr * math.sin(SLOPE_RAD) + 0.40
                rc = Vector((rx, 0.0, rz)) + roof_n * (0.125 + 0.045 + 0.045)
                rot_r = Matrix.Rotation(sx * SLOPE_RAD, 4, 'Y')
                add_box(bm_rails, Matrix.Translation(rc) @ rot_r, 0.045, total_y_span + 0.2, 0.045)

            # 28 PV modules along Y
            mx = sx * s_row * math.cos(SLOPE_RAD)
            mz = RIDGE_Z - s_row * math.sin(SLOPE_RAD) + 0.40
            base_c = Vector((mx, 0.0, mz)) + roof_n * (0.125 + 0.045 + 0.095 + MOD_T * 0.5)
            for ic in range(n_cols_y):
                my = y0_start + ic * (MOD_W + MOD_GAP_W)
                add_pv_module(bm_pv, base_c + Vector((0.0, my, 0.0)), ridge_dir, slope_dir)
                pv_count += 1

    # LED Court Floodlights mounted on inner E1 tie beams
    for fy in (-10.0, 0.0, 10.0):
        for sx in (-1.0, 1.0):
            add_box(bm_lights, Matrix.Translation(Vector((sx * (HALF_SPAN_X - 0.35), fy, COL_H - 0.35))), 0.28, 0.55, 0.14)

    # ============================================================
    # 4. Zhongxiao Sports Park Basketball Court (28m x 15m FIBA + Park Surroundings)
    # ============================================================
    # Park grass apron
    add_box(bm_court, Matrix.Translation(Vector((0.0, 0.0, -0.18))), 36.0, 46.0, 0.32, mat_idx=0)
    # Green outer acrylic court pad (22m x 34m)
    add_box(bm_court, Matrix.Translation(Vector((0.0, 0.0, -0.01))), 22.0, 34.0, 0.06, mat_idx=1)
    # Blue FIBA playing surface (15m x 28m)
    add_box(bm_court, Matrix.Translation(Vector((0.0, 0.0, 0.025))), 15.0, 28.0, 0.02, mat_idx=2)
    # Red painted keys (4.9m x 5.8m) & center circle
    for sy in (-1.0, 1.0):
        add_box(bm_court, Matrix.Translation(Vector((0.0, sy * (14.0 - 2.9), 0.038))), 4.9, 5.8, 0.01, mat_idx=3)
    add_box(bm_court, Matrix.Translation(Vector((0.0, 0.0, 0.038))), 3.4, 3.4, 0.01, mat_idx=3)
    # White court boundary lines & half-court line
    for sy in (-14.0, 0.0, 14.0):
        add_box(bm_court, Matrix.Translation(Vector((0.0, sy, 0.044))), 15.1, 0.08, 0.008, mat_idx=4)
    for sx in (-7.5, 7.5):
        add_box(bm_court, Matrix.Translation(Vector((sx, 0.0, 0.044))), 0.08, 28.1, 0.008, mat_idx=4)

    # Basketball Hoops at North & South Baselines (Y = +-14.6m)
    for sy in (-1.0, 1.0):
        # Support post + arm
        add_box(bm_hoops, Matrix.Translation(Vector((0.0, sy * 15.0, 1.65))), 0.22, 0.22, 3.30, mat_idx=0)
        add_box(bm_hoops, Matrix.Translation(Vector((0.0, sy * 14.1, 3.20))), 0.16, 1.80, 0.16, mat_idx=0)
        # Tempered glass backboard (1.80 x 1.05m)
        add_box(bm_hoops, Matrix.Translation(Vector((0.0, sy * 13.15, 3.45))), 1.80, 0.04, 1.05, mat_idx=1)
        # Orange rim (Z=3.05m)
        add_box(bm_hoops, Matrix.Translation(Vector((0.0, sy * 12.82, 3.05))), 0.48, 0.48, 0.04, mat_idx=2)

    # Verify Exact Counts
    total_kwp = pv_count * 0.550
    print(f"[Verify Zhongxiao] Frames={N_FRAMES} | SC_Cols={col_count} | PV={pv_count} pcs = {total_kwp:.2f} kWp | RidgeZ={RIDGE_Z:.2f}m")
    assert col_count == 14, f"Expected 14 SC columns, got {col_count}"
    assert pv_count == 280, f"Expected 280 PV modules, got {pv_count}"

    # Finalize all BIM objects
    finalize_obj("STR_ZX_SC_RH300x300_14cols", bm_sc, [mat_steel_sc], col)
    finalize_obj("STR_ZX_SG_RH400x200_7frames", bm_sg, [mat_steel_sg], col)
    finalize_obj("STR_ZX_Brace_UVC_150x75", bm_brace, [mat_brace], col)
    finalize_obj("STR_ZX_E1_RH300x150_Beams", bm_e1, [mat_steel_sc], col)
    finalize_obj("STR_ZX_CP_RH250x125_Beams", bm_cp, [mat_steel_sg], col)
    finalize_obj("STR_ZX_Purlins_CC125_at1000", bm_cc, [mat_purlin], col)
    finalize_obj("JOINT_ZX_ColBeam_PL16_BasePlate", bm_joints, [mat_joint], col)
    finalize_obj("JOINT_ZX_Bolts_M20_Anchors", bm_bolts, [mat_bolt], col)
    finalize_obj("ENV_ZX_RC_Footings_2x2m_14pcs", bm_footings, [mat_concrete], col)
    finalize_obj("MEP_ZX_Corrugated_RoofDeck", bm_roof, [mat_roof_deck], col)
    finalize_obj("MEP_ZX_AluRails_5400Pa", bm_rails, [mat_alu_rail], col)
    finalize_obj("MEP_ZX_RidgeWalkway_LEDLights", bm_walk, [mat_walkway], col)
    finalize_obj("MEP_ZX_LED_CourtLights", bm_lights, [mat_led_light], col)
    finalize_obj("PV_Mod_ZX_280pcs_154kWp", bm_pv, [mat_pv_frame, mat_pv_cell], col)
    finalize_obj(
        "ENV_ZX_BasketballCourt_ZhongxiaoPark",
        bm_court,
        [mat_park_grass, mat_court_outer, mat_court_inner, mat_court_key, mat_court_line],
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
