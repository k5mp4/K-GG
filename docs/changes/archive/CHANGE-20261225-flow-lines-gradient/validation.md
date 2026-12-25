# Validation

| AC | 検証方法 | テスト・確認場所 | 結果 |
| --- | --- | --- | --- |
| 線の強さ0でLinearと一致、ループが閉じる、タイルとフル描画が一致 | e2e / unit | `tests/e2e/flow-lines.spec.ts`、`src/lib/flowLines.test.ts` | pass |
| 線が輪郭と平行になり、範囲の内側は変わらない | e2e | `tests/e2e/flow-lines.spec.ts` | pass |
| 元の色のまま形に載る | e2e | `tests/e2e/flow-lines.spec.ts` | pass |
| 設定の正規化、Preset・Color Regionsへの保存、旧Presetの既定値 | unit | `src/lib/flowLines.test.ts`、`src/types/shapes.test.ts`、`src/lib/presetModel.shapes.test.ts` | pass |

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
| Unit | `npx vitest run src tools packages` | pass（4014件） |
| Lint | `npm run lint` | pass（0 errors、80 warnings） |
| Typecheck / bundle | `npx tsc -b`、`npx vite build` | pass |
| License inventory | `npm run licenses:check` | fail（この変更の前から変更されている`NOTICE`が古い。このため`npm run check:merge`は通らない） |
| Shader | `npm run check:render`相当（`check:e2e`のshaders project） | pass |
| E2E | `npm run check:e2e` | 25 pass / 1 fail。失敗は既存のFreeformハンドルのテストで、`page.evaluate: Resulting promise was garbage collected`。同じテストを単独で6回繰り返し、すべてpass |

## Release Gate

未実行：実GPUでの表示と速度、Tauri UI、読み込んだSVGでの目視、動画書き出し。

## Observation

星の先など細い部分では、向かい合う縁の線が出会う中心線に短い途切れが残る。
