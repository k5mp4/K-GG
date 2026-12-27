---
type: change
id: CHANGE-20261226-ui-ink-palette
title: 黒・白・青の墨スタイルを設定で選べるようにし、文字だけのプルダウンをTweeqにする
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-26
updated: 2026-12-27
current_specs: [CURRENT-UI-CONTROLS]
related_adrs: [ADR-0011]
related_code: [src/design-tokens.css, src/ui-style-ink.css, src/lib/uiStyle.ts, public/ui-style.js, src/components/PropertyModulesSettingsPanel.tsx, src/App.css, src/index.css, src/components/CustomSelect.tsx, src/components/TextDropdown.tsx, src/components/Toggle.tsx]
related_tests: [tests/e2e/ui-controls.spec.ts, src/components/CustomSelect.test.tsx]
human_review: completed
outcome: follow-up
follow_up: "issue-needed: Tauri実機でのスタイルの表示と別ウィンドウへの反映"
---

# 黒・白・青の墨スタイルを設定で選べるようにし、文字だけのプルダウンをTweeqにする

## 背景・問題

UI全体を独自のデザインへ刷新する。当初は篝火の配色（赤・生成り）を黒・白・青へ置き換えたが、2026-12-27に、篝火を既定に戻して新しいデザインを設定で選ぶスタイルにすると決まった。

## 変更理由

配色を最初に役割ごとのトークンへ分け、後続の選択部分とアニメーションの変更が同じ色の規則を使えるようにする。

## ゴール・成功条件

- 既定の見た目が従来の篝火のままで、設定から墨スタイルへ切り替えられる（UI-036）。
- 文字だけの選択欄がTweeqの操作になり、候補を通過しただけでは設定が変わらない（UI-037）。
- 描画結果、Preset形式、書き出しは変わらない。

## 対象

配色トークン、Tweeqのテーマ、スイッチの見た目、文字だけの選択欄、スプラッシュの色。

## 対象外

- レイヤー行、上部タブ、グラデーション種類、プリセットカードの独自の選択表現（後続の変更）
- Riveの導入
- 書体の変更

## 影響を受ける現行仕様

- [UI入力コントロール](../../../specs/current/ui-controls.md)

## 関連ADR

- [ADR-0011](../../../adr/0011-tweeq-vendor-source-and-api.md)

## 主なリスク

- 文字だけの選択欄はホバーで開かなくなる（両スタイル共通）。
- 色クラスの改名が広い範囲に及ぶため、並行する変更と衝突しやすい。

## 未決定事項

なし。

## Finalization

- Finalized: 2026-12-27
- Outcome: `follow-up`
- Mode: normal implementation finalization.
- Follow-up: issue-needed: Tauri実機でのスタイルの表示と別ウィンドウへの反映
