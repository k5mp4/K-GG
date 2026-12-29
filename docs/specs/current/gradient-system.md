---
type: current
id: CURRENT-GRADIENT
title: Gradient System
status: current
owners: [maintainer]
created: 2026-07-27
updated: 2026-12-25
requirement_ids: [GRAD-001, GRAD-002, GRAD-003, GRAD-004, GRAD-005, GRAD-006, GRAD-007, GRAD-008, GRAD-009, GRAD-010, GRAD-011, GRAD-012, GRAD-013, GRAD-014, GRAD-015, GRAD-016, GRAD-017, GRAD-018, GRAD-019, GRAD-020, GRAD-021, GRAD-022, GRAD-023, GRAD-024, GRAD-025, GRAD-026, GRAD-027, GRAD-028, GRAD-029, GRAD-030, GRAD-031, GRAD-032, GRAD-033, GRAD-034, GRAD-035, GRAD-036, GRAD-037, GRAD-038, GRAD-039, GRAD-040, GRAD-041, GRAD-042]
related_adrs: [ADR-0001, ADR-0003, ADR-0010, ADR-0013, ADR-20261019-ice-material-field, ADR-20261223-retire-structure-input, ADR-20261224-gradient-color-field-pass]
related_changes: [CHANGE-001, CHANGE-010, CHANGE-024, CHANGE-025, CHANGE-030, CHANGE-031, CHANGE-032, CHANGE-037, CHANGE-039, CHANGE-040, CHANGE-045, CHANGE-048, CHANGE-049]
related_code: [src/lib/surfacePattern.ts, src/lib/surfacePatterns.ts, src/lib/contourField.ts, src/lib/flowLines.ts, src/lib/agate.ts, src/lib/strata.ts, src/lib/interference.ts, src/lib/folds.ts, src/lib/veil.ts, src/lib/scales.ts, src/lib/quasicrystal.ts, src/lib/misregistration.ts, src/lib/thinFilm.ts, src/lib/reactionDiffusion.ts, src/lib/reactionDiffusionRenderer.ts, src/components/SurfacePatternPanel.tsx, src/types/colorRegions.ts, src/lib/colorRegions.ts, src/lib/colorRegionsRenderer.ts, src/features/colorRegions/colorRegionsSourceStore.ts, src/components/ColorRegionsPanel.tsx, src/components/ColorRegionsOverlay.tsx, src/lib/meshSurface.ts, src/lib/boundaryCurve.ts, src/lib/colorFieldRenderer.ts, src/lib/colorSourceHandles.ts, src/components/ColorSourceHandles.tsx, src/components/HandleLabel.tsx, src/components/BoundaryCurveEditor.tsx, src/components/FreeformEditor.tsx, src/types/gradient.ts, src/components/FreeformRampTrack.tsx, src/types/materialField.ts, src/lib/materialField.ts, src/shaders/material-field.glsl, src/types/flowGradient.ts, src/types/imageGradient.ts, src/types/renderView.ts, src/types/coneView.ts, src/store/gradientStore.ts, src/lib/gradientRampUtils.ts, src/lib/flowGradientRenderer.ts, src/lib/flowSimulation.ts, src/lib/gradientPreview.ts, src/lib/meshGradientField.ts, src/lib/meshCanvasEditing.ts, src/components/MeshGradientEditor.tsx, src/lib/sceneEvaluation.ts, src/lib/webgl.ts, src/lib/webglCapability.ts, src/lib/webglShaderSources.ts, src/lib/clothGradientRenderer.ts, src/lib/coneView.ts, src/lib/coneSeam.ts, src/lib/processedCanvasClock.ts, src/lib/presetModel.ts, src/components/GradientRamp.tsx, src/components/CustomSelect.tsx, src/components/ColorPicker.tsx, src/components/ColorPaletteGenerator.tsx, src/components/GradientCanvas.tsx, src/components/SandboxPanel.tsx, src/components/FlowGradientPanel.tsx, src/components/ClothGradientPanel.tsx, src/components/ClothCanvas.tsx, src/components/ConeApexEditor.tsx, src/components/ConeViewPanel.tsx, src/components/ExportPanel.tsx, src/lib/videoExportFrames.ts, src/adapters/types.ts, src/lib/colorSpace.ts, src/lib/cubehelix.ts, src/lib/perceptualGradient.ts, src/lib/gradientGenerator.ts, src/i18n/uiLabels.ts, src/i18n/messages.ts]
related_tests: [src/lib/reactionDiffusion.test.ts, tests/e2e/reaction-diffusion.spec.ts, src/types/colorRegions.test.ts, src/lib/colorRegions.test.ts, src/store/gradientStore.colorRegions.test.ts, src/lib/meshSurface.test.ts, src/lib/boundaryCurve.test.ts, src/lib/colorSourceHandles.test.ts, tests/e2e/gradient-editing.spec.ts, src/types/gradient.test.ts, src/types/materialField.test.ts, src/lib/materialField.test.ts, src/lib/meshDeformation.test.ts, tests/e2e/ice.spec.ts, src/types/coneView.test.ts, src/lib/flowSimulation.test.ts, src/lib/flowGradientPreset.test.ts, src/lib/meshGradient.test.ts, src/lib/meshCanvasEditing.test.ts, src/lib/proportionalRampEdit.test.ts, src/lib/sceneEvaluation.glass.test.ts, src/lib/gradientPreview.test.ts, src/lib/gradientRampOffset.test.ts, src/lib/webglTextureUpdates.test.ts, src/lib/videoExportFrames.test.ts, src/lib/coneView.test.ts, src/lib/coneSeam.test.ts, src/lib/webglCapability.test.ts, src/lib/processedCanvasClock.test.ts, src/components/ConeApexEditor.test.tsx, src/components/CustomSelect.test.tsx, src/lib/cubehelix.test.ts, src/lib/perceptualGradient.test.ts, src/lib/gradientGenerator.test.ts, src/lib/effectPipeline.test.ts, src/components/PostprocessStackPanel.test.tsx]
---

# Gradient System

## 目的

Gradient Systemは、色と透明度のRamp、空間的な配置、画像由来の入力、Mesh Gradation、アニメーション可能な勾配状態を一つの編集対象として扱います。ここでいう「グラデーション」は、ランプだけでなく、ランプへ渡す座標・入力値も含みます。

## 現在の要件

### GRAD-001 対応するグラデーションとRamp

形式の選択肢はリニア、放射、メッシュ、フリーフォームです。放射の形状は放射、ひし形、角度から選べます。保存済みBezierの読み込みと描画には引き続き対応します。面に模様を描く流れの線や瑪瑙の縞などはグラデーション形式ではなく、Noiseの種類です（GRAD-032〜037）。各グラデーションは色ストップを持ち、必要に応じて透明度ストップを持ちます。色の補間方式、色空間、変数、繰り返し、ミラーはRampの設定として保存されます。

色ストップの位置は0〜1の範囲、色はHex値として扱います。編集後や外部データ読込後も、描画へ渡す前に安全な値へ正規化します。

### GRAD-002 アンカーとBezier

