# -*- coding: utf-8 -*-
"""
Blender 5.3 1:1 Engineering BIM Builder
Project: 澎湖縣後寮國民小學 - 停車場地面型太陽光電系統工程 (33.00 kWp / 60 pcs GTEC-550G9B6C)
Source: 後寮國小地面型-簽證圖0903.pdf (Pages 1 ~ 7)
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

# Clear scene completely
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ==============================================================================
# 1. PBR Materials
# ==============================================================================
def make_mat(name, color_rgb, metallic=0.0, roughness=0.5, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (color_rgb[0], color_rgb[1], color_rgb[2], 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if alpha < 1.0 and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
            if hasattr(mat, "blend_method"):
                mat.blend_method = 'BLEND'
    return mat

mat_steel_sn400 = make_mat("Mat_SN400B_HDG", (0.24, 0.34, 0.48), metallic=0.68, roughness=0.34)
mat_purlin_k35 = make_mat("Mat_K35_Purlin", (0.64, 0.69, 0.75), metallic=0.72, roughness=0.30)
mat_plate = make_mat("Mat_JointPlate_SN400B", (0.16, 0.22, 0.30), metallic=0.65, roughness=0.38)
mat_bolt = make_mat("Mat_HexBolt_M12_M16", (0.84, 0.70, 0.24), metallic=0.85, roughness=0.25)
mat_grout = make_mat("Mat_NonShrinkGrout_50mm", (0.52, 0.54, 0.56), metallic=0.05, roughness=0.82)
mat_rc_footing = make_mat("Mat_RC_Footing_1000x1000", (0.62, 0.65, 0.68), metallic=0.04, roughness=0.86, alpha=0.78)
mat_pc_blinding = make_mat("Mat_PC_Blinding_100mm", (0.45, 0.47, 0.49), metallic=0.02, roughness=0.92)
mat_rebar = make_mat("Mat_Rebar_SD280_No4", (0.58, 0.26, 0.14), metallic=0.62, roughness=0.45)
mat_pv_frame = make_mat("Mat_PV_AluFrame", (0.82, 0.85, 0.89), metallic=0.78, roughness=0.26)
mat_pv_cell = make_mat("Mat_PV_Cell_GTEC550", (0.03, 0.07, 0.19), metallic=0.55, roughness=0.18)
mat_asphalt = make_mat("Mat_ParkingAsphalt", (0.20, 0.22, 0.25), metallic=0.02, roughness=0.90)
mat_lawn = make_mat("Mat_CampusLawn", (0.22, 0.44, 0.24), metallic=0.0, roughness=0.94)
mat_pc_wall = make_mat("Mat_PC_BoundaryWall", (0.78, 0.79, 0.76), metallic=0.02, roughness=0.85)
mat_white_line = make_mat("Mat_ParkingWhiteLine", (0.96, 0.97, 0.98), metallic=0.0, roughness=0.60)
mat_yellow_stop = make_mat("Mat_WheelStopYellow", (0.92, 0.68, 0.10), metallic=0.1, roughness=0.55)
mat_inv_body = make_mat("Mat_Inverter_30kW", (0.90, 0.92, 0.95), metallic=0.35, roughness=0.35)
mat_tray = make_mat("Mat_CableTray_HDG", (0.52, 0.58, 0.64), metallic=0.65, roughness=0.35)

# ==============================================================================
# 2. Geometry Builders (bmesh -> single clean mesh per logical object/group)
# ==============================================================================
def add_box_to_bm(bm, size_xyz, matrix):
    sx, sy, sz = size_xyz
    verts = [
        Vector((-sx/2, -sy/2, -sz/2)),
        Vector(( sx/2, -sy/2, -sz/2)),
        Vector(( sx/2,  sy/2, -sz/2)),
        Vector((-sx/2,  sy/2, -sz/2)),
        Vector((-sx/2, -sy/2,  sz/2)),
        Vector(( sx/2, -sy/2,  sz/2)),
        Vector(( sx/2,  sy/2,  sz/2)),
        Vector((-sx/2,  sy/2,  sz/2)),
    ]
    bverts = [bm.verts.new(matrix @ v) for v in verts]
    faces = [
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (2, 3, 7, 6),
        (1, 2, 6, 5),
        (3, 0, 4, 7),
    ]
    for f in faces:
        bm.faces.new([bverts[i] for i in f])

def create_box_obj(name, size_xyz, loc, rot_euler=(0, 0, 0), mat=None):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    add_box_to_bm(bm, size_xyz, Matrix.Identity(4))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot_euler, 'XYZ')
    if mat:
        obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    return obj

def create_hbeam_obj(name, length, H, B, tw, tf, loc, rot_euler, mat, axis='Z'):
    """True H-beam (RH200x100x5.5x8) extruded along 'Z' (column) or 'X' (rafter)"""
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    if axis == 'Z':
        # Web in XZ, flanges at +-H/2 along X, width B along Y, length along Z
        add_box_to_bm(bm, (H - 2*tf, tw, length), Matrix.Identity(4))
        add_box_to_bm(bm, (tf, B, length), Matrix.Translation((+(H - tf)/2, 0, 0)))
        add_box_to_bm(bm, (tf, B, length), Matrix.Translation((-(H - tf)/2, 0, 0)))
    else:
        # Extruded along X (rafter): depth H along Z, flange width B along Y
        add_box_to_bm(bm, (length, tw, H - 2*tf), Matrix.Identity(4))
        add_box_to_bm(bm, (length, B, tf), Matrix.Translation((0, 0, +(H - tf)/2)))
        add_box_to_bm(bm, (length, B, tf), Matrix.Translation((0, 0, -(H - tf)/2)))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot_euler, 'XYZ')
    if mat:
        obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    return obj

def create_c_purlin_obj(name, length_y, H=0.150, B=0.050, lip=0.020, t=0.0032, loc=(0,0,0), rot_euler=(0,0,0), mat=None):
    """True C150x50x20x3.2 cold-formed channel running along Y"""
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    # Web (vertical Z=H), top & bottom flanges (+X), lips
    add_box_to_bm(bm, (t, length_y, H), Matrix.Translation((-B/2 + t/2, 0, 0)))
    add_box_to_bm(bm, (B, length_y, t), Matrix.Translation((0, 0, +H/2 - t/2)))
    add_box_to_bm(bm, (B, length_y, t), Matrix.Translation((0, 0, -H/2 + t/2)))
    add_box_to_bm(bm, (t, length_y, lip), Matrix.Translation((+B/2 - t/2, 0, +H/2 - lip/2)))
    add_box_to_bm(bm, (t, length_y, lip), Matrix.Translation((+B/2 - t/2, 0, -H/2 + lip/2)))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot_euler, 'XYZ')
    if mat:
        obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    return obj

# ==============================================================================
# 3. Exact Engineering Coordinates from 後寮國小地面型-簽證圖0903.pdf
# ==============================================================================
TILT_DEG = 6.0
TILT_RAD = math.radians(TILT_DEG)  # +Y rotation -> West (-X) high, East (+X) low!
TAN6 = math.tan(TILT_RAD)
COS6 = math.cos(TILT_RAD)
SIN6 = math.sin(TILT_RAD)

# Carport A: LINE I ~ L (3 bays x 5.025m = 15.075m), Axis 6 ~ 7 (span = 3.600m, SB1 = 4.215m)
Y_LINES_A = [
    ("I", +18.600),
    ("J", +13.575),
    ("K", +8.550),
    ("L", +3.525),
]
X6_WEST, X7_EAST = -2.300, +1.300  # 3.600 m span
X_MID_A = (X6_WEST + X7_EAST) / 2.0  # -0.500 m
SB1_LEN = 4.215

# Carport B: LINE M ~ Q (4 bays x 5.025m = 20.100m), Axis 8 ~ 9 (span = 4.000m, SB2 = 4.363m)
Y_LINES_B = [
    ("M", +1.600),
    ("N", -3.425),
    ("O", -8.450),
    ("P", -13.475),
    ("Q", -18.500),
]
X8_WEST, X9_EAST = -1.200, +2.800  # 4.000 m span
X_MID_B = (X8_WEST + X9_EAST) / 2.0  # +0.800 m
SB2_LEN = 4.363

# West Column Rafter Centerline Height (matches +3952mm / +4000mm top-of-PV on Page 5)
Z_RAFTER_WEST = 3.800  # West column top ~3.70m, rafter top ~3.90m, PV top at West overhang = +4.00m

# Batched detail meshes (Rebar cages, Anchor bolts, Top bolts, Purlin lock clips, PV clamps)
bm_rebar = bmesh.new()
bm_bolts = bmesh.new()
bm_plates = bmesh.new()
bm_grout = bmesh.new()
bm_footings = bmesh.new()
bm_pc = bmesh.new()

def build_footing_and_base(cx, cy):
    # 1. PC blinding 100mm (-0.70 ~ -0.60m) [Page 5]
    add_box_to_bm(bm_pc, (1.12, 1.12, 0.10), Matrix.Translation((cx, cy, -0.65)))
    # 2. RC Isolated Footing 1000 x 1000 x 600mm (-0.60 ~ 0.00m) [Page 5 & 7]
    add_box_to_bm(bm_footings, (1.00, 1.00, 0.60), Matrix.Translation((cx, cy, -0.30)))
    # 3. #4@15 Double-layer Rebar Grid (900 x 900mm, 7x7 bars top & bottom) [Page 7]
    for z_layer in (-0.52, -0.08):
        for i in range(7):
            off = -0.45 + i * 0.15
            add_box_to_bm(bm_rebar, (0.90, 0.013, 0.013), Matrix.Translation((cx, cy + off, z_layer)))
            add_box_to_bm(bm_rebar, (0.013, 0.90, 0.013), Matrix.Translation((cx + off, cy, z_layer)))
    # 4. 50mm Non-shrink grout (+0.00 ~ +0.05m) [Page 5 & 7]
    add_box_to_bm(bm_grout, (0.28, 0.28, 0.05), Matrix.Translation((cx, cy, 0.025)))
    # 5. PL15*260*260 Base Plate (+0.05 ~ +0.065m, hole pitch 200x200) [Page 6]
    add_box_to_bm(bm_plates, (0.26, 0.26, 0.015), Matrix.Translation((cx, cy, 0.0575)))
    # 6. 4-M16x140L Chemical Anchor Bolts (200x200 spacing, embedded -0.14m to +0.095m) [Page 6 & 7]
    for dx in (-0.10, +0.10):
        for dy in (-0.10, +0.10):
            add_box_to_bm(bm_bolts, (0.018, 0.018, 0.235), Matrix.Translation((cx + dx, cy + dy, -0.022)))
            add_box_to_bm(bm_bolts, (0.032, 0.032, 0.016), Matrix.Translation((cx + dx, cy + dy, 0.075)))

def build_carport_zone(zone_id, y_lines, x_west, x_east, sb_len, pv_cols_count):
    span_x = x_east - x_west
    x_mid = (x_west + x_east) / 2.0
    z_rafter_east = Z_RAFTER_WEST - span_x * TAN6
    z_rafter_mid = (Z_RAFTER_WEST + z_rafter_east) / 2.0

    # Build bents (columns + rafters + PL8*300*200 top end plates + 6-M12 bolts)
    for line_lbl, cy in y_lines:
        build_footing_and_base(x_west, cy)
        build_footing_and_base(x_east, cy)

        # West High Column (SC1 / SC11): from +0.065m base plate to rafter bottom
        z_top_w = Z_RAFTER_WEST - 0.105
        len_w = z_top_w - 0.065
        col_w_code = "SC1" if zone_id == "A" else "SC11"
        create_hbeam_obj(
            f"STR_HL_{col_w_code}_{line_lbl}",
            len_w, 0.200, 0.100, 0.0055, 0.008,
            (x_west, cy, 0.065 + len_w / 2.0),
            (0, 0, 0),
            mat_steel_sn400,
            axis='Z'
        )

        # East Low Column (SC2 / SC12)
        z_top_e = z_rafter_east - 0.105
        len_e = z_top_e - 0.065
        col_e_code = "SC2" if zone_id == "A" else "SC12"
        create_hbeam_obj(
            f"STR_HL_{col_e_code}_{line_lbl}",
            len_e, 0.200, 0.100, 0.0055, 0.008,
            (x_east, cy, 0.065 + len_e / 2.0),
            (0, 0, 0),
            mat_steel_sn400,
            axis='Z'
        )

        # PL8*300*200 Sloped Column Top Plate + 6-M12 Bolts [Page 6]
        slope_mat_rot = Euler((0, +TILT_RAD, 0), 'XYZ').to_matrix().to_4x4()
        for (cx_col, cz_col) in ((x_west, z_top_w), (x_east, z_top_e)):
            m_plate = Matrix.Translation((cx_col, cy, cz_col)) @ slope_mat_rot
            add_box_to_bm(bm_plates, (0.300, 0.200, 0.008), m_plate)
            for bx in (-0.125, 0.0, +0.125):
                for by in (-0.075, +0.075):
                    m_b = Matrix.Translation((cx_col, cy, cz_col)) @ slope_mat_rot @ Matrix.Translation((bx, by, 0.012))
                    add_box_to_bm(bm_bolts, (0.020, 0.020, 0.036), m_b)

        # Sloped Rafter SB1 (4215mm) / SB2 (4363mm) RH200x100x5.5x8 at +6 deg around Y
        sb_code = "SB1" if zone_id == "A" else "SB2"
        create_hbeam_obj(
            f"STR_HL_{sb_code}_{line_lbl}",
            sb_len, 0.200, 0.100, 0.0055, 0.008,
            (x_mid, cy, z_rafter_mid),
            (0, +TILT_RAD, 0),
            mat_steel_sn400,
            axis='X'
        )

    # 6 Rows of Continuous C150x50x20x3.2 Purlins (B-15-2-C01 ~ C08) [Pages 3, 4, 6]
    y_north = y_lines[0][1] + 0.42
    y_south = y_lines[-1][1] - 0.42
    purlin_len_y = y_north - y_south
    y_center = (y_north + y_south) / 2.0

    # Normal offset from rafter centerline to purlin centerline: 0.100 (half SB) + 0.075 (half C150) = 0.175 m
    n_vec = Vector((SIN6, 0.0, COS6))
    t_vec = Vector((COS6, 0.0, -SIN6))  # Downslope (+X, -Z)

    u_offsets = [-1.92, -1.14, -0.36, +0.36, +1.14, +1.92]
    for p_idx, u in enumerate(u_offsets):
        base_pt = Vector((x_mid, y_center, z_rafter_mid)) + u * t_vec + 0.178 * n_vec
        c_code = "C04_C06" if abs(u) < 0.5 else "C01_C08"
        create_c_purlin_obj(
            f"STR_HL_PP_{c_code}_{zone_id}{p_idx+1}",
            purlin_len_y,
            0.150, 0.050, 0.020, 0.0032,
            tuple(base_pt),
            (0, +TILT_RAD, 0),
            mat_purlin_k35
        )
        # Purlin bottom locking cleats & M14/M12 fish bolts at each rafter intersection [Page 6]
        for _, cy in y_lines:
            clip_pt = Vector((x_mid, cy, z_rafter_mid)) + u * t_vec + 0.115 * n_vec
            m_clip = Matrix.Translation(clip_pt) @ Euler((0, +TILT_RAD, 0), 'XYZ').to_matrix().to_4x4()
            add_box_to_bm(bm_plates, (0.090, 0.080, 0.055), m_clip)
            add_box_to_bm(bm_bolts, (0.022, 0.022, 0.045), m_clip @ Matrix.Translation((0.025, 0, -0.015)))

    # PV Modules: GTEC-550G9B6C (2.278m across slope x 1.134m along Y, 550Wp)
    # 2 rows across slope (Upper West u = -1.155m, Lower East u = +1.155m) x pv_cols_count along Y
    pv_pitch_y = 1.156
    total_pv_span_y = (pv_cols_count - 1) * pv_pitch_y
    y_start_pv = y_center + total_pv_span_y / 2.0

    for c_i in range(pv_cols_count):
        py = y_start_pv - c_i * pv_pitch_y
        for r_i, u_mod in enumerate((-1.152, +1.152)):
            # Module sits flush on top of C150 purlin: 0.178 + 0.075 (half purlin) + 0.020 = 0.273 m along normal
            mod_center = Vector((x_mid, py, z_rafter_mid)) + u_mod * t_vec + 0.273 * n_vec

            # Aluminum Frame + Silicon Cell Face (2-material single mesh per module for crisp visuals & click info)
            mod_name = f"PV_Mod_HL_{zone_id}_{c_i+1:02d}_{r_i+1}"
            mesh = bpy.data.meshes.new(mod_name + "_mesh")
            bm_m = bmesh.new()
            add_box_to_bm(bm_m, (2.278, 1.134, 0.035), Matrix.Identity(4))
            for f in bm_m.faces:
                f.material_index = 0
            n_faces_before = len(bm_m.faces)
            add_box_to_bm(bm_m, (2.218, 1.074, 0.008), Matrix.Translation((0, 0, 0.018)))
            bm_m.faces.ensure_lookup_table()
            for fi in range(n_faces_before, len(bm_m.faces)):
                bm_m.faces[fi].material_index = 1
            bm_m.normal_update()
            bm_m.to_mesh(mesh)
            bm_m.free()

            mod_obj = bpy.data.objects.new(mod_name, mesh)
            mod_obj.location = tuple(mod_center)
            mod_obj.rotation_euler = Euler((0, +TILT_RAD, 0), 'XYZ')
            mod_obj.data.materials.append(mat_pv_frame)
            mod_obj.data.materials.append(mat_pv_cell)
            scene.collection.objects.link(mod_obj)

# Build Carport A (26 pcs = 13 x 2) and Carport B (34 pcs = 17 x 2) -> Total = 60 pcs (33.00 kWp)
build_carport_zone("A", Y_LINES_A, X6_WEST, X7_EAST, SB1_LEN, 13)
build_carport_zone("B", Y_LINES_B, X8_WEST, X9_EAST, SB2_LEN, 17)

# Finalize batched structural/foundation detail objects with exact BIM layer prefixes
def emit_bm_obj(bm, name, mat):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if mat:
        obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    return obj

emit_bm_obj(bm_pc, "ENV_HL_PC_Blinding_100mm", mat_pc_blinding)
emit_bm_obj(bm_footings, "ENV_HL_RC_Footings_1000x1000x600", mat_rc_footing)
emit_bm_obj(bm_rebar, "STR_HL_Rebar_No4_at_15", mat_rebar)
emit_bm_obj(bm_grout, "JOINT_HL_BaseGrout_50mm", mat_grout)
emit_bm_obj(bm_plates, "JOINT_HL_Plates_PL15_PL8", mat_plate)
emit_bm_obj(bm_bolts, "JOINT_HL_Bolts_M16_M12", mat_bolt)

# ==============================================================================
# 4. MEP Equipment (30kW Inverter, DC/AC Switchboard & Cable Tray)
# ==============================================================================
create_box_obj("MEP_HL_Inverter_30kW", (0.28, 0.68, 0.82), (X8_WEST - 0.22, Y_LINES_B[0][1], 1.65), (0, 0, 0), mat_inv_body)
create_box_obj("MEP_HL_DC_AC_Box", (0.24, 0.52, 0.65), (X6_WEST - 0.22, Y_LINES_A[-1][1], 1.60), (0, 0, 0), mat_inv_body)
create_box_obj("MEP_HL_CableTray_A", (0.12, 15.2, 0.10), (X6_WEST + 0.16, 11.06, 3.48), (0, 0, 0), mat_tray)
create_box_obj("MEP_HL_CableTray_B", (0.12, 20.2, 0.10), (X8_WEST + 0.16, -8.45, 3.48), (0, 0, 0), mat_tray)

# ==============================================================================
# 5. Campus Parking Lot, Stepped P.C. Wall, Parking Bays & Wheel Stops (ENV_)
# ==============================================================================
# Asphalt parking lot & driveway (+X side)
create_box_obj("ENV_ParkingAsphalt", (20.0, 48.0, 0.08), (4.8, 0.0, -0.04), (0, 0, 0), mat_asphalt)
# Campus West green lawn (-X side)
create_box_obj("ENV_CampusLawn", (16.0, 48.0, 0.08), (-13.2, 0.0, -0.04), (0, 0, 0), mat_lawn)

# Stepped P.C. Boundary Wall along West edge (matching P.C. lines on Pages 1 & 2)
bm_wall = bmesh.new()
wall_pts = [
    (-5.2, +21.5),
    (-4.2, +21.5),
    (-4.2, +3.0),
    (-3.0, +2.0),
    (-3.0, -20.5),
    (-5.5, -22.0),
]
for i in range(len(wall_pts) - 1):
    x1, y1 = wall_pts[i]
    x2, y2 = wall_pts[i + 1]
    dx, dy = x2 - x1, y2 - y1
    seg_len = math.hypot(dx, dy)
    ang = math.atan2(dy, dx)
    mx = (x1 + x2) / 2.0
    my = (y1 + y2) / 2.0
    m_w = Matrix.Translation((mx, my, 0.55)) @ Euler((0, 0, ang), 'XYZ').to_matrix().to_4x4()
    add_box_to_bm(bm_wall, (seg_len, 0.22, 1.10), m_w)
emit_bm_obj(bm_wall, "ENV_PC_BoundaryWall", mat_pc_wall)

# White Parking Stall Lines & Yellow Wheel Stops under Carport A (6 stalls) & Carport B (8 stalls)
bm_lines = bmesh.new()
bm_stops = bmesh.new()
for s_i in range(7):
    sy = 18.6 - s_i * 2.5125
    add_box_to_bm(bm_lines, (4.8, 0.10, 0.015), Matrix.Translation((-0.2, sy, 0.008)))
    if s_i < 6:
        add_box_to_bm(bm_stops, (0.16, 1.60, 0.11), Matrix.Translation((-1.85, sy - 1.256, 0.055)))

for s_i in range(9):
    sy = 1.60 - s_i * 2.5125
    add_box_to_bm(bm_lines, (5.0, 0.10, 0.015), Matrix.Translation((+1.1, sy, 0.008)))
    if s_i < 8:
        add_box_to_bm(bm_stops, (0.16, 1.60, 0.11), Matrix.Translation((-0.65, sy - 1.256, 0.055)))

emit_bm_obj(bm_lines, "ENV_ParkingBayLines", mat_white_line)
emit_bm_obj(bm_stops, "ENV_ParkingWheelStops", mat_yellow_stop)

# ==============================================================================
# 6. Mathematical Verification Assertions before Export
# ==============================================================================
pv_objs = [o for o in scene.collection.objects if o.name.startswith("PV_Mod_HL_")]
assert len(pv_objs) == 60, f"Expected exactly 60 PV modules, got {len(pv_objs)}"

# Verify West edge of a PV module is HIGHER (+Z in Blender) than East edge (6 deg Eastward slope)
sample_mod = pv_objs[0]
bpy.context.view_layer.update()
w_west = sample_mod.matrix_world @ Vector((-1.0, 0, 0))
w_east = sample_mod.matrix_world @ Vector((+1.0, 0, 0))
print(f"[Verify] PV Module West Z = {w_west.z:.4f}m > East Z = {w_east.z:.4f}m (diff = {w_west.z - w_east.z:.4f}m, expect {2.0*SIN6:.4f}m)")
assert w_west.z > w_east.z and abs((w_west.z - w_east.z) - 2.0 * SIN6) < 1e-4, "Slope direction mismatch!"

# ==============================================================================
# 7. Save .blend & Export Draco-free clean .glb (instant load in Three.js)
# ==============================================================================
root_dir = r"c:\Users\user\Desktop\YRPM"
blend_dir = os.path.join(root_dir, "blender_models")
public_models_dir = os.path.join(root_dir, "frontend", "public", "models")
os.makedirs(blend_dir, exist_ok=True)
os.makedirs(public_models_dir, exist_ok=True)

blend_path = os.path.join(blend_dir, "Houliao_GroundCarport.blend")
glb_path = os.path.join(public_models_dir, "houliao_ground_carport.glb")

bpy.ops.wm.save_as_mainfile(filepath=blend_path)
bpy.ops.export_scene.gltf(
    filepath=glb_path,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
)
print(f"[Success] Saved {blend_path} and exported {glb_path} ({os.path.getsize(glb_path)} bytes)")
