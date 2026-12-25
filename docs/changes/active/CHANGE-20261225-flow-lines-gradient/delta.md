# Delta

## ADDED Requirements

### GRAD-032 流れの線（Flow Lines）とShapes輪郭への追従

`flowLines`形式を追加する。`contrast`が0のときLinearと一致し、位相0と1、フル描画とタイル描画が一致する。Shapesが有効なとき、`contourReach`の範囲で線が輪郭と平行になり、範囲の内側の画は変わらない。

### SHAPES-005 色の付け方

`colorMode: 'original'`は完成した画を色を変えずに形へ表示する。既定の`ramp`は従来と同じ。

### PRESET-028 流れの線とShapesの色の付け方の保存互換

`gradient.flowLines`と`shapes.colorMode`を保存し、欠けた値は既定値で補う。

## MODIFIED Requirements

### GRAD-001 対応するグラデーションとRamp

選択できる形式を7種類から8種類にする。

## REMOVED Requirements

なし。
