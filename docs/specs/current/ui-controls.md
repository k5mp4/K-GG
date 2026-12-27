---
type: current
id: CURRENT-UI-CONTROLS
title: UI入力コントロール
status: current
owners: [maintainer]
created: 2026-07-28
updated: 2026-12-27
requirement_ids: [UI-001, UI-002, UI-003, UI-004, UI-005, UI-006, UI-007, UI-008, UI-009, UI-010, UI-011, UI-012, UI-013, UI-014, UI-015, UI-019, UI-021, UI-022, UI-023, UI-024, UI-025, UI-026, UI-027, UI-028, UI-029, UI-030, UI-031, UI-032, UI-033, UI-034, UI-035, UI-036, UI-037, UI-038, UI-039, UI-040, UI-041]
related_adrs: [ADR-0009, ADR-0011, ADR-0012, ADR-20260926-native-secondary-windows, ADR-20260929-sandbox-texture-material-stage, ADR-20260930-sandbox-shapes-final-stage, ADR-20261019-ice-material-field, ADR-20261223-retire-structure-input, ADR-20261125-workspace-layers-column, ADR-20261224-ae-plugin-worker, ADR-20261226-rive-ui-runtime]
related_changes: [CHANGE-010, CHANGE-012, CHANGE-013, CHANGE-014, CHANGE-015, CHANGE-018, CHANGE-019, CHANGE-024, CHANGE-025, CHANGE-026, CHANGE-027, CHANGE-030, CHANGE-031, CHANGE-032, CHANGE-034, CHANGE-037, CHANGE-038, CHANGE-039, CHANGE-041, CHANGE-046, CHANGE-047, CHANGE-048, CHANGE-051, CHANGE-053]
related_code: [src/App.tsx, src/App.css, src/index.css, src/design-tokens.css, src/ui-style-ink.css, src/lib/uiStyle.ts, public/ui-style.js, src/components/SidebarSection.tsx, src/features/workspace/WorkspaceTopBar.tsx, src/features/workspace/CanvasWorkspace.tsx, src/components/ExportPanel.tsx, src/components/DesignAppSendPanel.tsx, src/components/SpoutOutputPanel.tsx, src/components/GradientTypeSelector.tsx, src/components/ColorPaletteGenerator.tsx, src/types/coneView.ts, src/components/CustomSelect.tsx, src/components/TextDropdown.tsx, src/components/Toggle.tsx, src/components/RiveSwitch.tsx, src/components/RiveIcon.tsx, src/components/RiveHandle.tsx, src/components/ShuffleButton.tsx, src/lib/riveUi.ts, src/components/GradientRamp.tsx, src/features/gradientRampEditor/GradientRampEditorWindowApp.tsx, src/features/gradientRampEditor/useGradientRampEditorHost.ts, src/adapters/tauri/gradientRampEditorWindow.ts, src/main.tsx, src-tauri/src/tool_windows.rs, src-tauri/capabilities/tool-windows.json, src/components/SliderField.tsx, src/components/NoiseDistortionPanel.tsx, src/components/BlockNoisePanel.tsx, src/components/DiffuseCurveEditor.tsx, src/components/SlitScanPanel.tsx, src/components/StretchPanel.tsx, src/components/TimelineBar.tsx, src/components/NormalMapPanel.tsx, src/components/SandboxPanel.tsx, src/components/FlowGradientPanel.tsx, src/components/ClothGradientPanel.tsx, src/components/ClothCanvas.tsx, src/components/ConeApexEditor.tsx, src/components/ConeViewPanel.tsx, src/components/PostprocessPanel.tsx, src/components/PostprocessStackPanel.tsx, src/components/EffectStackPanelView.tsx, src/components/EffectStackWorkspace.tsx, src/features/effectStack/effectStackController.ts, src/features/effectStack/effectStackView.ts, src/features/effectStack/effectStackGenres.ts, src/features/effectStack/effectStackGenreFolds.ts, src/features/effectStack/effectStackIntents.ts, src/features/effectStack/useEffectStackWindowHost.ts, src/features/effectStack/EffectStackWindowApp.tsx, src/adapters/tauri/toolWindows.ts, src/components/PresetPanel.tsx, src/components/Toggle.tsx, src/lib/effectPipeline.ts, src/lib/parameterLimits.ts, src/lib/voronoi.ts, src/lib/glass.ts, src/lib/glassTile.ts, src/lib/webgl.ts, src/lib/webglShaderSources.ts, src/store/documentModel.ts, src/store/documentActions.ts, packages/kgg-control/src/parameterLimits.ts, packages/kgg-control/src/parameters.ts, src/types/flowGradient.ts, src/types/distortion.ts, src/i18n/uiLabels.ts, src/i18n/messages.ts, src/components/DatamoshPanel.tsx, src/types/datamosh.ts, src/lib/noiseSeed.ts, src/lib/chladniNoise.ts, src/shaders/noise.glsl, src/components/TexturePanel.tsx, src/components/ShapesPanel.tsx, src/components/SandboxPanel.tsx, src/components/AeEffectsPanel.tsx]
related_tests: [src/adapters/tauri/toolWindows.test.ts, src/features/effectStack/effectStack.test.ts, src/features/effectStack/effectStackController.test.ts, tests/e2e/workspace-layout.spec.ts, 'manual: Gradient Ramp editor native window on Tauri (WebView2)', 'manual: Effect Stack native window on Tauri (WebView2)', src/lib/tweeqAngle.test.ts, src/lib/effectPipeline.test.ts, src/lib/parameterLimits.test.ts, src/lib/animationDirection.test.ts, src/lib/effectShaderParity.test.ts, src/lib/glass.test.ts, src/lib/postprocessAnimation.test.ts, src/store/gradientStore.glass.test.ts, src/lib/flowSimulation.test.ts, src/lib/flowGradientPreset.test.ts, src/lib/presetThumbnail.test.ts, src/types/coneView.test.ts, src/lib/coneView.test.ts, src/lib/coneSeam.test.ts, src/lib/webglShaderSources.test.ts, src/components/CustomSelect.test.tsx, src/components/ConeApexEditor.test.tsx, src/components/NoiseDistortionPanel.test.tsx, src/lib/chladniNoise.test.ts, src/store/gradientStore.chladni.test.ts, src/store/gradientStore.effectPipeline.test.ts, tests/e2e/shaders.spec.ts, 'manual: Cone Effect Stack ordering and SANDBOX controls browser check', 'manual: Cone background coverage and color check', src/components/PostprocessPanel.test.tsx, src/components/PostprocessStackPanel.test.tsx, src/components/SandboxPanel.test.tsx, src/components/SandboxPanel.test.tsx, src/components/TimelineBar.test.tsx, src/components/AeEffectsPanel.test.tsx]
---

# UI入力コントロール

## 目的

主要なパラメータ入力をTweeqの共通コントロールで表示し、通常のパネルとAnimationタイムラインで同じ値編集・選択操作を提供します。

## 数値パラメータの共通管理

登録された数値パラメータの範囲、step、整数指定、角度単位、既定値は packages/kgg-control/src/parameterLimits.ts の PARAMETER_LIMITS を一次情報とします。列挙選択肢とその既定値は ENUM_PARAMETER_LIMITS で管理し、アプリ側の src/lib/parameterLimits.ts は共通定義を再公開します。

