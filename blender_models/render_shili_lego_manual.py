"""
Blender 5.3 Transparent-Background Technical Illustration Renderer (1204.jpg Style)
Opens A5_Shili_SportCourt.blend and renders 9 crisp step-by-step assembly images
+ 2 detail callouts with:
  - Pure transparent background (film_transparent = True)
  - Charcoal dark-gray assembled steel (#2f333a)
  - Crimson/brick-red newly added parts (#b22828) — exact match to 1204.jpg!
  - Crisp black outlines & cavity shading
"""

import os
import math
import bpy
from mathutils import Vector

OUT_DIR = r"C:\Users\user\.gemini\antigravity\brain\9416a5ff-ea8f-4076-9bc5-cb9cec9c0fb8\scratch\shili_1204_renders"
os.makedirs(OUT_DIR, exist_ok=True)


def make_mat(name, rgba):
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = rgba
    if hasattr(mat, "roughness"):
        mat.roughness = 0.55
    if hasattr(mat, "metallic"):
        mat.metallic = 0.1
    return mat


def setup_workbench_transparent():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x = 900
    scene.render.resolution_y = 660
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.film_transparent = True

    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = 'BOTH'
    scene.display.shading.show_object_outline = True
    scene.display.shading.object_outline_color = (0.08, 0.08, 0.09)
    scene.display.shading.show_shadows = False

    for obj in list(bpy.data.objects):
        if obj.type == 'CAMERA':
            bpy.data.objects.remove(obj, do_unlink=True)

    cam_data = bpy.data.cameras.new("IsoCam")
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 40.0
    cam_obj = bpy.data.objects.new("IsoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def point_ortho(cam_obj, loc, target, ortho_scale=40.0):
    cam_obj.data.ortho_scale = ortho_scale
    cam_obj.location = Vector(loc)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def matches_any(name: str, prefixes: list) -> bool:
    return any(name.startswith(p) for p in prefixes)


def main():
    cam = setup_workbench_transparent()

    # Exact 1204.jpg palette: crimson-red new parts, charcoal assembled steel, pale concrete/ground
    mat_new_red = make_mat("STYLE1204_NEW_RED", (0.72, 0.15, 0.15, 1.0))
    mat_done_charcoal = make_mat("STYLE1204_DONE_CHARCOAL", (0.24, 0.26, 0.29, 1.0))
    mat_ground_ghost = make_mat("STYLE1204_GROUND_GHOST", (0.86, 0.88, 0.90, 1.0))

    G_COURT_CTX = ['ENV_OuterApron', 'ENV_CourtBlueSurface', 'ENV_Line_']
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

    # Isometric orthographic angle (classic technical manual / 1204.jpg look!)
    ISO_LOC = (36.0, -34.0, 26.0)
    ISO_TGT = (0.0, 0.0, 3.8)

    steps = [
        ("s1.png", G_COURT_CTX, G_S1_CIVIL, ISO_LOC, (0.0, 0.0, 0.0), 42.0),
        ("s2.png", G_COURT_CTX + G_S1_CIVIL, G_S2_BASE, ISO_LOC, (0.0, 0.0, 0.5), 42.0),
        ("s3.png", G_S1_CIVIL + G_S2_BASE, G_S3_COLS, ISO_LOC, (0.0, 0.0, 3.2), 42.0),
        ("s4.png", G_S1_CIVIL + G_S2_BASE + G_S3_COLS, G_S4_RAFTERS, ISO_LOC, ISO_TGT, 43.0),
        ("s5.png", G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS, G_S5_TIEBEAMS, ISO_LOC, ISO_TGT, 43.0),
        ("s6.png", G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS, G_S6_BRACING, (32.0, -32.0, 36.0), (0.0, 0.0, 5.5), 44.0),
        ("s7.png", G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S6_BRACING, G_S7_PLATFORM, (26.0, 22.0, 14.0), (10.0, 11.0, 4.8), 16.0),
        ("s8.png", G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S6_BRACING + G_S7_PLATFORM, G_S8_PURLINS, (34.0, -34.0, 32.0), (0.0, 0.0, 5.2), 45.0),
        ("s9.png", G_COURT_CTX + G_S1_CIVIL + G_S2_BASE + G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S6_BRACING + G_S7_PLATFORM + G_S8_PURLINS, G_S9_FINISH, ISO_LOC, ISO_TGT, 45.0),
        # Macro Detail Close-ups for Back Page & Callout Bubbles
        ("det_ridge.png", G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS + G_S8_PURLINS, ['JOINT_RidgeSplice_', 'JOINT_PurlinCleats_'], (10.0, -16.0, 10.5), (0.0, -10.5, 8.2), 8.5),
        ("det_coltop.png", G_S3_COLS + G_S4_RAFTERS + G_S5_TIEBEAMS, ['JOINT_ColTop_', 'JOINT_BeamShearTabs_'], (18.0, -18.0, 9.0), (11.0, -10.5, 7.0), 6.2),
        ("det_base.png", G_S1_CIVIL + G_S3_COLS, ['JOINT_BasePlate_', 'JOINT_BaseGrout_', 'JOINT_HexBolts_'], (15.0, -15.0, 2.2), (11.0, -10.5, 0.35), 2.4),
    ]

    for fname, prev_list, new_list, cam_loc, cam_tgt, scale in steps:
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
            if is_new:
                obj.data.materials.append(mat_new_red)
            elif is_ctx:
                obj.data.materials.append(mat_ground_ghost)
            else:
                obj.data.materials.append(mat_done_charcoal)

        point_ortho(cam, cam_loc, cam_tgt, ortho_scale=scale)
        bpy.context.scene.render.filepath = os.path.join(OUT_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[Rendered 1204-style] {fname}")

    print("[Done] All 12 transparent 1204.jpg-style renders complete!")


if __name__ == "__main__":
    main()
