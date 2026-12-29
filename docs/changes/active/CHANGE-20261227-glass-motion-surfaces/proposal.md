---
type: change
id: CHANGE-20261227-glass-motion-surfaces
title: Glassに動きの異なる表面を7種追加
status: draft
change_kind: F
owners: [maintainer]
created: 2026-12-27
updated: 2026-12-27
current_specs: [CURRENT-EFFECT-STACK, CURRENT-UI-CONTROLS, CURRENT-PRESET, CURRENT-VIDEO-EXPORT, CURRENT-WEBGL-PERFORMANCE]
related_adrs: []
related_code: [src/shaders/postprocess/glass-motion.glsl, src/lib/glass.ts, src/lib/postprocessAnimation.ts, src/lib/webglShaderSources.ts, src/lib/webgl.ts, src/components/PostprocessPanel.tsx]
related_tests: [tests/e2e/glass-motion.spec.ts, tests/e2e/shaders.spec.ts, src/lib/glass.test.ts, src/lib/postprocessAnimation.test.ts, src/lib/webglShaderSources.test.ts, src/lib/webglExportPrograms.test.ts, src/store/gradientStore.glass.test.ts, src/components/PostprocessPanel.test.tsx, src/features/effectStack/effectStack.test.ts]
human_review: required
---

# Glassに動きの異なる表面を7種追加

## 背景・問題

Glassの表面はOrganicとRippleの2種で、Organicは同じ起伏が揺れるだけ、Rippleは同心円が進むだけになる。どの設定でも動きの印象が変わらない。

## 変更理由

ガラスの見え方は効果として使えるため、動き方の種類を増やして使える場面を広げる。

## ゴール・成功条件

- Flow、Melt、Slab、Fluted、Liquid、Sheets、Cellophaneを選べる。
- どの設定でもAnimationループの継ぎ目が見えない。
- OrganicとRippleの描画、既存Presetの外観、OrganicとRippleのShader準備時間が変わらない。
- プレビュー、一般postprocess programによる代替描画、タイル出力で同じ画像になる。

## 対象

GlassのSurface Typeとその設定、Presetの追加項目、パネルとVJの項目の出し分け、タイル出力の余白、Shaderの準備単位。

## 対象外

- OrganicとRippleの既存の問題（屈折方向の正規化で傾きの大きさが反映されないこと、専用programでComplexityが3で頭打ちになること、Rippleが内向きに進むこと）
- 動く表面へのNoise Distortion Influenceの適用
- 内蔵Presetの追加

## 影響を受ける現行仕様

- [Effect Stack](../../../specs/current/effect-stack)
- [UI Controls](../../../specs/current/ui-controls)
- [Preset System](../../../specs/current/preset-system)
- [Video Export](../../../specs/current/video-export)
- [WebGL Performance](../../../specs/current/webgl-performance)

## 関連ADR

- なし。表面ごとの専用programは、3D形状やNoise種別で採用済みの分け方に従う。

## 主なリスク

- 初めて選んだ表面は、Shaderの準備が終わるまでGlassなしで表示される。
- 一般postprocess programは7種すべてを含むため、準備時間が延びる。使うのはLegacy pipelineと、専用programのコンパイルに失敗した環境に限られる。

## 未決定事項

なし