共有キーを指定した SliderField、対応するストア初期値と読込正規化、描画パラメータの正規化、K-GG Controlの数値定義は同じレジストリを参照します。レジストリに登録されていないコントロールは、そのコントロール固有の範囲を使います。Noise Type切替時の NOISE_TYPE_PRESETS のように意味が異なるモード固有プリセットは、共通既定値とは別に管理します。

## 現在の要件

### UI-001 InputAngleの表示

Angle入力は、Tweeqのロータリーボタンと数値入力の両方を同じ行のInputAngle境界内に表示し、パネル幅が変わっても親レイアウトからはみ出したり、ラベルに対して上下へずれたりしません。ロータリーボタンのpaddingやSVGの寸法によって右端へオーバーフローさせません。アプリCSSではTweeqの実コンポーネント属性を使い、`Tweak`表記の誤ったセレクターを使用しません。直接入力、ドラッグ、キーフレーム編集は既存の角度値へ反映されます。

### UI-002 Seedのシャッフル

Noise、Slit、StretchのSeed行では、InputShuffleは対応するSeedスライダーの入力欄の下端に揃えて表示されます。シャッフル操作は既存のSeed値域と保存形式を維持します。

### UI-003 Slitの選択コントロール

SlitのModeはLinear、Circular、Polygon、WaveをInputDrumで選択できます。MotionはUnidirectional（Loop）とPingPongをInputRadioで選択し、Offset Speedだけで速度を調整できます。Phase SpeedおよびTimeline Loop切替は表示しません。LinearのModeでは、Widthの下にRounded Endsセクションを表示します。角丸にする端をNone／Start／End／Both／RandomのInputDrumで選び、None以外のときだけRound／BevelのInputRadioと、Radius・Bar Length・Length Variance・Speed Varianceのスライダー（キーフレーム対応）を表示します。Source ImageはSlitプロパティモジュール内の全設定とSeedの下端に置き、既存の読込・削除・エラー表示を維持します。

### UI-004 Animationの名称

日本語表示時もAnimationタブの名称は`ANIMATION`とします。英語表示のAnimation名称と、アニメーションの保存・再生動作は変更しません。Timelineのツールバー左端にある、キーフレームのアニメーションを有効にするスイッチには、Animationタブと区別するため「キーフレーム適用」（英語表示では`Apply Keyframes`）のラベルを付け、ON／OFFトグルのスイッチ型で表示します。

### UI-005 プレビュー付き選択肢のラベル

色プレビューを持つCustomSelectは、候補の色をボタン背面全体へ表示し、ラベルと開閉矢印を前面へ配置します。ホバー／クリックで開く選択肢と常時表示候補のどちらでも、選択肢名が左側の色サムネイルによって潰れない表示幅を確保します。`previewOnly`が有効な常時プレビューでは、セレクトトリガー、ドロップダウン、ホバー開閉を表示せず、候補グリッドのボタンだけを選択面として使います。Harmonyルールなどの候補名は型付きUI用語辞書で表示言語へ変換します。色プレビューを持たないCustomSelectはUI-037に従います。

### UI-006 VariableのTweeq入力

GradientRampでInterpがVariableの場合、VariableはTweeqのInputNumberで表示します。入力値は-1〜1、stepは0.001とし、既存のrampVariableへ有限値を反映します。native range inputは使用しません。

### UI-007 Glassの色コントロール

PostprocessのプロパティモジュールにはGlassを一つだけ表示し、その実体はGLASS V2です。ColorグループへChromatic Hue、Chromatic Saturation、Transmission Tint、Highlight Tintを表示します。HueとSaturationは数値編集、TintはTweeqのInputColorで即時に描画へ反映します。Transmission TintとHighlight TintのInputColorは同じ固定横幅で表示します。旧Glassの選択肢と`Glass V2`の別表示はありません。この変更では4項目にキーフレーム／自動アニメーション操作を表示しません。

### UI-028 Glassの表面種類・IOR・色収差サンプル数

GlassのSurface groupにはSurface Typeを表示し、Organic／Rippleを選択できます。OrganicはScale、Stretch、Rotation、Complexity、Warp、Seedを表示します。RippleはFrequency（`0.5..18`、step`0.1`、既定値`6`）、Depth（`0..1`、step`0.01`、既定値`0.35`）、Animation Speed（Animationループ1周あたり`1..8`周期、step`1`、既定値`1`）を表示します。Glass Surfaceは有機的に変化する形状を対象とし、Noise Distortion Influenceは両Surfaceで共通です。

Optics groupにはIORを`1.0..2.5`、step`0.01`、既定値`1.5`で表示します。IORのツールチップ（画面上の説明文ではありません）は、IORが屈折、波長分散、Fresnel反射率へ作用する2Dスクリーン空間近似であることを伝えます。Chromatic StepsはChromatic Aberrationの近くに表示する`1..3`の整数スライダーで、既定値は1です。1は各shader経路の現行色分散サンプルを保ち、2..3はその経路の分散アンカー間を細分化します。新しいラベルと説明は英語／日本語に対応します。

### UI-008 Effect Stack探索操作

Effect Stackには主スタック11種類の順序をランダム化する操作を表示します。操作は既存の有効状態・選択状態を維持し、現在の描画結果から新しい順序へ滑らかに遷移します。主スタックの行位置もキャンバス遷移と同じ400msの`easeInOut`で、現在位置から移動します。主スタックの行またはそのオンオフToggleをAltクリックすると、その行だけを有効にするソロ操作になります。ソロ化によって新たに無効化された行は黄色の`STAY`で表示します。同じ対象を再度Altクリックするとソロ化前の有効状態へ戻ります。Altキーなしのクリック、トグル、ドラッグ並べ替えは既存の操作を維持します。

### UI-024 GlassTileの操作パネル

PostprocessのEdit LayerからGlassTileを選択できます。PatternとEdge Modeは選択入力です。Square／Diamond／Hexagon／Triangle／BrickではTile Size、Bevel、Surface Height、Curvature、Detail Scale、Roughnessを表示します。FacetedではFacet Density（`1..16`、step`0.1`、既定値`5`）とFacet Depth（`0..1`、step`0.01`、既定値`0.48`）を表示し、タイルのベベルやドームを使わない共有頂点の平面三角面を説明します。Rotation、Refraction、Dispersion、Mix、Seedは共通です。数値範囲と既定値は共通レジストリを使い、Edge Modeの選択肢と既定値も同レジストリで管理します。値はGlassの設定やレイヤーとは別にPresetへ保存します。

### UI-009 Effect Stackの表示形態

Effect StackはPreviewへ重ねず、左のプロパティパネルの外側に常設する「Layers」カラム（幅216px）として表示します。表示方法と境界は[Workspace Layout](./workspace-layout.md)のLAYOUT-002〜004に従います。ヘッダーを上端に固定し、カラムの高さに収まらないレイヤー行は縦スクロールで表示します。一覧は適用順のリストと、その下のジャンル別のエフェクトに分かれます（UI-041）。以下の行の説明は適用順のリストのものです。各行はドラッグハンドル、レイヤー名、状態、ON／OFFトグルで構成します。ドラッグハンドルにはレールと同じエフェクトのSVGアイコンを表示し、その右下に6点のグリップを重ねます。ON／OFFはトグルだけで示し、トグル内に「オン」／「オフ」（`On`／`Off`）をレイヤー名より重要度の低い補助表示として小さく（7px）表示します。状態の文字は、準備中・読み込み中・利用不可・Fallback・保護・`STAY`のようにトグルで表せない状態のときだけレイヤー名の右側に表示し（入りきらない場合は省略し、ツールチップで全文を示します）、`Off`と`Applied`は表示しません（レールの詳細カードとアクセシブルネームでは従来どおり状態を含めます）。レイヤー名は言語設定に関係なく英語で表示し、Postprocessの`Edit Layer`の選択肢にも同じ名前を使います。レイヤー名は大文字化せず、`effectStackLabels.ts`の表記（例: `Glass`、`Distort Chroma`）のまま表示します。

