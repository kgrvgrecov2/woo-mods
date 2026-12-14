# woo-mods — Claude Code 사용량 띠

| mod | 하는 일 | 명령 |
|---|---|---|
| **usage-band** | 프롬프트 바로 위에 Claude(5시간·주간·Fable 등 모델별 주간·컨텍스트)·Codex·Gemini 사용량. 데스크톱 앱에서는 한도마다 시계 모양 게이지 타일 | `/usagebar` 두 줄 → 한 줄 → 숨김 |

필요: Claude Code **v2.1.287 이상** (`claude --version`). 터미널과 데스크톱 앱의 Code 탭에서 보입니다(VS Code 확장 채팅창에서는 안 그려짐).

## 설치 (Windows)

다른 PC에서는 GitHub 저장소(`kgrvGRECO/woo-mods`)를 마켓플레이스로 추가합니다. Claude Code에서:

```
/plugin marketplace add kgrvGRECO/woo-mods
/plugin install usage-band@woo-mods
/reload-plugins
```

새 버전이 올라오면 `/plugin marketplace update woo-mods` → `/plugin update usage-band@woo-mods` → `/reload-plugins`.

이 PC(개발 폴더 `C:\dev\개발용\mods`)에서는 폴더를 마켓플레이스로 씁니다: `/plugin marketplace add C:\dev\개발용\mods` 뒤 위와 같이 설치.

한 번만 시험해 보려면 설치 없이: `claude --plugin-dir C:\dev\개발용\mods\usage-band`

수정한 뒤 반영: **이 폴더에서 Claude Code로 고치면 저절로 반영됩니다.** 프로젝트 훅(`.claude/settings.json`)이 고친 파일이 속한 mod를 `tools/sync_mods.py`로 플러그인 캐시에 복사하고 등록을 고쳐, 데스크톱 앱이 열린 Code 세션 모두에 다시 불러오기를 보냅니다. 직접 편집기로 고쳤으면 한 번 실행하세요: `python tools\sync_mods.py` (하나만: `python tools\sync_mods.py usage-band`). 버전을 올리지 않아도 반영됩니다.

- 데스크톱 앱은 플러그인의 실제 위치가 캐시 폴더 안에 있어야만 불러옵니다. 그래서 개발 폴더를 링크로 직접 잇는 대신 복사합니다.
- **이미 열린 세션은 세션을 열 때 정해진 버전 폴더에서 계속 읽습니다.** 등록된 버전을 바꿔도 그 세션은 옮겨 가지 않아서, 예전에는 `/reload-plugins`를 해도 옛 코드가 다시 올라왔습니다. 그래서 동기화 스크립트는 지금 등록된 버전 폴더뿐 아니라 돌고 있는 세션이 쓰는 버전 폴더(Claude Code가 `.in_use` 표시를 남긴 곳) 전부에 최신을 넣습니다. 그러면 어느 세션이든 다시 불러올 때 새 코드가 올라갑니다.
- 다시 불러오기는 세션이 쉬고 있을 때 적용됩니다. 그 세션에서 Claude가 작업 중이면 턴이 끝난 뒤에 올라갑니다. 1분 안에 연달아 고치면 앱이 모았다가 1분 뒤 한 번에 적용합니다.

## 알아 둘 점