通常のグラデーションはUV空間のアンカーを使い、グラデーションの種類に応じて必要なアンカーを解釈します。Bezierは2つの制御点を持ち、アンカーと併せて曲線軸を定義します。利用者が選択したグラデーションの変更は、種類に対応する既定アンカーを適用します。

従来のMesh補間（`Smooth`がOFF）で辺ハンドルをドラッグするときは、各セルの面積の向きをサンプルし、折り返しの手前で移動量を制限する。読み込みやアニメーションで折り返した場合は、点の位置を保ち、直線に向けて曲率を緩める。直線でも格子が交差する場合は、保存座標とキーを維持し、描画用の格子だけを規則格子に近づけて折り返しを抑える。メッシュ外の未描画部分には周辺の色と論理座標を延長する。Diffuseの設定には依存しない。

キャンバス上のグラデーションの頂点、接線ハンドル、回転・拡縮の操作は、ドラッグ開始から終了までをUndo／Redoの1単位とする。途中で停止しても分割せず、続けて行ったドラッグは別々に戻せる。種類選択ではMeshを日本語で「メッシュ」、英語で「MESH」と表示する。

### GRAD-003 Image Gradient Source

Image Gradient Sourceを有効にすると、画像の `luminance`、`red`、`green`、`blue` のいずれかをRamp入力として使えます。画像チャンネル値とアンカー配色値の寄与は、0〜1のAnchor Influenceで混合します。元画像の読込状態や画像データ自体は設定スナップショットへ含めず、再起動後・別環境では再読込が必要です。

画像が利用できない場合は、保存された設定を破棄せず、通常のグラデーションへ安全にフォールバックします。画像のアルファとCover配置は、画像グラデーションの外部契約です。

### Freeform Gradient

4色はFreeformの「四隅に4点を再配置」に統合する。現在の点を左下・右下・左上・右上の順で置き換え、ランプの0、1/3、2/3、1を参照する。旧fourcolorは変換前の描画を維持し、変換時は既存の4座標を使う。変換後はFreeformの混色になる。

独立した色点を1〜12個配置する。初期状態は4点。左下原点のUV座標、短辺基準の半径、回転、4方向の長さと角度、強さ、柔らかさ、不透明度を保持する。各点の rampPosition（0〜1）で共有ランプの色と透明度を参照する。移動しても参照位置は維持し、ランプの透明度と点の不透明度を乗算する。Presetの gradient.freeform に参照位置がない旧形式は配列順に等間隔で割り当てる。点配列がなければ初期配置を使う。

余白のダブルクリックで追加、ドラッグで移動、Shiftで複数選択、Altドラッグで複製。未選択では点だけを表示する。1点を選ぶと、点線の円と4方向の腕を表示する。円に近づくと最寄りの位置に円弧が現れ、離れると消える。点線の円で半径、円弧で回転（Shiftで15°刻み）、円弧の両端で柔らかさ、腕の端点で方向と長さを調整する。腕の端点はAltで1本だけ、Shiftで4本まとめて動く。変更中は値をハンドルの横に表示する。どのハンドルも掴んだ位置からの差分で動き、掴んだだけでは値が変わらない。表示サイズと操作範囲は画面の倍率によらず一定とする。各方式で余白を左ドラッグすると矩形内の点と表示中の端点に対応する親点を選択する。Shift併用で選択を追加する。

Freeformの点を選択したときだけ、キャンバス左下に折りたたみ可能な選択点パネルを表示する。ランプの共通設定は右サイドバーで編集する。

Freeformの選択中は、Gradient Rampの直下（エディタを含む）に各点の参照位置を示すトラックを表示する。印はランプの同じ横位置に、その点が参照する色で並べ、近接する印は2段に分ける。印の選択はキャンバスの点の選択と共有し、Shiftで複数選択する。印のドラッグ、左右の矢印キー（0.1%、Shiftで1%）、選択時に表示する数値欄で位置を調整する。複数選択では間隔を保って動かし、いずれかの点がランプの端に達した位置で止める。トラックの余白をクリックすると、その参照位置を持つ点を追加する。「点を追加」はランプ上で最も広く空いた区間の中央を参照する。追加した点はキャンバス上で既存の点から最も離れた場所に置いて選択する。上限の12点では追加を無効にする。選択点はトラックの「削除」またはDeleteで削除でき、最後の1点は残す。

Freeformの各点はハンドル連動モード（armMode）を保存する。未指定時は自由。モードを選ぶと、選択点の腕をその場で規則に合わせる。読み込みだけでは形状を変えない。自由は1本だけ変更する。他の3方式は直交する4方向を保ち、均等は全長を統一、楕円は対向する長さを統一、非対称は各方向の長さを個別に保つ。4本の腕を一方向へ寄せた場合、腕のない反対側には等方的な円形の滲みを出さず、腕の向きに沿った広がりだけを反映する。

Freeformでは各点の混色（blend）を標準（smooth）、ガウス（gaussian）、シャープ（sharp）から選べる。既定と不明値は標準。ガウスは指数減衰、シャープは標準より急な距離減衰を使い、遠方での数値安定性のため微小な寄与を残す。

Freeformの選択点には移動（drift 0〜0.5）、脈動（pulse 0〜1）、形状変化（morph 0〜1）と周期数（cycles 1〜8の整数）を保存できる。各変化の既定は0、周期数は1。Animationが有効な間、時間リマップ後のループ時間で位置・半径・ハンドル長を評価し、始点と終点は元の形状に戻る。編集ガイドは基準位置を示す。

### Meshの全セル分割と局所分割

頂点を1つ選び、上または右の区間の中間に行・列を追加できる。上端・右端では下・左を対象とする。新しい交点を選択し、元の行のランプ位置は保持する。非等間隔の行位置は gradient.mesh.rowPositions に保存する。0から1までの単調増加配列で、行数と一致しない場合や不正値は等間隔に戻す。列分割では行位置を変更しない。局所分割もMeshトラックがある場合と対象軸が上限の場合は無効になる。


右側の頂点欄から各セルを縦横に二分する。元の曲面上の位置と接線を使い、ランプ位置を維持する。直接色の新しい点は隣接元色の平均を8ビットへ丸める。選択は元の頂点に追従する。分割後の行または列が8を超える場合やMeshのトラックがある場合は分割を無効にする。

### GRAD-004 Mesh Gradation

Mesh GradationはN×Mセル（縦横 (rows-1)×(columns-1)）のCoons Patchグリッドです。`gradient.mesh` に頂点格子 `points`（rows×columns、row-major）、セル間で共有される辺ごとの2つの三次Bezier制御点 `edgeHandles`、色モード `colorMode` を保持します。既存の単一2×2パッチ（`corners`/`handles`）データは後方互換として同一形状へ導出され、保存時も旧フィールドへ同期されます。

メッシュの色は2つのモードを持ちます。