カラムの文字は11px以上で表示します。OFFの行は透明度ではなく文字色（`k-text` 65%）で区別し、行の背景（通常・hover・選択）のいずれでもレイヤー名のコントラストを4.5:1以上に保ちます。適用順のリストのレイヤーは上の行から順に適用されます。リストのアクセシブルネームにも適用順であることを含めます。

各行のON／OFFトグルは`role="switch"`で、アクセシブルネームを「<レイヤー名>を有効化」（英語表示では`Enable <レイヤー名>`）とします。行の一覧は適用順を含む名前を持つリストとして公開し、各行のレイヤー名をボタンにします。キーボードでは、Tabで一覧に入ると選択中の行（なければ先頭）にフォーカスし、↑／↓で前後の行、Home／Endで先頭と末尾の行へ移動して、その行を選択します。Alt+↑／↓でフォーカス中の行を1つ上下へ並べ替え、行はドラッグと同じように新しい位置へなめらかに移動し（視差効果を減らす設定では即時）、並べ替え後もフォーカスを保ちます。Tab順に入るのはフォーカス中の行のボタン、ソロボタン、トグルだけです。ドラッグハンドルはポインター専用でTab順に入れません。行にhoverするかキーボードのフォーカスがあるとき、行の右側に`ソロ`（`Solo`）ボタンを表示し、押すとAltクリックと同じようにそのレイヤーだけを有効にします。Altクリックのソロも従来どおり使えます。全レイヤー名を省略せずに表示します。ヘッダーの折りたたみボタンでカラムを幅48pxのアイコンレールへ切り替えられ、レールの展開ボタンでカラムへ戻せます。切り替え時はカラムの幅を滑らかに変化させ、内容をフェードインします（OSの視差効果を減らす設定では即時に切り替えます）。レールは、各レイヤーの効果を図形で示す固有のSVGアイコン、有効状態の点、選択状態を表示します。詳細カードにも同じアイコンを表示します。レールのアイコンにhoverするか、キーボードでフォーカスすると、そのアイコンが横長の詳細カードへ伸び、全レイヤー名、状態、そのエフェクトの役割を2文（最大3行）で表示します。カードは右側に余白がなければ左へ伸び、ポインターを受けないため、当たり判定は元のアイコンの四角形だけです。アイコンから離れる、押す、ドラッグを始める、レールをスクロールするとカードを閉じます（OSの視差効果を減らす設定では伸びるアニメーションを省きます）。全レイヤー名と状態はアクセシブルネームで、役割の説明と操作のヒントはアクセシブルな説明で提供し、ネイティブのツールチップは表示しません。レールの行をクリックするとそのレイヤーを選択し、Altクリックでソロにし、ドラッグでカラムと同じように順序を並べ替えます。

Tauri版ではカラムのヘッダーに別ウィンドウボタンを表示し、押すとEffect Stackを別のネイティブウィンドウ（タイトル`Effect Stack - KAGARIBI Grad`、初期220×490、最小200×120、サイズ変更可）で開きます。別ウィンドウではヘッダー（ランダム化ボタンを含む）を常に上端に表示し、ウィンドウの高さに収まらないレイヤー行は縦スクロールで表示します。幅を狭めてもドラッグハンドルとON／OFFトグルは縮めず、レイヤー名と状態を省略表示します。ツールウィンドウにはメインウィンドウのページ最小幅（320px）を適用せず、内容をウィンドウ幅に収めます。すでに開いている場合は前面へ出します。ウィンドウが開いている間はメインウィンドウのLayersカラム（overlay表示ではLayers切替の一覧）を表示せず、その幅をPreviewへ返します。ウィンドウを閉じるとカラムが元の表示方法で戻り、メインウィンドウを閉じるとEffect Stackウィンドウも閉じます。ウィンドウを作成できなかった場合はカラム表示のままです。

別ウィンドウでも、レイヤーの選択、ON／OFF、Altクリックのソロ、ドラッグ並べ替え、順序のランダム化（行の移動アニメーションを含む）、準備状態・保護・`STAY`の表示、Image Gradientの保護表示をカラムと同じ動作で提供します。操作はメインウィンドウのキャンバス、プロパティモジュール、Undo履歴へ反映されます。別ウィンドウではレールへの折りたたみボタンを表示しません。ブラウザー版では別ウィンドウボタンを表示せず、その位置に代わりの表示も置きません。Document Picture-in-Pictureとポップアップは使いません。Gradient Ramp editorの表示形態はUI-029で定めます。

### UI-041 Effect Stackの適用順とジャンル

Effect Stackは、上に「適用順」（`Apply order`）のリスト、下にジャンル別のエフェクトを一つの画面で表示します。適用順には基本の3種（Noise、Slit、Diffuse）を常に置き、残りの12種は使うまで次のジャンルに置きます。同じレイヤーを両方には表示しません。「適用順」とジャンルの見出しは、レイヤー名と見分けられるようにアクセント系の文字色（`k-heading`）の太字で表示し、見出しの地に対するコントラストを4.5:1以上に保ちます。

| ジャンル（日本語／英語） | レイヤー |
| --- | --- |
| 反復・分割／Mirror & Cells | Mirror、Kaleidoscope、Voronoi |
| 変形・崩し／Warp & Glitch | Distort、Stretch、Datamosh |
| ガラス・屈折／Glass & Refraction | Glass、GlassTile、Ice、Distort Chroma |
| 立体・質感／3D & Surface | 3D、Texture |

**追加**: ジャンルの行を適用順へドラッグすると、落とす位置に隙間を開け、離した位置へ追加して有効にします。適用順の外で離すかEscapeを押すと何も変えません。行の「+」ボタンは適用順の末尾へ追加します。プロパティの見出しのON／OFF、ソロ、Presetの読み込みなどで有効になったレイヤーも適用順へ移ります。ジャンルの行をクリックすると、追加せずにプロパティを開きます。

**取り外し**: 基本以外の行をジャンルの領域へドラッグする、行の「×」ボタンを押す、行でDeleteキーを押す、のいずれかで無効にしてジャンルへ戻します。一覧のトグルやソロで無効にしたレイヤーは適用順の位置に残ります。この位置の保持はセッション中だけで、Presetを読み込むと、基本と有効なレイヤーだけが適用順に並びます。

ジャンルの見出しを押すと開閉でき、残りのレイヤー数を右端に表示します。既定はすべて開いた状態で、開閉はこの端末のブラウザーストレージ（`kgg.effect-stack-closed-genres`）へ保存します。適用順のリストは一覧の高さの60%まで広がり、2つの領域は別々にスクロールします。↑／↓／Home／Endは適用順から開いているジャンルまで続けて移動します。

レールでも同じ2つの領域を太い線で区切り、アイコンのドラッグで追加、取り外し、並べ替えができます。レールではジャンルを閉じず、すべてのアイコンを表示します。

描画順は`effectPipeline.effectStack`の15種の順列のままで、Presetの形式は変わりません。ジャンルにあるレイヤーは無効なので描画に影響しません。

### UI-010 トップバーとSANDBOXのモジュール入口

