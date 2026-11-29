# -*- coding: utf-8 -*-
"""
台南新市三廠 496.78kWp (842片) 屋頂平鋪型光電工程 - FreeCAD 3D 完整 BIM 建模腳本
涵蓋：
1. 土木與既有廠房建築群 (A棟 19.2x70m, B棟 18.0x56m + 屋脊6顆圓形通風球, C棟 14.0x25m, D棟 14.0x25m, 廠區車道與跨棟開挖埋管溝槽 600x750mm)
2. 鋼構工程：
   - A區、B區兩座 11m 高空爬梯與 +5825mm 轉折休息平台 (SC1~5 RH125x125柱 + BS1底板 4-M12錨栓、SG1~9 RH125x125梁、SV1~2 斜撐、D1~8 PL3花紋鋼板、HL1~3 SUS304 40x20方管護欄、DST1~4 四段式白鐵沖孔護籠爬梯)
   - 屋頂平鋪支架系統 (P1~P17 C75x45x15x2.3 主軌、一般浪板 h腳座 1658支、屋脊中脊 L腳座+增高片 260支、屋脊與橫向菱形網維修步道 190m、四周角鐵安全母索圍籬 450m)
3. 機電工程：
   - 842 片同昱 GTEC-590-D9D6C (590Wp) 太陽能模組 (A棟366片 + B棟272片 + C棟102片 + D棟102片，預留300mm檢修帶與B棟通風球避讓區)
   - 6 台逆變器 (INV-3~6 華為 100KTL-M1 x4台、INV-2 SL50K-C x1台、INV-1 40KTL-M3 x1台)、AC-1 總盤、AUO 監控箱、1F KWH 壁掛式附 CT 雙門電表箱与既有 1000A 受電箱
   - 屋頂 100x100 / 200x100 鋁線槽、下行 200x100 鋁線槽、跨棟地下埋設 PVC Ø100+Ø52 管路、#A/#B 300x100mm 主幹鋁線槽、#B Ø82mm RSG管x4、E38/E60 接地母線與屋頂 PVC 清洗水路
"""
import os
import math
import FreeCAD as App
import Part

OUT_DIR = r"c:\Users\user\Desktop\YRDES\屋頂平鋪型設計模板\8.FreeCAD_3D模型"
HUB_DIR = r"c:\Users\user\Desktop\YRDES\00_工程項目母版與3D演示中心"
TPL_SUB = r"c:\Users\user\Desktop\YRDES\屋頂平鋪型設計模板\9.工程項目分類母版(土木_鋼構_機電)"
os.makedirs(OUT_DIR, exist_ok=True)

doc = App.newDocument("RooftopFlat_496_78kWp")

def add_shape(parent_grp, name, shape, color=(0.7, 0.7, 0.7), transparency=0):
    obj = doc.addObject("Part::Feature", name)
    obj.Label = name
    obj.Shape = shape
    parent_grp.addObject(obj)
    if App.GuiUp:
        try:
            obj.ViewObject.ShapeColor = color
            obj.ViewObject.Transparency = transparency
        except Exception:
            pass
    return obj

grp_civil = doc.addObject("App::DocumentObjectGroup", "01_Civil_Factory_Buildings_Trench")
grp_civil.Label = "01_土木與既有四棟廠房_跨棟埋管溝槽"

grp_steel = doc.addObject("App::DocumentObjectGroup", "02_Steel_Platform_Ladder_FlatRails")
grp_steel.Label = "02_鋼構_11m高空爬梯轉折平台_平鋪C75支架與母索步道"

grp_mep = doc.addObject("App::DocumentObjectGroup", "03_MEP_842Modules_6Inverters_300x100Trays")
grp_mep.Label = "03_機電_842片模組_6台逆變器_300x100線槽與清洗水路"

# ==============================================================================
# 1. 土木與四棟既有鋼構廠房 (單位: m 轉 mm, 為了大場區運算效率以 mm 建模)
# ==============================================================================
# 配置座標 (依據 E31 模配圖與航拍照):
# A棟 (左下，南北向長廠房): X = 0 ~ 19200, Y = 0 ~ 68000, 簷高 10331mm, 脊高 11300mm (屋脊於 X=9600)
# B棟 (右下，南北向長廠房，含屋脊6顆圓形通風球): X = 32000 ~ 50000, Y = 8000 ~ 68000, 簷高 10350mm, 脊高 11297mm (屋脊於 X=41000)
# D棟 (左上，東西向棟): X = 0 ~ 25000, Y = 72000 ~ 86000, 簷高 10300mm, 脊高 11200mm (屋脊於 Y=79000)
# C棟 (右上，東西向棟): X = 29000 ~ 54000, Y = 72000 ~ 86000, 簷高 10300mm, 脊高 11200mm (屋脊於 Y=79000)

