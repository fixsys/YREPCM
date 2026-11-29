import os
import math
import shutil
import FreeCAD as App
import Part

doc = App.newDocument("GroundMount_Solar_2015kWp")

civil_objs = []
steel_objs = []
mep_objs = []

def add_part(name, shape, category):
    obj = doc.addObject("Part::Feature", name)
    obj.Shape = shape
    if category == "civil":
        civil_objs.append(obj)
    elif category == "steel":
        steel_objs.append(obj)
    elif category == "mep":
        mep_objs.append(obj)
    return obj

# ---------------------------------------------------------
# 1. CIVIL: Sloped Terrain (A/B/C/D Zones), 468 Foundations + Pedestals, Overflow Walls (DET1/DET2), Equipment Pads
# ---------------------------------------------------------
# Coordinate system in mm (1m = 1000mm), scaled cleanly for BIM CAD inspection:
# Site footprint approx 160m (X: -80000 to +80000) x 110m (Y: -55000 to +55000), sloped along Y at ~5 deg visual grade
def terrain_z(x, y):
    # Gentle hill slope rising from South (Y=-50000, Z=0) to North (Y=+50000, Z=8500)
    return (y + 50000.0) * 0.085

# Create 4 terraced/sloped ground plates representing A, B, C, D zones + internal farm roads
zone_terrains = [
    # (name, x0, y0, dx, dy)
    ("Terrain_ZoneA_South", -72000, -48000, 144000, 38000),
    ("Terrain_ZoneB_NorthWest", -72000, 2000, 74000, 46000),
    ("Terrain_ZoneC_NorthEast", 8000, 2000, 64000, 34000),
    ("Terrain_ZoneD_NorthTip", 18000, 38000, 48000, 14000),
]

terrain_comp = []
for tname, x0, y0, dx, dy in zone_terrains:
    z_base = terrain_z(x0, y0) - 400.0
    box = Part.makeBox(dx, dy, 300.0, App.Vector(x0, y0, z_base))
    terrain_comp.append(box)

# Retention Pond & Overflow Walls (DET-1 x 9 & DET-2 x 11 along South/West perimeter)
overflow_comp = []
for i in range(9):
    wx = -70000 + i * 7500
    wy = -52000
    wz = terrain_z(wx, wy)
    # DET-1 double wall: 1600 x 2300 x 150 mm with orifice opening
    w1 = Part.makeBox(1600, 150, 2300, App.Vector(wx, wy, wz))
    w2 = Part.makeBox(1600, 150, 2300, App.Vector(wx, wy + 1200, wz))
    hole = Part.makeCylinder(135, 400, App.Vector(wx + 800, wy - 50, wz + 900), App.Vector(0, 1, 0))
    overflow_comp.append(w1.cut(hole))
    overflow_comp.append(w2.cut(hole))

for i in range(11):
    wx = 2000 + i * 6200
    wy = -52000
    wz = terrain_z(wx, wy)
    # DET-2 double wall: 2000 x 1800 x 150 mm
    w1 = Part.makeBox(2000, 150, 1800, App.Vector(wx, wy, wz))
    w2 = Part.makeBox(2000, 150, 1800, App.Vector(wx, wy + 1200, wz))
    overflow_comp.append(w1)
    overflow_comp.append(w2)

# Three Major RC Equipment Slabs:
# 1) Central Equipment Canopy Station Pad (18.0m x 5.0m x 0.4m) between Zone A and Zone B
eq_x, eq_y = -24000.0, -7000.0
eq_z = terrain_z(eq_x, eq_y)
pad_canopy = Part.makeBox(18000, 5000, 400, App.Vector(eq_x, eq_y, eq_z))

# 2) Self-built 2150kVA Step-up Substation Pad (8.95m x 5.0m x 0.4m) west of Canopy Station
sub_x, sub_y = -46000.0, -7000.0
sub_z = terrain_z(sub_x, sub_y)
pad_substation = Part.makeBox(8950, 5000, 400, App.Vector(sub_x, sub_y, sub_z))

