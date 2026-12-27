# K-GG 動くアイコン

アイコン61個のテンプレートです。図形は本体のSVGと同じで、動きは差し替え用の仮のものです。編集元（`.rev`、`.rml`、`rive.yaml`）は公開せず、`src/assets/rive/kgg-ui-icons.riv`だけを載せます。

使うのは、設定の「スタイル」で墨（青）を選んだときだけです。

## 差し替えのしくみ

本体はアートボードの名前でアイコンを探します。名前が一致するアートボードがあればRiveで描き、なければSVGを表示します。1つずつ差し替えても、アートボードを消しても、本体のコードは変わりません。

| 名前 | 数 | 使う場所 | 図形の大きさ |
| --- | --- | --- | --- |
| `Icon/<名前>` | 39 | ボタンのアイコン。名前は`src/components/Icon.tsx`の`IconName`と同じ。`Icon/dice`はシャッフルボタン | 24×24 |
| `Layer/<名前>` | 15 | EFFECT STACKのレイヤー。名前は`EffectStackKind`と同じ | 24×24 |
| `GradientType/<名前>` | 7 | グラデーション形式の選択 | 56×38 |

アートボードは図形より上下左右に6ずつ大きくしてあります。動きがはみ出してよい範囲です。余白の幅は変えないでください。

## State Machine（全アイコン共通の`IconMachine`）

| レイヤー | 状態（同名のタイムラインを再生） | 動かすグループ |
| --- | --- | --- |
| `Interaction` | Idle、Hover、Pressed | `InteractionGroup` |
| `Active` | Inactive → Activating → Active → Deactivating | `ActiveGroup` |
| `Action` | Rest、Action（クリックのたびに1回再生） | `ActionGroup`と、その中の`Part1`、`Part2`… |

`Action`で動かすプロパティは、`Rest`にも元の値のキーを置きます。置かないと動き終わった位置に残ります。

## 値の受け渡し（ViewModel `Icon`）

| 名前 | 種類 | 意味 |
| --- | --- | --- |
| `color` | 色 | ボタンの文字色。線と塗りの色に結び付けてある。固定の色にしたい部分は結び付けを外す |
| `isHovered` / `isPressed` | 真偽 | ポインターが乗っている / 押している |
| `isActive` | 真偽 | 選択中、またはレイヤーがオン |
| `action` | トリガー | クリックされた。再生と一時停止のようにアイコンが入れ替わったときも、新しいほうへ送る |

エディターではアートボード上でホバーとクリックを試せます。アートボード名、`IconMachine`、ViewModelとそのプロパティの名前は変えないでください。

## 編集を本体へ反映する（メンテナー向け）

手順は[ui-controls](../ui-controls/README.md)と同じで、ファイル名が`kgg-ui-icons`になります。
