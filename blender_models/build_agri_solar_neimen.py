"""
Blender 5.3 1:1 BIM Builder — 高雄市內門區永吉段 597、598 地號 農電共生農棚
Source: 260132.V01.結構簽證.pdf (Pages 1-15, exact match to Page 2 A1-1 & Pages 12-14 Elevations)
  - 土地面積: 8,247.68 m2
  - 總建築面積: 4,896 m2 (A區 1,152 + B區 1,584 + C區 2,160 m2), 建蔽率 59.36% < 60%
  - 屋頂型式: 三棟皆為 2 座大山牆 (W 型雙屋脊, 簷高 5.0m / 屋脊總高 6.2m)
      A區 48x24m: 2 座 12m 大山形 (4 條 6.0m 半坡, 11.3 deg)
      B區 24x66m: 2 座 12m 大山形 (4 條 6.0m 半坡, 11.3 deg)
      C區 60x36m: 2 座 18m 大山形 (4 條 9.0m 半坡, 7.6 deg)
  - 太陽光電模組 (晶科 66HL4M-BDV 620W, 2,382 x 1,134 x 30 mm) — 1:1 對齊第 2 頁 A1-1 全區平面圖:
      長邊 2.382m 沿屋脊方向, 短邊 1.134m 沿屋坡方向, 帶狀留白透光分群:
      A區: 沿長向 5 群 [2,2,3,2,2] (11列) x 4 坡面 [2,3,3,2] (10排) = 110 片
      B區: 沿長向 8 群 [2]*8 (16列)       x 4 坡面 [3,5,5,3] (16排) = 256 片
      C區: 沿長向 7 群 [2]*7 (14列)       x 4 坡面 [5,6,6,5] (22排) = 308 片
      A1-1 平面圖實繪總計: 674 片 (遮蔽率 37.2% <= 40%, 表列核定容量 700片 / 434.00 kWp)
  - 主結構: C1/G1/B1 RH200x100x5.5x8 (SN400B), 182 支主柱 (6m x 6m 柱網) + 山牆抗風柱
  - 次結構: PN 屋面檁條 / GT 四道牆面胴緣 C150x50x20x3.2@900 (A36) + 外牆斜撐
  - 柱腳接合: PL15x250x250 + 6-M16x300L (A325) + 50mm 無收縮水泥砂漿 + RC 獨立基腳
"""

import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

OUT_BLEND = r"c:\Users\user\Desktop\YRPM\blender_models\AgriSolar_Neimen_434kWp.blend"
OUT_GLB = r"c:\Users\user\Desktop\YRPM\frontend\public\models\agri_solar_neimen_434kwp.glb"

# ============================================================
# Exact Engineering Constants (meters)
# ============================================================
COL_GRID = 6.0         # 6,000 mm column grid (AX/AY, BX/BY, CX/CY)
EAVE_Z = 5.0           # Eave / valley height GL+5000 mm
RIDGE_Z = 6.2          # Ridge height GL+6200 mm
RISE_Z = RIDGE_Z - EAVE_Z  # 1.2 m

MOD_L = 2.382          # Jinko 620W long edge (parallel to ridge)
MOD_W = 1.134          # Jinko 620W short edge (along roof slope)
MOD_T = 0.032          # Module thickness
MOD_GAP_L = 0.030      # Gap between adjacent modules along ridge
MOD_GAP_W = 0.030      # Gap between adjacent modules along slope

SITE_ROT_Z = math.radians(24.0)  # A1-1 parcel orientation (~24 deg CCW from North)
SITE_SHIFT_U = -6.0    # Recenter A+B+C complex around world origin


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