- **ランプ対応（`colorMode:'ramp'`・既定）**: メッシュ全体が共有グラデーションランプで塗られます。各頂点の色はグリッドの縦位置 v（下辺=0→上辺=1）でランプをサンプルし、セル内部も頂点色の単純補間ではなく、同じ論理v座標でランプを連続サンプルして決まります。これにより、旧2×2の状態でもランプ途中のstopが実際のメッシュ色へ反映されます。グラデーションランプのカラーストップを編集すると、メッシュ全体の色が即時追従します。コーナーごとのランプ位置指定（旧 `colorPositions`）はありません。
- **直接色（`colorMode:'direct'`）**: 各頂点が直接Hex色 `pointColors` を持ちます。キャンバス上で選択済みの点をもう一度クリックするか、点をダブルクリックすると、その点の横にColorPickerが開き、個別に編集できます。directへ切り替えた瞬間は現在のランプ色（v軸）が各点へ初期化され、以後は点ごとのHexがランプと独立して使われます。1点の変更は他点に影響しません。

Meshの編集はキャンバス上で直接行います。

- **頂点**: 外側と内部の全頂点をドラッグして変形します。Shift+クリックで複数選択し、まとめて移動できます。Escで色編集を閉じ、もう一度Escで選択を解除します。
- **エッジの制御点**: 選択中の頂点に接するエッジだけ、白い丸の制御点と頂点から制御点への実線（接線）を表示します。制御点だけでなく実線のどこを掴んでもドラッグでき、掴んだ位置との相対関係を保ったまま制御点を動かして境界を曲げます。新規作成・Reset時は3行×3列・`colorMode:'ramp'`・`surface:'smooth'`で、未選択時は中央の頂点に接する辺の制御点を表示します。視認性を保つため、カラーストップのランプガイド（横方向の点線と色チップ）は表示せず、メッシュの格子線は従来より細く薄い線で表示します。
- **選択変形とショートカット**: 複数選択時のバウンディングボックスでは、四隅で拡大縮小、上部の丸ハンドルで回転、枠線のドラッグで位置移動ができます。また、1点以上のアンカー選択中は `G` で位置移動（`X` / `Y` で軸固定）、`R` で回転（単一選択時はアンカーの制御ハンドルの角度回転、`Shift` で15°刻み）、`S` で伸縮（単一選択時は制御ハンドルの伸縮）をモーダル操作できます（左クリック／Enterで確定、右クリック／Escで取消）。Meshの4本の制御ハンドルおよびFreeformの4本の腕ハンドルについても、ハンドル単体をクリック選択またはホバーした状態で `G`（移動）・`R`（回転）・`S`（伸縮）のモーダル操作ができます。
- **ツールバー**: キャンバス下部のフローティングツールバーで、行・列の点数（2〜8）、Straighten（全エッジを直線化）、Resetを操作します。色モード（Ramp / Direct）とSmoothの切替ボタンはUIに表示せず、新規作成・Reset時はRamp + Smoothに固定します（旧PresetのDirect色・従来Coons Patchの読み込み互換性は維持します）。点数の変更時は現在のCoons形状上で頂点を再サンプルします（directモードでは点色も再サンプル）。

右サイドバーのGradient Rampにはメッシュ行とRamp位置の対応表やMesh専用の設定欄を表示しません。directモードのときだけ、このRampがメッシュを塗らないことを1行で示します。

Meshの任意頂点の位置はキーフレーム対象です（`mesh.point.*.{x|y}`）。directモードでは頂点の色もキーフレーム対象です（`mesh.point.*.{r|g|b}`）。キャンバス上にはキーフレーム記録ボタンを表示しません。既存のトラックは再生・評価され、キーのある頂点をドラッグすると現在時刻のキーを更新します。旧 `mesh.corner.*` は2×2グリッドの該当コーナー頂点として評価します。座標は有限値へ正規化され、描画の数値計算を不安定にする極端な値は制限されます。

### GRAD-005 アニメーションとキーフレーム

アニメーション状態は、再生の有効化、ループ、速度、強度、継続時間、FPS、方向、イージング、機能別の影響範囲を持ちます。Rampの色・位置・透明度、通常アンカー、Bezier制御点（`bezierControl.*`）、Meshの全頂点位置は安定したプロパティIDを持つキーフレームで編集できます。

Bezierでは、制御点を個別にキーフレーム記録でき、アニメーション中も補間された位置で表示・編集されます。Meshの頂点の色は、ランプ対応モードではランプの色ストップが駆動し、直接色モードでは点色キーフレーム（`mesh.point.*.{r|g|b}`）が駆動します。

勾配固有の可変部分と、Noise・Diffuse・Slit・Stretch・Postprocessなど他領域の自動/キー制御は別のトラックとして扱います。機能が無効な場合、その機能に属するトラックは描画へ反映しません。

### GRAD-006 保存・読込と後方互換性

Gradientの状態はPresetの状態スナップショットに含まれます。古いデータで欠落している任意フィールドは既定値で補完し、未知・非有限・範囲外の値は正規化します。Meshがない旧Presetは従来のGradientとして読み込み、Meshの描画は有効にしません。`gradient.freeformEdges`と`gradient.mesh.surface`がないPresetは従来の計算で描画し、読み込みでこれらを追加しません。

既存の `gradientType` 識別値と、Rampの旧値を読み込める互換性は維持します。保存形式を変更する場合は、Gradient Systemの変更仕様と必要なADRを先に作成します。

### GRAD-007 描画経路の一貫性

通常プレビュー、静止画、連番、動画のシーン評価は共通の時間評価と描画経路を使用します。Presetサムネイルも保存時の正規化状態から1フレームを描画します。WebGLを利用できない場合の軽量プレビュー（2D Canvasフォールバック）は、互換性を保つためのフォールバックであり、同一の描画実装そのものではありません。フォールバック時はエフェクトスタック（Diffuse等）の効果は適用されず、グラデーション（Meshを含む）のベース表示のみとなり、キャンバス上部に「プレビュー／ベースのみ」バッジで明示されます。グラデーションのアンカー・制御線はフォールバック時も表示・編集できます。

Image Gradient Sourceでは、画像本体の形状・アルファを固定し、色場だけに対象の変形を適用する保護経路を使用します。対象外となる形状変形系レイヤーの扱いはEffect Stackの現行仕様とADR-0010に従います。

### GRAD-008 編集時の境界条件

Rampの位置・透明度・アンカー・Meshの座標は有限値と範囲を確認してから保存・描画します。ストップの編集はRampの範囲外へ移動させず、既存のストップIDを保つことでキーフレームとの対応を維持します。手動入力や破損したPresetが正規化できない場合は、アプリ全体を壊さず対象状態を既定値へ戻します。

### GRAD-009 Ramp候補の結果プレビュー

GradientRampのColor ModeとInterpの選択肢は、現在の色ストップと不透明度を候補へ適用した場合の色のつながりとして表示します。Color Mode候補は色相系ならNear、それ以外ならEaseを既定補間とし、Interp候補は現在のColor Modeを維持します。SHOW PREVIEWSが有効なときは通常のセレクトトリガーとホバー展開を表示せず、候補グリッドのボタンを直接選択面として使います。無効時は従来のホバー／クリック選択UIへ戻ります。プレビューは選択前の比較表示であり、候補を選択するまでRamp状態を変更しません。

### GRAD-010 Rampプレビューの常時表示

Color Mode／Interpの候補プレビューは、ボタンで常時表示へ切り替えられます。常時表示中は候補グリッド上のボタンから直接選択でき、空のセレクトトリガーやホバー展開は表示しません。無効時は従来のホバー／クリックで開く選択UIを維持し、常時表示状態はPresetへ保存しません。