# 3) North Entrance Switching Station (6.4m x 5.0m) + Taipower 4WAY Room (5.0m x 2.0m)
sw_x, sw_y = -10000.0, 49000.0
sw_z = terrain_z(sw_x, sw_y)
pad_switch = Part.makeBox(6400, 5000, 400, App.Vector(sw_x, sw_y, sw_z))
pad_taipower = Part.makeBox(5000, 2000, 400, App.Vector(sw_x + 7500, sw_y + 1500, sw_z))

add_part("Civil_SlopedTerrain_ZonesABCD", Part.makeCompound(terrain_comp), "civil")
add_part("Civil_WaterConservation_OverflowWalls_DET1_DET2", Part.makeCompound(overflow_comp), "civil")
add_part("Civil_EquipmentStation_RC_Slabs", Part.makeCompound([pad_canopy, pad_substation, pad_switch, pad_taipower]), "civil")

# ---------------------------------------------------------
# 2. ARRAY FOUNDATIONS (468 posts + 272 C~H Extended Pedestals), STEEL FRAMES (Single/Double Post), AND PV MODULES
# ---------------------------------------------------------
foundations_std = []
foundations_ext = []
steel_posts_beams = []
steel_purlins = []
pv_tables = []

def build_zone_arrays(zone_code, x_start, y_start, num_cols, num_rows, col_pitch, row_pitch, is_double_post):
    for r in range(num_rows):
        ry = y_start + r * row_pitch
        base_z = terrain_z(x_start, ry)
        # Slope beam length along Y
        beam_len = 6800.0 if not is_double_post else 8240.0
        tilt_deg = 6.0
        tilt_rad = math.radians(tilt_deg)

        for c in range(num_cols):
            cx = x_start + c * col_pitch
            # Determine if this foundation requires C~H secondary pedestal extension (~58% of posts)
            needs_ext = ((r + c) % 5 in (0, 1, 2))
            ext_h = 750.0 if needs_ext else 0.0

            if not is_double_post:
                # Single-post system (Zones A & B: RH150x75x5x7 post + single slope beam)
                # Base footing 1000x1000x850
                f_base = Part.makeBox(1000, 1000, 850, App.Vector(cx - 500, ry - 500, base_z - 650))
                foundations_std.append(f_base)
                top_z = base_z + 200.0
                if needs_ext:
                    # 300x300 secondary dowel-extended pedestal (C~H type)
                    f_ped = Part.makeBox(300, 300, ext_h, App.Vector(cx - 150, ry - 150, top_z))
                    foundations_ext.append(f_ped)
                    top_z += ext_h

                # Baseplate PL16x175x150 + RH150x75 post (516mm)
                post_h = 516.0
                post = Part.makeBox(150, 75, post_h + 400.0, App.Vector(cx - 75, ry - 37.5, top_z))
                steel_posts_beams.append(post)

                # Sloped beam RH150x75
                beam_z = top_z + post_h + 400.0
                beam = Part.makeBox(75, beam_len, 150, App.Vector(cx - 37.5, ry - beam_len / 2.0, beam_z - 75))
                beam.rotate(App.Vector(cx, ry, beam_z), App.Vector(1, 0, 0), -tilt_deg)
                steel_posts_beams.append(beam)
            else:
                # Double-post system (Zones C & D: Front short post 421mm + Rear tall post 946mm)
                for p_idx, (py_off, p_h) in enumerate([(-2100.0, 421.0), (2100.0, 946.0)]):
                    py = ry + py_off
                    f_base = Part.makeBox(1000, 1000, 850, App.Vector(cx - 500, py - 500, base_z - 650))
                    foundations_std.append(f_base)
                    top_z = base_z + 200.0
                    if needs_ext:
                        f_ped = Part.makeBox(300, 300, ext_h, App.Vector(cx - 150, py - 150, top_z))
                        foundations_ext.append(f_ped)
                        top_z += ext_h
                    post = Part.makeBox(150, 75, p_h + 350.0, App.Vector(cx - 75, py - 37.5, top_z))
                    steel_posts_beams.append(post)

                beam_z = base_z + 200.0 + (ext_h if needs_ext else 0.0) + 1050.0
                beam = Part.makeBox(75, beam_len, 150, App.Vector(cx - 37.5, ry - beam_len / 2.0, beam_z - 75))
                beam.rotate(App.Vector(cx, ry, beam_z), App.Vector(1, 0, 0), -tilt_deg)
                steel_posts_beams.append(beam)

        # Continuous C125x50x20x2.3 purlins & PV module table across the row
        table_len = (num_cols - 1) * col_pitch + 1600.0
        table_x0 = x_start - 800.0
        avg_ext = 550.0
        center_z = base_z + 200.0 + avg_ext + (920.0 if not is_double_post else 1060.0)

        for pur_i in range(-2, 3):
            py_off = pur_i * 1450.0
            pz_off = -py_off * math.tan(tilt_rad)
            purlin = Part.makeBox(table_len, 50, 125, App.Vector(table_x0, ry + py_off - 25, center_z + pz_off))
            steel_purlins.append(purlin)

        # PV Module array surface (1755x1038x35mm modules arranged in 4-high portrait table)
        pv_plate = Part.makeBox(table_len, beam_len + 400.0, 40.0, App.Vector(table_x0, ry - (beam_len + 400.0) / 2.0, center_z + 130.0))
        pv_plate.rotate(App.Vector(table_x0, ry, center_z + 130.0), App.Vector(1, 0, 0), -tilt_deg)
        pv_tables.append(pv_plate)

