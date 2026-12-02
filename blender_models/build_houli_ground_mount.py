# -*- coding: utf-8 -*-
"""
Blender 5.3 1:1 Engineering BIM Builder
案場：日益牛稠坑太陽光電發電系統工程（台中市后里區牛稠坑段 115-104 地號）
依據：《台中后里牛稠坑-簽證圖.pdf》全套 50 頁 (M-00 ~ M-38 + 基礎座修改位置圖 & 基礎加柱圖說 C~H 型式)

工程規格精確對位：
- 模組：茂迪 XN60CD-385-B (1,755 × 1,038 × 40 mm, 385 Wp)
  * A區 (東北陡坡 8° 東西向)：22 桌 × 8 列 = 1,704 片
  * B區 (東南陡坡 8° 東西向)：19 桌 × 8 列 = 1,936 片
  * C區 (西北緩坡 5° 朝南)：12 桌 = 1,345 片
  * D區 (西南緩坡 5° 朝南)：6 桌 = 250 片
  * 總計 = 5,235 片 (2,015.475 kWp) — 零誤差驗證
- 鋼柱與基礎總數：
  * 陡坡區重力式基礎：A區 156 柱 + B區 168 柱 = 324 座 [M-05]
  * 緩坡區重力式基礎：C區 116 柱 + D區 28 柱 = 144 座 [M-04]
  * 全場總計 = 468 支柱 [M-33] — 零誤差驗證
  * 含 P.39~45 二次植筋加高柱墩 (400×400mm, C~H 型式 H=530~1280mm) + 200×200 無收縮水泥墩座 + PL16×175×150 底鈑
- 鋼構斷面：
  * SC 柱 / SG 主斜梁：RH150×75×5×7 (SN400B)
  * SB 屋面桁條：C125×50×20×2.3 (A36)
- 三大機電站體 [M-09, M-35 ~ M-38]：
  1. 設備掛箱骨架 (18.0 × 5.0 m, H=3.404m, RH100×100×6×8 + 藍浪板 + 6尺鍍鋅菱形網 + 16台 PV-125KH-U 逆變器 + 16座 DC箱 + 監控箱)
  2. 自設變電站 (8.95 × 5.0 m, RC座 + 6尺菱形網 + DS+PT / VCB / 3Φ 2150kVA TR / AC1 / AC2 + #C1/#C2 300×100 鋁線槽)
  3. 北口錶箱站體 (6.4 × 5.0 m, DS / MOF / LBS) & 台電配電場所基礎 (5.0 × 2.0 m)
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

# 模組尺寸 (m) [M-01, M-10]
MOD_L = 1.755
MOD_W = 1.038
MOD_T = 0.040
PITCH_L = 1.765   # 1755 + 10mm 壓塊間隙 (驗證 8*1765-10=14110, 15*1765-10=26465, 5*1765-10=8815!)
PITCH_W = 1.063   # 1038 + 25mm 壓塊間隙 (驗證 30*1063-25=31865, 23*1063-25=24424, 5*1063-25=5290!)

# 型鋼尺寸 (m) [M-08, M-11]
H_DEPTH = 0.150
H_WIDTH = 0.075
H_TW = 0.005
H_TF = 0.007

C_DEPTH = 0.125
C_WIDTH = 0.050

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

MAT_PV_CELL = make_pbr_mat("HK_PV_Cell_Motech385", (0.035, 0.085, 0.24), metallic=0.35, roughness=0.16)
MAT_PV_FRAME = make_pbr_mat("HK_PV_AluFrame", (0.80, 0.83, 0.87), metallic=0.85, roughness=0.28)
MAT_STEEL_HDG = make_pbr_mat("HK_Steel_RH150_HDG", (0.64, 0.68, 0.72), metallic=0.82, roughness=0.34)
MAT_PURLIN_C125 = make_pbr_mat("HK_Purlin_C125", (0.74, 0.78, 0.82), metallic=0.86, roughness=0.28)
MAT_JOINT_PL = make_pbr_mat("HK_Joint_Plate_A36", (0.22, 0.46, 0.68), metallic=0.76, roughness=0.32)
MAT_BOLT = make_pbr_mat("HK_AnchorBolt_M16", (0.90, 0.72, 0.18), metallic=0.90, roughness=0.24)
MAT_GROUT = make_pbr_mat("HK_Grout_200x200", (0.52, 0.54, 0.52), metallic=0.0, roughness=0.85)
MAT_RC_FOOTING = make_pbr_mat("HK_RC_Footing_1000", (0.62, 0.63, 0.61), metallic=0.0, roughness=0.88)
MAT_RC_PEDESTAL = make_pbr_mat("HK_RC_Pedestal_CH", (0.86, 0.56, 0.20), metallic=0.05, roughness=0.72)
MAT_REBAR = make_pbr_mat("HK_Rebar_SD280", (0.76, 0.28, 0.12), metallic=0.68, roughness=0.45)

MAT_TERRAIN_GRASS = make_pbr_mat("HK_Hillside_Grass", (0.25, 0.42, 0.20), metallic=0.0, roughness=0.92)
MAT_TERRAIN_SOIL = make_pbr_mat("HK_Graded_Terrace", (0.42, 0.37, 0.29), metallic=0.0, roughness=0.94)
MAT_ROAD = make_pbr_mat("HK_Access_Road", (0.36, 0.37, 0.39), metallic=0.0, roughness=0.86)
MAT_TOE_WALL = make_pbr_mat("HK_Retaining_ToeWall", (0.54, 0.55, 0.53), metallic=0.0, roughness=0.88)
MAT_DITCH = make_pbr_mat("HK_Drainage_Ditch", (0.46, 0.50, 0.54), metallic=0.0, roughness=0.82)
MAT_SANDBAG = make_pbr_mat("HK_Sandbag_Bund", (0.66, 0.58, 0.40), metallic=0.0, roughness=0.92)

MAT_CANOPY_ROOF = make_pbr_mat("HK_Canopy_BlueRoof", (0.08, 0.28, 0.66), metallic=0.55, roughness=0.35)
MAT_FENCE_MESH = make_pbr_mat("HK_Diamond_Fence", (0.58, 0.63, 0.66), metallic=0.78, roughness=0.38)
MAT_INV_WHITE = make_pbr_mat("HK_PrimeVOLT_125K", (0.90, 0.92, 0.94), metallic=0.35, roughness=0.30)
MAT_INV_ACCENT = make_pbr_mat("HK_Inverter_BlueBar", (0.10, 0.42, 0.78), metallic=0.45, roughness=0.28)
MAT_SWGR_CABINET = make_pbr_mat("HK_MV_Switchgear", (0.74, 0.77, 0.75), metallic=0.48, roughness=0.36)
MAT_TR_GREEN = make_pbr_mat("HK_TR_2150kVA", (0.18, 0.38, 0.28), metallic=0.55, roughness=0.36)
MAT_CABLE_TRAY = make_pbr_mat("HK_Alu_CableTray", (0.76, 0.79, 0.83), metallic=0.82, roughness=0.30)

# ==============================================================================
# 2. 山坡地高程函數 terrain_z(x, y) [對齊 M-01 ~ M-07]
# 座標系：
#   +X = 東 (上邊坡陡坡側), -X = 西 (緩坡側)
#   +Y = 北 (A區 LINE 1 & 北口錶箱站體), -Y = 南 (B區 LINE 82 & D區 LINE 118)
#   +Z = 高程 (以 EL+302.50m 為 Z=0.0m 基準)
# ==============================================================================
def toe_line_x(y: float) -> float:
    """下邊坡底線 X 座標：在 LINE 64 (y=-58m) 以北位於 X=1.0m，往南隨 B2~B5 東縮斜切至 X=11.5m"""
    if y >= -58.0:
        return 1.0
    t = min(1.0, (-58.0 - y) / 116.0)
    return 1.0 + t * 10.8

def terrain_z(x: float, y: float) -> float:
    """回傳后里牛稠坑段真實地形高程 Z (m)"""
    # 南北向微緩坡 (M-04: EL+303.32 -> EL+302.47, 約 0.6% ~ 1.2%)
    ns_base = 0.55 + 0.0045 * max(-180.0, min(220.0, y))
    x_toe = toe_line_x(y)
    if x <= x_toe - 0.6:
        # 西側緩坡區 (C區、D區)：由下邊坡底線往西微降 1.8° (tan 1.8° ≈ 0.031)
        return ns_base + (x - (x_toe - 0.6)) * 0.028
    elif x < x_toe + 0.4:
        # 下邊坡底線擋土崁牆過渡帶 (+0.65m 高差：EL+302.60 -> EL+303.25)
        u = (x - (x_toe - 0.6)) / 1.0
        return ns_base + u * 0.65
    else:
        # 東側陡坡區 (A區、B區)：若在設備站整地平台 (X=19.8~26.8, Y=-34.5~-2.0) 則削平為台階
        slope_tan = math.tan(math.radians(7.35))
        raw_z = ns_base + 0.65 + (x - (x_toe + 0.4)) * slope_tan
        if -34.0 <= y <= -2.0 and 19.6 <= x <= 27.2:
            # 自設升壓站與 18×5m 掛箱鋼棚整地平台高程
            pad_z = ns_base + 0.65 + (21.5 - (x_toe + 0.4)) * slope_tan
            return pad_z
        return raw_z

# ==============================================================================
# 3. BMesh 批次幾何建構工具 (維持極低 Draw Calls 與 60 FPS 流暢度)
# ==============================================================================
def add_box_to_bm(bm, center: Vector, size_xyz, rot_mat: Matrix = None, mat_idx: int = 0):
    sx, sy, sz = size_xyz
    m = Matrix.Translation(center)
    if rot_mat is not None:
        m = m @ rot_mat.to_4x4()
    m = m @ Matrix.Diagonal((sx, sy, sz, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = ret["verts"]
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx

def add_hbeam_to_bm(bm, p1: Vector, p2: Vector, H=H_DEPTH, B=H_WIDTH, tw=H_TW, tf=H_TF, up_hint=Vector((0, 0, 1))):
    vec = p2 - p1
    L = vec.length
    if L < 1e-4:
        return
    z_axis = vec.normalized()
    # 讓 H 型鋼強軸 (腹板高度 H) 對齊 up_hint 平面
    x_axis = up_hint.cross(z_axis)
    if x_axis.length < 1e-4:
        x_axis = Vector((1, 0, 0)).cross(z_axis)
    x_axis.normalize()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((x_axis, y_axis, z_axis)).transposed()
    mid = (p1 + p2) * 0.5

    # 腹板 Web
    add_box_to_bm(bm, mid, (tw, H - 2 * tf, L), rot, 0)
    # 上下翼板 Flanges
    off_y = y_axis * ((H - tf) * 0.5)
    add_box_to_bm(bm, mid + off_y, (B, tf, L), rot, 0)
    add_box_to_bm(bm, mid - off_y, (B, tf, L), rot, 0)

def add_purlin_to_bm(bm, p1: Vector, p2: Vector, H=C_DEPTH, B=C_WIDTH, up_normal=Vector((0, 0, 1))):
    vec = p2 - p1
    L = vec.length
    if L < 1e-4:
        return
    z_axis = vec.normalized()
    y_axis = up_normal.normalized()
    x_axis = y_axis.cross(z_axis).normalized()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((x_axis, y_axis, z_axis)).transposed()
    mid = (p1 + p2) * 0.5
    t = 0.0032
    # C 型鋼腹板 + 上下翼緣
    add_box_to_bm(bm, mid - x_axis * (B * 0.5 - t * 0.5), (t, H, L), rot, 0)
    add_box_to_bm(bm, mid + y_axis * (H * 0.5 - t * 0.5), (B, t, L), rot, 0)
    add_box_to_bm(bm, mid - y_axis * (H * 0.5 - t * 0.5), (B, t, L), rot, 0)

def add_pv_module_to_bm(bm, center: Vector, dir_long: Vector, dir_wide: Vector):
    """在 bm 加入單片茂迪 1755×1038×40mm 模組 (頂面 mat_idx=1 太陽能電池片, 邊框/底面 mat_idx=0 鋁框)
    微縮 20mm 視覺縫隙並採 55mm 視覺厚度，避免 380m 大尺度遠距渲染發生 Z-fighting 破圖"""
    u = dir_long.normalized()
    v = dir_wide.normalized()
    n = u.cross(v).normalized()
    if n.z < 0:
        n = -n
    v = n.cross(u).normalized()
    rot = Matrix((u, v, n)).transposed()
    m = Matrix.Translation(center) @ rot.to_4x4() @ Matrix.Diagonal((MOD_L - 0.020, MOD_W - 0.020, 0.055, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = set(ret["verts"])
    # 找出法向朝向 +n 的頂面設為太陽能電池材質 (index 1)
    for f in bm.faces:
        if verts.issuperset(f.verts):
            f.normal_update()
            if f.normal.dot(n) > 0.85:
                f.material_index = 1
            else:
                f.material_index = 0

def finalize_bm_object(bm, name: str, materials: list, collection=None):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    if collection is not None:
        collection.objects.link(obj)
    else:
        scene.collection.objects.link(obj)
    return obj

# ==============================================================================
# 4. 二次植筋加高柱墩 (P.39 ~ P.45 C~H 型式) 高度查詢表
# ==============================================================================
PED_HEIGHTS = {
    'C': 0.53,
    'D': 0.68,
    'E': 0.83,
    'F': 0.98,
    'G': 1.13,
    'H': 1.28,
}

def get_pedestal_type_zone_a(line_no: int, axis_name: str):
    """對齊 P.40 基礎座修改A區 (C~H 型式分佈)"""
    if line_no in (1, 2):
        if axis_name == 'A2': return 'E' if line_no == 1 else 'C'
        if axis_name == 'A3': return 'H'
    if line_no in (3, 4) and axis_name == 'A3':
        return 'F' if line_no == 3 else 'C'
    if line_no in (5, 6) and axis_name == 'A3':
        return 'D' if line_no == 5 else 'C'
    if line_no in (10, 11, 12, 13, 17, 18, 19, 20, 22, 27, 28, 31) and axis_name == 'A1':
        return 'C'
    if line_no == 21 and axis_name == 'A1':
        return 'D'
    if line_no in (27, 28, 30, 31, 32, 40, 43, 44) and axis_name == 'A2':
        return 'C'
    if line_no in (32, 36, 37, 38, 39) and axis_name == 'A3':
        return 'C'
    if line_no in (40, 43, 44) and axis_name == 'A3':
        return 'E'
    if line_no in (41, 42) and axis_name == 'A3':
        return 'D'
    if line_no in (39, 40, 41) and axis_name == 'A4':
        return 'C'
    if line_no in (42, 43) and axis_name == 'A4':
        return 'D'
    if line_no == 44 and axis_name == 'A4':
        return 'E'
    if line_no == 40 and axis_name == 'A5':
        return 'C'
    if line_no in (41, 42) and axis_name == 'A6':
        return 'C'
    if line_no == 43 and axis_name == 'A6':
        return 'D'
    if line_no == 44 and axis_name == 'A6':
        return 'F'
    return None

def get_pedestal_type_zone_b(line_no: int, axis_name: str):
    """對齊 P.41 基礎座修改B區"""
    if line_no in (45, 46):
        if axis_name == 'B6': return 'D'
        if axis_name == 'B7': return 'C'
    if line_no == 47 and axis_name == 'B6': return 'C'
    if line_no == 52 and axis_name == 'B7': return 'C'
    if 53 <= line_no <= 60 and axis_name == 'B9':
        return 'E' if line_no == 53 else ('C' if line_no in (56, 57) else 'D')
    if line_no in (53, 58, 60, 76) and axis_name == 'B8': return 'C'
    if line_no in (63, 64) and axis_name in ('B1', 'B9'): return 'C'
    if line_no in (66, 67, 68) and axis_name == 'B2':
        return 'F' if line_no == 68 else 'D'
    if 66 <= line_no <= 76 and axis_name == 'B3':
        return 'E' if line_no == 76 else ('D' if line_no in (68, 70, 71, 72) else 'C')
    if line_no in (76, 80) and axis_name == 'B6': return 'C'
    if 77 <= line_no <= 80 and axis_name == 'B4':
        return 'C' if line_no == 77 else 'D'
    if line_no == 81 and axis_name == 'B5': return 'C'
    return None

def get_pedestal_type_zone_c(line_no: int, axis_name: str):
    """對齊 P.42 基礎座修改C區 (西側緩坡大量採用 C~H 型式加柱)"""
    if axis_name == 'C1':
        if line_no in (83, 84, 85): return 'F'
        if line_no in (86, 88): return 'G'
        if line_no in (87, 89, 90): return 'H'
    if axis_name == 'C2' and line_no in (91, 92): return 'H'
    if axis_name == 'C3' and line_no in (93, 94): return 'G' if line_no == 93 else 'H'
    if axis_name == 'C4':
        if line_no in (83, 84, 85): return 'D'
        if line_no == 86: return 'E'
        if line_no in (88, 89, 90, 92): return 'F'
        if line_no in (87, 91, 93, 94, 95): return 'G'
        if line_no == 96: return 'H'
    if axis_name == 'C5' and line_no in (97, 98): return 'G'
    if axis_name == 'C6':
        if line_no == 84: return 'C'
        if line_no in (83, 85, 86): return 'D'
        if line_no in (87, 88, 89, 90, 91, 99): return 'E'
        if line_no in (92, 93, 94, 95, 97, 100): return 'F'
        if line_no in (96, 98): return 'G'
    if axis_name == 'C7' and line_no in (101, 102):
        return 'D' if line_no == 101 else 'C'
    if axis_name == 'C8':
        if line_no in (87, 88, 89, 101, 102, 104, 105): return 'C'
        if line_no in (90, 91, 92, 93, 99): return 'D'
        if line_no in (94, 95, 97, 98, 100): return 'E'
        if line_no == 96: return 'F'
    if axis_name == 'C10':
        if line_no in (91, 92, 93, 95, 102): return 'C'
        if line_no in (94, 97, 98, 99, 100): return 'D'
        if line_no == 96: return 'E'
    return None

def get_pedestal_type_zone_d(line_no: int, axis_name: str):
    """對齊 P.43 基礎座修改D區"""
    if line_no == 108 and axis_name == 'D1': return 'C'
    if line_no == 110 and axis_name == 'D2': return 'C'
    return None

# ==============================================================================
# 5. 建立全場四大分區 (A, B, C, D) 結構、基礎、加高柱墩與 5,235 片模組
# ==============================================================================
bm_pv_A = bmesh.new()
bm_pv_B = bmesh.new()
bm_pv_C = bmesh.new()
bm_pv_D = bmesh.new()

bm_sc_A = bmesh.new()
bm_sc_B = bmesh.new()
bm_sc_C = bmesh.new()
bm_sc_D = bmesh.new()

bm_sg_AB = bmesh.new()
bm_sg_CD = bmesh.new()
bm_sb_AB = bmesh.new()
bm_sb_CD = bmesh.new()

bm_plates = bmesh.new()
bm_grout = bmesh.new()
bm_bolts = bmesh.new()

bm_foot_steep = bmesh.new()
bm_foot_gentle = bmesh.new()
bm_pedestals = bmesh.new()
bm_rebar = bmesh.new()

col_count_A = 0
col_count_B = 0
col_count_C = 0
col_count_D = 0
pedestal_count = 0

mod_count_A = 0
mod_count_B = 0
mod_count_C = 0
mod_count_D = 0

def build_column_and_footing(bm_col, bm_foot, x: float, y: float, z_top: float, ped_type, expose_rebar=False):
    """建立單支 RH150×75 鋼柱 + PL16×175×150 底鈑 + 4-M16 植筋 + 200×200 無收縮墩座 + C~H 二次植筋柱墩 + 1000×1000×650 重力式基腳"""
    global pedestal_count
    gz = terrain_z(x, y)

    # 重力式獨立基礎 1,000 × 1,000 × 650 mm [M-06, M-33]
    # 頂面微露地面 5cm 便於 3D 檢視 468 座基腳陣列
    foot_top = gz + 0.05
    foot_bot = foot_top - 0.65
    if not expose_rebar:
        add_box_to_bm(bm_foot, Vector((x, y, (foot_top + foot_bot) * 0.5)), (1.00, 1.00, 0.65))
    else:
        # 展示剖開半透明感底座 + #3@20cm 雙層鋼筋網 + 馬凳 [M-33]
        add_box_to_bm(bm_foot, Vector((x, y, foot_bot + 0.12)), (1.00, 1.00, 0.24))
        for i in range(6):
            off = -0.425 + i * 0.17
            for rz in (foot_bot + 0.08, foot_top - 0.08):
                add_box_to_bm(bm_rebar, Vector((x, y + off, rz)), (0.90, 0.012, 0.012))
                add_box_to_bm(bm_rebar, Vector((x + off, y, rz)), (0.012, 0.90, 0.012))
        # 馬凳鋼筋 (45cm高 × 25cm腳)
        add_box_to_bm(bm_rebar, Vector((x, y, (foot_bot + foot_top) * 0.5)), (0.25, 0.014, 0.45))

    # 二次植筋加高柱墩 400 × 400 mm (C~H 型式) [P.44 ~ P.45]
    curr_concrete_top = foot_top
    if ped_type in PED_HEIGHTS:
        pedestal_count += 1
        ph = min(PED_HEIGHTS[ped_type], max(0.32, (z_top - 0.28) - foot_top))
        if ph > 0.18:
            add_box_to_bm(bm_pedestals, Vector((x, y, foot_top + ph * 0.5)), (0.40, 0.40, ph))
            curr_concrete_top = foot_top + ph
            if expose_rebar:
                # 8-#4 植筋主筋 + #4@150 箍筋 [P.44]
                for rx in (-0.14, 0.0, 0.14):
                    for ry in (-0.14, 0.0, 0.14):
                        if rx == 0.0 and ry == 0.0:
                            continue
                        add_box_to_bm(bm_rebar, Vector((x + rx, y + ry, foot_top + ph * 0.5 - 0.05)), (0.013, 0.013, ph + 0.22))

    # 200 × 200 mm 無收縮水泥墩座 (H=80mm) [M-08, M-34]
    grout_h = 0.08
    add_box_to_bm(bm_grout, Vector((x, y, curr_concrete_top + grout_h * 0.5)), (0.20, 0.20, grout_h))
    base_z = curr_concrete_top + grout_h

    # PL16 × 175 × 150 底鈑 + 4-M16 植筋錨栓 [M-08]
    add_box_to_bm(bm_plates, Vector((x, y, base_z + 0.008)), (0.175, 0.150, 0.016))
    for bx in (-0.057, 0.057):
        for by in (-0.045, 0.045):
            add_box_to_bm(bm_bolts, Vector((x + bx, y + by, base_z + 0.030)), (0.024, 0.024, 0.055))

    # RH150×75×5×7 鋼柱本體 + 柱頂 PL10×151×160 接合鈑 [M-08]
    col_bot = base_z + 0.016
    if z_top > col_bot + 0.05:
        add_hbeam_to_bm(bm_col, Vector((x, y, col_bot)), Vector((x, y, z_top)), up_hint=Vector((1, 0, 0)))
    add_box_to_bm(bm_plates, Vector((x, y, z_top + 0.005)), (0.160, 0.151, 0.010))


# ------------------------------------------------------------------------------
# 5A. 建置 A區 (LINE 1 ~ 44, 共 22 桌, 東北陡坡 8° 順坡東西向) [M-11 ~ M-15]
# ------------------------------------------------------------------------------
X_BASE_AB = 2.0  # A1 與 B1 對齊下邊坡底線東側 X=+2.0m
Y_A_LINE1 = 202.659  # LINE 1 北端起點，LINE 44 落在 Y=+6.000m (總長 196,659mm)
STEEP_SLOPE_RAD = math.radians(8.0)  # M-13~M-20 標示 8°

A_AXIS_X = {
    'A1': 0.0,
    'A2': 6.0,
    'A3': 12.0,
    'A4': 18.0,
    'A5': 21.0,
    'A6': 22.0,
}

def get_zone_a_spec(table_idx: int):
    """table_idx 0..21 對應 LINE (1,2) .. (43,44)"""
    line1 = table_idx * 2 + 1
    if line1 <= 28:
        return ['A1', 'A2', 'A3'], 8, 0.970   # L=14,110mm (8 rows)
    elif line1 <= 30:
        return ['A1', 'A2', 'A3', 'A4'], 11, 0.970  # L=19,405mm (11 rows)
    elif line1 <= 36:
        return ['A1', 'A2', 'A3', 'A4'], 12, 0.970  # L=21,170mm (12 rows)
    elif line1 <= 40:
        return ['A1', 'A2', 'A3', 'A4', 'A5'], 13, 0.970  # L=22,935mm (13 rows)
    else:
        return ['A1', 'A2', 'A3', 'A4', 'A6'], 14, 0.970  # L=24,700mm (14 rows)

for t_idx in range(22):
    l_odd = t_idx * 2 + 1
    l_even = l_odd + 1
    y_odd = Y_A_LINE1 - t_idx * 9.079
    y_even = y_odd - 6.000
    y_mid = (y_odd + y_even) * 0.5

    axes, n_rows_ew, west_overhang = get_zone_a_spec(t_idx)
    rafter_len = n_rows_ew * PITCH_L - 0.010

    x_first_col = X_BASE_AB + A_AXIS_X[axes[0]]
    # 以西端首柱地面高 + 0.873m 為基準，沿 +X 以 8° 順坡上升 [M-13 ~ M-15]
    z_ref_odd = terrain_z(x_first_col, y_odd) + 0.873
    z_ref_even = terrain_z(x_first_col, y_even) + 0.873
    z_ref_mid = (z_ref_odd + z_ref_even) * 0.5

    def z_rafter_a(wx: float, base_z: float) -> float:
        return base_z + (wx - x_first_col) * math.tan(STEEP_SLOPE_RAD)

    # 兩道南北對稱柱列與主斜梁 SG
    for ln, yy, bz in ((l_odd, y_odd, z_ref_odd), (l_even, y_even, z_ref_even)):
        for ax in axes:
            wx = X_BASE_AB + A_AXIS_X[ax]
            zt = z_rafter_a(wx, bz)
            ped = get_pedestal_type_zone_a(ln, ax)
            build_column_and_footing(bm_sc_A, bm_foot_steep, wx, yy, zt, ped)
            col_count_A += 1

        x_start = x_first_col - west_overhang * math.cos(STEEP_SLOPE_RAD)
        x_end = x_start + rafter_len * math.cos(STEEP_SLOPE_RAD)
        p_w = Vector((x_start, yy, z_rafter_a(x_start, bz) + H_DEPTH * 0.5))
        p_e = Vector((x_end, yy, z_rafter_a(x_end, bz) + H_DEPTH * 0.5))
        add_hbeam_to_bm(bm_sg_AB, p_w, p_e, up_hint=Vector((-math.sin(STEEP_SLOPE_RAD), 0, math.cos(STEEP_SLOPE_RAD))))

    # 南北向連續 C125 桁條 (每排模組 2 支) + 8 列 × n_rows_ew 排茂迪模組
    table_ns_w = 8 * PITCH_W - 0.025  # 8.479m
    y_purlin_n = y_mid + table_ns_w * 0.5
    y_purlin_s = y_mid - table_ns_w * 0.5
    up_n_ab = Vector((-math.sin(STEEP_SLOPE_RAD), 0.0, math.cos(STEEP_SLOPE_RAD)))
    dir_ew = Vector((math.cos(STEEP_SLOPE_RAD), 0.0, math.sin(STEEP_SLOPE_RAD)))
    dir_ns = Vector((0.0, -1.0, 0.0))

    x_mod0_start = x_first_col - west_overhang * math.cos(STEEP_SLOPE_RAD)
    for r in range(n_rows_ew):
        s_along = (r + 0.5) * PITCH_L - 0.005
        cx = x_mod0_start + s_along * math.cos(STEEP_SLOPE_RAD)
        cz_rafter = z_ref_mid + (cx - x_first_col) * math.tan(STEEP_SLOPE_RAD) + H_DEPTH
        # 2 道 C125 桁條
        for ps in (-0.44, 0.44):
            px = cx + ps * math.cos(STEEP_SLOPE_RAD)
            pz = cz_rafter + ps * math.sin(STEEP_SLOPE_RAD) + C_DEPTH * 0.5
            add_purlin_to_bm(bm_sb_AB, Vector((px, y_purlin_n, pz)), Vector((px, y_purlin_s, pz)), up_normal=up_n_ab)

        # 8 片南北並列模組 (保留 35mm 壓塊/桁條淨距防止遠距破圖)
        mod_center_base = Vector((cx, y_mid, cz_rafter)) + up_n_ab * (C_DEPTH + 0.055 * 0.5 + 0.035)
        for c in range(8):
            cy_off = (c - 3.5) * PITCH_W
            mc = mod_center_base + Vector((0.0, cy_off, 0.0))
            add_pv_module_to_bm(bm_pv_A, mc, dir_ew, dir_ns)
            mod_count_A += 1


# ------------------------------------------------------------------------------
# 5B. 建置 B區 (LINE 45 ~ 82, 共 19 桌, 東南陡坡 8° 順坡東西向) [M-16 ~ M-20]
# ------------------------------------------------------------------------------
Y_B_LINE45 = -3.000  # LINE 45 起點，LINE 82 落在 Y=-172.422m (總長 169,422mm)
B_AXIS_X = {
    'B1': 0.0,
    'B2': 2.3,
    'B3': 6.0,
    'B4': 8.0,
    'B5': 11.0,
    'B6': 12.0,
    'B7': 17.0,
    'B8': 18.0,
    'B9': 24.0,
}

def get_zone_b_spec(table_idx: int):
    """table_idx 0..18 對應 LINE (45,46) .. (81,82) [M-18 ~ M-20]"""
    line1 = 45 + table_idx * 2
    if line1 <= 52:
        return ['B1', 'B3', 'B6', 'B7'], 11, 0.970     # L=19,405mm (東側留設升壓站+18×5m掛箱鋼棚口袋區!)
    elif line1 <= 64:
        return ['B1', 'B3', 'B6', 'B8', 'B9'], 15, 0.970  # L=26,465mm (15 rows)
    elif line1 <= 68:
        return ['B2', 'B3', 'B6', 'B8', 'B9'], 14, 1.522  # L=24,700mm (14 rows)
    elif line1 <= 76:
        return ['B3', 'B6', 'B8', 'B9'], 12, 1.727        # L=21,170mm (12 rows)
    elif line1 <= 80:
        return ['B4', 'B6', 'B8', 'B9'], 11, 1.979        # L=19,405mm (11 rows)
    else:
        return ['B5', 'B6', 'B8', 'B9'], 10, 1.231        # L=17,640mm (10 rows)

for t_idx in range(19):
    l_odd = 45 + t_idx * 2
    l_even = l_odd + 1
    y_odd = Y_B_LINE45 - t_idx * 9.079
    y_even = y_odd - 6.000
    y_mid = (y_odd + y_even) * 0.5

    axes, n_rows_ew, west_overhang = get_zone_b_spec(t_idx)
    rafter_len = n_rows_ew * PITCH_L - 0.010

    x_first_col = X_BASE_AB + B_AXIS_X[axes[0]]
    z_ref_odd = terrain_z(x_first_col, y_odd) + 0.85
    z_ref_even = terrain_z(x_first_col, y_even) + 0.85
    z_ref_mid = (z_ref_odd + z_ref_even) * 0.5

    def z_rafter_b(wx: float, base_z: float) -> float:
        return base_z + (wx - x_first_col) * math.tan(STEEP_SLOPE_RAD)

    for ln, yy, bz in ((l_odd, y_odd, z_ref_odd), (l_even, y_even, z_ref_even)):
        for ax in axes:
            wx = X_BASE_AB + B_AXIS_X[ax]
            zt = z_rafter_b(wx, bz)
            ped = get_pedestal_type_zone_b(ln, ax)
            build_column_and_footing(bm_sc_B, bm_foot_steep, wx, yy, zt, ped)
            col_count_B += 1

        x_start = x_first_col - west_overhang * math.cos(STEEP_SLOPE_RAD)
        x_end = x_start + rafter_len * math.cos(STEEP_SLOPE_RAD)
        p_w = Vector((x_start, yy, z_rafter_b(x_start, bz) + H_DEPTH * 0.5))
        p_e = Vector((x_end, yy, z_rafter_b(x_end, bz) + H_DEPTH * 0.5))
        add_hbeam_to_bm(bm_sg_AB, p_w, p_e, up_hint=Vector((-math.sin(STEEP_SLOPE_RAD), 0, math.cos(STEEP_SLOPE_RAD))))

    table_ns_w = 8 * PITCH_W - 0.025
    y_purlin_n = y_mid + table_ns_w * 0.5
    y_purlin_s = y_mid - table_ns_w * 0.5
    up_n_ab = Vector((-math.sin(STEEP_SLOPE_RAD), 0.0, math.cos(STEEP_SLOPE_RAD)))
    dir_ew = Vector((math.cos(STEEP_SLOPE_RAD), 0.0, math.sin(STEEP_SLOPE_RAD)))
    dir_ns = Vector((0.0, -1.0, 0.0))

    x_mod0_start = x_first_col - west_overhang * math.cos(STEEP_SLOPE_RAD)
    for r in range(n_rows_ew):
        s_along = (r + 0.5) * PITCH_L - 0.005
        cx = x_mod0_start + s_along * math.cos(STEEP_SLOPE_RAD)
        cz_rafter = z_ref_mid + (cx - x_first_col) * math.tan(STEEP_SLOPE_RAD) + H_DEPTH
        for ps in (-0.44, 0.44):
            px = cx + ps * math.cos(STEEP_SLOPE_RAD)
            pz = cz_rafter + ps * math.sin(STEEP_SLOPE_RAD) + C_DEPTH * 0.5
            add_purlin_to_bm(bm_sb_AB, Vector((px, y_purlin_n, pz)), Vector((px, y_purlin_s, pz)), up_normal=up_n_ab)

        mod_center_base = Vector((cx, y_mid, cz_rafter)) + up_n_ab * (C_DEPTH + 0.055 * 0.5 + 0.035)
        for c in range(8):
            cy_off = (c - 3.5) * PITCH_W
            mc = mod_center_base + Vector((0.0, cy_off, 0.0))
            add_pv_module_to_bm(bm_pv_B, mc, dir_ew, dir_ns)
            mod_count_B += 1


# ------------------------------------------------------------------------------
# 5C. 建置 C區 (LINE 83 ~ 106, 共 12 桌, 西北緩坡 5° 朝南雙柱階梯) [M-21 ~ M-28]
# ------------------------------------------------------------------------------
GENTLE_TILT_RAD = math.radians(5.0)  # M-04, M-23 系統傾角 5° (北高 1557mm, 南低 789mm)
X_C1_WEST = -33.0  # C1 位於 X=-33.0m, C11 位於 X=-3.0m (緊鄰下邊坡底線西側)
Y_C_LINE83 = 10.000  # LINE 83 北起點，LINE 106 落在 Y=-105.615m (總長 115,615mm)

C_AXIS_X = {
    'C1': 0.0,
    'C2': 0.5,
    'C3': 2.5,
    'C4': 6.0,
    'C5': 8.0,
    'C6': 12.0,
    'C7': 13.0,
    'C8': 18.0,
    'C9': 22.0,
    'C10': 24.0,
    'C11': 30.0,
}

def get_zone_c_spec(table_idx: int):
    """table_idx 0..11 對應 LINE (83,84) .. (105,106) [M-24 ~ M-28]
    回傳: (axes_list, n_cols_ew, west_cantilever_m, east_cantilever_m)
    """
    line1 = 83 + table_idx * 2
    if line1 <= 86:
        return ['C1', 'C4', 'C6', 'C8', 'C9'], 23, 1.394, 1.030
    elif line1 <= 90:
        return ['C1', 'C4', 'C6', 'C8', 'C10', 'C11'], 30, 1.394, 0.471
    elif line1 <= 92:
        return ['C2', 'C4', 'C6', 'C8', 'C10', 'C11'], 29, 0.831, 0.471
    elif line1 <= 94:
        return ['C3', 'C4', 'C6', 'C8', 'C10', 'C11'], 27, 0.705, 0.471
    elif line1 <= 96:
        return ['C4', 'C6', 'C8', 'C10', 'C11'], 24, 1.016, 0.471
    elif line1 <= 98:
        return ['C5', 'C6', 'C8', 'C10', 'C11'], 22, 0.891, 0.471
    elif line1 <= 100:
        return ['C6', 'C8', 'C10', 'C11'], 18, 0.638, 0.471
    elif line1 <= 102:
        return ['C7', 'C8', 'C10', 'C11'], 17, 0.575, 0.471
    else:
        return ['C8', 'C10', 'C11'], 13, 1.323, 0.471

up_n_cd = Vector((0.0, -math.sin(GENTLE_TILT_RAD), math.cos(GENTLE_TILT_RAD)))  # 朝南(-Y)傾斜 5°
dir_ns_cd = Vector((0.0, -math.cos(GENTLE_TILT_RAD), -math.sin(GENTLE_TILT_RAD)))
dir_ew_cd = Vector((1.0, 0.0, 0.0))

for t_idx in range(12):
    l_north = 83 + t_idx * 2
    l_south = l_north + 1
    y_north = Y_C_LINE83 - t_idx * (6.000 + 3.965)  # 9.965m 桌距
    y_south = y_north - 6.000

    axes, n_cols_ew, cant_w, cant_e = get_zone_c_spec(t_idx)
    x_west_col = X_C1_WEST + C_AXIS_X[axes[0]]
    x_east_col = X_C1_WEST + C_AXIS_X[axes[-1]]
    x_table_w = x_west_col - cant_w
    x_table_e = x_east_col + cant_e
    x_table_mid = (x_table_w + x_table_e) * 0.5

    # M-23: 南北斜梁 8,815mm (北懸挑 1,329mm + 柱距 6,000mm + 南懸挑 1,452mm, 5° 朝南)
    rafter_ns_len = 8.815
    north_overhang = 1.329

    for ax in axes:
        wx = X_C1_WEST + C_AXIS_X[ax]
        # 以該軸地面平均高設定南低柱 +0.88m、北高柱依 5° 抬升 (確保含 C~H 二次加高柱墩空間)
        gz_s = terrain_z(wx, y_south)
        gz_n = terrain_z(wx, y_north)
        ped_n = get_pedestal_type_zone_c(l_north, ax)
        ped_s = get_pedestal_type_zone_c(l_south, ax)
        ped_extra = max(PED_HEIGHTS.get(ped_n, 0.0), PED_HEIGHTS.get(ped_s, 0.0)) * 0.55

        z_col_s = max(gz_s + 0.789, gz_n + 0.55) + ped_extra
        z_col_n = z_col_s + 6.000 * math.tan(GENTLE_TILT_RAD)

        expose = (l_north == 83 and ax == 'C1')  # C1/83 剖開展示 #3@20cm 基腳鋼筋網 + 馬凳 + H型加柱植筋!
        build_column_and_footing(bm_sc_C, bm_foot_gentle, wx, y_north, z_col_n, ped_n, expose_rebar=expose)
        build_column_and_footing(bm_sc_C, bm_foot_gentle, wx, y_south, z_col_s, ped_s, expose_rebar=False)
        col_count_C += 2

        # 南北向主斜梁 SG (RH150×75×5×7, L=8,815mm)
        y_raf_n = y_north + north_overhang * math.cos(GENTLE_TILT_RAD)
        z_raf_n = z_col_n + north_overhang * math.sin(GENTLE_TILT_RAD) + H_DEPTH * 0.5
        y_raf_s = y_raf_n - rafter_ns_len * math.cos(GENTLE_TILT_RAD)
        z_raf_s = z_raf_n - rafter_ns_len * math.sin(GENTLE_TILT_RAD)
        add_hbeam_to_bm(bm_sg_CD, Vector((wx, y_raf_n, z_raf_n)), Vector((wx, y_raf_s, z_raf_s)), up_hint=up_n_cd)

    # 計算整桌屋面基準高 (隨東西向緩坡線性內插，與所有柱頂對齊)
    def table_plane_z_c(wx: float, wy: float) -> float:
        gz_s = terrain_z(wx, y_south)
        gz_n = terrain_z(wx, y_north)
        # 平滑跟隨緩坡高程
        z_s = max(gz_s + 0.789, gz_n + 0.55) + 0.35
        return z_s + (wy - y_south) * math.tan(GENTLE_TILT_RAD) + H_DEPTH

    y_raf_n0 = y_north + north_overhang * math.cos(GENTLE_TILT_RAD)
    for r in range(5):
        s_along = (r + 0.5) * PITCH_L - 0.005
        cy = y_raf_n0 - s_along * math.cos(GENTLE_TILT_RAD)
        # 東西向 2 道 C125 桁條
        for ps in (-0.44, 0.44):
            py = cy - ps * math.cos(GENTLE_TILT_RAD)
            pz_w = table_plane_z_c(x_table_w, py) + C_DEPTH * 0.5
            pz_e = table_plane_z_c(x_table_e, py) + C_DEPTH * 0.5
            add_purlin_to_bm(bm_sb_CD, Vector((x_table_w, py, pz_w)), Vector((x_table_e, py, pz_e)), up_normal=up_n_cd)

        for c in range(n_cols_ew):
            cx = x_table_w + (c + 0.5) * PITCH_W - 0.0125
            cz = table_plane_z_c(cx, cy)
            mc = Vector((cx, cy, cz)) + up_n_cd * (C_DEPTH + 0.055 * 0.5 + 0.035)
            add_pv_module_to_bm(bm_pv_C, mc, dir_ns_cd, dir_ew_cd)
            mod_count_C += 1


# ------------------------------------------------------------------------------
# 5D. 建置 D區 (LINE 107 ~ 118, 共 6 桌, 西南緩坡 5° 朝南階梯) [M-29 ~ M-32]
# ------------------------------------------------------------------------------
X_D1_WEST = -14.5  # D區承接 C8~C11 南側並沿下邊坡底線斜切往東遞進
Y_D_LINE107 = -109.580  # 承接 LINE 106 (-105.615m) 往南 3.965m

D_AXIS_X = {
    'D1': 0.0,
    'D2': 2.486,
    'D3': 5.000,
    'D4': 8.486,
    'D6': 10.186,
    'D7': 11.000,
    'D8': 12.229,
    'D9': 14.486,
    'D10': 14.986,
    'D11': 16.229,
}

def get_zone_d_spec(table_idx: int):
    """table_idx 0..5 對應 LINE (107,108) .. (117,118) [M-32]"""
    line1 = 107 + table_idx * 2
    if line1 <= 108:
        return ['D1', 'D3', 'D7'], 12, 1.260, 0.471      # 12 cols
    elif line1 <= 110:
        return ['D2', 'D4', 'D9'], 13, 1.323, 0.471      # 13 cols
    elif line1 <= 114:
        return ['D4', 'D9'], 7, 0.945, 0.471             # 7 cols
    elif line1 <= 116:
        return ['D6', 'D10'], 6, 1.082, 0.471            # 6 cols
    else:
        return ['D8', 'D11'], 5, 0.819, 0.471            # 5 cols

for t_idx in range(6):
    l_north = 107 + t_idx * 2
    l_south = l_north + 1
    y_north = Y_D_LINE107 - t_idx * 9.965
    y_south = y_north - 6.000

    axes, n_cols_ew, cant_w, cant_e = get_zone_d_spec(t_idx)
    x_west_col = X_D1_WEST + D_AXIS_X[axes[0]]
    x_east_col = X_D1_WEST + D_AXIS_X[axes[-1]]
    x_table_w = x_west_col - cant_w
    x_table_e = x_east_col + cant_e

    rafter_ns_len = 8.815
    north_overhang = 1.329

    for ax in axes:
        wx = X_D1_WEST + D_AXIS_X[ax]
        gz_s = terrain_z(wx, y_south)
        gz_n = terrain_z(wx, y_north)
        ped_n = get_pedestal_type_zone_d(l_north, ax)
        ped_s = get_pedestal_type_zone_d(l_south, ax)
        ped_extra = max(PED_HEIGHTS.get(ped_n, 0.0), PED_HEIGHTS.get(ped_s, 0.0)) * 0.55

        z_col_s = max(gz_s + 0.789, gz_n + 0.55) + ped_extra
        z_col_n = z_col_s + 6.000 * math.tan(GENTLE_TILT_RAD)

        build_column_and_footing(bm_sc_D, bm_foot_gentle, wx, y_north, z_col_n, ped_n)
        build_column_and_footing(bm_sc_D, bm_foot_gentle, wx, y_south, z_col_s, ped_s)
        col_count_D += 2

        y_raf_n = y_north + north_overhang * math.cos(GENTLE_TILT_RAD)
        z_raf_n = z_col_n + north_overhang * math.sin(GENTLE_TILT_RAD) + H_DEPTH * 0.5
        y_raf_s = y_raf_n - rafter_ns_len * math.cos(GENTLE_TILT_RAD)
        z_raf_s = z_raf_n - rafter_ns_len * math.sin(GENTLE_TILT_RAD)
        add_hbeam_to_bm(bm_sg_CD, Vector((wx, y_raf_n, z_raf_n)), Vector((wx, y_raf_s, z_raf_s)), up_hint=up_n_cd)

    def table_plane_z_d(wx: float, wy: float) -> float:
        gz_s = terrain_z(wx, y_south)
        gz_n = terrain_z(wx, y_north)
        z_s = max(gz_s + 0.789, gz_n + 0.55) + 0.20
        return z_s + (wy - y_south) * math.tan(GENTLE_TILT_RAD) + H_DEPTH

    y_raf_n0 = y_north + north_overhang * math.cos(GENTLE_TILT_RAD)
    for r in range(5):
        s_along = (r + 0.5) * PITCH_L - 0.005
        cy = y_raf_n0 - s_along * math.cos(GENTLE_TILT_RAD)
        for ps in (-0.44, 0.44):
            py = cy - ps * math.cos(GENTLE_TILT_RAD)
            pz_w = table_plane_z_d(x_table_w, py) + C_DEPTH * 0.5
            pz_e = table_plane_z_d(x_table_e, py) + C_DEPTH * 0.5
            add_purlin_to_bm(bm_sb_CD, Vector((x_table_w, py, pz_w)), Vector((x_table_e, py, pz_e)), up_normal=up_n_cd)

        for c in range(n_cols_ew):
            cx = x_table_w + (c + 0.5) * PITCH_W - 0.0125
            cz = table_plane_z_d(cx, cy)
            mc = Vector((cx, cy, cz)) + up_n_cd * (C_DEPTH + 0.055 * 0.5 + 0.035)
            add_pv_module_to_bm(bm_pv_D, mc, dir_ns_cd, dir_ew_cd)
            mod_count_D += 1

# ==============================================================================
# 6. 嚴格工程數量斷言驗證 (零誤差檢核!)
# ==============================================================================
total_cols = col_count_A + col_count_B + col_count_C + col_count_D
total_mods = mod_count_A + mod_count_B + mod_count_C + mod_count_D
print(f"[Verify Columns] A={col_count_A}, B={col_count_B} (Steep={col_count_A+col_count_B}) | C={col_count_C}, D={col_count_D} (Gentle={col_count_C+col_count_D}) | Total={total_cols}")
print(f"[Verify Modules] A={mod_count_A}, B={mod_count_B}, C={mod_count_C}, D={mod_count_D} | Total={total_mods} pcs = {total_mods*0.385:.3f} kWp | Pedestals={pedestal_count}")

assert col_count_A + col_count_B == 324, f"Expected 324 steep columns, got {col_count_A + col_count_B}"
assert col_count_C + col_count_D == 144, f"Expected 144 gentle columns, got {col_count_C + col_count_D}"
assert total_cols == 468, f"Expected 468 total columns, got {total_cols}"
assert total_mods == 5235, f"Expected 5235 PV modules, got {total_mods}"

# 寫出結構與模組 BIM 物件
finalize_bm_object(bm_pv_A, "PV_Mod_HK_ZoneA_1704pcs", [MAT_PV_FRAME, MAT_PV_CELL])
finalize_bm_object(bm_pv_B, "PV_Mod_HK_ZoneB_1936pcs", [MAT_PV_FRAME, MAT_PV_CELL])
finalize_bm_object(bm_pv_C, "PV_Mod_HK_ZoneC_1345pcs", [MAT_PV_FRAME, MAT_PV_CELL])
finalize_bm_object(bm_pv_D, "PV_Mod_HK_ZoneD_250pcs", [MAT_PV_FRAME, MAT_PV_CELL])

finalize_bm_object(bm_sc_A, "STR_HK_SC_ZoneA_156cols", [MAT_STEEL_HDG])
finalize_bm_object(bm_sc_B, "STR_HK_SC_ZoneB_168cols", [MAT_STEEL_HDG])
finalize_bm_object(bm_sc_C, "STR_HK_SC_ZoneC_116cols", [MAT_STEEL_HDG])
finalize_bm_object(bm_sc_D, "STR_HK_SC_ZoneD_28cols", [MAT_STEEL_HDG])

finalize_bm_object(bm_sg_AB, "STR_HK_SG_Rafters_SteepAB", [MAT_STEEL_HDG])
finalize_bm_object(bm_sg_CD, "STR_HK_SG_Rafters_GentleCD", [MAT_STEEL_HDG])
finalize_bm_object(bm_sb_AB, "STR_HK_SB_Purlins_C125_AB", [MAT_PURLIN_C125])
finalize_bm_object(bm_sb_CD, "STR_HK_SB_Purlins_C125_CD", [MAT_PURLIN_C125])

finalize_bm_object(bm_plates, "JOINT_HK_Plates_PL16_PL10", [MAT_JOINT_PL])
finalize_bm_object(bm_grout, "JOINT_HK_Grout_200x200", [MAT_GROUT])
finalize_bm_object(bm_bolts, "JOINT_HK_AnchorBolts_M16", [MAT_BOLT])

finalize_bm_object(bm_foot_steep, "ENV_HK_Footings_Steep_324pcs", [MAT_RC_FOOTING])
finalize_bm_object(bm_foot_gentle, "ENV_HK_Footings_Gentle_144pcs", [MAT_RC_FOOTING])
finalize_bm_object(bm_pedestals, "STR_HK_Pedestals_CH_400x400", [MAT_RC_PEDESTAL])
finalize_bm_object(bm_rebar, "STR_HK_Rebar_Cutaway_M33", [MAT_REBAR])

# ==============================================================================
# 7. 三大機電站體與鋁線槽系統 [M-09, M-35 ~ M-38]
# ==============================================================================
# 7A. 設備掛箱骨架 (18,000 × 5,000 mm, H=3,404 mm, 16台逆變器 + 16座DC箱 + 監控箱) [M-37 ~ M-38]
# 位於 B區 LINE 45~52 東側凹槽平台：X = +20.8 ~ +25.8m (寬5.0m), Y = -14.2 ~ -32.2m (長18.0m)
CAN_XC = 23.3
CAN_YC = -23.2
CAN_Z0 = terrain_z(CAN_XC, CAN_YC)

bm_can_slab = bmesh.new()
add_box_to_bm(bm_can_slab, Vector((CAN_XC, CAN_YC, CAN_Z0 + 0.15)), (5.00, 18.00, 0.30))
finalize_bm_object(bm_can_slab, "MEP_HK_Canopy_RCSlab_18x5m", [MAT_RC_FOOTING])

bm_can_steel = bmesh.new()
bm_can_roof = bmesh.new()
bm_can_fence = bmesh.new()
# M-37 柱位：長向 18m (兩端退 0.65m + 4423 + 3888 + 3888 + 4423 mm = 5 榀門架)，寬向 5m (-2.25, -0.375, +0.375, +2.25m)
can_y_frames = [CAN_YC + 8.311, CAN_YC + 3.888, CAN_YC, CAN_YC - 3.888, CAN_YC - 8.311]
z_slab_top = CAN_Z0 + 0.30
eave_z = z_slab_top + 2.85
ridge_z = z_slab_top + 3.404

for fy in can_y_frames:
    # 外柱與中央雙排掛箱立柱 RH100×100×6×8
    for fx, zt in ((-2.35, eave_z), (-0.375, ridge_z - 0.12), (0.375, ridge_z - 0.12), (2.35, eave_z)):
        add_hbeam_to_bm(bm_can_steel, Vector((CAN_XC + fx, fy, z_slab_top)), Vector((CAN_XC + fx, fy, zt)), 0.10, 0.10, 0.006, 0.008, Vector((1, 0, 0)))
    # 雙坡屋面斜梁 RH100×100×6×8
    add_hbeam_to_bm(bm_can_steel, Vector((CAN_XC - 2.48, fy, eave_z)), Vector((CAN_XC, fy, ridge_z)), 0.10, 0.10, 0.006, 0.008)
    add_hbeam_to_bm(bm_can_steel, Vector((CAN_XC + 2.48, fy, eave_z)), Vector((CAN_XC, fy, ridge_z)), 0.10, 0.10, 0.006, 0.008)

# 屋面 C125 桁條與雙坡藍色浪板屋頂 (修正右手 Z-up 繞 Y 軸旋轉符號 +sx*slope_ang，使浪板與斜梁/桁條完全密合)
slope_ang = math.atan2(ridge_z - eave_z, 2.48)
slope_len = math.hypot(2.48, ridge_z - eave_z)
for sx in (-1, 1):
    roof_n = Vector((sx * math.sin(slope_ang), 0.0, math.cos(slope_ang))).normalized()
    for r in range(4):
        u = (r + 0.5) / 4.0
        px = CAN_XC + sx * u * 2.42
        pz = ridge_z - u * (ridge_z - eave_z)
        p_off = roof_n * (0.05 + C_DEPTH * 0.5)
        add_purlin_to_bm(
            bm_can_steel,
            Vector((px, CAN_YC + 9.0, pz)) + p_off,
            Vector((px, CAN_YC - 9.0, pz)) + p_off,
            up_normal=roof_n,
        )
    # 藍色浪板坡面：順著斜梁由屋脊往兩側簷口下坡 (+sx * slope_ang) 並貼齊桁條頂面
    rot_r = Matrix.Rotation(sx * slope_ang, 3, 'Y')
    panel_mid = Vector((CAN_XC + sx * 1.28, CAN_YC, (ridge_z + eave_z) * 0.5)) + roof_n * (0.05 + C_DEPTH + 0.025)
    add_box_to_bm(bm_can_roof, panel_mid, (slope_len + 0.24, 18.24, 0.045), rot_r)
# 屋脊蓋板 (Ridge Cap) 銜接東西雙坡藍色浪板
add_box_to_bm(bm_can_roof, Vector((CAN_XC, CAN_YC, ridge_z + 0.05 + C_DEPTH + 0.06)), (0.34, 18.26, 0.05))

# 中央雙面 C125 掛箱橫檔 (高程 649 / +703 / +500 / +681 mm) [M-37]
for side_x in (-0.375, 0.375):
    for rh in (0.65, 1.35, 1.85, 2.53):
        add_box_to_bm(bm_can_steel, Vector((CAN_XC + side_x, CAN_YC, z_slab_top + rh)), (0.06, 16.8, 0.125))

# 四周 6 尺 (1.8m) 鍍鋅菱形網圍籬 [M-37, M-38]
fence_h = 1.80
for fx in (-2.46, 2.46):
    add_box_to_bm(bm_can_fence, Vector((CAN_XC + fx, CAN_YC, z_slab_top + fence_h * 0.5)), (0.03, 17.90, fence_h))
for fy in (-8.96, 8.96):
    add_box_to_bm(bm_can_fence, Vector((CAN_XC, CAN_YC + fy, z_slab_top + fence_h * 0.5)), (4.92, 0.03, fence_h))

finalize_bm_object(bm_can_steel, "MEP_HK_Canopy_Steel_RH100", [MAT_STEEL_HDG])
finalize_bm_object(bm_can_roof, "MEP_HK_Canopy_BlueRoof", [MAT_CANOPY_ROOF])
finalize_bm_object(bm_can_fence, "MEP_HK_DiamondFence_6ft", [MAT_FENCE_MESH])

# 16 台 PrimeVOLT PV-125KH-U 逆變器 (INV 1-1~1-8 西向 + INV 2-1~2-8 東向) + 16 座 DC 箱 + 監控箱 [M-37]
bm_inv = bmesh.new()
for i in range(8):
    iy = CAN_YC + 6.80 - i * 1.944  # 1205 + 739 = 1944mm 間距!
    for sx in (-1, 1):
        # 上排逆變器 PV-125KH-U (1.05 × 0.68 × 0.36m)
        add_box_to_bm(bm_inv, Vector((CAN_XC + sx * 0.58, iy, z_slab_top + 2.18)), (0.36, 1.02, 0.68), None, 0)
        add_box_to_bm(bm_inv, Vector((CAN_XC + sx * 0.77, iy, z_slab_top + 2.28)), (0.03, 0.88, 0.14), None, 1)
        # 下排 DC 箱 (1.205 × 0.703 × 0.32m)
        add_box_to_bm(bm_inv, Vector((CAN_XC + sx * 0.56, iy, z_slab_top + 1.00)), (0.32, 1.16, 0.70), None, 0)
# 北端監控箱 [M-37 正視圖左端]
add_box_to_bm(bm_inv, Vector((CAN_XC - 0.56, CAN_YC + 8.15, z_slab_top + 1.00)), (0.32, 0.78, 0.70), None, 1)
finalize_bm_object(bm_inv, "MEP_HK_Inverters_16pcs_PV125K", [MAT_INV_WHITE, MAT_INV_ACCENT])

# 7B. 自設變電站 (8,950 × 5,000 × 400 mm: DS+PT / VCB / 3Φ 2150kVA TR / AC1 / AC2) [M-35]
# 位於掛箱鋼棚正北方 1.507m 處 [M-09]: Y = -3.74 ~ -12.69m (長 8.95m), X = +20.8 ~ +25.8m (寬 5.0m)
SUB_XC = 23.3
SUB_YC = -8.215
SUB_Z0 = CAN_Z0

bm_sub = bmesh.new()
# 8.95 × 5.0 × 0.40m RC 基礎座 + 1m 寬階梯 + 6尺鍍鋅菱形網
add_box_to_bm(bm_sub, Vector((SUB_XC, SUB_YC, SUB_Z0 + 0.20)), (5.00, 8.95, 0.40), None, 0)
add_box_to_bm(bm_sub, Vector((SUB_XC - 2.65, SUB_YC + 3.2, SUB_Z0 + 0.10)), (0.30, 1.00, 0.20), None, 0)
sub_top = SUB_Z0 + 0.40
for fx in (-2.45, 2.45):
    add_box_to_bm(bm_sub, Vector((SUB_XC + fx, SUB_YC, sub_top + 0.90)), (0.03, 8.85, 1.80), None, 1)
for fy in (-4.42, 4.42):
    add_box_to_bm(bm_sub, Vector((SUB_XC, SUB_YC + fy, sub_top + 0.90)), (4.90, 0.03, 1.80), None, 1)

# 設備排列 (M-35: DS+PT 1200 | VCB 1200 | TR 1750 | AC1 1200 | AC2 1200)
add_box_to_bm(bm_sub, Vector((SUB_XC, SUB_YC + 2.70, sub_top + 1.05)), (1.45, 1.16, 2.10), None, 2)  # DS+PT
add_box_to_bm(bm_sub, Vector((SUB_XC, SUB_YC + 1.48, sub_top + 1.05)), (1.45, 1.16, 2.10), None, 2)  # VCB
# 3Φ 2150kVA 變壓器 (深綠油箱 + 散熱鰭片 + 高壓套管)
add_box_to_bm(bm_sub, Vector((SUB_XC, SUB_YC - 0.02, sub_top + 0.98)), (1.65, 1.68, 1.96), None, 3)
for fin in (-0.65, -0.35, 0.0, 0.35, 0.65):
    add_box_to_bm(bm_sub, Vector((SUB_XC - 0.92, SUB_YC - 0.02 + fin, sub_top + 0.95)), (0.22, 0.05, 1.45), None, 3)
    add_box_to_bm(bm_sub, Vector((SUB_XC + 0.92, SUB_YC - 0.02 + fin, sub_top + 0.95)), (0.22, 0.05, 1.45), None, 3)
add_box_to_bm(bm_sub, Vector((SUB_XC, SUB_YC - 1.52, sub_top + 1.05)), (1.45, 1.16, 2.10), None, 2)  # AC1
add_box_to_bm(bm_sub, Vector((SUB_XC, SUB_YC - 2.74, sub_top + 1.05)), (1.45, 1.16, 2.10), None, 2)  # AC2
finalize_bm_object(bm_sub, "MEP_HK_Substation_2150kVA_M35", [MAT_RC_FOOTING, MAT_FENCE_MESH, MAT_SWGR_CABINET, MAT_TR_GREEN])

# 7C. 北口錶箱站體 (6,400 × 5,000 × 400 mm: DS / MOF / LBS) & 台電配電場所基礎 [M-01, M-09, M-36]
MOF_XC = 6.2
MOF_YC = 210.5
MOF_Z0 = terrain_z(MOF_XC, MOF_YC)

bm_mof = bmesh.new()
add_box_to_bm(bm_mof, Vector((MOF_XC, MOF_YC, MOF_Z0 + 0.20)), (5.00, 6.40, 0.40), None, 0)
mof_top = MOF_Z0 + 0.40
for fx in (-2.45, 2.45):
    add_box_to_bm(bm_mof, Vector((MOF_XC + fx, MOF_YC, mof_top + 0.90)), (0.03, 6.30, 1.80), None, 1)
for fy in (-3.15, 3.15):
    add_box_to_bm(bm_mof, Vector((MOF_XC, MOF_YC + fy, mof_top + 0.90)), (4.90, 0.03, 1.80), None, 1)

# DS (1200) + MOF 計量箱 (1600) + LBS (1200) [M-36]
add_box_to_bm(bm_mof, Vector((MOF_XC, MOF_YC + 1.45, mof_top + 1.02)), (1.40, 1.16, 2.04), None, 2)  # DS
add_box_to_bm(bm_mof, Vector((MOF_XC, MOF_YC + 0.00, mof_top + 1.06)), (1.45, 1.56, 2.12), None, 3)  # MOF
add_box_to_bm(bm_mof, Vector((MOF_XC, MOF_YC - 1.45, mof_top + 1.02)), (1.40, 1.16, 2.04), None, 2)  # LBS

# 鄰接台電配電場所基礎 (5.0 × 2.0 m) [M-01, M-09]
TP_XC = -1.2
TP_YC = 212.5
TP_Z0 = terrain_z(TP_XC, TP_YC)
add_box_to_bm(bm_mof, Vector((TP_XC, TP_YC, TP_Z0 + 0.20)), (2.20, 5.00, 0.40), None, 0)
add_box_to_bm(bm_mof, Vector((TP_XC, TP_YC + 1.1, TP_Z0 + 1.15)), (1.40, 1.80, 1.50), None, 3)
add_box_to_bm(bm_mof, Vector((TP_XC, TP_YC - 1.1, TP_Z0 + 1.15)), (1.40, 1.80, 1.50), None, 2)
finalize_bm_object(bm_mof, "MEP_HK_MeterStation_MOF_Taipower_M36", [MAT_RC_FOOTING, MAT_FENCE_MESH, MAT_SWGR_CABINET, MAT_INV_ACCENT])

# 7D. 300×100 鋁線槽 (#C1/#C2) 與全區主幹線槽 [M-09, M-35]
bm_tray = bmesh.new()
# 連接 AC1/AC2 與 18×5m 掛箱鋼棚之 #C1, #C2 雙道 300×100 鋁線槽
for tx in (SUB_XC - 0.55, SUB_XC + 0.55):
    add_box_to_bm(bm_tray, Vector((tx, -13.4, SUB_Z0 + 0.55)), (0.30, 3.20, 0.12))
# 沿下邊坡底線西側貫穿 A/B/C/D 區至掛箱鋼棚之主幹線槽與橫越過路管橋
for seg_i in range(42):
    sy1 = 200.0 - seg_i * 9.0
    sy2 = sy1 - 9.0
    ym = (sy1 + sy2) * 0.5
    tx = toe_line_x(ym) - 1.2
    tz = terrain_z(tx, ym) + 0.25
    add_box_to_bm(bm_tray, Vector((tx, ym, tz)), (0.30, 9.05, 0.12))
# 連接主幹線槽至 18×5m 掛箱鋼棚之東西向匯流線槽
for step_x in range(11):
    sx = 0.5 + step_x * 2.0
    sz = terrain_z(sx, -13.6) + 0.30
    add_box_to_bm(bm_tray, Vector((sx, -13.6, sz)), (2.05, 0.35, 0.14))
finalize_bm_object(bm_tray, "MEP_HK_CableTrays_300x100", [MAT_CABLE_TRAY])

# ==============================================================================
# 8. 山坡地地形網格、下邊坡擋土崁牆、檢修農路、溢水溝與沙袋護坡 [M-01 ~ M-09]
# ==============================================================================
# 8A. 連續起伏山坡地地形網格 (X: -40m ~ +34m, Y: -185m ~ +225m)
bm_terr = bmesh.new()
NX, NY = 46, 96
X_MIN, X_MAX = -40.0, 34.0
Y_MIN, Y_MAX = -185.0, 225.0

grid_verts = []
for iy in range(NY + 1):
    vy = Y_MIN + (Y_MAX - Y_MIN) * (iy / NY)
    row_v = []
    for ix in range(NX + 1):
        vx = X_MIN + (X_MAX - X_MIN) * (ix / NX)
        vz = terrain_z(vx, vy) - 0.04
        row_v.append(bm_terr.verts.new((vx, vy, vz)))
    grid_verts.append(row_v)

for iy in range(NY):
    for ix in range(NX):
        v00 = grid_verts[iy][ix]
        v10 = grid_verts[iy][ix + 1]
        v11 = grid_verts[iy + 1][ix + 1]
        v01 = grid_verts[iy + 1][ix]
        f = bm_terr.faces.new((v00, v10, v11, v01))
        cx = (v00.co.x + v11.co.x) * 0.5
        cy = (v00.co.y + v11.co.y) * 0.5
        # 陣列下方整地碎石土層 vs 外圍山坡草地
        in_array = (-35.0 <= cx <= 28.5 and -175.0 <= cy <= 216.0)
        f.material_index = 1 if in_array else 0

finalize_bm_object(bm_terr, "ENV_HK_HillsideTerrain_115_104", [MAT_TERRAIN_GRASS, MAT_TERRAIN_SOIL])

# 8B. 下邊坡底線 RC 擋土崁牆 [M-03 剖面示意圖中央砌石/RC擋土牆] & 檢修道路
bm_toe = bmesh.new()
bm_road = bmesh.new()
for i in range(78):
    y1 = 205.0 - i * 4.9
    y2 = y1 - 4.9
    ym = (y1 + y2) * 0.5
    xt = toe_line_x(ym)
    zt = terrain_z(xt - 0.6, ym)
    # 擋土崁牆
    dx = toe_line_x(y2) - toe_line_x(y1)
    dy = y2 - y1
    seg_len = math.hypot(dx, dy)
    ang = math.atan2(dx, -dy)
    rot_w = Matrix.Rotation(-ang, 3, 'Z')
    add_box_to_bm(bm_toe, Vector((xt - 0.1, ym, zt + 0.34)), (0.35, seg_len + 0.05, 0.72), rot_w)
    # 下邊坡西側 2.5m 寬碎石檢修通道
    add_box_to_bm(bm_road, Vector((xt - 1.8, ym, zt + 0.02)), (2.20, seg_len + 0.05, 0.05), rot_w)

# 東側整地平台聯絡道 (由中央橫越口通往自設升壓站與掛箱鋼棚)
for step in range(10):
    rx = 1.5 + step * 2.1
    rz = terrain_z(rx, -0.5) + 0.03
    add_box_to_bm(bm_road, Vector((rx, -0.5, rz)), (2.2, 3.2, 0.06))

finalize_bm_object(bm_toe, "ENV_HK_RetainingToeWall", [MAT_TOE_WALL])
finalize_bm_object(bm_road, "ENV_HK_MaintenanceRoad", [MAT_ROAD])

# 8C. 水保溢水溝與雙排沙袋護坡 [M-09 總配置圖：溢水溝底邊 + 沙袋內外邊]
bm_ditch = bmesh.new()
bm_sand = bmesh.new()
# 沿東側上邊坡底線 (+28.8m) 與西側/南側地界線配置溢水明溝與雙排沙袋
perim_pts = [
    (18.0, 215.0),
    (28.8, 70.0),
    (29.2, -175.0),
    (12.0, -177.0),
    (-16.5, -168.0),
    (-16.5, -108.0),
    (-35.5, -92.0),
    (-35.5, 13.0),
    (-3.0, 16.0),
    (-3.0, 215.0),
    (18.0, 215.0),
]
for idx in range(len(perim_pts) - 1):
    x1, y1 = perim_pts[idx]
    x2, y2 = perim_pts[idx + 1]
    seg_l = math.hypot(x2 - x1, y2 - y1)
    steps = max(2, int(seg_l / 6.0))
    for s in range(steps):
        u1 = s / steps
        u2 = (s + 1) / steps
        mx = x1 + (x2 - x1) * (u1 + u2) * 0.5
        my = y1 + (y2 - y1) * (u1 + u2) * 0.5
        mz = terrain_z(mx, my)
        sl = seg_l / steps
        ang = math.atan2(y2 - y1, x2 - x1)
        rot_z = Matrix.Rotation(ang, 3, 'Z')
        add_box_to_bm(bm_ditch, Vector((mx, my, mz + 0.06)), (sl + 0.05, 0.65, 0.22), rot_z)
        add_box_to_bm(bm_sand, Vector((mx, my, mz + 0.22)), (sl * 0.92, 0.45, 0.22), rot_z)

finalize_bm_object(bm_ditch, "ENV_HK_OverflowDitch_M09", [MAT_DITCH])
finalize_bm_object(bm_sand, "ENV_HK_SandbagBund_M09", [MAT_SANDBAG])

# ==============================================================================
# 9. 儲存 .blend 原檔並匯出壓縮 GLB 至 frontend/public/models/
# ==============================================================================
repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
blend_out = os.path.join(repo_root, "blender_models", "Houli_GroundMount_2015kWp.blend")
glb_out = os.path.join(repo_root, "frontend", "public", "models", "houli_ground_mount_2015kwp.glb")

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
    export_draco_position_quantization=16,
)

glb_bytes = os.path.getsize(glb_out)
print(f"[Success] Saved {blend_out} and exported {glb_out} ({glb_bytes:,} bytes)")
