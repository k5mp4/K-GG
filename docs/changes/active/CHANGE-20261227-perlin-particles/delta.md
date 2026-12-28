# Delta

## ADDED Requirements

### Perlin Particles 3D

V2のSANDBOXに独立した操作欄を追加する。既存Particles段にperlin3dを保存し、球殻の透視投影と速度・寿命によるランプ着色をプレビューと書き出しで共有する。旧エミッターの描画は維持する。

#### Scenario: 速度から寿命へ切り替える

- GIVEN 青紫からピンクのランプと膨張初期の粒子
- WHEN 寿命の比率を0から1にする
- THEN 高速な外縁のピンクから、誕生直後の青紫に移る

#### Scenario: 連続した粒子の重なり

- GIVEN 初回の粒子数48万、サイズ2.6
- WHEN タイムラインをループ再生する
- THEN 周期境界と半周期で粒子が消えず、境界をまたぐ画素差は通常のフレーム間と同程度になる

#### Scenario: 常時表示モードで消滅せずにループする

- GIVEN モードを常時表示（`persistent`）に切り替えた Perlin Particles 3D
- WHEN タイムラインを1周期再生する
- THEN 粒子群が消滅・再生成せずに3D Perlinノイズに沿って連続変形し、1周期後に先頭フレームと一致する

## MODIFIED Requirements

V2のSANDBOX一覧とPresetのエミッター選択肢を拡張する。

## REMOVED Requirements

なし。
