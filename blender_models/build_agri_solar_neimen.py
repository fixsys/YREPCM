"""
Blender 5.3 1:1 BIM Builder — 高雄市內門區永吉段 597、598 地號 農電共生農棚
Source: 260132.V01.結構簽證.pdf (Pages 1-15)
  - 土地面積: 8,247.68 m2
  - 總建築面積: 4,896 m2 (A區 1,152 + B區 1,584 + C區 2,160 m2), 建蔽率 59.36% < 60%
  - 設施高度: 簷高 5.0 m, 屋脊總高 6.2 m (雙坡連跨溫室)
  - 太陽光電模組: 晶科 66HL4M-BDV 620W (2,382 x 1,134 x 30 mm)
      A區: 8 群組 x 20 片 = 160 片 (99.20 kWp)
      B區: 12 群組 x 20 片 = 240 片 (148.80 kWp)
      C區: 15 群組 x 20 片 = 300 片 (186.00 kWp)
      總計: 700 片 = 434.00 kWp, 遮蔽率 38.6% <= 40%
  - 主結構: C1/G1/B1 RH200x100x5.5x8 (SN400B), 182 支主柱 + 山牆抗風柱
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
BAY_LEN = 6.0          # Longitudinal column spacing (6,000 mm)
SPAN_LEN = 6.0         # Gable span width (6,000 mm)
HALF_SPAN = 3.0        # Half gable span (3,000 mm)
EAVE_Z = 5.0           # Eave height GL+5000 mm
RIDGE_Z = 6.2          # Ridge height GL+6200 mm
RISE_Z = RIDGE_Z - EAVE_Z  # 1.2 m
SLOPE_LEN = math.hypot(HALF_SPAN, RISE_Z)  # 3.231 m
SLOPE_RAD = math.atan2(RISE_Z, HALF_SPAN)

MOD_L = 2.382          # Jinko 620W length (down-slope)
MOD_W = 1.134          # Jinko 620W width (along bay)
MOD_T = 0.030          # Module thickness (30 mm)
MOD_GAP_W = 0.020      # Inter-module gap along bay

SITE_ROT_Z = math.radians(23.0)  # A1-1 parcel orientation (~23 deg CCW from North)
SITE_SHIFT_U = -6.0    # Recenter A+B+C complex around origin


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
    """Create a box of size (sx, sy, sz) centered at origin, then transform by mat_xform."""
    scale_m = Matrix.Diagonal((sx, sy, sz, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat_xform @ scale_m)


def add_beam_between(bm, p0: Vector, p1: Vector, width: float, height: float, up_hint=Vector((0, 0, 1))):
    """Create a rectangular structural member from p0 to p1."""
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
    xform = Matrix.Translation(mid) @ rot
    add_box(bm, xform, width, height, length)


def add_h_column(bm, base_pt: Vector, height: float, rot_z: float, h=0.20, b=0.10, tw=0.012, tf=0.014):
    """Add an H-steel column RH200x100 (web + 2 flanges) centered at base_pt, rising to height."""
    rot = Matrix.Rotation(rot_z, 4, 'Z')
    center = base_pt + Vector((0, 0, height * 0.5))
    xform = Matrix.Translation(center) @ rot
    # Web
    add_box(bm, xform, h - 2 * tf, tw, height)
    # Two flanges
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
    """Transform parcel local (u, v, z) into world coordinates (rotated +23 deg CCW)."""
    c = math.cos(SITE_ROT_Z)
    s = math.sin(SITE_ROT_Z)
    uu = u + SITE_SHIFT_U
    wx = uu * c - v * s
    wy = uu * s + v * c
    return Vector((wx, wy, z))


def site_rot_matrix(extra_z=0.0):
    return Matrix.Rotation(SITE_ROT_Z + extra_z, 4, 'Z')


def build_greenhouse_zone(
    zone_name: str,
    u0: float,
    v0: float,
    n_bays: int,
    n_spans: int,
    bays_along_u: bool,
    pv_bay_indices: list,
    bms: dict,
    pv_bm: bmesh.types.BMesh,
):
    """
    Build one complete multi-span gable greenhouse zone:
      - bays_along_u=True:  bays run along +u (length = n_bays * 6m), gable spans run along +v (width = n_spans * 6m) [A區, C區]
      - bays_along_u=False: gable spans run along +u (width = n_spans * 6m), bays run along +v (length = n_bays * 6m) [B區]
    Returns (col_count, pv_count, area_m2).
    """
    bay_len_total = n_bays * BAY_LEN
    span_len_total = n_spans * SPAN_LEN

    def local_pt(bay_d: float, span_d: float, z: float) -> Vector:
        if bays_along_u:
            return site_to_world(u0 + bay_d, v0 + span_d, z)
        else:
            return site_to_world(u0 + span_d, v0 + bay_d, z)

    col_rot_z = SITE_ROT_Z if bays_along_u else (SITE_ROT_Z + math.pi * 0.5)

    # 1. Main Columns C1 (RH200x100), RC Footings, Base Plates PL15x250x250 + 6-M16 Bolts
    col_count = 0
    for ib in range(n_bays + 1):
        bd = ib * BAY_LEN
        for ispan in range(n_spans + 1):
            sd = ispan * SPAN_LEN
            p_base = local_pt(bd, sd, 0.0)
            col_count += 1

            # RC Footing (0.9 x 0.9 x 0.55 m) + 50mm non-shrink grout pedestal
            rot_m = Matrix.Rotation(col_rot_z, 4, 'Z')
            add_box(bms["footings"], Matrix.Translation(p_base + Vector((0, 0, -0.25))) @ rot_m, 0.90, 0.90, 0.50)
            add_box(bms["footings"], Matrix.Translation(p_base + Vector((0, 0, 0.025))) @ rot_m, 0.36, 0.36, 0.05)

            # Base Plate PL15x250x250 + 6-M16 anchor bolts + top splice plate PL10x250x250
            add_box(bms["joints"], Matrix.Translation(p_base + Vector((0, 0, 0.06))) @ rot_m, 0.28, 0.28, 0.022)
            for bx in (-0.10, 0.0, 0.10):
                for by in (-0.10, 0.10):
                    bolt_pos = p_base + (rot_m @ Vector((bx, by, 0.085)))
                    add_box(bms["joints"], Matrix.Translation(bolt_pos) @ rot_m, 0.024, 0.024, 0.04)
            # Top haunch/splice plate at EAVE_Z
            add_box(bms["joints"], Matrix.Translation(p_base + Vector((0, 0, EAVE_Z - 0.04))) @ rot_m, 0.28, 0.24, 0.03)

            # C1 Main Column RH200x100 from grout top (0.06m) to EAVE_Z (5.0m)
            add_h_column(bms["columns"], p_base + Vector((0, 0, 0.06)), EAVE_Z - 0.06, col_rot_z)

    # End-wall intermediate wind posts at mid-span (3.0 m) rising to ridge (6.2 m)
    for ib in (0, n_bays):
        bd = ib * BAY_LEN
        for ispan in range(n_spans):
            sd_mid = (ispan + 0.5) * SPAN_LEN
            p_base = local_pt(bd, sd_mid, 0.0)
            rot_m = Matrix.Rotation(col_rot_z, 4, 'Z')
            add_box(bms["footings"], Matrix.Translation(p_base + Vector((0, 0, -0.18))) @ rot_m, 0.55, 0.55, 0.36)
            add_h_column(bms["columns"], p_base, RIDGE_Z - 0.06, col_rot_z, h=0.15, b=0.08, tw=0.01, tf=0.012)

    # 2. G1 Gable Rafters (RH200x100) + Valley/Eave B1 Longitudinal Tie Beams + Ridge Ties
    for ib in range(n_bays + 1):
        bd = ib * BAY_LEN
        for ispan in range(n_spans):
            p_left = local_pt(bd, ispan * SPAN_LEN, EAVE_Z)
            p_ridge = local_pt(bd, (ispan + 0.5) * SPAN_LEN, RIDGE_Z)
            p_right = local_pt(bd, (ispan + 1) * SPAN_LEN, EAVE_Z)
            add_beam_between(bms["rafters"], p_left, p_ridge, 0.10, 0.20)
            add_beam_between(bms["rafters"], p_ridge, p_right, 0.10, 0.20)
            # Collar tie at eave level across gable span
            add_beam_between(bms["rafters"], p_left, p_right, 0.07, 0.10)

    # B1 Longitudinal Tie Beams along every column line + Ridge beams
    for ispan in range(n_spans + 1):
        sd = ispan * SPAN_LEN
        p0 = local_pt(0.0, sd, EAVE_Z)
        p1 = local_pt(bay_len_total, sd, EAVE_Z)
        add_beam_between(bms["rafters"], p0, p1, 0.10, 0.20)
    for ispan in range(n_spans):
        sd_mid = (ispan + 0.5) * SPAN_LEN
        p0 = local_pt(0.0, sd_mid, RIDGE_Z)
        p1 = local_pt(bay_len_total, sd_mid, RIDGE_Z)
        add_beam_between(bms["rafters"], p0, p1, 0.08, 0.14)

    # 3. PN Roof Purlins (C150@900 -> 3 purlins per half-slope) & GT Wall Girts (4 rows) + Wall Bracing
    for ispan in range(n_spans):
        for side in (-1, 1):
            for frac in (0.20, 0.52, 0.84):
                sd = (ispan + 0.5) * SPAN_LEN + side * frac * HALF_SPAN
                z = RIDGE_Z - frac * RISE_Z + 0.09
                p0 = local_pt(0.0, sd, z)
                p1 = local_pt(bay_len_total, sd, z)
                add_beam_between(bms["purlins"], p0, p1, 0.055, 0.13)

    # 4 rows of GT wall girts around full perimeter (Z = 1.1, 2.2, 3.3, 4.35 m)
    for gz in (1.1, 2.2, 3.3, 4.35):
        # Side walls (sd = 0 and span_len_total)
        for sd in (0.0, span_len_total):
            add_beam_between(bms["purlins"], local_pt(0.0, sd, gz), local_pt(bay_len_total, sd, gz), 0.05, 0.12)
        # End walls (bd = 0 and bay_len_total)
        for bd in (0.0, bay_len_total):
            add_beam_between(bms["purlins"], local_pt(bd, 0.0, gz), local_pt(bd, span_len_total, gz), 0.05, 0.12)

    # Perimeter diagonal wall X-bracing on end bays (matches Pages 12-14 elevations)
    for ib in (0, n_bays - 1):
        for sd in (0.0, span_len_total):
            p_bl = local_pt(ib * BAY_LEN, sd, 0.25)
            p_br = local_pt((ib + 1) * BAY_LEN, sd, 0.25)
            p_tl = local_pt(ib * BAY_LEN, sd, EAVE_Z - 0.15)
            p_tr = local_pt((ib + 1) * BAY_LEN, sd, EAVE_Z - 0.15)
            add_beam_between(bms["purlins"], p_bl, p_tr, 0.035, 0.035)
            add_beam_between(bms["purlins"], p_br, p_tl, 0.035, 0.035)

    # 4. Translucent Skylight Roof Panels & Greenhouse Perimeter Mesh/Polycarbonate Sidewalls
    for ispan in range(n_spans):
        for side in (-1, 1):
            # Slope plane center along full building length
            sd_mid = (ispan + 0.5) * SPAN_LEN + side * (HALF_SPAN * 0.5)
            z_mid = (EAVE_Z + RIDGE_Z) * 0.5 + 0.17
            p_start = local_pt(0.0, sd_mid, z_mid)
            p_end = local_pt(bay_len_total, sd_mid, z_mid)
            # Compute slope normal & tangent
            p_ridge_0 = local_pt(0.0, (ispan + 0.5) * SPAN_LEN, RIDGE_Z)
            p_eave_0 = local_pt(0.0, (ispan + 0.5) * SPAN_LEN + side * HALF_SPAN, EAVE_Z)
            bay_dir = (p_end - p_start).normalized()
            slope_dir = (p_eave_0 - p_ridge_0).normalized()
            normal = bay_dir.cross(slope_dir).normalized()
            if normal.z < 0:
                normal = -normal
            slope_dir = normal.cross(bay_dir).normalized()
            rot = Matrix((
                (bay_dir.x, slope_dir.x, normal.x, 0.0),
                (bay_dir.y, slope_dir.y, normal.y, 0.0),
                (bay_dir.z, slope_dir.z, normal.z, 0.0),
                (0.0, 0.0, 0.0, 1.0),
            ))
            mid = (p_start + p_end) * 0.5
            add_box(bms["skylight"], Matrix.Translation(mid) @ rot, bay_len_total + 0.1, SLOPE_LEN - 0.06, 0.025)

    # Translucent perimeter greenhouse sidewalls (mesh/PC sheet)
    wall_t = 0.03
    for sd in (0.0, span_len_total):
        p0 = local_pt(0.0, sd, EAVE_Z * 0.5)
        p1 = local_pt(bay_len_total, sd, EAVE_Z * 0.5)
        add_beam_between(bms["walls"], p0, p1, wall_t, EAVE_Z - 0.2)
    for bd in (0.0, bay_len_total):
        p0 = local_pt(bd, 0.0, EAVE_Z * 0.5)
        p1 = local_pt(bd, span_len_total, EAVE_Z * 0.5)
        add_beam_between(bms["walls"], p0, p1, wall_t, EAVE_Z - 0.2)

    # 5. Interior Raised Agricultural Crop Beds & Green Crops (室內種植設施)
    for ispan in range(n_spans):
        # 2 raised planting beds per 6m span (leaving 1.4m central aisle)
        for sub_sd in (1.6, 4.4):
            sd = ispan * SPAN_LEN + sub_sd
            p0 = local_pt(2.0, sd, 0.55)
            p1 = local_pt(bay_len_total - 2.0, sd, 0.55)
            # Raised bench + soil bed
            add_beam_between(bms["crop_beds"], p0, p1, 1.25, 0.35)
            # Lush crop canopy strip on top
            p0_c = local_pt(2.2, sd, 0.92)
            p1_c = local_pt(bay_len_total - 2.2, sd, 0.92)
            add_beam_between(bms["crops"], p0_c, p1_c, 1.05, 0.42)

    # 6. Jinko 620W PV Modules (2,382 x 1,134 x 30 mm)
    # Exact layout: each selected bay has 5 modules along bay (5 * 1.134 + 4 * 0.02 = 5.75m < 6.0m)
    # on EVERY gable half-slope (1 row of 2.382m fits cleanly on 3.231m slope)
    # -> Each 2-span pair in a selected bay = 5 * 4 = 20 pcs (1 cluster)
    pv_count = 0
    for ib in pv_bay_indices:
        bay_start = ib * BAY_LEN
        # Center 5 modules in the 6.0m bay
        total_w = 5 * MOD_W + 4 * MOD_GAP_W
        offset_start = (BAY_LEN - total_w) * 0.5 + MOD_W * 0.5

        for ispan in range(n_spans):
            for side in (-1, 1):
                p_ridge_0 = local_pt(bay_start, (ispan + 0.5) * SPAN_LEN, RIDGE_Z)
                p_eave_0 = local_pt(bay_start, (ispan + 0.5) * SPAN_LEN + side * HALF_SPAN, EAVE_Z)
                p_bay_1 = local_pt(bay_start + BAY_LEN, (ispan + 0.5) * SPAN_LEN, RIDGE_Z)

                bay_dir = (p_bay_1 - p_ridge_0).normalized()
                slope_dir = (p_eave_0 - p_ridge_0).normalized()
                normal = bay_dir.cross(slope_dir).normalized()
                if normal.z < 0:
                    normal = -normal
                slope_dir = normal.cross(bay_dir).normalized()

                rot = Matrix((
                    (bay_dir.x, slope_dir.x, normal.x, 0.0),
                    (bay_dir.y, slope_dir.y, normal.y, 0.0),
                    (bay_dir.z, slope_dir.z, normal.z, 0.0),
                    (0.0, 0.0, 0.0, 1.0),
                ))

                sd_mid = (ispan + 0.5) * SPAN_LEN + side * (HALF_SPAN * 0.5)
                z_mid = (EAVE_Z + RIDGE_Z) * 0.5

                for m_idx in range(5):
                    bd = bay_start + offset_start + m_idx * (MOD_W + MOD_GAP_W)
                    center = local_pt(bd, sd_mid, z_mid) + normal * 0.25
                    add_box(pv_bm, Matrix.Translation(center) @ rot, MOD_W - 0.012, MOD_L, MOD_T)
                    pv_count += 1

    area_m2 = bay_len_total * span_len_total
    return col_count, pv_count, area_m2


def build_site():
    clear_scene()
    col = bpy.context.scene.collection

    # Materials
    mat_terrain = make_mat("NM_FarmLand", (0.28, 0.34, 0.22), metallic=0.0, roughness=0.92)
    mat_road = make_mat("NM_FarmRoad", (0.46, 0.45, 0.42), metallic=0.0, roughness=0.88)
    mat_concrete = make_mat("NM_RC_Concrete", (0.62, 0.63, 0.64), metallic=0.0, roughness=0.85)
    mat_steel_h = make_mat("NM_Steel_RH200", (0.58, 0.62, 0.67), metallic=0.72, roughness=0.35)
    mat_steel_c = make_mat("NM_Purlin_C150", (0.70, 0.73, 0.76), metallic=0.68, roughness=0.32)
    mat_joint = make_mat("NM_Joint_Plate", (0.30, 0.34, 0.40), metallic=0.82, roughness=0.28)
    mat_skylight = make_mat("NM_Skylight_PC", (0.84, 0.91, 0.96), metallic=0.05, roughness=0.18, alpha=0.42)
    mat_wall = make_mat("NM_Greenhouse_Mesh", (0.86, 0.92, 0.90), metallic=0.0, roughness=0.45, alpha=0.24)
    mat_pv = make_mat("NM_PV_Jinko620W", (0.04, 0.11, 0.26), metallic=0.45, roughness=0.16)
    mat_bed = make_mat("NM_CropBench", (0.42, 0.33, 0.25), metallic=0.0, roughness=0.85)
    mat_crops = make_mat("NM_CropsGreen", (0.16, 0.48, 0.18), metallic=0.0, roughness=0.72)
    mat_mgmt = make_mat("NM_MgmtRoom", (0.82, 0.84, 0.86), metallic=0.1, roughness=0.55)

    # Shared BMesh buckets by BIM layer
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
    # Build 3 Multi-Span Greenhouses (Exact A1-1 Layout)
    # ============================================================
    # A區 (SW): 48m (8 bays along u) x 24m (4 spans along v) = 1,152 m2 | 160 pcs
    cols_a, mods_a, area_a = build_greenhouse_zone(
        "ZoneA", u0=-66.0, v0=-33.0, n_bays=8, n_spans=4,
        bays_along_u=True, pv_bay_indices=[0, 2, 4, 6], bms=bms, pv_bm=pv_a,
    )
    # B區 (Center): 24m (4 spans along u) x 66m (11 bays along v) = 1,584 m2 | 240 pcs
    cols_b, mods_b, area_b = build_greenhouse_zone(
        "ZoneB", u0=-12.0, v0=-33.0, n_bays=11, n_spans=4,
        bays_along_u=False, pv_bay_indices=[0, 2, 4, 6, 8, 10], bms=bms, pv_bm=pv_b,
    )
    # C區 (NE): 60m (10 bays along u) x 36m (6 spans along v) = 2,160 m2 | 300 pcs
    cols_c, mods_c, area_c = build_greenhouse_zone(
        "ZoneC", u0=18.0, v0=-3.0, n_bays=10, n_spans=6,
        bays_along_u=True, pv_bay_indices=[0, 2, 4, 6, 8], bms=bms, pv_bm=pv_c,
    )

    total_cols = cols_a + cols_b + cols_c
    total_mods = mods_a + mods_b + mods_c
    total_area = area_a + area_b + area_c
    total_kwp = total_mods * 0.620
    shading_pct = (total_mods * MOD_L * MOD_W) / total_area * 100.0

    print(
        f"[Verify Neimen] A={mods_a} ({area_a:.0f}m2, {cols_a}cols), "
        f"B={mods_b} ({area_b:.0f}m2, {cols_b}cols), "
        f"C={mods_c} ({area_c:.0f}m2, {cols_c}cols) | "
        f"Total={total_mods} pcs = {total_kwp:.2f} kWp | "
        f"Area={total_area:.0f} m2 | MainCols={total_cols} | Shading={shading_pct:.1f}%"
    )
    assert mods_a == 160, f"Expected 160 in A, got {mods_a}"
    assert mods_b == 240, f"Expected 240 in B, got {mods_b}"
    assert mods_c == 300, f"Expected 300 in C, got {mods_c}"
    assert total_mods == 700, f"Expected 700 total, got {total_mods}"
    assert int(round(total_area)) == 4896, f"Expected 4896 m2, got {total_area}"
    assert total_cols == 182, f"Expected 182 main cols, got {total_cols}"

    # ============================================================
    # Site Terrain (Parcel 597/598), Access Roads & Management Room
    # ============================================================
    bm_terrain = bmesh.new()
    rot_site = site_rot_matrix()
    # Parcel ground pad (164 m x 92 m)
    add_box(bm_terrain, Matrix.Translation(site_to_world(6.0, 0.0, -0.35)) @ rot_site, 168.0, 96.0, 0.70)
    create_mesh_obj("ENV_NM_Terrain_Parcel_597_598", bm_terrain, mat_terrain, col)

    bm_road = bmesh.new()
    # Concrete access lanes between A-B (u=-15) and B-C (u=+15) and south perimeter lane (v=-37)
    add_box(bm_road, Matrix.Translation(site_to_world(-15.0, 0.0, 0.02)) @ rot_site, 5.2, 74.0, 0.06)
    add_box(bm_road, Matrix.Translation(site_to_world(15.0, 0.0, 0.02)) @ rot_site, 5.2, 74.0, 0.06)
    add_box(bm_road, Matrix.Translation(site_to_world(6.0, -37.5, 0.02)) @ rot_site, 152.0, 5.5, 0.06)
    create_mesh_obj("ENV_NM_Farm_Access_Roads", bm_road, mat_road, col)

    # Management Room & Inverter/Switchgear Bay (south of C區, east of B區)
    bm_mgmt = bmesh.new()
    mgmt_pos = site_to_world(28.0, -18.0, 1.75)
    add_box(bm_mgmt, Matrix.Translation(mgmt_pos) @ rot_site, 10.0, 6.0, 3.5)
    # 4 String Inverter cabinets along north wall of management room
    for ix in range(4):
        inv_pos = site_to_world(24.5 + ix * 2.2, -14.7, 1.4)
        add_box(bm_mgmt, Matrix.Translation(inv_pos) @ rot_site, 1.0, 0.5, 1.6)
    create_mesh_obj("MEP_NM_MgmtRoom_Inverters", bm_mgmt, mat_mgmt, col)

    # ============================================================
    # Finalize All BIM Objects
    # ============================================================
    create_mesh_obj("STR_NM_RC_Footings_182", bms["footings"], mat_concrete, col)
    create_mesh_obj("JOINT_NM_BasePlates_PL15_M16", bms["joints"], mat_joint, col)
    create_mesh_obj("STR_NM_Columns_C1_RH200x100", bms["columns"], mat_steel_h, col)
    create_mesh_obj("STR_NM_Rafters_G1_Beams_B1", bms["rafters"], mat_steel_h, col)
    create_mesh_obj("STR_NM_Purlins_PN_Girts_GT_C150", bms["purlins"], mat_steel_c, col)
    create_mesh_obj("MEP_NM_Skylight_Roof_61pct", bms["skylight"], mat_skylight, col)
    create_mesh_obj("MEP_NM_Greenhouse_Sidewalls", bms["walls"], mat_wall, col)
    create_mesh_obj("ENV_NM_Crop_Benches", bms["crop_beds"], mat_bed, col)
    create_mesh_obj("ENV_NM_Indoor_Crops", bms["crops"], mat_crops, col)

    create_mesh_obj("PV_Mod_NM_ZoneA_160pcs", pv_a, mat_pv, col)
    create_mesh_obj("PV_Mod_NM_ZoneB_240pcs", pv_b, mat_pv, col)
    create_mesh_obj("PV_Mod_NM_ZoneC_300pcs", pv_c, mat_pv, col)

    # Save .blend and export Draco-compressed .glb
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
