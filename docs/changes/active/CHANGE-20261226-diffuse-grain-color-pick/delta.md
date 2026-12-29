# Delta

## ADDED Requirements

### EFFECT-034 Diffuseの粒の分布と強弱

Block／Smoothは`diffuse.grainPattern`（`classic`既定／`blueNoise`／`shards`）を持つ。`blueNoise`は正規分布のブルーノイズで変位を決め、`classic`と広がりを揃える。`shards`はボロノイの片ごとに同じ変位を与え、細かい粒を少し重ねる。片の大きさは`grain`に比例する。

適用方式が`noiseLinked`のとき、`diffuse.linkContrast`（-1〜1、既定0）でNoiseの伸縮による散布幅の差を変える。負の値は差を減らし、正の値は差を広げる。0は従来と同じ描画になる。

### EFFECT-035 Diffuseの色の選び方

Block／Smoothは`diffuse.colorPick`（`single`既定）を持つ。値がない、または未知の値の場合は`single`として扱い、従来と同じ描画になる。Legacy pipeline、画像グラデーションの保護経路では`single`として扱う。

- `similar`: 5か所の散布先から、散布前の色に最も近い1色を選ぶ。
- `average`: 近い順に広がる4か所の散布先を、アルファを考慮して平均する。
- `beforeColor`: 座標を動かさず、配色の位置を粒と緩いうねりで揺らす。スタック位置と適用方式にかかわらず、配色を決める時点で評価する。
- `misregister`: 赤・緑・青を別々の粒で散らし、版ごとに決まった向きへずらす。ずれ幅は散布幅に比例する。

`beforeColor`は、Mesh、Freeform、画像など配色の位置を持たない入力と、Noiseを配色の計算に含められない場合に、同じ揺れで座標を動かす。

### EFFECT-036 Diffuseの比較表示

プレビューで、分割線の左に`noiseLinked`・`classic`・`single`・`linkContrast` 0の描画、右に現在の設定の描画を同じ時刻で表示する。Presetと書き出しには反映しない。DatamoshまたはFlow Gradientが有効なときは比較画像を描画しない。

## MODIFIED Requirements

なし

## REMOVED Requirements

なし