- **Claude 수치의 출처.** 5시간·주간·컨텍스트는 Claude Code가 응답마다 알려 주는 값입니다. 여기에 더해 1분마다, 그리고 턴이 끝날 때마다(30초 간격 안이면 건너뜀) Claude Code의 `/usage`가 쓰는 사용량 API를 직접 받아 **Fable 같은 모델별 주간 한도**를 채우고 5시간·주간도 최신으로 맞춥니다. 자격 증명은 Claude Code가 핸들로 붙여 주므로 mod는 토큰을 보지 않습니다. 세션이 여럿 열려 있으면 한 세션이 받은 값을 나머지가 저장소에서 가져다 쓰므로 API는 전체로 1분에 한 번쯤만 부릅니다. API가 거절하면(429 등) 알려 준 시간만큼 쉬었다 다시 받고, 그동안 Fable 값이 15분 넘게 묵으면 "Fable 20분 전 기록 · API 429"처럼 까닭이 붙습니다(마지막 시도 결과는 `~/.claude/plugins/store/usage-band_*.json`의 `claudeFetch`에도 남습니다). 로그인 없이 쓰거나 API를 못 받을 때만 상태줄(awesome-statusline)이 남기는 `%TEMP%\.claude_usage_cache`를 대신 읽고, 그마저 오래되면 "몇 분 전 기록"이 붙습니다.
- **Claude 한도**는 이번 세션의 첫 응답 뒤에 채워집니다. 그 전에는 지난 세션에서 본 값을 "몇 분 전 기록"으로 보여 줍니다.
- **Codex 사용량**은 Codex CLI의 앱 서버(`codex app-server`)에 1분마다 물어서 받습니다. Codex가 `/status`에 보여 주는 것과 같은 값이고, 인증은 Codex가 스스로 하므로 토큰을 만지지 않습니다. `node`와 `codex` 명령이 있어야 하며(npm으로 Codex를 깔았으면 둘 다 있음), 못 받을 때만 이 PC의 `%USERPROFILE%\.codex\sessions` 기록(Codex를 마지막으로 쓴 시점의 값)을 읽고 "몇 분 전 기록"을 붙입니다. 리셋 시각이 지난 창은 0%로 표시합니다.
- **Gemini 사용량**은 Antigravity CLI에 `agy usage --json`으로 물어서 받습니다(Gemini 모델 묶음의 5시간·주간 한도). 한 번 묻는 데 10초쯤 걸려서 2분에 한 번만 묻고, 받은 값은 열린 세션끼리 나눠 씁니다. `agy` 명령이 없으면 Gemini 줄을 만들지 않습니다. 이때 agy의 자동 업데이트는 끄고 묻습니다(`AGY_CLI_DISABLE_AUTO_UPDATE=true`, 자동 업데이트 프로세스가 창을 숨기지 않아 터미널 창이 깜빡이므로). 직접 쓰는 agy는 그대로 업데이트됩니다. 데스크톱 패널에서는 타일 하나로 묶어 주간을 게이지로 보여 주고 5시간은 아랫줄에 씁니다.
- mod는 Claude Code와 같은 권한으로 실행됩니다. 이 mod가 하는 일: **네트워크**는 usage-band가 Claude 사용량 API(`api.anthropic.com/api/oauth/usage`, Claude Code의 `/usage`와 같은 곳) 한 군데만 부르며, 자격 증명은 Claude Code가 핸들로 붙여 주어 mod는 토큰을 보지 않습니다. **실행하는 프로그램**은 `node`(Codex 앱 서버에 한도를 묻는 작은 스크립트), `codex app-server`(그 스크립트가 띄웠다 닫음), `agy usage --json`(Gemini 한도), PowerShell(큰 Codex 기록에서 마지막 줄만 뽑을 때)입니다. **파일**은 Codex 기록·상태줄 캐시 읽기, 자체 저장소에 설정 저장. `claude plugin validate .\usage-band` 로 직접 확인할 수 있습니다.
- mods API는 아직 얼리 액세스라 Claude Code 업데이트 때 깨질 수 있습니다. 그러면 `claude --debug`의 로그를 Claude에게 보여 주세요.
- 사용량 띠의 데스크톱 패널 글자는 [Neo둥근모](https://github.com/neodgm/neodgm)(SIL Open Font License 1.1, `usage-band/fonts/LICENSE-neodgm.txt`)의 윤곽선 경로입니다. 앱이 글꼴을 넣은 그림을 받지 않아서 패널이 쓰는 글자만 경로로 바꿔 두며, 패널에 새 글자를 쓰면 `python tools\make_glyphs.py`로 다시 만드세요(원본 글꼴은 `tools/fonts/neodgm.ttf`, 플러그인에는 들어가지 않음).
