# Validation

2026-12-27、Windows。

| 対象 | 検証 | 結果 |
| --- | --- | --- |
| UI-038 値への追従、停止時に描画しないこと、動きを減らす設定 | tests/e2e/ui-controls.spec.ts | pass |
| UI-039 文字色への追従と停止、読み込めない場合のSVG表示 | tests/e2e/ui-controls.spec.ts | pass |
| UI-040 Linearの始点と終点の表示とドラッグ | tests/e2e/ui-controls.spec.ts | pass |

## Merge Gate

commit b4b63abを別のworktreeへ取り出し、`npm ci`した状態で実行した結果。人間レビューは、2026-12-27にmaintainerがcommitとfinalizeを指示したことをもって完了とした。

| Check | Command | Status | 補足 |
| --- | --- | --- | --- |
| Change | `npm run change:check` | pass | |
| Fast | `npm run check:merge` | pass | 2回目の結果。1338件成功、1件skip、ESLintは0 error、19 warning。1回目は既存の`meshSurface.test.ts`の1件が5秒の制限を超えてfail |
| Shader / E2E | `npm run check:e2e` | pass | 30件成功。Shaderの全programのコンパイルを含む。描画はSwiftShader |
| Native | `npm run check:native` | pass | Rustのテスト80件成功、2件ignored |
| Licenses | `npm run licenses:check` | pass | |

commit前の作業ツリー（別作業の変更を含む）での`check:e2e`は29件成功、1件失敗。失敗は`gradient-editing.spec.ts`のSmooth Meshで、「Resulting promise was garbage collected」となった。2回の再実行では成功し、原因は特定していない。

## Release Gate

- Tauri実機（WebView2）で、`'wasm-unsafe-eval'`を加えたCSPのもとでRiveの部品が表示されること: not-run

## Observation

- Riveエディターで`kgg-ui-icons.rev`と`kgg-ui-handles.rev`を開いて編集できること: not-run
