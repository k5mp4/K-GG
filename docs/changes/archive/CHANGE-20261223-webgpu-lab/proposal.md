---
type: change
id: CHANGE-20261223-webgpu-lab
title: WebGPU rendering and fluid feasibility
status: archived
change_kind: X
owners: [maintainer]
created: 2026-12-23
updated: 2026-12-25
current_specs: [CURRENT-UI-CONTROLS]
related_adrs: [ADR-20261223-webgpu-lab]
related_code: [src/components/SimulationPanel.tsx, src/components/GradientCanvas.tsx, src/rendering/webgpu/preview.mjs, src/lib/renderFrame.ts, src/lib/webgl.ts, tools/webgpu-lab/lab.mjs, tools/webgpu-lab/flow.mjs, tools/webgpu-lab/flow.wgsl, tools/webgpu-lab/vectorField.mjs, tools/webgpu-lab/vectorField.wgsl]
related_tests: [tools/webgpu-lab/run.mjs, tools/webgpu-lab/check-sandbox.mjs, src/lib/renderFrame.test.ts, src/components/SandboxPanel.test.tsx]
human_review: required
outcome: follow-up
migration: historical
follow_up: "issue-needed: 人間レビュー、Tauri・Firefox・Safari・別GPU・長時間運転・device lossの確認"
---

# WebGPU描画と流体の技術検証

## 背景・問題

Direct request。流体や映像解析のためCompute導入を検討する。実機での互換性、画素差、転送負荷が不明である。

## ゴール・成功条件

- AC-001 同じ入力で旧4色とNoise、履歴をGLSL/WGSLで比較し、複数解像度の計測条件と結果を保存する。
- AC-002 調整可能な流体で速度と染料の変化、有限値、リセット再生を検査する。
- AC-003 初期化失敗時のGL描画を検査し、環境別の根拠と移行条件を記録する。
- AC-004 追加依頼。WebGPUで生成した同一の3D Vector FieldをFlow GradientとRamp Warpから参照し、場の表示、再生、配色、履歴、変形の有無を実機で検査する。
- AC-005 追加依頼。2D流体のRGB移流とドラッグ注入、個別の位置と速度を持つ粒子の独立運動と流体追従、両者の重ね合わせを検査する。

- AC-007 粒子のランプ参照を横位置、ランダム、寿命、ランダム＋寿命から選択できる。寿命内の固定、補間、再生成時の更新、停止中の切替を検証する。
- AC-006 追加依頼。SANDBOXから流体と粒子を有効にし、メインキャンバスでの元画像の変形と暗くなる画素の確認、ドラッグ、粒子とランプの色の一致（無彩色を含む）と自動噴射OFF時の移動、モード切替、OFF時の復帰、WebGPU非対応時の案内と元のCanvas維持を確認する。

## 対象と対象外

[検証設計](../../../development/webgpu-lab.md)、独立ツールと[UI-010](../../../specs/current/ui-controls.md)のメインキャンバスの流体変形。製品のWebGL、Preset、出力契約は維持する。Issueの外部作成は依頼範囲外。

## 主なリスクと未決定事項

別GPUの浮動小数点差と同期方式による測定偏りを記録する。正式統合と標準化の可否は後続判断。有効時は既存PreviewとGPU負荷が重なる。

## Finalization

- Finalized: 2026-12-25
- Outcome: `follow-up`
- Mode: historical migration; this move does not claim that every acceptance criterion passed.
- Follow-up: issue-needed: 人間レビュー、Tauri・Firefox・Safari・別GPU・長時間運転・device lossの確認
