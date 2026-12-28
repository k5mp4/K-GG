---
type: current
id: CURRENT-WEBGL-PERFORMANCE
title: WebGL Performance Debug / Profiler
status: current
owners: [maintainer]
created: 2026-08-12
updated: 2026-12-27
requirement_ids: [PERF-001, PERF-002, PERF-003, PERF-004, PERF-005, PERF-006, PERF-007, PERF-008, PERF-009, PERF-010, PERF-011, PERF-012, PERF-013]
related_adrs: [ADR-0005, ADR-0015, ADR-0022, ADR-20260929-noise-shader-variants, ADR-20261019-ice-material-field, ADR-20261223-retire-structure-input]
related_changes: [CHANGE-028, CHANGE-038, CHANGE-055]
related_code: [src/lib/webglPerformance.ts, src/lib/webgl.ts, src/lib/gpuDiagnostics.ts, src/hooks/useWebGL.ts, src/components/WebGLPerformancePanel.tsx, src/components/GradientCanvas.tsx, src/lib/clothGradientRenderer.ts, src/lib/shaderWarmup.ts, src/lib/shaderWarmupHost.ts, src/lib/presetShaderWarmup.ts, src/lib/sceneRenderPlan.ts, src/lib/webglShaderSources.ts, src/shaders/noise.glsl, src/components/PostprocessStackPanel.tsx, src/components/ColorHistogram.tsx, src/lib/throttledFrameLoop.ts, src/lib/webglFrameReadback.ts]
related_tests: [src/lib/webglPerformance.test.ts, src/lib/webglPerformanceBenchmark.test.ts, src/lib/webglCompilePolicy.test.ts, src/lib/webglShaderSources.test.ts, src/lib/webglExportPrograms.test.ts, src/lib/shaderWarmup.test.ts, src/lib/presetShaderWarmup.test.ts, tests/e2e/shaders.spec.ts, src/lib/throttledFrameLoop.test.ts, src/lib/webglFrameReadback.test.ts]
---

# WebGL Performance Debug / Profiler

## 目的

Developmentビルドでのみ、既存WebGL2 Canvasの描画負荷を定量化し、Effect Stackの各Effect、固定段、リソース、Validation、Frame Captureを同じ描画経路で調査できるようにする。Profilerは観測層であり、Preview・SANDBOX・Animation・Exportの描画契約を変更しない。

## 現在の要件

### PERF-001 開発専用Profilerモード

Debug UIはPerformance、GPU Profiler、Resources、WebGL Validation、Capture Frame、Benchmarkを持つ。ProductionではUIとdebug依存をロードしない。

通常のDevelopment起動では、描画への影響が小さいK-GG固有のCPU/GPU timer-query Profilerだけを有効にする。`stats-gl`、`webgl-memory`、`webgl-lint`のWebGLラッパーを使うAPI検証モードは、Tauri／Vite起動時に`VITE_KGG_WEBGL_DEBUG_TOOLS=1`を指定した場合だけロードする。これらのラッパーはValidationをOFFにしてもWebGL呼び出しを包むため、FPS・CPU比較はフラグなしで行う。

### PERF-002 フレーム指標

FPS、CPU frame time、GPU frame time、Draw Calls、Render Passes、Texture数、Framebuffer数を確認できる。未対応のGPU/extensionはUnavailable表示になる。

### PERF-003 Effect単位GPU計測

現在のEffect Stackから得たEffect名ごとにCurrent、Moving Average（直近60サンプル）、Peak、Total GPU Time比率を保持する。GPU queryは`EXT_disjoint_timer_query_webgl2`で非同期に処理し、`gl.finish()`を使わず、GPU disjoint時は破棄する。

### PERF-004 Draw Call / Render Pass計測

Effectおよび固定段のDraw CallsとRender Passesを確認できる。

### PERF-005 WebGL Resource監視

`webgl-memory`が使用可能なとき、Texture、Buffer、Renderbuffer、Framebuffer、Shader、Program、VertexArrayの概算数/メモリ情報をResourcesへ表示する。

### PERF-006 WebGL Validation切替