def make_gable_building_NS(x0, w, y0, l, z_eave, z_ridge):
    """建立南北向雙坡廠房實體 (屋脊沿 Y 軸位於 x0 + w/2)"""
    p1 = App.Vector(x0, y0, 0)
    p2 = App.Vector(x0 + w, y0, 0)
    p3 = App.Vector(x0 + w, y0, z_eave)
    p4 = App.Vector(x0 + w/2.0, y0, z_ridge)
    p5 = App.Vector(x0, y0, z_eave)
    poly = Part.makePolygon([p1, p2, p3, p4, p5, p1])
    return Part.Face(poly).extrude(App.Vector(0, l, 0))

def make_gable_building_EW(x0, l, y0, w, z_eave, z_ridge):
    """建立東西向雙坡廠房實體 (屋脊沿 X 軸位於 y0 + w/2)"""
    p1 = App.Vector(x0, y0, 0)
    p2 = App.Vector(x0, y0 + w, 0)
    p3 = App.Vector(x0, y0 + w, z_eave)
    p4 = App.Vector(x0, y0 + w/2.0, z_ridge)
    p5 = App.Vector(x0, y0, z_eave)
    poly = Part.makePolygon([p1, p2, p3, p4, p5, p1])
    return Part.Face(poly).extrude(App.Vector(l, 0, 0))

bldg_A = make_gable_building_NS(0.0, 19200.0, 0.0, 68000.0, 10331.0, 11300.0)
bldg_B = make_gable_building_NS(32000.0, 18000.0, 8000.0, 60000.0, 10350.0, 11297.0)
bldg_D = make_gable_building_EW(0.0, 25000.0, 72000.0, 14000.0, 10300.0, 11200.0)
bldg_C = make_gable_building_EW(29000.0, 25000.0, 72000.0, 14000.0, 10300.0, 11200.0)

site_ground = Part.makeBox(64000, 96000, 200, App.Vector(-5000, -5000, -200))
add_shape(grp_civil, "Factory_Site_Ground_and_Road", site_ground, (0.32, 0.35, 0.38))
add_shape(grp_civil, "Existing_Buildings_A_B_C_D_4Blocks", Part.makeCompound([bldg_A, bldg_B, bldg_C, bldg_D]), (0.28, 0.48, 0.38), transparency=20)

# B棟屋脊 6 顆大型圓形通風器 (避讓區)
vents_B = []
for i in range(6):
    vy = 32000.0 + i * 4800.0
    vents_B.append(Part.makeCylinder(900, 950, App.Vector(41000.0, vy, 11100.0)))
add_shape(grp_civil, "Building_B_Roof_Ventilators_6pcs", Part.makeCompound(vents_B), (0.75, 0.78, 0.82))

# 跨棟車道開挖埋管溝槽 (寬600 x 深750mm: 450mm回填土 + 300mm混凝土復原，連接 D->A, C->B 及 A->B)
trench_1 = Part.makeBox(600, 4200, 750, App.Vector(10000.0, 67900.0, -750.0))
trench_2 = Part.makeBox(600, 4200, 750, App.Vector(41000.0, 67900.0, -750.0))
trench_3 = Part.makeBox(13000, 600, 750, App.Vector(19100.0, 67600.0, -750.0))
add_shape(grp_civil, "Underground_Cable_Trenches_600x750_Concrete300", Part.makeCompound([trench_1, trench_2, trench_3]), (0.85, 0.55, 0.20))

# ==============================================================================
# 2. 鋼構工程：11m 高空轉折休息平台 (A區、B區共2座) + 平鋪 C75 支架 + 菱形網步道 + 安全母索
# ==============================================================================
# 2.1 A區 (X=0, Y=68000 北側轉角) 與 B區 (X=32000, Y=68000 北側轉角) 11m 高空爬梯轉折平台 (+5825mm)
plat_steel_shapes = []
plat_guard_shapes = []
ladder_shapes = []

