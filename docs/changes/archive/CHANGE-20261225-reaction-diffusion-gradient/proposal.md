---
type: change
id: CHANGE-20261225-reaction-diffusion-gradient
title: 反応拡散グラデーション
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-25
updated: 2026-12-26
current_specs: [CURRENT-GRADIENT, CURRENT-PRESET]
related_adrs: []
related_code: [src/lib/reactionDiffusion.ts, src/lib/reactionDiffusionRenderer.ts, src/lib/surfacePatterns.ts, src/components/SurfacePatternPanel.tsx, src/components/GradientTypeSelector.tsx, src/components/GradientCanvas.tsx, src/shaders/gradient.frag.glsl, src/lib/webgl.ts, src/lib/renderFrame.ts, src/lib/exportCanvas.ts]
related_tests: [src/lib/reactionDiffusion.test.ts, src/lib/renderFrame.test.ts, tests/e2e/reaction-diffusion.spec.ts, tests/e2e/shaders.spec.ts]
human_review: completed
outcome: follow-up
follow_up: "issue-needed: Release Gateの未確認項目（validation.md参照）"
---

# 反応拡散グラデーション

## 背景・問題

流れの線、瑪瑙、積層は式から直接求まる模様で、隣同士が影響し合って育つ迷路や珊瑚のような模様は作れない。

## 変更理由

Direct request。「読み込んだ形の面に描くテクスチャ」を広げる。色は必ずGradient Rampから取り、形そのものは作らない。

## ゴール・成功条件

- グラデーション形式から「反応拡散」を選び、4種類の模様を既存のRamp編集、エフェクト、書き出しと組み合わせられる。
- Shapesの形の中だけに、輪郭から育つ模様を描ける。
- 計算を伴っても、シーク、ループ、タイル、書き出しが同じ画になる。
- 既存のPresetと描画は変わらない。

## 設計

前フレームへ依存する計算を、再現できる描画として扱うため、必ず初期状態から計算し、途中経過をスナップショットに残す。表示は時刻からスナップショットを引くだけにする。

## 対象

GRAD-035、PRESET-030。詳細は[delta.md](delta.md)。

## 対象外

- 供給率・除去率の直接編集
- 画像の明暗による模様の制御
- キーフレームによる各値の制御

## Finalization

- Finalized: 2026-12-26
- Outcome: `follow-up`
- Mode: normal implementation finalization.
- Follow-up: issue-needed: Release Gateの未確認項目（validation.md参照）
