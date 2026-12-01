@AGENTS.md

## Claude Code固有

- 共通ルールは上の`AGENTS.md`に書く。このファイルにはClaude Code固有の事項だけを置き、内容を重複させない。
- 共有設定は`.claude/settings.json`（commit対象）、個人設定は`.claude/settings.local.json`と`CLAUDE.local.md`（gitignore）に置く。
- Preview確認は`.claude/launch.json`の`kgg-dev`（Vite, port 5173）を使う。
- 必ず守らせたい動作はこのファイルに書き足さず、`.claude/settings.json`のpermissions/hooksで強制する。
