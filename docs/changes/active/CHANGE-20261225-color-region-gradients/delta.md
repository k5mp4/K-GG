# Spec Delta: CHANGE-20261225-color-region-gradients

## 対象 Current Spec

- `CURRENT-GRADIENT` ([gradient-system.md](../../../specs/current/gradient-system.md))
- `CURRENT-PRESET` ([preset-system.md](../../../specs/current/preset-system.md))

## ADDED Requirements

### `GRAD-031` 画像・SVGの色域別グラデーション適用（Color Regions）

- PNG / JPG / WebP / SVG を読み込み、OKLab 知覚色空間で類似する色域ごとに独立した K-GG グラデーション（最大 16 色域）を割り当てて合成する。
- キャンバスクリックで類似色域全体を選択し、未割り当て色域には既定 `softLight`・不透明度 100% で新規色域を作成して外接矩形へアンカーを自動フィットする。
- 既存色域クリック時は右サイドバーの Gradient Ramp とキャンバスハンドルを対象色域のグラデーションへ即時同期する。
- Shift+クリックで類似色追加（最大 8 色）、Alt+クリックで除外色追加（最大 4 色）、横ドラッグで許容値調整、連結領域のみ（`contiguous`）切替、自動抽出色チップ、ワンクリック調和配色、Before/After 比較を提供する。
- 各色域のグラデーションを既存の Effect Stack で評価した後に、WebGL2 専用パス（`ColorRegionsRenderer`）で元画像・SVG の鮮明な色域マスク内へ合成する（エフェクトはグラデーション側だけに掛かり、SVG の輪郭や元画像本体は歪めない）。

### `PRESET-027` Color Regions設定の保存互換

- `colorRegions` 設定（有効状態、配置モード、選択中色域 ID、各色域の色条件・合成設定・グラデーション）を Preset・Undo/Redo・Store 永続化対象とする。
- 元画像・SVG バイナリ本体は Portable な Preset へ保存せず（`PRESET-002`）、未読込時および Thumbnail 生成時は通常のグラデーション描画へ安全にフォールバックする。

## MODIFIED Requirements

- なし（既存のグラデーション・Effect Stack・Preset 互換性を維持）

## REMOVED Requirements

- なし
