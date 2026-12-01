# K-GG repository instructions

K-GGはWebGL/GLSLでグラデーション・エフェクトを生成するReact + Tauriデスクトップアプリです。Request-firstの開発フローとDocsDDを採用します。このファイルはCodex、Claude Codeなど全AIエージェント共通の常時ルールで、詳細は`docs/`を一次情報とします。

- 現在動作: [`docs/specs/current/`](docs/specs/current/)
- 長期の設計判断: [`docs/adr/`](docs/adr/)
- 開発フロー: [`docs/development/workflow.md`](docs/development/workflow.md)、[`change-workflow.md`](docs/development/change-workflow.md)、[`ai-development.md`](docs/development/ai-development.md)

## 環境とコマンド

- 主な開発環境はWindows + PowerShell。Node.js `>=22.12.0`（`.nvmrc`）、npm `>=10.9.0`、Tauri/Rust変更時はRust stable。
- 依存導入は`npm ci`。lockfileを伴わない依存追加・更新はRequestの範囲外で行わない。
- 起動: `npm run dev`（Vite, port 5173）、`npm run tauri:dev`（デスクトップ版）。
- 1ファイル・1テストの素早い確認: `npx vitest run <path>`、`npx tsc -b`、`npx eslint <path>`。最後に下記Gateを実行する。

| 変更範囲 | 実行するコマンド |
| --- | --- |
| すべて | `npm run change:check`、`npm run check:merge`（= `check:fast`: docs、unit/component、lint、typecheck、build） |
| Shader / WebGL / render / export | 上記 + `npm run check:render`（全programをWebGL2で実コンパイル）。Canvas/Exportに触れたら`npm run check:e2e` |
| `src-tauri/` / Rust | 上記 + `npm run check:native` |
| version / updater設定 | `npm run release:check` |
| Designed Change完了時 | `npm run change:finalize <CHANGE-ID>` |

警告はエラーと区別して報告する。実行していないコマンド・手動確認（GPU、Tauri UI、FFmpeg、After Effects）をpassと書かない。

## リポジトリ地図

- `src/components/` React UI、`src/features/` 機能領域（effectStack、workspace、native等）、`src/store/` Zustand
- `src/lib/` 描画・評価・出力ロジック、`src/rendering/` 描画バックエンド、`src/shaders/` GLSL
- `src/adapters/{browser,tauri}/` Browser/Tauriの差異を吸収する境界
- `src-tauri/` Rust/Tauri、`tools/` 検証・リリース・change workflowスクリプト、`tools/mcp-server/` 開発用MCP
- `tests/e2e/` Playwright。unit/component testは対象ファイルの隣（`*.test.ts(x)`）

## Requestの入口と分類

- 変更要求をDevelopment Requestと呼び、GitHub Issue、PR、AIへの直接指示、CLI、MCP、API、外部サービス、開発中の発見を同じ入口として扱う。
- Issueは必須入口ではない。Why、Problem、将来作業、複数PR、Release Gate待ちを追跡する価値がある場合に作成または既存Issueへ紐付ける。
- Quick ChangeはIssueとChange directoryなしで開始できる。Tracked ChangeはIssueを使い、Designed Changeは仕様・設計への影響に応じて必要なSpec Delta、Change Capsule、ADRを使う。
- 実装中に複数PR、後続作業、再現条件の保存、Architecture判断、保存・出力・描画契約の変更が分かったらTracked/Designedへ昇格する。
- S/B/F/A/Xは補助分類として使う。外部から観測できる動作を変えるものをS（文書整理）として扱わない。

## 作業前に読むもの

1. [`docs/development/`](docs/development/)から対象に合うworkflow、validation、AI開発ガイドを読む。
2. 対象のCurrent Specと、frontmatterの`related_adrs`にあるaccepted ADRを読む。
3. Tracked/DesignedではRequest/IssueのWhy、対象外、未決定事項を確認する。
4. Current Specがない場合はLegacy SPEC、コード、テストから現在動作を調査し、未確認の挙動を確定仕様として書かない。
5. `docs/changes/archive/`と`docs/specs/SPEC-*.md`は履歴調査が必要な場合だけ読む。