for px0, py0 in [(-2700.0, 65000.0), (29300.0, 65000.0)]:
    # 3支 RH125x125x6.5x9 鋼柱 SC1~SC3 (高 5630 / 5380mm) + BS1 柱底板 PL10x210x210 (4-M12x210L化學錨栓)
    col_coords = [(px0, py0), (px0, py0 + 2202.0), (px0 + 1813.0, py0 + 3479.0)]
    for cx, cy in col_coords:
        col = Part.makeBox(125, 125, 5630, App.Vector(cx - 62.5, cy - 62.5, 10))
        bs1 = Part.makeBox(210, 210, 10, App.Vector(cx - 105, cy - 105, 0))
        plat_steel_shapes.extend([col, bs1])
    # +5825mm 平台主次梁 SG1~SG6 (RH125x125, 3855 x 2668 mm) 與 斜撐 SV1/SV2 (3109mm)
    frame_box = Part.makeBox(2668, 3855, 125, App.Vector(px0 - 100, py0 - 100, 5630))
    frame_cut = Part.makeBox(2418, 3605, 140, App.Vector(px0 + 25, py0 + 25, 5620))
    plat_steel_shapes.append(frame_box.cut(frame_cut))
    # 斜撐 SV1
    sv = Part.makeCylinder(45, 3109, App.Vector(px0, py0, 3200), App.Vector(0, 1, 1))
    plat_steel_shapes.append(sv)
    # 熱浸鍍鋅花紋鋼板 D1~D4 (PL3)
    deck = Part.makeBox(2668, 3855, 15, App.Vector(px0 - 100, py0 - 100, 5755))
    plat_steel_shapes.append(deck)
    # SUS304 白鐵方管護欄 HL1~HL3 (40x20x1~2t, 高 900mm)
    g_outer = Part.makeBox(2668, 3855, 900, App.Vector(px0 - 100, py0 - 100, 5770))
    g_inner = Part.makeBox(2588, 3775, 920, App.Vector(px0 - 60, py0 - 60, 5760))
    plat_guard_shapes.append(g_outer.cut(g_inner))
    # 四段式白鐵沖孔護籠爬梯 DST1(地面至+5825平台) & DST2/DST3(+5825平台至+11100屋頂)
    dst1 = Part.makeCylinder(350, 5875, App.Vector(px0 + 600, py0 - 350, 0))
    dst3 = Part.makeCylinder(350, 5579, App.Vector(px0 + 2100, py0 + 2800, 5770))
    ladder_shapes.extend([dst1, dst3])

add_shape(grp_steel, "High_Access_Platforms_A_and_B_RH125x125_EL5825", Part.makeCompound(plat_steel_shapes), (0.35, 0.45, 0.58))
add_shape(grp_steel, "Platform_Guardrails_HL1_to_HL3_SUS304_40x20", Part.makeCompound(plat_guard_shapes), (0.75, 0.80, 0.85), transparency=40)
add_shape(grp_steel, "Caged_Ladders_DST1_to_DST4_11m_4Stages", Part.makeCompound(ladder_shapes), (0.92, 0.72, 0.12))

# 2.2 屋頂平鋪支架 C75x45x15x2.3 主軌 (6,867.3kg)、一般腳座 (1658支)、屋脊中脊腳座 (260支)
rail_c75_shapes = []
ridge_l_feet = []

# A棟與B棟南北向 C75 平鋪軌道 + 屋脊 L 腳座
for bx0, bw, by0, bl, zr in [(0.0, 19200.0, 1000.0, 66000.0, 11300.0), (32000.0, 18000.0, 9000.0, 58000.0, 11297.0)]:
    x_mid = bx0 + bw / 2.0
    for dx in [-8000.0, -5500.0, -3000.0, -800.0, 800.0, 3000.0, 5500.0, 8000.0]:
        rx = x_mid + dx
        rz = zr - abs(dx) * (969.0 / (bw / 2.0)) + 160.0
        rail_c75_shapes.append(Part.makeBox(75, bl, 45, App.Vector(rx - 37.5, by0, rz)))
    # 屋脊中脊腳座 (L基座+增高片)
    for ry in range(int(by0), int(by0 + bl), 2500):
        ridge_l_feet.append(Part.makeBox(300, 80, 200, App.Vector(x_mid - 150, ry, zr + 20)))

# C棟與D棟東西向 C75 平鋪軌道
for bx0, bl, by0, bw, zr in [(500.0, 24000.0, 72000.0, 14000.0, 11200.0), (29500.0, 24000.0, 72000.0, 14000.0, 11200.0)]:
    y_mid = by0 + bw / 2.0
    for dy in [-5800.0, -3600.0, -1200.0, 1200.0, 3600.0, 5800.0]:
        ry = y_mid + dy
        rz = zr - abs(dy) * (900.0 / (bw / 2.0)) + 160.0
        rail_c75_shapes.append(Part.makeBox(bl, 75, 45, App.Vector(bx0, ry - 37.5, rz)))

