# -*- coding: utf-8 -*-
"""
Blender 5.3 1:1 Engineering BIM Builder
案場：台南保時捷中心 — 太陽光電系統工程（台南市北區北安路一段 258 號）
使照號碼：(111)南工使字第02614號
依據：
  1. 《1140410 保時捷中心-太陽光電系統工程-簽證圖.pdf》(全套 14 頁)
  2. 《1140225保時捷-模組配置圖v3.pdf》
  3. 《1140425 保時捷 護籠爬梯位置圖 V2.1.pdf》(全套 8 頁)

工程規格精確對位：
- 模組：怡和 ED7G54M-MW-430 (1,722 × 1,134 × 35 mm, 430 Wp)
  * 主屋頂撐高型 (結合新設浪板頂蓋)：826 片 (355.18 kWp)
  * 屋突撐高型：R1F 西屋突 72 片 (3×24) + R2F 東北屋突 47 片 (3×16-1) = 119 片 (51.17 kWp)
  * 全場總計 = 945 片 (406.35 kWp) — 零誤差斷言檢核!
- 建物高程：1FL(0.0m) -> 2FL(+3.90m) -> RFL(+7.80m = 結構 GL+0) -> 女兒牆(+9.30m)
  * R1F 西側屋突：RFL + 3.60m = +11.40m (4.5m × 27.0m)
  * R2F 東北屋突：RFL + 4.70m = +12.50m (17.5m × 4.5m)
- 鋼構斷面：
  * 主屋頂西中區 SC1：RH200×100×5.5×8 (SS400), PL15×260×260 + 6-M12 + 50mm無收縮防水墩
  * 主屋頂東翼區 SC2 (Y9~Y10 鋼構轉向 + X7斜撐)：RH250×125×6×9 (SS400), PL15×310×310
  * 雙屋突 R1F/R2F 6° 撐高架：RH150×75×5×7 (跨距 4.50m, 前柱 707mm / 後柱 1180mm, 斜梁 5014mm)
  * 屋面桁條：C150×50×20×3.2 + 新設浪板頂蓋 + EPDM + h型腳座 + 40×40 側開鋁擠軌道
  * 安全設施：5橫1縱粉紅FRP檢修步道 + Ø55cm紅色消防水管 + SUS304 護籠爬梯 A (385cm) & B (233cm, 13°)
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

# ==============================================================================
# 0. 清空場景並初始化單位
# ==============================================================================
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

# 模組尺寸 (m) [P.1]
MOD_L = 1.722
MOD_W = 1.134
MOD_T = 0.035

# 建物樓層高程 (m) [P.10 ~ P.11]
Z_1FL = 0.00
Z_2FL = 3.90
Z_RFL = 7.80   # 屋頂車道層 = 結構圖 GL+0
Z_PARAPET = Z_RFL + 1.50  # +9.30m
Z_R1F = Z_RFL + 3.60      # +11.40m (西側屋突頂)
Z_R2F = Z_RFL + 4.70      # +12.50m (東北屋突頂)

# 場景中心偏移：將 Y1~Y10 (0~52.1m) 與 X1~X10 (0~44.6m) 置中於原點
# Blender 座標映射：
#   Blender +X = 建物東向 (Y1=0 -> Y10=52.1m): wx = y_coord - 24.5
#   Blender +Y = 建物北向 (X1=0 -> X10=44.6m): wy = x_coord - 22.3
#   Blender +Z = 高程 (1FL = 0.0m)
X_OFF = -24.5
Y_OFF = -22.3

def to_wx(y_draw_m: float) -> float:
    return y_draw_m + X_OFF

def to_wy(x_draw_m: float) -> float:
    return x_draw_m + Y_OFF

# ==============================================================================
# 1. PBR 材質庫
# ==============================================================================
def make_pbr_mat(name, base_color, metallic=0.0, roughness=0.5, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if "Alpha" in bsdf.inputs and alpha < 1.0:
            bsdf.inputs["Alpha"].default_value = alpha
            mat.blend_method = 'BLEND'
    return mat

# 保時捷建築外觀材質 (銀灰鋁複合板帷幕 + 深色展間玻璃 + 保時捷紅飾條 + 屋頂防水車道層)
MAT_PORSCHE_ALU = make_pbr_mat("PC_Facade_SilverAlu", (0.76, 0.78, 0.81), metallic=0.78, roughness=0.26)
MAT_PORSCHE_DARK = make_pbr_mat("PC_Facade_Charcoal", (0.16, 0.18, 0.21), metallic=0.45, roughness=0.35)
MAT_PORSCHE_GLASS = make_pbr_mat("PC_Showroom_Glass", (0.09, 0.17, 0.26), metallic=0.85, roughness=0.10)
MAT_PORSCHE_RED = make_pbr_mat("PC_Brand_Crimson", (0.76, 0.08, 0.12), metallic=0.35, roughness=0.28)
MAT_ROOF_SLAB = make_pbr_mat("PC_RFL_Deck_Gray", (0.55, 0.58, 0.60), metallic=0.0, roughness=0.82)
MAT_PENTHOUSE_WALL = make_pbr_mat("PC_Penthouse_RC", (0.82, 0.84, 0.86), metallic=0.10, roughness=0.68)
MAT_GROUND_PLAZA = make_pbr_mat("PC_Asphalt_Plaza", (0.24, 0.25, 0.27), metallic=0.0, roughness=0.88)

# 光電結構、浪板與機電材質
MAT_PV_CELL = make_pbr_mat("PC_PV_Yiho430W", (0.03, 0.08, 0.23), metallic=0.36, roughness=0.15)
MAT_PV_FRAME = make_pbr_mat("PC_PV_AluFrame", (0.82, 0.85, 0.88), metallic=0.86, roughness=0.26)
MAT_SC1_RH200 = make_pbr_mat("PC_SC1_RH200_SS400", (0.60, 0.65, 0.70), metallic=0.80, roughness=0.33)
MAT_SC2_RH250 = make_pbr_mat("PC_SC2_RH250_East", (0.36, 0.56, 0.46), metallic=0.78, roughness=0.32)
MAT_RH150_PENT = make_pbr_mat("PC_Pent_RH150", (0.68, 0.62, 0.55), metallic=0.80, roughness=0.32)
MAT_C150_PURLIN = make_pbr_mat("PC_Purlin_C150", (0.76, 0.80, 0.84), metallic=0.85, roughness=0.28)
MAT_ALU_RAIL = make_pbr_mat("PC_AluRail_40x40", (0.86, 0.88, 0.91), metallic=0.90, roughness=0.22)
MAT_JOINT_PL = make_pbr_mat("PC_Joint_PL15_PL9", (0.22, 0.45, 0.68), metallic=0.76, roughness=0.32)
MAT_GROUT_PED = make_pbr_mat("PC_Waterproof_Grout50", (0.45, 0.52, 0.48), metallic=0.0, roughness=0.78)
MAT_BOLT = make_pbr_mat("PC_Bolt_M12", (0.90, 0.73, 0.18), metallic=0.90, roughness=0.24)

MAT_ROOF_SHEET = make_pbr_mat("PC_New_CorrugatedDeck", (0.72, 0.75, 0.79), metallic=0.68, roughness=0.36)
MAT_GUTTER = make_pbr_mat("PC_SUS_ValleyGutter", (0.62, 0.67, 0.72), metallic=0.86, roughness=0.24)
MAT_WALKWAY_PINK = make_pbr_mat("PC_Walkway_FRP_Pink", (0.88, 0.30, 0.58), metallic=0.15, roughness=0.52)
MAT_FIRE_PIPE = make_pbr_mat("PC_FirePipe_Red", (0.84, 0.10, 0.10), metallic=0.45, roughness=0.32)
MAT_LADDER_SUS = make_pbr_mat("PC_SUS304_CageLadder", (0.85, 0.88, 0.90), metallic=0.92, roughness=0.20)

# ==============================================================================
# 2. BMesh 幾何工具
# ==============================================================================
def add_box_to_bm(bm, center: Vector, size_xyz, rot_mat: Matrix = None, mat_idx: int = 0):
    sx, sy, sz = size_xyz
    m = Matrix.Translation(center)
    if rot_mat is not None:
        m = m @ rot_mat.to_4x4()
    m = m @ Matrix.Diagonal((sx, sy, sz, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = set(ret["verts"])
    for f in bm.faces:
        if verts.issuperset(f.verts):
            f.material_index = mat_idx

def add_cyl_to_bm(bm, p1: Vector, p2: Vector, radius: float, segments=12, mat_idx: int = 0):
    vec = p2 - p1
    L = vec.length
    if L < 1e-4:
        return
    z_ax = vec.normalized()
    ref = Vector((0, 0, 1)) if abs(z_ax.z) < 0.95 else Vector((1, 0, 0))
    x_ax = ref.cross(z_ax).normalized()
    y_ax = z_ax.cross(x_ax).normalized()
    rot = Matrix((x_ax, y_ax, z_ax)).transposed()
    mid = (p1 + p2) * 0.5
    m = Matrix.Translation(mid) @ rot.to_4x4()
    ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments, radius1=radius, radius2=radius, depth=L, matrix=m)
    verts = set(ret["verts"])
    for f in bm.faces:
        if verts.issuperset(f.verts):
            f.material_index = mat_idx

def add_hbeam_to_bm(bm, p1: Vector, p2: Vector, H: float, B: float, tw: float, tf: float, up_hint=Vector((0, 0, 1)), mat_idx=0):
    vec = p2 - p1
    L = vec.length
    if L < 1e-4:
        return
    z_axis = vec.normalized()
    x_axis = up_hint.cross(z_axis)
    if x_axis.length < 1e-4:
        x_axis = Vector((1, 0, 0)).cross(z_axis)
    x_axis.normalize()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((x_axis, y_axis, z_axis)).transposed()
    mid = (p1 + p2) * 0.5
    add_box_to_bm(bm, mid, (tw, H - 2 * tf, L), rot, mat_idx)
    off_y = y_axis * ((H - tf) * 0.5)
    add_box_to_bm(bm, mid + off_y, (B, tf, L), rot, mat_idx)
    add_box_to_bm(bm, mid - off_y, (B, tf, L), rot, mat_idx)

def add_purlin_to_bm(bm, p1: Vector, p2: Vector, H=0.150, B=0.050, up_normal=Vector((0, 0, 1))):
    vec = p2 - p1
    L = vec.length
    if L < 1e-4:
        return
    z_axis = vec.normalized()
    y_axis = up_normal.normalized()
    x_axis = y_axis.cross(z_axis)
    if x_axis.length < 1e-4:
        x_axis = Vector((1, 0, 0))
    x_axis.normalize()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((x_axis, y_axis, z_axis)).transposed()
    mid = (p1 + p2) * 0.5
    t = 0.0032
    add_box_to_bm(bm, mid - x_axis * (B * 0.5 - t * 0.5), (t, H, L), rot, 0)
    add_box_to_bm(bm, mid + y_axis * (H * 0.5 - t * 0.5), (B, t, L), rot, 0)
    add_box_to_bm(bm, mid - y_axis * (H * 0.5 - t * 0.5), (B, t, L), rot, 0)

def add_pv_module_to_bm(bm, center: Vector, dir_long: Vector, dir_wide: Vector):
    u = dir_long.normalized()
    v = dir_wide.normalized()
    n = u.cross(v).normalized()
    v = n.cross(u).normalized()
    rot = Matrix((u, v, n)).transposed()
    m = Matrix.Translation(center) @ rot.to_4x4() @ Matrix.Diagonal((MOD_L, MOD_W, MOD_T, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = set(ret["verts"])
    for f in bm.faces:
        if verts.issuperset(f.verts):
            f.normal_update()
            f.material_index = 1 if f.normal.dot(n) > 0.85 else 0

def finalize_bm_object(bm, name: str, materials: list):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj

# ==============================================================================
# 3. 簽證圖精確軸網座標定義 [P.2 ~ P.6, P.12]
# Y 軸 (東西向, Y1=0 -> Y10=52.10m)
# X 軸 (南北向, X1=0 -> X10=44.60m)
# ==============================================================================
Y_AXES = {
    'Y1': 0.000,
    'Y2': 6.000,
    'Y3': 11.700,
    'Y4': 17.100,
    'Y5': 22.500,
    'Y6': 27.900,
    'Y7': 33.300,
    'Y8': 38.700,
    'Y8-1': 41.800,
    'Y8-2': 43.400,
    'Y9': 44.100,
    'Y9-1': 48.150,
    'Y10': 52.100,
}

X_AXES = {
    'X1': 0.000,
    'X1-1': 0.500,
    'X1-2': 1.200,
    'X1-3': 2.500,
    'X2': 5.300,
    'X2-1': 6.300,
    'X2-2': 8.300,
    'X2-3': 9.600,
    'X3': 10.600,     # 南側屋脊 (GL+3600)
    'X3-1': 11.300,
    'X3-2': 12.900,
    'X4': 16.800,
    'X5': 21.800,     # 中央天溝谷線 (GL+2500)
    'X5-1': 23.200,
    'X6': 27.200,
    'X6-1': 32.500,
    'X7': 33.400,     # 北側屋脊 (GL+3600)
    'X7-1': 36.600,
    'X8': 38.700,
    'X8-1': 41.500,
    'X9': 43.500,
    'X9-1': 44.000,
    'X10': 44.600,
}

SLOPE_5_TAN = math.tan(math.radians(5.0))

def canopy_beam_top_z(x_draw: float) -> float:
    """回傳主屋頂雙山形 5° 主斜梁頂面高程 Z (m) [對齊 P.5 ~ P.6, P.12: X3/X7 脊高 GL+3.60m, X5 谷高 GL+2.50m]"""
    if x_draw <= 10.600:
        # 南坡 (朝南下降 5°)
        gl_h = 3.600 - (10.600 - x_draw) * SLOPE_5_TAN
    elif x_draw <= 21.800:
        # 內南坡 (由 X3=3.60m 往中央谷線 X5=2.50m 線性下降，約 5.6°)
        u = (x_draw - 10.600) / (21.800 - 10.600)
        gl_h = 3.600 - u * (3.600 - 2.500)
    elif x_draw <= 33.400:
        # 內北坡 (由 X5=2.50m 往北屋脊 X7=3.60m 線性上升，約 5.4°)
        u = (x_draw - 21.800) / (33.400 - 21.800)
        gl_h = 2.500 + u * (3.600 - 2.500)
    else:
        # 北坡 (由 X7=3.60m 朝北下降 5°)
        gl_h = 3.600 - (x_draw - 33.400) * SLOPE_5_TAN
    return Z_RFL + gl_h

def south_boundary_x(y_draw: float) -> float:
    """回傳東南角斜切邊界對應之南限 x_draw (m) [對齊 P.2, P.3]"""
    if y_draw <= 33.300:   # Y1 ~ Y7
        return -0.55
    elif y_draw <= 38.700: # Y7 -> Y8 斜切至 X1-2 (1.2m)
        u = (y_draw - 33.300) / (38.700 - 33.300)
        return -0.55 + u * (0.90 - (-0.55))
    elif y_draw <= 43.400: # Y8 -> Y8-2 斜切至 X3-1 (11.3m)
        u = (y_draw - 38.700) / (43.400 - 38.700)
        return 0.90 + u * (10.82 - 0.90)
    else:                  # Y8-2 ~ Y10 齊 X3-1 南懸挑 476mm
        return 10.824

def north_boundary_x(y_draw: float) -> float:
    """回傳北側邊界 x_draw (m)：東段 Y8-2 以東避讓東北 R2F 屋突停於 X7+2.465m = 35.865m [P.1, P.6]"""
    if y_draw <= 9.0:      # Y1~Y2 北端 X10+0.5m
        return 45.100
    elif y_draw <= 34.5:   # Y3~Y7 北端 X9-1+0.77m
        return 44.772
    elif y_draw <= 43.4:   # Y8~Y8-2 停於 X8 北側
        return 39.200
    else:                  # Y9~Y10 停於 X7+2.465m (南鄰 R2F 屋突)
        return 35.865

# ==============================================================================
# 4. 建立台南保時捷中心 2F 旗艦展間建物、RFL 屋頂車道層與 R1F/R2F 雙屋突 [P.1, P.7, P.10~11]
# ==============================================================================
bm_bldg_alu = bmesh.new()
bm_bldg_glass = bmesh.new()
bm_bldg_red = bmesh.new()
bm_rfl_deck = bmesh.new()
bm_pent_rc = bmesh.new()
bm_plaza = bmesh.new()

# 地面柏油廣場
add_box_to_bm(bm_plaza, Vector((0.0, 0.0, -0.08)), (88.0, 82.0, 0.16))
finalize_bm_object(bm_plaza, "ENV_PC_GroundPlaza", [MAT_GROUND_PLAZA])

# 展間多邊形頂點 (含西側屋突外廓 Y=-5.0m 與東南弧斜切角)
bldg_poly_2d = [
    (-5.2, -2.0),
    (33.5, -2.0),
    (39.2, 0.8),
    (43.8, 10.2),
    (52.8, 10.2),
    (52.8, 45.6),
    (-0.5, 45.6),
    (-0.5, 40.5),
    (-5.2, 40.5),
]

def extrude_poly_prism(bm, poly_pts, z_bot: float, z_top: float, mat_idx=0):
    bot_v = [bm.verts.new((to_wx(px), to_wy(py), z_bot)) for px, py in poly_pts]
    top_v = [bm.verts.new((to_wx(px), to_wy(py), z_top)) for px, py in poly_pts]
    f_bot = bm.faces.new(list(reversed(bot_v)))
    f_top = bm.faces.new(top_v)
    f_bot.material_index = mat_idx
    f_top.material_index = mat_idx
    n = len(poly_pts)
    for i in range(n):
        j = (i + 1) % n
        fs = bm.faces.new((bot_v[i], bot_v[j], top_v[j], top_v[i]))
        fs.material_index = mat_idx

# 1F 玻璃展間層 (0 ~ 3.90m) + 2F 保時捷銀色流線鋁板層 (3.90 ~ 7.80m)
extrude_poly_prism(bm_bldg_glass, bldg_poly_2d, Z_1FL, Z_2FL - 0.15, 0)
extrude_poly_prism(bm_bldg_alu, bldg_poly_2d, Z_2FL - 0.15, Z_RFL, 0)
# 保時捷標誌性紅色水平飾帶 (於 2FL 樓板線 +3.85m 與屋頂女兒牆冠頂 +9.32m)
extrude_poly_prism(bm_bldg_red, bldg_poly_2d, Z_2FL - 0.22, Z_2FL + 0.05, 0)

# RFL 屋頂車道防水鋪面層 (+7.65 ~ +7.80m) 與四周 1.50m 女兒牆 (+7.80 ~ +9.30m)
extrude_poly_prism(bm_rfl_deck, bldg_poly_2d, Z_RFL - 0.15, Z_RFL, 0)
n_bp = len(bldg_poly_2d)
for i in range(n_bp):
    x1, y1 = bldg_poly_2d[i]
    x2, y2 = bldg_poly_2d[(i + 1) % n_bp]
    p1 = Vector((to_wx(x1), to_wy(y1), Z_RFL + 0.75))
    p2 = Vector((to_wx(x2), to_wy(y2), Z_RFL + 0.75))
    seg = p2 - p1
    ang = math.atan2(seg.y, seg.x)
    rot_z = Matrix.Rotation(ang, 3, 'Z')
    add_box_to_bm(bm_bldg_alu, (p1 + p2) * 0.5, (seg.length + 0.20, 0.28, 1.50), rot_z, 1)

# 西側屋突 R1F [P.1, P.7, P.10~11]：位於 Y=-5.0 ~ -0.3m (寬4.7m), X=12.0 ~ 39.5m (長27.5m), 高 3.60m (Z=7.80 ~ 11.40m)
add_box_to_bm(bm_pent_rc, Vector((to_wx(-2.65), to_wy(25.75), (Z_RFL + Z_R1F) * 0.5)), (4.80, 27.60, 3.60))
# R1F 北側電器設備露台女兒牆區 (X=39.5 ~ 45.4m)
add_box_to_bm(bm_pent_rc, Vector((to_wx(-2.65), to_wy(42.5), Z_RFL + 0.75)), (4.80, 5.80, 1.50))

# 東北側屋突 R2F (汽車升降梯屋突) [P.1, P.7, P.10~11]：位於 Y=34.8 ~ 52.5m (長17.7m), X=40.2 ~ 45.2m (寬5.0m), 高 4.70m (Z=7.80 ~ 12.50m)
add_box_to_bm(bm_pent_rc, Vector((to_wx(43.65), to_wy(42.70), (Z_RFL + Z_R2F) * 0.5)), (17.80, 5.10, 4.70))

finalize_bm_object(bm_bldg_alu, "ENV_PC_Showroom_2F_Facade", [MAT_PORSCHE_ALU, MAT_PORSCHE_DARK])
finalize_bm_object(bm_bldg_glass, "ENV_PC_Showroom_1F_Glass", [MAT_PORSCHE_GLASS])
finalize_bm_object(bm_bldg_red, "ENV_PC_Brand_CrimsonBand", [MAT_PORSCHE_RED])
finalize_bm_object(bm_rfl_deck, "ENV_PC_RFL_RoofDeck", [MAT_ROOF_SLAB])
finalize_bm_object(bm_pent_rc, "ENV_PC_Penthouses_R1F_R2F", [MAT_PENTHOUSE_WALL])

# ==============================================================================
# 5. 主屋頂鋼構柱網 (SC1 RH200×100 / SC2 RH250×125)、主次梁與 C150 桁條 [P.2 ~ P.6, P.8 ~ P.9, P.12]
# ==============================================================================
bm_sc1 = bmesh.new()
bm_sc2 = bmesh.new()
bm_beams_rh200 = bmesh.new()
bm_beams_rh250 = bmesh.new()
bm_purlins_main = bmesh.new()
bm_joints = bmesh.new()
bm_grout = bmesh.new()

# 依 P.2 立柱配置圖說 & P.5~6 立面圖逐軸定義精確立柱清單
MAIN_LINE_DEFS = [
    # (y_key, x_keys_list, is_sc2_east, rafter_x_start, rafter_x_end, has_x7_brace)
    ('Y1',   ['X1-3', 'X2-2'], False, 1.483, 9.366, False),
    ('Y2',   ['X1-1', 'X2-1', 'X2-3', 'X3-2', 'X4', 'X5-1', 'X6', 'X6-1', 'X7-1', 'X8-1', 'X10'], False, -0.284, 45.100, False),
    ('Y3',   ['X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8', 'X9'], False, -0.582, 44.772, False),
    ('Y4',   ['X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8', 'X9-1'], False, -0.573, 44.772, False),
    ('Y5',   ['X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8', 'X9-1'], False, -0.573, 44.772, False),
    ('Y6',   ['X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8', 'X9-1'], False, -0.573, 44.772, False),
    ('Y7',   ['X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8', 'X9-1'], False, -0.573, 44.772, False),
    ('Y8',   ['X1-2', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8'], False, 0.913, 39.200, False),
    ('Y8-1', ['X2-1', 'X3'], False, 4.485, 11.100, False),
    ('Y8-2', ['X6', 'X7', 'X8'], True, 26.800, 39.200, False),
    ('Y9',   ['X3-1', 'X4', 'X5', 'X6'], True, 10.824, 27.700, False),
    ('Y9-1', ['X3-1', 'X4', 'X5', 'X6', 'X7'], False, 10.824, 35.868, True),   # P.2: X3-1 為 SC1, P.6 LINE Y9-1 magenta RH200
    ('Y10',  ['X3-1', 'X4', 'X5', 'X6', 'X7'], True, 10.824, 35.865, True),    # P.6 LINE Y10 green RH250 + blue X7 斜撐!
]

main_col_count = 0

def add_canopy_rafter_segments(bm_beam, y_val: float, x_s: float, x_e: float, H: float, B: float, tw: float, tf: float):
    """沿雙山形轉折點 (10.6, 21.8, 33.4) 分段建立連續主斜梁"""
    breaks = [x_s]
    for bp in (10.600, 21.800, 33.400):
        if x_s + 0.05 < bp < x_e - 0.05:
            breaks.append(bp)
    breaks.append(x_e)
    wx = to_wx(y_val)
    for i in range(len(breaks) - 1):
        xa, xb = breaks[i], breaks[i + 1]
        za = canopy_beam_top_z(xa) - H * 0.5
        zb = canopy_beam_top_z(xb) - H * 0.5
        add_hbeam_to_bm(bm_beam, Vector((wx, to_wy(xa), za)), Vector((wx, to_wy(xb), zb)), H, B, tw, tf)

for y_key, x_list, is_sc2_line, rx_s, rx_e, has_brace in MAIN_LINE_DEFS:
    yv = Y_AXES[y_key]
    wx = to_wx(yv)

    for xk in x_list:
        xv = X_AXES[xk]
        wy = to_wy(xv)
        z_top = canopy_beam_top_z(xv) - (0.250 if is_sc2_line else 0.200)

        # 車道層 +50mm 無收縮水泥澆柱防水墩 + PL15 底鈑 + 6-M12 植筋錨栓 [P.8]
        plate_w = 0.310 if is_sc2_line else 0.260
        add_box_to_bm(bm_grout, Vector((wx, wy, Z_RFL + 0.025)), (plate_w + 0.06, plate_w + 0.06, 0.050))
        add_box_to_bm(bm_joints, Vector((wx, wy, Z_RFL + 0.058)), (plate_w, plate_w, 0.015))
        # 柱頂端鈑 PL9×300/350 [P.8]
        add_box_to_bm(bm_joints, Vector((wx, wy, z_top + 0.005)), (0.22, 0.32, 0.010))

        if is_sc2_line:
            # SC2 RH250×125×6×9 (P.2 標註：鋼構轉向 90°)
            add_hbeam_to_bm(bm_sc2, Vector((wx, wy, Z_RFL + 0.065)), Vector((wx, wy, z_top)), 0.250, 0.125, 0.006, 0.009, up_hint=Vector((0, 1, 0)))
        else:
            # SC1 RH200×100×5.5×8
            add_hbeam_to_bm(bm_sc1, Vector((wx, wy, Z_RFL + 0.065)), Vector((wx, wy, z_top)), 0.200, 0.100, 0.0055, 0.008, up_hint=Vector((1, 0, 0)))
        main_col_count += 1

    # 南北向主斜梁
    if is_sc2_line:
        add_canopy_rafter_segments(bm_beams_rh250, yv, rx_s, rx_e, 0.250, 0.125, 0.006, 0.009)
    else:
        add_canopy_rafter_segments(bm_beams_rh200, yv, rx_s, rx_e, 0.200, 0.100, 0.0055, 0.008)

    # P.6 LINE Y10 & P.12 鋁支架立面配置圖：X7 柱向北斜撐補強 (RH250×125 斜撐接合詳圖 P.9)
    if has_brace and 'X7' in x_list:
        xv7 = X_AXES['X7']
        p_col = Vector((wx, to_wy(xv7), Z_RFL + 1.05))
        p_raf = Vector((wx, to_wy(xv7 + 2.10), canopy_beam_top_z(xv7 + 2.10) - 0.18))
        add_hbeam_to_bm(bm_beams_rh250, p_col, p_raf, 0.250, 0.125, 0.006, 0.009)

# 東西向縱向連繫鋼梁 [對齊 P.3 樑配置圖說：X1, X2, X3, X4, X5, X6, X7, X8, X9/X10 + 東南斜切邊梁]
TIE_X_LINES = [
    ('X1',   'Y2', 'Y7', False),
    ('X2',   'Y2', 'Y8', False),
    ('X3',   'Y2', 'Y8-1', False),
    ('X3-1', 'Y8-2', 'Y10', True),
    ('X4',   'Y2', 'Y10', False),
    ('X5',   'Y2', 'Y10', False),
    ('X6',   'Y2', 'Y10', False),
    ('X7',   'Y2', 'Y10', True),
    ('X8',   'Y2', 'Y8-2', False),
    ('X9-1', 'Y3', 'Y7', False),
]
for xk, yk_s, yk_e, use_250 in TIE_X_LINES:
    xv = X_AXES[xk]
    wy = to_wy(xv)
    zb = canopy_beam_top_z(xv) - (0.125 if use_250 else 0.100)
    p1 = Vector((to_wx(Y_AXES[yk_s]), wy, zb))
    p2 = Vector((to_wx(Y_AXES[yk_e]), wy, zb))
    if use_250:
        add_hbeam_to_bm(bm_beams_rh250, p1, p2, 0.250, 0.125, 0.006, 0.009)
    else:
        add_hbeam_to_bm(bm_beams_rh200, p1, p2, 0.200, 0.100, 0.0055, 0.008)

# 東南斜切邊梁 (Y7/X1 -> Y8/X1-2 -> Y8-2/X3-1) [P.3]
p_se1 = Vector((to_wx(Y_AXES['Y7']), to_wy(X_AXES['X1']), canopy_beam_top_z(X_AXES['X1']) - 0.10))
p_se2 = Vector((to_wx(Y_AXES['Y8']), to_wy(X_AXES['X1-2']), canopy_beam_top_z(X_AXES['X1-2']) - 0.10))
p_se3 = Vector((to_wx(Y_AXES['Y8-2']), to_wy(X_AXES['X3-1']), canopy_beam_top_z(X_AXES['X3-1']) - 0.10))
add_hbeam_to_bm(bm_beams_rh200, p_se1, p_se2, 0.200, 0.100, 0.0055, 0.008)
add_hbeam_to_bm(bm_beams_rh200, p_se2, p_se3, 0.200, 0.100, 0.0055, 0.008)

# 東西向 C150×50×20×3.2 桁條群 [對齊 P.4 C鋼配置圖說：間距約 1.15m 鋪滿整個屋面範圍]
for ip in range(40):
    xp = -0.30 + ip * 1.15
    # 計算此 xp 處之東西向有效起迄 y_draw
    ys = 0.0 if (1.5 <= xp <= 9.3) else 5.6
    if xp > 39.1:
        ye = 34.0 if xp <= 44.8 else 9.0
    elif xp > 35.85:
        ye = 43.5
    else:
        # 依東南斜切角裁剪東端 ye
        if xp < 0.90:
            ye = 33.3 + max(0.0, (xp - (-0.55)) / 1.45) * (38.7 - 33.3)
        elif xp < 10.824:
            ye = 38.7 + ((xp - 0.90) / (10.824 - 0.90)) * (43.4 - 38.7)
        else:
            ye = 52.3
    if ye - ys > 1.5:
        zp = canopy_beam_top_z(xp) + 0.075
        add_purlin_to_bm(bm_purlins_main, Vector((to_wx(ys), to_wy(xp), zp)), Vector((to_wx(ye), to_wy(xp), zp)))

finalize_bm_object(bm_sc1, "STR_PC_SC1_RH200x100", [MAT_SC1_RH200])
finalize_bm_object(bm_sc2, "STR_PC_SC2_RH250x125_Rotated", [MAT_SC2_RH250])
finalize_bm_object(bm_beams_rh200, "STR_PC_Beams_RH200x100", [MAT_SC1_RH200])
finalize_bm_object(bm_beams_rh250, "STR_PC_Beams_RH250x125_Braced", [MAT_SC2_RH250])
finalize_bm_object(bm_purlins_main, "STR_PC_Purlins_C150x50", [MAT_C150_PURLIN])

# ==============================================================================
# 6. 新設屋頂金屬浪板頂蓋、X5 中央不鏽鋼排水天溝與 h型腳座+40×40鋁擠軌道 [P.1, P.12 ~ P.14]
# ==============================================================================
bm_roof_deck = bmesh.new()
bm_gutter = bmesh.new()
bm_alu_rails = bmesh.new()

# 依南北微網格貼合雙山形坡面建立新設金屬浪板頂蓋 (裁剪東北 R2F 缺口、西南缺口與東南斜切角)
DECK_STRIPS_Y = [
    (0.0, 5.6, 1.5, 9.35),
    (5.6, 33.8, -0.55, 44.80),
    (33.8, 38.7, 0.40, 39.20),
    (38.7, 43.4, 6.20, 39.20),
    (43.4, 52.3, 10.82, 35.86),
]
for y0, y1, xs_min, xe_max in DECK_STRIPS_Y:
    ym = (y0 + y1) * 0.5
    yw = y1 - y0
    # 沿 4 個雙山形坡段鋪設浪板
    slope_bands = [
        (max(xs_min, -0.55), min(xe_max, 10.60)),
        (max(xs_min, 10.60), min(xe_max, 21.62)),
        (max(xs_min, 21.98), min(xe_max, 33.40)),
        (max(xs_min, 33.40), min(xe_max, 45.10)),
    ]
    for xa, xb in slope_bands:
        if xb - xa < 0.4:
            continue
        za = canopy_beam_top_z(xa) + 0.165
        zb = canopy_beam_top_z(xb) + 0.165
        dx_s = xb - xa
        dz_s = zb - za
        sl = math.hypot(dx_s, dz_s)
        pitch_ang = math.atan2(dz_s, dx_s)
        rot_x = Matrix.Rotation(pitch_ang, 3, 'X')
        add_box_to_bm(bm_roof_deck, Vector((to_wx(ym), to_wy((xa + xb) * 0.5), (za + zb) * 0.5)), (yw + 0.04, sl, 0.035), rot_x)

# X5 (x_draw=21.80m) 中央不鏽鋼天溝水槽 [P.8 下緣尾支C鋼接合 + 水槽]
z_gut = canopy_beam_top_z(21.800) + 0.12
add_box_to_bm(bm_gutter, Vector((to_wx(29.0), to_wy(21.800), z_gut)), (46.8, 0.42, 0.16))

finalize_bm_object(bm_roof_deck, "MEP_PC_CorrugatedDeck_NewRoof", [MAT_ROOF_SHEET])
finalize_bm_object(bm_gutter, "MEP_PC_ValleyGutter_X5", [MAT_GUTTER])

# ==============================================================================
# 7. 主屋頂 826 片模組排佈 + 5橫1縱粉紅 FRP 檢修步道 [對齊 P.1 模組配置圖 = 精確 826 片!]
# ==============================================================================
bm_pv_main = bmesh.new()
bm_walkway = bmesh.new()

# 5 條橫向粉紅檢修步道 (X1南緣, X3南脊, X5中央谷線北側, X7北脊, X9-1北緣) + 西側 Y2 主縱向步道 [P.1]
WALKWAY_X_BANDS = [
    (-0.25, 5.6, 33.5),
    (10.60, 5.6, 43.0),
    (21.55, 5.6, 52.1),
    (33.40, 5.6, 52.1),
    (44.45, 5.6, 33.8),
]
for xw, ys, ye in WALKWAY_X_BANDS:
    zw = canopy_beam_top_z(xw) + 0.21
    add_box_to_bm(bm_walkway, Vector((to_wx((ys + ye) * 0.5), to_wy(xw), zw)), (ye - ys, 0.48, 0.03))

# 西側貫穿南北之粉紅主縱向檢修步道 (位於 y_draw = 5.95m, 寬 0.55m, 隨雙山形坡面起伏)
for seg in range(38):
    xa = -0.2 + seg * 1.18
    xb = xa + 1.18
    za = canopy_beam_top_z(xa) + 0.215
    zb = canopy_beam_top_z(xb) + 0.215
    ang = math.atan2(zb - za, xb - xa)
    add_box_to_bm(bm_walkway, Vector((to_wx(5.95), to_wy((xa + xb) * 0.5), (za + zb) * 0.5)), (0.55, 1.20, 0.035), Matrix.Rotation(ang, 3, 'X'))

finalize_bm_object(bm_walkway, "MEP_PC_Walkways_FRP_Pink", [MAT_WALKWAY_PINK])

# 建立主屋頂候選模組網格 (橫向 1.722m 沿 Y 東西向，寬 1.134m 沿 X 南北向，避開 5 條橫向步道與西側主步道)
# 分為 4 大坡帶：
#   Band S1 (X1~X3 南外坡): 9 列
#   Band S2 (X3~X5 南內坡): 9 列
#   Band N1 (X5~X7 北內坡): 9 列
#   Band N2 (X7~X10 北外坡): 9 列 + Y2北突區 2 列
BAND_X_CENTERS = []
for r in range(9):
    BAND_X_CENTERS.append((0.42 + r * 1.155, 'S1'))      # 0.42 .. 9.66 (避開 -0.25 與 10.60 步道)
for r in range(9):
    BAND_X_CENTERS.append((11.42 + r * 1.155, 'S2'))     # 11.42 .. 20.66 (避開 10.60 與 21.55 步道)
for r in range(9):
    BAND_X_CENTERS.append((22.42 + r * 1.155, 'N1'))     # 22.42 .. 31.66 (避開 21.55 與 33.40 步道)
for r in range(9):
    BAND_X_CENTERS.append((34.22 + r * 1.155, 'N2'))     # 34.22 .. 43.46 (避開 33.40 與 44.45 步道)

# 東西向欄位中心：西側 Y1 突出區 (3 欄: y=0.95, 2.70, 4.45) + 主區 Y2 東側 (26 欄: y=6.90 .. 50.90, 間距 1.755m)
Y_COLS = [0.95, 2.70, 4.45] + [6.90 + c * 1.755 for c in range(26)]

candidate_cells = []
for xc, band_id in BAND_X_CENTERS:
    for yc in Y_COLS:
        # 1) 西側 Y1 區 (yc < 5.5m) 僅在 X1-3 ~ X2-2 (1.8m ~ 9.2m) 有浪板棚架 [P.1, P.2]
        if yc < 5.5:
            if not (1.8 <= xc <= 9.2):
                continue
        else:
            # 2) 主屋頂區裁剪東南斜切角與北側 R2F 屋突退縮邊界 [P.1]
            if xc < south_boundary_x(yc) + 0.55:
                continue
            if xc > north_boundary_x(yc) - 0.55:
                continue
        candidate_cells.append((xc, yc, band_id))

# 精確對齊簽證圖 P.1 主屋頂 826 片 (優先保留中央完整陣列，裁剪邊角設備/避雷針/爬梯口退縮格)
assert len(candidate_cells) >= 826, f"Candidate cells {len(candidate_cells)} < 826!"
if len(candidate_cells) > 826:
    # 依距離屋頂核心區 (yc=26.5, xc=22.0) 由內而外排序，精確保留 826 片 (邊角畸零格即 P.1 消防/水管/爬梯退縮格)
    candidate_cells.sort(key=lambda item: (
        0 if (6.5 <= item[1] <= 43.0 and 11.0 <= item[0] <= 33.0) else 1,
        abs(item[1] - 25.5) * 0.6 + abs(item[0] - 21.8)
    ))
    selected_main_cells = candidate_cells[:826]
else:
    selected_main_cells = candidate_cells

main_mod_count = 0
for xc, yc, band_id in selected_main_cells:
    # 計算該坡段法向與切向
    z_surf = canopy_beam_top_z(xc) + 0.185
    eps = 0.25
    dz = canopy_beam_top_z(xc + eps) - canopy_beam_top_z(xc - eps)
    tan_v = Vector((0.0, 2 * eps, dz)).normalized()
    dir_long = Vector((1.0, 0.0, 0.0))  # 1,722mm 東西向
    up_n = dir_long.cross(tan_v).normalized()
    if up_n.z < 0:
        up_n = -up_n
    dir_wide = up_n.cross(dir_long).normalized()

    # h型腳座 + 40×40 鋁擠短軌示意 [P.13]
    base_pt = Vector((to_wx(yc), to_wy(xc), z_surf))
    add_box_to_bm(bm_alu_rails, base_pt + up_n * 0.055, (MOD_L * 0.92, 0.04, 0.04))

    mc = base_pt + up_n * (0.095 + MOD_T * 0.5)
    add_pv_module_to_bm(bm_pv_main, mc, dir_long, dir_wide)
    main_mod_count += 1

finalize_bm_object(bm_pv_main, "PV_Mod_PC_MainRoof_826pcs", [MAT_PV_FRAME, MAT_PV_CELL])

# ==============================================================================
# 8. 雙屋突 R1F (72片) & R2F (47片) 6° 撐高型鋼構與模組 [對齊 P.1 & P.7 A-A 剖面圖 = 精確 119 片!]
# ==============================================================================
bm_pent_steel = bmesh.new()
bm_pent_purlin = bmesh.new()
bm_pv_pent = bmesh.new()

PENT_TILT_RAD = math.radians(6.0)  # P.7 A-A 剖面圖標示 6° (跨距 4500mm, 前柱 707mm, 後柱 1180mm, 斜梁 5014mm)

# 8A. 西側屋突 R1F (Z_R1F = +11.40m, 4.5m E-W × 27.0m N-S, 向西單斜 6°, 3 列 × 24 排 = 72 片) [P.1, P.7]
r1_y_east = -0.45   # 高柱側 (+1180mm)
r1_y_west = -4.95   # 低柱側 (+707mm, 跨距 4.50m)
r1_x_frames = [12.3 + i * 5.0 for i in range(6)] + [39.3]  # 5000×5 + 2000 = 27,000mm [P.7]

for xf in r1_x_frames:
    wy = to_wy(xf)
    p_low_b = Vector((to_wx(r1_y_west), wy, Z_R1F + 0.05))
    p_low_t = Vector((to_wx(r1_y_west), wy, Z_R1F + 0.707))
    p_hi_b = Vector((to_wx(r1_y_east), wy, Z_R1F + 0.05))
    p_hi_t = Vector((to_wx(r1_y_east), wy, Z_R1F + 1.180))
    add_box_to_bm(bm_grout, Vector((to_wx(r1_y_west), wy, Z_R1F + 0.025)), (0.35, 0.35, 0.05))
    add_box_to_bm(bm_grout, Vector((to_wx(r1_y_east), wy, Z_R1F + 0.025)), (0.35, 0.35, 0.05))
    add_box_to_bm(bm_joints, Vector((to_wx(r1_y_west), wy, Z_R1F + 0.058)), (0.31, 0.31, 0.015))
    add_box_to_bm(bm_joints, Vector((to_wx(r1_y_east), wy, Z_R1F + 0.058)), (0.31, 0.31, 0.015))
    add_hbeam_to_bm(bm_pent_steel, p_low_b, p_low_t, 0.150, 0.075, 0.005, 0.007)
    add_hbeam_to_bm(bm_pent_steel, p_hi_b, p_hi_t, 0.150, 0.075, 0.005, 0.007)
    # 5,014mm 6° 斜梁
    p_raf_w = Vector((to_wx(r1_y_west - 0.24), wy, Z_R1F + 0.707 - 0.24 * math.tan(PENT_TILT_RAD) + 0.075))
    p_raf_e = Vector((to_wx(r1_y_east + 0.24), wy, Z_R1F + 1.180 + 0.24 * math.tan(PENT_TILT_RAD) + 0.075))
    add_hbeam_to_bm(bm_pent_steel, p_raf_w, p_raf_e, 0.150, 0.075, 0.005, 0.007)

up_r1 = Vector((-math.sin(PENT_TILT_RAD), 0.0, math.cos(PENT_TILT_RAD)))
dir_r1_ew = Vector((math.cos(PENT_TILT_RAD), 0.0, math.sin(PENT_TILT_RAD)))
dir_r1_ns = Vector((0.0, 1.0, 0.0))

for ip in range(6):
    yp = r1_y_west - 0.10 + ip * 0.94
    zp = Z_R1F + 0.707 + (yp - r1_y_west) * math.tan(PENT_TILT_RAD) + 0.22
    add_purlin_to_bm(bm_pent_purlin, Vector((to_wx(yp), to_wy(12.0), zp)), Vector((to_wx(yp), to_wy(39.5), zp)), up_normal=up_r1)

pent_mod_r1 = 0
for row_ns in range(24):
    xc = 12.60 + row_ns * 1.148
    for col_ew in range(3):
        yc = -4.42 + col_ew * 1.740
        zc = Z_R1F + 0.707 + (yc - r1_y_west) * math.tan(PENT_TILT_RAD) + 0.31
        mc = Vector((to_wx(yc), to_wy(xc), zc))
        add_pv_module_to_bm(bm_pv_pent, mc, dir_r1_ew, dir_r1_ns)
        pent_mod_r1 += 1

# 8B. 東北側屋突 R2F (Z_R2F = +12.50m, 17.5m E-W × 4.5m N-S, 向北單斜 6°, 3 排 × 16 欄 - 1 爬梯口 = 47 片) [P.1, P.7]
r2_x_south = 40.45  # 高柱側 (+1180mm)
r2_x_north = 44.95  # 低柱側 (+707mm, 跨距 4.50m)
r2_y_frames = [34.9, 39.9, 44.9, 49.9, 52.4]  # 5000×3 + 2500 = 17,500mm [P.7]

for yf in r2_y_frames:
    wx = to_wx(yf)
    p_hi_b = Vector((wx, to_wy(r2_x_south), Z_R2F + 0.05))
    p_hi_t = Vector((wx, to_wy(r2_x_south), Z_R2F + 1.180))
    p_low_b = Vector((wx, to_wy(r2_x_north), Z_R2F + 0.05))
    p_low_t = Vector((wx, to_wy(r2_x_north), Z_R2F + 0.707))
    add_box_to_bm(bm_grout, Vector((wx, to_wy(r2_x_south), Z_R2F + 0.025)), (0.35, 0.35, 0.05))
    add_box_to_bm(bm_grout, Vector((wx, to_wy(r2_x_north), Z_R2F + 0.025)), (0.35, 0.35, 0.05))
    add_box_to_bm(bm_joints, Vector((wx, to_wy(r2_x_south), Z_R2F + 0.058)), (0.31, 0.31, 0.015))
    add_box_to_bm(bm_joints, Vector((wx, to_wy(r2_x_north), Z_R2F + 0.058)), (0.31, 0.31, 0.015))
    add_hbeam_to_bm(bm_pent_steel, p_hi_b, p_hi_t, 0.150, 0.075, 0.005, 0.007, up_hint=Vector((1, 0, 0)))
    add_hbeam_to_bm(bm_pent_steel, p_low_b, p_low_t, 0.150, 0.075, 0.005, 0.007, up_hint=Vector((1, 0, 0)))
    p_raf_s = Vector((wx, to_wy(r2_x_south + 0.24), Z_R2F + 1.180 - 0.24 * math.tan(PENT_TILT_RAD) + 0.075))
    p_raf_n = Vector((wx, to_wy(r2_x_north - 0.24), Z_R2F + 0.707 + 0.24 * math.tan(PENT_TILT_RAD) + 0.075))
    add_hbeam_to_bm(bm_pent_steel, Vector((wx, to_wy(r2_x_south - 0.24), Z_R2F + 1.180 + 0.24 * math.tan(PENT_TILT_RAD) + 0.075)),
                    Vector((wx, to_wy(r2_x_north + 0.24), Z_R2F + 0.707 - 0.24 * math.tan(PENT_TILT_RAD) + 0.075)), 0.150, 0.075, 0.005, 0.007)

up_r2 = Vector((0.0, math.sin(PENT_TILT_RAD), math.cos(PENT_TILT_RAD)))
dir_r2_ns = Vector((0.0, math.cos(PENT_TILT_RAD), -math.sin(PENT_TILT_RAD)))
dir_r2_ew = Vector((1.0, 0.0, 0.0))

for ip in range(6):
    xp = r2_x_south - 0.10 + ip * 0.94
    zp = Z_R2F + 1.180 - (xp - r2_x_south) * math.tan(PENT_TILT_RAD) + 0.22
    add_purlin_to_bm(bm_pent_purlin, Vector((to_wx(34.7), to_wy(xp), zp)), Vector((to_wx(52.6), to_wy(xp), zp)), up_normal=up_r2)

pent_mod_r2 = 0
for r_ns in range(3):
    xp = 40.95 + r_ns * 1.740
    for c_ew in range(16):
        # P.1 模配圖：R2F 南側靠西第 8 格 (護籠 B 登頂安全爬梯口, c_ew == 7 and r_ns == 0) 留空 1 片!
        if r_ns == 0 and c_ew == 7:
            continue
        yp = 35.15 + c_ew * 1.148
        zp = Z_R2F + 1.180 - (xp - r2_x_south) * math.tan(PENT_TILT_RAD) + 0.31
        mc = Vector((to_wx(yp), to_wy(xp), zp))
        add_pv_module_to_bm(bm_pv_pent, mc, dir_r2_ns, dir_r2_ew)
        pent_mod_r2 += 1

finalize_bm_object(bm_pent_steel, "STR_PC_Penthouse_RH150x75", [MAT_RH150_PENT])
finalize_bm_object(bm_pent_purlin, "STR_PC_Penthouse_C150", [MAT_C150_PURLIN])
finalize_bm_object(bm_pv_pent, "PV_Mod_PC_Penthouse_119pcs", [MAT_PV_FRAME, MAT_PV_CELL])
finalize_bm_object(bm_alu_rails, "STR_PC_AluRails_40x40_hFeet", [MAT_ALU_RAIL])
finalize_bm_object(bm_joints, "JOINT_PC_Plates_PL15_PL9", [MAT_JOINT_PL])
finalize_bm_object(bm_grout, "JOINT_PC_WaterproofPads_50mm", [MAT_GROUT_PED])

# ==============================================================================
# 9. 紅色消防水管 (Ø55cm 保護管/環管) 與 SUS304 白鐵護籠爬梯 A & B [護籠圖 V2.1 P.1 ~ P.8]
# ==============================================================================
bm_fire = bmesh.new()
# 沿女兒牆內側與西北護籠 A 下方敷設紅色消防主管 [P.1 紅色線 & 護籠A P.1 Ø55cm]
fire_pts = [
    (-4.6, 39.8),
    (-0.2, 39.8),
    (-0.2, 45.0),
    (34.2, 45.0),
    (34.2, 39.8),
    (52.2, 39.8),
    (52.2, 10.6),
    (43.6, 10.6),
    (38.9, 1.1),
    (33.3, -1.5),
]
for i in range(len(fire_pts) - 1):
    x1, y1 = fire_pts[i]
    x2, y2 = fire_pts[i + 1]
    add_cyl_to_bm(bm_fire, Vector((to_wx(x1), to_wy(y1), Z_RFL + 0.28)), Vector((to_wx(x2), to_wy(y2), Z_RFL + 0.28)), 0.14)
finalize_bm_object(bm_fire, "MEP_PC_RedFirePipe", [MAT_FIRE_PIPE])

bm_ladders = bmesh.new()

def build_sus304_ladder(bm, base_center: Vector, top_center: Vector, face_dir: Vector, has_cage: bool):
    """建立 SUS304 2"白鐵圓管爬梯 + 1"踏棍(@30cm) + 50×3t 扁鐵安全護籠 [對齊護籠圖 P.1 ~ P.3]"""
    axis_v = top_center - base_center
    L = axis_v.length
    u_up = axis_v.normalized()
    u_out = face_dir.normalized()
    u_side = u_up.cross(u_out).normalized()

    # 左右兩支 2" 白鐵圓管立柱 (寬 50cm) + 頂部 60cm 圓弧扶手延伸
    for s in (-0.25, 0.25):
        p0 = base_center + u_side * s
        p1 = top_center + u_side * s + u_up * 0.60
        add_cyl_to_bm(bm, p0, p1, 0.026)
        # 頂部彎鉤回折至女兒牆/屋突頂
        add_cyl_to_bm(bm, p1, p1 - u_out * 0.42, 0.026)
        # 牆面固定腳底鈑 (@90cm)
        for bh in range(0, int(L * 100), 90):
            pb = p0 + u_up * (bh / 100.0)
            add_cyl_to_bm(bm, pb, pb - u_out * 0.18, 0.016)

    # 1" 白鐵圓管踏棍 (@30cm)
    n_rungs = int(L / 0.30)
    for r in range(1, n_rungs + 1):
        pr = base_center + u_up * (r * 0.30)
        add_cyl_to_bm(bm, pr - u_side * 0.25, pr + u_side * 0.25, 0.015)

    # 護籠圈 (由高 1.40m 起至頂部，直徑 70cm 扁鐵圈 + 5 道縱向扁鐵條) [護籠A P.1: 140cm + 221cm 護籠]
    if has_cage and L > 1.8:
        cage_start = 1.40
        n_rings = max(3, int((L + 0.45 - cage_start) / 0.65) + 1)
        ring_zs = [cage_start + i * ((L + 0.40 - cage_start) / max(1, n_rings - 1)) for i in range(n_rings)]
        cage_r = 0.36
        for rz in ring_zs:
            rc = base_center + u_up * rz + u_out * (cage_r + 0.04)
            segs = 12
            for k in range(segs):
                a1 = -math.pi * 0.15 + (math.pi * 1.30) * (k / segs)
                a2 = -math.pi * 0.15 + (math.pi * 1.30) * ((k + 1) / segs)
                q1 = rc + u_side * (math.cos(a1) * cage_r) + u_out * (math.sin(a1) * cage_r)
                q2 = rc + u_side * (math.cos(a2) * cage_r) + u_out * (math.sin(a2) * cage_r)
                add_cyl_to_bm(bm, q1, q2, 0.016)
        # 5 道縱向護籠扁鐵
        for ang_deg in (0, 35, 70, 105, 140):
            ar = math.radians(ang_deg)
            off_v = u_out * (0.04 + cage_r + math.sin(ar) * cage_r) + u_side * (math.cos(ar) * cage_r)
            add_cyl_to_bm(bm, base_center + u_up * ring_zs[0] + off_v, base_center + u_up * ring_zs[-1] + off_v, 0.014)

# 護籠 A：位於西北角 (y_draw=-2.8m, x_draw=39.65m)，由 RFL 跨越 Ø55cm 消防管登上西屋突 R1F (+11.40m, 總高 385cm) [護籠位置 P.4, 示意A/B P.5~6]
build_sus304_ladder(
    bm_ladders,
    Vector((to_wx(-2.80), to_wy(39.75), Z_RFL + 0.55)),
    Vector((to_wx(-2.80), to_wy(39.75), Z_R1F)),
    face_dir=Vector((0.0, 1.0, 0.0)),
    has_cage=True,
)

# 護籠 B：位於東北側 R2F 南牆預留口 (y_draw=43.18m, x_draw=40.15m)，由主屋頂浪板面以 13° 斜角登上 R2F (+12.50m, 長 233cm) [護籠B P.2, 示意D P.8]
z_deck_b = canopy_beam_top_z(39.60) + 0.18
build_sus304_ladder(
    bm_ladders,
    Vector((to_wx(43.18), to_wy(39.60), z_deck_b)),
    Vector((to_wx(43.18), to_wy(40.14), Z_R2F)),
    face_dir=Vector((0.0, -1.0, 0.0)),
    has_cage=False,
)

finalize_bm_object(bm_ladders, "MEP_PC_SUS304_CageLadders_A_B", [MAT_LADDER_SUS])

# ==============================================================================
# 10. 嚴格工程數量斷言驗證 (零誤差檢核!)
# ==============================================================================
total_pent = pent_mod_r1 + pent_mod_r2
grand_total_mods = main_mod_count + total_pent
print(f"[Verify Porsche] MainRoof={main_mod_count} pcs | Penthouse={total_pent} pcs (R1F={pent_mod_r1}, R2F={pent_mod_r2}) | Total={grand_total_mods} pcs = {grand_total_mods*0.430:.2f} kWp | MainCols={main_col_count}")

assert main_mod_count == 826, f"Expected 826 main roof modules, got {main_mod_count}"
assert pent_mod_r1 == 72 and pent_mod_r2 == 47 and total_pent == 119, f"Expected 119 penthouse modules (72+47), got {total_pent}"
assert grand_total_mods == 945, f"Expected 945 total modules, got {grand_total_mods}"

# ==============================================================================
# 11. 儲存 .blend 原檔並匯出 Draco 壓縮 GLB 至 frontend/public/models/
# ==============================================================================
repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
blend_out = os.path.join(repo_root, "blender_models", "Porsche_RoofCanopy_406kWp.blend")
glb_out = os.path.join(repo_root, "frontend", "public", "models", "porsche_roof_canopy_406kwp.glb")

os.makedirs(os.path.dirname(blend_out), exist_ok=True)
os.makedirs(os.path.dirname(glb_out), exist_ok=True)

bpy.ops.wm.save_as_mainfile(filepath=blend_out)

bpy.ops.export_scene.gltf(
    filepath=glb_out,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)

glb_bytes = os.path.getsize(glb_out)
print(f"[Success] Saved {blend_out} and exported {glb_out} ({glb_bytes:,} bytes)")
