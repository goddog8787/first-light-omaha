# FIRST LIGHT · Neptune Vanguard

[Play Chapter Zero](https://goddog8787.github.io/first-light-omaha/)

A fictional first-person chapter set on Omaha Beach, using original characters. Allow about 3–5 minutes. The tide closes after 15 minutes of active play. Pausing stops the clock.

## The landing

Hold Shift or the on-screen Brace button to steady the camera while approaching the beach. Choose Reduce camera shake to disable the additional roll, pitch and impact shake. A small gold diamond marks the lead boat. The interface starts in English and remembers your language selection.

- Answer the lead boat’s lamp to earn an early flare. Keep the marked boat in view while holding Signal.
- Follow the tide marker to the wreck, repel the shore guard and cross the seawall. Signal the engineers at the wire, then take the flag on the ridge.
- Follow the marker down the wooden ramp. The story continues at the pier.

## Two short, one long

Cole teaches the recognition signal on the way in. The last supply boat carries the medics the wounded need. Returning Ellis’s light changes the radio exchange and the field phone at roll call. Skipping the crossing still gives you a flare. Only an actual reply earns the signal star.

Reed is a rifleman who fires in the current battle. His later calls and the final roll depend on what happens to that same soldier. Open **Radio log** while paused or after the campaign to review the exchange. Callsigns and the log stay on your device. Restarting clears the log. The drill, quick assault and classic navigation campaign keep their original rules.

## Hold the pier

Answer the lead boat once from the radio. Ellis guides the boats while you cover the west beach, the eastern hut and then both flanks. When a group goes down quickly, the next attackers close the gap. Call for covering fire with T or the Cover button. The report breaks down each wave by time and kills. Campaign stars reward the opening signal, a personal kill in every wave and no regroups.

[Play the pier drill](https://goddog8787.github.io/first-light-omaha/?v=73&mode=pier) from the campaign button or select **Play the pier** after victory. This starts at the pier and keeps its own records. Earn one star per wave with a personal kill.

## Classic navigation

[Play the original signal missions](https://goddog8787.github.io/first-light-omaha/?v=73&classic=1) to use the following route.

1. The dispatch boat needs a channel. Answer its lamp, clear the quay and light the two offshore buoys in order.
2. The cable crew needs a working shore line. Get the reel from the end of the pier, carry it back and reconnect the signal post.
3. The stores boat faces a second wave of guards. Hold the pier, switch lanterns and guide the boat alongside.

Hold the signal on a boat for two seconds to give it a short burst of speed. The three stars reward answering the lead boat, keeping contact for at least 70% of each boat’s guidance time, and finishing without regrouping. Each difficulty keeps a separate best time on the device. Switch on Veteran before starting a new run for four shore guards and three ridge guards, slower health recovery and a narrower signal window.

## Controls

| Action | Desktop | Phone |
| --- | --- | --- |
| Move and look | WASD and mouse or arrow keys | Left joystick and right-side swipe |
| Fire | Left click or F | Hold Fire and drag to turn |
| Aim | Hold right mouse or toggle Q | Tap Aim |
| Crouch | C or Left Ctrl | Crouch |
| Jump / reload | Space / R | Jump / Reload |
| Frag grenade | G or Frag badge | Frag |
| Naval Barrage (at 100%) | B or Barrage badge | Barrage |
| Swap weapon kit | 1–3 or Kit pill | Kit pill |
| Brace | Hold left Shift | Hold Steady |
| Use flare | X | Flare |
| HUD-free photo | P | Save still in Pause |
| Signal or use a station | Hold E | Hold the indicated button and drag to turn |

Open Settings to select English or Traditional Chinese, dawn or moonlit lighting, graphics quality, sensitivity, gyroscope, and joystick size, offset or reach. Customize touch controls to drag and resize individual buttons. Layouts are saved on the device.

The game uses Three.js, instanced Tripo models and Rapier boat, cargo and player physics. A Canvas renderer is available when WebGL 2 cannot run. To play a downloaded build, extract the ZIP, run `python -m http.server 8000` in its folder and open `http://localhost:8000`.

The automated mission checks run with Node 22.18 or later using `node tests/mission.mjs`. They cover movement, impacts, combat objectives, interrupted signals, cable progress, harbour arrivals and the time limit.

See vendor/LICENSE, vendor/rapier/LICENSE and TRIPO.md for licenses and asset credits.

## Dawn renderer

[Landing](media/dawn-crossing.jpg) · [Sea before](media/previous-sea.jpg) · [Sea after](media/dawn-sea.jpg) · [Moonlight](media/moon-sea.jpg)

These are direct captures from the WebGL renderer with the HUD hidden. The comparison uses one camera, time and graphics preset. During a run, open Pause and select **Save HUD-free photo** to download a PNG at the current rendering resolution.

Turn on **Show FPS and resolution** in Settings to inspect performance on your device. Auto lowers the internal pixel count after a sustained slowdown and restores it after a longer stable period. High preserves the near character meshes and allows just one scaling step. The controls and text stay at the screen's CSS resolution.

### Rendering checks

The figures below show work submitted to WebGL in the same scripted Chromium scene, at 800 × 420 with High selected, after the models loaded. These samples come from two successive views without a new shadow refresh. They describe draw workload. Frame rate and loading on physical devices will vary.

| View | Previous draws | Dawn draws | Previous triangles | Dawn triangles |
| --- | ---: | ---: | ---: | ---: |
| Landing craft | 126 | 78 | 1,155,391 | 936,945 |
| Looking out from the pier | 44 | 24 | 381,779 | 166,178 |

Run `node tests/performance.mjs` for frame pacing, asset queue, visibility and wave checks. The baked hemisphere in `assets/dawn.webp` can be rebuilt with `tools/bake-clouds.cpp`. There is no native code dependency in the browser.

## Desktop edition

[Main screen](media/desktop-title.jpg) · [Shore gameplay](media/desktop-shore.jpg) · [Mission log](media/mission-log.jpg)

Press Enter on the title screen to start. Hold the right mouse button to aim and press the left button to fire. If pointer lock is unavailable, drag with the middle button to look around or use the arrows. Press Esc or Tab during play to pause and review the six stages in the mission log. The compass uses the chapter's fictional coastline as its reference. The folded map is an illustration of the mission, not a navigational chart.

For integrated graphics, try High FPS. Auto can switch between two water and terrain index buffers when frame time stays high. Both buffers use the same vertex attributes. The collision surface, input and mission clock are independent of this setting. The desktop High FPS shadow map is 512 × 512. High can use 2048 × 2048.

### Desktop rendering workload

Chromium, 1280 × 720, High FPS, matching scripted cameras, frames between shadow updates. These are triangle submissions from Three.js, not measured frame rates. The ship, surf and pier views use fixed camera positions for comparison.

| View | Previous triangles | Desktop edition |
| --- | ---: | ---: |
| Landing craft | 632,862 | 464,115 |
| Open water | 166,178 | 95,898 |
| Surf | 227,680 | 156,968 |
| Inland | 431,468 | 324,876 |
| Moonlit sea | 166,178 | 95,898 |

The title art is a render of the actual scene with a separate camera. The game runs in Three.js with WebGL 2 and Rapier. No streaming service or model generation API is required. Barlow Condensed is distributed under the SIL Open Font License in assets/Barlow-OFL.txt.

## Seawall and Ultra update

[Previous wall](media/seawall-before.jpg) · [Corrected wall](media/seawall-after.jpg) · [Ultra at night](media/seawall-ultra.jpg)

All three images use the same camera at 58.2 seconds of simulated chapter time. The first two use Auto. The third shows Ultra. The guard on the right previously stood inside the wall. Actors now use a shared corner graph and a margin around solid scenery. Run `node tests/footpaths.mjs` to check the positions of both groups through the crossing, the seawall and the ridge. The test checks character origins against expanded footprints, not every animated vertex.

Select Settings → Graphics → Ultra for higher internal resolution, closer shadow updates, extra material detail and more high-detail characters. The renderer filters the sky for indirect lighting on devices with floating-point color buffers. The maximum pixel budgets are 8,294,400 on desktop and 3,686,400 on touch displays. Actual resolution depends on the viewport, device pixel ratio, GPU limits and frame pacing. Auto remains the default.

## Mobile model streaming

High and Ultra share five compressed opening models in `assets/packed` (3,687,532 bytes combined). Auto uses smaller portraits. The title can prepare the crew, hull and nearest portrait while idle. Data Saver and 2G skip speculative requests. The original GLBs remain available if the local meshopt decoder or a compressed asset fails. No CDN is required.

The nearest characters retain their detailed colour pass. Shadows reuse the animated medium meshes. On touch displays, sustained slow or uneven frames reduce internal resolution in steps and slow down shadow refresh. Sustained recovery restores resolution. High and Ultra keep the selected material and character tiers.

Run `node --test tests/*.mjs` with Node 22.18 or newer. To regenerate the compressed GLBs after replacing a source, install meshoptimizer 0.24.0 in a build workspace and run `node tools/pack-opening.mjs`. The browser decoder and its MIT license are in `vendor/meshopt`. The opening test checks vertex data, triangle winding, images, prefetch reuse, shadows and mobile frame pacing.

## Tripothon S1.5 · Chapter Zero

- **Track & Playtest Hook**: *Game Jam: Chapter Zero* — an immediately playable 3–5 minute vertical slice in pure WebGL2 / optional WebGPU post-FX (plus **Quick Assault** endless wave mode), running zero-install in desktop and mobile browsers with full English / Traditional Chinese parity.
- **Tripo 3D Lab (Best Use of Tripo)**: Open the title-screen **Tripo 3D Lab** studio to orbit, zoom, relight (`Dawn`, `Moonlight`, `Studio`), inspect wireframes, and audit triangle/vertex counts across all 10 locally baked Tripo GLB assets (`ally-detail`, `guard-detail`, `craft`, `tank`, `car`, `mortar`, `wire`, `bags`, `steel`, `teeth`).
- **Tactical Crouch, Naval Barrage & Quick Assault Modifiers**: Press `C` / `Ctrl` to crouch behind seawalls and beach obstacles (lower camera profile, tighter hipfire spread, dampened recoil, reduced incoming damage). Build fleet charge through hits, bunker takedowns, and objective captures, then press `B` at 100% to pop orange-red signal smoke and call a 3-shell battleship broadside with plunging tracer arcs and synthesized whistle/impact audio. Quick Assault waves escalate through **First Wave**, **Crossfire (×1.25)**, **Fortified (×1.25)**, and **Counterattack (×1.5)** modifiers.
- **Shareable Commendation Card & HUD-Free Capture**: Press `P` anytime in-game for an instant HUD-free battle still (with shutter foley), or click **Save share card** on the debrief screen to export a bespoke `1200×630` PNG Commendation Share Card.
- **Beyond Chapter Zero & Respectful Design**: Full-campaign planning continues toward *Chapter One: Cliffside Battery & Night Linkup* (climbing the Pointe battery, coastal radar disable, and hedgerow linkup). All combat remains intentionally zero-gore in line with the Better World ethos—focusing on coordination, Aldis lamp signaling, cover discipline, and saving stranded transports under a rising tide.
- **Foundation & AI Disclosure**: Built atop the static Three.js + Rapier WASM + WebGL2/WebGPU engine in this repository with offline self-contained ZIP compatibility (no external CDNs). 3D assets were authored via Tripo 3D pipelines; gameplay systems, shaders, spatial procedural WebAudio, tests, and documentation were crafted with AI pair-programming assistance and verified end-to-end in Node and Playwright.