`webgl-lint`によるValidationをPerformance計測とは独立に切り替えられる。Benchmark中はValidationのチェックを無効化する。Spector.js Capture中も同じWebGL contextへのValidationチェックとK-GGのGPU timer queryを一時停止し、Capture終了またはキャンセル時に開始前のValidation状態を復元する。Program／Uniformの追跡Mapを保持するため、ValidationのON/OFFやCaptureの切替でメインcontextのwrapperを外したり、Canvasからcontextを再取得したりしない。Effect Stackの共有uniform契約に存在しないuniformはValidationの致命的エラーにしない。Three.jsのCone/Clothなど補助Rendererが所有する別contextは、Three.jsの初期化前にValidationのwrapper自体を完全に無効化し、Three.jsのテクスチャ／Program／VAOキャッシュへ検証ラッパーが介入しないようにする。context loss中のoptional extension問い合わせはUnavailableとして扱ってProfilerの初期化を停止させず、Previewは既存のcontext loss/recovery経路へ委ねる。

### PERF-007 Capture Frame

Capture Frame操作時だけSpector.jsで既存CanvasのWebGL frameをCaptureする。通常の操作ではK-GGが`kgg-preview-canvas`を直接Spector.jsへ渡すため、手動のCanvas選択を必要としない。Spectorの`Choose Canvas...`を使う場合は、一覧から`Id: kgg-preview-canvas`を選択する。静止PreviewでアニメーションRAFがない場合も、Capture開始時に1回のPreview再描画を行い、GLコマンドを捕捉できる状態にする。Spector.jsはUMD/CommonJS配布物のため、Viteの`default`、`SPECTOR`、および限定された入れ子export形状を解決してから既存Canvasへ渡す。Capture Frameタブの`Cancel Spector Capture`、またはCapture Frameタブを離れても表示されるフローティング`Cancel Spector Capture`で、空フレーム時の再試行を含むCaptureを停止できる。Captureに失敗またはキャンセルしてもPreviewのCanvas、render loop、Effect Stack操作は継続する。

Captureの確認では、`no frames with gl commands detected`が出ないことと、Capture結果が表示されることを別の結果として記録する。Validationの切替やCapture復帰で既存Program／Uniform情報が失われ、`recordSamplerValues`が未定義Mapへアクセスすることは期待動作ではない。

### PERF-008 Benchmark

現在のPreset・Resolution・Seed・Time条件を保った300フレームのBenchmark結果をJSONで保存できる。結果は平均FPS、平均CPU/GPU、Peak/1% Low相当、Effect別GPU、Draw Calls、Render Passes、Texture/FBO数を含む。

### PERF-009 描画・Export非干渉

Profilerは保存形式、Effect Stack順序、Seed、Time、Frame Index、Texture state、Framebuffer state、出力画像を変更しない。Exportに必要な明示的GPU完了待ちは既存どおり実行する。

### PERF-010 操作手順と比較

開発者は同一Preset、Resolution、Seed、300フレーム条件でGLASS/glassv2、Diffuse、Prism、Distortion系を比較し、Before/AfterのFPS、CPU/GPU、Draw Calls、Render Passes、Texture、Framebuffer、主要EffectのGPU時間を記録する。

Effect StackのGlass/glassv2は、汎用Noiseの全アルゴリズムを同じフラグメントShaderへ取り込まず、専用のコンパクトな高さ場・光学Shaderとしてコンパイルする。Noise Distortionは独立したStack passで処理し、Glassの任意のNoise Distortionブレンドには限定された安定ノイズを使う。この境界はANGLEなどドライバ依存のShaderコンパイラ負荷を抑えるためのものであり、Glassを有効化しただけでShader link失敗、`context lost`、Canvas停止が発生する状態は期待動作ではない。

Glassの動く表面（[EFFECT-037](./effect-stack)）は、表面ごとに専用のShaderを選択時にコンパイルし、`glassv2`のShaderへ含めない。OrganicとRippleだけを使う場合のコンパイル時間を増やさないためである。

Noise専用lazy Shaderの反射またはリンクが失敗した場合は、一般postprocess ShaderをNoise passのフォールバックとして使用し、Noise行が描画不能な`Unavailable`状態で固定されないようにする。専用Shaderが利用できる場合は専用passを優先する。

同一WebGL context上で要求されたlazy Shaderは、コンパイル・リンクを一度に一つだけ実行する。後続の`generator`、`stackCore`、Noise専用Shaderなどは前の処理が完了してから開始し、重いShaderの同時コンパイルによるGPU/ANGLEの`context lost`を防ぐ。

