---
type: change
id: CHANGE-20261225-surface-patterns-as-noise
title: 面に模様を描く6種類をNoiseの種類へ移動
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-25
updated: 2026-12-26
current_specs: [CURRENT-GRADIENT, CURRENT-PRESET, CURRENT-WEBGL-PERFORMANCE]
related_adrs: [ADR-20260929-noise-shader-variants]
related_code: [src/lib/surfacePatterns.ts, src/types/distortion.ts, src/store/documentModel.ts, src/shaders/gradient.frag.glsl, src/lib/webgl.ts, src/lib/sceneRenderPlan.ts, src/components/NoiseDistortionPanel.tsx, src/components/SurfacePatternPanel.tsx, src/features/effectStack/effectStackView.ts]
related_tests: [src/lib/surfacePatterns.test.ts, src/lib/webglExportPrograms.test.ts, tests/e2e/flow-lines.spec.ts, tests/e2e/reaction-diffusion.spec.ts, tests/e2e/shaders.spec.ts]
human_review: completed
outcome: follow-up
follow_up: "issue-needed: Release Gateの未確認項目（validation.md参照）"
---

# 面に模様を描く6種類をNoiseの種類へ移動

## 背景・問題

流れの線、瑪瑙の縞、積層、反応拡散、干渉の帯、ひだは、グラデーション形式として実装していた。このため模様を選ぶとRadialやMeshなどの配置を使えなかった。

## 変更理由

Direct request「グラデーション形式ではなくて、ノイズの一つの形式としてそれぞれ格納するようにしてください。」

## ゴール・成功条件

- 6種類をNoiseのTypeから選べ、グラデーション形式の一覧には表示しない。
- すべてのグラデーション形式の上に模様を描ける。
- グラデーション形式として保存した模様を、読込時にNoiseへ移す。
- 模様を使わない場合の描画とコンパイル時間は変わらない。

## 対象

GRAD-001、GRAD-032〜037、PRESET-028〜031、PERF-010。詳細は[delta.md](delta.md)。

## 対象外

- 新しい模様の追加
- 模様と従来のNoiseの同時使用、Color Regionsの色域ごとの模様の設定

## 設計

模様はEffect Stackのpassにせず、Generatorが描く。模様はRampの位置を決めるものであり、描き終わった画に掛けるpassからは元の位置を取り出せないためである。描画時はNoiseレイヤーを除いた構成で残りのEffect Stackを実行する。

## 主なリスク

- Effect StackでNoiseを並べ替えても、模様の結果は変わらない。
- 模様をグラデーション形式として保存したPresetは、同時に使っていた従来のNoiseを失う。

## Finalization

- Finalized: 2026-12-26
- Outcome: `follow-up`
- Mode: normal implementation finalization.
- Follow-up: issue-needed: Release Gateの未確認項目（validation.md参照）
