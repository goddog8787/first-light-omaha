# First Light · Neptune Vanguard

The playable WebGL campaign uses 17 artist-supplied Tripo models in v65 (asset tag `vanguard65`). The original ten are listed below. Each GLB contains quantized geometry and a base-color WebP. The mid-distance uniforms load normal maps separately. The close-up models include material maps.

| Model | Use |
| --- | --- |
| U.S. soldier and German soldier | Separate uniforms, procedural running and firing poses, and carried props anchored to two hand landmarks on each mesh. Auto uses 36,000 and 32,000 triangles up close with 2K base colour. The middle tier uses 11,500 and 10,800 triangles and the distant tier uses 2,000 each. |
| Higgins LCVP | Seven boats share the hull, with twelve passengers in two files on each boat. The bow opening fits an animated ramp. Rapier controls the landing. Three further mission boats share the hull and have their own cargo, lights, flags, waves and scripted routes. |
| M4 Sherman and Kübelwagen | The Sherman wreck supplies health, ammunition and a single flare. The damaged car is farther inland. |
| M2 mortar | Scenery near the inland casemate. |
| Concertina wire | Five sections lower when the engineer event opens the passage. |
| Curved sandbags, dragon’s teeth and Czech hedgehogs | Repeated shore and ridge obstacles. |

## v59 · Seven additional Tripo models

These GLBs in `assets/tripo/` add nine scenery instances to the WebGL campaign. They use the existing scenery loader and embedded materials. They add no collision, item pickups or mission triggers. Triangle counts are per GLB, taken from the indexed `Close` mesh.

| Model | File | Use | Triangles |
| --- | --- | --- | ---: |
| Stretcher team | `medics.glb` | Two medics carrying a casualty toward the western aid tent. | 49,972 |
| Grounded fighter | `fighter.glb` | Aircraft wreck on the western beach, visible on approach. | 56,816 |
| Ruined house | `house.glb` | Damaged building on the eastern rise, facing the beach. | 102,920 |
| Landing ship, tank (LST) | `lst.glb` | Anchored offshore beyond the incoming cable boat. | 110,712 |
| Vehicle convoy | `convoy.glb` | Parked vehicles east of the pier ramp, separate from the mission boats. | 82,048 |
| Field gear | `gear.glb` | Three scattered equipment piles sharing one instanced mesh. | 49,850 |
| Medical tent | `tent.glb` | Aid station inland of the western seawall, with the entrance facing the beach. | 60,290 |

## v65 · Beach resupply and opening visibility

- Two unarmed porters reuse the U.S. infantry batches and follow separate footpaths from the second landing craft to the eastern sea wall. One instanced draw renders the procedural cases. A blast within 9 m makes them lower the cases and shield their heads for one second.
- A blast within 15 m makes the two medics lean in and lower the stretcher for one second. The original gait clock continues through the reaction.
- The opening prioritizes the fighter download during play. A temporary aircraft silhouette and smoke identify the wreck until the textured model is ready. The convoy exhaust is broader and denser at the ramp.
- The model count stays at 17. This update adds no GLB, texture or external dependency.

## v64 · Pier crews, swell and equipment

The fourth and sixth LCVPs retain their twelve passengers. The file facing the pier crouches while the other file keeps watch. Staggered berths and reduced independent sway separate the helmet silhouettes without changing shore movement or combat.

Four wave samples drive the anchored LST. Its smoothed heave and roll targets are bounded at ±0.80 m and ±3.5°. Each equipment pile reacts to nearby blasts within 7 m (10 m for heavy shells), with 1.65 seconds between reactions. The upright pack flips through 540° and rests on its opposite face. A second impact returns it to its starting berth. Paper fragments use the existing particle batch. All models and texture downloads are unchanged.

## v63 · Visible motion across quality presets

The stretcher team, LST and vehicle idle motion retain a gentler cycle with camera shake disabled. Exhaust, window smoke, tile dust, sparks and pack reactions keep a minimum particle count on Fast and adaptive Auto. Nearby impacts move the existing pack mesh without changing collision or inventory. No new models, textures or loaders are required.

## v62 · Shore effects and approach

The grounded fighter is visible off the port bow during the approach. The stretcher team faces the tent entrance. The trucks idle with exhaust and low-light headlamps, while the upper window and roof of the damaged house release occasional smoke and debris. Nearby explosions roll the upright pack in each gear pile and scatter paper. The same integrated Tripo geometry and textures are used throughout. No new model downloads are needed.

## v61 · Field animation

The medics use synchronized vertex motion and pause near explosions. The tent uses a warm emissive spill and a wind-driven flap. The fighter emits smoke, flame and sparks. The LST follows the shared sea spectrum and carries low-light navigation and signal lights. These effects reuse the existing scenery, materials and particle system. The GLBs and triangle counts are unchanged.

The original coastal FBX is preserved in `assets/strand-props.glb`. As of v74, the two legacy obstacle variants use local steel beam and coiled wire geometry in `shore-steel.js`. The game no longer downloads the old prop bundle. The separate Tripo hedgehog, concrete teeth, gate wire and landing craft still use the original Tripo exports. Canvas and WebGL share the landing craft's deck and hull images.


## Development notes for this revision

