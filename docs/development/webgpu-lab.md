---
title: WebGPUと流体の技術検証
---

# WebGPUと流体の技術検証

2026-12-24、基準 b80831e。判断案は[ADR](../adr/20261223-webgpu-lab.md)。当面はWebGL2を維持し、Compute固有の表現を先に実験する。この小さな描画負荷では全面移植を正当化する速度差を観測していない。

## 再現

既存のnpm ci環境とPlaywrightのフルChromiumを使う。未導入時は npx playwright install chromium。リポジトリ直下で実行する。Playwright内でHTTPSのローカル応答を合成するため製品サーバーや外部通信は不要。デモはウィンドウを閉じると終了する。

```sh
node tools/webgpu-lab/run.mjs
node tools/webgpu-lab/run.mjs --render
node tools/webgpu-lab/run.mjs --demo
node tools/webgpu-lab/run.mjs --gl
node tools/webgpu-lab/run.mjs --probe --channel=chrome
node tools/webgpu-lab/run.mjs --probe --channel=msedge
```

順に比較と自動検査、4色と履歴の表示、流体、初期化失敗の模擬、ChromeとEdgeでの操作検査。比較時はWebGPUがなければGLに退避後に失敗を返す。デモの初期化失敗やdevice lossでは新しいCanvasにGLの静止グラデーションを表示する。流体の代替演算はない。GLもない場合はエラー。製品のWebGL2とCanvas2Dへの退避は従来どおり。計測用コードは製品UIから呼び出さない。

## 流体と粒子の対話デモ

SANDBOXのFlow Gradientの下に「Fluid & Particles」を配置します。ONでメインキャンバスのグラデーションと既存エフェクトを流体の移動量で歪ませます。初期表示は流体と粒子の合成です。粒子は初期値52,000個です。粒子の色と不透明度はグラデーションランプから取得します。初期設定の「横位置」はキャンバスの左端から右端をランプの0〜100%に対応させます。「ランダム」は誕生時に選んだランプ位置を固定し、「寿命」は誕生から消滅までに左端から右端へ進みます。「ランダム＋寿命」は粒子ごとに選んだ開始位置と終了位置の間を移動します。寿命は2〜1800シミュレーションフレーム（初期値300）。一時停止中は進まず、寿命の変更時は現在のフレームで年齢を再計算します。無彩色もそのまま使います。粒子の縁や効果の強さが低い場合は背景と混ざります。粒子モードは元画像を歪ませず、合成モードは流体で歪ませた画像の上に粒子を重ねます。自動噴射を切っても、噴射の強さと流体への追従の設定に応じて粒子が動きます。パネルで強度や物理パラメータを調整し、停止・再生・リセットできます。パネルを開いて再生中はドラッグで流体を動かせます。折りたたむと変形を続けながらアンカー編集に戻ります。OFFで一時設定とGPU資源を破棄します。WebGPU非対応時は案内を表示し、通常描画を維持します。既存Particlesとは独立し、Preset、タイムライン評価、Thumbnail、オフライン書き出しには含めません。 開発サーバー起動中に `node tools/webgpu-lab/check-sandbox.mjs` でメインキャンバスの画素変化とOFF時の復帰を検証できる。

```sh
node tools/webgpu-lab/run.mjs --combined
node tools/webgpu-lab/run.mjs --demo
node tools/webgpu-lab/run.mjs --particles
```

順に重ね合わせ、流体、粒子で起動する。Viewで切り替えても計算状態を保つ。キャンバスをドラッグすると色と運動量を注入できる。Automatic jetsを外しResetを押すと静止した流体から始まる。GridまたはParticlesの変更は全状態を初期化する。Pause中は状態を進めず表示を切り替えられる。

- 流体は下記の2Dソルバーの圧力補正後の速度を使う。2枚のRGBA16F textureを交互に読み書きし、RGBを逆追跡、拡散、減衰させてから2つの噴出口とブラシの色を注ぐ。計算格子は64〜512、表示は960×960。旧比較テスト用の単色場と注入条件は維持する。
- 粒子（`src/rendering/webgpu/particles.wgsl`）は初期32,000個、上限150,000個。各粒子の位置と速度をstorage bufferに保持し、Computeで慣性を適用して移動する。周期境界と240〜420 tickの寿命を使う。速度方向に伸びる発光点を直接加算描画し、Flow Gradientの密度変換とRampを通さない。粒子同士の衝突や流体への反作用はない。
- Fluid trackingが0なら独自の風とブラシ、1なら流体速度に追従する。--particlesは0、他は0.9で始まる。色と粒子は同じ2D格子を参照し、3D Curl場とは座標系が異なる。どの表示でも両方を計算する。時間は表示ごとに1 tickで、実時間同期やExportは対象外。
- --probeで奇数回の圧力反復、格子変更、手動注入、停止中の表示切替、粒子数変更、独立した粒子の動きを検査する。

