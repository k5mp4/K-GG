# Validation

2026-12-25、Windows、基準 a1d2d58と作業ツリーの未コミット変更。ブラウザの描画はSwiftShaderによる。

| 対象 | 検証 | 結果 |
| --- | --- | --- |
| 流れの線の描画が変わらない | 共通化の前後で、全面と輪郭追従のPNG（800×800）を比較 | pass。バイト単位で一致 |
| GRAD-033 瑪瑙の縞の基準、ループ、タイル | tests/e2e/flow-lines.spec.ts、src/lib/surfacePatterns.test.ts | pass。差は最大1/255 |
| GRAD-034 積層の段、影、ループ、タイル | tests/e2e/flow-lines.spec.ts、src/lib/surfacePatterns.test.ts | pass。差は最大1/255 |
| GRAD-033、GRAD-034 Shapes輪郭への追従と、範囲の内側の維持 | tests/e2e/flow-lines.spec.ts。積層は影を切って比較 | pass |
| PRESET-029 保存、Preset、Color Regions | src/lib/surfacePatterns.test.ts | pass |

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
| Change | `npm run change:check` | pass |
| Fast | `npm run check:merge` | fail。`npm test`が`.claude/worktrees`のE2Eファイル13件を読み込んで停止 |
| WebGL | `npm run check:render` | pass |
| Browser | `npm run check:e2e` | fail。33件成功、3件失敗。下記参照 |

個別に実行した結果は次のとおり。

- docs:check、docs:build: pass
- Vitest（tests/e2e、.claude、.worktreesを除外）: 1323成功、1 skip
- ESLint（src、tests/e2e、packages）: 0 error、19 warning
- typecheck、vite build、assert-e2e-disabled: pass
- `npm run build`: fail。licenses:checkが`NOTICE`を古いと判定。`NOTICE`はこの変更の前から変更済みで、対象外のため更新していない

E2Eの失敗のうちvj-performanceの2件は、同projectの単独再実行で3件とも成功した。実行中に同じ作業ツリーが別作業で更新されており、その影響とみられるが、原因は特定していない。残る1件はreaction-diffusion.spec.tsで、別作業で追加中の機能に対するテストである。

## Release Gate

実GPUでの負荷と高解像度、Tauri、FFmpegの動画書き出し、After Effects、Spoutは未確認。
