---
id: ADR-20261226-rive-ui-runtime
title: UI部品のアニメーションをRiveの軽量ランタイムで描画する
status: proposed
date: 2026-12-26
deciders: [owner]
related_specs: []
supersedes: []
---

# ADR-20261226-rive-ui-runtime: UI部品のアニメーションをRiveの軽量ランタイムで描画する

## コンテキスト

UI部品の図形と動きをRiveエディターで制作し、本体へ反映したい。画面には同時に40個前後のスイッチが並び、本体の描画はWebGLを使う。[ADR-0022](0022-startup-splash-and-shader-warmup.md)は、Riveを採用する際に自己ホスト、CSP、Canvas 2D描画を確認するよう求めている。

## 決定

- `@rive-app/canvas-lite`をバージョン固定で依存へ追加し、WASMと`.riv`を同梱する。CDNの既定URLは使わない。
- Riveで描くのは墨スタイルの部品だけとし、ランタイムとファイルは墨スタイルを使うときに1回だけ読み込む。部品ごとにartboardとState Machineの実体を作る。描画は動いている間だけ行う。
- 値、クリック、キーボード、支援技術向けの状態はHTMLのボタンが持つ。Riveへは状態をViewModelで渡し、Rive側からは値を変えない。
- 読み込みまたは生成に失敗した場合はCSSの表示を使う。
- デスクトップ版のCSPの`script-src`へ`'wasm-unsafe-eval'`を追加する。JavaScriptの`'unsafe-eval'`は許可しない。
- リポジトリには書き出した`.riv`だけを`src/assets/rive/`に載せる。編集元の`.rev`とRMLは公開せず、名前の契約と更新手順を`rive/ui-controls/README.md`に残す。

## 理由

Canvas 2Dの描画はWebGLのcontextを消費しないため、部品が多数あっても本体の描画contextを失わせない。軽量版はWASMが約0.94MB（gzip後0.39MB）で、UI部品に不要なテキストや音声などの機能を省く。

## 代替案

| 案 | 採用しなかった理由 |
| --- | --- |
| `@rive-app/react-canvas` | 通常版のランタイムに固定され、WASMが約2.4MBになる。 |
| WebGL版のランタイム | ブラウザーのWebGL context数の上限を部品が消費する。 |
| CSSで動きを再実装する | エディターで作った動きを二重に管理することになる。 |

## 結果

### 利点

- エディターで編集し、書き出したファイルを差し替えるだけで見た目と動きを更新できる。

### 欠点・コスト

- 配布物がJavaScriptとWASMを合わせて約1.1MB増える。
- 編集元がリポジトリにないため、見た目と動きを変更できるのは編集元を持つメンテナーだけになる。編集元のバックアップはGitとは別に必要になる。
- State Machine、ViewModel、アートボードの名前が本体との契約になる。

## 再検討条件

軽量版で使えない機能（テキスト等）が部品に必要になった場合、またはスイッチの描画が本体のフレーム時間に影響する場合。
