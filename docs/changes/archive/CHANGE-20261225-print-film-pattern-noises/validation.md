# Validation

2026-12-25、Windows、基準 a1d2d58と作業ツリーの未コミット変更。E2Eの描画はSwiftShaderによる。

| 対象 | 検証 | 結果 |
| --- | --- | --- |
| GRAD-038〜042 強さ0での一致、ループ、タイル | tests/e2e/flow-lines.spec.ts | pass。ループの両端の差は最大1/255 |
| GRAD-038〜042 Shapes輪郭への追従と、範囲の外の維持 | tests/e2e/flow-lines.spec.ts | pass |
| GRAD-038〜042 全グラデーション種類での描画 | tests/e2e/flow-lines.spec.ts | 初回fail、再実行でpass |
| PRESET-032 保存と既定値の補完 | src/lib/surfacePatterns.test.ts | pass |
| PERF-010 専用Generatorのコンパイル | tests/e2e/shaders.spec.ts | pass |

RTX 3060 Ti（D3D11）での専用Generatorの準備時間は、folds 12.2秒（変更前17秒）、veil 11.0秒、scales 13.5秒、quasicrystal 5.4秒、misregistration 10.2秒、thinFilm 7.1秒。測定後にscalesの輪郭の明るさの係数を1か所変えた。変更後の時間は測っていない。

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
| Docs | `npm run docs:check` | pass |
| Change | `npm run change:check` | pass |
| Fast | `npm run check:merge` | 未実行。個別の結果は下記 |
| Browser | `npm run check:e2e` | 未実行。`shaders`と`gradient-editing`だけを実行 |

- typecheck、vite build: pass。ESLint: 0 error、19 warning
- Vitest全体: 1317成功、11失敗、1 skip。10件は5秒の時間切れ、残る1件はmeshSurface.test.tsで理由の表示なし。該当6ファイルの再実行では197成功、1失敗（meshSurface.test.ts）。同ファイルの単独実行では9件すべて成功
- E2E: 30成功、5失敗。5件の再実行で3件が成功。流れの線と積層の輪郭追従の2件は、模様を適用する前の`page.evaluate`で「Resulting promise was garbage collected」となり2回失敗し、1件ずつの実行では成功した。原因は特定していない
- E2Eの全体実行後にscalesの輪郭の明るさを直し、scalesのテスト2件と全種類の輪郭追従を再実行してpass

## Release Gate

実GPUでの描画速度と高解像度、Tauri、FFmpegの動画書き出し、After Effects、画像ソースとの併用、読み込んだSVGの輪郭は未確認。