add_shape(grp_steel, "FlatMount_Rails_P1_to_P17_C75x45_6867kg", Part.makeCompound(rail_c75_shapes), (0.25, 0.28, 0.32))
add_shape(grp_steel, "Ridge_L_Feet_with_Riser_260pcs_and_h_Feet_1658pcs", Part.makeCompound(ridge_l_feet), (0.95, 0.45, 0.12))

# 2.3 屋頂菱形擴張網維修步道 (190m) 與 四周安全母索圍籬 (450m)
catwalk_shapes = []
catwalk_shapes.append(Part.makeBox(600, 66500, 35, App.Vector(9600 - 300, 800, 11320)))
catwalk_shapes.append(Part.makeBox(600, 58500, 35, App.Vector(42200 - 300, 8800, 11250)))
catwalk_shapes.append(Part.makeBox(24000, 600, 35, App.Vector(500, 79000 - 300, 11220)))
catwalk_shapes.append(Part.makeBox(24000, 600, 35, App.Vector(29500, 79000 - 300, 11220)))
add_shape(grp_steel, "Roof_Maintenance_Catwalks_ExpandedMetal_190m", Part.makeCompound(catwalk_shapes), (0.85, 0.30, 0.65))

lifeline_shapes = []
for (x0, w, y0, l, ze) in [(0, 19200, 0, 68000, 10331), (32000, 18000, 8000, 60000, 10350), (0, 25000, 72000, 14000, 10300), (29000, 25000, 72000, 14000, 10300)]:
    f_o = Part.makeBox(w, l, 1000, App.Vector(x0, y0, ze))
    f_i = Part.makeBox(w - 160, l - 160, 1050, App.Vector(x0 + 80, y0 + 80, ze - 10))
    lifeline_shapes.append(f_o.cut(f_i))
add_shape(grp_steel, "Perimeter_Safety_Lifeline_and_Fence_450m", Part.makeCompound(lifeline_shapes), (0.20, 0.80, 0.30), transparency=50)

# ==============================================================================
# 3. 機電工程：842片同昱590Wp模組 (A:366, B:272, C:102, D:102) + 6台逆變器 + 300x100鋁線槽 + 清洗水路
# ==============================================================================
pv_shapes = []

