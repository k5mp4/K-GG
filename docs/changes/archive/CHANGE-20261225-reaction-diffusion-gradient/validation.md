# Validation

| AC | 検証方法 | テスト・確認場所 | 結果 |
| --- | --- | --- | --- |
| 模様の強さ0でLinearと一致、ループが閉じる、逆向きのシークで同じ画、タイルとフル描画が一致 | e2e | `tests/e2e/reaction-diffusion.spec.ts` | pass |
| 育つ途中の書き出しが仕上がりを出力し、プレビューも同じ画に落ち着く | e2e | `tests/e2e/reaction-diffusion.spec.ts` | pass |
| 模様が輪郭から育ち、形状の回転に付いて回る | e2e / unit | `tests/e2e/reaction-diffusion.spec.ts`、`src/lib/reactionDiffusion.test.ts` | pass |
| 4種類すべてがキャンバスと形状の両方で育つ | e2e | `tests/e2e/reaction-diffusion.spec.ts` | pass |
| 設定の正規化、Preset・Color Regionsへの保存 | unit | `src/lib/reactionDiffusion.test.ts` | pass |

## Merge Gate

PR #155のcommit f54f61cでの結果。人間レビューは2026-12-26に完了。

| Check | Command | Status | 補足 |
| --- | --- | --- | --- |
| Change / docs | `npm run change:check`、`npm run docs:check` | pass | |
| Fast | CI `fast-check`（`npm run check:fast`） | pass | 1337件成功、1件skip |
| Shader / E2E | CI `e2e-check`（`npm run check:e2e`） | pass | 53件成功、再試行なし。ローカルでは準備処理の`page.evaluate`が「Resulting promise was garbage collected」で時々失敗し、原因は未特定 |
| Rust | `npm run check:native` | not-applicable | Rustの変更なし |

## 実装時の検証記録

| Check | Command | Status |
| --- | --- | --- |
| Change / docs | `npm run change:check`、`npm run check:docs` | pass |
| Unit | `npx vitest run src tools packages` | pass |
| Lint | `npm run lint` | pass（0 errors、80 warnings） |
| Typecheck / bundle | `npx tsc -b`、`npx vite build` | pass |
| License inventory | `npm run licenses:check` | fail（この変更の前から変更されている`NOTICE`が古い。このため`npm run check:merge`は通らない） |
| Shader / E2E | `npm run check:e2e`相当（shaders projectを含む） | pass（36件） |

## 実GPUでの計測

RTX 3060 Ti（Chromium、D3D11）、1920×1080。最初の1回（シェーダーのコンパイルを含み約0.85秒）を除き、プレビューは0.13〜0.45秒で仕上がった。

## Release Gate

未実行：Tauri UI、読み込んだSVGでの目視、動画書き出し、内蔵GPUなど遅い環境での速度。

## Observation

「穴」は、穴の並びが乱れた所に淡いムラが少し残る。
