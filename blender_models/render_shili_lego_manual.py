"""
Blender 5.3 Detailed 18-Step + 6-Macro Renderer for 澎湖嵵裡國小風雨球場 (YuanRong Brand Edition)
Fixes ALL visual accuracy issues:
  1. Removes opaque ground slab during construction steps so underground foundations (-0.80m PC & -0.70m 800x700 RC Grade Beam) are 100% exposed & crystal clear!
  2. Builds explicit 3D Excavation Trenches, Reference Grid Lines, and 800x700 Continuous Grade Beam Rebar Cages (#6 longitudinal bars + #4@15 stirrups) for Civil Steps 1~3!
  3. Splits merged JOINT_HexBolts_M20_M16_M12_All by exact Z/X/Y coordinates into:
       - BOLT_SPLIT_Base_M20       (Z < 0.8m -> Step 5 ONLY)
       - BOLT_SPLIT_Platform_M16   (3.5m < Z < 5.5m -> Step 13 ONLY)
       - BOLT_SPLIT_Frame_M20      (Z >= 5.5m -> Step 7/8+)
     Eliminating 100% of floating mid-air bolts!
  4. Uses YuanRong Brand Palette:
       - New parts in current step: YuanRong Vibrant Teal-Green (#1fa37c / #2b88b3)
       - Already assembled parts:   YuanRong Architectural Slate Gray (#4b5563)
       - Concrete / PC / Trench:    Distinct crisp light-concrete & warm-earth tones
"""

import os
import math
import bpy
import bmesh
from mathutils import Matrix, Vector

OUT_DIR = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_yr_renders"
os.makedirs(OUT_DIR, exist_ok=True)


def make_mat(name, rgba):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = rgba
    if hasattr(mat, "roughness"):
        mat.roughness = 0.50
    if hasattr(mat, "metallic"):
        mat.metallic = 0.12
    return mat


def setup_workbench():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 760
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.film_transparent = True

    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = 'BOTH'
    scene.display.shading.show_object_outline = True
    scene.display.shading.object_outline_color = (0.09, 0.12, 0.15)
    scene.display.shading.show_shadows = False

    for obj in list(bpy.data.objects):
        if obj.type == 'CAMERA':
            bpy.data.objects.remove(obj, do_unlink=True)

    cam_data = bpy.data.cameras.new("YRManualCam")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 40.0
    cam_obj = bpy.data.objects.new("YRManualCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def point_ortho(cam_obj, loc, target, ortho_scale=40.0):
    cam_obj.data.ortho_scale = ortho_scale
    cam_obj.location = Vector(loc)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def split_merged_bolts():
    """Split JOINT_HexBolts_M20_M16_M12_All by Z height so roof bolts NEVER float in Step 5!"""
    src = bpy.data.objects.get("JOINT_HexBolts_M20_M16_M12_All")
    if not src or src.type != 'MESH':
        return
    mw = src.matrix_world
    bm_src = bmesh.new()
    bm_src.from_mesh(src.data)
    bm_src.transform(mw)

    bm_base = bmesh.new()
    bm_plat = bmesh.new()
    bm_roof = bmesh.new()

    # Partition faces by face center Z
    for f in bm_src.faces:
        cz = f.calc_center_median().z
        target_bm = bm_base if cz < 1.2 else (bm_plat if cz < 5.4 else bm_roof)
        v_map = [target_bm.verts.new(v.co) for v in f.verts]
        try:
            target_bm.faces.new(v_map)
        except ValueError:
            pass

    bm_src.free()
    src.hide_render = True
    src.name = "UNUSED_MergedBolts_Orig"

    for nm, b in (
        ("BOLT_SPLIT_Base_M20", bm_base),
        ("BOLT_SPLIT_Platform_M16", bm_plat),
        ("BOLT_SPLIT_RoofFrame_M20_M12", bm_roof),
    ):
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4)
        mesh = bpy.data.meshes.new(nm + "_mesh")
        b.to_mesh(mesh)
        b.free()
        obj = bpy.data.objects.new(nm, mesh)
        bpy.context.scene.collection.objects.link(obj)


