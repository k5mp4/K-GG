# Delta

## ADDED Requirements

### GRAD-033 瑪瑙の縞（Agate）

`agate`形式を追加する。`contrast`が0のときLinearと一致し、位相0と1、フル描画とタイル描画が一致する。Shapesが有効なとき、`contourReach`の範囲で縞が輪郭に沿い、範囲の内側の画は変わらない。

### GRAD-034 積層（Strata）

`strata`形式を追加する。`relief`、`blend`、`shadow`が0のとき、アンカー間を等間隔の単色に分ける。影は色を暗くするだけで、位相0と1、フル描画とタイル描画が一致する。Shapesが有効なとき、段が輪郭に沿って入れ子になる。

### PRESET-029 瑪瑙の縞と積層の保存互換

`gradient.agate`と`gradient.strata`を保存し、欠けた値は既定値で補う。

## MODIFIED Requirements

### GRAD-001 対応するグラデーションとRamp

選択できる形式に2種類を加える。

### GRAD-032 流れの線（Flow Lines）とShapes輪郭への追従

輪郭までの距離と重みをGRAD-033、GRAD-034と共有する。描画と設定は変わらない。

## REMOVED Requirements

なし。
