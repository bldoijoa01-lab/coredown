# Coredown (코어다운)

외계 행성 협동 생존 디펜스 — **웹게임 (TypeScript + Vite + PixiJS v8 WebGL 2D)**

> 현재 브랜치(`feat/stage3-multiplayer`): **2단계 전투 폴리시 + 3단계 멀티플레이(WebSocket·WebRTC P2P), 협동 규칙 & 월드 저장**  
> 기획 문서: [`docs/GAME_DESIGN.md`](docs/GAME_DESIGN.md) (v0.5, `main` 브랜치 기준)

## 실행 방법
```bash
npm install
npm run dev      # 클라이언트 + /ws 멀티플레이/시그널링 통합 개발 서버
npm run server   # 단독 Node.js WebSocket & WebRTC 시그널링 서버 (기본 포트 8787)
```
브라우저에서 출력된 주소를 열면 바로 플레이할 수 있습니다. (외부 엔진·추가 서버 패키지 불필요)

## 주요 기능 (2단계 폴리시 + 3단계 v0.5)
- **2단계 전투·연출 폴리시**: 카메라 쉐이크, 데미지/처치/수리 플로팅 팝업, 총구 섬광·포탑 반동·탄약 바, 포탑 배치/호버 시 사거리 및 보급 상자 연결선 미리보기, 용광로 불티·연기 파티클, 무기·도구 조준 표시(소총 조준선·수류탄 폭발 범위 미리보기), 피격/처치/수리/구조/핑 합성 효과음
- **듀얼 멀티플레이 (`IGameTransport`)**:
  - **WebSocket 상시 서버** (`ws_create` / `ws_join`): 20Hz 서버 권한 시뮬레이션, 방장 퇴장 후에도 월드 유지 및 디스크 저장
  - **WebRTC P2P 방장 호스트**: `WebSocket /ws` + 동일 오리진 `BroadcastChannel` 듀얼 시그널링
  - **URL 초대 링크(`?room=XXXXXX`) + 6자리 방 코드**, 최대 4인, 월드 귀속 캐릭터 상시 중도 합류/재참가
- **협동 규칙 & 밸런스 스케일링**:
  - **기지 선정 합의**: 2인 이상 시 코어 설치가 후보 제안으로 전환, 모든 접속 팀원이 반경 `10타일` 내로 모여 **OK**해야 확정
  - **3초 홀드 팀원 구조**: 쓰러짐(`30s`) 중 근처 팀원이 `E` 키를 3초간 유지하면 타이머 정지 후 HP 40% 복귀
  - **난이도(쉬움/보통/어려움) + 인원 보정(추가 1인당 적 +45% · 위협 +25%)** 자동 곱연산
  - **하드코어 옵션**: 코어 파괴 시 백업 복구 차단(영구 종료)
- **청크 델타 월드 저장 & 백업**:
  - IndexedDB 멀티 슬롯(WebSocket 서버는 디스크 JSON 저장) — 변경된 `(x, y, layer)` 타일 델타만 저장
  - 자동 저장(5분 주기·웨이브 예고/클리어·코어 설치·종료 시) + **안전 백업 최대 3개** 순환 보관 + **JSON 파일 내보내기/불러오기**
- **도구 4종 & 무기 4종 & 자동화 기초**: 곡괭이/도끼/삽/렌치, 창/구리 전투검/볼트 소총/파편 수류탄(아군 폭발 피해 주의), 용광로, 기본 포탑(인접 상자 탄약 자동 보급), 10칸 × 2세트 핫바(`Q`), 통합 가방·제작(`I`/`C`/`Tab`), 전장의 안개 미니맵 & 전체 지도(`M`)

## 조작법
| 입력 | 동작 |
|---|---|
| `WASD` / 화살표 | 8방향 이동 |
| `Space` / `Shift` | 구르기 (대시, 짧은 무적 판정) |
| 마우스 이동 | 360도 조준 |
| 마우스 좌클릭 | 채굴·벌목 / 지형 평탄화(삽) / 수리(렌치) / 공격·투척 / 설치 |
| 마우스 우클릭 / `E` | 상자·용광로 열기 / 포탑 수동 장전 / 구조물 회수(렌치) |
| `E` 길게(3초) | 쓰러진 팀원 구조 |
| `1`~`9`, `0` / 마우스 휠 | 핫바 10칸 슬롯 선택 (`Ctrl/Shift + 휠` 줌) |
| `Q` | 핫바 세트 전환 (`세트 1: 작업` ↔ `세트 2: 전투`) |
| `I` / `C` / `Tab` | 통합 가방·제작 모달 토글 |
| `M` | 전장의 안개 전체 지도 모달 토글 (미니맵 클릭 동일) |
| `R` | 쓰러짐 상태에서 즉시 코어 부활 대기 전환 |
| `H` | 조작 안내 숨김/표시 |
| `[` `]` / `PageUp` `PageDown` | 카메라 줌 |
| `Esc` | 열린 로비·모달 닫기 |

## 아키텍처 & 폴더 구조
- `src/core/` — **순수 TypeScript 시뮬레이션 코어** (DOM·PixiJS·Node 의존성 0)
  - `config/balance.ts` — v0.5 §8-1 밸런스 & 난이도/인원 보정 상수
  - `combat/weaponCatalog.ts` — 데이터 주도 무기 카탈로그
  - `world/` — `(x, y, layer)` 청크 월드, 동심원 생성기, 타일 델타 추적(`getModifiedTiles`/`applyModifiedTiles`)
  - `items/` — 아이템·도구 4종·무기/탄약 레지스트리, 인벤토리(30칸), 제작 시스템
  - `simulation/` — 다인 권한 시뮬레이션, 기지 후보 합의, 3초 홀드 구조, 포탑/용광로/코어 펄스/웨이브
  - `persistence/worldSave.ts` — 델타 직렬화/역직렬화, 안전 백업 3개 순환, JSON 검증
  - `net/` — `protocol.ts`, `mirrorState.ts`, `IGameTransport` (`LocalTransport`)
- `src/server/` — **무의존성 Node.js RFC 6455 WebSocket & WebRTC 시그널링 서버**
  - `wsServer.ts` — HTTP Upgrade `/ws` 경로 필터링 WebSocket 서버
  - `coredownServer.ts` — 상시 방(20Hz 틱 + 디스크 영속화) + WebRTC 시그널링 릴레이
- `src/client/` — **PixiJS v8 렌더러, Web Audio SFX, IndexedDB 저장소, 멀티 전송 계층 & HUD/로비**
  - `audio/soundFx.ts` — 전투·경보·수리·구조·핑 합성 효과음
  - `storage/indexedDbStore.ts` — IndexedDB 멀티 슬롯 저장소 + JSON 내보내기/불러오기
  - `net/` — `WebSocketTransport`, `WebRtcHostTransport`, `WebRtcClientTransport`
  - `render/` — HD-2D 픽셀/대기/조명, 전투 폴리시, 원격 플레이어/부활 호/후보 마커/포탑 링크
  - `ui/` — `LobbyModal`(4탭), 최소주의 HUD, 전체 지도(`M`), 통합 가방·제작 모달
- `tests/` — `core.test.ts` · `stage2.test.ts` · `stage3.test.ts`

## 테스트 & 빌드 명령어
```bash
npm run typecheck
npm test
npm run build
npm run build:server
```