SANDBOXのFlow Gradientの下に「Fluid & Particles」を配置します。ONでメインキャンバスのグラデーションと既存エフェクトを流体の移動量で歪ませます。初期表示は流体と粒子の合成です。粒子は初期値52,000個です。粒子の色と不透明度はグラデーションランプから取得します。初期設定の「横位置」はキャンバスの左端から右端をランプの0〜100%に対応させます。「ランダム」は誕生時に選んだランプ位置を固定し、「寿命」は誕生から消滅までに左端から右端へ進みます。「ランダム＋寿命」は粒子ごとに選んだ開始位置と終了位置の間を移動します。寿命は2〜1800シミュレーションフレーム（初期値300）。一時停止中は進まず、寿命の変更時は現在のフレームで年齢を再計算します。無彩色もそのまま使います。粒子の縁や効果の強さが低い場合は背景と混ざります。粒子モードは元画像を歪ませず、合成モードは流体で歪ませた画像の上に粒子を重ねます。自動噴射を切っても、噴射の強さと流体への追従の設定に応じて粒子が動きます。パネルで強度や物理パラメータを調整し、停止・再生・リセットできます。パネルを開いて再生中はドラッグで流体を動かせます。折りたたむと変形を続けながらアンカー編集に戻ります。OFFで一時設定とGPU資源を破棄します。WebGPU非対応時は案内を表示し、通常描画を維持します。既存Particlesとは独立し、Preset、タイムライン評価、Thumbnail、オフライン書き出しには含めません。

Effect Stackのレイヤー（Diffuse、Noise、Slit、Stretch、Distort、Mirror、Kaleidoscope、Voronoi、Glass、GlassTile、Datamosh、3D、Texture、Distort Chroma、Ice）を編集する入口はEffect Stackだけとし、TOPバーにはレイヤーごとのタブを表示しません。TOPバーは左から「編集中」項目、`SANDBOX`、`Export`、`Preset`の順に表示します。「編集中」項目は`編集中`のラベルと、Effect Stackで選択中のレイヤー名を表示します。レイヤーのプロパティを開いている間は選択状態で表示し、SANDBOX、Export、Presetを開いているときにclick（ホバー切替が有効な場合はhover）すると、選択中レイヤーのプロパティへ戻ります。`SANDBOX`はモジュールのON／OFFを副ラベルで表示し、`Export`と`Preset`はON／OFFの副ラベルを表示しません。

レイヤーのプロパティモジュールは、見出しにレイヤー名と、そのレイヤーのON／OFFスイッチを表示します。スイッチはEffect Stackの行のトグルと同じ状態を操作します。Postprocess系レイヤー（Stretch、Distort、Mirror、Kaleidoscope、Voronoi、Glass、GlassTile、Datamosh、3D、Texture、Distort Chroma、Ice）を選択した場合も同じ見出しを使い、`Edit Layer`の選択要素とPostprocess全体のON／OFFは表示しません。Effect Stackで`Stretch`を選択すると、Scan Position、Band Height、Height Variance、Variation、Seed、Glowの各パラメータを表示します。プロパティモジュールの内部ID（`diffuse`、`noise`、`slit`、`postprocess`、`sandbox`、`export`、`preset`）は、MCPなどの制御インターフェースから従来どおり指定できます。

SANDBOXの文字色は通常色を使います。`Normal`と`Distort`は独立項目として表示しません。SANDBOXの左パネルには`Edit Layer`の選択要素を表示せず、Cloth、Normal、Prism、Particles、Flow Gradient、Seamless、Shapes、AE Effects、Controllerを枠のない見出し行の一覧で表示します。各行はモジュール名（実験的なモジュールは`Beta`の補助表示）とON／OFFスイッチを持ち、見出しをクリックするとそのモジュールのパラメータを行の下に開きます。同時に開くのは1つだけで、既定ではClothを開きます。状態の文字は読み込み中・準備中・利用不可・Fallbackのようにスイッチで表せない状態のときだけ表示し、OffとAppliedは表示しません。有効なモジュール数の表示はありません。開いている行はPresetへ保存しません。Video MotionはDatamoshレイヤーのmotion sourceとして選択し、動画source/runtimeは別のEffect Stackレイヤー選択で維持します。DistortはEffect Stackで選択し、Effect StackとPostprocess系レイヤーの編集UIにPrism／Particlesの重複入口を表示しません。

### UI-011 Diffuseのモードと適応カーブ

DiffuseのモードはTweeqのInputDrumでBlock、Smooth、Dither、Halftone、ASCII、Stippleから選択できます。Halftoneの形状はInputRadio、ASCII文字セットはInputString、Halftone／ASCIIの背景色はInputColorで編集します。適応ソースと粒度適応の2本のBezierはTweeq InputCubicBezierを中心としたコンパクトな行で表示し、大きなSVGプレビューやヒストグラムは表示しません。

### UI-015 Stippleの編集UI

Stipple選択時はScatter、Grain、Seed、Seed Per Frameだけを表示し、適応Diffuse、適応Grain、Bezier、Halftone／ASCII、Dither専用の設定は表示しません。モードの表示名は`Stipple`、Presetへ保存する値は`legacy`です。

### UI-012 Slitのモーション速度

SlitのMotionにはLoop／PingPongのInputRadioとOffset Speedだけを表示します。位相速度は独立した入力・アニメーションパラメータとして持たず、キャンバスと書き出しは同じ秒ベースのSlit時計を使います。

### UI-013 共通Tweeq入力への統一

StretchのGlow TintはTweeq InputColor、Postprocess DistortのBrush ModeはTweeq InputRadioで編集します。InputColorの色相Wheel回転は既定感度を0.25とし、必要な利用箇所では`hueWheelSensitivity`で上書きできます。保存値と描画上の意味は変更しません。

### UI-014 SANDBOX Clothの表示設定

SANDBOXで`Cloth`の行を開いた場合、Quality、Surface Wave、Organic Motion、Lighting、Specular、Fresnel、Rampの詳細パラメータを同じ行の下で編集できます。各グループは枠なしの開閉見出しで表示します。ClothモジュールのON/OFFが3D Cloth表示の切替も兼ねます。

### UI-019 Effect Stack Cone layerと設定

Coneは通常の自由順序`EffectStackKind`として表示し、他レイヤーと同じ選択、ON/OFF、drag、randomize、soloの対象にします。SANDBOXのEdit LayerからConeを除外し、SANDBOXモジュール一覧・アクティブ数には含めません。Coneを選択すると設定を左Postprocessパネル内に表示します。Mapping（Flow／Direct Projection）、Depth（2..30）、Rotation、Texture Repeat、Seam Mode（Mirror Repeat／Edge Weld／Gradient Reapply）、Seam Blend（0..0.5）、Flow Cycles（-30..30）を既存のTweeq数値入力で編集します。Seam Modeのプロパティ名と候補名は言語設定に関係なく`Seam Mode`、`Mirror Repeat`、`Edge Weld`、`Gradient Reapply`と英語で表示します。Gradient Reapplyは直前のstack textureのRGB色場を端色へ補正し、中心サンプルのalphaを保持します。Apex X／Apex Yの数値入力は表示せず、Coneが選択・有効なときCanvas上の単一シアン円形ハンドルで外側まで頂点位置を操作し、補助リング・十字線・内側マーカーは表示しません。リセットボタンで中央へ戻し、頂点の正規化位置は-2..2に制限します。既定のSeam ModeはMirror Repeatです。Direct ProjectionではFlow Cyclesを停止します。Gradient Rampは右サイドバーで前段textureへ適用し、Coneはその色場を維持します。グラデーションアンカー表示の切替はConeの頂点ハンドルにも適用します。照明や背景を変更するコントロールは表示しません。

