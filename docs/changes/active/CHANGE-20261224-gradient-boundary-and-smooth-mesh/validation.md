# Validation

2026-12-25、Windows、基準 a1d2d58と作業ツリーの未コミット変更。画質と速度の計測値は[比較記録](../../../development/gradient-interpolation.md)に記載した。

| AC | 検証 | 結果 |
| --- | --- | --- |
| AC-001 | src/lib/boundaryCurve.test.ts、src/lib/meshSurface.test.ts、既存のPresetとMeshのテスト | pass |
| AC-002 | src/lib/meshSurface.test.ts、tools/gradient-lab/run.mjs | pass。中心の大移動、密集、端点の内側、交差の4場面 |
| AC-003 | src/lib/boundaryCurve.test.ts、tools/gradient-lab/run.mjs | pass。色点の越境、自己交差、開いた端を含む |
| AC-004 | src/lib/colorSourceHandles.test.ts、tests/e2e/gradient-editing.spec.ts | pass |
| AC-005 | tests/e2e/gradient-editing.spec.ts | pass。プレビューとタイル出力の差は最大1/255 |
| AC-006 | tests/e2e/gradient-editing.spec.ts | pass |

## Merge Gate

| Check | Command | Status |
| --- | --- | --- |
| Change | npm run change:check | pass |
| Fast | npm run check:merge | fail。docs:checkで停止。下記の個別結果を参照 |
| WebGL | npm run check:render | pass。SwiftShader。色場の4プログラムを含む |
| Browser | npm run check:e2e | fail。22件成功、vj-performance 1件が180秒のtimeout。同projectの単独再実行は3件とも成功（該当テスト24.8秒）。原因は未特定 |
| Context lifecycle | npm run check:e2e:lifecycle | pass |

個別に実行した結果は次のとおり。

- docs:check: fail。残りは別ChangeのCHANGE-20261223-webgpu-lab/validation.mdにある受け入れ条件IDの重複1件だけ。対象外のため変更していない
- docs:build: pass
- Vitest（.claude、.worktrees、tests/e2eを除外、4 workers）: 1286成功、1 skip
- ESLint（src、tests/e2e、tools/gradient-lab）: 0 error、19 warning。警告は今回追加したファイルにはない
- npm run build: pass。500 kB超chunkの警告あり

## Observation

NVIDIA RTX 3060 Ti（Direct3D 11）のChromiumで、色点のハンドル、境界カーブ、Smoothの編集を目視した。同じGPUでcheck:renderの全件コンパイルを実行すると180秒のtimeoutになった。色場の4プログラムは同GPUで動作している。

## Release Gate

Tauri、FFmpegの動画書き出し、After Effects、Spout、別GPU、高DPIとタッチの実機、half floatの描画先がない実機、スクリーンリーダーは未確認。
