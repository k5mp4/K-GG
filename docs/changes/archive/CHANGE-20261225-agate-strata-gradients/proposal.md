---
type: change
id: CHANGE-20261225-agate-strata-gradients
title: 瑪瑙と積層のグラデーション、輪郭距離の共通化
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-25
updated: 2026-12-26
current_specs: [CURRENT-GRADIENT, CURRENT-PRESET]
related_adrs: []
related_code: [src/lib/contourField.ts, src/lib/surfacePattern.ts, src/lib/surfacePatterns.ts, src/lib/agate.ts, src/lib/strata.ts, src/lib/flowLines.ts, src/components/SurfacePatternPanel.tsx, src/components/GradientTypeSelector.tsx, src/shaders/gradient.frag.glsl, src/lib/webgl.ts]
related_tests: [src/lib/surfacePatterns.test.ts, src/lib/contourField.test.ts, tests/e2e/flow-lines.spec.ts]
human_review: completed
outcome: follow-up
follow_up: "issue-needed: Release Gateの未確認項目（validation.md参照）"
---

# 瑪瑙と積層のグラデーション、輪郭距離の共通化

## 背景・問題

Shapesの輪郭に反応するテクスチャは流れの線だけで、輪郭までの距離も流れの線専用だった。別のテクスチャを足すたびに、保存、Preset、動きの判定、描画、設定欄へ同じ分岐を書き足す必要があった。

## 変更理由

Direct request。読み込んだ形の面に載るテクスチャを増やす。色は必ずGradient Rampから取り、形そのものは作らない。

## ゴール・成功条件

- 流れの線の描画を変えずに、輪郭距離と設定の扱いを共通化する。
- グラデーション形式から「瑪瑙の縞」と「積層」を選び、Ramp編集、アンカー、エフェクト、書き出しと組み合わせられる。
- どちらもShapesの輪郭に反応し、範囲より内側の画は変わらない。
- 既存のPresetと描画は変わらない。

## 対象

GRAD-033、GRAD-034、PRESET-029。詳細は[delta.md](delta.md)。

## 対象外

- 他のテクスチャ形式（襞、薄膜、マーブリングなど）
- 形状の生成、読み込んだSVGのPreset保存
- キーフレームによる各値の制御

## 主なリスク

- 全Generatorのシェーダーが長くなり、コンパイル時間が延びる。
- 積層は影のために1画素で高さを11回計算するため、低速なGPUでは高解像度で重くなる可能性がある。

## Finalization

- Finalized: 2026-12-26
- Outcome: `follow-up`
- Mode: normal implementation finalization.
- Follow-up: issue-needed: Release Gateの未確認項目（validation.md参照）
