---
title: ValidationとCI
---

# ValidationとCI

検証は、mainへ統合できるか、正式にリリースできるか、追加観察が必要かを分けて判定します。手動確認の有無を自動検証の成功と混ぜません。

## 3つの階層

| Gate | 目的 | 例 | 未達時の扱い |
| --- | --- | --- | --- |
| Merge Gate | mainへ統合してよいことを機械的に判定 | typecheck、lint、unit/component、build、docs、Browser E2E、対象Rust | PRをmergeしない |
| Release Gate | 正式リリース前に環境依存の品質を確認 | 実GPU WebGL、Tauri実機、FFmpeg MOV/MP4、After Effects、installer/updater | mergeは可能。Issueで追跡し、releaseを保留 |
| Observation | 追加の品質・互換性を観察 | 特殊GPU、長時間動作、狭幅UI、全パラメータ操作 | 原則blockしない。結果をPR/Issueへ記録 |

## ローカルコマンド

各コマンドはCIと同じ責務をローカルで実行するための入口です。

| 目的 | コマンド |
| --- | --- |
| 文書構造・参照 | `npm run docs:check` |
| 文書サイト | `npm run docs:build` |
| TypeScript型 | `npm run typecheck` |
| Fast / Merge Gate | `npm run check:fast` または `npm run check:merge` |
| Browser Canvas / PNG / PNG ZIP E2E | `npm run check:e2e` |
| 面に描く模様（GRAD-032〜042）のE2E | `npm run check:e2e:patterns` |
| WebGL context loss/restore E2E（Observation） | `npm run check:e2e:lifecycle` |
| Canvas RGBA capture | `npm run capture:render:rgba` |
| RGBA再現性 / base-head比較 | `npm run compare:render:rgba` |
| 全WebGL programの実コンパイル・リンク | `npm run check:render` |
| Tauri / Rust（Figma Connectorのビルドを含む） | `npm run check:native` |
| 実FFmpeg / ffprobe smoke | `npm run check:ffmpeg` |
| Release設定 | `npm run release:check` または `npm run check:release` |
| Change Capsule | `npm run change:check` |

`check:fast`にはfrontendのunit/component testが含まれます。描画変更では`check:render`を追加し、全WebGL programをPlaywright ChromiumのWebGL2（SwiftShader）で実際にコンパイル・リンクします。GLSLの構文・宣言・`#if`境界の誤りはここで検出し、unit testではソース文字列の一致を確認しません。Tauri/Rust変更では`check:native`を追加します。`npm run verify`は互換性のために、release設定・fast・nativeをまとめて実行する入口として残します。

`check:e2e`はBrowser Canvas/Exportを必要とする変更向けの独立した追加Merge Gateです。`check:fast`/`check:merge`からは自動連鎖させず、`changes` jobが対象パスを検出した場合にCIの条件付きjobとして実行します。

### Browser E2E Merge Gate

`npm run check:e2e`は、固定viewport・`deviceScaleFactor: 1`・ChromiumのソフトウェアWebGL条件でVite開発サーバーを起動し、実ブラウザの`kgg-preview-canvas`とBrowser Export Adapterを検証します。初回実行前にPlaywright Chromiumが必要です（環境に応じて`npx playwright install chromium`を実行します）。

このチェックは次を機械的に確認します。

- Previewを起動し、WebGL rendererが準備済みでcontext lostでないこと
- 保存したPNGのsignature/IHDR寸法が有効でCanvas寸法と一致し、RGBAがCanvasと一致すること
- PNG ZIPの全フレームが連番で存在し、各PNGのsignature/IHDR寸法が一致すること
- PNGをRGBAへデコードでき、CanvasのRGBA byte lengthが寸法と一致すること
- Export完了後に同じPreview Canvasが再び描画できること
- Preset import Workerとライセンス表示が実ブラウザで動くこと
- `pageerror`、unexpected `console.error`、`unhandledrejection`を成功扱いにしないこと

面に描く模様のE2E（`flow-lines.spec.ts`、`reaction-diffusion.spec.ts`）は時間がかかるため`check:e2e`に含めません。`.github/workflows/e2e-patterns.yml`が、模様または描画のコードを変更したPRと手動実行で`check:e2e:patterns`を実行します。対象パスはworkflowの`paths`を正とします。模様のShaderのコンパイルは`check:e2e`でも確認します。