def add_box(bm, mat_xform, sx, sy, sz):
    scale_m = Matrix.Diagonal((sx, sy, sz, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat_xform @ scale_m)


def add_beam_between(bm, p0: Vector, p1: Vector, width: float, height: float, up_hint=Vector((0, 0, 1))):
    vec = p1 - p0
    length = vec.length
    if length < 1e-5:
        return
    z_axis = vec.normalized()
    if abs(z_axis.dot(up_hint)) > 0.98:
        up_hint = Vector((1, 0, 0))
    x_axis = up_hint.cross(z_axis).normalized()
    y_axis = z_axis.cross(x_axis).normalized()
    rot = Matrix((
        (x_axis.x, y_axis.x, z_axis.x, 0.0),
        (x_axis.y, y_axis.y, z_axis.y, 0.0),
        (x_axis.z, y_axis.z, z_axis.z, 0.0),
        (0.0, 0.0, 0.0, 1.0),
    ))
    mid = (p0 + p1) * 0.5
    add_box(bm, Matrix.Translation(mid) @ rot, width, height, length)


def add_h_column(bm, base_pt: Vector, height: float, rot_z: float, h=0.20, b=0.10, tw=0.012, tf=0.014):
    rot = Matrix.Rotation(rot_z, 4, 'Z')
    center = base_pt + Vector((0, 0, height * 0.5))
    xform = Matrix.Translation(center) @ rot
    add_box(bm, xform, h - 2 * tf, tw, height)
    for sign in (-1.0, 1.0):
        offset = rot @ Vector((sign * (h * 0.5 - tf * 0.5), 0, 0))
        add_box(bm, Matrix.Translation(center + offset) @ rot, tf, b, height)


def create_mesh_obj(name, bm, mat, collection):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    collection.objects.link(obj)
    return obj


def site_to_world(u, v, z=0.0):
    c = math.cos(SITE_ROT_Z)
    s = math.sin(SITE_ROT_Z)
    uu = u + SITE_SHIFT_U
    return Vector((uu * c - v * s, uu * s + v * c, z))


def site_rot_matrix(extra_z=0.0):
    return Matrix.Rotation(SITE_ROT_Z + extra_z, 4, 'Z')


def roof_z_double_gable(sd: float, total_span: float) -> float:
    """
    2-gable W-roof profile across total_span (4 half-slopes):
      sd = 0                 -> EAVE_Z (5.0m)
      sd = total_span * 0.25 -> RIDGE_Z (6.2m)
      sd = total_span * 0.50 -> EAVE_Z (5.0m, central valley)
      sd = total_span * 0.75 -> RIDGE_Z (6.2m)
      sd = total_span        -> EAVE_Z (5.0m)
    """
    half_gable = total_span * 0.25
    local = sd % (2.0 * half_gable)
    if sd >= total_span - 1e-6:
        return EAVE_Z
    if local <= half_gable:
        return EAVE_Z + (local / half_gable) * RISE_Z
    else:
        return RIDGE_Z - ((local - half_gable) / half_gable) * RISE_Z


def build_greenhouse_zone(
    zone_name: str,
    u0: float,
    v0: float,
    n_bays_long: int,      # Number of 6m bays along ridge direction
    n_bays_span: int,      # Number of 6m bays across gable width (4 for 24m, 6 for 36m)
    bays_along_u: bool,    # True for A & C (ridge runs along u); False for B (ridge runs along v)
    long_group_counts: list,   # e.g. [2,2,3,2,2] for A, [2]*8 for B, [2]*7 for C
    slope_band_counts: list,   # 4 half-slope row counts from sd=0 to sd=total_span, e.g. [2,3,3,2]
    bms: dict,
    pv_bm: bmesh.types.BMesh,
):
    long_len = n_bays_long * COL_GRID
    span_len = n_bays_span * COL_GRID
    half_gable = span_len * 0.25  # 6.0m for A/B (24m), 9.0m for C (36m)
    slope_len = math.hypot(half_gable, RISE_Z)

    def local_pt(ld: float, sd: float, z: float) -> Vector:
        if bays_along_u:
            return site_to_world(u0 + ld, v0 + sd, z)
        else:
            return site_to_world(u0 + sd, v0 + ld, z)

    col_rot_z = SITE_ROT_Z if bays_along_u else (SITE_ROT_Z + math.pi * 0.5)

    # 1. Main Columns C1 (6m x 6m grid), RC Footings, Base Plates PL15 + 6-M16 Bolts
    col_count = 0
    for il in range(n_bays_long + 1):
        ld = il * COL_GRID
        for ispan in range(n_bays_span + 1):
            sd = ispan * COL_GRID
            p_base = local_pt(ld, sd, 0.0)
            col_top_z = roof_z_double_gable(sd, span_len)
            col_count += 1

            rot_m = Matrix.Rotation(col_rot_z, 4, 'Z')
            add_box(bms["footings"], Matrix.Translation(p_base + Vector((0, 0, -0.25))) @ rot_m, 0.90, 0.90, 0.50)
            add_box(bms["footings"], Matrix.Translation(p_base + Vector((0, 0, 0.025))) @ rot_m, 0.36, 0.36, 0.05)

            add_box(bms["joints"], Matrix.Translation(p_base + Vector((0, 0, 0.06))) @ rot_m, 0.28, 0.28, 0.022)
            for bx in (-0.10, 0.0, 0.10):
                for by in (-0.10, 0.10):
                    bolt_pos = p_base + (rot_m @ Vector((bx, by, 0.085)))
                    add_box(bms["joints"], Matrix.Translation(bolt_pos) @ rot_m, 0.024, 0.024, 0.04)
            add_box(bms["joints"], Matrix.Translation(p_base + Vector((0, 0, col_top_z - 0.04))) @ rot_m, 0.28, 0.24, 0.03)

            add_h_column(bms["columns"], p_base + Vector((0, 0, 0.06)), col_top_z - 0.06, col_rot_z)

    # End-wall intermediate wind posts at 3.0m mid-bays
    for il in (0, n_bays_long):
        ld = il * COL_GRID
        for ispan in range(n_bays_span):
            sd_mid = (ispan + 0.5) * COL_GRID
            p_base = local_pt(ld, sd_mid, 0.0)
            top_z = roof_z_double_gable(sd_mid, span_len)
            rot_m = Matrix.Rotation(col_rot_z, 4, 'Z')
            add_box(bms["footings"], Matrix.Translation(p_base + Vector((0, 0, -0.18))) @ rot_m, 0.55, 0.55, 0.36)
            add_h_column(bms["columns"], p_base, top_z - 0.06, col_rot_z, h=0.15, b=0.08, tw=0.01, tf=0.012)

    # 2. G1 Double-Gable Rafters (W-roof: 2 big gables across span_len) & B1 Longitudinal Beams
    for il in range(n_bays_long + 1):
        ld = il * COL_GRID
        pts = [
            local_pt(ld, 0.0, EAVE_Z),
            local_pt(ld, half_gable, RIDGE_Z),
            local_pt(ld, 2.0 * half_gable, EAVE_Z),
            local_pt(ld, 3.0 * half_gable, RIDGE_Z),
            local_pt(ld, span_len, EAVE_Z),
        ]
        for k in range(4):
            add_beam_between(bms["rafters"], pts[k], pts[k + 1], 0.10, 0.20)
        # Horizontal tie beams at EAVE_Z across each gable
        add_beam_between(bms["rafters"], pts[0], pts[2], 0.08, 0.12)
        add_beam_between(bms["rafters"], pts[2], pts[4], 0.08, 0.12)

    # B1 Longitudinal Beams at eaves, valley, and ridges
    for sd_line, z_line in (
        (0.0, EAVE_Z),
        (half_gable, RIDGE_Z),
        (2.0 * half_gable, EAVE_Z),
        (3.0 * half_gable, RIDGE_Z),
        (span_len, EAVE_Z),
    ):
        add_beam_between(bms["rafters"], local_pt(0.0, sd_line, z_line), local_pt(long_len, sd_line, z_line), 0.10, 0.20)

    # 3. PN Roof Purlins (C150@900) & GT Wall Girts (4 rows) + Perimeter Diagonal Bracing
    n_purlins_per_slope = 6 if half_gable <= 6.5 else 9
    for band in range(4):
        sd0 = band * half_gable
        sd1 = (band + 1) * half_gable
        z0 = EAVE_Z if band % 2 == 0 else RIDGE_Z
        z1 = RIDGE_Z if band % 2 == 0 else EAVE_Z
        for ip in range(1, n_purlins_per_slope):
            t = ip / n_purlins_per_slope
            sd = sd0 + t * (sd1 - sd0)
            z = z0 + t * (z1 - z0) + 0.09
            add_beam_between(bms["purlins"], local_pt(0.0, sd, z), local_pt(long_len, sd, z), 0.055, 0.13)

    for gz in (1.1, 2.2, 3.3, 4.35):
        for sd in (0.0, span_len):
            add_beam_between(bms["purlins"], local_pt(0.0, sd, gz), local_pt(long_len, sd, gz), 0.05, 0.12)
        for ld in (0.0, long_len):
            add_beam_between(bms["purlins"], local_pt(ld, 0.0, gz), local_pt(ld, span_len, gz), 0.05, 0.12)

    # Diagonal wall bracing on perimeter bays (matches Pages 12-14 elevations)
    for il in range(n_bays_long):
        for sd in (0.0, span_len):
            p_a = local_pt(il * COL_GRID, sd, 0.25 if il % 2 == 0 else EAVE_Z - 0.15)
            p_b = local_pt((il + 1) * COL_GRID, sd, EAVE_Z - 0.15 if il % 2 == 0 else 0.25)
            add_beam_between(bms["purlins"], p_a, p_b, 0.035, 0.035)

    # 4. Translucent Skylight Roof Panels & Perimeter Sidewalls
    for band in range(4):
        sd0 = band * half_gable
        sd1 = (band + 1) * half_gable
        z0 = EAVE_Z if band % 2 == 0 else RIDGE_Z
        z1 = RIDGE_Z if band % 2 == 0 else EAVE_Z

        p_s0 = local_pt(0.0, sd0, z0)
        p_s1 = local_pt(0.0, sd1, z1)
        p_l1 = local_pt(long_len, sd0, z0)

        long_dir = (p_l1 - p_s0).normalized()
        slope_dir = (p_s1 - p_s0).normalized()
        normal = long_dir.cross(slope_dir).normalized()
        if normal.z < 0:
            normal = -normal
        slope_dir = normal.cross(long_dir).normalized()

        rot = Matrix((
            (long_dir.x, slope_dir.x, normal.x, 0.0),
            (long_dir.y, slope_dir.y, normal.y, 0.0),
            (long_dir.z, slope_dir.z, normal.z, 0.0),
            (0.0, 0.0, 0.0, 1.0),
        ))
        sd_mid = 0.5 * (sd0 + sd1)
        z_mid = 0.5 * (z0 + z1)
        mid = local_pt(long_len * 0.5, sd_mid, z_mid) + normal * 0.16
        add_box(bms["skylight"], Matrix.Translation(mid) @ rot, long_len + 0.1, slope_len - 0.06, 0.025)

    wall_t = 0.03
    for sd in (0.0, span_len):
        add_beam_between(bms["walls"], local_pt(0.0, sd, EAVE_Z * 0.5), local_pt(long_len, sd, EAVE_Z * 0.5), wall_t, EAVE_Z - 0.2)
    for ld in (0.0, long_len):
        add_beam_between(bms["walls"], local_pt(ld, 0.0, EAVE_Z * 0.5), local_pt(ld, span_len, EAVE_Z * 0.5), wall_t, EAVE_Z - 0.2)

    # 5. Interior Raised Agricultural Crop Beds & Green Crops
    for ispan in range(n_bays_span):
        for sub_sd in (1.6, 4.4):
            sd = ispan * COL_GRID + sub_sd
            add_beam_between(bms["crop_beds"], local_pt(2.0, sd, 0.55), local_pt(long_len - 2.0, sd, 0.55), 1.25, 0.35)
            add_beam_between(bms["crops"], local_pt(2.2, sd, 0.92), local_pt(long_len - 2.2, sd, 0.92), 1.05, 0.42)

    # 6. Jinko 620W PV Modules — EXACT Page 2 (A1-1) Spaced Cluster Grid
    # Compute evenly spaced longitudinal group start coordinates with daylight aisles & end margins
    group_widths = [n * MOD_L + (n - 1) * MOD_GAP_L for n in long_group_counts]
    total_mod_long = sum(group_widths)
    n_groups = len(long_group_counts)
    # Match A1-1 visual margins: end margin ~ 0.65 * inter-group aisle
    aisle = (long_len - total_mod_long) / (n_groups - 1 + 2 * 0.65)
    end_margin = 0.65 * aisle

    group_starts_l = []
    cur_l = end_margin
    for gw in group_widths:
        group_starts_l.append(cur_l)
        cur_l += gw + aisle

    pv_count = 0
    for band in range(4):
        n_rows_slope = slope_band_counts[band]
        sd0 = band * half_gable
        sd1 = (band + 1) * half_gable
        z0 = EAVE_Z if band % 2 == 0 else RIDGE_Z
        z1 = RIDGE_Z if band % 2 == 0 else EAVE_Z

        p_s0 = local_pt(0.0, sd0, z0)
        p_s1 = local_pt(0.0, sd1, z1)
        p_l1 = local_pt(long_len, sd0, z0)

        long_dir = (p_l1 - p_s0).normalized()
        slope_dir = (p_s1 - p_s0).normalized()
        normal = long_dir.cross(slope_dir).normalized()
        if normal.z < 0:
            normal = -normal
        slope_dir = normal.cross(long_dir).normalized()

        rot = Matrix((
            (long_dir.x, slope_dir.x, normal.x, 0.0),
            (long_dir.y, slope_dir.y, normal.y, 0.0),
            (long_dir.z, slope_dir.z, normal.z, 0.0),
            (0.0, 0.0, 0.0, 1.0),
        ))

        # Place n_rows_slope rows along the half-slope, biased slightly toward ridge on outer slopes
        # (matches A1-1 perimeter setback from outer eave!)
        band_mod_w = n_rows_slope * MOD_W + (n_rows_slope - 1) * MOD_GAP_W
        free_slope = slope_len - band_mod_w
        if band == 0:
            # Outer slope: eave at sd0, ridge at sd1 -> push away from outer eave (sd0)
            s_start = free_slope * 0.68
        elif band == 3:
            # Outer slope: ridge at sd0, eave at sd1 -> push away from outer eave (sd1)
            s_start = free_slope * 0.32
        else:
            # Inner slopes: centered cleanly between ridge and central valley
            s_start = free_slope * 0.50

        for g_idx, n_cols in enumerate(long_group_counts):
            l0 = group_starts_l[g_idx]
            for ic in range(n_cols):
                ld_center = l0 + ic * (MOD_L + MOD_GAP_L) + MOD_L * 0.5
                for ir in range(n_rows_slope):
                    s_dist = s_start + ir * (MOD_W + MOD_GAP_W) + MOD_W * 0.5
                    frac = s_dist / slope_len
                    sd_c = sd0 + frac * (sd1 - sd0)
                    z_c = z0 + frac * (z1 - z0)
                    center = local_pt(ld_center, sd_c, z_c) + normal * 0.24
                    add_box(pv_bm, Matrix.Translation(center) @ rot, MOD_L - 0.015, MOD_W - 0.015, MOD_T)
                    pv_count += 1

    area_m2 = long_len * span_len
    return col_count, pv_count, area_m2


def build_site():
    clear_scene()
    col = bpy.context.scene.collection

    mat_terrain = make_mat("NM_FarmLand", (0.28, 0.34, 0.22), metallic=0.0, roughness=0.92)
    mat_road = make_mat("NM_FarmRoad", (0.46, 0.45, 0.42), metallic=0.0, roughness=0.88)
    mat_concrete = make_mat("NM_RC_Concrete", (0.62, 0.63, 0.64), metallic=0.0, roughness=0.85)
    mat_steel_h = make_mat("NM_Steel_RH200", (0.58, 0.62, 0.67), metallic=0.72, roughness=0.35)
    mat_steel_c = make_mat("NM_Purlin_C150", (0.70, 0.73, 0.76), metallic=0.68, roughness=0.32)
    mat_joint = make_mat("NM_Joint_Plate", (0.30, 0.34, 0.40), metallic=0.82, roughness=0.28)
    mat_skylight = make_mat("NM_Skylight_PC", (0.84, 0.91, 0.96), metallic=0.05, roughness=0.18, alpha=0.40)
    mat_wall = make_mat("NM_Greenhouse_Mesh", (0.86, 0.92, 0.90), metallic=0.0, roughness=0.45, alpha=0.22)
    mat_pv = make_mat("NM_PV_Jinko620W", (0.04, 0.11, 0.26), metallic=0.45, roughness=0.16)
    mat_bed = make_mat("NM_CropBench", (0.42, 0.33, 0.25), metallic=0.0, roughness=0.85)
    mat_crops = make_mat("NM_CropsGreen", (0.16, 0.48, 0.18), metallic=0.0, roughness=0.72)
    mat_mgmt = make_mat("NM_MgmtRoom", (0.82, 0.84, 0.86), metallic=0.1, roughness=0.55)

    bms = {
        "footings": bmesh.new(),
        "joints": bmesh.new(),
        "columns": bmesh.new(),
        "rafters": bmesh.new(),
        "purlins": bmesh.new(),
        "skylight": bmesh.new(),
        "walls": bmesh.new(),
        "crop_beds": bmesh.new(),
        "crops": bmesh.new(),
    }
    pv_a = bmesh.new()
    pv_b = bmesh.new()
    pv_c = bmesh.new()

    # ============================================================
    # Exact Page 2 (A1-1) Site Layout & Spaced PV Cluster Grid
    # ============================================================
    # A區 (SW): 48m (u: -63.5..-15.5) x 24m (v: -33..-9) | 5 groups [2,2,3,2,2] x 4 bands [2,3,3,2] = 110 pcs
    cols_a, mods_a, area_a = build_greenhouse_zone(
        "ZoneA", u0=-63.5, v0=-33.0, n_bays_long=8, n_bays_span=4,
        bays_along_u=True,
        long_group_counts=[2, 2, 3, 2, 2],
        slope_band_counts=[2, 3, 3, 2],
        bms=bms, pv_bm=pv_a,
    )
    # B區 (Center): 24m (u: -12..+12) x 66m (v: -33..+33) | 8 groups [2]*8 x 4 bands [3,5,5,3] = 256 pcs
    cols_b, mods_b, area_b = build_greenhouse_zone(
        "ZoneB", u0=-12.0, v0=-33.0, n_bays_long=11, n_bays_span=4,
        bays_along_u=False,
        long_group_counts=[2, 2, 2, 2, 2, 2, 2, 2],
        slope_band_counts=[3, 5, 5, 3],
        bms=bms, pv_bm=pv_b,
    )
    # C區 (NE): 60m (u: +15.5..+75.5) x 36m (v: -3..+33) | 7 groups [2]*7 x 4 bands [5,6,6,5] = 308 pcs
    cols_c, mods_c, area_c = build_greenhouse_zone(
        "ZoneC", u0=15.5, v0=-3.0, n_bays_long=10, n_bays_span=6,
        bays_along_u=True,
        long_group_counts=[2, 2, 2, 2, 2, 2, 2],
        slope_band_counts=[5, 6, 6, 5],
        bms=bms, pv_bm=pv_c,
    )

    total_cols = cols_a + cols_b + cols_c
    total_mods = mods_a + mods_b + mods_c
    total_area = area_a + area_b + area_c
    shading_pct = (total_mods * MOD_L * MOD_W) / total_area * 100.0

    print(
        f"[Verify Neimen A1-1] A={mods_a} ({area_a:.0f}m2, {cols_a}cols), "
        f"B={mods_b} ({area_b:.0f}m2, {cols_b}cols), "
        f"C={mods_c} ({area_c:.0f}m2, {cols_c}cols) | "
        f"PlanTotal={total_mods} pcs | Area={total_area:.0f} m2 | MainCols={total_cols} | Shading={shading_pct:.1f}%"
    )
    assert mods_a == 110, f"Expected 110 in A, got {mods_a}"
    assert mods_b == 256, f"Expected 256 in B, got {mods_b}"
    assert mods_c == 308, f"Expected 308 in C, got {mods_c}"
    assert total_mods == 674, f"Expected 674 plan modules, got {total_mods}"
    assert int(round(total_area)) == 4896, f"Expected 4896 m2, got {total_area}"
    assert total_cols == 182, f"Expected 182 main cols, got {total_cols}"

    # Site Terrain (Parcel 597/598), Access Roads & Management Room
    bm_terrain = bmesh.new()
    rot_site = site_rot_matrix()
    add_box(bm_terrain, Matrix.Translation(site_to_world(6.0, 0.0, -0.35)) @ rot_site, 162.0, 92.0, 0.70)
    create_mesh_obj("ENV_NM_Terrain_Parcel_597_598", bm_terrain, mat_terrain, col)

    bm_road = bmesh.new()
    add_box(bm_road, Matrix.Translation(site_to_world(-13.75, 0.0, 0.02)) @ rot_site, 3.2, 74.0, 0.06)
    add_box(bm_road, Matrix.Translation(site_to_world(13.75, 0.0, 0.02)) @ rot_site, 3.2, 74.0, 0.06)
    add_box(bm_road, Matrix.Translation(site_to_world(6.0, -37.2, 0.02)) @ rot_site, 148.0, 5.2, 0.06)
    create_mesh_obj("ENV_NM_Farm_Access_Roads", bm_road, mat_road, col)

    bm_mgmt = bmesh.new()
    mgmt_pos = site_to_world(26.0, -18.0, 1.75)
    add_box(bm_mgmt, Matrix.Translation(mgmt_pos) @ rot_site, 10.0, 6.0, 3.5)
    for ix in range(4):
        inv_pos = site_to_world(22.5 + ix * 2.2, -14.7, 1.4)
        add_box(bm_mgmt, Matrix.Translation(inv_pos) @ rot_site, 1.0, 0.5, 1.6)
    create_mesh_obj("MEP_NM_MgmtRoom_Inverters", bm_mgmt, mat_mgmt, col)

    # Finalize All BIM Objects
    create_mesh_obj("STR_NM_RC_Footings_182", bms["footings"], mat_concrete, col)
    create_mesh_obj("JOINT_NM_BasePlates_PL15_M16", bms["joints"], mat_joint, col)
    create_mesh_obj("STR_NM_Columns_C1_RH200x100", bms["columns"], mat_steel_h, col)
    create_mesh_obj("STR_NM_Rafters_G1_Beams_B1", bms["rafters"], mat_steel_h, col)
    create_mesh_obj("STR_NM_Purlins_PN_Girts_GT_C150", bms["purlins"], mat_steel_c, col)
    create_mesh_obj("MEP_NM_Skylight_Roof_61pct", bms["skylight"], mat_skylight, col)
    create_mesh_obj("MEP_NM_Greenhouse_Sidewalls", bms["walls"], mat_wall, col)
    create_mesh_obj("ENV_NM_Crop_Benches", bms["crop_beds"], mat_bed, col)
    create_mesh_obj("ENV_NM_Indoor_Crops", bms["crops"], mat_crops, col)

    create_mesh_obj("PV_Mod_NM_ZoneA_110pcs", pv_a, mat_pv, col)
    create_mesh_obj("PV_Mod_NM_ZoneB_256pcs", pv_b, mat_pv, col)
    create_mesh_obj("PV_Mod_NM_ZoneC_308pcs", pv_c, mat_pv, col)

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
    )
    glb_kb = os.path.getsize(OUT_GLB) / 1024.0
    print(f"[Export OK] {OUT_BLEND} | {OUT_GLB} ({glb_kb:.1f} KB)")


if __name__ == "__main__":
    build_site()