## Flow Gradientと共通Vector Field

```sh
node tools/webgpu-lab/run.mjs --flow
node tools/webgpu-lab/run.mjs --test-flow
```

上が対話デモ、下がGPU読戻しと操作のテスト。既存のVite依存のesbuildで実験用モジュールだけをメモリ上にバンドルする。先頭のメニューで次の3表示を選ぶ。Pauseで停止してSeedやCurl Scaleを変え、Restartで時刻と残像を戻せる。

|表示|読み取る値と用途|
|---|---|
|Flow Gradient|球面から放射した粒子を場に沿って7ステップ積分する。透視投影した速度方向の粒子を加算し、密度の平滑化と残像を経てRampで着色する|
|Ramp Warp|同じ場のZ=0断面を10ステップ逆追跡して縞状のランプを歪める。Warpを0にすると元の配色に戻る|
|Vector Field|Z=0断面のXYZ成分をRGBに対応させる。中間灰色が速度ゼロ|

[Vector Field](../../tools/webgpu-lab/vectorField.mjs)が64³の周期的なRGBA16F texture（2 MiB）を所有する。1フレームに1回、同じdeviceのencoderに生成passを記録してから、読取専用のviewと三線形補間用samplerを貸し出す。座標は単位立方体でY上向き、全軸repeat。XYZは無次元の方向と強さで、利用側が空間スケールと積分幅を決める。別のencoderで時刻を書き換える前にsubmitする。consumerは破棄せず、所有側が終了時に解放する。フレームごとのCPU読戻しはテスト時だけ。

[Flow](../../tools/webgpu-lab/flow.mjs)は製品のFlow設定と範囲、getTrailRetention、gradientRampPresets、buildRampTextureDataを参照する。デモは1024×576、初期10万粒子。中心の飽和を抑えるため実験のみRibbon Widthを2.5にした。粒子はComputeで生成し、描画はインスタンス化した四角形、密度と残像はR16F、出力はRGBA8。600描画ステップで位相が一巡する。再生速度は表示負荷に依存し、履歴込みのループ一致は未検証。

これは[GRAD-021](../specs/current/gradient-system.md)を参考にした試作。製品GLSLの粒子別時刻を持つ解析的Curlと異なり、全粒子が同時刻の周期場を共有する。粒子配置、密度精度、残像フィルターも異なる。前の2D流体の圧力計算とは独立している。製品のPreview、既存Preset読込、Timeline、Tile、Exportには接続しない。WebGL版との画素互換や性能優位は未検証。

## 現行経路と再利用範囲

[描画アーキテクチャ](./rendering-architecture.md)、[基準](./render-baselines.md)、[Effect Stack](../specs/current/effect-stack.md)、[動画](../specs/current/video-export.md)を照合した。

|境界|そのまま利用する判断・データ|移植する仕事|
|---|---|---|
|React、Tweeq、Zustand、presetModel|編集、正規化、旧データ変換、状態スナップショット|GPU handleを保持させない|
|sceneEvaluation、sceneRenderPlan|Static/Auto/Keys、秒、loop、seed、Cloth時刻。Legacyはnull。V2の順序、有効段、analytic prefix、最初のtexture境界、Noise→Diffuse、固定段|program key、FBO名、WebGL capabilityと失敗時policyはAPI依存。対応表で検査し、未知の段は全体をGLへ|
|renderSceneAtTime、renderFrame|評価結果、全体寸法、tile、時刻を出力先で共有|現在はWebGLContextと位置引数、最後のShapesに依存。WebGPU用の実行入口が必要|
|webglShaderSources、webgl|variant選択と必要programの列挙、CPUのRampデータ|GLSL連結、define、KHR_parallel_shader_compileとlazy queue、uniform location、VAO、粒子instance、blendをWGSL、非同期pipeline、bind groupへ|
|webglResources、ledger、useWebGL|寿命と失効の規則、signatureによる再転送抑止|固定8組のFBO/textureから必要なstorageを確保する方式をusage別texture/viewへ。Ramp、Mesh、LUT、画像、Flow、Transitionと履歴は別管理。loss時に旧世代の非同期結果を捨て再構築|
|Three.js|ClothGradientRenderer、ConeViewRendererの別contextと独立dispose|まずGLに残す。Cloth Canvasの転送は色、alpha、同期を測ってから。生のhandleは共有しない|
|Preview、Thumbnail、Export|同じ評価・Plan。Previewはreadyと再描画、Thumbnailは独立低解像度owner、Exportは事前準備と固定フレーム|表示、PNG、動画、tileの出力境界だけ分ける。非同期readbackを順序保証し、tile外参照と履歴を検査|
|[Spout](../specs/current/realtime-output.md)|WindowsのRust送信経路、最新優先、readback 1件、送信2件、待ち最新1件|PBOとfenceをcopyTextureToBufferとmapAsyncに置換する案。行padding、上下、BGRA、順序を変換し、Previewを待たせない。CPU転送は残る|

