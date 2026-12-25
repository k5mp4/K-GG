# Validation

| AC | 検証方法 | テスト・確認場所 | 結果 |
| --- | --- | --- | --- |
| AC-001 | unit / 実アプリ | `src/lib/aeEffectsRuntime.test.ts`、`src/components/AeEffectsPanel.test.tsx`、下記の実アプリ確認 | pass |
| AC-002 | unit / 実アプリ（静止画、動画用PNGフレーム） | `src/lib/aeEffectsRuntime.test.ts`、下記の実アプリ確認 | pass |
| AC-003 | integration / 実機調査 | `src-tauri/tests/ae_effects_worker.rs` | pass |
| AC-004 | unit | `src/lib/presetModel.aeEffects.test.ts` | pass |
| AC-005 | unit | `src/lib/aeEffectsRuntime.test.ts`、`src/components/AeEffectsPanel.test.tsx` | pass |

## 実アプリ確認（2026-12-24、Windows 11、release build、1920×1080）

- 237個を検出した。SDK_Noise、kg_diffuseblur、AK_Chroma、GradientBlur、HZQ_RectBlurで、Previewと書き出しフレームが変化した。
- フレームはSharedBufferで往復した。SDK_Noiseの処理は平均32ms、GPUからの読み出しは平均5ms、30fpsの再生4秒で94フレームを処理した。
- 未導入のプラグインでは状態を表示し、書き出しはエフェクト名を含むエラーで止まった。
- 乱数を使うSDK_Noiseは、同じフレームの書き出し結果が一致しなかった。

## 開発版の再生速度（2026-12-25、同じPC、debug build、1920×1080、既定のシーン）

`npm run tauri:dev`で再生が止まって見える不具合の確認。`aexlo`が最適化されていなかったことが原因で、`.cargo/config.toml`で`aexlo`だけを最適化した。表は1フレームの平均処理時間と、再生中のUIの更新回数。

| エフェクト | 修正前 | 修正後 |
| --- | --- | --- |
| SDK_Noise | 1211ms、83fps | 36ms、138fps |
| kg_DiffuseScatter | 2163ms、90fps | 71ms、143fps |
| kg_thread | 752ms、93fps | 123ms、140fps |
| kg_RainbowHalo | 1233ms、100fps | 61ms、142fps |
| kgの3個を重ねる | 6425ms、98fps | 279ms、144fps |

エフェクトなしのUIは135〜141fps。3個を重ねたPreviewの更新は、修正後も毎秒3.4回に留まる。

### kg_RainbowHaloの連続再生（2026-12-25、修正後のdebug build、1920×1080）

- 静止した背景で約4分20秒、動く背景（Noise、Ramp）で約2分40秒、パラメーター変更、ON／OFF、シーク、一時停止を混ぜて再生した。本体、ワーカー、WebView2の異常終了、WebGL context loss、エフェクトの失敗はいずれも0件。
- 動く背景では1フレーム平均68ms、Previewの更新は毎秒12.8回、UIは129fps。
- 修正前のbuildも同じ動く背景で45秒再生し、異常終了はなかった。1フレーム平均235ms、毎秒4.1回で、上の表の1233msより速かった。上の表は短時間の計測で、倍率は目安とする。
- 利用者のシーンと、7分を超える連続再生は未確認。

### 再生中に起動画面へ戻る不具合（2026-12-25、利用者の`tauri:dev`）

- 利用者のアプリでkg_RainbowHaloを再生中、起動画面へ戻り、エフェクトと再生状態が消えた。本体、ワーカー、rendererのプロセスは継続しており、異常終了ではなくページの再読み込みだった。
- 直前に保存されたのは`tests/e2e/shaders.spec.ts`だけだった。Tailwindがリポジトリ全体をクラス名の検索対象にし、対象ファイルの保存ごとに開発サーバーが全体を再読み込みしていた。
- `src/index.css`で検索対象を`src`に限定した。複製環境で、テストと文書の保存による再読み込みがなくなることを確認した。生成CSSの差は未使用の`.size-1`だけだった。起動中の開発サーバーには再起動後に反映される。
- `src`の保存による再読み込みは残る。配布版には開発サーバーがなく、この再読み込みは起きない。
- 同じアプリでkg_RainbowHaloを3分間再生し、中断はなかった。

## プラグイン調査（同じPC）

237個のうち233個がエラーなしで描画した。2個は読み込みまたは初期化に失敗し、1個は異常終了、1個は60秒で時間切れになった。いずれの後も残りのプラグインの処理を継続した。画素がAfter Effectsと一致するかは確認していない。

## Merge Gate

| Check | Command | Status |
| --- | --- | --- |
| Change | `npm run change:check` | pass |
| Fast validation | `npm run check:merge` | fail。`CHANGE-20261223-webgpu-lab`のAC重複により文書チェックで停止。個別実行では、このツリーに限定したtest、lint（警告80件）、buildがpass |
| Render | `npm run check:render` | pass |
| E2E | `npm run check:e2e` | fail（20件pass、3件fail）。`workspace-layout`の1件はテスト中のページ再読み込みによるもので、再実行ではpass。`gradient-editing`の2件は再実行でpassしたが、同じspecの別の1件が`page.evaluate`のエラーでfail。このspecは並行作業で編集中のため、作業ツリーが落ち着いてから全件を再実行する |
| Native | `npm run check:native` | pass |

## Release Gate

- MOV／MP4をFFmpegで最後まで書き出した結果の確認: 未実施
- 3D表示、タイル出力での実機確認: 未実施
- macOSでのビルド: 未実施
- フォルダーの追加・削除をダイアログから行う確認: 未実施
- installer版での起動と別プロセスの動作: 未実施

## Observation

- After Effectsでの描画との比較: 未実施

## Commands

- `npm run docs:check`
- `npm run change:check`