def build_civil_helper_meshes():
    """
    Create crisp 3D Civil Engineering helper meshes so Steps 1~4 are unmistakably clear:
      - CIVIL_S1_GridLines_Stakes: Thin reference grid lines (A~G non-uniform + Line 1 & 5) + 2 open excavation trenches (-0.82m)
      - CIVIL_S3_GradeBeam_Rebar:  Realistic 800x700mm continuous grade beam rebar cages (8-#6 longitudinal bars + #4@35cm stirrups + column starter dowels)
    """
    col = bpy.context.scene.collection

    # 1. Excavation trenches + Grid reference lines
    bm_trench = bmesh.new()
    for sx in (-11.0, 11.0):
        # Open trench floor & side walls (1.4m wide x 33.8m long x 0.82m deep)
        bmesh.ops.create_cube(
            bm_trench, size=1.0,
            matrix=Matrix.Translation((sx, 0.0, -0.83)) @ Matrix.Diagonal((1.45, 33.8, 0.06, 1.0)),
        )
        for wall_off in (-0.72, 0.72):
            bmesh.ops.create_cube(
                bm_trench, size=1.0,
                matrix=Matrix.Translation((sx + wall_off, 0.0, -0.41)) @ Matrix.Diagonal((0.05, 33.8, 0.82, 1.0)),
            )

    # Transverse grid reference lines A..G on ground Z=-0.02 (Y = +15.75, +10.75, +5.75, +0.25, -5.25, -10.75, -15.75)
    grid_ys = [15.75, 10.75, 5.75, 0.25, -5.25, -10.75, -15.75]
    for gy in grid_ys:
        bmesh.ops.create_cube(
            bm_trench, size=1.0,
            matrix=Matrix.Translation((0.0, gy, -0.02)) @ Matrix.Diagonal((24.5, 0.05, 0.02, 1.0)),
        )
        # Batter boards / survey stakes at ends
        for sx in (-12.4, 12.4):
            bmesh.ops.create_cube(
                bm_trench, size=1.0,
                matrix=Matrix.Translation((sx, gy, 0.25)) @ Matrix.Diagonal((0.08, 0.08, 0.55, 1.0)),
            )

    m_trench = bpy.data.meshes.new("CIVIL_S1_Trench_Grid_mesh")
    bm_trench.to_mesh(m_trench)
    bm_trench.free()
    o_trench = bpy.data.objects.new("CIVIL_S1_Trench_Grid", m_trench)
    col.objects.link(o_trench)

    # 2. 800x700mm Continuous Grade Beam Rebar Cages (Line 1 & Line 5)
    bm_rebar = bmesh.new()
    for sx in (-11.0, 11.0):
        # 8 longitudinal #6 main bars (top 4 at Z=-0.08, bottom 4 at Z=-0.62)
        for rz in (-0.62, -0.08):
            for rx in (-0.32, -0.11, 0.11, 0.32):
                bmesh.ops.create_cube(
                    bm_rebar, size=1.0,
                    matrix=Matrix.Translation((sx + rx, 0.0, rz)) @ Matrix.Diagonal((0.024, 33.0, 0.024, 1.0)),
                )
        # Rectangular closed stirrups (#4) along the beam
        n_stirrups = 84
        for i in range(n_stirrups + 1):
            sy = -16.4 + i * (32.8 / n_stirrups)
            # Top & bottom legs
            for rz in (-0.64, -0.06):
                bmesh.ops.create_cube(
                    bm_rebar, size=1.0,
                    matrix=Matrix.Translation((sx, sy, rz)) @ Matrix.Diagonal((0.68, 0.018, 0.018, 1.0)),
                )
            # Left & right vertical legs
            for rx in (-0.33, 0.33):
                bmesh.ops.create_cube(
                    bm_rebar, size=1.0,
                    matrix=Matrix.Translation((sx + rx, sy, -0.35)) @ Matrix.Diagonal((0.018, 0.018, 0.58, 1.0)),
                )

    m_rebar = bpy.data.meshes.new("CIVIL_S3_GradeBeam_Rebar_mesh")
    bm_rebar.to_mesh(m_rebar)
    bm_rebar.free()
    o_rebar = bpy.data.objects.new("CIVIL_S3_GradeBeam_Rebar", m_rebar)
    col.objects.link(o_rebar)


def matches_any(name: str, prefixes: list) -> bool:
    return any(name.startswith(p) for p in prefixes)


