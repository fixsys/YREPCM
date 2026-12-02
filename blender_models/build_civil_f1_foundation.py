# -*- coding: utf-8 -*-
"""
Blender 5.3 1:1 Engineering BIM Builder
案場：永康-忠孝公園-風雨球場 — 土木與基礎工程標準母版
依據：《基礎鋼筋綁紮示意圖.pdf》(基礎鋼筋綁紮示意圖 F1)

精確工程規格對位 (單位：公尺，以 GL+0 地面為 Z = 0.000m)：
- STEP 1 (GL-1.300 ~ GL-1.200): 開挖坑壁與 100mm PC 混凝土打底層 (2.20 × 2.20 × 0.10m)
- STEP 2 (GL-1.200 ~ GL-0.900): 基礎底版上下兩層獨立 1,900×1,900mm #4@15 (D13, 13×13) 雙向正交地網
  * 下層地網：橫筋在下 (Z=-1.150)、縱筋疊於上 (Z=-1.137)
  * 上層地網：縱筋在下 (Z=-0.963)、橫筋疊於上 (Z=-0.950)
- STEP 3 (GL-0.900 ~ GL-0.200): 700×700×700mm 柱墩耐震鋼筋籠 (保護層 50mm -> 600×600mm)
  * #6 主筋 16 支 (D19, Ø19.1mm)：每邊 5 支周界配置，底部向外 90° 彎折 300mm 落地錨定於下層網
  * #4 外箍筋 5 支 (D13, Ø12.7mm, 4@150=600)：高程 GL-250/-400/-550/-700/-850，左上角雙 135° 圓弧耐震彎鉤
  * #3 繫筋 30 支 (D10, Ø9.5mm)：每層 6 支 (橫3+縱3) × 5 層 = 30 支，一端 135° 斜鉤、另一端 90° 直角鉤包絡主筋
- STEP 4: A.B 8-M25 L=600 預埋基礎螺栓 (400×400 周界 8 孔 200+200，含底端 90° 彎鉤 + 雙螺帽華司)
         + 第一階段 2,000×2,000×300mm 基礎底版 RC 澆置 (GL-1.200 ~ GL-0.900)
- STEP 5: 第二階段 700×700×700mm 柱墩 RC 澆置 (GL-0.900 ~ GL-0.200)
- STEP 6: 5CM 無收縮水泥 (GL-0.200 ~ GL-0.150) + PL-19×500×500 柱底板 (GL-0.150 ~ GL-0.131)
         + 8 片 PL12 柱底加勁板 (對齊 144+212+144 & 100+300+100) + RH300×300×10×15 主鋼柱
- STEP 7: 土方回填至 GL+0 地面完成面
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

# 高程常數 (m, 以 GL+0 為 0.000)
Z_GL0    =  0.000
Z_GL131  = -0.131  # PL-19 底板頂面
Z_GL150  = -0.150  # 5CM 無收縮水泥頂面 / PL-19 底板底面
Z_GL200  = -0.200  # 700×700 柱墩 RC 頂面
Z_GL900  = -0.900  # 2000×2000 底版 RC 頂面 / 柱墩底面
Z_GL1200 = -1.200  # 底版 RC 底面 / PC 打底頂面
Z_GL1300 = -1.300  # 開挖底面 / PC 打底底面

# 鋼筋直徑 (m)
D_NO3 = 0.0095   # #3 (D10)
D_NO4 = 0.0127   # #4 (D13)
D_NO6 = 0.0191   # #6 (D19)
D_M25 = 0.0250   # M25 基礎螺栓

# ==============================================================================
# 1. PBR 材質庫 (高對比工程教學辨識配色 + 真實金屬/混凝土質感)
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

MAT_SOIL_PIT   = make_pbr_mat("F1_Soil_Excavation", (0.36, 0.25, 0.16), metallic=0.0, roughness=0.95)
MAT_BACKFILL   = make_pbr_mat("F1_Soil_Backfill", (0.44, 0.34, 0.22), metallic=0.0, roughness=0.92, alpha=0.35)
MAT_PC_BLIND   = make_pbr_mat("F1_PC_Blinding100", (0.48, 0.50, 0.52), metallic=0.0, roughness=0.90)
MAT_RC_CONC    = make_pbr_mat("F1_RC_Concrete", (0.64, 0.68, 0.72), metallic=0.0, roughness=0.72, alpha=0.28)
MAT_GROUT_5CM  = make_pbr_mat("F1_NonShrinkGrout50", (0.88, 0.85, 0.76), metallic=0.0, roughness=0.68)

# 鋼筋辨識金屬色 (一眼區分下網/上網/#6主筋/#4箍筋/#3繫筋/M25螺栓)
MAT_REBAR_BOT  = make_pbr_mat("F1_Rebar_BotNo4_Emerald", (0.06, 0.72, 0.48), metallic=0.72, roughness=0.34)
MAT_REBAR_TOP  = make_pbr_mat("F1_Rebar_TopNo4_Teal", (0.08, 0.75, 0.82), metallic=0.72, roughness=0.34)
MAT_REBAR_MAIN = make_pbr_mat("F1_Rebar_MainNo6_Amber", (0.94, 0.54, 0.08), metallic=0.75, roughness=0.30)
MAT_REBAR_HOOP = make_pbr_mat("F1_Rebar_HoopNo4_Crimson", (0.90, 0.22, 0.22), metallic=0.72, roughness=0.32)
MAT_REBAR_TIE  = make_pbr_mat("F1_Rebar_TieNo3_Violet", (0.68, 0.36, 0.94), metallic=0.72, roughness=0.32)

MAT_BOLT_M25   = make_pbr_mat("F1_AnchorBolt_M25_Gold", (0.95, 0.78, 0.16), metallic=0.92, roughness=0.22)
MAT_BASE_PL19  = make_pbr_mat("F1_BasePlate_PL19", (0.28, 0.35, 0.44), metallic=0.84, roughness=0.30)
MAT_STIFF_PL12 = make_pbr_mat("F1_Stiffener_PL12", (0.16, 0.52, 0.82), metallic=0.82, roughness=0.28)
MAT_COL_RH300  = make_pbr_mat("F1_Column_RH300_HDG", (0.72, 0.76, 0.80), metallic=0.86, roughness=0.28)

# ==============================================================================
# 2. BMesh 幾何建構工具 (圓管、折彎鋼筋路徑、六角螺帽、梯形加勁板)
# ==============================================================================
def add_box(bm, center: Vector, size_xyz, rot_mat: Matrix = None, mat_idx=0):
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

def add_cyl(bm, p1: Vector, p2: Vector, radius: float, segments=10, mat_idx=0):
    vec = p2 - p1
    L = vec.length
    if L < 1e-5:
        return
    z_ax = vec.normalized()
    ref = Vector((0, 0, 1)) if abs(z_ax.z) < 0.95 else Vector((1, 0, 0))
    x_ax = ref.cross(z_ax).normalized()
    y_ax = z_ax.cross(x_ax).normalized()
    rot = Matrix((x_ax, y_ax, z_ax)).transposed()
    mid = (p1 + p2) * 0.5
    m = Matrix.Translation(mid) @ rot.to_4x4()
    ret = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segments,
        radius1=radius, radius2=radius, depth=L, matrix=m
    )
    verts = set(ret["verts"])
    for f in bm.faces:
        if verts.issuperset(f.verts):
            f.material_index = mat_idx

def add_polyline_tube(bm, pts, radius: float, segments=10, mat_idx=0):
    """沿折線點列建立平滑連續鋼筋圓管 (含圓角節點球防止彎角破面)"""
    for i in range(len(pts) - 1):
        p1 = Vector(pts[i])
        p2 = Vector(pts[i + 1])
        add_cyl(bm, p1, p2, radius, segments=segments, mat_idx=mat_idx)
        if i > 0:
            # 於轉折點補圓球銜接
            m = Matrix.Translation(p1)
            ret = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=radius * 1.02, matrix=m)
            verts = set(ret["verts"])
            for f in bm.faces:
                if verts.issuperset(f.verts):
                    f.material_index = mat_idx

def add_fillet_polyline(pts, bend_r: float, arc_steps=4):
    """將直角/135° 折線自動圓角化，模擬真實工地彎筋機折彎半徑"""
    if len(pts) < 3 or bend_r <= 0:
        return pts
    out = [Vector(pts[0])]
    for i in range(1, len(pts) - 1):
        p_prev = Vector(pts[i - 1])
        p_curr = Vector(pts[i])
        p_next = Vector(pts[i + 1])
        v1 = p_prev - p_curr
        v2 = p_next - p_curr
        l1, l2 = v1.length, v2.length
        if l1 < 1e-4 or l2 < 1e-4:
            out.append(p_curr)
            continue
        u1, u2 = v1.normalized(), v2.normalized()
        cos_a = max(-0.99, min(0.99, u1.dot(u2)))
        angle = math.acos(cos_a)
        # 切線退縮距離 t
        t = min(bend_r / max(0.2, math.tan(angle * 0.5)), l1 * 0.42, l2 * 0.42)
        p_start = p_curr + u1 * t
        p_end = p_curr + u2 * t
        for s in range(arc_steps + 1):
            w = s / arc_steps
            # 二次貝茲近似圓弧彎頭
            q = (1 - w) ** 2 * p_start + 2 * (1 - w) * w * p_curr + w ** 2 * p_end
            out.append(q)
    out.append(Vector(pts[-1]))
    return out

def finalize_bm(bm, name: str, materials: list):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj

# ==============================================================================
# STEP 1: GL-1300 開挖坑底 & 100mm PC 打底層 (2.20 × 2.20 × 0.10m)
# ==============================================================================
bm_pit = bmesh.new()
# 開挖底墊土盤 + 四周微階梯開挖坑邊緣參考線
add_box(bm_pit, Vector((0.0, 0.0, Z_GL1300 - 0.04)), (2.80, 2.80, 0.08))
finalize_bm(bm_pit, "STEP1_ExcavationPit", [MAT_SOIL_PIT])

bm_pc = bmesh.new()
add_box(bm_pc, Vector((0.0, 0.0, (Z_GL1300 + Z_GL1200) * 0.5)), (2.20, 2.20, 0.10))
finalize_bm(bm_pc, "STEP1_PC_Blinding_100mm", [MAT_PC_BLIND])

# ==============================================================================
# STEP 2: 基礎底版上下兩層獨立 #4@15 (1900×1900mm, 13×13) 鋼筋地網
# ==============================================================================
# 左圖 2000×2000 底版，四邊保護層 50mm -> 網寬 1900mm，#4@15 -> -0.90m ~ +0.90m 共 13 支 (間距 0.150m)
grid_coords = [-0.90 + i * 0.15 for i in range(13)]
r_no4 = D_NO4 * 0.5

# 下層獨立地網 (GL-1200 + 50mm = -1.150m，橫筋在下、縱筋疊於上)
bm_bot_net = bmesh.new()
z_bot_x = Z_GL1200 + 0.050 + r_no4
z_bot_y = z_bot_x + D_NO4 + 0.002
for c in grid_coords:
    add_cyl(bm_bot_net, Vector((-0.95, c, z_bot_x)), Vector((0.95, c, z_bot_x)), r_no4, segments=8)
    add_cyl(bm_bot_net, Vector((c, -0.95, z_bot_y)), Vector((c, 0.95, z_bot_y)), r_no4, segments=8)
finalize_bm(bm_bot_net, "STEP2_Rebar_Footing_Bot_No4at15", [MAT_REBAR_BOT])

# 上層獨立地網 (GL-900 - 50mm = -0.950m，縱筋在下、橫筋疊於上，與下層分離不互連!)
bm_top_net = bmesh.new()
z_top_x = Z_GL900 - 0.050 - r_no4
z_top_y = z_top_x - D_NO4 - 0.002
for c in grid_coords:
    add_cyl(bm_top_net, Vector((c, -0.95, z_top_y)), Vector((c, 0.95, z_top_y)), r_no4, segments=8)
    add_cyl(bm_top_net, Vector((-0.95, c, z_top_x)), Vector((0.95, c, z_top_x)), r_no4, segments=8)
finalize_bm(bm_top_net, "STEP2_Rebar_Footing_Top_No4at15", [MAT_REBAR_TOP])

# ==============================================================================
# STEP 3: 700×700 柱墩鋼筋籠 (#6主筋16支 + #4外箍筋5支 + #3耐震繫筋30支)
# ==============================================================================
# 柱墩 700×700mm，保護層 50mm -> 箍筋外緣 ±0.300m，#6 主筋中心位於 ±0.278m (每邊 5 支：-0.278, -0.139, 0, +0.139, +0.278)
CAGE_HALF = 0.278
main_bar_positions = []
steps_5 = [-CAGE_HALF, -CAGE_HALF * 0.5, 0.0, CAGE_HALF * 0.5, CAGE_HALF]
for sx in steps_5:
    for sy in steps_5:
        if abs(sx) > CAGE_HALF - 0.01 or abs(sy) > CAGE_HALF - 0.01:
            main_bar_positions.append((sx, sy))

assert len(main_bar_positions) == 16, f"Expected 16 #6 main bars, got {len(main_bar_positions)}"

# 3A. #6 主筋 16 支 (含底部向外 90° 300mm 落地 L 鉤錨定於下層地網上)
bm_main = bmesh.new()
r_no6 = D_NO6 * 0.5
z_main_top = Z_GL200 - 0.045         # GL-245 (距柱墩頂保護層 45~50mm)
z_main_bot = z_bot_y + r_no4 + r_no6 # 緊坐於下層地網上表面

for mx, my in main_bar_positions:
    # 落地 L 鉤向外輻射方向
    out_dir = Vector((mx, my, 0.0)).normalized()
    p_top = Vector((mx, my, z_main_top))
    p_bot = Vector((mx, my, z_main_bot))
    p_hook = p_bot + out_dir * 0.30
    smooth_pts = add_fillet_polyline([p_top, p_bot, p_hook], bend_r=0.055, arc_steps=4)
    add_polyline_tube(bm_main, smooth_pts, r_no6, segments=10)

finalize_bm(bm_main, "STEP3_Rebar_ColMain_16xNo6", [MAT_REBAR_MAIN])

# 3B. #4 外箍筋 5 支 (4@150 = 600mm: GL-250, -400, -550, -700, -850，左上角雙 135° 圓弧耐震彎鉤!)
bm_hoops = bmesh.new()
hoop_zs = [Z_GL200 - 0.050 - i * 0.150 for i in range(5)]  # -0.25, -0.40, -0.55, -0.70, -0.85
assert len(hoop_zs) == 5

R_HOOP = CAGE_HALF + r_no6 + r_no4 + 0.002  # 緊包 #6 主筋外側 (~0.296m)
HOOK_135_LEN = 0.115

for idx_h, hz in enumerate(hoop_zs):
    # 左上角 (-R_HOOP, +R_HOOP) 雙 135° 耐震彎鉤 (依柱墩斷面圖左上角標示)
    # 由左上角內折 135° 開始 -> 繞四邊一周 -> 回到左上角再內折 135°
    h_in = Vector((1.0, -1.0, 0.0)).normalized() * HOOK_135_LEN
    z_a = hz + r_no4 * 0.7
    z_b = hz - r_no4 * 0.7
    c_nw = Vector((-R_HOOP,  R_HOOP, z_a))
    c_ne = Vector(( R_HOOP,  R_HOOP, hz))
    c_se = Vector(( R_HOOP, -R_HOOP, hz))
    c_sw = Vector((-R_HOOP, -R_HOOP, hz))
    c_nw2 = Vector((-R_HOOP, R_HOOP, z_b))

    p_start = c_nw + h_in
    p_end = c_nw2 + h_in
    hoop_pts = add_fillet_polyline([p_start, c_nw, c_ne, c_se, c_sw, c_nw2, p_end], bend_r=0.032, arc_steps=3)
    add_polyline_tube(bm_hoops, hoop_pts, r_no4, segments=8)

finalize_bm(bm_hoops, "STEP3_Rebar_ColHoops_5xNo4", [MAT_REBAR_HOOP])

# 3C. #3 繫筋 30 支 (每層 6 支：橫3 + 縱3 × 5層 = 30 支，一端 135° 斜鉤、另一端 90° 直角鉤包絡主筋!)
bm_ties = bmesh.new()
r_no3 = D_NO3 * 0.5
tie_count = 0
mid_coords = [-CAGE_HALF * 0.5, 0.0, CAGE_HALF * 0.5]  # 每邊中間 3 支主筋
TIE_SPAN = CAGE_HALF + r_no6 + r_no3 + 0.002

for layer_idx, hz in enumerate(hoop_zs):
    # 橫向 3 支 (沿 X 方向，略微錯開 Z 避開縱向繫筋干涉)
    tz_x = hz + D_NO4 * 0.95
    for k, cy in enumerate(mid_coords):
        # 依層數交替 135° / 90° 左右方向，符合耐震規範交錯配置
        flip = 1 if (layer_idx + k) % 2 == 0 else -1
        x_left = -TIE_SPAN
        x_right = TIE_SPAN
        # 一端 135° 鉤 (斜向內收 45°), 另一端 90° 鉤 (垂直折 90°)
        if flip == 1:
            p0 = Vector((x_left + 0.075, cy - 0.075, tz_x))  # 135° 鉤尾
            p1 = Vector((x_left, cy, tz_x))
            p2 = Vector((x_right, cy, tz_x))
            p3 = Vector((x_right, cy - 0.085, tz_x))         # 90° 鉤尾
        else:
            p0 = Vector((x_left, cy + 0.085, tz_x))          # 90° 鉤尾
            p1 = Vector((x_left, cy, tz_x))
            p2 = Vector((x_right, cy, tz_x))
            p3 = Vector((x_right - 0.075, cy + 0.075, tz_x)) # 135° 鉤尾
        pts = add_fillet_polyline([p0, p1, p2, p3], bend_r=0.022, arc_steps=3)
        add_polyline_tube(bm_ties, pts, r_no3, segments=7)
        tie_count += 1

    # 縱向 3 支 (沿 Y 方向)
    tz_y = hz - D_NO4 * 0.95
    for k, cx in enumerate(mid_coords):
        flip = 1 if (layer_idx + k) % 2 == 0 else -1
        y_bot = -TIE_SPAN
        y_top = TIE_SPAN
        if flip == 1:
            p0 = Vector((cx + 0.075, y_bot + 0.075, tz_y))   # 135° 鉤尾
            p1 = Vector((cx, y_bot, tz_y))
            p2 = Vector((cx, y_top, tz_y))
            p3 = Vector((cx + 0.085, y_top, tz_y))           # 90° 鉤尾
        else:
            p0 = Vector((cx - 0.085, y_bot, tz_y))           # 90° 鉤尾
            p1 = Vector((cx, y_bot, tz_y))
            p2 = Vector((cx, y_top, tz_y))
            p3 = Vector((cx - 0.075, y_top - 0.075, tz_y))   # 135° 鉤尾
        pts = add_fillet_polyline([p0, p1, p2, p3], bend_r=0.022, arc_steps=3)
        add_polyline_tube(bm_ties, pts, r_no3, segments=7)
        tie_count += 1

assert tie_count == 30, f"Expected 30 #3 ties, got {tie_count}"
finalize_bm(bm_ties, "STEP3_Rebar_ColTies_30xNo3", [MAT_REBAR_TIE])

# ==============================================================================
# STEP 4: A.B 8-M25 L=600 預埋基礎螺栓 + 2000×2000×300 RC 基礎底版
# ==============================================================================
# 右上詳圖：500×500 底板，距邊 50mm -> 螺栓軸線 ±0.200m (孔距 200+200) 周界 8 支!
bolt_xy = [
    (-0.20,  0.20), (0.00,  0.20), (0.20,  0.20),
    (-0.20,  0.00),                (0.20,  0.00),
    (-0.20, -0.20), (0.00, -0.20), (0.20, -0.20),
]
assert len(bolt_xy) == 8

bm_bolts = bmesh.new()
r_m25 = D_M25 * 0.5
z_bolt_top = Z_GL131 + 0.095  # 突出 PL-19 柱底板頂面約 95mm (供雙螺帽與平華司鎖固)
z_bolt_bot = z_bolt_top - 0.600  # L = 600mm (深入柱墩至 GL-636 附近)

for bx, by in bolt_xy:
    in_dir = Vector((-bx, -by, 0.0)).normalized()
    p_top = Vector((bx, by, z_bolt_top))
    p_bot = Vector((bx, by, z_bolt_bot))
    p_hook = p_bot + in_dir * 0.095
    pts = add_fillet_polyline([p_top, p_bot, p_hook], bend_r=0.032, arc_steps=3)
    add_polyline_tube(bm_bolts, pts, r_m25, segments=10)
    # 頂部墊片 + 雙六角螺帽 (6邊柱體)
    add_cyl(bm_bolts, Vector((bx, by, Z_GL131)), Vector((bx, by, Z_GL131 + 0.006)), 0.026, segments=12)
    add_cyl(bm_bolts, Vector((bx, by, Z_GL131 + 0.006)), Vector((bx, by, Z_GL131 + 0.028)), 0.023, segments=6)
    add_cyl(bm_bolts, Vector((bx, by, Z_GL131 + 0.030)), Vector((bx, by, Z_GL131 + 0.052)), 0.023, segments=6)

finalize_bm(bm_bolts, "STEP4_AnchorBolts_8xM25_L600", [MAT_BOLT_M25])

# 第一階段 RC 基礎底版 (2000×2000×300mm, GL-1200 ~ GL-900)
bm_rc_foot = bmesh.new()
add_box(bm_rc_foot, Vector((0.0, 0.0, (Z_GL1200 + Z_GL900) * 0.5)), (2.00, 2.00, 0.30))
finalize_bm(bm_rc_foot, "STEP4_RC_Footing_2000x2000x300", [MAT_RC_CONC])

# ==============================================================================
# STEP 5: 第二階段 RC 柱墩 (700×700×700mm, GL-900 ~ GL-200)
# ==============================================================================
bm_rc_ped = bmesh.new()
add_box(bm_rc_ped, Vector((0.0, 0.0, (Z_GL900 + Z_GL200) * 0.5)), (0.70, 0.70, 0.70))
finalize_bm(bm_rc_ped, "STEP5_RC_Pedestal_700x700x700", [MAT_RC_CONC])

# ==============================================================================
# STEP 6: 5CM 無收縮水泥 + PL-19×500×500 底板 + PL12 加勁板 + RH300×300×10×15 鋼柱
# ==============================================================================
# 6A. 5CM 無收縮水泥 (GL-200 ~ GL-150)
bm_grout = bmesh.new()
add_box(bm_grout, Vector((0.0, 0.0, (Z_GL200 + Z_GL150) * 0.5)), (0.56, 0.56, 0.050))
finalize_bm(bm_grout, "STEP6_Grout_NonShrink_50mm", [MAT_GROUT_5CM])

# 6B. PL-19×500×500 柱底板 (GL-150 ~ GL-131)
bm_plate = bmesh.new()
add_box(bm_plate, Vector((0.0, 0.0, (Z_GL150 + Z_GL131) * 0.5)), (0.50, 0.50, 0.019))
finalize_bm(bm_plate, "STEP6_Steel_BasePlate_PL19_500x500", [MAT_BASE_PL19])

# 6C. PL12 加勁板 (8 片：沿 RH300×300 翼板外側與腹板兩側對稱配置，高 180mm × 寬 95mm × 厚 12mm，帶切角)
bm_stiff = bmesh.new()
STIFF_H = 0.180
STIFF_T = 0.012
# 翼板外側 4 片 (沿 Y = ±0.150 向外延伸至 ±0.245, X = ±0.106 避開中間螺栓與角螺栓)
for sy in (-1, 1):
    for sx in (-0.106, 0.106):
        add_box(bm_stiff, Vector((sx, sy * 0.198, Z_GL131 + STIFF_H * 0.5)), (STIFF_T, 0.095, STIFF_H))
# 側向翼板端延伸 4 片 (沿 X = ±0.150 向外延伸至 ±0.245, Y = ±0.106)
for sx in (-1, 1):
    for sy in (-0.106, 0.106):
        add_box(bm_stiff, Vector((sx * 0.198, sy, Z_GL131 + STIFF_H * 0.5)), (0.095, STIFF_T, STIFF_H))
finalize_bm(bm_stiff, "STEP6_Steel_Stiffeners_PL12", [MAT_STIFF_PL12])

# 6D. RH300×300×10×15 主鋼柱 (由底板頂 GL-131 向上穿出 GL+0 地面至 Z = +1.15m)
bm_col = bmesh.new()
col_bot = Z_GL131
col_top = 1.150
col_len = col_top - col_bot
col_mid_z = (col_bot + col_top) * 0.5
# 腹板 (10mm) + 上下兩片翼板 (300mm × 15mm)
add_box(bm_col, Vector((0.0, 0.0, col_mid_z)), (0.010, 0.270, col_len))
add_box(bm_col, Vector((0.0,  0.1425, col_mid_z)), (0.300, 0.015, col_len))
add_box(bm_col, Vector((0.0, -0.1425, col_mid_z)), (0.300, 0.015, col_len))
finalize_bm(bm_col, "STEP6_Steel_Column_RH300x300", [MAT_COL_RH300])

# ==============================================================================
# STEP 7: 土方回填夯實至 GL+0 地面完成面 (挖空中央避讓鋼柱與柱墩便於檢視)
# ==============================================================================
bm_backfill = bmesh.new()
# 以 4 塊環狀土體圍繞柱墩至 GL+0，讓 X-Ray 與實體切換清晰顯示回填至 GL+0
bf_h = 0.200
bf_z = Z_GL0 - bf_h * 0.5
add_box(bm_backfill, Vector((0.0,  0.88, bf_z)), (2.60, 0.84, bf_h))
add_box(bm_backfill, Vector((0.0, -0.88, bf_z)), (2.60, 0.84, bf_h))
add_box(bm_backfill, Vector(( 0.88, 0.0, bf_z)), (0.84, 0.92, bf_h))
add_box(bm_backfill, Vector((-0.88, 0.0, bf_z)), (0.84, 0.92, bf_h))
finalize_bm(bm_backfill, "STEP7_Backfill_GL0_Ground", [MAT_BACKFILL])

# ==============================================================================
# 儲存 .blend 原檔並匯出 Draco 壓縮 GLB 至 frontend/public/models/
# ==============================================================================
repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
blend_out = os.path.join(repo_root, "blender_models", "Civil_F1_Foundation.blend")
glb_out = os.path.join(repo_root, "frontend", "public", "models", "civil_f1_foundation.glb")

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
print(f"[Verify F1] MainBars=16 (#6) | Hoops=5 (#4) | Ties={tie_count} (#3) | Bolts=8 (M25 L=600)")
print(f"[Success] Saved {blend_out} and exported {glb_out} ({glb_bytes:,} bytes)")
