---
type: change
id: CHANGE-20261225-color-region-gradients
title: 画像・SVGの色域別グラデーション適用（Color Regions）
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-25
updated: 2026-12-25
current_specs: [CURRENT-GRADIENT, CURRENT-PRESET]
related_adrs: [ADR-20261224-gradient-color-field-pass]
related_code: [src/types/colorRegions.ts, src/lib/colorRegions.ts, src/lib/colorRegionsRenderer.ts, src/features/colorRegions/colorRegionsSourceStore.ts, src/components/ColorRegionsPanel.tsx, src/components/ColorRegionsOverlay.tsx, src/store/documentSlice.ts, src/store/documentModel.ts, src/store/documentActions.ts, src/lib/webgl.ts, src/lib/presetModel.ts, src/lib/applyPreset.ts, src/lib/history.ts]
related_tests: [src/types/colorRegions.test.ts, src/lib/colorRegions.test.ts, src/store/gradientStore.colorRegions.test.ts, src/lib/presetModel.colorRegions.test.ts, tests/e2e/shaders.spec.ts]
human_review: required
outcome: follow-up
migration: historical
follow_up: "issue-needed: 人間レビュー、実GPU・Tauri UIの手動確認"
---

# 画像・SVGの色域別グラデーション適用（Color Regions）

## 背景・問題

単色ロゴやフラットイラスト（PNG / JPG / WebP / SVG 等）へ K-GG のグラデーションを適用しようとすると、従来は画面全体に単一のグラデーションしか割り当てられず、色面ごとに異なるグラデーションを重ねて立体感や質感を作るには外部デザインツールへ持ち帰る必要があった。

## 変更理由

グラデーションをより直感的に適用し、クオリティの高いデザインを手軽に作成できるようにするため。元画像・SVG の色域ごとに K-GG のグラデーションを割り当て、ソフトライト（Soft Light）を中心に合成モードやなじみ具合を後から調整できるようにする。

## ゴール・成功条件

1. PNG / JPG / WebP / SVG を読み込み、キャンバス上の対象画素をクリックすることで OKLab 知覚色空間で類似する色域全体（または連結領域のみ）を選択し、色域ごとに独立した K-GG グラデーションを割り当てられる。
2. 合成モードの既定値は `softLight` とし、後から `normal` / `overlay` / `multiply` / `screen` / `hardLight` / `linearLight` / `color` / `darken` / `lighten` と不透明度、許容値（Tolerance）、境界ぼかし（Feather）を色域ごとに調整できる。
3. 色域を選択すると、右サイドバーの Gradient Ramp とキャンバス上のグラデーションハンドルがその色域専用のグラデーション編集へ即時同期し、初回割り当て時はその色域の外接矩形（バウンディングボックス）へアンカーが自動フィットする。
4. 自動抽出された主要色チップからの選択、ホバー時の色域プレビュー、Shift クリックによる色域統合、Alt クリックによる除外、Before/After 比較、ワンクリック調和グラデーション生成を利用できる。
5. 合成結果はベース色場として既存の Effect Stack・Preview・静止画/連番/動画 Export へ一貫して渡される。外部画像本体は Portable な Preset に保存せず（PRESET-002）、未読込時や Thumbnail 生成時は通常のグラデーションへ安全にフォールバックする。

## 対象

- `CURRENT-GRADIENT`: 色域別グラデーション（Color Regions）の生成・編集・描画契約の追加
- `CURRENT-PRESET`: `colorRegions` 設定の正規化・保存互換（外部画像非保存を含む）
- WebGL2 専用合成パス（`ColorRegionsRenderer`）と全シェーダーのコンパイル検証
- Undo / Redo 履歴、Preset 保存・読込、右サイドバー UI、キャンバス上インタラクション

## 対象外

- 元画像・SVG バイナリ本体の Preset / ローカルストレージへの永続化
- 色域ごとの独立したキーフレームトラック（将来拡張）
- 2D Canvas フォールバック環境での完全なマルチリージョン合成

## 影響を受ける現行仕様

- [Gradient System](../../../specs/current/gradient-system.md)
- [Preset System](../../../specs/current/preset-system.md)

## 関連ADR

- [ADR-20261224-gradient-color-field-pass](../../../adr/20261224-gradient-color-field-pass.md)

## 主なリスク

- WebGL2 リソース（FBO / Texture / Program）の解放漏れおよびコンテキストロスト時の復旧
- 既存 Preset・通常グラデーション描画・Effect Stack への意図しない影響
- SVG 読み込み時の XSS / 外部リソース参照（`shapesLibrary.ts` と同等のサニタイズで防止）

## 未決定事項

- なし（初回実装スコープについてユーザー合意済み）

## Finalization

- Finalized: 2026-12-25
- Outcome: `follow-up`
- Mode: historical migration; this move does not claim that every acceptance criterion passed.
- Follow-up: issue-needed: 人間レビュー、実GPU・Tauri UIの手動確認
