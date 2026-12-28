# Delta

## ADDED Requirements

### EFFECT-037 Glassの動く表面

Glassは、OrganicとRippleに加えて、Animationループに合わせて形が変わる次の7種の表面を`glassSurfaceType`で選択できます。OrganicとRippleの描画、既定値、専用programはこれらの追加で変わりません。

- `flow`: 起伏がその場で生まれて消える高さ場です。各オクターブが次に細かいオクターブを押し流します。
- `melt`: 縦に長い起伏が下へ流れ落ちます。細かいオクターブほど速く落ちます。
- `slab`: 表と裏が独立して波打つ厚い板です。表面で屈折した光が板の中を進み、裏面でもう一度屈折します。Thickness（`0..1`、既定値`0.5`）で板の厚みを決めます。全反射に近づく角度では、裏面で反射した像を滑らかに混ぜます。
- `fluted`: 半円柱の縦溝が並ぶガラスです。溝はループ1周につき2本分、常に横へ進みます。Motionは溝の幅の伸縮だけを変えます。Roughnessは溝に沿う方向のにじみになります。
- `liquid`: 6つの液滴が閉じた軌道を回り、近づくとくびれを作って融合します。縁に薄膜干渉の色が付き、Iridescence（`0..1`、既定値`0.5`）で強さを変えます。0では色が付きません。
- `sheets`: 縁の曲がった板が少しずつ重なって並びます。板はループ1周につき1枚分、常に横へ進みます。縁で屈折が強まり、手前の板が奥の板へ影を落とします。Scaleで板の間隔、Warpで縁の曲がり、Thicknessで屈折する縁の幅を決めます。Motionは縁の揺れだけを変えます。
- `cellophane`: 三角形の平らな面が折り目でつながる、しわの寄った薄い膜です。頂点が閉じた軌道で上下し、面の傾きと折り目の光が変わります。画素の色は周囲の面を距離で重み付けして混ぜるため、折り目や頂点で値が飛びません。Warpで折り目の深さを決めます。傾いた面と折り目に偏光の色が付き、Iridescenceで強さを変えます。0では色が付きません。Warpが0では膜が平らになり、ほぼ素通しになります。

Cycles（`1..8`の整数、既定値`1`）は、Animationループ1周の間に表面の動きを繰り返す回数です。時間に依存する項はすべてループの整数倍の周期を持つため、どの設定でも最後のフレームが最初のフレームへ連続してつながります。Light Motion（`0..1`、既定値`0.6`）はハイライトの光源を閉じた軌道で動かします。Caustics（`0..1`、既定値`0.5`）は起伏による集光の明暗を加え、`fluted`、`sheets`、`cellophane`では使いません。

`melt`、`fluted`、`sheets`は常に時間で変化します。`flow`、`slab`、`liquid`、`cellophane`は、Motionが0で、かつLight MotionまたはHighlightが0の場合に静止します。

7種の表面では、傾きの大きさに応じてサンプル位置のずれも大きくなります。ずれの上限はRefractionの2.5倍、Chromatic Aberrationの1.5倍、Roughnessの2倍（`fluted`は6倍）の合計で、タイル出力はこの距離を余白として確保します。Transmission Tintはガラスの厚い場所や板の重なる場所ほど濃くなり、白では何も吸収しません。Noise Distortion Influenceは使いません。MixまたはGlassレイヤーが無効の場合だけ描画を省略します。Refraction、Chromatic Aberration、Roughness、Highlightがすべて0でも、陰影や集光が残ります。

描画には表面ごとの専用programを使います。専用programが使えない場合の一般postprocess programも同じ高さ場と光学計算を使い、同じ画像を返します。

## MODIFIED Requirements

- EFFECT-008: 動く表面は、その表面の専用programで描画する。
- EFFECT-031: Surface Typeの選択肢に動く表面を加え、Noise Distortion Influenceの対象をOrganicとRippleに限る。
- UI-028: 9種の表面を選択でき、表面が使う項目だけを表示する。
- PRESET-009: 動く表面の5項目を保存し、旧Presetには既定値を補完する。
- EXPORT-005: タイルの余白に動く表面のずれを含める。
- PERF-010: 動く表面のShaderを表面ごとに分け、`glassv2`へ含めない。

## REMOVED Requirements

なし
