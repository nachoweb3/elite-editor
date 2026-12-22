<p align="center"><img src="docs/brand/elite-editor.svg" alt="Elite Editor — Created totally free by @nacho_web3. Innovation is our flag." width="100%"></p>

<p align="center"><img src="docs/demo.gif" alt="Elite Editor demo" width="100%"></p>

<p align="center"><strong>A local-first video editor with a timeline you control and an AI assistant you can review.</strong></p>
<p align="center"><a href="README.es.md">Español</a> · <a href="#quick-start-windows">Quick start</a> · <a href="docs/GETTING_STARTED.es.md">First-edit guide / Guía</a> · <a href="docs/ARCHITECTURE.md">Architecture</a> · <a href="docs/ROADMAP.md">Roadmap</a> · <a href="CONTRIBUTING.md">Contribute</a></p>

## Preview

<p align="center"><img src="docs/screenshot.png" alt="Elite Editor landing page" width="100%"></p>


## Elite Editor Studio for Windows

The Studio beta combines automatic editing, multipart recording import and manual timeline review in one local workspace. [Download the Windows ZIP](https://github.com/nachoweb3/elite-editor/releases/tag/v0.3.0-beta.5) or [build from the Studio source](studio/README.md). Studio uses a local account to keep projects on your machine.

The OpenCut-based editor below also runs independently. It includes browser-local projects, native timeline features and an optional local processing backend. Both offer free local editing. Optional external generation uses your own provider key and may incur provider charges.

## What you can do

- **Edit on a real timeline:** media, video/audio tracks, text, trimming, splitting and keyframes through the adapted OpenCut editor.
- **Animate zoom with diamonds:** save scale/position keyframes, move the playhead, focus a canvas zone and save the next frame. Native project animation, with editable curves and undo. One-click slow push-in/pull-out, pans and a playhead punch-in.
- **Style editable text:** 20 title, lower-third, tutorial, quote and manual-caption presets, with editable content and duration.
- **Ask for an edit, then review it:** improve an instruction, inspect before/after settings and proposed cuts, and apply the exact reviewed plan. Expired or stale plans are rejected.
- **Instructions work without a model:** a deterministic Spanish/English interpreter handles explicit cuts ("quita del 1:05 al 1:30", "remove the last 10 seconds") and common adjustments (contrast, exposure, black & white, zoom, music, captions, voice cleanup, beauty). With Ollama, explicit cuts still use the exact rules and an invalid model plan falls back to them instead of failing.
- **Edit by text:** read the transcript, play any phrase from the original, cut or restore it, search it, and download SRT/VTT/plain-text captions of the current montage without rendering.
- **Remove filler words and stutters** ("eh", "mmm", "que que", "vamos a vamos a") after previewing how many and how many seconds.
- **Live progress and cancellation:** analysis, transcription and render report real percentages; Cancel stops the FFmpeg/Python process tree immediately.
- **Engine status:** the assistant shows what works on this machine (FFmpeg, transcription, local AI, face tracking, NVENC) and how to fix the rest; `npm run doctor` prints the same checklist.
- **Montage map and stats:** a strip of the original showing what is kept (click to listen), before/after duration, words per minute, speech share and longest pause.
- **Word-level cuts and transcript fixes:** cut single words, correct a phrase inline, or find & replace across the transcript (optionally remembered for future transcriptions).
- **Pacing:** shorten long pauses automatically while keeping natural breathing room.
- **Export and publish:** approve the proposal, pick the output format (YouTube, Reels, TikTok, Shorts, 4K), render and download MP4/SRT/ASS, create a thumbnail from any frame, and get titles, description, hashtags and YouTube chapters ready to copy (local rules or local AI).
- **Short-form captions:** choose 1–5 words per caption when bringing captions to the timeline.
- **Xeno interface:** a custom glass-and-neon design language with HUD corners, auroras, a luminous playhead and energy buttons, built on system fonts (no downloads) and honouring reduced motion.
- **Analyze locally:** silence detection with FFmpeg, optional Whisper transcription and optional Ollama-assisted editing.
- **Bring proposed cuts into the timeline:** import editable cuts and captions. Applying an enhanced source preserves linked clip timing and layers.
- **Improve the source:** optional local facial retouching, noise reduction and voice normalization. Keep the original and switch back.
- **Control the finish manually:** video denoise/sharpen, voice-noise reduction, high-pass and loudness controls; 14 beauty controls including bidirectional feature sizing. These are classic local filters and bounded warps, not a claim of generative restoration or guaranteed wrinkle removal.
- **Illustrate explanations:** review locally generated stickman concepts, remove unsuitable ones and render them as overlays or inserted segments.
- **Use bundled creative tools:** 10 GPU effects including chroma key, nine entrance/exit presets (entrance, exit or both, eased or linear, relative to the clip's own position) and 188 bundled CC0 audio files (100 interface sounds, 85 jingles and three ambient variants).
- **Find audio faster:** category filters, duration sorting, author/collection search and browser-local favorites.
- **Generate optional assets:** the Open Generative AI catalog adapter exposes selected image/video models through MuAPI. Local editing does not require a provider key.

The universe artwork above is brand artwork, not an application screenshot. We do not publish private project screenshots or claim features that have not been validated.

## Quick start (Windows)

Requirements: **Node.js 22+**, Git, **Bun 1.2.18** (or the `npm exec` command below), and **FFmpeg + ffprobe on PATH** for processing and audio registration. Use a modern browser with the media/GPU features required by OpenCut. Windows is the development target; other platforms are not yet release-tested.

```powershell
git clone https://github.com/nachoweb3/elite-editor.git
cd elite-editor
npm ci
npm exec --yes --package=bun@1.2.18 -- bun install --cwd vendor/opencut-classic --frozen-lockfile
npm run setup
npm run dev
```

Open **http://127.0.0.1:5181/projects**. After installation, `ELITE_EDITOR.cmd` starts the same editor. Keep the terminal running.

`npm run setup` creates local data directories and registers bundled audio using ffprobe. It preserves existing settings and projects. If FFmpeg is missing, install it and rerun setup. No AI models are downloaded by setup.

### Your first edit

1. Create a project from **Mis proyectos** and import a video into **Medios** for manual editing.
2. For assistance, select **Asistente IA**, upload/link an original recording and run analysis. AI workers require the optional setup below.
3. Review the proposed edit. **Añadir cortes y subtítulos a la timeline** appends editable clips; native Undo reverses the import.
4. Add text, effects or audio and export through the editor. Start with a short clip while evaluating the alpha.

UI language is currently primarily Spanish, with some inherited English labels.

### Optional local AI

Install Python 3.11, then create an isolated environment:

```powershell
py -3.11 -m venv runtime/venv
runtime/venv/Scripts/python.exe -m pip install -r requirements.txt
node scripts/model.mjs tiny
npm run doctor
```

`medium` is an explicit larger download: `node scripts/model.mjs medium`. The worker uses the installed model; it does not silently download weights. `ELITE_PYTHON` can point to another Python executable. An existing portable installation at `runtime/python/python.exe` is also supported.

For model-assisted prompt editing, install [Ollama](https://github.com/ollama/ollama), then explicitly pull `qwen3:4b-instruct-2507-q4_K_M`. Ollama is expected at `127.0.0.1:11434`; override with `ELITE_OLLAMA_URL` and `ELITE_OLLAMA_MODEL`. Without Ollama, instructions use the local rule interpreter. `config/studio.json` accepts `"promptEngine": "auto" | "ollama" | "rules"` and `"fillers": ["o sea", ...]` for extra filler words. Without Python, renders still work and facial retouching is skipped with a notice. Facial retouching additionally requires the [MediaPipe Face Landmarker model](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker#models) saved as `models/face_landmarker.task`. These downloads are optional and have their own terms and hardware requirements.

Auto-Editor is optional at `runtime/auto-editor.exe`; FFmpeg provides fallback silence cuts. The old Diffusion adapter is retained for source compatibility but its external application is not bundled or part of the supported setup.

## What runs where

| Component | Responsibility |
|---|---|
| `vendor/opencut-classic/apps/web` | Main Next.js editing interface on `127.0.0.1:5181` |
| `vendor/opencut-classic/rust` | Rust/WASM core, rendering and custom GPU effect shaders |
| `server` | Local Node API and job orchestration on `127.0.0.1:4310` |
| `workers` | Optional Python transcription, face processing and stickman drawing |
| `resources` | Bundled CC0 sound library with license files |
| `web` | Earlier editor retained for compatibility; `npm run dev:legacy` |

The main UI proxies `/nacho-api` to the local backend. Timeline projects and media use browser IndexedDB/OPFS; backend recordings/jobs live on disk. **Do not clear site data or switch browser/origin without exporting/backing up your work.** These are distinct storage systems, not cloud synchronization.

## Current boundaries

- **Two render paths:** browser timeline export and FFmpeg processing. Cuts/captions transfer; arbitrary timeline layers do not round-trip to FFmpeg.
- **Stickman and backend camera moves:** composed in backend renders, not yet imported as editable native layers/keyframes.
- **Entrance/exit animations are not cross-dissolves** between overlapping clips.
- **Chroma key is not AI person segmentation.** Facial processing still needs evaluation with real movement and occlusions.
- Long-recording performance, browser export reliability and recovery need broader real-world validation. Passing unit tests is not proof of a flawless 30-minute export.
- The backend is for **local, single-user use**. Do not expose it as a public multi-user service.
- The UI is based on archived OpenCut Classic; maintenance of this adaptation is the responsibility of this project. It is not an official OpenCut release.

## Development and checks

```powershell
npm test
npm run test:ui
npm run test:integration
npm run test:all
cd vendor/opencut-classic/apps/web
node scripts/build-content.mjs
node ../../node_modules/typescript/bin/tsc --noEmit
```

The DOM test mocks editor/media internals and checks command/UI behavior; it is not a browser playback test. The integration test uses FFmpeg and synthetic media. See [architecture and rebuilding WASM](docs/ARCHITECTURE.md).

## Help shape the editor

We want an excellent free local editor before adding optional hosted services. There are no billing components in this release. See the [roadmap](docs/ROADMAP.md) for the next integration and reliability milestones.

If this direction is useful, **star the repository**, try a short edit, and open an issue with reproducible steps. Useful bug reports, accessibility improvements, translations and small tested contributions are welcome. Never attach confidential recordings, API keys or private project files to public issues.

## License and credits

Elite Editor's original contributions are released under **MIT**. Third-party code, packages, assets and optional models retain their respective licenses. This is not a claim that every dependency is MIT or unrestricted for every use. Read [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Built with gratitude to **OpenCut**, **Open Generative AI**, **CTBot000/face-beautifier**, **Kenney**, **James Gargette / cinameng**, and the broader FFmpeg, Whisper, MediaPipe and Ollama communities.

**Created totally free by @nacho_web3 — Innovation is our flag.**
