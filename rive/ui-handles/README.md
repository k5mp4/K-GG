# K-GG キャンバス上のハンドル

グラデーションの点を描くアートボードのテンプレートです。図形と動きは差し替え用の仮のものです。編集元（`.rev`、`.rml`、`rive.yaml`）は公開せず、`src/assets/rive/kgg-ui-handles.riv`だけを載せます。

使うのは、設定の「スタイル」で墨（青）を選んだときだけです。

| 名前 | 使う場所 | 大きさ |
| --- | --- | --- |
| `Handle/anchor` | Linearの始点と終点 | 40×40。点は中央の12×12 |

中央の点の位置は変えないでください。アートボードの中央が、グラデーションの座標と一致します。周囲の余白は動きがはみ出してよい範囲です。余白をつかんでもドラッグは始まりません。接続線とガイドは本体が描きます。

## State Machine（`HandleMachine`）

| レイヤー | 状態（同名のタイムラインを再生） | 動かすもの |
| --- | --- | --- |
| `Interaction` | Idle、Hover、Dragging | `InteractionGroup` |
| `Selection` | Unselected → Selecting → Selected → Deselecting | `SelectionRing`。点ごと動かすときは`SelectionGroup` |

## 値の受け渡し（ViewModel `Handle`）

| 名前 | 種類 | 意味 |
| --- | --- | --- |
| `color` | 色 | その点のグラデーションの色。`Point`の塗りに結び付けてある |
| `isHovered` | 真偽 | ポインターが乗っている |
| `isSelected` | 真偽 | 選択中 |
| `isDragging` | 真偽 | 押してから離すまで |

アートボード名、`HandleMachine`、ViewModelとそのプロパティの名前は変えないでください。

## 編集を本体へ反映する（メンテナー向け）

手順は[ui-controls](../ui-controls/README.md)と同じで、ファイル名が`kgg-ui-handles`になります。
