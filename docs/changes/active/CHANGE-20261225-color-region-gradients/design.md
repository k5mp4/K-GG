# Design: Color Regions（画像・SVGの色域別グラデーション適用）

## アーキテクチャ方針

### 1. データモデルと編集同期（`DocumentState.colorRegions`）

- `colorRegions: ColorRegionsConfig` を `DocumentState` に追加し、Undo / Redo・Preset 保存・正規化の対象とする。
- 各 `ColorRegion` は以下を保持する:
  - 色域条件: `seedColors`（最大8色）、`excludedColors`（最大4色）、`tolerance`（0.01〜0.60）、`feather`（0〜0.25）、`contiguous`、`seedPoint`
  - 合成設定: `blendMode`（既定 `softLight`）、`opacity`（0〜1）、`enabled`
  - グラデーション本体: `gradient: GradientConfig`（既存の K-GG グラデーション型をそのまま流用）
- **アクティブ色域との双方向同期**:
  - `colorRegions.enabled && colorRegions.activeRegionId` が有効な間、既存の `setGradient` / `setBezierControl` / `setMesh*` 等のアクションは `state.gradient` と同時に `activeRegion.gradient` を更新する。
  - `selectColorRegion(id)` は `activeRegionId` を切り替えつつ対象色域の `gradient` を `state.gradient` へ反映する。
  - これにより既存の `GradientRamp`、`GradientAnchorEditor`、`FreeformEditor`、`MeshGradientEditor`、`GradientTransformBox` をそのまま色域専用エディターとして再利用できる。

### 2. セッション専用ソース管理（`colorRegionsSourceStore`）

- `PRESET-002` に従い、読み込んだ画像・SVG の `HTMLCanvasElement` と高速解析用バッファ（最大 512px 縮小 RGBA + OKLab キャッシュ）はセッション専用ストア `useColorRegionsSourceStore` で保持し、Preset・履歴には含めない。
- SVG 読み込み時は `DOMParser` で `<script>`、`on*` 属性、外部参照（`http:`/`https:`/`data:` 等の外部画像・`<use>`）を除去してからラスタライズする。

### 3. WebGL2 合成パイプライン（`ColorRegionsRenderer`）

- Effect Stack の効果（Diffuse / Noise / Slit / Glass 等）が元画像や SVG の輪郭を崩さず、上から合成するグラデーション部分だけに適用されるよう、**Effect Stack の後段合成パス**として構成する（`renderFrame.ts` にて制御）。
  1. **Base Pass（`beginColorRegionsPass`）**: 読み込み画像・SVG を `fitMode`（`contain` / `cover` / `fill`、既定 `contain`）およびタイル座標に合わせて鮮明なまま `fittedSourceFbo` へ描画する。
  2. **Region Pass（有効な色域ごと）**:
     - 各色域の `region.gradient` を入力として既存の K-GG 描画パイプライン（`render()`：Gradient + Effect Stack 全体）を実行する。
     - `compositeColorRegionPass` がバックバッファからエフェクト処理済みグラデーションを `copyTexSubImage2D` で取り込み、鮮明な元画像から計算した OKLab ソフトマスク（`contiguous: true` の場合はキャッシュ済み R8 フラッドフィルマスク）と `blendMode`・`opacity` でピンポン FBO へ合成する。
  3. **Present Pass（`presentColorRegionsPass`）**:
     - 全有効色域の合成結果をデフォルトフレームバッファへ転送する。元画像比較（`compareOriginal`）ON 時や有効色域が 0 件のときは Region Pass を省き、鮮明な元画像をそのまま出力する。
     - 画像未読込時や Preset Thumbnail 生成時は `colorRegionsSource === null` となり、通常のグラデーション描画へ安全にフォールバックする。

### 4. インタラクション設計

- `ColorRegionsOverlay` を `CanvasWorkspace` 内で `GradientAnchorEditor` の直下に配置する。
  - ホバー時は縮小解析バッファから即時に類似色域のハイライトを描画する（Export には一切混入しない）。
  - クリックで既存色域の選択または新規色域の作成＋外接矩形へのアンカー自動フィットを行う。
  - `Shift+クリック` で選択中色域へ類似色を追加、`Alt+クリック` で除外色を追加、クリック後の横ドラッグで `tolerance` をライブ調整できる。
  - 既存のグラデーションハンドル操作は上層の `GradientAnchorEditor` が受け取るため、モード切替なしで色域選択とアンカー操作をシームレスに往復できる。
