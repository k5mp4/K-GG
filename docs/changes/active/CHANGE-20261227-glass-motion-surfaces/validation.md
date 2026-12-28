# Validation

2026-12-27、Windows、基準556bb99と作業ツリーの未コミット変更（CHANGE-20261226-diffuse-grain-color-pickを含む）。E2Eの描画はSwiftShaderによる。

| 対象 | 検証 | 結果 |
| --- | --- | --- |
| EFFECT-037 ループの継ぎ目、動きの有無、一般programとの一致、タイルとの一致 | tests/e2e/glass-motion.spec.ts | pass |
| EFFECT-037 アプリのプレビューで7種を順に切り替えて描画 | tests/e2e/glass-motion.spec.ts | pass |
| EFFECT-037 静止と時間変化の判定、余白、描画の省略条件 | src/lib/glass.test.ts、src/lib/postprocessAnimation.test.ts | pass |
| EFFECT-037 Cellophaneの隣り合うコマで値が飛ばないこと | tests/e2e/glass-motion.spec.ts | pass |
| UI-028 表面ごとの項目の出し分け | src/components/PostprocessPanel.test.tsx、src/lib/glass.test.ts | pass |
| PRESET-009 保存と既定値の補完 | src/store/gradientStore.glass.test.ts | pass |
| PERF-010 表面ごとのprogramの分離 | src/lib/webglShaderSources.test.ts、src/lib/webglExportPrograms.test.ts | pass |

## 実GPUでの計測

RTX 3060 Ti、D3D11。準備時間は各2回。

| program | 準備時間 | 1920×1080の描画時間 |
| --- | --- | --- |
| glassV2（変更前） | 1.4秒、1.5秒 | Organic 約4.5ms、Ripple 約4.6ms |
| glassV2（変更後） | 1.6秒、1.8秒 | 再計測なし |
| glassFlow | 0.4秒、0.5秒 | 約3.2ms |
| glassMelt | 0.4秒、0.4秒 | 約2.8ms |
| glassSlab | 0.4秒、0.4秒 | 約0.7ms |
| glassFluted | 0.2秒、0.2秒 | 約0.3ms |
| glassLiquid | 0.3秒、0.3秒 | 約0.9ms |

SheetsとCellophaneは後から追加し、1620×1080で別に測った。準備時間は最初の1枚の描画を含む。

| program | 準備時間 | 1620×1080の描画時間 |
| --- | --- | --- |
| glassSheets | 0.3秒、0.3秒 | 約0.4ms |
| glassCellophane | 1.2秒 | 約1.3ms |

Cellophaneは、最寄りの折り目が入れ替わる線で値が飛び、動くとちらついたため、周囲の面を重み付けして混ぜる計算へ直した。上の値は修正後に1回測ったもの。既定値で1周を600コマとしたとき、隣り合うコマの画素値（緑、0〜255）の最大の変化は198から12になった。

同じ実GPUで、Scale、Stretch、Warp、Motion、Seed、Cyclesを端の値にした3組について、ループの継ぎ目の変化量が途中の変化量を大きく超えないことを確かめた。

SheetsとCellophane以外の描画時間は、5種を`glassV2`へ含めていた時点で測った。分離後は測っていない。glassV2の準備時間の変更前と変更後は別の実行で測った。

一般postprocess programの準備時間は、動く表面を除いて474秒、最初の5種を含めて666秒だった（各1回、後者は他の処理と並行して測定）。どちらもアプリの待ち時間の上限30秒を超えるため、この環境では専用programの代替として使えない。

## Merge Gate

| Check | Command | Status | 補足 |
| --- | --- | --- | --- |
| Change / docs | `npm run change:check`、`npm run check:docs` | pass | |
| Fast | `npm run check:merge` | fail | `.claude/worktrees/`内の別worktreeのPlaywright spec 13ファイルをVitestが読み込んで失敗。5種の追加時の結果で、SheetsとCellophaneの追加後は再実行なし。`npm test -- --exclude='.claude/**'`では1882件成功、1件skip |
| Lint / build | `npx eslint . --ignore-pattern '.claude/**'`、`npm run build` | pass | 警告40件、エラー0件 |
| Shader / E2E | `npm run check:e2e` | 1件を単独で再実行してpass | 全体の実行では32件成功、1件失敗。失敗は`workspace-layout.spec.ts`のEffect Stackのキーボード操作で、並行作業によるspecの編集と実行が重なっていた。編集後に単独で再実行して成功。全体の再実行はしていない |
| Rust | `npm run check:native` | not-applicable | Rustの変更なし |

## 未確認

- Tauri版の画面
- FFmpegでの動画書き出し
- 実GPUのアプリ画面での見た目