### UI-021 SANDBOX Flow Gradient

SANDBOXのモジュール一覧には`Flow Gradient`の行を表示し、固定段のON/OFFと設定編集を行えます。Flow GradientはSeed（0..9999整数）、Particle Count（10000..500000、1000刻み）、Curl Scale（0.1..20）、Curl Strength（0..2）、Speed（0..2）、Ribbon Width（0.5..128px）、Stretch（0..8）、Density（0..4）、Trail（0..1）、Contrast（0.1..4）、Flow Opacity（0..1、0.01刻み）、Particle Opacity（0..1、0.01刻み）、Particle Size（0.25..2、0.01刻み）を表示します。Flow Opacityは最終合成、Particle Opacityは各splatのDensity寄与、Particle Sizeは速度方向Ribbonの長さ・幅を調整します。値は共通parameterLimitsとnormalizerで扱います。LoopとLoop Durationは既存Animationの状態を参照し、Flow専用のDurationやDiffusion入力は表示しません。

### UI-026 Effect Stack Datamosh

Effect Stackの`Datamosh`レイヤーを選択すると、Postprocessのプロパティモジュールに次のグループを表示します。ON／OFFはEffect Stackで操作し、独立した`Video Motion`レイヤーは表示しません。

- `Motion Field`: Source（`Animation Flow`／`Procedural (Curl Noise)`／`Video Motion`／`Pixel Stretch`）。Animation Flowでは推定方法の説明、ProceduralではMotion Scale、Motion Speed、Pixel Stretchでは説明とAngle（0〜360°）、Length（px）、Threshold、Length Variance、Curl、Curl Scale、Curl Loops（Curl 0より大きいときだけ表示。挙動はCURRENT-EFFECT-STACKのDATAMOSH-006）、Video MotionではChoose Video、Play／Pause、動画状態、Field Smoothing、Motion Damping、`Motion Debug`を表示します。続けてBlock Size、Block Lock、Block Varianceを表示します。
- `History`: Strength、Luma Stretch、Saturation Stretch、Refresh、Feedback、Freeze。
- `Corruption`: Glitch Amount、Glitch Threshold、Neighbor Mix、Jitter。
- `Look`: Mix Mode（Mix／Lighten／Difference／Ramp Lock）、Color Drift。

動画入力は外部runtimeだけで保持し、PresetへはDatamoshの設定値だけを保存します。動画を選択するとDatamoshを有効にしてSourceを`Video Motion`へ切り替えます。正規化されたタイムライン時刻は読み込んだ動画のdurationへ対応付けます。`Motion Debug`ではfieldの準備状態、処理サンプル数、平均／最大強度、活動率、平均方向、現在動画時刻とmapped時刻を確認でき、64×36 fieldを色と矢印で可視化できます。別のEffect Stackレイヤーを選択してもこのruntimeは継続します。

### UI-022 Cone Apex circular handle

Coneの頂点操作点は、シアン色の単一の円形ボタンとして表示します。外周の補助リング、水平・垂直の補助線、内側の別マーカーは表示しません。ドラッグ、`Reset Position`、`aria-label`、`title`は既存の操作契約を維持します。

### UI-023 Noise共通プロパティとType順序

Noiseが有効な場合、Type選択の直後に`Amount`、`Scale`、`Seed`をこの順序で表示します。`Seed`のShuffle操作は共通行へ置き、通常Noiseでは`noiseSeed`、Curl系では`curlSeed`を更新します。Type固有の設定はこの共通プロパティの後ろへ表示します。

Noise Typeの候補は、`Fast Curl`、`Curl (Legacy)`、`Simplex`、`Perlin`、`Aura Ridges`、`Fractal Drift`、`Domain Warp`、`Seamless`、`Voronoi`、`Caustics`、`Phasor Lines`、`Chladni`の順で表示します。この順序はFlow、Base / Fractal、Warp / Periodic、Structured Fieldの性質が近い候補を隣接させ、Flow系を先頭へ置きます。候補の内部値と保存・描画上の意味は維持します。数値コントロールの範囲、step、既定値はUI-025の共通レジストリに従います。

`Perlin`（内部値`perlin`）は画面XYと時間Zを軸にした3D gradient Perlin noiseから、Material Makerの`FBM Noise(Perlin, Folds 1) → Invert → Tonality`に反転した2枚目レイヤーをLightenで重ねて`Tonality`をかけた構成と同等のスカラー場（After Effectsフラクタルノイズの「にじみ」に近い、暗い領域を横切る柔らかく光る筋）を作り、その値で`Direction`方向へUVを押し出します。時間経過では形状がその場で変形します。`Perlin`選択時だけ`Octaves`、`Roughness`（`noise.perlinRoughness`、主レイヤーのオクターブ振幅倍率）、`Sharpness`（`noise.perlinSharpness`、Tonality相当のカーブ強度）、`Layer Mix`（`noise.perlinLayerMix`、2枚目レイヤーの不透明度）、`Direction`（`noise.perlinAngle`、押し出し方向）、`Dimension`（`noise.perlinDimension`、`3D` / `4D (Loop)`）を表示します。`3D`は時間をZ軸に割り当てます。`4D (Loop)`は4D Perlinを使い、時間をZW平面の円周に割り当てるため、Loop Periodごとにクロスフェードなしで同じ形状へ正確に戻ります。4D (Loop)では周期性を保つためDirectionのドリフトを適用しません。4D (Loop)選択時だけ`Loop Wobble`（`noise.perlinLoopWobble`、0〜1、既定0.5）を表示し、ループ軌道を真円から、場所ごとの位相ずれ・速度と半径の揺らぎ・XYの小さな揺れを持つ閉曲線へ変えます。すべてループ角の整数倍の周期関数なので、Loop Periodごとに正確に元へ戻ります。`fBm`（内部値`fbm`）はPerlinで置き換えたため候補に表示しませんが、`fbm`で保存されたプリセットは従来どおり描画します。

