"""
Blender 5.3 Lego-Style Step-by-Step Illustration Renderer for 澎湖嵵裡國小風雨球場
Opens A5_Shili_SportCourt.blend and renders 10 crisp white-background 3D assembly
step images where NEW parts in each step are highlighted in bright LEGO-Orange
and previously assembled parts are rendered in clean architectural cool-gray/slate.
"""

import os
import math
import bpy
from mathutils import Vector

OUT_DIR = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_lego_renders"
os.makedirs(OUT_DIR, exist_ok=True)


def make_flat_mat(name, rgba, metallic=0.1, roughness=0.45):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = rgba
    if hasattr(mat, "metallic"):
        mat.metallic = metallic
    if hasattr(mat, "roughness"):
        mat.roughness = roughness
    if mat.node_tree:
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = rgba
            bsdf.inputs["Metallic"].default_value = metallic
            bsdf.inputs["Roughness"].default_value = roughness
    return mat


def setup_studio_render():
    scene = bpy.context.scene
    # Workbench Studio + Cavity + Outline gives crisp LEGO-manual architectural illustration look!
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = 'BOTH'
    scene.display.shading.show_object_outline = True
    scene.display.shading.object_outline_color = (0.12, 0.16, 0.22)
    scene.display.shading.show_shadows = True
    scene.display.shading.shadow_intensity = 0.28
    scene.render.film_transparent = False

    # Pure crisp white studio background
    world = scene.world or bpy.data.worlds.new("LegoStudioWorld")
    scene.world = world
    world.color = (0.98, 0.99, 1.0)
    if world.node_tree:
        bg = world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = (0.98, 0.99, 1.0, 1.0)
            bg.inputs[1].default_value = 1.0

    for obj in list(bpy.data.objects):
        if obj.type == 'CAMERA':
            bpy.data.objects.remove(obj, do_unlink=True)

    cam_data = bpy.data.cameras.new("LegoCam")
    cam_data.lens = 38.0
    cam_obj = bpy.data.objects.new("LegoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def point_camera(cam_obj, loc, target, lens=38.0):
    cam_obj.data.lens = lens
    cam_obj.location = Vector(loc)
    direction = Vector(target) - cam_obj.location
    rot_quat = direction.to_track_quat('-Z', 'Y')
    cam_obj.rotation_euler = rot_quat.to_euler()


def matches_any(name: str, prefixes: list) -> bool:
    return any(name.startswith(p) for p in prefixes)


def main():
    cam = setup_studio_render()

    # Backup original materials & sync their diffuse_color from Principled BSDF so Workbench renders original colors too
    orig_mats = {}
    for m in bpy.data.materials:
        if m.node_tree:
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                m.diffuse_color = tuple(bsdf.inputs["Base Color"].default_value)
    for obj in bpy.data.objects:
        if obj.type == 'MESH':
            orig_mats[obj.name] = list(obj.data.materials)

    mat_highlight = make_flat_mat("LEGO_HIGHLIGHT_ORANGE", (0.98, 0.34, 0.02, 1.0), metallic=0.10, roughness=0.35)
    mat_assembled = make_flat_mat("LEGO_ASSEMBLED_COOLGRAY", (0.52, 0.60, 0.70, 1.0), metallic=0.20, roughness=0.45)
    mat_context = make_flat_mat("LEGO_CONTEXT_LIGHT", (0.84, 0.88, 0.91, 1.0), metallic=0.0, roughness=0.85)

    # Group prefixes by construction step
    G_COURT_CTX = ['ENV_OuterApron', 'ENV_CourtBlueSurface', 'ENV_CourtKey_', 'ENV_CenterCircle', 'ENV_Line_']
    G_S1_CIVIL = ['ENV_PC_Pad_', 'ENV_RC_GradeBeam_']
    G_S2_BASE = ['JOINT_BaseGrout_', 'JOINT_BasePlate_', 'JOINT_HexBolts_']
    G_S3_COLS = ['A5_SC']
    G_S4_RAFTERS = ['A5_SG', 'JOINT_RidgeSplice_', 'JOINT_ColTop_']
    G_S5_TIEBEAMS = ['A5_E', 'A5_CP', 'JOINT_BeamShearTabs_']
    G_S6_BRACING = ['STR_WindRod', 'JOINT_WindRod_', 'STR_Outrigger', 'STR_CornerBrace_']
    G_S7_PLATFORM = ['A5_F', 'A5_BR1_', 'A5_D21_', 'A5_PP4_', 'JOINT_Platform_']
    G_S8_PURLINS = ['A5_PP_Purlin_', 'JOINT_PurlinCleats_']
    G_S9_FINISH = [
        'PV_RoofDeck_', 'PV_Mod_', 'PV_AluRail', 'JOINT_PV_',
        'MEP_', 'JOINT_Lifeline_', 'STR_CrashPad_',
        'ENV_Hoop', 'ENV_Backboard', 'ENV_Rim_',
    ]

    steps = [
        # (filename, visible_prev, visible_new, use_original_colors, cam_loc, cam_target, lens)
        (
            "step_00_cover.png",
            G_COURT_CTX + G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S6_BRACING + G_S7_PLATFORM + G_S8_PURLINS + G_S9_FINISH,
            [],
            True,
            (31.0, -29.0, 21.0), (0.0, 0.0, 4.2), 36.0,
        ),
        (
            "step_01_civil_gradebeam.png",
            G_COURT_CTX,
            G_S1_CIVIL,
            False,
            (28.0, -25.0, 17.5), (0.0, 0.0, 0.5), 38.0,
        ),
        (
            "step_02_baseplate_anchors.png",
            G_COURT_CTX + G_S1_CIVIL,
            G_S2_BASE,
            False,
            (24.0, -22.0, 14.0), (0.0, 0.0, 0.8), 40.0,
        ),
        (
            "step_03_columns_sc.png",
            G_COURT_CTX + G_S1_CIVIL + G_S2_BASE,
            G_S3_COLS,
            False,
            (30.0, -27.0, 18.0), (0.0, 0.0, 3.6), 38.0,
        ),
        (
            "step_04_rafters_sg_ridge.png",
            G_COURT_CTX + G_S1_CIVIL + G_S2_BASE + G_S3_COLS,
            G_S4_RAFTERS,
            False,
            (31.0, -28.0, 19.5), (0.0, 0.0, 4.6), 36.0,
        ),
        (
            "step_05_tiebeams_e_cp.png",
            G_COURT_CTX + G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS,
            G_S5_TIEBEAMS,
            False,
            (31.0, -28.0, 19.5), (0.0, 0.0, 4.8), 36.0,
        ),
        (
            "step_06_windrods_outriggers.png",
            G_COURT_CTX + G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS,
            G_S6_BRACING,
            False,
            (26.0, -26.0, 26.0), (0.0, 0.0, 6.2), 36.0,
        ),
        (
            "step_07_platform_45m.png",
            G_COURT_CTX + G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S6_BRACING,
            G_S7_PLATFORM,
            False,
            (22.0, 18.0, 10.5), (10.5, 11.5, 4.6), 45.0,
        ),
        (
            "step_08_purlins_29rows.png",
            G_COURT_CTX + G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S6_BRACING + G_S7_PLATFORM,
            G_S8_PURLINS,
            False,
            (31.0, -28.0, 23.0), (0.0, 0.0, 5.8), 36.0,
        ),
        (
            "step_09_roof_pv_mep_done.png",
            G_COURT_CTX + G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S6_BRACING + G_S7_PLATFORM + G_S8_PURLINS,
            G_S9_FINISH,
            True,
            (31.0, -29.0, 21.0), (0.0, 0.0, 4.4), 36.0,
        ),
        # Macro Detail Close-up: Ridge Splice C-C & ColTop B-B
        (
            "detail_ridge_coltop.png",
            G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S8_PURLINS,
            ['JOINT_RidgeSplice_', 'JOINT_ColTop_', 'JOINT_PurlinCleats_'],
            False,
            (6.5, -13.5, 7.6), (0.0, -10.5, 8.2), 50.0,
        ),
    ]

    for fname, prev_list, new_list, use_orig, cam_loc, cam_tgt, lens in steps:
        for obj in bpy.data.objects:
            if obj.type != 'MESH':
                continue
            nm = obj.name
            is_new = matches_any(nm, new_list)
            is_prev = matches_any(nm, prev_list)
            is_ctx = matches_any(nm, G_COURT_CTX)
            if not (is_new or is_prev):
                obj.hide_render = True
                continue
            obj.hide_render = False
            obj.data.materials.clear()
            if use_orig:
                for m in orig_mats.get(nm, []):
                    obj.data.materials.append(m)
            elif is_new:
                obj.data.materials.append(mat_highlight)
            elif is_ctx:
                obj.data.materials.append(mat_context)
            else:
                obj.data.materials.append(mat_assembled)

        point_camera(cam, cam_loc, cam_tgt, lens=lens)
        out_path = os.path.join(OUT_DIR, fname)
        bpy.context.scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"[Rendered] {fname}")

    print("[Done] All 11 LEGO manual illustrations rendered!")


if __name__ == "__main__":
    main()
