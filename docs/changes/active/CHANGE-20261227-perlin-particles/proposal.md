---
type: change
id: CHANGE-20261227-perlin-particles
title: 3D Perlin particles
status: review
change_kind: F
owners: [maintainer]
created: 2026-12-27
updated: 2026-12-27
current_specs: [CURRENT-EFFECT-STACK, CURRENT-UI-CONTROLS, CURRENT-PRESET]
related_adrs: []
related_code: [src/shaders/particles.vert.glsl, src/shaders/particles.frag.glsl, src/components/PerlinParticlesPanel.tsx, src/lib/webgl.ts]
related_tests: [tests/e2e/shaders.spec.ts, src/components/SandboxPanel.test.tsx, src/lib/perlinParticlesPreset.test.ts]
human_review: required
---

# 3D Perlin particles

## 背景・問題

Direct request。参考GIFのような波打つ球殻と速度によるグラデーションを既存のランプで作りたい。

## ゴール・成功条件

V2の固定段に透視投影した3D Perlin粒子を追加。速度と寿命でランプを引き、同一時刻で再現できる。従来のエミッターとWebGPU流体は変更しない。

## 検証

shaders.spec.tsで膨張、速度色、寿命色、深度、周期を実描画で比較する。大量粒子の実機GPU負荷とTauriでの目視はRelease Gate。
