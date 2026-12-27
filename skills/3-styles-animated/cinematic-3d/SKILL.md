---
name: cinematic-3d
description: "Build or upgrade a real 3D animation with modeled detail, surface-specific shading, camera choreography and a verified video export. Use for 3D product films, cinematic environments, moving subjects and optional matched before/after reveals."
---

# Cinematic 3D

Make a shot the viewer understands in motion. Deliver a rendered clip, editable scene, assets or source manifest, a representative frame and a reproducible build command. Follow the project’s queue, permissions and publishing boundaries. Preserve the previous version.

## Design from the closest view

Identify the subject, what it does, where it is, the one detail viewers should remember, duration, aspect ratio, fps, output size and available source rights. Infer missing creative choices from the brief. Source missing geometry by modeling it or using authorized assets. Pick a renderer appropriate to the scene and existing project. Keep the existing renderer for a revision unless it cannot achieve the shot.

Write three short cues with frame numbers and camera intent. Choose an establishing silhouette, a view that exposes surface or mechanical detail, and a payoff. For a continuous take these can be three points on one camera curve. Keep nearby, middle and distant forms moving at different apparent rates. Reserve negative space for required copy.

Start with a low-resolution layout. Verify true proportions, scale, camera frustum, horizon, occlusion and travel direction. For a subject that tracks or turns, store a shared pose function of time and derive camera target, light attachments, trail emission and shadow position from it. Check the fastest movement and closest approach before detailing.

## Build the detail in three scales

1. **Silhouette.** Change the actual form. Use changing cross sections, tapers, bevels, cutouts, thickness and correct joints. Rotate the model into a profile and rear view. Check for intersecting parts, missing backs, floating pieces and gaps at the full range of motion.
2. **Construction.** Separate materials by function. Give glass thickness and something to reflect, exposed metal directional highlights, coated surfaces a broad color response and tighter specular layer, matte surfaces softer highlights. Add real seams where parts join. Use normals or displacement for repeated relief. UVs, procedural texture coordinates and roughness variation should follow the surface as it moves.
3. **Fine cues.** Add only details that survive the intended display size. Use edges that catch a light, small fasteners, narrow clearances, fiber or grain at a plausible scale. Mip, filter or remove high-frequency patterns that sparkle in motion. Inspect the nearest shot at native resolution and the whole sequence on a phone-sized sheet.

For a **product**, design reflection cards and a grounded contact shadow before tuning color. Sweep a highlight across a beveled edge with camera or light motion. For a **landscape**, establish distance with scale, overlapping silhouettes, light scattering and lower contrast at depth. Anchor textures in world space. For **moving machinery**, show a functional assembly and verify that exhaust, cables or moving surfaces have clearance. For **characters**, use articulated geometry and a fitted rig, preserve balance and contact, and check hand or foot placement throughout the action.

## Light and animate

- Pick a motivated key direction. Use fill for readable shadows, rim or background contrast for silhouette, and contact occlusion for weight. Check that reflections and shadows agree with the source position. Keep highlight detail before bloom or grading.
- Build motion in seconds, sampling the same timeline at preview and delivery fps. Ease into camera moves, leave a stable interval for the viewer to read the subject, and check continuity of position and velocity at joins. Apply motion blur to fast motion selectively. Keep copy sharp in a separate pass.
- Prefer the shortest move that reveals the form. If a tracking shot conceals the design, arc toward a three-quarter view and back. Keep the target and the intended screen position stable through the pivot.
- Inspect a short treated sample before the full pass. Check one adjacent-frame pair around the fastest change for aliasing, clipped geometry, exposure pumping and discontinuities. Add temporal or spatial samples where needed. A larger output cannot repair missing geometry.

## Optional comparison

Only include this sequence when the brief calls for a transformation. Build a distinct simple layout and a detailed scene. Match camera, lens, anchor, pose, animation clock and framing at the switch. Render both modes at one identical timestamp for proof. Introduce the workflow cue while the simple scene is moving, then reveal the full scene over about half a second and allow an unobstructed view. Label a staged demonstration honestly. A rendered layout does not establish how a model performs without assistance. Check that a product CTA points to something actually available.

## Optional Metal starter

For a procedural shot on Apple silicon, copy [the studio camera example](assets/product.metal) into the working folder. Replace the subject, stage and motion to fit the brief. Run [the renderer](scripts/render.py) with Python 3, swiftc, Metal, ffmpeg and ffprobe. Use fresh output paths. Prefix commands with the production queue where applicable.

```sh
python3 scripts/render.py assets/product.metal draft.mp4 --size 720x720 --fps 30 --frames 120
python3 scripts/render.py assets/product.metal layout.png --mode block --start 54 --size 1080x1080
python3 scripts/render.py assets/product.metal detail.png --mode hero --start 54 --size 1080x1080
```

The example is a four-second silent turntable. Use --mode hero for a finished-only shot. The sequence mode uses the shader’s own reveal times. Set frame count and camera timing together. Change aspect and reframe before an export. For 4K portrait use --size 2160x3840. Render at native resolution and derive the smaller copy from the high-resolution frames.

The Swift runner passes width, height, time in seconds and mode (sequence 0, block 1, hero 2) in float4 buffer 0. Write packed RGBA8 to buffer 1. Override --kernel for a different entry point. A scene that precomputes a scalar field may specify --prepare NAME --field WIDTHxHEIGHT for texture 0. The optional initializer runs just once. The sample uses signed distances. Keep steps conservative after anisotropic scaling, use finite differences for normals, cap intersections at opaque depth and keep the near bound outside the model. For other engines carry over the art direction, comparison and QA independently of this runner.

## Sound and titles

When using the FavStash pack, pair this skill with `edit-video` for the cut, audio and delivery checks. For a narrated shot, time one short phrase to each visible change. Show the detail as the viewer hears its name. Place any labels in the reserved space, outside player controls. Keep a clean copy without labels. Use original or licensed sound, duck effects under speech, then listen to the encoded mix on a phone. Keep silent shots silent when requested.

## Finish

Keep the clean render available until review. Add titles and event-synced audio only as requested. Verify the final mux, especially after any mix or resize. Probe duration, dimensions, fps, frame count and streams, decode the whole file and inspect the first, closest, fastest, transition and last frames. Review crops on target screens. Deliver paths, measured times, what was tested and remaining limitations. Separate technical validation from creative and publication approval.