仕様、テスト、実装が矛盾した場合は、どれかへ黙って合わせず、差異・影響・選択肢をRequest/PRへ報告する。要求が曖昧で結果が大きく変わる場合は、実装前に確認する。

## Changeとmain

- Change CapsuleはDesigned Changeなど複雑な変更に限定し、必要なファイルだけ作る。Quick Changeでは作らない。
- `docs/changes/active/`はfeature branch/PR上の一時領域であり、`main`上は原則0件にする。
- Change Capsuleは`npm run change:new -- <slug> --title="..."`で作り、IDは`CHANGE-YYYYMMDD-slug`を使う。`CHANGE-001`〜`CHANGE-056`は履歴用で、新しい連番を採番しない。
- ADRは`npm run adr:new -- <slug> --title="..."`で作り、IDは`ADR-YYYYMMDD-slug`（ファイル名`YYYYMMDD-slug.md`）を使う。`ADR-0001`〜`ADR-0023`は履歴用で、新しい連番を採番しない。
- 並列PRで衝突しないよう、Change一覧・ADR一覧のindex.mdへ行を追記せず、Current Specの`related_changes`へも追記しない（一覧と逆参照はfrontmatterから生成する）。
- Merge前にCurrent Spec/ADRを同期し、`npm run change:check`で構造・参照を確認してから`npm run change:finalize <CHANGE-ID>`を実行する。
- 手動・GPU・Tauri・FFmpeg・After Effects確認はRelease GateまたはObservationとして記録する。未確認だけを理由にActiveへ残さず、必要な継続作業はIssueへ移す。
- Archiveは現在仕様の根拠ではない。Current Specへdeltaを統合し、Archiveには経緯と検証証拠を残す。

## 完了の定義

1. 変更範囲に対応する上記コマンドを実行し、結果（pass/fail/警告/未実行）をそのまま報告する。
2. 新しい挙動・修正した不具合には、ACを表すunit/component/integration testか、再現可能な手動確認手順を対応付ける。
3. Current Spec/ADR/利用者文書を同期したか、不要な理由を説明できる。
4. 差分が依頼範囲に収まっている（無関係なリファクタリング、整形、依存更新を混ぜない）。

## Git / PR

```text
main ← Pull Request ← short-lived branch
```

- 長寿命feature branchを避け、大きな変更は独立してmerge可能な縦方向のPRへ分割する。
- Quick ChangeでもPRに分類、変更理由、対象外、検証、未確認事項を記載する（[PR template](.github/pull_request_template.md)）。Issueがない場合はRequest sourceを`Direct request`等と明記する。
- commit、push、Pull Request、GitHub Issue作成などの外部操作は、ユーザーが明示した範囲だけ実行する。
- PRでは対象差分だけを確認し、CI結果・Review・Current Spec/ADR同期を揃える。GitHub側のbranch protectionは[`docs/development/releasing.md`](docs/development/releasing.md)の管理者設定を参照する。

## 守る境界

- 利用者向け機能、描画結果、Preset形式は、明示されたRequestの範囲外で変更しない。
- React/UI、WebGL/GLSL、保存、出力、Tauri/Rustを変更する場合は、関連Current Spec・テスト・アダプター境界を確認する。
- プリセット型は`src/lib/presetModel.ts`を一次情報とし、Browser/Tauriの保存処理を直接混ぜない。
- RendererからTauriへ渡る外部入力を信頼しない。パス、FFmpeg、OS機能は既存のRust境界と安全検証を維持する。
- 秘密情報（`.env*`、`*.key`、updater署名鍵、MCP token）を読まない・出力しない・commitしない。
- `node_modules/`、`dist/`は編集しない。`src/generated/`は`npm run licenses:generate`、`vendor/tweeq`は`tools/update-tweeq-vendor.ps1`で更新し、手で書き換えない。

## Code Review Rules

レビュー時（Codex GitHub review、`/code-review`、人間レビュー）は次を優先して指摘する。

- 描画結果・Preset形式・保存/出力契約の意図しない変更と、旧データ読込の互換性
- Tauri commandへの未検証入力、パス・外部プロセスの扱い
- WebGL資源（program、texture、framebuffer）の解放漏れとcontext loss時の扱い
- Current Spec/ADRとの矛盾、テストのない挙動変更
- 実行していない検証をpassと記載したPR説明