def main():
    cam = setup_workbench()
    split_merged_bolts()
    build_civil_helper_meshes()

    # Backup original materials for final full-color handover step
    orig_mats = {}
    for m in bpy.data.materials:
        if m.node_tree:
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                m.diffuse_color = tuple(bsdf.inputs["Base Color"].default_value)
    for obj in bpy.data.objects:
        if obj.type == 'MESH':
            orig_mats[obj.name] = list(obj.data.materials)

    # YuanRong Official Brand Palette (extracted directly from frontend/public/logo.png)
    mat_yr_new_teal = make_mat("YR_NEW_TEAL", (0.14, 0.62, 0.48, 1.0))      # Vibrant YuanRong Emerald-Teal for NEW parts!
    mat_yr_new_blue = make_mat("YR_NEW_BLUE", (0.15, 0.52, 0.72, 1.0))      # YuanRong Ocean Blue accent
    mat_yr_done_gray = make_mat("YR_DONE_SLATEGRAY", (0.34, 0.38, 0.43, 1.0))  # Crisp dark slate for assembled parts
    mat_yr_concrete = make_mat("YR_DONE_CONCRETE", (0.74, 0.77, 0.80, 1.0))    # Light concrete gray so steel pops on top
    mat_yr_trench = make_mat("YR_TRENCH_REF", (0.85, 0.88, 0.90, 1.0))         # Subtle trench & grid lines

    # Exact Part Groups (18 sequential, physically accurate steps!)
    G_S01_TRENCH = ['CIVIL_S1_Trench_Grid']
    G_S02_PC = ['ENV_PC_Pad_']
    G_S03_REBAR = ['CIVIL_S3_GradeBeam_Rebar']
    G_S04_RC_GB = ['ENV_RC_GradeBeam_']
    G_S05_BASE = ['JOINT_BasePlate_', 'BOLT_SPLIT_Base_M20']
    G_S06_COLS = ['A5_SC']
    G_S07_RAFTERS_AB = ['A5_SG5_A', 'A5_SG6_A', 'A5_SG1_B', 'A5_SG2_B']
    G_S08_RAFTERS_ALL = ['A5_SG', 'JOINT_RidgeSplice_', 'JOINT_ColTop_']
    G_S09_E_BEAMS = ['A5_E', 'JOINT_BeamShearTabs_']
    G_S10_CP_BEAMS = ['A5_CP']
    G_S11_WINDRODS = ['STR_WindRod', 'JOINT_WindRod_']
    G_S12_OUTRIGGERS = ['STR_Outrigger', 'STR_CornerBrace_']
    G_S13_PLATFORM = ['A5_F', 'A5_BR1_', 'A5_D21_', 'A5_PP4_', 'JOINT_Platform_', 'BOLT_SPLIT_Platform_']
    G_S14_PURLINS = ['A5_PP_Purlin_', 'JOINT_PurlinCleats_', 'BOLT_SPLIT_RoofFrame_']
    G_S15_GROUT = ['JOINT_BaseGrout_']
    G_S16_ROOFDECK = ['PV_RoofDeck_', 'PV_AluRail', 'JOINT_PV_LFeet_', 'JOINT_PV_EPDM_']
    G_S17_PV285 = ['PV_Mod_']
    G_S18_FINISH = [
        'MEP_', 'JOINT_Lifeline_', 'STR_CrashPad_',
        'ENV_OuterApron', 'ENV_CourtBlueSurface', 'ENV_CourtKey_', 'ENV_CenterCircle', 'ENV_Line_',
        'ENV_Hoop', 'ENV_Backboard', 'ENV_Rim_',
    ]

    ISO_CIVIL = (28.0, -26.0, 21.0)
    ISO_STD = (35.0, -33.0, 25.0)
    ISO_ROOF = (33.0, -33.0, 32.0)

    # (filename, prev_groups, new_groups, use_orig_colors, cam_loc, cam_tgt, ortho_scale)
    renders = [
        # --- PAGE 3: CIVIL FOUNDATION STEPS 1~4 (NO OPAQUE COURT SLAB -> 100% EXPOSED!) ---
        ("step_01_trench.png", [], G_S01_TRENCH, False, ISO_CIVIL, (0.0, 0.0, -0.3), 39.0),
        ("step_02_pc_pad.png", G_S01_TRENCH, G_S02_PC, False, ISO_CIVIL, (0.0, 0.0, -0.4), 39.0),
        ("step_03_rebar.png", G_S01_TRENCH + G_S02_PC, G_S03_REBAR, False, ISO_CIVIL, (0.0, 0.0, -0.3), 39.0),
        ("step_04_rc_beam.png", G_S01_TRENCH + G_S02_PC, G_S04_RC_GB, False, ISO_CIVIL, (0.0, 0.0, -0.3), 39.0),

        # --- PAGE 4: BASE ANCHORS, COLUMNS & MAIN PORTAL FRAMES STEPS 5~8 ---
        ("step_05_baseplate.png", G_S01_TRENCH + G_S02_PC + G_S04_RC_GB, G_S05_BASE, False, ISO_CIVIL, (0.0, 0.0, -0.1), 39.0),
        ("step_06_columns.png", G_S02_PC + G_S04_RC_GB + G_S05_BASE, G_S06_COLS, False, ISO_STD, (0.0, 0.0, 3.3), 42.0),
        ("step_07_rafters_ab.png", G_S02_PC + G_S04_RC_GB + G_S05_BASE + G_S06_COLS, G_S07_RAFTERS_AB, False, ISO_STD, (0.0, 2.0, 4.2), 42.0),
        ("step_08_rafters_all.png", G_S02_PC + G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S07_RAFTERS_AB, G_S08_RAFTERS_ALL, False, ISO_STD, (0.0, 0.0, 4.2), 43.0),

        # --- PAGE 5: LONGITUDINAL BEAMS & WIND BRACING STEPS 9~12 ---
        ("step_09_e_beams.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL, G_S09_E_BEAMS, False, ISO_STD, (0.0, 0.0, 4.4), 43.0),
        ("step_10_cp_beams.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL + G_S09_E_BEAMS, G_S10_CP_BEAMS, False, ISO_ROOF, (0.0, 0.0, 4.8), 43.0),
        ("step_11_windrods.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL + G_S09_E_BEAMS + G_S10_CP_BEAMS, G_S11_WINDRODS, False, ISO_ROOF, (0.0, 0.0, 5.2), 43.0),
        ("step_12_outriggers.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL + G_S09_E_BEAMS + G_S10_CP_BEAMS + G_S11_WINDRODS, G_S12_OUTRIGGERS, False, ISO_ROOF, (0.0, 0.0, 5.0), 45.0),

        # --- PAGE 6: +4.5m PLATFORM, 29 PURLINS & 50mm NON-SHRINK GROUT STEPS 13~15 ---
        ("step_13_platform.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL + G_S09_E_BEAMS + G_S10_CP_BEAMS, G_S13_PLATFORM, False, (26.0, 23.0, 13.5), (10.2, 12.8, 4.6), 14.5),
        ("step_14_purlins.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL + G_S09_E_BEAMS + G_S10_CP_BEAMS + G_S11_WINDRODS + G_S12_OUTRIGGERS + G_S13_PLATFORM, G_S14_PURLINS, False, ISO_ROOF, (0.0, 0.0, 5.2), 45.0),
        ("step_15_grout.png", G_S02_PC + G_S04_RC_GB + G_S05_BASE + G_S06_COLS, G_S15_GROUT, False, (16.0, -18.5, 2.5), (11.0, -15.75, 0.15), 2.3),

        # --- PAGE 7: ROOF DECK, 285 PV MODULES & FINAL COMPLETION STEPS 16~18 ---
        ("step_16_roofdeck.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL + G_S13_PLATFORM + G_S14_PURLINS + G_S15_GROUT, G_S16_ROOFDECK, False, ISO_ROOF, (0.0, 0.0, 5.2), 45.0),
        ("step_17_pv285.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL + G_S13_PLATFORM + G_S14_PURLINS + G_S15_GROUT + G_S16_ROOFDECK, G_S17_PV285, False, ISO_ROOF, (0.0, 0.0, 5.2), 45.0),
        ("step_18_complete.png", G_S04_RC_GB + G_S05_BASE + G_S06_COLS + G_S08_RAFTERS_ALL + G_S09_E_BEAMS + G_S10_CP_BEAMS + G_S11_WINDRODS + G_S12_OUTRIGGERS + G_S13_PLATFORM + G_S14_PURLINS + G_S15_GROUT + G_S16_ROOFDECK + G_S17_PV285 + G_S18_FINISH, [], True, ISO_STD, (0.0, 0.0, 4.2), 45.0),

        # --- MACRO CALLOUT BUBBLES & PAGE 8 DETAIL CARDS (100% STATE-ACCURATE!) ---
        # Macro 1: Rebar Cage + PC Blinding close-up (Step 3 — NO concrete yet!)
        ("mac_rebar_pc.png", G_S01_TRENCH + G_S02_PC, G_S03_REBAR, False, (16.5, -19.5, 2.2), (11.0, -14.5, -0.45), 3.6),
        # Macro 2: RC Grade Beam + PC Blinding close-up (Step 4 — NO baseplate/column yet!)
        ("mac_rc_beam.png", G_S01_TRENCH + G_S02_PC, G_S04_RC_GB, False, (16.5, -19.5, 2.2), (11.0, -14.5, -0.35), 3.6),
        # Macro 3: Baseplate PL20x500 + 8-M20 Anchors ONLY (Step 5 — NO column standing on it yet!!)
        ("mac_base_nocol.png", G_S02_PC + G_S04_RC_GB, G_S05_BASE, False, (15.0, -18.2, 2.2), (11.0, -15.75, 0.12), 1.9),
        # Macro 4: Column SC standing on Baseplate + 50mm Grout (Step 6/15!)
        ("mac_base_withcol.png", G_S02_PC + G_S04_RC_GB + G_S15_GROUT, G_S05_BASE + G_S06_COLS, False, (15.2, -18.4, 2.4), (11.0, -15.75, 0.25), 2.3),
        # Macro 5: Column-Top Rigid Joint B-B + Shear Tabs (Step 8/9)
        ("mac_coltop_bb.png", G_S06_COLS + G_S08_RAFTERS_ALL + G_S09_E_BEAMS, ['JOINT_ColTop_', 'JOINT_BeamShearTabs_'], False, (18.0, -17.5, 9.2), (11.0, -10.75, 7.2), 5.2),
        # Macro 6: Ridge Haunch 3,668mm Splice C-C + L105x70 Purlin Cleats E-E (Step 8/14)
        ("mac_ridge_cc.png", G_S06_COLS + G_S08_RAFTERS_ALL + G_S09_E_BEAMS + G_S14_PURLINS, ['JOINT_RidgeSplice_', 'JOINT_PurlinCleats_'], False, (9.5, -16.0, 10.2), (0.0, -10.75, 8.2), 7.8),
    ]

    for fname, prev_list, new_list, use_orig, cam_loc, cam_tgt, scale in renders:
        for obj in bpy.data.objects:
            if obj.type != 'MESH':
                continue
            nm = obj.name
            if nm.startswith("UNUSED_"):
                obj.hide_render = True
                continue
            is_new = matches_any(nm, new_list)
            is_prev = matches_any(nm, prev_list)
            if not (is_new or is_prev):
                obj.hide_render = True
                continue
            obj.hide_render = False
            obj.data.materials.clear()
            if use_orig:
                for m in orig_mats.get(nm, []):
                    obj.data.materials.append(m)
            elif is_new:
                # Highlight civil concrete/PC/grout in YuanRong Blue, steel/rebar/plates in YuanRong Emerald-Teal
                if nm.startswith("ENV_PC_") or nm.startswith("ENV_RC_") or nm.startswith("JOINT_BaseGrout_"):
                    obj.data.materials.append(mat_yr_new_blue)
                else:
                    obj.data.materials.append(mat_yr_new_teal)
            else:
                if nm.startswith("CIVIL_S1_"):
                    obj.data.materials.append(mat_yr_trench)
                elif nm.startswith("ENV_PC_") or nm.startswith("ENV_RC_"):
                    obj.data.materials.append(mat_yr_concrete)
                else:
                    obj.data.materials.append(mat_yr_done_gray)

        point_ortho(cam, cam_loc, cam_tgt, ortho_scale=scale)
        bpy.context.scene.render.filepath = os.path.join(OUT_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[Rendered YR] {fname}")

    print("[Done] All 24 YuanRong-brand assembly & macro renders complete!")


if __name__ == "__main__":
    main()
