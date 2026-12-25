---
type: change
id: CHANGE-20261225-interference-folds-gradients
title: 干渉の帯とひだのグラデーション、模様ごとのシェーダー
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-25
updated: 2026-12-26
current_specs: [CURRENT-GRADIENT, CURRENT-PRESET, CURRENT-WEBGL-PERFORMANCE]
related_adrs: [ADR-20260929-noise-shader-variants]
related_code: [src/lib/interference.ts, src/lib/folds.ts, src/lib/surfacePatterns.ts, src/shaders/gradient.frag.glsl, src/lib/webglShaderSources.ts, src/lib/sceneRenderPlan.ts, src/lib/webgl.ts, src/lib/shaderWarmup.ts, src/lib/exportCanvas.ts, src/lib/presetThumbnail.ts, src/components/SurfacePatternPanel.tsx]
related_tests: [src/lib/surfacePatterns.test.ts, src/lib/webglExportPrograms.test.ts, tests/e2e/flow-lines.spec.ts, tests/e2e/shaders.spec.ts]
human_review: completed
outcome: follow-up
follow_up: "issue-needed: Release Gateの未確認項目（validation.md参照）"
---

# 干渉の帯とひだのグラデーション、模様ごとのシェーダー

## 背景・問題

読み込んだ形の面に載せるテクスチャとして提案した3案のうち、干渉の帯とひだが残っていた。

実装中に、模様を足すたびにシェーダーのコンパイルが延びていたことが分かった。模様はGeneratorの呼び出し箇所ごとに展開される。RTX 3060 Ti（Direct3D 11）では、起動時に待つbootstrap Programが3秒から22秒、Noiseを含むGeneratorが9秒から154秒になっていた。後者は30秒の打ち切り時間を超える。

## 変更理由

Direct request。色は必ずGradient Rampから取り、形そのものは作らない。起動の遅延は、模様を使わない利用者にも影響するため同時に直す。

## ゴール・成功条件

- 「干渉の帯」と「ひだ」を選び、Ramp、アンカー、エフェクト、書き出し、Shapesの輪郭と組み合わせられる。
- 模様を使わない場合のコンパイル時間が、模様を追加する前と同じ程度に戻る。
- どの模様のGeneratorも30秒以内に準備できる。
- 既存のPresetの描画は変わらない。

## 対象

GRAD-036、GRAD-037、PRESET-031、PERF-010。詳細は[delta.md](delta.md)。

## 対象外

- 薄膜、マーブリングなど他の形式
- キーフレームによる各値の制御、読み込んだSVGのPreset保存

## 主なリスク

- 模様を初めて選んだとき、準備が終わるまで数秒間Linearが表示される。
- 他のシェーダーの準備中に選ぶと、その完了まで待つ。

## Finalization

- Finalized: 2026-12-26
- Outcome: `follow-up`
- Mode: normal implementation finalization.
- Follow-up: issue-needed: Release Gateの未確認項目（validation.md参照）
