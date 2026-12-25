---
type: change
id: CHANGE-20261224-ae-plugin-effects
title: After Effectsプラグインを完成画像へ適用する
status: archived
change_kind: F
owners: [maintainer]
created: 2026-12-24
updated: 2026-12-25
current_specs: [CURRENT-EFFECT-STACK, CURRENT-PRESET, CURRENT-UI-CONTROLS, CURRENT-VIDEO-EXPORT]
related_adrs: [ADR-20261224-ae-plugin-worker]
related_code: [src-tauri/src/ae_effects/mod.rs, src/lib/aeEffectsRuntime.ts, src/components/AeEffectsPanel.tsx]
related_tests: [src-tauri/tests/ae_effects_worker.rs, src/lib/aeEffectsRuntime.test.ts, src/lib/presetModel.aeEffects.test.ts, src/adapters/tauri/aeEffectsService.test.ts, src/components/AeEffectsPanel.test.tsx]
human_review: required
outcome: follow-up
migration: historical
follow_up: "issue-needed: 人間レビュー、利用者のシーンと7分を超える連続再生の確認"
---

# After Effectsプラグインを完成画像へ適用する

## 背景・問題

K-GGの画像へAfter Effectsのエフェクトを掛けるには、書き出してAfter Effectsで開き直す必要があり、グラデーションを編集しながら結果を確かめられない。

## 変更理由

Direct request: `aexlo`（https://github.com/potistudio/aexlo ）を導入し、K-GGでAfter Effectsのエフェクトを使えるようにする。

## ゴール・成功条件

- AC-001: 導入済みプラグインを一覧から追加し、パラメーターを変えてPreviewで確認できる。
- AC-002: 静止画・連番・動画の書き出しに適用され、適用できない場合は中止する。
- AC-003: プラグインが停止してもK-GGは動き続ける。
- AC-004: Presetと履歴で設定を復元でき、旧Presetの読込は変わらない。
- AC-005: 利用できない環境で設定を失わず、理由を表示する。

## 対象

Windowsのデスクトップ版、SANDBOXの`AE Effects`、Preset、静止画・スリット・連番・動画の書き出し。

## 対象外

macOS、16／32bit処理、Effect Stackの途中への挿入、追加レイヤー入力、独自UI、キーフレーム、After Effects同梱プラグインの検索、After Effectsとの画素一致。

## 影響を受ける現行仕様

- [Effect Stack](../../../specs/current/effect-stack.md)
- [Preset System](../../../specs/current/preset-system.md)
- [UI入力コントロール](../../../specs/current/ui-controls.md)
- [動画・連番フレーム出力](../../../specs/current/video-export.md)

## 関連ADR

- [ADR-20261224-ae-plugin-worker](../../../adr/20261224-ae-plugin-worker.md)

## 主なリスク

- 第三者のネイティブコードを利用者の権限で実行する。別プロセス化は障害の分離であり、sandboxではない。
- `after-effects-sys`は上流にライセンス本文がないため、READMEの表記とApache-2.0の正文を収録した。

## 未決定事項

- 検索範囲をAfter Effects本体の同梱フォルダーへ広げるか。

## Finalization

- Finalized: 2026-12-25
- Outcome: `follow-up`
- Mode: historical migration; this move does not claim that every acceptance criterion passed.
- Follow-up: issue-needed: 人間レビュー、利用者のシーンと7分を超える連続再生の確認
