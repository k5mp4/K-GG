---
type: change
id: CHANGE-20261225-flow-lines-gradient
title: 流れの線グラデーションとShapes輪郭への追従
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-25
updated: 2026-12-26
current_specs: [CURRENT-GRADIENT, CURRENT-EFFECT-STACK, CURRENT-PRESET]
related_adrs: []
related_code: [src/lib/flowLines.ts, src/components/SurfacePatternPanel.tsx, src/components/GradientTypeSelector.tsx, src/components/ShapesPanel.tsx, src/shaders/gradient.frag.glsl, src/shaders/shapes.frag.glsl, src/lib/webgl.ts, src/lib/renderFrame.ts, src/types/shapes.ts]
related_tests: [src/lib/surfacePatterns.test.ts, src/lib/renderFrame.test.ts, src/types/shapes.test.ts, src/lib/presetModel.shapes.test.ts, tests/e2e/flow-lines.spec.ts]
human_review: completed
outcome: follow-up
follow_up: "issue-needed: Release Gateの未確認項目（validation.md参照）"
---

# 流れの線グラデーションとShapes輪郭への追従

## 背景・問題

K-GGのグラデーションは面を滑らかに塗る形式だけで、線の密度と流れで面を見せるテクスチャを作れない。Shapesは読み込んだ形を描けるが、画をRampで塗り直すため、作ったテクスチャをその色のまま形へ載せられない。

## 変更理由

Direct request。K-GGの目的である「読み込んだ形の面に描くテクスチャ」を広げる。色は必ずGradient Rampから取り、形そのものは作らない。

## ゴール・成功条件

- グラデーション形式から「流れの線」を選び、既存のRamp編集、アンカー、エフェクト、書き出しと組み合わせられる。
- Shapesの形の輪郭へ線を沿わせられる。
- 完成した画を色を変えずに形へ載せられる。
- 既存のPresetと描画は変わらない。

## 対象

GRAD-032、SHAPES-005、PRESET-028。詳細は[delta.md](delta.md)。

## 対象外

- 折り目（D）と干渉模様（E）の形式
- 形状の生成、読み込んだSVGのPreset保存
- キーフレームによる流れの線の各値の制御

## Finalization

- Finalized: 2026-12-26
- Outcome: `follow-up`
- Mode: normal implementation finalization.
- Follow-up: issue-needed: Release Gateの未確認項目（validation.md参照）
