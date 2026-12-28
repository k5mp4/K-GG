---
type: change
id: CHANGE-20261227-workspace-simplification
title: 作業画面と書き出しの操作整理
status: draft
change_kind: F
owners: [maintainer]
created: 2026-12-27
updated: 2026-12-27
current_specs: [CURRENT-GRADIENT, CURRENT-UI-CONTROLS, CURRENT-PRESET, CURRENT-VIDEO-EXPORT]
related_adrs: []
related_code: []
related_tests: []
human_review: required
---

# 作業画面と書き出しの操作整理

サンドボックスとグラデーション形式の選択肢を絞り、書き出し形式を用途別に探せるようにする。保存した作品はライブラリ画像で効果を見分けられるようにする。

## 受け入れ条件

- SANDBOXにCloth、Prism、Particles、Flow Gradientの行が出ない。SANDBOX表示中にPresetへポインターを移しても切り替わらず、クリックで切り替わる。
- Exportで静止画から動画へ切り替えると動画形式の選択欄が表示される。対応環境ではMOVを選択するとコーデックを変更できる。
- GlassとDiffuseを有効にしてPresetを新規保存し、ライブラリ画像で両方の結果を確認できる。
- グラデーションの4形式と放射の3形状を切り替えられる。プリセットの旧形式は読み込める。
- 右サイドバーで内蔵プリセット、ユーザーパレット、Color Palette Generatorの順に表示する。

- ランプ上部の形式見出しと展開ボタンが同じ行にあり、放射とFreeformを切り替えても形式ボタンの位置がずれない。追加コントロールの高さを短いアニメーションで変化させる。
- ミラーとシャッフルの復元はストップ操作にまとまり、シャッフル時にボタンの位置がずれない。

## 対象外

保存済みサムネイルの一括更新と旧プリセットのデータ移行。