現行src/renderingのkind、init、disposeと具象getContextだけでは描画切替ができない。正式試行時に限り、共通の評価済み入力と既存Planを受ける supports(frame)、prepare(frame)、draw(frame, target)、dispose() を各出力セッションで実装する案。prepareはvariantと資源を非同期準備し、drawはsubmitまで、readback完了は出力adapterが管理する。別のPlanやUIごとの条件分岐を増やさない。未対応段、制限超過、初期化失敗ならCanvas取得前にGLを選ぶ。取得後の失敗は別Canvasで再開し、履歴付きExportは途中混在を避け先頭から再試行する。将来のwgpu/WASMには数値配列、明示したlayout、WGSL、golden入力を渡し、JSオブジェクトやDOM、GPU handleをABIにしない。

## 環境の判断

- [Chrome公式](https://developer.chrome.com/docs/web-platform/webgpu/overview/)ではChrome 113からWindows D3D12、macOS、対応ChromeOS、Firefox 141はWindowsで提供。[Edge 150](https://learn.microsoft.com/microsoft-edge/web-platform/release-notes/150)と[Safari 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)にも実装がある。Firefox、Safariは未実測。
- --probeはWindowsのインストール済みChrome 159.0.8154.113とEdge 159.0.4402.78で成功した。両方headless、NVIDIA Ampere、fallback false。流体を起動し、128²への変更、反復11への操作、Reset後10 tick以上の完了を確認した。画素比較と性能表は下記の別実行。
- [TauriのWebView](https://v2.tauri.app/reference/webview-versions/)はWindowsでWebView2、macOSでWKWebView。両方未実測。ブラウザーの提供開始を組込み版の保証に使わない。配布ビルドのorigin、isSecureContext、OS、runtime、driver、ポリシー、リモート環境を記録し、実際のCanvasで同じprobeとreadbackを再試験する。
- [WebGPU仕様](https://www.w3.org/TR/webgpu/)に沿い navigator.gpu、requestAdapter、features、limits、requestDevice、device.limitsを順に確認する。preferred formatは全形式の一覧ではない。用途別にtextureとpipelineを実際に作る。公開制限、機能欠落、null、拒否、validation error、device.lostを区別する。timestamp-queryは任意。未取得ならGPU時間はnull。製品化前にはerror scope、OOM、破棄中のmap、再初期化の試験も必要。

## 実測

Windows、RTX 3060 Ti、driver 32.0.16.1088、Playwright Chromium 151 headless、--enable-gpu。GLはANGLE D3D11、WebGPUはNVIDIA Ampere、fallback false。OSの物理GPUは同機種1枚、仮想表示ドライバーあり。WebGPU機種名は空で個体ID照合はできない。preferredはbgra8unorm。adapter/deviceの2D上限16384/8192、deviceのstorage bindingは128 MiB、workgroup最大256。詳細は[計測JSON](../../tools/webgpu-lab/rtx3060ti.json)。

旧fourcolorの逆距離によるランプ位置とnoise.glslのrandDW/valueNoiseDWを既存ソースから切り出したGLを対照とする。Freeform、製品のLUT全体、全Noise variant、Kagaribi_15全体は未比較。四隅と固定4色の等間隔直線補間、seed 17、秒 i/60。1パス目のRGBA8を2パス目で整数座標から読み、Noise振幅0.2、履歴0.65で前フレームと合成。初回は両係数0。履歴2枚を交互に更新。3枚合計FHD 23.73 MiB、4K 94.92 MiB。Canvas、readback、driverの確保分を含まない。

GLは下原点、WGSLは上原点なのでUVとreadback行を反転。GL highpとWGSL f32、非sRGBのunorm値、alpha 1、blendとditherなし、filterなし。std140とWGSLのvec4×6で96 bytes。行コピーは256 bytesに切り上げる。sinの精度差がfractで増幅し得る。透明合成、広色域、linear sampler、別GPUでの同一性は未確認。

|寸法|初回RGB最大差|12 tick後 最大差 / 平均絶対差（8 bit）|
|---|---:|---:|
|321×181|0|1 / 0.00000574|
|1920×1080|1|2 / 0.00001141|
|3840×2160|1|2 / 0.00001262|

初期WebGPU取得184.2 ms。最初の小サイズでGL準備39.5 ms（compile/link 27.2）、WebGPU準備55.2 ms（非同期pipeline 53.9）。GLはcontext取得込み、WebGPUのdevice取得は別。初回drawの遅延compileは分離不能。以後はキャッシュの影響あり。

|寸法/API|CPU平均 ms|GPU平均 / p95 ms|完了待ち平均 / p95 ms|連続処理 fps|upload / read平均 ms|
|---|---:|---:|---:|---:|---:|
|FHD GL|0.035|0.060 / 0.061|5.34 / 6.20|6630|266.84 / 6.74|
|FHD GPU|0.103|0.074 / 0.131|3.51 / 4.20|2539|4.86 / 9.64|
|4K GL|0.025|0.187 / 0.188|5.08 / 5.90|2757|256.44 / 17.18|
|4K GPU|0.070|0.201 / 0.262|3.46 / 4.40|1981|17.02 / 26.68|

同一ページでGL→WebGPUの順。13回の比較後に60枚×6バッチの完了までを測ったオフスクリーン処理量であり、表示fpsには換算できない。別に60枚を逐次測定し、CPUはdraw呼出し、完了はGL fenceのsetTimeoutポーリングまたはqueue完了まで。GPUは別30枚でEXT_disjoint_timer_query_webgl2または2パスのtimestamp差。GL側はUBO更新も囲む。量子化、非同期投入、短時間の時計分解能に注意。転送はRGBA全画面を1回除外後5回。GL uploadの約260 msはサイズに比例せず、同期を含む異常値として保留。帯域や優位性を推定しない。readはGL同期readPixels、GPUはmapと上下反転込み。次回は投入と完了を分離し、順序を交互にして複数プロセスで再測定する。

## 流体

周期境界、1 tick単位の半ラグランジュ移流、4近傍平均への混合で粘性と拡散を近似。速度と染料の減衰、円運動する注入源、curl絶対値勾配による渦度強調、後退差分発散、Jacobi圧力、前進差分の勾配減算。8×8 workgroup、格子は64の倍数。2つのstorage bufferに速度xy、染料濃度、圧力を格納し、最後にstorage textureへ着色する。色は濃度と速度から作る。物理単位の粘度やRGB別の移流は未対応。デモは各表示機会に1 tick、解像度変更とResetで履歴を消す。retentionは1で染料減衰なし。

128²、圧力20反復、48 tickで初回18.4 ms（最終転送と読戻し込み）。濃度0.01超は2116セル。同一deviceでゼロから2回の全float値が一致した。後続のChromium 151.0.7922.34による再検査では、最終tickで圧力勾配を引く前後の速度の発散RMSが0.04749から0.03527に下がった。run.mjsではこの減少も検査する。長時間安定性、異機種一致、実時間追従は未保証。

まずGeneratorで独立した色を出し、次に共通Vector Fieldを読み取り専用で公開し、Effectは前段のGradientや映像を速度で逆追跡してサンプルする。保護画像の固定UVと合わない場合は無効化する。

Exportは固定tickと入力イベント列を保存し、出力fpsから整数tickに写像する。シークは直前のcheckpointから再生、編集後のcheckpointを無効化。tileごとに場を進めず全画面で一度だけ更新する。ループは周期注入だけでは終端が一致しない。warmup後の二系列クロスフェードと厳密な初期化ループを分けて比較する。いずれも統合案。

## 段階と判定案

|段階|難度・再利用|期待と新機能|依存、Preset、互換条件|
|---|---|---|---|
|1 共通基盤|中、評価とPlanは高|重複回避、診断|device世代、loss、WebView両系統。保存変更なし|
|2 基本Gradient|低〜中、Ramp再利用|速度向上は未確認|LUTと色空間、旧4色とFreeformを別fixture化|
|3 基本Effect|中、数式のみ|Noise、変形、variant管理|精度とfilter、旧seed維持|
|4 Stack|高、順序再利用|中間転送削減の余地|analytic prefix、保護画像、履歴、Three.js、全段対応を要求|
|5 Compute|高、場を共用|流体、粒子、動画解析|storage上限。新規設定のversionと非対応時の表示を先に定義|
|6 動画と出力|高、時刻とadapter再利用|非同期転送の余地|seek、tile、Thumbnail、FFmpeg、Spout、AE、旧Presetの回帰検査|
|7 正式対応|高、既存Gateを拡張|対応機種から任意選択|OS別配布試験、診断とGL強制復帰、更新後の互換性|

5の独立実験は先行可能。正式化前に既存capture:render:rgbaの上原点RGBAと同じ形式で、固定GPUの同一commit A/B再現を確認し、代表Preset・全出力・0/0.5/1で比較する。実験閾値はrun.mjsに限定する。標準化案は対象OSと主要GPUごとに未承認の画素差ゼロ、device loss復帰と出力順序の全試験成功、FHD/4Kの実シーンでp95と起動時間の悪化5%以内、継続負荷で資源増加なし、Compute固有の利用価値または実測改善を条件とする。任意選択後少なくとも2安定リリースはGLを既定とし、切替後も未対応環境と旧Preset用に維持する。廃止時期は未定。