The previous [build](https://github.com/goddog8787/relay-zero-nightport/tree/d0da009a39404e07412e99f6a2254398e6fb8114) already had the initial landing, ridge, settings, Tripo assets and Rapier integration. This revision adds the playable harbour sequence, opening signal, Veteran rules, high-detail character meshes, animated convoy, water reflections and end-of-run challenges. This is a revision comparison. The competition entry should also disclose any earlier foundation and its original creation date.

The character meshes were rebuilt from the supplied Tripo exports. Auto, High and Ultra can start loading the nearest detailed model at the title. Auto and High display up to four close-up instances per side. Ultra displays up to eight. Fast uses the two lighter tiers. The WebGL renderer reuses the hull and cargo geometry, and the signal and arrival logic also works in Canvas. The standing and moving poses use procedural deformation. Boat guidance uses authored curves, and the foam and reflected lights are shader effects.

[Compare the previous soldier mesh with the new close-up model](media/crew-comparison.webp)

OpenAI Codex assisted with programming, model processing, materials, testing and documentation. The harbour actions, individual characters and mission events are fictional.

## Dawn update

Built on [the playable convoy revision](https://github.com/goddog8787/relay-zero-nightport/tree/ff4d98b683b34c2662f3e53347af91154140e289). The supplied Tripo characters and landing craft remain in use. The renderer now shares the sea spectrum between vertex displacement and hull buoyancy. Spray is a GPU particle effect. The sky uses an offline procedural cloud bake and real-time sun, moon and reflection shading. The added visibility pass filters static Tripo scenery, and the load queue prioritizes the crew and landing craft. These changes use WebGL and the existing Rapier integration.

## Desktop edition

The supplied military topographic map was rendered from the FBX and its base-color texture with an orthographic camera in Blender. The pause screen pairs the resulting WebP with the live six-stage chapter log. No extra 3D map is loaded during play.

The original ten in-world models, including their extra mesh levels, share a 117,348-byte ambient occlusion file. The bake samples 36 hemisphere rays per vertex against the corresponding original game mesh. The browser uses normalized vertex colors for the effect, so instances reuse the same data. Missing entries default to neutral lighting. The ocean uses the same wave spectrum for the water, boat motion and squad wakes.

## Character close-ups

High and Ultra start from the supplied 50,000-triangle Tripo exports for each soldier. Curved edge refinement concentrates the extra 30,000 triangles around the face, helmet and hands. This smooths the silhouettes while preserving the original UVs. The two meshes share a separate 90,682-byte ambient occlusion bake. Ultra streams 4096 × 4096 base colour over the 2K fallback. High limits these meshes to four visible characters per side, Ultra to eight. Fast and Auto skip the new mesh and texture downloads on startup.

The animation and shadow passes use the same forearm weights. The comparison views use the game shader with a fixed studio camera and lights. The boat image shows the WebGL scene with the HUD hidden.

[Previous models](media/troops-old.jpg) · [Updated models](media/troops-new.jpg) · [Face detail](media/troops-faces.jpg) · [On board](media/troops-boat.jpg)


## Close scenery

High and Ultra stream seven sets of source geometry and material maps after the initial GLBs. The boat's fixed bow polygons are removed to leave the opening clear for the animated ramp. Each surface carries 24-ray baked vertex occlusion. The original meshes remain available for distant instances, Fast mode and browsers without gzip stream decoding. Auto requests only the higher-detail wreck and car geometry. The short URL parameter `?quality=ultra` previews Ultra for this visit.

| Scene object | Close triangles | Base colour | ORM |
| --- | ---: | ---: | ---: |
| Landing craft hull | 10,277 | 2048 | 768 |
| Tank wreck | 49,792 | 2048 | 768 |
| Damaged car | 48,858 | 2048 | 768 |
| Sandbag wall | 14,016 | 1536 | 768 |
| Steel obstacle | 14,230 | 1536 | 768 |
| Concrete block | 14,350 | 1536 | 768 |
| Wire | 14,060 | 1536 | 768 |

The flying aircraft and particle effects are procedural. The grounded fighter added in v59 is a separate ground model with engine effects. The game's shared clock synchronizes each flyover with a stereo engine pass. Run `node tests/surfaces.mjs` to verify the packed index buffers, bow clearance and texture containers.

## Tripo 3D Lab · Interactive Showcase

Open **Tripo 3D Lab** directly from the title screen to inspect the original 10 Tripo models in a dedicated WebGL2 PBR turntable stage before deploying:

- **Original collection**: `ally-detail` / `ally`, `guard-detail` / `guard` (with normal maps & baked AO), `craft`, `tank`, `car`, `mortar`, `wire`, `bags`, `steel`, and `teeth`.
- **LOD & inspection fidelity**: Automatically hides the `Distant` sub-mesh on multi-LOD models so close-up triangle/vertex telemetry and wireframe view reflect pure high-detail geometry.
- **Interactive studio controls**: Orbit/drag & scroll/pinch zoom, auto-turntable toggle, wireframe overlay, 3 lighting rigs (**Dawn**, **Moonlight**, **Studio**), bilingual EN/ZH captions, Armory deep-link, and deterministic WebGL resource disposal on dialog close.
