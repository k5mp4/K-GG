---
title: AI駆動開発
---

# AI駆動開発

K-GGではCodex、Claude Code、その他のAIエージェントを、特定サービスに依存しない開発者として扱います。AIはIssueの有無だけでworkflowを決めず、Requestの規模・追跡必要性・仕様影響を判断します。

## エージェント設定ファイル

共通ルールは`AGENTS.md`だけに書き、ツール固有のファイルは重複させずに参照します。

| ファイル | 読むツール | 共有 | 役割 |
| --- | --- | --- | --- |
| `AGENTS.md` | Codex、Claude Code（`CLAUDE.md`経由）、その他 | commit | 全エージェント共通の常時ルール、コマンド、境界、Code Review Rules |
| `CLAUDE.md` | Claude Code | commit | `@AGENTS.md`のimportとClaude Code固有の短い補足 |
| `.claude/settings.json` | Claude Code | commit | 検証コマンドの許可、秘密情報の読取拒否などのpermissions/hooks |
| `.claude/launch.json` | Claude Code | commit | Preview用dev server定義 |
| `.claude/skills/` | Claude Code | commit | 任意で呼び出すプロジェクト用skill（例: `/second-opinion`） |
| `.claude/settings.local.json`、`CLAUDE.local.md`、`AGENTS.override.md` | 各ツール | gitignore | 個人設定・一時的な上書き |

運用方針:

- `AGENTS.md`は短く保ち（目安200行未満、Codexの既定読込上限32KiBより十分小さく）、コードを読めば分かることは書かない。詳細は`docs/development/`へリンクする。
- 同じ指摘をAIへ繰り返したら、その指摘を`AGENTS.md`へ1行のルールとして追加する。効かないルールは強調ではなく、テスト・lint・CI・hooksで機械的に検出する。
- 必ず守らせたい制約（秘密情報の読取禁止など）は文書ではなく`.claude/settings.json`のpermissionsやCIで強制する。

## 標準コンテキスト

通常の変更では、次の順に必要な範囲だけを読みます。

```text
AGENTS.md
  ↓
docs/development/
  ↓
関連する docs/specs/current/
  ↓
関連する accepted ADR
  ↓
Development Request / Issue / PR
```

`docs/changes/archive/`と`docs/specs/SPEC-*.md`は、Current Spec、ADR、テスト、実装だけでは判断できない履歴を調べるときに限定します。過去Changeを通常コンテキストへ大量に含めません。

## 実装前の判断

1. RequestをQuick、Tracked、Designedへ分類する。
2. 変更対象のCurrent Specと、そのfrontmatterにある関連ADRを読む。
3. Quick以外はIssueまたは既存RequestのWhy、対象外、未決定事項を確認する。
4. Current Specにない領域は、Legacy SPEC・コード・テストから現在動作を調べ、未確認を確定仕様として書かない。
5. Designed Changeでだけ、必要なSpec Delta、Design、ADR、Validationを作成する。

仕様、テスト、実装に差異がある場合は、上位文書へ黙って合わせず、差異と選択肢をRequest/PRへ報告します。

## 実装中

- Quick Changeは小さく保ち、Scopeが広がったらTracked/Designedへ昇格する。
- UI、描画、保存、出力、外部連携の変更では、既存のCurrent Spec、型、テスト、アダプター境界を確認する。
- 新しい実装には、仕様のACを表すunit/component/integration testまたは再現可能な手動確認を対応付ける。
- Merge Gate、Release Gate、Observationを分け、Release Gate未確認を理由にmainへActive Capsuleを残さない。
- Current Specの意味的な更新、Issue作成、Release Gateの完了宣言を自動検査だけで行わない。

## 完了時の確認

```sh
npm run change:check
npm run check:merge
npm run change:finalize <CHANGE-ID>
```

ChangeがないQuick Changeでは`change:finalize`は実行せず、PRに分類、対象外、検証、未確認事項を記載します。Changeがある場合は、Archiveへ移動した後に`npm run change:check -- --require-empty`を実行します。

## 他モデルによるセカンドオピニオン（任意）

Codex CLI（ChatGPT）やAntigravity CLI（`agy`、Gemini）を使える開発者は、Claude Codeで`/second-opinion [base] [codex|gemini|both]`を実行すると、現在の変更を他モデルに読み取り専用でレビューさせ、Claudeが各指摘をコードで検証した比較結果を得られます。

- 必須ではありません。外部CLIの導入・ログイン・契約は各開発者の任意で、使えない場合は実行しません。
- Merge Gateの代わりにしません。PRに書く場合は「Second opinion（任意）」として実行したモデルを明記します。
- 差分とリポジトリ内容が外部サービスへ送られます。秘密情報を含む差分では使いません。
- Claude Code上でCodexを直接使う場合は、OpenAI公式のCodexプラグイン（`/codex:review`）も利用できます。

## AIへのRequestの書き方

次の情報があれば、AIは最小コンテキストで開始できます。

- 解決したい問題と利用者/開発者への影響
- 変更分類の候補、対象、対象外
- 関連Current Spec、Requirement ID、ADR（分かる範囲）
- Merge Gate、Release Gate、Observationの期待結果
- 既存Issueまたは外部Requestへのリンク（ある場合）

Issueがないことは不足ではありません。Quick Changeなら`Direct request`を明記し、Tracked/Designedへ昇格した時点でIssueを作成または既存Issueへ紐付けます。
