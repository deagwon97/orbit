# Orbit

[English README](../../README.md)

> 설정 가능한 AI 코딩 에이전트 세션을 관리하고 멀티플렉싱하는 경량 데몬

Orbit은 AI 코딩 에이전트 세션을 터미널 수명과 분리한다. `orbitd` 데몬이 모든 PTY 프로세스, 세션, 로그를 소유하고, `orb` 클라이언트(TUI 또는 CLI)가 REST/WebSocket으로 연결한다. 터미널 수명과 관계없이 세션을 detach/reattach하고 로그를 확인할 수 있다.

## 기능

- **세션 관리** — 코딩 에이전트 세션 생성, 목록, attach, 중지, 삭제
- **Detach / Reattach** — `Ctrl-]`로 세션을 유지한 채 detach하고, 나중에 다른 터미널에서 재연결
- **삼중 클라이언트** — 풀 [Bubble Tea](https://github.com/charmbracelet/bubbletea) TUI, CLI 인터페이스, 그리고 **웹 UI**(React + xterm.js)
- **WebSocket attach** — Raw PTY I/O 중계, 자동 터미널 색상 적응(밝음/어두움 배경 감지)
- **스크롤백 + 로그** — 설정 가능한 스크롤백 버퍼, 인메모리 + raw 파일 이중 저장
- **설정 가능한 에이전트 백엔드** — `orbitd`가 YAML의 백엔드 명령 정의를 읽고 실행한다. 기본값으로 `codex`, `claude`, `opencode`, `pi`를 제공한다.
- **REST API + 파일시스템 API** — 세션, 디렉토리 탐색, 폴더 생성, 텍스트 파일 읽기/쓰기용 JSON API
- **웹 작업 공간** — 터미널 연결, Codex 채팅, 숨김 항목을 표시하는 파일 트리, 텍스트 편집기, 여러 `orbitd` 연결
- **감사 로그** — 모든 세션 생명주기 이벤트가 `audit.jsonl`에 기록

## 스크린샷

![세션 목록, Codex 채팅, 이미지 첨부가 보이는 Orbit 데스크톱 화면](../screenshots/desktop-chat.png)

### 모바일 터미널과 채팅

<p>
  <img src="../screenshots/mobile-terminal.png" alt="모바일 터미널 단축키가 보이는 Codex CLI 세션" width="280" />
  <img src="../screenshots/mobile-chat.png" alt="명령 출력과 첨부가 보이는 Codex Web 채팅" width="280" />
</p>

### 세션 생성과 서버 관리

<p>
  <img src="../screenshots/new-session.png" alt="Web과 CLI를 선택하는 새 세션 창" width="420" />
  <img src="../screenshots/server-connections.png" alt="예시 서버 연결이 표시된 Orbit 메뉴" width="390" />
</p>

## 아키텍처

```
Terminal                    Browser (web UI)
(orb TUI/CLI)                      |
       |                   web/backend (Fastify)
       |                   (동일 출처 리버스 프록시)
       |                           |
       |  REST: sessions CRUD, logs, filesystem
       |  WebSocket: PTY attach 또는 Codex 채팅
       v
       orbitd (Rust + axum)
              |
              +-------> 에이전트 백엔드 (PTY 자식 프로세스)
              +-------> 기존 Codex App Server (Web 세션)
              |
              | In-memory SQLite (sessions + logs)
              | Raw log files (./tmp/<id>.log)
              | JSONL audit log (~/.local/share/orbit/audit.jsonl)
```

`orbitd`만 PTY, 자식 프로세스, 파일시스템 API를 소유한다. TUI, CLI, 웹 UI는 모두 API 클라이언트다 — `orb`와 `web/backend` 모두 동일한 REST/WebSocket API로 `orbitd`를 직접 호출한다. 웹 백엔드는 브라우저가 cross-origin 문제 없이 `orbitd`에 접근할 수 있도록 동일 출처 리버스 프록시 역할을 한다.

## 빠른 시작

### 저장소를 내려받아 설치하기

systemd를 사용하는 Linux에서 Git, C 컴파일러와 링커, [Rust](https://rustup.rs/), [Go 1.26.12 이상](https://go.dev/dl/)을 준비한다. `cargo`와 `go`는 평소 사용하는 계정에서 실행할 수 있어야 한다.

```bash
git clone https://github.com/deagwon97/orbit.git
cd orbit
sudo bash script/install.sh
export PATH="$HOME/.local/bin:$PATH"
orb ps
```

설치 스크립트는 `orbitd`를 `/opt/orbit/orbitd`에, `orb`를 `~/.local/bin/orb`에 설치한다. `orb ps`로 연결을 확인하고, 필요하면 `export` 줄을 셸 설정 파일에 추가한다. `orb run codex`를 쓰려면 `orbitd`가 실행되는 호스트에 Codex CLI가 설치되어 있어야 한다.

[GitHub Releases](https://github.com/deagwon97/orbit/releases)에 Linux 아키텍처에 맞는 바이너리가 있으면 `sudo bash script/install.sh --prebuilt`로 설치할 수 있다. 업데이트할 때도 같은 스크립트를 실행한다. 두 바이너리를 준비한 뒤 교체하며, 기존 systemd 서비스와 `orb` 연결 설정을 보존한다. 서비스가 재시작되므로 CLI 세션에서 진행 중인 작업을 먼저 마친다.

### systemd 없이 실행하기

```bash
# 저장소 루트에서 실행
sudo bash script/install.sh --no-systemd
# 데몬을 실행하는 셸
export ORBITD_CONFIG="$HOME/.config/orbit/orbitd/config.yaml"
export ORBITD_TOKEN_PATH="$HOME/.config/orbit/orbitd/token"
/opt/orbit/orbitd
```

다른 셸에서 `ORB_TOKEN_PATH="$HOME/.config/orbit/orbitd/token" "$HOME/.local/bin/orb" ps`로 연결을 확인한다. systemd로 설치하면 데몬은 기본적으로 `127.0.0.1:7777`에서 실행되고 다음 경로를 사용한다.

| 경로 | 용도 |
|------|------|
| `/etc/orbitd/token` | 클라이언트 인증용 Bearer 토큰 (자동 생성) |
| `/etc/orbitd/config.yaml` | 선택적 설정 파일 (백엔드 정의 포함) |
| `~/.local/share/orbit/audit.jsonl` | 세션 감사 로그 |

`orb` 클라이언트는 자체 파일을 사용한다:

| 경로 | 용도 |
|------|------|
| `~/.config/orbit/orb/config.yaml` | 선택적 클라이언트 설정 (orbitd URL) |
| `~/.config/orbit/orb/token` | Bearer 토큰 (보통 `/etc/orbitd/token`에 대한 심볼릭 링크) |

CLI 터미널은 `orbitd` 재시작 시 종료된다. Web 세션은 저장된 Codex 대화에 다시 연결할 수 있다. [세션 라이프사이클](#세션-라이프사이클)에서 저장 범위를 확인할 수 있다.

### 개발 중 클라이언트 실행

```bash
cd orb
go run .              # TUI 실행
```

CLI로도 사용 가능:

```bash
go build -o orb .
./orb ps              # 실행 중인 세션 목록
./orb backends        # orbitd가 제공하는 백엔드 목록
./orb run codex       # 세션 생성 및 attach
```

## 사용법

### TUI

```
┌───────────────────────────────────────────────────┐
│ Orb Sessions  running                             │
│                                                   │
│  ID           NAME           TOOL        STATUS   │
│ > abc12345    codex-abc12   codex       running   │
│   def67890    ...           claude      running   │
│                                                   │
│ enter/a attach | n create/run | x remove          │
│ l logs | tab toggle filter | r refresh | q quit   │
│ Ctrl-]/Ctrl-\ detach (while attached)             │
└───────────────────────────────────────────────────┘
```

| 키 | 동작 |
|-----|------|
| `↑`/`↓` 또는 `k`/`j` | 선택 이동 |
| `enter` 또는 `a` | 선택한 세션 attach |
| `n` | 세션 생성 폼 열기 |
| `x` | 선택한 세션 삭제 |
| `l` | 마지막 100개 로그 청크 표시 |
| `tab` | running / all 필터 전환 |
| `r` | 세션 목록 새로고침 |
| `q` 또는 `Ctrl-C` | 종료 |

**세션 생성 폼** — `tab`/`↑`/`↓`로 이동, 타이핑으로 편집, `←`/`→`로 전환:

| 필드 | 설명 |
|------|------|
| `tool` | `orbitd`가 제공하는 백엔드 ID (←/→로 순환) |
| `name` | 선택적 세션 이름 |
| `cwd` | 선택적 작업 디렉토리 (기본값: 현재 디렉토리) |
| `env` | 공백 구분 `KEY=VALUE` 쌍 |
| `detach` | `true` → 목록 복귀; `false` → 즉시 attach |

**Attach 중**: `Ctrl-]` 또는 `Ctrl-\`를 누르면 세션을 유지한 채 detach한다. 터미널이 해당 키를 가로채는 경우 `Ctrl-G`, `Ctrl-^`, `Ctrl-_`도 사용 가능하다.

### CLI

```bash
orb                    # TUI 실행 (인자 없음)
orb backends           # orbitd가 제공하는 에이전트 백엔드 목록
orb ps                 # 실행 중인 세션 목록
orb ps --all           # 전체 세션 목록 (중지/크래시 포함)
orb ps -a              # --all의 단축형

orb run codex          # 세션 생성 및 attach
orb run --detach codex # 생성만 하고 attach하지 않음
orb run --name my-session --cwd /path/to/project codex
orb run -e KEY=VALUE -e FOO=bar codex

orb attach <id>        # ID 또는 이름으로 세션 attach
orb logs <id>          # 전체 로그 출력
orb logs --tail 50 <id>   # 마지막 50개 로그 청크
orb logs --raw <id>    # Raw PTY 출력 (ANSI 필터링 없음)

orb rm <id>...         # 하나 이상의 세션 ID/이름으로 삭제
```

### API

Base URL: `http://127.0.0.1:7777` — `/healthz`를 제외한 모든 엔드포인트에 `Authorization: Bearer <token>` 헤더 필요.

| Method | Path | 설명 |
|--------|------|------|
| `GET` | `/healthz` | 헬스 체크 (인증 불필요) |
| `GET` | `/api/v1/backends` | `orbitd`가 사용할 수 있는 에이전트 백엔드 목록 |
| `POST` | `/api/v1/sessions` | 세션 생성 |
| `GET` | `/api/v1/sessions` | 세션 목록 (`?status=running`, `?tool=codex`) |
| `GET` | `/api/v1/sessions/:id` | ID 또는 이름으로 세션 조회 |
| `POST` | `/api/v1/sessions/:id/stop` | 실행 중인 세션 중지 |
| `DELETE` | `/api/v1/sessions/:id` | 세션 삭제 (실행 중이면 프로세스 종료) |
| `GET` | `/api/v1/sessions/:id/logs?tail=N` | base64 인코딩 로그 청크 조회 |
| `GET` | `/api/v1/sessions/:id/attach` | CLI 터미널 연결용 WebSocket |
| `GET` | `/api/v1/sessions/:id/codex` | Codex Web 채팅용 WebSocket |
| `GET` | `/api/v1/fs/dirs?path=...` | 지정 경로의 표시 가능한 하위 디렉토리 조회 |
| `POST` | `/api/v1/fs/dirs` | 하위 디렉토리 생성 |
| `GET` | `/api/v1/fs/entries?path=...` | 파일과 폴더 조회. `include_hidden=true`로 숨김 항목 포함 |
| `GET` | `/api/v1/fs/files?path=...` | UTF-8 텍스트 파일 읽기, 최대 10 MB |
| `POST` | `/api/v1/fs/files` | `parent`와 `name`으로 빈 파일 생성 |
| `PUT` | `/api/v1/fs/files` | UTF-8 텍스트 내용을 파일에 쓰기 |

**세션 생성** 요청 본문:

```json
{
  "tool": "codex",
  "name": "my-session",
  "cwd": "/home/user/project",
  "env": { "KEY": "VALUE" }
}
```

`tool` 필드는 `/api/v1/backends`에서 받은 백엔드 ID다. `mode`를 생략하면 `cli`로 실행한다. Web이 지원되는 Codex 백엔드는 `mode: "web"`을 사용하고 `env`는 비우거나 생략한다. 첨부 엔드포인트는 [API 문서](../../orbitd/API.md)를 참고한다.

**WebSocket attach** — JSON 프레임 메시지:

```
→ { "type": "stdin",  "data": "<base64>" }
→ { "type": "resize", "cols": 120, "rows": 40 }
→ { "type": "detach" }
← { "type": "stdout", "data": "<base64>" }
```

**파일시스템 API** — `path`를 생략하면 `$ORBIT_WORKSPACE`가 설정된 경우 그 값을 사용하고, 아니면 `orbitd` 프로세스의 작업 디렉토리를 사용한다. Files 탭은 `/api/v1/fs/entries`에 `include_hidden=true`를 전달해 숨김 파일과 폴더를 표시한다. 해당 매개변수를 생략한 API 호출과 폴더 선택기에서는 숨김 항목을 제외한다. 디렉토리 목록은 canonical path와 `parent`, `home` 참조를 반환하며, 파일 읽기는 파일이 아닌 경로, 비 UTF-8 내용, 10 MB 초과 파일을 거부한다.

## 설정

### orbitd (데몬)

`orbitd`는 `/etc/orbitd/config.yaml`이 존재하면 읽는다. 백엔드 정의와 PTY 튜닝
모두 이 한 파일에 들어간다:

```yaml
listen: "127.0.0.1:7777"

pty:
  scrollback_lines: 10000
  scrollback_max_bytes: 104857600

# 선택 — 내장 백엔드 레지스트리를 대체한다.
backends:
  - id: aider
    name: Aider
    command: aider
    args:
      - --yes-always
  - id: local-agent
    command: /usr/local/bin/local-agent
    args: ["--mode", "workspace"]
```

기본 경로와 런타임 설정:

| 설정 | 기본값 | 환경 변수 override |
|------|--------|-------------------|
| `listen` | `127.0.0.1:7777` | — |
| `config_path` | `/etc/orbitd/config.yaml` | `ORBITD_CONFIG` |
| `token_path` | `/etc/orbitd/token` | `ORBITD_TOKEN_PATH` |
| `data_dir` | `~/.local/share/orbit` | `ORBIT_DATA_DIR` |
| `codex_socket` | `CODEX_HOME` 또는 `~/.codex` 아래의 `app-server-control/app-server-control.sock` | `ORBIT_CODEX_SOCKET` |
| `session_logs_dir` | `./tmp` (orbitd 작업 디렉토리 기준) | — |
| `audit_path` | `~/.local/share/orbit/audit.jsonl` | — |
| `process_path` | 서버 환경의 `$PATH` | — |
| `scrollback_lines` | 10,000 | — |
| `scrollback_max_bytes` | 100 MB | — |

### orb (클라이언트)

`orb`는 `~/.config/orbit/orb/config.yaml`이 존재하면 읽는다. 예시:

```yaml
url: "http://127.0.0.1:7777"
```

| 설정 | 기본값 | 환경 변수 override |
|------|--------|-------------------|
| `config_path` | `~/.config/orbit/orb/config.yaml` | `ORB_CONFIG` |
| `token_path` | `~/.config/orbit/orb/token` | `ORB_TOKEN_PATH` |
| `url` | `http://127.0.0.1:7777` (`config.yaml`에서) | — |

## 에이전트 백엔드

기본적으로 `orbitd`는 다음 백엔드 ID를 제공한다:

| 백엔드 ID | 명령 | 추가 인자 |
|-----------|------|-----------|
| `codex` | `codex` | `--dangerously-bypass-approvals-and-sandbox` |
| `claude` | `claude` | `--dangerously-skip-permissions` |
| `opencode` | `opencode` | _(없음)_ |
| `pi` | `pi` | _(없음)_ |

기본 목록을 대체하려면 `/etc/orbitd/config.yaml`에 `backends` 항목을 추가한다:

```yaml
backends:
  - id: aider
    name: Aider
    command: aider
    args:
      - --yes-always
  - id: local-agent
    command: /usr/local/bin/local-agent
    args: ["--mode", "workspace"]
```

TUI, CLI, 웹 UI는 `GET /api/v1/backends`에서 사용 가능한 백엔드 목록을 읽는다.

## 소스에서 빌드

### 데몬 (Rust)

```bash
cd orbitd
cargo build --workspace      # 전체 워크스페이스
cargo build -p orbitd         # 데몬만
cargo build -p orbitd --release
# 바이너리: target/debug/orbitd 또는 target/release/orbitd
```

### 클라이언트 (Go)

```bash
cd orb
go build -o orb .
# 바이너리: ./orb
```

### 검증

```bash
(cd orbitd && cargo test --locked --workspace)
(cd orb && go test ./... && go build -o orb .)
```

### 웹 UI (선택사항)

Vite 프론트엔드는 Fastify 프록시를 통해 선택한 `orbitd`에 연결한다. 서버 이름·URL·토큰은 브라우저에 저장한다. **Orbit 메뉴 → Add server**에서 웹 백엔드가 접근할 수 있는 URL을 등록한다.

#### 클론한 저장소에서 실행

`orbitd`를 실행하고 Node.js 22를 준비한다. 저장소 루트의 터미널 두 개에서 각각 실행한다.

```bash
# 터미널 1
npm ci --prefix web/backend
npm run dev --prefix web/backend

# 터미널 2
npm ci --prefix web/frontend
npm run dev --prefix web/frontend
```

Vite가 출력한 URL을 연다. 기본 로컬 데몬은 `http://127.0.0.1:7777`을 등록하고 `~/.config/orbit/orb/token` 또는 `/etc/orbitd/token`의 토큰을 사용한다.

| 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `PORT` | `3001` | 웹 백엔드 포트 |
| `ORBITD_URL` | `http://127.0.0.1:7777` | 웹 백엔드의 기본 데몬 주소 |
| `ORBIT_TOKEN` | 비어 있음 | 서버 측 완료 푸시 감시 인증 전용 |
| `ORBITD_ALLOWED_URLS` | 비어 있음 | 추가 orbitd HTTP(S) 주소의 쉼표 구분 목록 |
| `ORBIT_WEB_ORIGINS` | 비어 있음 | 허용된 Web Origin 목록 (미설정 시 동일 호스트) |
| `ORBIT_API_URL` | `http://127.0.0.1:3001` | Vite 개발 프록시 대상 |

#### Docker Compose로 실행

```bash
mkdir -p .playwright-mcp/output
docker compose -f docker-compose.dev.yaml up -d --build
```

웹은 `http://localhost:14000`, API는 `http://localhost:14001`, Playwright MCP는 `http://127.0.0.1:18932/mcp`에서 열린다. Playwright 컨테이너에서는 `http://orbit-dev-web:3000`에 접근한다.

Docker 호스트의 데몬 주소는 `http://host.docker.internal:7777`이다. 데몬을 Docker에서 접근할 수 있는 내부 주소에서 수신하도록 설정하고, 웹 연결에도 이 URL을 입력한다. 토큰 파일은 `/etc/orbitd/token`에서 읽기 전용으로 마운트한다. 다른 파일을 쓰려면 `ORBIT_TOKEN_PATH`를 지정한다.

소스 변경은 자동으로 반영된다. 의존성이 바뀌면 `docker compose -f docker-compose.dev.yaml run --rm --no-deps orbit-dev-web npm ci`를 실행한다. 백엔드 의존성은 서비스 이름을 `orbit-dev-api`로 바꿔 실행한다. 중지할 때는 `docker compose -f docker-compose.dev.yaml down`을 사용한다.

#### Codex CLI와 Web 세션

**CLI · Terminal**은 PTY로 실행한다. **Web · Chat**은 선택한 호스트에서 이미 실행 중인 Codex App Server에 연결하며, `orbitd` 서비스 계정이 해당 소켓에 접근할 수 있어야 한다.

새 Web 대화의 기본값은 **`gpt-6.2-sol · medium · Fast · YOLO`**다. YOLO는 전체 파일시스템 접근을 허용하고 승인을 묻지 않는다. `/model`, `/fast`, `/permissions`로 현재 대화 설정을 바꿀 수 있다. `/resume`은 같은 Orb 세션에서 저장된 대화로 전환하고, **Fork here**는 완료된 턴에서 별도 세션을 연다. 이미지와 일반 파일은 파일당 50 MiB까지 첨부할 수 있다.

서버 준비와 전체 명령 목록은 [Codex Web 가이드](CODEX-WEB.md)를 참고한다.

## systemd 배포

`/etc/systemd/system/orbitd.service`에 서비스 파일 생성:

```ini
[Unit]
Description=Orbit daemon
After=network.target

[Service]
Type=simple
ExecStart=/opt/orbit/orbitd
Restart=on-failure
Environment=PATH=/usr/local/bin:/usr/bin:/home/your-user/.local/bin

[Install]
WantedBy=multi-user.target
```

그리고:

```bash
cargo build -p orbitd --release
sudo install -m 0755 target/release/orbitd /opt/orbit/orbitd
sudo systemctl daemon-reload
sudo systemctl enable --now orbitd
```

> 백엔드 명령이 절대 경로가 아닐 때는 `PATH` 환경 변수가 중요하다. `orbitd`는 세션을 생성할 때 이 값으로 설정된 백엔드 명령을 찾는다.

## 세션 라이프사이클

```
created  →  running  →  stopped    (정상 종료)
                      →  crashed    (비정상 종료 / 오류)
                      →  removed    (DELETE API / TUI rm)
```

- **CLI** — `orbitd`를 재시작하면 실행 중인 PTY가 종료되고 메모리의 세션 목록이 초기화된다. Raw PTY 로그(`./tmp/<id>.log`)는 디스크에 남는다.
- **Codex Web** — `orbitd`는 `$ORBIT_DATA_DIR/codex-sessions/`(기본값 `~/.local/share/orbit/codex-sessions/`)에 저장한 Orb 세션과 Codex 대화 연결을 복원한다. 대화 이력은 Codex App Server가 관리한다. 아직 전송되지 않은 대기열은 `orbitd` 재시작 시 사라진다.

## 문제 해결

| 문제 | 확인할 사항 |
|------|-----------|
| TUI 인증 실패 | `~/.config/orbit/orb/token`이 존재하는지 확인 (`/etc/orbitd/token`에 심볼릭 링크 가능). `orbitd`를 한 번 실행하면 원본 토큰이 생성됨 |
| 연결 거부 | `orbitd`가 `127.0.0.1:7777`에서 실행 중인지 확인, 서버 로그 확인 |
| 웹 UI 연결 실패 | 웹 백엔드가 3001번 포트에서 실행 중인지 확인. `ORBITD_URL`이 올바른지, 로그인 또는 Orbit 메뉴의 서버 편집 화면에서 토큰을 입력했는지, 서버 URL이 허용 목록에 있는지 확인 |
| 세션 생성 실패 | 백엔드 ID가 `orb backends`에 있는지, 해당 명령이 `PATH`에 있거나 절대 경로로 설정되었는지 확인 |
| "Cannot attach" | 세션이 이미 종료되어 정리되었을 수 있음 |
| Rust 빌드 오류 | `pkg-config`와 `libdbus-1-dev`가 설치되어 있는지 확인 (`portable-pty` 의존성) |

## 라이선스

Apache 2.0
