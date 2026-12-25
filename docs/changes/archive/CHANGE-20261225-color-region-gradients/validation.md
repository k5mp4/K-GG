# Validation: CHANGE-20261225-color-region-gradients

## 検証ゲート結果（2026-12-25）

| コマンド / 項目 | 結果 | 補足 |
| --- | --- | --- |
| `npm run change:check` | PASS | 構造・frontmatter・リンク OK |
| `npm run check:docs` (`docs:check` + `docs:build`) | PASS | 全現行仕様・Change・ADR 検証および VitePress ビルド成功 |
| 単体テスト（Color Regions + `renderFrame`） | PASS | 色域マスク・境界フィット・双方向同期・色域別アンカー独立性・Preset互換・Effect Stack後段合成・Smoothクランプを検証 |
| `eslint`（変更対象ファイル） | PASS | 0 errors / 0 warnings |
| `npm run typecheck` (`tsc -b`) | PASS | 0 errors |
| `npm run check:render` | PASS | 全 82 WebGL2 プログラム（`colorRegions:base` / `mask` / `blurMask` / `composite` / `present` 含む）実コンパイル・リンク成功 |
| `npm run check:e2e` / 実機 GPU・Tauri UI 手動確認 | 未実行 | Release Gate / 手動確認対象 |

## テスト対応表

| 受け入れ条件 | テスト / 検証 |
| --- | --- |
| OKLab類似色域選択・除外・連結（contiguous）切替 | `src/lib/colorRegions.test.ts` |
| 外接矩形（バウンディングボックス）算出とアンカー自動フィット | `src/lib/colorRegions.test.ts` |
| 主要色の自動抽出とワンクリック調和配色 | `src/lib/colorRegions.test.ts` |
| SVGサイズ制限・外部参照チェック・Smooth/Feather正規化 | `src/lib/colorRegions.test.ts`、`src/types/colorRegions.test.ts` |
| アクティブ色域と `state.gradient` の双方向同期・色域別アンカー独立性 | `src/store/gradientStore.colorRegions.test.ts` |
| Effect Stack後段合成・元画像比較バイパス | `src/lib/renderFrame.test.ts` |
| Preset保存互換・旧Preset後方互換・外部画像非保存 | `src/lib/presetModel.colorRegions.test.ts` |
| `colorRegions` 全5シェーダーの実コンパイル | `tests/e2e/shaders.spec.ts`（`npm run check:render`） |

## Release Gate / 手動確認（未実施）

- 実機ブラウザ / Tauri UI での PNG / SVG 読み込み・クリック選択・`Smooth` 調整・`B` キー長押し比較・Soft Light ほか各合成モードの目視確認
- Effect Stack（Diffuse / Texture / Glass 等）との組み合わせおよび静止画・連番・動画書き出し確認
