# Validation

2026-12-25、Windows、基準 a1d2d58と作業ツリーの未コミット変更。ブラウザテストの描画はSwiftShaderによる。

| 対象 | 検証 | 結果 |
| --- | --- | --- |
| GRAD-032〜037 強さ0で元のグラデーションと一致、ループ、タイル、輪郭への追従 | `tests/e2e/flow-lines.spec.ts`、`tests/e2e/reaction-diffusion.spec.ts` | pass |
| ひだと積層をRadial、Diamond、Angle、Bezier、Mesh、Freeformに重ねる | `tests/e2e/flow-lines.spec.ts` | pass |
| Noiseを並べ替えても結果が変わらない、Color Regionsでの描画 | `tests/e2e/flow-lines.spec.ts` | pass |
| PRESET-028〜031 保存と、グラデーション形式からの移行 | `src/lib/surfacePatterns.test.ts` | pass |
| PERF-010 variantの選択と全programの実コンパイル | `src/lib/webglExportPrograms.test.ts`、`tests/e2e/shaders.spec.ts` | pass |

## 既知の見た目の制限

積層の影は、下地のグラデーションを局所的に平面とみなして求める。Diamondの軸のように下地の傾きが急に変わる線では、影が途切れて見える。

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
| Unit | `npx vitest run`（`tests/e2e`、`.claude`、`.worktrees`を除外） | 1322件pass、1 skip、1件fail。`meshSurface.test.ts`の1件が全件実行時に5秒の制限を超える。単独ではpass |
| Lint | `npx eslint src tests/e2e packages` | pass（0 errors、19 warnings） |
| Typecheck / bundle | `npx tsc -b`、`npx vite build` | pass |
| License inventory | `npm run licenses:check` | 今回は未実行。以前から変更されている`NOTICE`が古く、直前の変更でfailを確認済み。`npm run check:merge`も未実行 |
| E2E | Playwright（`@context-lifecycle`を除く） | 全件を分割実行してpass。途中の失敗（起動の時間切れ、テストヘルパーの誤り、画像出力用の設定による時間切れ）は再実行でpass |

## Release Gate

実GPUでのコンパイル時間、`@context-lifecycle`、Tauri、実際のSVGを読み込んだ見た目、FFmpegの動画書き出し、After Effectsは未確認。