WebGL context loss/restoreの実ブラウザ確認（`tests/e2e/lifecycle.spec.ts`）は`check:e2e`に含めません。Windows runnerのSwiftShader条件でタイムアウトが繰り返し発生したため、`.github/workflows/e2e-lifecycle.yml`で手動実行と週1回の定期実行を行うObservationとして扱い、Merge可否の判定には使いません。context lost時の破棄と、restored時にPreviewの再初期化を要求する配線は、Merge Gateの`src/hooks/webglLifecycle.test.ts`で確認します。resource ledgerの作成・解放の集計は`src/lib/webglResourceLedger.test.ts`で確認します。

失敗時はPlaywrightのtrace・screenshot・videoと、Browser/OS/Canvas/WebGL/Export状態の診断JSONを証拠として扱います。Google Fontsなど外部リソースはE2E fixture内で空の成功応答に置き換え、ネットワーク揺らぎでHTML moduleの起動が止まらないようにしています。アプリ本体のUI・描画・Export実装をテスト専用経路へ切り替えるものではありません。

Browser E2Eのpassは、再現可能なソフトウェアWebGLによるMerge Gateの証拠です。`capture:render:rgba`はCanvasのWebGL `readPixels`をtop-to-bottom RGBAとしてmanifest化し、同一commitのA/B再現性と、pass済みA/Bを前提としたbase/head比較を提供します。固定GPUの実行は`.github/workflows/render-fixed-gpu.yml`のmanual Release Gateであり、このコマンドのpassから固定GPU品質を推論しません。実FFmpeg MOV/MP4とTauri UIは[`native-validation.md`](./native-validation.md)のNative Release Gate/Observationです。

固定GPU比較は、`--enable-gpu`の指定だけではeligibleになりません。manual workflowは同一runnerのGPU adapter、driver version、Windows versionをfingerprint化し、capture側でもChromium binary/version、Playwright、WebGL unmasked renderer、Canvas寸法、Effect Stack、commit SHAを保存します。fingerprint不一致、software rendererへのfallback、renderer情報欠落、同一commitのA/B再現性未確認は`not-eligible`であり、RGBA差分のpass/fail比較へ進みません。

## Path-aware CI

Fast checkは全PRで実行します。次の変更がある場合だけ追加jobを実行します。

| 変更パス | 追加検証 |
| --- | --- |
| `src/shaders/**`、`src/lib/webgl*`、`src/lib/effect*`、`src/lib/render*`、`src/lib/export*` | e2e-check（全WebGL programのコンパイルE2Eを含む） |
| `src-tauri/**`、`Cargo.toml`、`Cargo.lock`、Tauri設定 | native-checkとmacos-native-check（macOSの実FFmpeg smokeとDMG build）。Release時はWindowsの実FFmpeg/Tauri buildをNative Release Gate |
| `src/App.tsx`、`src/components/**`、`src/features/workspace/**`、`src/adapters/**`、`src/hooks/useWebGL.ts`、Browser E2E、Playwright、render/export/webgl tooling、workflow | e2e-check |
| 模様・描画のコード（`e2e-patterns.yml`の`paths`） | e2e-patterns |
| `docs/**`、`AGENTS.md`、テンプレート、workflow | fast-check内のdocs check/build。`change:check`も実行 |
| tag `v*.*.*` | release workflowのversion、署名、bundle |

`e2e-check`は対象パス変更時にWindows runnerでPlaywright Chromiumをinstallして実行し、失敗時もtrace、screenshot、video、diagnosticsを14日間artifactとして保持します。CIで実行したことのないE2E結果をpassとして記録しません。実GPUは固定runnerが必要なmanual Release Gate、FFmpeg/TauriはNative Release GateまたはObservationの対象です。`native-release-gate.yml`はRust/Adapterの自動検証、実FFmpeg/ffprobe、unbundled Tauri buildを同じjobで証跡化しますが、Tauri UI WebDriver操作は別の未接続Release Gateであり、build成功からUI passを推測しません。

## 記録の境界

CIが判定できる結果をMarkdownへ重複転記しません。PRには実行したコマンド、CI job、警告、未確認事項を要約し、Change `validation.md`にはChange固有のACとGateの判断だけを残します。`partial`、`manual`、`not-run`は失敗と同じ意味ではありませんが、正式Releaseの前に必要な確認はIssueへ移します。
