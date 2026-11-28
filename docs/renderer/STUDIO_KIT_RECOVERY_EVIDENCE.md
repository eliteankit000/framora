# FRAMORA — `studio-kit.zip` & Candidate Renderer Recovery Evidence

**Operation ID:** `FR-RENDERER-RECOVERY-001`  
**Inspection Date:** 2026-11-28  
**Execution Policy:** Zero extraction and zero execution of discovered archives/scripts; static inspection + SHA-256 verification only.

---

## 1. Search Scope & Limitations

- **Locations Searched:** Canonical app repo (`...\framora\framora`), parent `FRAMORA` nested folders, `storage/assets/packages/` (`104` files), `C:\Users\LAPTOP WORLD\Downloads\`, `Downloads\Zip\`, `Downloads\SKILLS\`, `C:\Users\LAPTOP WORLD\.claude\skills\`, `C:\Users\LAPTOP WORLD\AppData\Local\Claude-3p\`, `AppData\Roaming\Microsoft\Windows\Recent\`, entire `$env:USERPROFILE`, and Windows Recycle Bin `C:\$Recycle.Bin\S-1-5-21-2046048587-882876777-2653609343-1001\`.
- **Search Limitations:** External cloud storage (Google Drive) and email attachments outside the local filesystem were not accessible in this read-only local investigation.

---

## 2. Forensic Finding: What the Recovered `studio-kit.zip` Actually Is

An archive literally named `studio-kit.zip` and a matching unpacked folder were located in local Trash / Claude session outputs:

| Artifact | Path | Original Location / Timestamp | Size | SHA-256 | Inspected Contents (Non-Executed) | Verdict |
|---|---|---|---|---|---|---|
| `studio-kit.zip` | `C:\$Recycle.Bin\S-1-5-21-2046048587-882876777-2653609343-1001\$RZ98RXR\studio-kit.zip` | `$IZ98RXR` -> `C:\Users\LAPTOP WORLD\Downloads\CLAUDE CODE` (deleted `2026-11-28 04:01:14 UTC`; zip mtime `2026-11-01 01:03:33`) | `2,157,827` B | `9c6959c74de127a14f61217dc09a7cb828132f1596a3b404d62b539f5f5454b2` | `593` total entries (`588` inside `node_modules/`); only **`5` non-`node_modules` entries**: `studio-kit/`, `studio-kit/engine/`, `studio-kit/engine/package.json` (`"name": "engine"`, ISC, `"dependencies": { "remotion": "^4.0.539" }`), `studio-kit/engine/package-lock.json`, `studio-kit/tools/`. Zero composition `.tsx`/`.py` source files. | **INCOMPLETE SCAFFOLD / STUB — UNUSABLE AS RENDERER** |
| `studio-kit/` (session outputs) | `C:\Users\LAPTOP WORLD\AppData\Local\Claude-3p\local-agent-mode-sessions\650629a4\00000000\fb24b436\outputs\studio-kit\` | mtime `2026-11-01 01:02–01:03` | `247` / `213` / `188` / `132` B | `bootstrap.sh`: `87d71691...`<br>`align.py`: `acbc3075...`<br>`plan.py`: `80763324...`<br>`qa.py`: `31f36ba7...` | `bootstrap.sh` (`# Idempotent bootstrap for ORIVON 1K` installing `remotion`, `@fontsource/inter`, `numpy`, `pillow`, `pocketsphinx`); `align.py` (`# Stub for pocketphinx alignment`, returns `{"words": []}`); `plan.py` (`return {"shots": []}`); `qa.py` (`return True`). | **EMPTY STUBS ONLY** |
| Historical inventory record (`VISTOON-main.zip`) | `C:\$Recycle.Bin\...\S-1-5-21-...\$ROQLL2P.zip` -> `VISTOON-main/docs/01-renderer-inventory.md` | Deleted `2026-11-13` (`C:\Users\LAPTOP WORLD\Downloads\VISTOON-main.zip`) | `120,539` B | `98e71a9ba24d48a8dd04a3a412480e9e4538344f5332462199e8caa4b2b8ab14` | Explicitly confirms: *"The plan expects one `studio-kit.zip` containing Remotion, Chromium, PocketSphinx, Python/NumPy, Pillow, FFmpeg, ebur128, blackdetect, fonts, templates and bootstrap scripts. **No such single kit was uploaded. Four separate kits were uploaded instead. PocketSphinx is not referenced anywhere in them.**"* | **CORROBORATING HISTORICAL PROOF** |

