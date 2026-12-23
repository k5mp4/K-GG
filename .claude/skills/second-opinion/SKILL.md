---
name: second-opinion
description: 任意。開発者がCodex CLIやAntigravity CLI（agy）を使える環境で、現在の変更をClaude以外のモデルに読み取り専用でレビューさせ、Claudeが各指摘をコードで検証して比較報告する。必須のGateではない。
argument-hint: "[base-branch=main] [codex|gemini|both]"
disable-model-invocation: true
---

# Second opinion（他モデルによる任意レビュー）

Claude以外のモデルにレビューさせ、見落としの偏りを減らすための**任意**の手順です。Merge Gateではありません。どの外部CLIも使えない開発者は実行不要で、使えないこと自体を問題として報告しません。

## 0. 引数

- 第1引数: 比較元ブランチ（既定`main`）
- 第2引数: `codex`、`gemini`、`both`（既定`both`。使えるものだけ実行）

## 1. 利用可能なレビュアーを確認する

外部CLIのインストール・ログイン・設定変更はこのskillでは行わない。見つからなければその旨を一行で伝えて飛ばす。

| レビュアー | 確認方法 | 使える条件 |
| --- | --- | --- |
| Codex（ChatGPT） | `codex login status` | コマンドが存在し、ログイン済み |
| Gemini（Antigravity） | `agy --version`。PATHにない場合はWindowsの`%LOCALAPPDATA%\agy\bin\agy.exe` | コマンドが存在する（未ログインなら実行時に失敗するので、その場合は飛ばす） |

どちらも使えなければ「外部レビュアーが利用できないため実行しません」と報告して終了する。

## 2. 対象を決める

- `git diff --stat <base>...HEAD`と`git status --short`で範囲を確認する。差分が空なら終了する。
- 差分に秘密情報（`.env*`、`*.key`、署名鍵、token）が含まれる場合は送信せず、ユーザーへ確認する。外部レビュアーへは差分とリポジトリ内容がOpenAI/Googleへ送られることを前提にする。

## 3. 外部レビュアーを実行する

**読み取り専用で実行する。** 書き込み・承認省略のオプション（Codexの`--sandbox workspace-write`、`--dangerously-bypass-approvals-and-sandbox`、agyの`--dangerously-skip-permissions`、`--mode accept-edits`/`auto`）は使わない。

出力はリポジトリ外の一時ディレクトリ（セッションのscratchpad、なければOSのtemp）へファイルとして書く。長い出力をターミナルで直接読まない。

両方を使う場合は並列（background）で実行し、それぞれ10分程度でtimeoutさせる。

共通プロンプト（`<base>`は置換する）:

```text
あなたはK-GGリポジトリのコードレビュアーです。ファイルを編集しないでください。
`git diff <base>...HEAD` と、未commitの変更（`git diff HEAD`）をレビューしてください。
AGENTS.mdの「Code Review Rules」と「守る境界」を優先し、関連するdocs/specs/current/とテストも必要に応じて読んでください。
正しさのバグ、描画結果・Preset形式・保存/出力契約の意図しない変更、WebGL資源の解放漏れ、Tauri境界の未検証入力、テストのない挙動変更に絞って指摘してください。スタイルの好みは不要です。
各指摘を次の形式で日本語で列挙してください。確信が低いものは低と明記してください。
- 重大度: high | medium | low
- 場所: path:line
- 内容: 何が問題か
- 根拠: どの入力・状態で何が起きるか
- 確信度: 高 | 中 | 低
問題がなければ「指摘なし」とだけ書いてください。
```

コマンド例:

```sh
codex exec --sandbox read-only --ephemeral -C <repo> -o <tmp>/codex-review.md "<prompt>"
agy -p "<prompt>" --mode plan --sandbox --print-timeout 600s > <tmp>/gemini-review.md
```

失敗（未ログイン、利用枠超過、timeout）したレビュアーは結果なしとして扱い、理由を一行で報告する。再試行を繰り返さない。

## 4. Claudeが検証する

外部の指摘をそのまま採用しない。各指摘について実際のコード・テスト・Current Specを読み、次のどれかに分類する。

- **確認済み**: 再現条件をコードで説明できる
- **要確認**: もっともらしいが、実行やGPU/Tauri環境なしでは確定できない
- **却下**: コードと矛盾する、既に対処済み、または対象外（理由を一行で）

同じ問題を複数モデルが挙げた場合は統合し、どのモデルが挙げたかを残す。

## 5. 報告する

1. 実行したレビュアーと、飛ばしたレビュアー（理由）
2. 指摘表（重大度順）: 分類 / 場所 / 内容 / 指摘したモデル
3. モデル間で判断が分かれた点
4. 却下した指摘の一覧（短く）

報告後に`git status --short`を実行し、外部レビュアーが作業ツリーを変更していないことを確認する。変更があれば報告し、自分では戻さない。

修正はこのskillでは行わない。修正するかはユーザーに確認する。このレビューは任意の補助であり、PRの検証欄に書く場合は「Second opinion（任意）」として実行したモデルを明記し、Merge Gateの代わりにしない。
