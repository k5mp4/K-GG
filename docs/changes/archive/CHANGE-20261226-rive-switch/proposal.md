---
type: change
id: CHANGE-20261226-rive-switch
title: スイッチ、アイコン、ハンドルをRiveで描画する
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-26
updated: 2026-12-27
current_specs: [CURRENT-UI-CONTROLS]
related_adrs: [ADR-20261226-rive-ui-runtime]
related_code: [src/lib/riveUi.ts, src/components/RiveSwitch.tsx, src/components/RiveIcon.tsx, src/components/RiveHandle.tsx, src/components/GradientAnchorEditor.tsx, src/components/ShuffleButton.tsx, src/components/Icon.tsx, src/components/Toggle.tsx, src/main.tsx, src-tauri/tauri.conf.json]
related_tests: [tests/e2e/ui-controls.spec.ts]
human_review: completed
outcome: follow-up
follow_up: "issue-needed: Tauri実機でのRiveの表示、スイッチのオンとオフを色でも区別するか、Riveのフォーカス枠の色、Linear以外のハンドルへ広げるか"
---

# スイッチ、アイコン、ハンドルをRiveで描画する

## 背景・問題

UI全体を独自のデザインと動きへ刷新する。CSSだけでは、デザイナーがエディター上で動きを直接作り込めない。

## 変更理由

Riveで作った部品を本体へ組み込む経路を、最も数の多いスイッチで成立させる。

## ゴール・成功条件

- スイッチがRiveエディターで作った図形と動きで表示される（UI-038）。
- アイコン61個を、コードを変えずに1つずつRiveで差し替えられる（UI-039）。
- Linearの始点と終点がRiveで表示され、操作は変わらない（UI-040）。
- 値、操作方法、`role="switch"`の状態、Alt+クリックのソロは変わらない。
- Riveを読み込めない場合もスイッチを操作できる。

## 対象

墨スタイル（UI-036）で表示する部品だけを対象とする。

`Toggle`のswitch表示、ボタン・レイヤー・グラデーション形式・シャッフルのアイコン、Linearの始点と終点、Riveランタイムと書き出しファイルの同梱、デスクトップ版のCSP。

## 対象外

- 再生・停止ボタン（`PlayPause`は仮の図形のため組み込まない）
- Linear以外の点、接続線、枠、ラベル、変形ハンドル（試作の評価後に判断する）
- チェックボックス、レイヤー行の面、上部タブ
- アイコンの動きの作り込み（同梱するのは差し替え用のテンプレート）

## 影響を受ける現行仕様

- [UI入力コントロール](../../../specs/current/ui-controls.md)

## 関連ADR

- [ADR-20261226-rive-ui-runtime](../../../adr/20261226-rive-ui-runtime.md)

## 主なリスク

- デスクトップ版のCSPへ`'wasm-unsafe-eval'`を追加する。
- 墨スタイルのシャッフルのサイコロは、押すたびに目の数が変わらなくなる。
- Tauri実機（WebView2）での表示は未確認。

## 未決定事項

- オンとオフは同じ地の色で、つまみの位置だけが異なる。色でも区別するか。
- Rive側のフォーカス枠`#00007D`は黒地で見えにくいため、本体の枠を併用している。Rive側を明るくして一本化するか。

## Finalization

- Finalized: 2026-12-27
- Outcome: `follow-up`
- Mode: normal implementation finalization.
- Follow-up: issue-needed: Tauri実機でのRiveの表示、スイッチのオンとオフを色でも区別するか、Riveのフォーカス枠の色、Linear以外のハンドルへ広げるか
