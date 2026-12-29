# Validation

## Merge Gate

| 検証 | 結果 | 記録 |
| --- | --- | --- |
| change:check | pass | Activeで構造確認 |
| check:docs | pass | `docs:check`（41 legacy specs, 14 current specs, 76 changes, 39 ADRs）成功（`docs:build` は直前の文書変更後に通過済み） |
| unit/component | pass（対象＋ワークスペース確認） | 今回のモード追加後に `perlinParticlesPreset.test.ts`（`particlePerlinMode` 保存・旧 Preset 互換含む）・`SandboxPanel.test.tsx`・`webglShaderSources.test.ts`・`webgl.lifecycle.test.ts` の 4 files / 26 tests 成功（直前のワークスペース全体実行では別作業ツリー除外で 200 files / 1,404 tests 成功、1 skipped）。未除外の `npm run check:merge` は別作業ツリー配下を収集するため未通過。 |
| lint | pass | 変更対象 8 ファイル（`webgl.ts`, `SandboxPanel.tsx`, `PerlinParticlesPanel.tsx`, `distortion.ts`, `documentModel.ts`, `messages.ts`, `perlinParticlesPreset.test.ts`, `shaders.spec.ts`）の `eslint` 0 errors / 0 warnings |
| build | pass（警告あり） | `npm run build`（`licenses:check`, `tsc -b`, `vite build`, `assert-e2e-disabled`）成功。既存 chunk サイズ警告のみ。 |
| check:render | partial pass | `tests/e2e/shaders.spec.ts` の全3テスト成功（全127 WebGL2 program コンパイル・リンク、Perlin 連続ウェーブ＋常時表示の実描画・シームレスループ、SANDBOX UI のモード切替・トグル復元）。`glass-motion.spec.ts` は未実行。 |
| check:e2e | partial pass | 直前の `export-png`・`export-zip` 2件成功。今回の変更後の全体 `check:e2e`（Freeform/VJ/Glass 含む）は未実行。 |

## Observation

Chromium + SwiftShader で確認。
- **連続ウェーブ（`waves`）**: 2群の球帯を黄金角フィボナッチ分布と互いに異なる 3D Perlin ノイズ位相で描画し、小径の芯のあるアンチエイリアス円スプラット（48万粒子・サイズ2.6）によりぼやけを抑えた鮮明な3Dひだと滑らかなグラデーションを両立。120フレーム動画（`Perlin-Loop-Crisp.mp4`）で先頭/末尾差分 `0`、境界差分 `11.608` ≒ 通常差分 `11.507` を確認。
- **常時表示（`persistent`）**: 全48万粒子を1枚の球帯として消滅・再生成せずに常時表示し、3D Perlin ノイズ空間上の閉じた円軌道に沿って連続変形。速度に応じた色変化および「広がりの比率（Radial mix）」による色切り替えが機能し、主要フレーム検証で先頭/末尾差分 `0`、境界差分 `15.699` ≒ 通常差分 `15.509` を確認。800×450・20fps・5秒のループ動画（`Perlin-Persistent-Loop.mp4`）も生成した。

## Release Gate

実機GPU、Tauri UI、アプリ内FFmpeg出力は未確認。人間のレビューと全体 Merge Gate の成功後に finalize する。
