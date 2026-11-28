# FRAMORA — `studio-kit.zip` Artifact Recovery Report (`REQ-BE-28`)

**Date:** 2026-11-27  
**Result:** **`BLOCKED — APPROVED RENDERER ARTIFACT NOT FOUND`**

## 1. Search Commands & Locations
- **Command 1:** `Get-ChildItem -Path "C:\Users\admin\Downloads\FRAMORA" -Recurse -Filter "*.zip"` -> Returned `C:\Users\admin\Downloads\FRAMORA\FRAMORA\FRAMORA.zip` (repo backup) and `storage/assets/packages/*.zip` (skill packages), **zero `studio-kit.zip`**.
- **Command 2:** `Get-ChildItem -Path "C:\Users\admin\Downloads\FRAMORA" -Recurse -Filter "*studio-kit*"` -> **0 matches**.
- **Locations Covered:** Entire `C:\Users\admin\Downloads\FRAMORA` tree, project root, `public/`, `storage/`, `server/`, `docs/`, `tests/`.

## 2. Required Owner Input
Supply the approved `studio-kit.zip` archive along with its expected version, SHA-256 checksum, and license terms so it can undergo admin ZIP inspection and sandbox verification without substitution.
