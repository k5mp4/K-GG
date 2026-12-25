---
type: change
id: CHANGE-20261224-gradient-boundary-and-smooth-mesh
title: Add Freeform boundary curves, Smooth Mesh and staged source handles
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-24
updated: 2026-12-25
current_specs: [CURRENT-GRADIENT, CURRENT-UI-CONTROLS]
related_adrs: [ADR-20261224-gradient-color-field-pass]
related_code: [src/lib/meshSurface.ts, src/lib/boundaryCurve.ts, src/lib/colorFieldRenderer.ts, src/lib/colorSourceHandles.ts, src/components/ColorSourceHandles.tsx, src/components/HandleLabel.tsx, src/components/BoundaryCurveEditor.tsx, src/components/FreeformEditor.tsx, src/components/MeshGradientEditor.tsx, src/lib/webgl.ts, src/lib/presetModel.ts, tools/gradient-lab/index.html]
related_tests: [src/lib/meshSurface.test.ts, src/lib/boundaryCurve.test.ts, src/lib/colorSourceHandles.test.ts, tests/e2e/gradient-editing.spec.ts, tests/e2e/shaders.spec.ts]
human_review: required
outcome: follow-up
migration: historical
follow_up: "issue-needed: 人間レビュー、Tauri・FFmpeg・After Effects・Spout・別GPU・高DPI・タッチ実機の確認"
---

# Add Freeform boundary curves, Smooth Mesh and staged source handles

## 背景・問題

Meshの点を大きく動かすと色が点からずれ、操作の途中で絵が急に変わる。Freeformでは色の境目を直接動かせない。編集ハンドルは選択と同時にすべて表示され、半径と腕は掴んだ瞬間に数px跳ぶ。

## 変更理由

色と形を大きく動かしながら探せるようにするため。Request sourceは直接指示。

## ゴール・成功条件

- AC-001 `mesh.surface`と`freeformEdges`を持たない既存Presetの描画と保存内容が変わらない。
- AC-002 Smoothでは、折り返し・交差・密集のどれでも点を移動制限せず、全画素を有限の不透明な色で埋める。
- AC-003 境界カーブを動かす、または色点がカーブを越える操作で、色が連続して変わる。自己交差と開いた端でも同じ。
- AC-004 ハンドルはどれも、掴んだだけでは値が変わらない。円弧は近づいたときだけ現れ、境目でちらつかない。
- AC-005 プレビューとタイル出力の差が1/255以下。
- AC-006 1回のドラッグを1回のUndoで戻せる。境界カーブの削除とSmoothの解除で元の絵に戻る。

## 対象

Freeformの境界カーブ、MeshのSmooth、色点とMeshのハンドル操作、保存と出力、比較用ツール。

## 対象外

Smoothの既定化、境界カーブのキーフレーム、直接色のOKLab補間、WebGPU描画、旧4色の描画変更。

## 影響を受ける現行仕様

- [Gradient System](../../../specs/current/gradient-system.md)
- [UI入力コントロール](../../../specs/current/ui-controls.md)

## 関連ADR

- [ADR-20261224-gradient-color-field-pass](../../../adr/20261224-gradient-color-field-pass.md)

## 主なリスク

half floatの描画先がない環境では見た目が変わる。旧バージョンで新しいPresetを開くと、境界カーブとSmoothは無視される。

## 未決定事項

Smoothを新規Meshの既定にするか。現在は利用者が選んだときだけ使う。

## Finalization

- Finalized: 2026-12-25
- Outcome: `follow-up`
- Mode: historical migration; this move does not claim that every acceptance criterion passed.
- Follow-up: issue-needed: 人間レビュー、Tauri・FFmpeg・After Effects・Spout・別GPU・高DPI・タッチ実機の確認