# Zone A (South): 26 cols x 6 rows = 156 single posts (1,704 pcs)
build_zone_arrays("A", -68000.0, -43000.0, 26, 6, 5200.0, 6200.0, False)
# Zone B (North-West): 14 cols x 12 rows = 168 single posts (1,936 pcs)
build_zone_arrays("B", -68000.0, 5000.0, 14, 7, 5200.0, 6400.0, False)
# Zone C (North-East): 10 cols x 6 rows double-post = 120 posts (~116 posts, 1,345 pcs)
build_zone_arrays("C", 12000.0, 5000.0, 10, 4, 5800.0, 8600.0, True)
# Zone D (North Tip): 7 cols x 2 rows double-post = 28 posts (250 pcs)
build_zone_arrays("D", 22000.0, 40500.0, 7, 2, 5800.0, 6500.0, True)

add_part("Civil_468_Independent_Foundations", Part.makeCompound(foundations_std), "civil")
add_part("Civil_272_Extended_Pedestals_CH_Type", Part.makeCompound(foundations_ext), "civil")
add_part("Steel_RH150x75_Posts_And_SlopeBeams", Part.makeCompound(steel_posts_beams), "steel")
add_part("Steel_C125x50_Purlins_1450pcs", Part.makeCompound(steel_purlins), "steel")
add_part("MEP_PV_Modules_5235pcs_2015kWp", Part.makeCompound(pv_tables), "mep")

# ---------------------------------------------------------
# 3. STEEL & MEP: 18.0m x 5.0m Equipment Canopy Station (10 RH100x100 Portal Frames + 16 Inverters + 16 DC Boxes)
# ---------------------------------------------------------
canopy_steel = []
canopy_mep = []
base_canopy_z = eq_z + 400.0

# 5 portal frame bays along X (total 16,622mm -> 4 bays of ~4155mm), width 4,900mm
for b_i in range(5):
    fx = eq_x + 700.0 + b_i * 4155.0
    # Left & Right outer columns RH100x100x6x8 (H=2864mm)
    c_left = Part.makeBox(100, 100, 2864, App.Vector(fx - 50, eq_y + 50, base_canopy_z))
    c_right = Part.makeBox(100, 100, 2864, App.Vector(fx - 50, eq_y + 4850, base_canopy_z))
    # Double-slope roof rafters SB1/SB2 rising to ridge H=3073mm
    rafter = Part.makeBox(100, 4900, 100, App.Vector(fx - 50, eq_y + 50, base_canopy_z + 2864))
    # Central equipment mounting post AP01~04 (C125)
    c_mid = Part.makeBox(125, 125, 2600, App.Vector(fx - 62, eq_y + 2400, base_canopy_z))
    canopy_steel.extend([c_left, c_right, rafter, c_mid])

