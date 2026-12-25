# Validation

2026-12-25、Windows、基準 a1d2d58と作業ツリーの未コミット変更。ブラウザテストの描画はSwiftShaderによる。

| 対象 | 検証 | 結果 |
| --- | --- | --- |
| GRAD-036、GRAD-037 強さ0でLinearと一致、ループ、タイル | `tests/e2e/flow-lines.spec.ts`、`src/lib/surfacePatterns.test.ts` | pass。差は最大1/255 |
| GRAD-036、GRAD-037 輪郭への追従と、範囲の内側の維持 | `tests/e2e/flow-lines.spec.ts` | pass |
| PRESET-031 保存、Preset、Color Regions | `src/lib/surfacePatterns.test.ts` | pass |
| PERF-010 模様ごとのvariantの選択とソース | `src/lib/webglExportPrograms.test.ts` | pass |
| 1画面で3種類の模様を使うColor Regions。描画後に再描画が続かない | `tests/e2e/flow-lines.spec.ts` | pass |
| 全programの実コンパイル（模様ごとのGeneratorを含む） | `tests/e2e/shaders.spec.ts` | pass |

## コンパイル時間

RTX 3060 Ti、Chromium（ANGLE Direct3D 11）、シェーダーキャッシュ無効。単位は秒。

| Program | 分離前（6形式を同梱） | 分離後 |
| --- | --- | --- |
| bootstrap（起動時に待つ） | 21.4 | 3.0 |
| Generator（Noise simplex、模様なし） | 153.9 | 8.5 |
| 模様のGenerator（Noiseなし） | - | 3.4〜8.1 |
| 模様のGenerator（Noise simplex） | - | 7.4〜21.3（最長は瑪瑙） |

3840×2160の1回の描画は、Linear 0.9 ms、流れの線 2.2 ms、干渉の帯 2.1 ms、ひだ 3.9 ms、積層 18.3 ms。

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
| Unit | `npx vitest run`（`tests/e2e`、`.claude`、`.worktrees`を除外） | pass（1329件、1 skip） |
| Lint | `npx eslint src tests/e2e packages` | pass（0 errors、19 warnings） |
| Typecheck / bundle | `npx tsc -b`、`npx vite build` | pass |
| License inventory | `npm run licenses:check` | fail（この変更の前から変更されている`NOTICE`が古い。このため`npm run check:merge`は通らない） |
| Shader / E2E | `npm run check:e2e`相当（`@context-lifecycle`を除く） | pass（41件） |

## Release Gate

Tauri、実際のSVGを読み込んだ見た目、FFmpegの動画書き出し、After Effects、内蔵GPUは未確認。
