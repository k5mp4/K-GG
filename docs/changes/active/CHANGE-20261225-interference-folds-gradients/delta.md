# Delta

## ADDED Requirements

### GRAD-036 干渉の帯（Interference）

`interference`形式を追加する。`contrast`が0のときLinearと一致し、位相0と1、フル描画とタイル描画が一致する。Shapesが有効なとき、`contourReach`の範囲で帯が輪郭に沿い、範囲の内側の画は変わらない。

### GRAD-037 ひだ（Folds）

`folds`形式を追加する。`contrast`が0のときLinearと一致し、位相0と1、フル描画とタイル描画が一致する。Shapesが有効なとき、`contourReach`の範囲でひだが輪郭と平行になり、範囲の内側の画は変わらない。

### PRESET-031 干渉の帯とひだの保存互換

`gradient.interference`と`gradient.folds`を保存し、欠けた値は既定値で補う。

## MODIFIED Requirements

### GRAD-001 対応するグラデーションとRamp

選択できる形式に2種類を加える。

### PERF-010 操作手順と比較

Generatorのvariantを、Noise種別に加えて模様ごとに分ける。準備が終わるまではLinearを描く。

## REMOVED Requirements

なし。