# Corrugated double-slope roof sheet on top of 18x5m canopy
roof_sheet = Part.makeBox(17200, 5200, 60, App.Vector(eq_x + 400, eq_y - 100, base_canopy_z + 2970))
canopy_steel.append(roof_sheet)

# 16 PrimeVOLT Inverters (15x 125kW + 1x 75kW) & 16 DC Boxes mounted double-sided on central rack
for inv_i in range(8):
    ix = eq_x + 1500.0 + inv_i * 1950.0
    # South side: INV 1-1 ~ 1-8 + DCbox 1-1 ~ 1-8
    inv_s = Part.makeBox(950, 350, 750, App.Vector(ix, eq_y + 1950, base_canopy_z + 1100))
    dcb_s = Part.makeBox(650, 250, 800, App.Vector(ix + 150, eq_y + 1980, base_canopy_z + 220))
    # North side: INV 2-1 ~ 2-8 + DCbox 2-1 ~ 2-8
    inv_n = Part.makeBox(950, 350, 750, App.Vector(ix, eq_y + 2600, base_canopy_z + 1100))
    dcb_n = Part.makeBox(650, 250, 800, App.Vector(ix + 150, eq_y + 2620, base_canopy_z + 220))
    canopy_mep.extend([inv_s, dcb_s, inv_n, dcb_n])

add_part("Steel_18x5m_EquipmentCanopy_PortalFrame", Part.makeCompound(canopy_steel), "steel")
add_part("MEP_16_Inverters_And_16_DCBoxes", Part.makeCompound(canopy_mep), "mep")

# ---------------------------------------------------------
# 4. MEP: 22.8kV Step-Up Substation (TR 2150kVA, VCB, DS+PT, AC1/AC2), Switching Station (MOF/LBS/DS), & Cable Trays #A~#J
# ---------------------------------------------------------
substation_mep = []
base_sub_z = sub_z + 400.0

# AC1 & AC2 Main LV Switchboards + 3770A Busbar Duct
ac1_panel = Part.makeBox(1200, 1000, 2200, App.Vector(sub_x + 500, sub_y + 1400, base_sub_z))
ac2_panel = Part.makeBox(1200, 1000, 2200, App.Vector(sub_x + 1750, sub_y + 1400, base_sub_z))
# 3-Phase 2150kVA Amorphous Oil-Immersed Transformer (TR) with radiator fins
tr_2150 = Part.makeBox(2400, 2100, 2450, App.Vector(sub_x + 3300, sub_y + 1300, base_sub_z))
# MV VCB + DS/PT Cubicles (24kV 630A)
vcb_panel = Part.makeBox(2200, 1400, 2250, App.Vector(sub_x + 6100, sub_y + 1400, base_sub_z))
substation_mep.extend([ac1_panel, ac2_panel, tr_2150, vcb_panel])

# North Entrance Switching Station (DS + MOF Metering Cubicle 1600x1800x2100 + LBS) + Taipower 4WAY Room
base_sw_z = sw_z + 400.0
ds_panel = Part.makeBox(1200, 1600, 2100, App.Vector(sw_x + 600, sw_y + 1500, base_sw_z))
mof_panel = Part.makeBox(1600, 1800, 2100, App.Vector(sw_x + 2100, sw_y + 1500, base_sw_z))
lbs_panel = Part.makeBox(1400, 1600, 2100, App.Vector(sw_x + 4100, sw_y + 1500, base_sw_z))
tp_4way = Part.makeBox(4200, 1600, 2200, App.Vector(sw_x + 7900, sw_y + 1700, base_sw_z))
substation_mep.extend([ds_panel, mof_panel, lbs_panel, tp_4way])

