# Validation: CHANGE-20261225-color-region-gradients

## 検証ゲート結果（2026-12-25）

| コマンド / 項目 | 結果 | 補足 |
| --- | --- | --- |
| `npm run change:check` | PASS | 4 active, 60 archive entries |
| `npm run check:docs` (`docs:check` + `docs:build`) | PASS | 41 legacy, 14 current, 64 changes, 38 ADRs |
| `npx vitest run src/ tools/ packages/` | PASS | 追加テスト 15 件・`renderFrame.test.ts` 含む全単体テスト成功（`npm test` 全体は `.claude/worktrees/` 配下の既存別ワークツリー E2E ファイルを巻き込む環境要因あり） |
| `npm run lint` | PASS | 0 errors（既存ファイル由来の 80 warnings。新規・変更ファイルは 0 warnings） |
| `npm run typecheck` (`tsc -b`) | PASS | 0 errors |
| `npx vite build && node tools/assert-e2e-disabled.mjs` | PASS | 本番バンドル生成成功（`npm run build` 先頭の `licenses:check` は本作業前から変更済みだった `NOTICE` により失敗） |
| `npm run check:render` | PASS | 全 79 WebGL2 プログラム（`colorRegions:base` 11ms / `colorRegions:region` 11ms を含む）コンパイル・リンク成功 |
| `npm run check:e2e` / 実機 GPU・Tauri UI 手動確認 | 未実行 | Release Gate / 手動確認対象 |

## テスト対応表

| 受け入れ条件 | テスト / 検証 |
| --- | --- |
| OKLab類似色域選択・除外・連結（contiguous）切替 | `src/lib/colorRegions.test.ts` |
| 外接矩形（バウンディングボックス）算出とアンカー自動フィット | `src/lib/colorRegions.test.ts` |
| 主要色の自動抽出とワンクリック調和配色 | `src/lib/colorRegions.test.ts` |
| SVGサイズ制限・外部参照チェック・正規化 | `src/lib/colorRegions.test.ts`、`src/types/colorRegions.test.ts` |
| アクティブ色域と `state.gradient` の双方向同期・合成モード更新 | `src/store/gradientStore.colorRegions.test.ts` |
| Preset保存互換・旧Preset後方互換・外部画像非保存 | `src/lib/presetModel.colorRegions.test.ts` |
| `colorRegions:base` / `colorRegions:region` GLSL 実コンパイル | `tests/e2e/shaders.spec.ts`（`npm run check:render`） |

## Release Gate / 手動確認（未実施）

- 実機ブラウザ / Tauri UI での PNG / SVG 読み込み・クリック選択・ホバーハイライト・横ドラッグ許容値調整・Soft Light ほか各合成モードの目視品質確認
- Effect Stack（Diffuse / Texture / Glass 等）との組み合わせおよび静止画・動画書き出し確認
