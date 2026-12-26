---
type: change
id: CHANGE-20261226-ui-ink-palette
title: UIの配色を黒・白・青へ変え、文字だけのプルダウンをTweeqにする
status: draft
change_kind: F
owners: [maintainer]
created: 2026-12-26
updated: 2026-12-26
current_specs: [CURRENT-UI-CONTROLS]
related_adrs: [ADR-0011]
related_code: [src/design-tokens.css, src/App.css, src/index.css, src/components/CustomSelect.tsx, src/components/TextDropdown.tsx, src/components/Toggle.tsx]
related_tests: [tests/e2e/ui-controls.spec.ts, src/components/CustomSelect.test.tsx]
human_review: required
---

# UIの配色を黒・白・青へ変え、文字だけのプルダウンをTweeqにする

## 背景・問題

UI全体を独自のデザインへ刷新する。従来の篝火の配色（赤・生成り）はツール固有の見た目として採用しないと決まった。

## 変更理由

配色を最初に役割ごとのトークンへ分け、後続の選択部分とアニメーションの変更が同じ色の規則を使えるようにする。

## ゴール・成功条件

- UIの色が黒・白・青の役割（UI-036）に従う。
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

- 文字だけの選択欄はホバーで開かなくなる。
- 色クラスの改名が広い範囲に及ぶため、並行する変更と衝突しやすい。

## 未決定事項

なし。
