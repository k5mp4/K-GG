# Validation

2026-12-24、Windows、基準 b80831e。[条件と実測](../../../development/webgpu-lab.md)。

| AC | 検証 | 結果 |
| --- | --- | --- |
| AC-001 | node tools/webgpu-lab/run.mjs | pass。3寸法、alpha、RGB差、履歴の変化、GPU timestamp取得 |
| AC-002 | 同上および --probe --channel=chrome と --probe --channel=msedge | pass。有限値、発散減少、再生一致。両ブラウザーで解像度と反復数を操作しReset後に進行 |
| AC-003 | node tools/webgpu-lab/run.mjs --gl | pass。模擬失敗後に別CanvasでGL描画 |
| AC-004 | node tools/webgpu-lab/run.mjs --test-flow | pass。Chromium 151、Chrome 159、Edge 159のWindows headless、NVIDIA Ampere。320×180でalpha正の画素52680。Seed、場、変形とバイパス、残像、同一tick再描画、Ramp、透明化、1024×576の表示切替と再生操作を検査 |
| AC-005 | node tools/webgpu-lab/run.mjs --probe | pass。WindowsのChromium、Chrome、Edgeで手動注入前後の画面差、停止時の粒子表示、粒子数変更、独立運動、合成表示への切替を検査。--combinedの表示も確認 |
| AC-006 | npm run dev 起動後に node tools/webgpu-lab/check-sandbox.mjs | pass。ChromiumのWebGL2メインキャンバスで流体のみ・自動噴射OFFで中央64×64画素の合計がドラッグ前2923742から2919366に変化。スクリーン合成では起きない色成分の低下を検出。OFFで元に戻り、モード切替とWebGPU非対応時も同じCanvasを維持 |
| AC-007 | node tools/webgpu-lab/check-sandbox.mjs | Chromiumで停止中に4モードを切替。GPU上の1粒子を寿命4で2世代追跡し、8bitの参照位置がランダムで143固定→164固定、寿命で0→85→170→255、ランダム＋寿命で143→161→179→198と164→121→77→33になることを観測。 |

## Merge Gate

| Check | Command | Status |
| --- | --- | --- |
| Change | npm run change:check | pass |
| Fast | npm run check:merge | fail。docs成功後、別worktree内のPlaywrightテスト13ファイルをVitestで収集。本体のテストは別途成功 |
| WebGL | npm run check:render | pass |
| Browser | npm run check:e2e | pass。粒子の調整後に全23件成功 |

## Observation

2026-12-25 ランプ直接参照への変更後、Chromiumで再生中に緑・グレー・ピンクの3色で平坦な区間を作った。各96×256画素で指定RGBと各成分±1以内の画素数は、粒子ありで3162・3840・3144、粒子なしで0・1143・1。ドラッグ、移動、OFF時の復帰も成功。以下の明暗補正の測定値は旧実装の記録。

2026-12-25 粒子色の調整後、Chromiumで各256×48画素を採取した。元画像との輝度差が48超、粒子の目標輝度との差が12未満、RGB最大差が55超（各8bit）の画素が明部で493、暗部で772。自動噴射OFF時の移動も確認した。npm run tauri:devでWindowsのデバッグ版を起動し、KAGARIBI Gradのウィンドウが応答することを確認。デスクトップ操作ツールのモジュール不足によりWebView2内の発色は未確認。

2026-12-25 粒子表示の変更後、Chromiumで初期グラデーションの明部・暗部から各256×48画素を採取。自動噴射を止め、粒子モードで元画像とのG成分の差が32を超える画素は明部で7302、暗部で7117。8回の描画コールバックを挟んでG成分が32を超えて変化した画素はそれぞれ7890、7772。目視でも粒子の向きと明暗を確認した。対象ESLint、npm run build、本体Vitest（別worktree除外、1295成功、1 skip）が成功。

2026-12-25 再確認。流体ドラッグとOFF時の復帰、非対応時の検査が成功。npm run build成功。前回失敗したメッシュ関連を含む本体Vitestは別worktreeを除外して1295件成功、1件skip。E2Eは失敗した4件だけを再実行した。前回の失敗原因は未確定。check:merge全体の成功は未確認。Tweeqのsource map欠落、500 kB超chunk、NO_COLOR、Vite optimizeの警告あり。

流体変形への変更後、Chromiumで元のDiffuseの模様が流れに沿って歪むことを確認。画像端での引き伸ばし対策にUV折り返しを追加し、キャンバス検査を再実行した。対象ESLint、renderFrameとSandboxPanelの11テスト、型チェック成功。最初のブラウザ検証は開発中の再読込で中断したため、検証ページだけHMRを遮断した。

メインキャンバス統合後、折りたたみ時のブラシ解除・展開時の復帰もChromiumで確認した。本体Vitest（別worktree除外）1251成功、1 skip。対象ESLint、型チェック、Vite本番ビルド、assert-e2e-disabledは成功。npm run buildは対象外のsrc-tauri/Cargo.lockとライセンス台帳の不一致で停止した。Tweeq source map欠落、chunkサイズ、NO_COLORの警告あり。change:finalizeはreviewのため未完了。

SANDBOX統合後は本体Vitest（別worktreeを除外、4 workers、timeout 30秒）が1250成功、1 skip。対象ESLint、型チェック、単独デモの--probeと--test-flow、製品ビルドは成功。Tweeq source map欠落、500 kB超chunk、NO_COLORとVite optimizeの警告あり。

流体・粒子追加後（a1d2d58）もcheck:mergeは別worktreeの13ファイルで停止。対象mjsのESLint、既存WebGPU比較、--test-flow、型チェック、別worktree除外の本体テスト（1250成功、1 skip）、npm run buildは成功。ライセンス台帳の不一致は解消。Tweeq source map欠落、500 kB超chunk、NO_COLORとVite optimizeの警告あり。

Flow追加後は別worktreeを除外した本体Vitest（4 workers、既定timeout）1250成功、1 skip。対象mjsのESLint、型チェック、従来のWebGPU比較とGL退避は成功。licenses:checkの不一致は継続。以下は初回の記録。

.claudeと.worktreesを除外し、Vitestは4 workers、timeout 30秒で1250成功、1 skip。lintは同じ除外で0 error、18 warning。npm run buildは既存vendor/tweeq/index.es.jsのlicense inventory不一致で停止。npm run typecheck、npx vite build、node tools/assert-e2e-disabled.mjsは個別成功。Tweeq source map欠落、500 kB超chunk、NO_COLORとVite optimizeの警告あり。今回の範囲外の生成物とテスト設定は変更していない。

## Release Gate

Tauriの描画、Firefox、Safari、別GPU、長時間運転、実際のdevice loss、FFmpeg、AE、Spoutは未確認。製品統合前に別途検証する。人間レビュー未完了のためActiveで管理する。