Noiseを評価するProgram（`generator`、`noiseStack`、`noiseDiffuseStack`）は、全Noise種別を1本に含めず、現在のNoise種別だけを含むvariantとしてコンパイルする。ANGLE/Direct3Dでは全種別を含むShaderのコンパイルに1分を超えることがあり、直列キューを長時間占有するためである。variantはNoise種別ごとに識別し、Noise依存Programごとに最近使った3個まで保持して、それ以外は解放する。同じNoise種別の描画結果はvariantの有無で変わらない。Generatorは、Noiseを評価しない場合（V2でanalytic prefixがNoiseを取り込まない場合、LegacyでNoiseとManual Distortが無効な場合）に、初期化時にコンパイル済みのbootstrap Programを使い、追加のコンパイルを行わない。

面に模様を描くNoise種別（GRAD-032〜042）も同じ理由で1本に含めない。Generatorを模様1種類だけを含むvariant（`KGG_PATTERN`）に分け、Noiseのdisplacementを評価するvariantと区別する。模様は`noiseStack`、`noiseDiffuseStack`では描かず、Effect StackはNoiseレイヤーがない場合と同じ構成で描画する。bootstrap Programは模様を含まず、模様のvariantが未準備の間は模様のないグラデーションを描く。模様を切り替えたときの再コンパイルを減らすため、Generatorのvariantは最近使った8個まで保持する。Exportは模様のvariantを準備してから始める。

V2のanalytic prefixがNoiseを取り込むシーンで、そのNoise種別のGenerator variantが未準備の間は、NoiseをStack passとして描画し、準備できた時点でanalytic pathへ戻す。未準備のGenerator variantは、そのフレームで必要なStack pass用Shaderより後に準備する。Exportはこの代替を使わず、最初のフレームの前に必要なvariantを準備する。

Ice（ICE-001）は厚みと座標を求める場の関数を含む専用programを持ち、Generatorには場の関数を含めない。VJ事前ロードでは、Mixのキーで後から恒等でなくなる場合に備え、有効なIceレイヤーのprogramを予約する。

### PERF-011 Shaderの事前準備と優先順位

VJ演奏中は、選択した演奏対象に必要なNoise variantを最近3個の通常キャッシュとは別に保持し、巡回のたびに解放・再コンパイルしない。対象変更とVJ退出で不要な保持を解除し、通常の3個のキャッシュへ戻す。VJの全件事前ロードでは、通常のアイドル準備から除くanalytic Generator variantも既存context上のprefetchで準備する。対象の準備完了前は自動切替を開始しない（[VJ-003・004](./vj-performance)）。

VJが演奏用のProgramを保持している間は、通常のアイドルShader準備とライブラリ全体のPreset準備を停止する。演奏対象のprefetchと現在描画のdemandは維持し、VJ退出で通常の準備を再開する。context loss中のコンパイル中断は失効として扱い、Shader失敗・準備完了イベントを通知しない。

同一context上の直列コンパイルは維持したまま、待機中のlazy Shaderは優先度順に開始する。優先度は高い順に、現在の描画またはExportが必要とするもの（demand）、利用者が次に使う可能性が高いもの（prefetch）、アイドル時間の事前準備（warmup）とし、同じ優先度内は要求順とする。実行中のコンパイルは中断しない。warmupまたはprefetchとして待機中のShaderを描画が必要とした場合は、その時点でdemandへ引き上げる。

Preview contextの初期化後、現在のシーンに必要なShaderをdemandで準備し、その後にEffect Stackで使うShaderをアイドル時間に一つずつwarmupで準備する。現在のシーンに必要なShaderは、Generator variantが未準備でもNoiseを表示できるStack passの構成（PERF-010）で求める。warmupの順序は`stackCore`、`noiseStack`、`stretch`、`noiseDiffuseStack`、`blur`、`normalMap`、`glassTile`、`glassV2`、`generator`とし、コンパイルが長いGlass系とGeneratorのNoise variantを最後にする。Noise依存Programは現在のNoise種別のvariantだけを準備する。Datamosh、Flow、Particlesなど前フレームの履歴、外部入力、別パネルに依存するShaderは、現在のシーンや既定のwarmup順には含めず、要求時にコンパイルする。ただし内蔵Presetと保存済みPresetがそのShaderを使う場合は、上記のwarmupが終わった後のアイドル時間に、Presetが必要とするShaderと現在のNoise種別以外のvariantを一つずつwarmupで準備し（同じShaderは重複して準備しない）、初回のPreset適用でコンパイルを待たないようにする。Generatorの解析的Noise variantはPresetの適用時にもStack passで代替表示できるため、この準備の対象に含めない。保存済みPresetが増減したときは対象を更新する。warmupはExport中は開始せず、KHR並列Shaderコンパイルが使えない、またはValidationで同期リンクになる環境ではメインスレッドを止めないよう実行しない。