`Chladni`（内部値`chladni`、Noise Type番号12）は正方形プレートのクラドニ図形`F(x, y) = b(n, x)b(m, y) − s·b(m, x)b(n, y)`、`b(k, t) = cos(kπt − φ)`をNoise Distortionとして使います。`F = 0`が節線です。`s`は`Mode Mix`（`noise.chladniModeMix`、−1〜1、既定1で古典的な差の形、−1で和、0で単一定在波）、`φ = Edge·π/2`は`Edge`（`noise.chladniEdge`、0〜1、既定0。0=自由端のcos、1=固定端のsin）です。評価座標はキャンバス中央を原点にアスペクト比を補正し、`Scale`倍した正方形座標なので、16:9などでもPatternは横に伸びません。`Seed`（`noiseSeed`）と`Complexity`から、`1 ≤ m < n ≤ Complexity + 3`、`m + n ≥ Complexity + 3`を満たすモードの中から互いに異なる4つのPattern A〜Dを決定論的に選びます。`m = n`と、固定端で消える`0`モードは使いません。`(m, n)`と`(n, m)`は同じ節線なので同一Patternとして扱います。Pattern A〜Dの選択は`Pattern Count`に依存しないため、Countを変えても先頭のPatternは変わりません。`Detune`（`noise.chladniDetune`、0〜1、既定0）は同じPatternの各モードをSeedから決まる±0.4×Detune以内の非整数値へずらします。1つのLoop Periodで`A → B → … → A`と`Pattern Count`個のPatternを巡り、隣接2 Patternの符号付きfieldそのもの（値と解析勾配）を`0.5 − 0.5cos(πt)`で補間します。画像のクロスフェードではないため節線自体が変形し、各Patternとループ境界で変位と時間微分が連続します。Chladniは自身で周期的に閉じるため、Noise共通の終端クロスフェードとDirectionのドリフトは適用しません。1ピクセルあたりの評価は現在と次の2 Patternだけです。`Mode`（`noise.chladniMode`）は2種類です。`Warp (Nodal Lines)`（`warp`、既定）はUVをfield勾配の方向（勾配がほぼ0の点では0へ滑らかに減衰する正規化）へ、節線付近で強い成分と符号付きfieldによる弱い成分の和だけ動かし、グラデーションの上に節線の模様を刻みます。`Gradient Map`（`map`）はfieldの高さに比例してUVを`Map Direction`（`noise.chladniMapAngle`、0〜360°、既定90°）方向へ押し出し、その方向に流れるグラデーションをプレートの凹凸へマッピングします。高さは`Map Profile`（`noise.chladniMapProfile`）で選び、`Signed (±)`（`signed`、既定）は`clamp(F/2)`、`Folded (|F|)`（`folded`）は`|F| − 1`で節線をグラデーションの一端の谷にします。変位量は`高さ × Map Strength × 2`です。`Chladni`選択時だけ`Mode`、`Pattern Count`（`noise.chladniPatternCount`、2〜4を選ぶドラム入力、既定3）、`Complexity`（`noise.chladniComplexity`、1〜8の整数、既定4）、`Mode Mix`、`Edge`、`Detune`、`Rotation`（`noise.chladniRotation`、0〜360°、既定0°）を表示します。Warp時は`Line Width`（`noise.chladniLineWidth`、節線間隔に対する影響範囲、0.01〜1、既定0.10）、`Sharpness`（`noise.chladniSharpness`、節線から離れたときの減衰、0.5〜8、既定2.0）、`Warp Strength`、Gradient Map時は`Map Profile`、`Map Direction`、`Map Strength`を表示します。`Warp Strength`と`Map Strength`は同じ値`noise.chladniWarpStrength`（0〜1、既定0.3）でChladni内部の変位場強度です。`Amount`はNoise全体の最終適用量で、`Amount = 0`または`Warp Strength = 0`ではどちらのModeでも変位しません。Type切替時は`Amount 0.3`、`Scale 1.0`を初期値にします。Chladni固有値がない旧プリセットは既定値で補完します。

### UI-025 数値入力範囲と既定値の共有

共通レジストリのキーを持つ数値入力は、そのキーに登録された範囲、step、整数指定、角度単位、既定値を使います。対応する保存データは同じ範囲へ正規化され、各数値入力のリセット値も登録済みの既定値を使います。パラメータの保存キーと型は維持します。旧Presetに範囲外の数値がある場合は読込時に登録範囲へ正規化します。

### UI-029 Gradient Ramp editorの表示形態

右サイドバーのGradient Rampにある`Open Gradient Ramp editor`ボタンでエディタを開きます。Tauri版ではK-GGのメインウィンドウとは別のネイティブウィンドウ（タイトル`Gradient Ramp - KAGARIBI Grad`、初期760×600、最小460×360、サイズ変更可）として開き、キャンバスを覆わずに編集できます。すでに開いている場合は新しく作らず、最小化を解除して前面へ出します。エディタウィンドウはメインウィンドウに従属し、メインウィンドウを閉じると一緒に閉じます。

エディタウィンドウには、タイトルバーのUndo／Redo、拡大したRampキャンバス、Mesh対応表示、Mirror、Repeat、カラーピッカーとストップ操作、パレットの保存・内蔵プリセット・ユーザーパレットを表示します。編集内容はメインウィンドウのGradient Ramp、キャンバス、キーフレームへ即時に反映され、メインウィンドウ側の変更やUndo／Redoもエディタへ反映されます。選択中のストップとGradientアンカーは両ウィンドウで共有します。Undo／Redo（ボタンとCtrl+Z／Ctrl+Y／Ctrl+Shift+Z）はメインウィンドウの履歴を操作します。

ブラウザー版、またはTauriでネイティブウィンドウを作成できなかった場合は、従来どおりワークスペース上にドラッグ・リサイズ可能なフローティングエディタを表示します。Preset形式と描画結果は変更しません。

### UI-026 Postprocess Voronoiの入力

PostprocessのVoronoiではCell Scale、Randomness、Distance Metric（Euclidean／Manhattan／Chebyshev／Minkowski）、Minkowski選択時のExponent、Feature（F1／F2／Edge）、Angle、Seedを編集できます。Distance MetricとFeatureの選択肢・既定値はNoiseのVoronoiと共通です。Gradient Scaleと旧Edge Widthの入力は表示せず、旧Presetに保存された値は読込互換のため保持します。

### UI-034 枠線と補助表示の使い方

枠線は、選択中・有効中の状態、キーボードフォーカス、入力中のフィールドなど、操作上の意味がある箇所だけに使います。ボタンはホバーで枠線を表示せず、背景や文字色の変化で反応を示します。フォーカスリングはキーボード操作（`:focus-visible`）のときだけ表示し、マウスでクリックした後には残しません。パネルの区切り線（`--color-panel-border`）は控えめな線とし、強調が必要な箇所はUI-036の役割で指定します。

右サイドバーのCanvas Sizeは、見出し、プリセットの選択欄、TweeqのInputSize（幅・高さの入力と縦横比固定ボタン）、入れ替えボタンだけで構成し、カードの枠、`Output`ラベル、選択中サイズの重複表示、カスタム寸法の見出しは表示しません。カスタムサイズの操作説明は見出しのツールチップで示します。入力中の値は欄内だけに表示し、Enter、フォーカス移動、ドラッグ終了で確定したときにキャンバスへ反映します。確定値は1〜15000pxの整数に丸めます。セクションの開閉見出しは矢印アイコンを枠なしで表示します。トップバーのGPU表示と設定ボタン、Previewに重ねるアイコンボタンは枠なしで表示し、設定ボタンはホバー切替の状態を色とツールチップで示します。Gradient Rampのホバー時に表示する位置ラベルも枠なしで表示します。

Gradient Rampのストップ操作の説明（クリックで追加など）はランプ上のツールチップで示し、常時表示しません。Gradient Typeの選択肢は選択中のものだけを枠で示します。Color Palette Generatorはカード枠なしで表示します。

Exportパネルは、入力欄と`Choose folder`を枠なしの面で表示します。保存先未選択時にダウンロードフォルダーへ保存する説明は`Choose folder`のツールチップで示します。静止画と動画の形式選択の上に`Format`見出しを重ねず、動画形式の説明は`Video`見出しのツールチップで示します。FFmpegの状態、After Effects接続の案内、デザインアプリ送信とSpout Outputの案内は枠なしで表示し、セクション間の区切り線だけを残します。Affinityの準備中の理由は無効ボタンのツールチップと支援技術向けの説明で示します。

## 互換性

Mode、Motion、Seed、Animationの保存キーを維持し、旧PresetのautoLoopは読み込み時に破棄します。登録済み数値パラメータの既定値と範囲は共通レジストリで正規化します。Postprocess Voronoiの旧Gradient ScaleとEdge WidthはPresetの保存形式に残りますが、描画では使用しません。

## 検証上の留意事項