### GRAD-011 Color Palette Generatorの対象

Color Palette GeneratorにはGradient Generatorだけを表示します。画像からの色抽出と、類似色・補色・トライアドなどの配色補助は提供しません。Gradient Rampにある既存パレットの保存・読み込みと、Image Overlay／Mask機能には影響しません。

### GRAD-012 Gradient Generatorのプレビューと操作位置

Base / Start Colorの次にGradient Previewと生成色ストップを表示し、その直後にAlgorithmを配置します。「Shuffle」と「Apply to Gradient」はAlgorithmの直後に固定表示し、Familyや可変設定の数によって位置が変わりません。

### GRAD-013 GradientRampの操作順序

GradientRampは、グラデーション形式／タイプの直後に色・不透明度ストップの編集ランプとストップ操作を表示し、その後にColor Mode／Interpと候補プレビュー、その他の設定を表示します。パレット欄では内蔵プリセット、ユーザーパレット、Color Palette Generatorの順に配置します。形式の見出し行にリセットと別ウィンドウで開く操作を置きます。ミラーとシャッフルの復元はストップ操作の行に置き、復元できる状態になるまでは復元ボタンを無効にします。放射の形状、Freeformの点トラックと点のランプ位置、補間のVariable欄、候補プレビューは高さと不透明度を滑らかに変えて表示・非表示を切り替えます。OSの動きを減らす設定では即時に切り替えます。候補プレビューを切り替えてもストップ操作の位置は変わりません。表示プレビューの状態は保存形式へ含めません。

### GRAD-014 生成ストップの編集

Generator上の各色ストップを選ぶとTweeqのColor Pickerで個別に編集できます。編集はGeneratorのGradient Previewへ即時反映し、「Apply to Gradient」を押すまで現在のGradient状態を変更しません。生成値へ戻す操作も用意します。生成条件を変えると手動色編集と選択状態をリセットし、新しい生成結果を表示します。

### GRAD-026 連続軌道にもとづくGradient Generator

Gradient Generatorは選択したBase / Start Colorから色相を取得し、既存の多色生成ロジックで連続した色軌道からGradient stopを生成します。Base Colorそのものを最初のstopへ固定せず、Hue、Color Intensity、Brightness、Contrastを各アルゴリズムの軌道へマッピングします。Hue Travel入力は表示しませんが、従来の既定値0.5を内部で維持し、元の色相移動を保ちます。既定stop数は5、適用可能なstop数は3〜10です。内部の軌道評価・知覚的再サンプリングはユーザー向けstop数と分離し、通常128サンプルを使います。

Algorithmは次の2方式を切り替えられます。

