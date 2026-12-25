---
id: ADR-20261223-webgpu-lab
title: WebGPU experimental boundary
status: proposed
date: 2026-12-23
deciders: [owner]
related_specs: []
supersedes: []
---

# ADR-20261223-webgpu-lab WebGPU実験の境界

## コンテキスト

Computeによる時系列処理を評価したい。現行RenderBackendはWebGLContextを返す実装に依存し、製品にはLegacy、V2、Three.js、Spoutが共存する。SANDBOXの入口は[UI-010](../specs/current/ui-controls.md)に従う。

## 決定

[実験ツール](../../tools/webgpu-lab/run.mjs)でWGSLと計測手順を検証する。追加依頼により、流体と粒子をSANDBOXで有効にしたときだけ実行部を遅延読込する。専用deviceで流体の変位と粒子マスクを計算し、フレームごとに一度WebGLへ転送する。WebGL側で既存フレームを再サンプリングする。粒子は画面の横位置またはWebGPUで求めた粒子ごとの位置で既存のグラデーションランプを参照する。粒子の世代と年齢はシミュレーションのステップ数と粒子IDから求め、UIの時計には依存しない。指定色を優先し、背景と同色の部分で見えにくくなることを許容する。実時間の履歴を使うため、保存とオフライン出力への統合は保留する。将来の試行では評価済みSceneと既存Planを入力にし、全段が対応するときだけフレーム列単位でbackendを選択する。時刻や乱数をbackendで再評価しない。GPU資源と履歴は出力セッションごとに所有する。

## 理由と代替案

今すぐRenderBackendのkindを増やしても、renderFrameがWebGLContextを取るため切替は成立しない。段ごとにAPIを往復する方式は転送と同期を増やし、履歴と色の検証を複雑にする。Rust全面移植はWebViewでの利用可否を測る目的に合わない。

## 結果と再検討条件

製品の既定経路、保存、出力には変更がない。実験では限定したGLSLの比較用コードを保守する。実シーンでの一致、Native出力、障害復旧、保守コストを[移行判定](../development/webgpu-lab.md)に沿って確認してから、製品用の設計を別途審議する。
