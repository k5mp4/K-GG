---
type: change
id: CHANGE-20261225-print-film-pattern-noises
title: 光のヴェール、鱗と羽、準結晶、特色の版ずれ、薄膜の干渉色をNoiseの種類として追加
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-25
updated: 2026-12-26
current_specs: [CURRENT-GRADIENT, CURRENT-PRESET, CURRENT-WEBGL-PERFORMANCE]
related_adrs: [ADR-20260929-noise-shader-variants]
related_code: [src/lib/veil.ts, src/lib/scales.ts, src/lib/quasicrystal.ts, src/lib/misregistration.ts, src/lib/thinFilm.ts, src/lib/surfacePatterns.ts, src/shaders/gradient.frag.glsl, src/lib/webgl.ts, src/lib/webglShaderSources.ts, src/components/SurfacePatternPanel.tsx, packages/kgg-control/src/parameterLimits.ts]
related_tests: [src/lib/surfacePatterns.test.ts, tests/e2e/flow-lines.spec.ts, tests/e2e/shaders.spec.ts]
human_review: completed
outcome: follow-up
follow_up: "issue-needed: Release Gateの未確認項目（validation.md参照）"
---

# 光のヴェール、鱗と羽、準結晶、特色の版ずれ、薄膜の干渉色をNoiseの種類として追加

## 背景・問題

新しい描画の習作17種のうち、6種（この5種と襞）が選ばれた。襞は`folds`としてCHANGE-20261225-surface-patterns-as-noiseでNoiseの種類になっている。

## 変更理由

Direct request「光のヴェール、襞、鱗と羽、準結晶、特色の版ずれ、薄膜の干渉色をそれぞれノイズのタイプとして搭載」。

## ゴール・成功条件

- 5種をNoiseのTypeから選び、設定を変え、保存できる。
- 強さ0では元の画と一致し、ループの両端、タイル書き出しとフル描画が一致する。
- 既存の種類とPresetの描画は変わらない。

## 対象

GRAD-038〜042、PRESET-032、PERF-010。詳細は[delta.md](delta.md)。

## 対象外

- 模様どうし、模様と従来のNoiseの同時使用
- 各値のキーフレーム

## 設計

既存の模様の登録表と専用Generatorを使う。特色の版ずれと薄膜の干渉色は、Rampの位置ではなく描いた後の色を加工する関数（`patternFinish`）で実装する。

## 主なリスク

- 特色の版ずれの紙の色と薄膜の虹色は、Rampにない色を含む。
- 種類を初めて選んだとき、専用Generatorの準備が終わるまで元のグラデーションが表示される。

## Finalization

- Finalized: 2026-12-26
- Outcome: `follow-up`
- Mode: normal implementation finalization.
- Follow-up: issue-needed: Release Gateの未確認項目（validation.md参照）