- **Cubehelix**: Dave GreenのCubehelix原式（start hue、signed rotations、hue amplitude、gamma、lightness start/end）を使います。Base ColorのHueをstart hueにし、従来のHue Travel既定値0.5からrotationを導出します。Color Intensityはhue amplitude、Brightnessはgammaとlightness range、Contrastはlightness rangeへ元の式で反映します。RGB値は有限値・sRGB範囲へ安全に収めます。原式の参照実装は[Dave GreenのFortran reference implementation](https://people.phy.cam.ac.uk/dag9/CUBEHELIX/cubhlx.f)です。
- **Perceptual**: OKLCH上でHue、Lightness、Chromaを1本の滑らかなtrajectoryとして評価します。Base ColorのHueを起点に、従来のHue Travel既定値180°を使って色相を移動します。Sweep、Soft、Pastel、Deep、AccentのfamilyごとにHue移動量、Lightness、Chromaの式を変え、各位置のsRGB最大Chromaを二分探索してから変換します。範囲外の色はRGBを単純clampせず、LightnessとHueを保ちながらChromaを下げます。OKLab距離の累積arc lengthによる再サンプリングは、元のparameterizationとblendしてAccentなどの局所的な変化を保持します。

FamilyとAccent位置／幅はアルゴリズム固有値へ安全範囲でremapします。ShuffleはランダムなHex色列を作らず、開始色と生成パラメータを変えます。Gradient Previewは生成stop列を既存の`buildGradientPreviewStyle`で表示し、Apply時は同じsRGB linear stop chain（repeat 1、mirror off）を`applicationCommands.setGradient()`へ渡すため、Generator previewとGradient Rampの表示条件を一致させます。Preset形式とGradient Rampの既存補間処理は変更しません。

### GRAD-015 Preview表示アダプター

Previewは2D Canvasを既定とし、Effect Stack内で有効なConeレイヤーは通常のstack passとしてCanvas出力へ投影されます。レイヤー順を変更するとConeの入力textureと後段への出力位置も変わります。旧データでCloth表示を使う場合は現在のMain Stack出力を入力します。Coneの有効状態と順序は`effectPipeline.effectStack`としてPresetへ保存します。Cone pass自体は既存メインWebGLコンテキストを使い、独立したThree.js表示面や保存対象のカメラを作成しません。

### GRAD-016 処理済みCanvasのClothマッピング

3D Clothは既存のGradient／Effect Stackで処理したCanvasをCanvasTextureとして読み込み、Three.jsクロスメッシュのUVへ直接マッピングします。3D表示時は2D入力キャンバスからCloth Baseを外し、クロス変形と表面ライティングを一度だけ適用します。Curl／Noise／Distortなどの2D結果はテクスチャとして布の波打ちに追従します。

### GRAD-017 2D互換とフォールバック

CanvasはCloth初期化中も描画を継続します。Cloth Rendererが利用できない場合は2D Canvasへ戻り、既存のアンカー、オーバーレイ、編集UIを利用できます。

### GRAD-018 Preview表示面の書き出し

ExportはPreviewと同じ`renderSceneAtTime`／render-plan経路でフレームを生成します。Coneレイヤーが有効な場合はその位置で処理済み前段textureをCone shader passへ入力し、その出力と後続レイヤーを含む最終WebGL CanvasをPNG／JPG／WebP、連番PNG ZIP、MOV／MP4／WebM／GIFへ渡します。Cloth表示モードは既存Cloth Renderer Canvasを使用します。Cone専用の別Canvasをキャプチャせず、PreviewとExportで別のCone合成処理を持ちません。

### GRAD-019 Cone面へのstack texture投影

Coneレイヤーは前段textureを画素レイと開口円錐面の交差から得たU/VへサンプルするGPU passで投影します。横方向は円周、V方向は円錐の頂点から開口部への元のCone UVを維持し、出力は元textureの色を保った不透明なCone表示です。MappingはnormalizedTimeでV offsetを進めるFlowと、V offsetを固定するDirect Projectionから選択できます。頂点はCanvas上の専用ハンドルをドラッグしてCanvasの外側まで移動でき、Apex X／Apex Yは正規化値-2..2（Canvasの幅・高さに対して最大50%外側）へ制限します。頂点ハンドルはシアン色の単一円形ボタンで、補助リング・十字線・内側マーカーを表示しません。開口部は四隅を覆う半径を維持するため、1:1、横長、縦長のCanvasに背景を露出しません。Coneは元のUnlit・不透明な表示契約を維持し、ライティング、スペキュラー、フレネルを追加しません。右サイドバーのGradient Rampは前段textureに反映され、その色場がConeへ渡ります。頂点ハンドルとグラデーションアンカーはCanvas上へ重ね、頂点はUIのリセット操作で中央へ戻せます。

### GRAD-020 Cone Texture Flow

ConeのTexture Flowは共通のnormalizedTimeと整数Flow Cycles（-30..30）から位相を決めます。正数は頂点から開口部へ、負数は逆方向、0は停止として扱い、Previewの再生・停止・シークと連番・動画出力で同じ位相を使用します。Direct ProjectionではV offsetを固定します。Texture RepeatとFlow Cyclesの円周方向・高さ方向の境界は、0..0.5のSeam Blend幅とSeam Modeで連続化します。Mirror Repeatは反復座標を鏡面化し、Edge Weldは継ぎ目両側の端色を一つの不透明な最終色へ溶接します。Gradient Reapplyは直前textureの対向端色からRGB差分を求め、raised-cosine重みで中心サンプルのRGBへ再適用し、alphaは中心サンプルを保持します。方式はこの3つから切り替えられ、既定値はMirror Repeatです。各方式はアニメーション中も反復境界の位置を固定し、硬い直線や円形の切れ目、半透明レイヤーの重なりを表示しません。Depthは2..30で編集できます。

### GRAD-021 Flow Gradient Ramp mapping

旧データのFlow Gradientは、3DエミッタからCurl場を固定ステップ積分し、透視投影後の速度方向付きDensityとTemporal Trailを0..1のスカラー値として既存Gradient Rampへ渡します。Flow専用の固定色は最終色にせず、Rampの色ストップ、透明度、補間設定をPreview、Thumbnail、静止画、連番、動画で共有します。深度は投影位置、splatサイズ、Density寄与へ反映され、Tileでは全画面基準の投影を切り出します。Flow OpacityはRamp適用後の最終合成強度、Particle Opacityは個々のsplatがDensityへ加える寄与、Particle Sizeは速度方向splatの長さ・幅を制御します。

### GRAD-022 Cone Color Reapply Seam

Coneの`Gradient Reapply`はCone passへ入力された直前のstack textureを色場として使います。U／V各軸の同じ位置にある対向端のRGB平均を目標色とし、継ぎ目からの距離に応じたraised-cosine重みで`center.rgb + (target.rgb - sideEdge.rgb) * weight`を0..1へクランプします。alphaは中心サンプルをそのまま保持し、端色のalphaやalpha差をシーム補正の重みへ使いません。四隅では軸補正後のRGBを4端色の平均へ`seamX * seamY`の重みで寄せ、両軸の重みが1のとき4端色の平均へ収束させます。既存のMirror Repeat／Edge Weldは別方式として保持し、同じshared seam shaderをPreviewとExportのWebGL stack passで使用します。

### GRAD-023 WebGL2能力不足時の3D viewフォールバック

WebGL2コンテキストを作成できないブラウザ／WebViewでは、メインのGradient CanvasとSANDBOXのCloth表示を既存2D fallbackへ委ね、編集を継続できます。Cone passはMain StackのWebGL2 shaderを必要とし、別のThree.jsコンテキストへ切り替えません。この状態は想定済みの能力不足として扱い、同一ページ内の再マウントでWebGL2コンテキスト作成を繰り返しません。WebGL2が利用可能な場合は、作成済みコンテキストを使うPreview／Export経路を維持し、context lost／restored時は能力状態を再評価します。

### GRAD-024 Meshグリッドの色モード

メッシュはデータ上「ランプ対応（`ramp`）」と「直接色（`direct`）」の2つの色モードを持ちますが、UIではランプ対応（`ramp`）に固定し、ツールバーの切替ボタンは表示しません。

- ランプ対応（既定・UI固定）: グリッド縦位置 v に沿って共有ランプを連続サンプルし、頂点とセル内部の色へ反映する。ランプ編集がメッシュ全体へ追従する。
- 直接色（旧Preset・MCP互換）: 各頂点が直接Hex色 `pointColors` を持つ。旧Presetの読み込みやMCP経由でdirectモードになった場合は、選択済みの点の再クリックまたはダブルクリックで開くColorPickerで個別編集でき、1点の変更は他点に影響しない。

### GRAD-025 Bezier制御点とMeshグリッドのMCP操作

kgg-control/MCPには、Bezier制御点の移動（`set_bezier_control`）、Meshグリッド寸法（`set_mesh_grid_size`）、グリッド点位置（`set_mesh_grid_point`）、色モード切替（`set_mesh_color_mode`）、グリッド点色（`set_mesh_grid_point_color`）の操作があります。UIの編集操作とMCPの操作は同じデータを同じ範囲・検証で変更します。

### GRAD-027 Ramp Color Offset

すべてのGradientTypeで、Rampの色を`gradient.rampOffset`（-1〜1、単位はランプ1周、既定0）だけずらせます。オフセットはRamp repeat適用後・Mirror適用前のランプ位置へ足して周回させるため、`0`と整数周は従来と同じ描画です。ずれはRamp textureの生成時に反映するので、linear／radial／fourcolor／diamond／angle／bezier、Meshのランプ対応モード、Image Gradient Source、Diffuse Ditherのパレット、静止画・連番・動画・サムネイル・2D fallback・ヒストグラムで同じ結果になります。Mirror offなら周回位置に色の継ぎ目が出ます。Meshの直接色モードはRampから独立しているため、オフセットの影響を受けません。

画面下部のAnimationパネルのRamp Offset（`animation.rampOffsetSpeed`、-8〜8の整数、既定0＝停止）で動かします。AnimationのOn/Offに従い、Offのときや0のときは動きません。1ループで`rampOffsetSpeed`周だけランプを進め、負の値で逆方向へ進みます。周回数は整数に丸め、Speedやイージングの値に関わらずループ終端がちょうど整数周になるため、常に継ぎ目なくループします（ランプ自体の両端色が違う場合は、色の継ぎ目が動いて見えるので、Mirrorか周期的なストップ配置を使います）。Color Offset専用のスライダーとキーフレームトラックはありません。`gradient.rampOffset`は動きの起点となる位相で、UIからは編集せず、既定は0です。Ramp編集UI（ストップバー、Meshのランプ位置表示）は編集対象のストップ配置を示すため、オフセットを反映しません。

### GRAD-028 共有Material Fieldによる配色入力（廃止）

2026-12-23に廃止しました。Gradient Rampの入力値は、GradientTypeの形状だけから決まります。旧Presetの`gradient.fieldInput`は読み込み時に無視し、次の保存で取り除くため、構造入力を使っていた旧Presetは通常のグラデーションとして描画されます。`materialField`はIceの内部の値として[ICE-001](./effect-stack)が引き継ぎます。

### GRAD-029 Freeformの境界カーブ

Freeformには色を分ける境界カーブを最大3本置ける。`gradient.freeformEdges`に三次Bezierの4点、始点と終点のぼかし幅、分離の強さ（0〜1）、端を延長するかを保存する。未指定なら従来のFreeformを描く。色点が色とおよその位置を決め、カーブが境目の位置と鋭さを決める。

カーブの両側にある色点は互いの側へ届きにくくなる。分離1では重みが最大1000分の1になる。カーブ上では両側の色が均等に混ざり、ぼかし幅の外側で完全に分かれる。ぼかし幅は短辺基準の0.004〜0.6で、始点から終点へ直線的に変わる。端の延長がONなら両端を接線方向へまっすぐ延ばして画面全体を分け、OFFなら端の周りで色が連続してつながる。自己交差や、色点がカーブを越える操作でも色は連続して変わる。

キャンバス下のツールバーで追加、分離、端の延長、削除を操作する。カーブ本体のドラッグで全体を、4つの点で形を、両端近くの短い棒でその端のぼかし幅を変える。端点は隣の制御点を伴って動き、Altで端点だけ、Shiftで縦横に限定して動く。境界カーブ自体のキーフレームはない。half floatの描画先がないGPUでは境界なしで描く。

### GRAD-030 MeshのSmooth補間

新規作成およびReset時のMeshは`gradient.mesh.surface`を`'smooth'`に固定し、ツールバーの`Smooth`切替ボタンは表示しません。旧Presetで`surface`が未指定の場合は読み込み時に追加せず、従来のCoons Patchで描画します。

Smoothではセルの継ぎ目で色の向きがつながる。頂点とハンドルの移動に制限はなく、折り返しても規則格子へ寄せない。面が重なった場所は色を平均してぼかし、外周が内側へ入って空いた場所は周囲の色を滑らかに延ばす。頂点を動かすとハンドルも一緒に動く。一直線にそろったハンドルは反対側も同じ角度で動き、Altで片側だけ、Shiftで長さもそろえる。角度を崩した頂点は、Shiftで再びそろえるまで片側ずつ動く。

描画は1024²の浮動小数テクスチャに行い、プレビューと出力で同じものを使う。half floatの描画先がないGPUと2D Canvas表示では、同じ手順を128²のCPU計算で行う。

### GRAD-031 画像・SVGの色域別グラデーション適用（Color Regions）

PNG／JPG／WebP／SVGを読み込み、元画像のOKLab知覚色空間における類似色域ごとに独立したK-GGグラデーション（最大16色域）を割り当てて合成できる。SVG読み込み時はスクリプト・イベント属性・外部参照を除去した上で本来の色とアルファを保持してラスタライズする。元画像本体はセッション専用ストアに保持し、PortableなPresetへは保存しない（PRESET-002）。

キャンバス上の対象画素をクリックすると、OKLab色差（`tolerance` 0.01〜0.60、`feather` 0〜0.50）および空間マスクぼかし（`smooth` 0〜40px）で類似する色域全体を選択し、未割り当ての色域であれば既定の合成モード`softLight`・不透明度100%で新規色域を作成して外接矩形（バウンディングボックス）へアンカーを自動フィットする。既存の割り当て済み色域をクリックした場合はその色域を選択し、右サイドバーのGradient Rampおよびキャンバス上のグラデーションハンドルと双方向同期する。Shift+クリックで類似色の追加（最大8色）、Alt+クリックで除外色の追加（最大4色）、横ドラッグで許容値のライブ調整、`contiguous`（連結領域のみ）の切替、自動抽出された主要色チップからの選択、ワンクリック調和配色、元画像とのBefore/After比較（ボタンまたは`B`キー長押し）を提供する。合成モードは`softLight`を既定とし、`normal`、`overlay`、`multiply`、`screen`、`hardLight`、`linearLight`、`color`、`darken`、`lighten`から色域ごとに選択できる。

各色域のグラデーションは既存のEffect Stack（Noise、Slit、Diffuse、Glass等）を通して評価した上で、WebGL2専用合成パス（`ColorRegionsRenderer`）により元の画像・SVGの鮮明な輪郭とマスクの内側だけへ合成する。これによりSVGの輪郭や元画像のディテールを崩さず、グラデーション側だけにエフェクトを適用できる。Preview・静止画／連番／動画Export・タイル出力で同一経路を共有し、画像未読込時やThumbnail生成時は通常のグラデーション描画へ安全にフォールバックする。

### 模様を描くNoise（GRAD-032〜042の共通事項）

流れの線、瑪瑙の縞、積層、反応拡散、干渉の帯、ひだ、光のヴェール、鱗と羽、準結晶、特色の版ずれ、薄膜の干渉色は、Noiseの種類（`noiseDistortion.type`）として選びます。画を動かす従来の種類と違い、選択中のグラデーションが各画素で参照するRampの位置を模様で置き換えます。色はグラデーションから取ります。特色の版ずれと薄膜の干渉色だけは、描いた色を加工します（GRAD-041、GRAD-042）。設定は`noiseDistortion`の種類名のフィールドに持ち、NoiseのAmount、Scale、Seed、Evolutionは使いません。動きは種類ごとの`cycles`だけで決まります。

- `linear`、`radial`、`diamond`、`angle`、`bezier`では、その形式のRamp位置を下地にします。`mesh`、`freeform`はRamp位置を1つに決められないため、模様で画を縦方向にずらします。どちらも`contrast`が0（積層を除く）のとき、元のグラデーションと同じ描画です。
- 模様はグラデーションへ直接描くため、Effect StackでNoiseを並べ替えても結果は変わりません。Noiseレイヤーの表示とSoloは、従来の種類と同じように模様にも効きます。
- Noiseは1つなので、模様と従来のNoise、または2種類の模様は同時に使えません。Color Regionsでは全色域が同じ模様を使い、色は色域ごとのグラデーションから取ります。
- 画像を入力にしたグラデーションとClothは、模様のRamp位置を使いません。

### GRAD-032 流れの線（Flow Lines）とShapes輪郭への追従

`flowLines`は、滑らかな流れの場の等値線をRampの明暗として描くNoiseの種類です。グラデーションのRamp位置を大きな色の流れとして使い、その上へ線を重ねます。設定は`noiseDistortion.flowLines`に持ち、`density`（線の密度）、`scale`（うねりの大きさ）、`contrast`（線の強さ。0では元のグラデーションと同じ描画）、`seed`、`cycles`（Animation 1ループの移動回数。整数で、負の値は逆向き）、`contourFollow`（輪郭に沿わせる強さ）、`contourReach`（沿わせる範囲。形状の短辺に対する割合）です。長さは出力の短辺の半分を単位とし、出力解像度によらず同じ模様になります。

場は画素位置とループ位相だけの関数で、前フレームの状態を持ちません。場が広がる所では線の本数を2倍ずつ増やして間隔をそろえ、画素より細かくなる線は平均の濃さへ弱めます。位相は線の本数を掛ける前の場へ加え、本数を偶数に保つため、位相0と1は同じ画になります。位相はLoop Timing適用後の時刻×`cycles`で、AnimationがOFFのときは0です。タイル書き出しはフル描画と一致します。Rampの繰り返し・Mirror・Offsetは模様にも掛かります。

Shapes（SHAPES-001）が有効で`contourFollow`が0より大きいとき、線は形状の輪郭の近くで輪郭と平行になり、`contourReach`の範囲で元の流れへなだらかに戻ります。形状のアルファから符号付き距離（長辺512px以下、`contourTexture`、R16F）をマスクごとに一度だけ求め、Shapesと同じ配置で参照します。この距離と重み（輪郭で最大、`contourReach`で0）はGRAD-033、GRAD-034、GRAD-036〜042と共有します。Shapesが無効のとき、または輪郭のないマスクでは追従しません。Shapesの既定の`ramp`は画を塗り直すため、線をそのまま見せるにはSHAPES-005の`original`を使います。設定欄の「この色のまま形に載せる」は、Shapesの有効化と`original`への変更を一度に行います。

WebGLを使えない間の2Dプレビューは模様を省き、元のグラデーションを描きます。

### GRAD-033 瑪瑙の縞（Agate）

`agate`は、滑らかな場の等高線に沿って、幅と色が不規則な層をRampの色で描くNoiseの種類です。設定は`noiseDistortion.agate`に持ち、`bands`（縞の密度）、`scale`（模様の大きさ）、`contrast`（縞の強さ。0では元のグラデーションと同じ描画）、`fine`（細い縞の強さ）、`warp`（揺らぎ）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。`cycles`は1回につき縞を12本ぶん動かします。縞の色は12本周期（細い縞は48本周期）のため、位相0と1は同じ画になります。画素より細かくなる縞は中間の色へ弱めます。

Shapesが有効で`contourFollow`が0より大きいとき、場は輪郭の近くで輪郭からの距離に変わり、縞が輪郭に沿って並びます。動きは輪郭から内側へ向かいます。`contourReach`より内側の画は変わりません。

### GRAD-034 積層（Strata）

`strata`は、グラデーションのRamp位置を高さとみなし、`layers`枚の段に切り分けて重ねるNoiseの種類です。Rampの始点側が最下段、終点側が最上段です。設定は`noiseDistortion.strata`に持ち、`layers`（2〜24）、`scale`と`relief`（段の境界を動かす起伏の大きさと強さ。`relief`が0では等間隔のまっすぐな段）、`blend`（0では1段1色、1では段をまたいで連続した色）、`shadow`と`shadowLength`（上の段が下の段へ落とす影の濃さと長さ）、`lightAngle`（光の来る向き。0度が右、90度が上）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。

影はRampから取った色を暗くするだけで、明るくはしません。Diffuseの粒子は模様のない画と同じように掛かります。Shapesが有効で`contourFollow`が0より大きいとき、段は輪郭に沿って入れ子になり、輪郭では下から2段目まで下がります。最下段はShapesの背景と同じ色なので、輪郭を最下段にすると形が小さく見えるためです。影は`shadowLength`の範囲を参照するため、`contourReach`のすぐ内側にも輪郭の影響した段の影が届くことがあります。

GRAD-032〜034、GRAD-036〜042は同じ仕組みを使い、画素位置とループ位相だけで決まるため、タイル書き出しとフル描画、ループの両端が一致します。

### GRAD-035 反応拡散（Reaction-Diffusion）

`reactionDiffusion`は、2つの物質の反応と拡散（Gray-Scottモデル）を計算し、育った模様をRampの位置として描くNoiseの種類です。設定は`noiseDistortion.reactionDiffusion`に持ち、`pattern`（`maze`迷路、`coral`珊瑚、`spots`斑点、`holes`穴）、`cells`（細かさ。短辺に並ぶ模様の数の目安）、`contrast`（模様の強さ。0では元のグラデーションと同じ描画）、`growth`（育ち具合。0で模様なし、1で仕上がり）、`seed`、`cycles`（Animation 1ループで縮んで育ち直す回数。0以上の整数）、`contourFollow`（輪郭に沿わせる深さ）です。

計算は出力解像度によらない格子（模様1つにつき14セル、長辺は最大1536セルで、超える場合は模様が大きくなる）で、`seed`から決まる初期状態から毎回同じ手順で行います。育つ過程を24〜48枚のスナップショットに残し、時刻に応じた2枚を混ぜて表示するため、シークやループで計算をやり直しません。位相0と1はどちらも仕上がった状態（`growth`の値）で、間で縮んで育ち直します。

Shapesが有効で`contourFollow`が0より大きいとき、格子は形状の箱に固定され、模様は形状の中だけに、輪郭から内側へ育ちます。`contourFollow`は輪郭だけから育つ深さで、形状の短辺の半分に対する割合です。それより内側には独立した種も置きます。`cells`は形状の短辺に対する数になります。形状の移動・拡大・回転では計算をやり直さず、模様は形状と一緒に動きます。`contourFollow`が0のとき、Shapesが無効のとき、輪郭のないマスクでは、格子はキャンバス全体です。模様より細い部分には模様が育たないことがあります。

プレビューでは計算を複数フレームに分け、育つ様子を表示します。静止画の書き出しは仕上がりまで進めてから読み取り、動画・連番・タイル書き出しとThumbnailは仕上がった結果だけを使います。色、`contrast`、`growth`、`cycles`の変更では計算をやり直しません。浮動小数点の描画先（`EXT_color_buffer_float`）がない環境では、模様のないグラデーションを描きます。

### GRAD-036 干渉の帯（Interference）

`interference`は、中心の異なる2組の細い同心円を重ね、そのずれが生む大きな帯をRampの色で描くNoiseの種類です。設定は`noiseDistortion.interference`に持ち、`lines`（細い線の密度）、`bands`（帯の数）、`contrast`（模様の強さ。0では元のグラデーションと同じ描画）、`fine`（帯の中の細い線の強さ）、`warp`（帯の揺らぎ）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。`cycles`は1回につき一方の円を線1本ぶん、帯を1本ぶん動かします。2組の線が打ち消し合う帯はRampの始点側、強め合う帯は終点側の色になります。画素より細かくなる線と帯は中間の濃さへ弱めます。

Shapesが有効で`contourFollow`が0より大きいとき、2組のずれは輪郭の近くで輪郭からの距離に変わり、帯が輪郭に沿って並びます。`contourReach`より内側の画は変わりません。

### GRAD-037 ひだ（Folds）

`folds`は、波長が同じで向きの異なる20の波を足し合わせ、枝分かれする柔らかい起伏をRampの色で描くNoiseの種類です。設定は`noiseDistortion.folds`に持ち、`density`（ひだの密度）、`scale`（ひだの向きを変える大きな流れの大きさ）、`contrast`（ひだの強さ。0では元のグラデーションと同じ描画）、`spread`（ひだが覆う広さ）、`shading`（斜面の陰影の強さ）、`lightAngle`（光の来る向き。0度が右、90度が上）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。陰影は黒や白を混ぜず、Rampの位置をずらして表します。Rampの終点側ほどひだが広がり、明るい側の色になります。

Shapesが有効で`contourFollow`が0より大きいとき、輪郭の近くのひだは同じ幅のまま輪郭と平行になります。輪郭では`spread`によらずひだを出し、背景と同じ色に沈んで形が小さく見えることを防ぎます。`contourReach`より内側の画は変わりません。

### GRAD-038 光のヴェール（Light Veil）

`veil`は、折り重なった薄い膜を光に透かした様子を描くNoiseの種類です。膜が重なる所ほどRampの終点側の色になります。設定は`noiseDistortion.veil`に持ち、`scale`（ひだの大きさ）、`contrast`（ヴェールの強さ。0では元のグラデーションと同じ描画）、`fold`（膜の重なり）、`softness`（膜の縁の柔らかさ）、`angle`（ひだが走る向き。90度が縦）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。Shapesの輪郭の近くではひだが輪郭に沿って走ります。`contourReach`より内側の画は変わりません。

### GRAD-039 鱗と羽（Scales）

`scales`は、重なり合う鱗を1枚ずつグラデーションで塗るNoiseの種類です。1枚の色は、その中心にある下地のRamp位置から取ります。設定は`noiseDistortion.scales`に持ち、`scale`（鱗の大きさ）、`contrast`（模様の強さ。0では元のグラデーションと同じ描画）、`ribs`（羽のような細い筋）、`shadow`（下の鱗へ落とす影。色を暗くするだけで明るくはしません）、`sway`（列のうねり）、`variation`（1枚ごとの色のばらつき）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。Shapesの輪郭の近くでは、色が輪郭から内側へ変わります。`contourReach`より内側の画は変わりません。

### GRAD-040 準結晶（Quasicrystal）

`quasicrystal`は、等しい角度で並べた波を足し合わせ、対称でありながら繰り返さない模様を描くNoiseの種類です。設定は`noiseDistortion.quasicrystal`に持ち、`symmetry`（波の向きの数。4〜12の整数）、`scale`（模様の大きさ）、`contrast`（模様の強さ。0では元のグラデーションと同じ描画）、`bands`（輪の数）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。Shapesの輪郭の近くでは輪が輪郭に沿って並びます。`contourReach`より内側の画は変わりません。

### GRAD-041 特色の版ずれ（Misregistration）

`misregistration`は、画を3色の網点の版に分け、少しずつずらして紙へ刷った様子にするNoiseの種類です。インクはRampの25%、50%、75%の位置の色で、暗い所、中間、明るい所をそれぞれ受け持ちます。設定は`noiseDistortion.misregistration`に持ち、`dots`（網点の密度）、`contrast`（印刷の強さ。0では元の画と同じ描画）、`shift`（版のずれ）、`unevenness`（版ごとのインクのむら）、`paper`（紙の色。0で白、1で生成り）、`grain`（紙のざらつき）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。`cycles`はむらを動かし、網点は動きません。Shapesの輪郭の近くでは暗い版が濃くなります。画素より細かくなる網点は平らな濃さへ変わります。

### GRAD-042 薄膜の干渉色（Thin Film）

`thinFilm`は、画の上に油膜やシャボン玉のような薄い膜を重ねるNoiseの種類です。膜の厚みから3つの波長域の干渉を求め、虹色と光沢として加えます。設定は`noiseDistortion.thinFilm`に持ち、`scale`（膜の波の大きさ）、`contrast`（膜の強さ。0では元の画と同じ描画）、`thickness`と`range`（膜の厚みと厚みの差。nm）、`iridescence`（虹色の量）、`gloss`（光沢）と、GRAD-032と同じ意味の`seed`、`cycles`、`contourFollow`、`contourReach`です。Shapesの輪郭の近くでは膜が厚くなります。

GRAD-041とGRAD-042は、Rampの位置ではなく描いた後の色を加工します。GRAD-041の紙の色とGRAD-042の虹色はRampにない色を含みます。Mesh、Freeform、画像でも画の位置を動かさず、アルファは変えません。DiffuseのDitherを使うときは、Ditherの後の色を加工します。HalftoneとASCIIを使うとき、画像をそのまま描くときは、先に加工します。

### 模様の描画準備

GRAD-032〜042の模様は、種類ごとの専用Generatorで描きます（PERF-010）。準備が終わるまでPreviewは模様のないグラデーションを表示し、終わりしだい模様に切り替えます。静止画の保存、書き出し、Thumbnailは準備の完了を待ちます。

## 他領域との関係

- Preset Systemは、Gradientの設定、キーフレーム、関連するエフェクト設定を状態スナップショットとして保存します。
- Effect Stackは、Gradientを生成した後の色場・画像場を処理します。Image Gradient Sourceの保護動作は両仕様にまたがります。
- Animationは、Gradientの一部プロパティと各エフェクトの時間評価を共通の時刻で評価します。

## 変更履歴

- 2026-12-25: 光のヴェール（GRAD-038）、鱗と羽（GRAD-039）、準結晶（GRAD-040）、特色の版ずれ（GRAD-041）、薄膜の干渉色（GRAD-042）をNoiseの種類として追加。
- 2026-12-25: 面に模様を描く6種類（GRAD-032〜037）を、グラデーション形式からNoiseの種類へ移動。すべてのグラデーション形式と組み合わせられるように変更。
- 2026-12-25: 流れの線（GRAD-032）を追加。
- 2026-12-25: 瑪瑙の縞（GRAD-033）と積層（GRAD-034）を追加し、Shapes輪郭の距離を3形式で共有。
- 2026-12-25: 反応拡散（GRAD-035）を追加。
- 2026-12-25: 干渉の帯（GRAD-036）とひだ（GRAD-037）を追加し、模様を形式ごとの専用Generatorに分離。
- 2026-12-23: 構造入力（GRAD-028）を廃止。
- 2026-10-19: 共有Material Fieldの厚み・亀裂をRamp入力に使うGRAD-028を現行仕様化。
- 2026-10-20: 同じ場を使うIceレイヤーをEffect StackのICE-001〜003として現行仕様化。
- 2026-09-30: 全GradientTypeで使えるRamp Color Offset（Animationパネルのオフセット速度）をGRAD-027として現行仕様化。
- 2026-09-21: Color Palette GeneratorをGradient Generatorだけに整理し、基準色の色相を起点にする多色生成、Algorithm直前のプレビュー、個別ストップ編集を現行仕様化。

この現行仕様の初期整理に参照したLegacy Change Specificationは次のとおりです。

- 2026-12-25: Freeformの境界カーブ（GRAD-029）とMeshのSmooth補間（GRAD-030）を追加し、色点のハンドルを段階表示に変更。
- 2026-09-18: Color Palette GeneratorへCubehelix／Perceptual Gradient Generatorを追加し、GRAD-026として連続軌道・gamut mapping・適用条件を現行仕様化。

- [SPEC-009 Image Gradient Source](../SPEC-009-image-gradient-source)
- [SPEC-019 Gradient Rampストップ編集](../SPEC-019-proportional-gradient-stop-editing)
- [SPEC-030 Image Gradient保護描画](../SPEC-030-image-gradient-protected-rendering)
- [SPEC-040 Mesh Gradation](../SPEC-040-mesh-gradation)
- [SPEC-031〜033 アニメーション関連](../index#legacy-change-specifications)

Legacy SPECは変更理由と当時の受け入れ条件の履歴であり、現在の要件を読むための必須資料ではありません。SPEC-008は未承認のため、この現行仕様の根拠に含めていません。

## 未確認・今後の現行仕様化

本書はコードと自動テストで確認できる現在の契約を中心に整理しています。実機GPUごとの描画品質、全GradientTypeのPreview/Exportの画素一致、巨大画像の性能保証はこの移行では再計測していません。変更時は手動確認結果を変更仕様のvalidationへ記録してください。
