# Delta

## ADDED Requirements

なし。

## MODIFIED Requirements

- UI-009: 適用順の表示行を削除し、一覧のアクセシブルネームだけに残す。
- UI-033: Iceのパネルから「内部の構造（共有）」を削除する。
- ICE-001: `materialField`を、編集UIと外部操作を持たないIceの内部の値にする。
- PRESET-024: `gradient.fieldInput`と`materialField.cracks`を読み捨て、次の保存で取り除く。
- PERF-011: 場付きGenerator variantを削除する。

## REMOVED Requirements

- GRAD-028: 構造入力を廃止する。該当する旧Presetは通常のグラデーションとして描画する。
- UI-032: 構造入力と共通の構造のUIを廃止する。