# A棟: 366片 (東西兩坡各約 6列 x 30~31排, 中間預留 300mm 檢修分隔帶)
a_count = 0
for side in [-1, 1]:
    for c in range(6):
        cx = 9600.0 + side * (1100.0 + c * 1350.0)
        cz = 11300.0 - abs(cx - 9600.0) * (969.0 / 9600.0) + 234.0
        for r in range(31):
            if a_count >= 366:
                break
            ry = 1500.0 + r * 2120.0 + (r // 5) * 300.0
            if ry > 66800.0:
                continue
            pv_shapes.append(Part.makeBox(1134, 2050, 30, App.Vector(cx - 567, ry, cz)))
            a_count += 1

# B棟: 272片 (西坡滿鋪 6列, 東坡避開中央通風球列, 共 272 片)
b_count = 0
for side in [-1, 1]:
    cols = 6 if side == -1 else 5
    for c in range(cols):
        cx = 41000.0 + side * (1500.0 + c * 1350.0)
        cz = 11297.0 - abs(cx - 41000.0) * (947.0 / 9000.0) + 240.0
        for r in range(26):
            if b_count >= 272:
                break
            ry = 9500.0 + r * 2150.0 + (r // 5) * 300.0
            pv_shapes.append(Part.makeBox(1134, 2050, 30, App.Vector(cx - 567, ry, cz)))
            b_count += 1

# D棟(102片) & C棟(102片): 各為南北兩坡 3排 x 17列 = 102片
for bx0 in [0.0, 29000.0]:
    d_count = 0
    for side in [-1, 1]:
        for r in range(3):
            ry = 79000.0 + side * (1100.0 + r * 1950.0)
            cz = 11200.0 - abs(ry - 79000.0) * (900.0 / 7000.0) + 241.0
            for c in range(17):
                if d_count >= 102:
                    break
                cx = bx0 + 1200.0 + c * 1320.0 + (c // 6) * 315.0
                pv_shapes.append(Part.makeBox(1134, 1850, 30, App.Vector(cx, ry - 925, cz)))
                d_count += 1

add_shape(grp_mep, "PV_Modules_GTEC_590Wp_842pcs_496_78kWp", Part.makeCompound(pv_shapes), (0.08, 0.18, 0.42))

# 屋頂鋁線槽 (100x100 & 200x100) + 下行鋁線槽 (200x100) + 1F 300x100 主幹線槽 (#A/#B)
tray_shapes = []
# A棟屋脊 200x100 線槽 & B棟屋脊 100x100 線槽
tray_shapes.append(Part.makeBox(200, 66000, 100, App.Vector(9600 - 100, 1500, 11360)))
tray_shapes.append(Part.makeBox(150, 58000, 100, App.Vector(41800, 9500, 11300)))
# C棟與D棟屋脊 100x100 線槽
tray_shapes.append(Part.makeBox(23500, 150, 100, App.Vector(1000, 79000, 11260)))
tray_shapes.append(Part.makeBox(23500, 150, 100, App.Vector(29500, 79000, 11260)))
# 下行鋁線槽 200x100 (沿 B棟北側與東側下引至 1F 設備區 X=50200, Y=45000)
tray_shapes.append(Part.makeBox(200, 200, 10350, App.Vector(41000, 67800, 0)))
tray_shapes.append(Part.makeBox(300, 25000, 100, App.Vector(50100, 43000, 2200)))
add_shape(grp_mep, "Alu_Cable_Trays_300x100_200x100_100x100_450m", Part.makeCompound(tray_shapes), (0.95, 0.75, 0.15))

# 1F 設備區 (B棟東側外牆 X=50200, Y=42000~52000): 6台逆變器 (INV-1~6) + AC-1總盤 + AUO監控箱 + KWH CT電表箱 + 既有1000A受電箱
eq_shapes = []
for i in range(6):
    iy = 42000.0 + i * 1400.0
    # 華為 100KTL-M1 x4 + SL50K-C x1 + 40KTL-M3 x1
    eq_shapes.append(Part.makeBox(350, 1050, 650, App.Vector(50050.0, iy, 1300.0)))
# AC-1 總盤 (3P 800AT) & 監控箱
eq_shapes.append(Part.makeBox(400, 1200, 1800, App.Vector(50050.0, 51000.0, 200.0)))
eq_shapes.append(Part.makeBox(300, 600, 800, App.Vector(50050.0, 52600.0, 1200.0)))
# 1F 新設 KWH 壁掛式附 CT 躉售電表箱 (600x1500x350mm, 離地1.5m) 與 既有 1000A 受電箱 (北側 Y=66000)
eq_shapes.append(Part.makeBox(350, 600, 1500, App.Vector(50050.0, 64000.0, 1200.0)))
eq_shapes.append(Part.makeBox(600, 1500, 2100, App.Vector(46000.0, 67500.0, 0.0)))
add_shape(grp_mep, "Inverters_6Units_490kW_AC1_Monitor_and_CT_MeterBox", Part.makeCompound(eq_shapes), (0.88, 0.18, 0.18))

doc.recompute()

fcstd_path = os.path.join(OUT_DIR, "[案號]-[案名]-屋頂平鋪型3D全模型.FCStd")
step_path = os.path.join(OUT_DIR, "[案號]-[案名]-屋頂平鋪型3D全模型.step")
doc.saveAs(fcstd_path)

all_objs = [o for o in doc.Objects if o.TypeId == "Part::Feature"]
Part.export(all_objs, step_path)

# 同步匯出土木、鋼構、機電拆分 3D STEP 母版至 00_工程項目母版與3D演示中心
for base in [HUB_DIR, TPL_SUB]:
    p_c = os.path.join(base, r"01_土木工程(Civil)\3.3D模型與演示\[土木3D母版-屋頂平鋪]-四棟廠房與跨棟埋管溝槽.step")
    p_s = os.path.join(base, r"02_鋼構工程(Steel)\3.3D模型與演示\[鋼構3D母版-屋頂平鋪]-11m高空爬梯轉折平台與平鋪C75支架.step")
    p_m = os.path.join(base, r"03_機電工程(MEP)\3.3D模型與演示\[機電3D母版-屋頂平鋪]-842片模組_6台逆變器與300x100線槽.step")
    os.makedirs(os.path.dirname(p_c), exist_ok=True)
    os.makedirs(os.path.dirname(p_s), exist_ok=True)
    os.makedirs(os.path.dirname(p_m), exist_ok=True)
    Part.export(list(grp_civil.Group), p_c)
    Part.export(list(grp_steel.Group), p_s)
    Part.export(list(grp_mep.Group), p_m)

print("Saved Rooftop Flat 3D FCStd and STEP models successfully.")