**Conclusion on `studio-kit.zip`:** A monolithic prebuilt `studio-kit.zip` combining Remotion + Chromium + PocketSphinx + Python/NumPy + templates **never existed as a complete artifact**. Expecting another search to surface a working `studio-kit.zip` with all planned components will remain blocked unless assembled from the owner's real component kits below or supplied externally by the owner.

---

## 3. Complete Candidate Archive Inventory & Comparison

| Candidate | Location | Size (Bytes) | SHA-256 | Non-`node_modules` Entries | License & Provenance | Dependencies & Capabilities vs Canonical Repo (`vistoon-demo-kit@0.1.0`) |
|---|---|---|---|---|---|---|
| **`2d-animation-production-studio.zip`** (and `claude-2d-animation-production-studio.zip`, `2d-animation-production-studio (1).zip`) | `C:\$Recycle.Bin\...\S-1-5-21-...\$RHSBO5F.zip` (also `$R3B8ACT.zip`, `$RWX6V2E.zip`) | `4,238,264` (`$R3B8ACT`: `4,239,671`; `$RWX6V2E`: `4,252,523`) | `5ee83e6fa49a7a5359f80ccd21c2bc7df46c69d488912cb73ec49c91a2e72c95` | `97` (`$RWX6V2E`: `100`) | `SKILL.md`: `Proprietary - user-owned project assets; fonts SIL OFL (see LICENSES/)`; `scripts/js/package.json`: `UNLICENSED` (`private: true`); Poppins font OFL 1.1; user's own ORIVON character sheets. | Node `>=18` + `@napi-rs/canvas@1.0.13` (`engine.js`, `characters.js`, `poses.js`, `backgrounds.js`), Python (`align_voiceover.py` via `faster-whisper`/`whisper`/`vosk` or fallback, `mix_audio.py`, `render_video.py`, `validate_render.py` with `ffprobe -print_format json`, `blackdetect`, `freezedetect`, `ebur128`). **Zero Remotion license / Chromium requirement.** Far richer than `vistoon-demo-kit` text cards. |
| **`what-if-animation-main (1).zip`** & installed **`what-if-studio`** / **`what-if-animation`** | `C:\$Recycle.Bin\...\S-1-5-21-...\$RSYDHLF\what-if-animation-main (1).zip` & `C:\Users\LAPTOP WORLD\.claude\skills\what-if-studio\` | `3,151,801` (zip) | `cd2ad84575f4b0d50209ddc0b04252a50e2ae3e5006c4e21ba11f6e8d5b8e7e3` | `116` (zip) | FreshStack MIT `LICENSE` covers skill scripts/JSX templates, **but depends on `@remotion/*@4.0.530` (Remotion proprietary commercial company license applies)**. Also `WHAT_IF_ANIMATION_CONTEXT.md` cites `pocketsphinx` manually, whereas actual `scripts/` use **ElevenLabs (`voice.py`, `sfx.py`)**. | React `19.0.0`, Remotion `4.0.530`, Chromium, `ffmpeg`, ElevenLabs API key, 2 example episodes (`copy-paste`, `rewind`), SVG rig (`rig.tsx`) & sets, `master.py` (`-14 LUFS`), `mixcheck.py`. |
| **`reel-studio-kit-fixed.zip`** | `C:\$Recycle.Bin\...\S-1-5-21-...\$RUCXHTG.zip` | `1,015,605` | `d45a1273fed1e15c898c22140188a96147b09018d8bacdb9453027663dc4635a` | `97` | MIT `LICENSE` (`Copyright (c) 2026 techstackbro`), **depends on `@remotion/*@4.0.538`** (Remotion proprietary commercial license). | Vertical reels React/Remotion templates (`Karaoke.tsx`, `SafeZones.tsx`, `FlatMascot.tsx`, `probe.tsx`), `tools/captions/{align.py,words.py}`, Chromium. |
| **`motionforge-v2.zip`** | `C:\Users\LAPTOP WORLD\Downloads\Zip\motionforge-v2.zip` | `1,232,644` | `4dd91a18cd50df1c9a1dfda345c00ecfcb2a49043611cac618b2af04b9a1f5d2` | `171` | Author `Zee` skill; contains `templates/remotion/` + `engine/compositor.mjs` | SaaS motion-graphics skill package; overlaps Remotion commercial constraints. |
| **`cartoon-video-studio-skill.zip`** / **`cartoon-short-kit.zip`** / **`cartoon-audio-video-studio-claude-skill.zip`** | `C:\Users\LAPTOP WORLD\Downloads\Zip\` | `2,137,596` / `444,936` / `450,497` | `f8ef1bb6...` / `784c07e3...` / `4cb97969...` | `104` / `19` / `16` | Third-party MIT (`three.js`, `claude-animated-shorts`) | `three.js` r160 + Playwright/Chromium (requires WebGL/browser in container); no Remotion. |
| **`CLAUDE-ANIMATION-main.zip`** | `C:\Users\LAPTOP WORLD\Downloads\Zip\CLAUDE-ANIMATION-main.zip` | `2,082,137` | `bd678579118e50aa975d7f00ed8b965d584b994d36fcbdd11d49a5f6dcccaa3f` | `89` | MIT (Artem Novitckii) | Multi-skill collection (`three` + Playwright); shells out to `npx --yes hyperframes` and `curl` model downloads (unsafe runtime behavior per `02-gap-report.md`). |
| **`Animation_skills-1.0.0-v1.zip`** & **`ricksclips-short-style.skill`** | *Historically cited in `VISTOON-main/docs/01-renderer-inventory.md` (`$ROQLL2P.zip`); absent from current `Downloads\Zip\`* | — | — | `69` / `37` (documented) | MIT (`Animation_skills`); **No license file** (`ricksclips`) | Cited in Day 3 inventory (`ricksclips` required external Higgsfield assets). Not present on current disk. |
| **`ink2d.zip`**, **`KazChart-Skill.zip`** | `Downloads\SKILLS\ink2d.zip`, `RecycleBin \$RSYDHLF\KazChart-Skill.zip` | `77,007` / `1,164,194` | `de3b4ed9...` / `ed53023d...` | `21` / `28` | No top-level LICENSE in inspection | Narrow domain / data-viz skills, not full FRAMORA renderer. |
| **`FRAMORA.zip`** (x3 backups) | `Downloads\FRAMORA\FRAMORA\FRAMORA\FRAMORA.zip`, `Downloads\FRAMORA.zip`, `Downloads\Zip\FRAMORA.zip` | `210,857,408` / `426,273,311` / `263,290,378` | `0855ca39...` / `b9b19f82...` / `2813e91a...` | `7,883` / `8,512` / `9,193` | Internal FRAMORA repo snapshots | Contain the same `vistoon-demo-kit@0.1.0` (`engine.ts` + `render_shots.py`); no hidden `studio-kit` outside `node_modules`. |
| **Test Fixture Packages (`104` zips)** | `storage/assets/packages/*.zip` | Various small synthetic test zips | Tested by `step3` | Synthetic | Test fixtures (`pkg_*`, `skl_*exploit-test*`, `skl_*traversal*`, etc.) | Synthetic unit/security test uploads created during prior tests; not renderer distributions. |

---

## 4. Indispensability Verdict

1. The stub `studio-kit.zip` in `$RZ98RXR` (`sha256: 9c6959c...`) is **not an operational renderer** and cannot simply be dropped into the repo.
2. However, **recovering rich renderer + alignment modules IS indispensable to satisfy approved FRAMORA product capabilities** (`REQ-BE-28`, `REQ-BE-19`, animated cartoon/kinetic/typography presets in `animationStyles.ts`), because `vistoon-demo-kit@0.1.0` only renders Pillow text cards.
3. Crucially, those capabilities **already exist locally on disk in the owner's candidate skill kits** — specifically `2d-animation-production-studio.zip` (`$RHSBO5F.zip`, `@napi-rs/canvas` + Python `faster-whisper`/`whisper` + `ffprobe`/`freezedetect`, **without Remotion's commercial SaaS license gate or headless Chromium**) and `what-if-animation` (`Remotion 4.0.530`, **requiring commercial Remotion licensing**). Recovering/integrating either requires explicit owner authorization, license clearance, and security review before code changes begin.
