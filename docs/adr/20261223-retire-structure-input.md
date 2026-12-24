---
id: ADR-20261223-retire-structure-input
title: 構造入力を廃止しMaterial FieldをIce内部の値にする
status: accepted
date: 2026-12-23
deciders: [owner]
related_specs: []
supersedes: []
---

# ADR-20261223-retire-structure-input: 構造入力を廃止しMaterial FieldをIce内部の値にする

## コンテキスト

[ADR-20261019](./20261019-ice-material-field.md)は、氷の厚みや亀裂をGradientの配色にも使えるよう、`materialField`をGradientとIceで共有した。その後Iceは独自のノイズで表面を作るようになり、亀裂を使わなくなった。利用者からは、構造入力の効果が分かりにくく、機能自体があまり必要ないとの判断が示された。

## 決定

1. Gradientの構造入力（`gradient.fieldInput`）を、UI、保存、描画、外部操作から削除する。専用のGenerator variantとMeshの`v` lookupも削除する。
2. 「共通の構造」の編集UIは、Gradient側とIce側の両方から削除する。kgg-control/MCPの`materialField`も公開しない。
3. `materialField`の保存値は、Iceの厚みと模様の位置を決める内部の値として残す。亀裂（`cracks`）は使う機能がなくなるため削除する。
4. 旧Presetは変換せずに読み込み、廃止した値を無視して、次の保存で取り除く。

## 理由

構造入力は選択肢とスライダーを常に占有する一方、既定の「なし」では共通の構造を動かしても何も変わらない。Iceの描画は`materialField`を読むため、保存値まで消すと既存のIce Presetの見た目が変わる。

## 代替案

| 案 | 採用しなかった理由 |
| --- | --- |
| 構造入力が「なし」のときだけUIを隠す | 必要性の低い機能と専用の描画経路が残る |
| `materialField`を保存値ごと削除し、Iceを固定値で描く | 値を変更した既存のIce Presetの見た目が変わる |

## 結果

### 利点

- Gradient RampとIceの設定欄が短くなる。
- Generatorの専用variantとMeshのlookup textureが不要になる。

### 欠点・コスト

- 構造入力を使っていた旧Presetは、通常のグラデーションに戻る。
- Iceの厚みと模様のSeedは画面から変更できない。Presetにある値は引き続き使われる。

## 再検討条件

Iceの厚みやSeedを画面から変えたいという要求が出た場合は、`ice`の設定として追加することを検討する。
