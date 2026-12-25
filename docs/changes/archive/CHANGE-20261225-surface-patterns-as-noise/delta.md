# Delta

## ADDED Requirements

なし。

## MODIFIED Requirements

### GRAD-001 対応するグラデーションとRamp

選択できる形式から模様の6種類を除き、7種類に戻す。

### GRAD-032〜037 面に描く模様

Noiseの種類とし、設定を`noiseDistortion`へ移す。選択中のグラデーションのRamp位置を下地にする。MeshとFreeformでは画を縦方向にずらす。Color Regionsは全色域で同じ模様を使う。

### PRESET-028〜031 模様の保存互換

`noiseDistortion.<種類名>`へ保存する。グラデーション形式として保存した模様は、読込時にLinearとNoiseの組へ移す。

### PERF-010 操作手順と比較

模様のvariantを選ぶ基準をグラデーション形式からNoiseの種類へ変える。

## REMOVED Requirements

なし。
