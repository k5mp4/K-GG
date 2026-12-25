# Delta

## ADDED Requirements

### GRAD-038 光のヴェール（Light Veil）

`noiseDistortion.type: 'veil'`を追加する。折り重なる膜の重なりをRampの位置として描く。

### GRAD-039 鱗と羽（Scales）

`noiseDistortion.type: 'scales'`を追加する。重なり合う鱗を1枚ずつグラデーションで塗る。

### GRAD-040 準結晶（Quasicrystal）

`noiseDistortion.type: 'quasicrystal'`を追加する。4〜12方向の波を足し、繰り返さない対称模様を描く。

### GRAD-041 特色の版ずれ（Misregistration）

`noiseDistortion.type: 'misregistration'`を追加する。Rampの3色の網点をずらして重ねる。

### GRAD-042 薄膜の干渉色（Thin Film）

`noiseDistortion.type: 'thinFilm'`を追加する。膜の厚みによる虹色と光沢を画に重ねる。

### PRESET-032 5種の保存互換

設定を`noiseDistortion`の種類名のフィールドへ保存し、欠けた値は既定値で補う。

## MODIFIED Requirements

### PERF-010 操作手順と比較

模様1種類だけを含むGeneratorの対象に5種を加える。

## REMOVED Requirements

なし。
