# Delta

## ADDED Requirements

### GRAD-035 反応拡散（Reaction-Diffusion）

`reactionDiffusion`形式を追加する。`contrast`が0のときLinearと一致し、位相0と1、フル描画とタイル描画、書き出しと計算を終えたプレビューが一致する。Shapesが有効なとき、模様は形状の中だけに輪郭から育ち、形状の回転に付いて回る。

### PRESET-030 反応拡散の保存互換

`gradient.reactionDiffusion`を保存し、欠けた値は既定値で補う。

## MODIFIED Requirements

### GRAD-001 対応するグラデーションとRamp

選択できる形式に1種類を加える。

## REMOVED Requirements

なし。
