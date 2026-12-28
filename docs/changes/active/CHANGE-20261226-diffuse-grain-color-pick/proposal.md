---
type: change
id: CHANGE-20261226-diffuse-grain-color-pick
title: Diffuse grain pattern, color pick, and link contrast
status: draft
change_kind: F
owners: [maintainer]
created: 2026-12-26
updated: 2026-12-26
current_specs: [CURRENT-EFFECT-STACK]
related_adrs: []
related_code: [src/shaders/diffuse-scatter.glsl, src/lib/blueNoise.ts, src/features/diffuse/diffuseCompare.ts, src/components/DiffuseScatterControls.tsx]
related_tests: [src/lib/blueNoise.test.ts, src/features/diffuse/diffuseCompare.test.ts, src/features/diffuse/DiffuseCompareOverlay.test.tsx]
human_review: required
---

# Diffuse grain pattern, color pick, and link contrast

試作段階のChange。見た目の採否を決めるまで`draft`のまま置く。

## 背景・問題

Noise LinkedのDiffuseは、Noiseが画像を引き伸ばす場所で広く、縮める場所で鋭くにじむ。この強弱はNoiseの設定だけで決まり、単独では調整できない。粒は独立した乱数なので、偶然の塊が目立つ。

## 変更理由

粒の質と強弱を利用者が選べるようにし、従来のNoise Linkedと並べて判断できるようにする。

## ゴール・成功条件

- 粒の分布、色の選び方、強弱を個別に変えられる。
- 新しい値を持たないPresetの描画は変わらない。
- 従来のNoise Linkedと現在の設定を、同じ時刻の同じ画像で比較できる。

## 対象

DiffuseのBlock／Smooth、Presetの追加項目、パネル、プレビューの比較表示。

## 対象外

- Dither／Halftone／ASCII／Stippleの変更
- 4点の強さでぼかしと散布を連動させるBlur Map（試作したが、使いにくいため廃止した）
- kg_DiffuseScatterのDarken、Lighten、Inverse map、Direction
- 比較表示の保存と書き出し

## 影響を受ける現行仕様

- [Effect Stack](../../../specs/current/effect-stack.md)

## 関連ADR

- なし

## 主なリスク

- `similar`は5回、`average`は4回、`misregister`は3回、1画素あたりに色を読む。
- `beforeColor`は入力によって座標の散布へ切り替わり、見た目が変わる。
- 比較表示中は1フレームを2回描画する。
- Tile出力の境界と、画像グラデーションの保護経路は確認していない。

## 未決定事項

- 新しい方式を既定にするか、選択式のまま残すか。
- Link Contrastの範囲と曲線。
