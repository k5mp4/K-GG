# K-GG UI部品のRive試作

スイッチ（`Switch`）と再生・停止ボタン（`PlayPause`）です。`Switch`はK-GG本体に組み込み済みです。`PlayPause`は図形とキーフレームが仮のもので、組み込んでいません。

使うのは、設定の「スタイル」で墨（青）を選んだときだけです。

## 公開するファイル

リポジトリには、アプリが読み込む`src/assets/rive/kgg-ui-controls.riv`だけを載せます。ビルドと実行に必要なRiveのファイルはこれだけです。

編集元（`.rev`、`.rml`、`rive.yaml`）は公開していません。メンテナーの手元ではこのフォルダーに置き、`.gitignore`で除外します。Gitには残らないため、バックアップは別に取ってください。

## 値の受け渡し（ViewModel）

| 名前 | 書き込む側 | 意味 |
| --- | --- | --- |
| `isOn`（Switch）/ `isPlaying`（PlayPause） | アプリ | 現在の値 |
| `isDisabled` | アプリ | 操作できない |
| `isFocused` | アプリ | キーボードで選択中 |
| `isHovered` / `isPressed` | アプリ（エディターではRiveのリスナー） | ポインターが乗っている / 押している |

クリックしても`isOn`と`isPlaying`は変わりません。本体にはAlt+クリック（ソロ）など、値を反転させないクリックがあるためです。エディターではViewModelの値を切り替えて確認します。

## レイヤーと状態

| レイヤー | 状態（同名のタイムラインを再生） | 動かすグループ |
| --- | --- | --- |
| `Value` / `Playback` | Off → TurningOn → On → TurningOff / Paused → Starting → Playing → Stopping | `ValueGroup` / `PlaybackGroup` |
| `Interaction` | Idle、Hover、Pressed | `InteractionGroup` |
| `Focus` | Unfocused、Focused | `FocusRing` |
| `Availability` | Enabled、Disabled | `AvailabilityGroup` |

レイヤーは同時に動きます。同じプロパティを複数のレイヤーで動かすと後のレイヤーが優先されるため、レイヤーごとに担当のグループを分けています。

TurningOn、TurningOff、Starting、Stoppingは、再生し終わると次の状態へ進みます。長さを変えても遷移の設定は直さなくて構いません。途中で値が戻ると、逆向きの状態へ移ります。

## 変えない名前

アプリが名前で参照するため、アートボード名、State Machine名（`SwitchMachine`、`PlayPauseMachine`）、ViewModel名とそのプロパティ名は変えないでください。図形、色、タイムラインの中身と長さ、遷移の時間は自由に変えられます。

## 編集を本体へ反映する（メンテナー向け）

`kgg-ui-controls.rev`が正です。RMLから`.rev`を書き出し直すと、エディターでの編集が失われます。

1. エディターで編集し、`kgg-ui-controls.rev`を上書きする。
2. 空のフォルダーに`rive create <フォルダー> --from-rev=kgg-ui-controls.rev`で展開し、`.rml`をここへ上書きする。
3. `rive . --verify`で検証し、`rive . --publish`で`build/kgg-ui-controls.riv`を書き出す（`rive login`が必要。無料プランは月50回まで）。
4. 書き出した`.riv`を`src/assets/rive/`へ上書きし、`npx playwright test --project=ui-controls`を実行する。
5. commitするのは`src/assets/rive/`の`.riv`だけにする。