Effect Stackの無効な行にポインターまたはフォーカスが入ったときは、その行を有効にした場合に必要となるShaderをprefetchで準備する。Noiseの行では、GeneratorのNoise variantではなく、代替表示に使うStack pass用Shaderを準備する。warmup／prefetchの失敗はdemandの失敗と同じ状態・フォールバックへ反映し、起動やEffect Stack全体を止めない。

### PERF-012 毎フレームのCPU処理とGPU読み戻し

Color HistogramはPreview Canvasの画素を集計するが、Canvasの同期読み戻し（`drawImage`→`getImageData`）はCPUがGPU描画の完了を待つ同期点になる。WebGL2のPreviewでは、Canvas全体をGPU上で64×64へ線形縮小し、その画素だけをPixel Pack Bufferへ読み、fenceの完了後に受け取る。読み戻し中は次の読み戻しを始めない。集計は表示中だけ、成功した回の間隔を200ms以上空けて行い（最大5回/秒）、毎フレームは行わない。入力Canvasが未準備のフレームは間隔の起点にせず、次のフレームで再試行する。WebGL2を使えないCanvas2D Previewは、従来どおり同期で64×64へ縮小して読む。Histogramの集計方法と表示は変えない。

GeneratorのManual DistortとEffect StackのDistortレイヤーは、それぞれ専用の変位マップTextureとcacheを持つ。変位・Smooth Mask・マップ解像度が変わらない限り、再生中も変位マップのCPU再サンプリングと転送を行わない。両方が同じフレームで使われても、互いのTextureを上書きしない。描画結果は変えない。

### PERF-013 編集操作の再描画範囲

設定値の変更で再描画するReactコンポーネントは、その値を表示・使用するものに限る。App全体を描画する`useWorkspaceController`は設定オブジェクトを購読せず、ON／OFFと選択だけを購読する。各パネルはストア全体を購読せず、使用する設定だけを購読する。

Previewのアニメーションループは、アニメーションの有効状態、長さ、ループ、fps、WebGLの準備状態が変わったときだけ作り直す。その他の設定変更は次のフレームが最新値を読んで反映し、停止中は1回の静止描画へまとめる。

## 境界と互換性

Profiler設定は保存しない。ProfilerはCanvas領域内のドックUIとして表示し、Performanceタブのstats-glモニターもその中へマウントする。独立したstats-gl overlayは表示せず、Canvasやエディタのポインター入力を遮らない。`EXT_disjoint_timer_query_webgl2`が利用できる場合は、K-GGのEffect単位GPU queryを優先し、`stats-gl`のGPU queryを同時に有効化しない。同じ`TIME_ELAPSED_EXT`ターゲットのquery入れ子を避けるためであり、この場合もFPS/CPUはstats-gl、GPU frame/effect値はK-GGのProfilerで確認できる。`webgl-lint`のProgram情報とKHR並列Shaderコンパイルが競合する環境では、Validationを有効化したDevelopmentのリンクだけを同期経路へ切り替え、通常起動の並列コンパイルは維持する。並列完了通知がwatchdog期限内に返らないlazy ShaderはProgramを破棄せず、最終compile/link status参照へ同期フォールバックし、実際のcompile/link失敗だけを単独の失敗として扱う。Timer Query、Spector.js、webgl-memory、webgl-lintが未対応でもPreviewとFallbackは利用でき、lazy Shaderの単独失敗でEffect Stack全体を停止させない。SpectorのUIが残る環境でもProfiler dockを優先して表示し、Captureキャンセル後の操作を可能にする。ProfilerはDevelopment専用であり、製品の画像出力やPreset互換性を保証する層ではない。
