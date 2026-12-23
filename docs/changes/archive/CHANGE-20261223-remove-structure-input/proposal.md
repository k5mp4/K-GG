---
type: change
id: CHANGE-20261223-remove-structure-input
title: 構造入力と共通の構造の削除
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-23
updated: 2026-12-23
current_specs: [CURRENT-GRADIENT, CURRENT-EFFECT-STACK, CURRENT-PRESET, CURRENT-UI-CONTROLS, CURRENT-WEBGL-PERFORMANCE, CURRENT-VJ-PERFORMANCE]
related_adrs: [ADR-20261223-retire-structure-input, ADR-20261019-ice-material-field]
related_code: []
related_tests: []
human_review: completed
outcome: merged
---

# 構造入力と共通の構造の削除

Request source: Direct request。

## 背景・問題

右サイドバーの「構造入力」と「共通の構造」は効果が分かりにくい。Iceの模様を作るために実装した機能だが、あまり必要がない。

## 変更理由

使わない設定を減らし、Gradient RampとIceの設定欄を短くする。

## ゴール・成功条件

- AC-001: Gradient RampとIceのパネルに、構造入力と共通の構造が表示されない。
- AC-002: 旧Presetを読み込め、廃止した値は描画に使われず、再保存で取り除かれる。
- AC-003: 旧Presetに保存された`materialField`をIceが使い続ける。
- AC-004: 外部操作から`gradient.fieldInput.*`と`materialField.*`を変更できない。
- AC-005: 全shaderがコンパイルでき、Iceのループとタイルの結果が一致する。

## 対象

Gradientの構造入力（UI、保存、描画、外部操作）、共通の構造の編集UIと外部操作、亀裂の値。Effect Stackの「上から順に適用」の表示も、同じ依頼の一部として削除した。

## 対象外

Iceの表面・光学・動きの変更、Iceの厚みやSeedの新しい編集欄。

## 影響を受ける現行仕様

[delta](./delta.md)を参照。

## 関連ADR

- [構造入力を廃止しMaterial FieldをIce内部の値にする](../../../adr/20261223-retire-structure-input.md)

## 主なリスク

構造入力を使っていた旧Presetの見た目が変わる。変更前に利用者へ説明し、削除の指示を受けた。

## 未決定事項

なし。

## Finalization

- Finalized: 2026-12-23
- Outcome: `merged`
- Mode: normal implementation finalization.