標準のローカル開発ブラウザーで各コントロールの表示とDOM種別を確認済みです。実機GPUごとの描画結果や、未確認の任意Viewportにおける画素単位の差異は本仕様の保証範囲外です。

### UI-036 スタイルと配色の役割

設定の「スタイル」で、UIの見た目を篝火（赤）と墨（青）から選べます。既定は篝火です。選択は端末に保存し、次回の起動時は起動画面から適用し、開いている別ウィンドウにも反映します。どちらを選んでも、キャンバスの描画結果、書き出し、Gradient Rampの既定色、Presetの色は変わりません。

部品は色の値ではなく役割で指定します。篝火の値は`src/design-tokens.css`、墨の値は`src/ui-style-ink.css`を一次情報とします。主な役割は次のとおりです。

| 役割 | トークン | 篝火 | 墨 |
| --- | --- | --- | --- |
| 地 | `k-bg` / `k-surface` | `#141414` / `#0D0D0D` | `#0B0C0F` |
| 文字 | `k-text` | `#F0EAD9` | `#E6EEFF` |
| 見出し、レイヤー名 | `k-strong` | `#ECDBBE` | `#E6EEFF` |
| 補足の文字 | `k-label` | `#6075A4` | `#898E99` |
| 区切り線 / 部品の輪郭 | `k-border` / `k-control` | 生成りの18% / 40% | `#343434` / `#6E6E6E` |
| 入力中・フォーカスの枠 | `k-edge` | `#D11402` | `#E8E8E8` |
| 実行ボタンの面 | `k-accent-face` | `#D11402` | `#0125BA`と粒子 |
| 選択中の項目の面 | `k-accent-select` | `#D11402`の15% | `#0125BA`と粒子 |
| 小さな印、進捗 | `k-accent-line` | `#D11402` | `#285FF1` |
| 地に置く強調の文字 | `k-accent-text` | `#D11402` | `#4B81FF` |

墨の基本の青`#0125BA`は黒地に対して約1.8:1なので、文字、細い線、小さな印には使いません。墨の青い面には縁を付けず、右下へ行くほど密になる静止した粒子を重ねます。スライダーは値の面だけに、値の端へ集まる粒子を重ねます。墨の枠線は無彩色の単色とします。

スイッチ、アイコン、グラデーションの点をRiveで描くのは墨だけです（UI-038〜UI-040）。篝火ではON／OFFの文字が入ったスイッチとSVGのアイコンを表示し、Riveのランタイムとファイルを読み込みません。

### UI-037 文字だけの選択欄

色プレビューを持たないCustomSelectはTweeqのInputDropdownで表示し、欄を押すと開きます。ホバーでは開きません。候補の上をポインターや矢印キーで通過しても設定は変わらず、候補のクリックまたはEnterで確定したときだけ1回変更します。Escape、一覧の外のクリック、Tabでの移動では元の設定を保ちます。「ホバー操作」の設定は、トップバーのパネルと色プレビュー付きの選択欄に適用します。

### UI-038 Riveで描画するスイッチ

墨スタイルでは、スイッチの図形、色、動きは`src/assets/rive/kgg-ui-controls.riv`の`Switch`アートボードで描画します。編集元は公開せず、名前の契約と更新手順を`rive/ui-controls/README.md`に記載します。値、クリック、キーボード操作、`role="switch"`の状態はボタンが持ち、Riveへはオン／オフ、ホバー、押下、フォーカスを渡して表示だけを任せます。Riveの描画領域はボタンより広いですが、クリックには反応しません。

表示した直後は現在の値を動きなしで示し、値が変わったときだけ切り替えの動きを再生します。動きが終わると描画を止めます。動きを減らす設定では、切り替え後の状態へすぐに変わります。キーボードフォーカスは、Rive側の枠に加えてUI-036の`k-edge`の枠でも示します。ランタイムとファイルは同梱し、外部から読み込みません。読み込みが終わるまで、または読み込めない場合は、UI-036のスイッチを表示します。

### UI-039 動くアイコン

墨スタイルでは、ボタンのアイコン、EFFECT STACKのレイヤー、グラデーション形式、シャッフルのアイコンは、`src/assets/rive/kgg-ui-icons.riv`にある同じ名前のアートボードで描画します。アートボードがない場合、ファイルを読み込めない場合、ボタンの中にない場合はSVGを表示します。名前と値の契約は`rive/ui-icons/README.md`に記載します。

色はボタンの文字色に従います。ホバーと押下に反応し、クリックのたびに動きを1回再生します。レイヤーのアイコンはその行全体のホバーとクリックに反応します。選択中のグラデーション形式とオンのレイヤーは、選択状態としてRiveへ渡します。無効なボタンはホバーに反応しません。動きを減らす設定ではクリックの動きを再生せず、状態の変化もすぐに反映します。並べ替え用のつまみは動かしません。

### UI-040 Riveで描画するハンドル

墨スタイルでは、Linearの始点と終点は、`src/assets/rive/kgg-ui-handles.riv`の`Handle/anchor`アートボードで描画します。点の色はその位置のグラデーションの色に従い、ホバー、ドラッグ、選択を動きで示します。位置、つかめる範囲、スナップ、選択、キーフレームの操作はRiveの有無で変わりません。接続線とガイドはRiveでは描きません。

キャンバスを拡大しても輪郭は画面の解像度で描きます。動きが終わると描画を止め、動きを減らす設定では状態だけをすぐに切り替えます。アートボードを読み込めない場合と、Linear以外の形式では、従来の表示を使います。

### UI-027 オフラインのライセンス表示

ヘルプ内の「第三者ライセンス」からコンポーネント名・ライセンス名を検索し、同梱した本文・著作権通知とバージョン別ソースのリンクを閲覧できる。デスクトップ版ではオンラインURLを既定のブラウザーで開き、Web版ではブラウザー標準のリンク動作を使う。「オンラインドキュメント」は公開ドキュメントURLを開く。表示案内は日英に対応する。UIアニメーションはブラウザ標準機能を使用し、GSAPへ依存しない。動きを減らす設定では開閉アニメーションを省略する。

### UI-031 SANDBOX Shapes

SANDBOXのモジュール一覧で`Shapes`（`Beta`の補助表示付き）の行を開くと、モジュールのON／OFFと設定を表示します。設定は`Shape`（Source：円・星・文字のアウトライン・読み込んだSVG、SVGの読み込み・削除、Scale、Offset X／Y、Rotation）、`Edge`（Softness、Inner Shadow、Shadow Size、Shadow Offset、Light Angle）、`Fill`（Fill Source：フロー／リップル／ストライプ／K-GGの描画、Fill Amount、Fill Scale、Warp、Fill Cycles、Direction）、`Gradient`（Glow Radius、Glow Intensity、Contrast、Grain、背景を透明にする）、`Show / Hide Loop`（Mode：フェード＋発光／ワイプ／ネオン点滅／常に表示、Cycles、Transition、Hidden、Phase）に分けます。Fill SourceがK-GGの描画のときはFill Scale・Warp・Fill Cyclesを表示しません。着色は右サイドバーのGradient Rampで編集します。SVGを読み込むとSourceを読み込んだSVGへ切り替え、ファイル名を表示します。Sourceが読み込んだSVGで未読込のときは、星で描画中であることを警告色で示し、読み込みに失敗したときはエラーを表示します。モジュールがOFFのときはスライダーを無効にし、Source・Fill Source・Mode・SVGの読み込みは操作できます。Modeが常に表示のときはループ用のスライダーを無効にします。Resetは有効状態とSourceを保ったまま他の値を既定値へ戻します。

