# Validation

| AC | 検証方法 | テスト・確認場所 | 結果 |
| --- | --- | --- | --- |
| AC-001 | component / コード確認 | `src/components/IcePanel.test.tsx`、Gradient Rampは部品を削除 | pass |
| AC-002 | unit | `src/lib/presetModel.materialField.test.ts` | pass |
| AC-003 | unit / e2e | `src/lib/presetModel.materialField.test.ts`、`tests/e2e/ice.spec.ts` | pass |
| AC-004 | unit | `src/lib/kggControlRuntime.test.ts` | pass |
| AC-005 | e2e | `tests/e2e/shaders.spec.ts`、`tests/e2e/ice.spec.ts` | pass |

## Merge Gate

| Check | Command | Status |
| --- | --- | --- |
| Fast validation（変更後のツリーを別directoryへ展開し、`npm ci`後に実行） | `npm run check:merge` | pass |
| Render | `npm run check:render` | pass |

## Release Gate

Tauri、FFmpeg、After Effects、実画面での目視確認は未実施。

## Commands

- `npm run docs:check`
- `npm run change:check`