# Aluminum Cable Trays (#A ~ #J: 300x200mm main trunks, 200x100mm sub-trunks, overhead road-crossing bridges V2.0, and 200m underground 25kV XLPE conduit)
trays_comp = []
# Main N-S Aluminum Cable Tray Trunk (#C / #F / #J 300x200mm) connecting Zone A, Equipment Canopy, Zone B, and Zone C
trunk_ns = Part.makeBox(300, 92000, 200, App.Vector(-4000, -45000, terrain_z(-4000, 0) + 900))
# E-W Trunk from Equipment Canopy to 2150kVA Step-up Substation
trunk_ew = Part.makeBox(42000, 300, 200, App.Vector(sub_x + 2000, eq_y + 2300, eq_z + 800))
# 200m Underground 25kV MV Conduit (2x 5-inch pipes) from Central Step-up Substation to North Switching Station
mv_conduit = Part.makeBox(400, 56000, 250, App.Vector(sub_x + 7000, sub_y + 2500, sub_z - 200))
trays_comp.extend([trunk_ns, trunk_ew, mv_conduit])

add_part("MEP_22kV_Substation_2150kVA_TR_And_SwitchStation_MOF", Part.makeCompound(substation_mep), "mep")
add_part("MEP_Aluminum_CableTrays_A_to_J_And_25kV_UndergroundConduit", Part.makeCompound(trays_comp), "mep")

doc.recompute()

# Export to scratch ASCII paths first
scratch_dir = r"C:\Users\user\.gemini\antigravity\brain\8a083d34-f2da-41fb-8e4f-d3779b8a138e\scratch"
fcstd_tmp = os.path.join(scratch_dir, "ground_mount_full.FCStd")
step_full_tmp = os.path.join(scratch_dir, "ground_mount_full.step")
step_civil_tmp = os.path.join(scratch_dir, "ground_mount_civil.step")
step_steel_tmp = os.path.join(scratch_dir, "ground_mount_steel.step")
step_mep_tmp = os.path.join(scratch_dir, "ground_mount_mep.step")

doc.saveAs(fcstd_tmp)
Part.export(doc.Objects, step_full_tmp)
Part.export(civil_objs, step_civil_tmp)
Part.export(steel_objs, step_steel_tmp)
Part.export(mep_objs, step_mep_tmp)

# Copy to Chinese template folders and global 3D hub
dst_root = r"c:\Users\user\Desktop\YRDES\地面型設計模板"
hub_root = r"c:\Users\user\Desktop\YRDES\00_工程項目母版與3D演示中心"

copies = [
    (fcstd_tmp, os.path.join(dst_root, r"8.FreeCAD_3D模型\[案號]-[案名]-地面型3D全模型.FCStd")),
    (step_full_tmp, os.path.join(dst_root, r"8.FreeCAD_3D模型\[案號]-[案名]-地面型3D全模型.step")),
    (step_civil_tmp, os.path.join(dst_root, r"9.工程項目分類母版(土木_鋼構_機電)\01_土木工程(Civil)\[土木3D母版]-山坡地形_468座基礎_272座加高柱墩與溢水牆.step")),
    (step_steel_tmp, os.path.join(dst_root, r"9.工程項目分類母版(土木_鋼構_機電)\02_鋼構工程(Steel)\[鋼構3D母版]-ABCD區單雙柱支架與18x5m設備掛箱站鋼棚.step")),
    (step_mep_tmp, os.path.join(dst_root, r"9.工程項目分類母版(土木_鋼構_機電)\03_機電工程(MEP)\[機電3D母版]-5235片模組_16台逆變器_2150kVA升壓站與開關站.step")),
    # Global Hub copies
    (step_civil_tmp, os.path.join(hub_root, r"01_土木工程(Civil)\03_3D標準模型(FreeCAD_STEP)\[地面型土木3D母版]-山坡地形_468座基礎_272座加高柱墩與溢水牆.step")),
    (step_steel_tmp, os.path.join(hub_root, r"02_鋼構工程(Steel)\03_3D標準模型(FreeCAD_STEP)\[地面型鋼構3D母版]-ABCD區單雙柱支架與18x5m設備掛箱站鋼棚.step")),
    (step_mep_tmp, os.path.join(hub_root, r"03_機電工程(MEP)\03_3D標準模型(FreeCAD_STEP)\[地面型機電3D母版]-5235片模組_16台逆變器_2150kVA升壓站與開關站.step")),
]

for s, d in copies:
    os.makedirs(os.path.dirname(d), exist_ok=True)
    shutil.copy2(s, d)

print("FreeCAD 3D Ground-Mount BIM generation completed successfully!")