### UI-035 SANDBOX AE Effects

`AE Effects`（`Beta`の補助表示付き）の行を開くと、使用中のエフェクト、プラグインの検索と一覧、検索フォルダーを表示します。一覧から選ぶとエフェクトを末尾へ追加し、モジュールをONにします。使用中の各行にはON／OFF、上下への移動、削除があり、名前をクリックするとパラメーターを開きます。項目名はプラグインの表記のまま表示し、編集できない項目は件数を示します。未導入・失敗・停止は該当する行に表示し、失敗と停止には再試行を用意します。利用できない環境では、保存済みのエフェクトの一覧と、Windowsのデスクトップ版が必要である旨を表示します。プラグインの利用規約の確認、K-GGにプラグインが含まれないこと、Adobeとの無関係、商標についての注意書きは、環境によらずパネルの末尾に表示します。

### UI-031 Effect Stack Distort Chroma

Effect Stackの`Distort Chroma`レイヤーを選択すると、Postprocessのプロパティモジュールに設定を表示し、`Edit Layer`にも`Distort Chroma`を表示します。ON／OFFはEffect Stackで操作します。設定は`Lens`（Lens Source、画像の読み込み・削除、Lens Blur、Bump、Rotate）、`Distortion`（Amount X／Y、Edge）、`Spectrum`（Warp Red、Warp Blue、Steps、Color 1／2／3、White Balance）に分けます。Lens Sourceが`Image`で画像が未読込のときは、前段textureをLensにして描画中であることを警告色で示します。レイヤーがOFFのときはスライダーを無効にし、Lens Sourceと画像の選択は操作できます。Stepsの説明には、1画素あたりStepsの数だけテクスチャを読むことを含めます。

### UI-032 Gradientの構造入力と共通の構造（廃止）

2026-12-23に廃止しました。Gradient Rampに「構造入力」「構造の影響量」「共通の構造」は表示しません。Iceのパネルにも内部の構造の編集欄はありません。

### UI-033 Effect Stack Ice

Effect Stackの`Ice`レイヤーを選択すると、Postprocessのプロパティモジュールに設定を表示し、`Edit Layer`にも`Ice`を表示します。ON／OFFはEffect Stackで操作します。設定は「表面」「光学」「動き」に分けます。表面はノイズテクスチャーから作るバンプマップと粗さマップの設定で、Noise Scale、Bump、Raised Area、Bevel、Micro Grain、Roughness、Roughness Variationです。光学はMix、Refraction、IOR、Highlight、Backlight、Reflection、Absorption、Scattering、母材の色、散乱の色です。動きはSurface Cycles、Evolution、Flow、Flow Angle、Growth、Light Cycles、Light Phaseで、表面ノイズの動きと光の回転を分けて説明します。レイヤーがOFFのときは表面・光学・動きのスライダーを無効にし、OFFである旨を表示します。Image Gradient Sourceが有効なときは適用されない理由を表示します。連続値は既存のキーフレーム操作（`ice.*`）を持ち、Surface Cycles、Light Cyclesは持ちません。

### UI-030 Effect Stack Texture

Effect Stackの`Texture`レイヤーを選択すると、Postprocessのプロパティモジュールに設定を表示し、`Edit Layer`にも`Texture`を表示します。ON／OFFはEffect Stackで操作します。設定は`Material`（Source、Preset、画像の読み込み・削除、Fit）、`Surface`（Amount、Scale／Repeat、Grain Angle、Center X／Y、Relief）、`Reflection`（Roughness、Anisotropy、Metallic、Specular）、`Light`（Light Angle、Light Height、Light Sweep）、`Diffraction`（Diffraction、Spread）に分けます。Presetを選ぶと見た目の値を初期値へ置き換え、`spunMetal`と`cdGroove`ではGrain Angleの代わりにCenter X／Yを表示します。Sourceが`image`で画像が未読込のときは、選択中のプリセットで描画中であることを警告色で示します。レイヤーがOFFのときはスライダーを無効にし、Source・Preset・画像の選択は操作できます。SANDBOXのEdit Layerにはありません。


### グラデーションのキャンバス操作

色空間、補間、繰り返し、ミラーは右側のGradient Rampで編集する。Freeformの点を選択したときだけ左下に半透明の選択点パネルを表示し、見出しから開閉できる。ハンドルのドラッグ中はパネルを薄くし、ポインター操作を通す。選択点の数値は共通のTweeq入力を使用する。全方式の点はホバー時と選択時に少し拡大し、動きを減らす設定ではアニメーションを省略する。左ドラッグで矩形選択、Shift併用で追加選択できる。

### 右サイドバーの座標編集

Gradient Rampのミラーの下に、通常6方式ではアンカー、Meshでは頂点の折りたたみ欄を表示する。キャンバスと選択状態を共有し、1点選択時に位置をTweeqのInputPosition（ドラッグパッドとX・Yの数値欄）で編集できる。表示は左上を原点とし、右と下を正とする百分率（0.1%刻み）で、パッドを動かした向きに点が動く。保存値、キーフレーム、タイムラインの値は従来どおり左下原点のままとする。X・Yそれぞれにアニメーション方式とキーの操作を表示し、キーフレーム方式の軸を編集するとキーへ書き込む。Meshの頂点一覧は上の行から表示する。Bezierは選択アンカーに対応する制御点も表示する。方式を切り替えると点の選択を解除する。Freeformは左下の選択点パネルで同じ位置入力を使用する。複数選択時は選択点の相対配置を保って一緒に移動し、いずれかの点がキャンバス端に達した位置で止める。

### 色見本と複数点の操作

Gradient Ramp、Mesh、パレット生成の正方形の色見本は短押しで標準のカラーダイアログを開く。約500msの長押しまたはドラッグではTweeqの色調整を使い、離しても標準ダイアログを開かない。隣のHEX欄は先頭の # を省略できる6桁入力で、Enterまたはフォーカス移動で確定する。無効な値は元に戻す。数値編集は従来のTweeqを使う。

右側の座標欄ではShiftクリックで点を追加・解除できる。Meshの行・列選択は選択点の属する全行または全列に広げる。直線化は選択頂点側の制御点だけを各辺の3分の1の位置へ戻す。直接色では選択点にまとめて色を指定できる。

複数選択ではXまたはY方向に中央揃え、均等配置、位置反転を行える。中央揃えと反転は選択範囲の両端の中点を基準にする。均等配置は3点以上で両端を保ち座標順に並べる。MeshとBezierの制御点は対応する頂点の移動量に追従する。位置にキーのある点を含む場合は個別編集を使う。Freeformは左下のパネルで同じ配置操作を提供する。

複数選択の「回転・拡大縮小」は選択点の外接矩形の中心を基準とし、キャンバスの縦横比を考慮して時計回りの角度と倍率を一度に適用する。BezierとMeshの制御点、Freeformの半径と回転も追従する。範囲を超える変形は全体を適用せず、入力値を残す。Meshの「平滑化」は選択頂点を動かさず、各軸の両隣を結ぶ方向に接線を揃える。端では隣の頂点との辺に沿わせる。

キャンバスで2点以上選択すると、位置キーのない選択範囲には変形枠を表示する。白い四隅をドラッグすると中心基準で縦横比を保って拡縮し、外側の丸をドラッグすると回転する。Shiftで15度刻み、Escでドラッグ開始時の形状に戻る。枠内は既存のポイント・接線編集と範囲選択に使用する。
