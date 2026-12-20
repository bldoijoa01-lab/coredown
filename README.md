# coredown

외계 행성 협동 생존 디펜스. TypeScript + Vite + PixiJS. 기획서: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)

## 내 컴퓨터에서 실행

```bash
npm install
npm run dev        # http://localhost:5173 (멀티플레이 서버 /ws 포함)
npm test
```

## 인터넷에 배포 (Cloudflare Workers)

게임 화면과 멀티플레이 서버(Durable Object)를 Worker 하나로 올립니다. 접속 주소 하나로 솔로와 멀티가 모두 됩니다.

```bash
npx wrangler login
npm run deploy:worker
```

### Cloudflare 대시보드 Git 직접 연동 (추천 · 토큰 불필요)

1. Cloudflare **Workers & Pages → `coredown` → Settings → Build → Connect**에서 GitHub 저장소 `bldoijoa01-lab/coredown`(`main` 브랜치)를 연결합니다.
2. 빌드 설정은 아래와 같이 둡니다 (Node 22는 `.nvmrc`에 고정되어 있으며, `wrangler.toml`의 `[build]` 명령이 `npm run build && node scripts/embed-assets.mjs`를 자동 실행합니다):
   - **Build command**: *(비워 두기 — `wrangler.toml`이 실행)*
   - **Deploy command**: `npx wrangler deploy`
   - **Root directory**: `/`
3. 저장 후 `main`에 푸시될 때마다 자동 빌드·배포됩니다.

### GitHub Actions 자동 배포 (선택)

`main` 브랜치에 푸시하면 [.github/workflows/deploy-worker.yml](.github/workflows/deploy-worker.yml)이 타입체크·테스트·빌드·에셋 번들링 후 Cloudflare Workers에 자동 배포합니다.

1. Cloudflare **My Profile → API Tokens**에서 **Edit Cloudflare Workers** 권한의 API 토큰을 발급합니다.
2. GitHub 저장소 **Settings → Secrets and variables → Actions**에 `CLOUDFLARE_API_TOKEN`(필수, 계정이 여러 개면 `CLOUDFLARE_ACCOUNT_ID` 추가)을 등록합니다.
3. 이후 `main` 푸시 또는 **Actions → Deploy Cloudflare Worker → Run workflow**로 자동 배포됩니다.

- 서버 코드는 `src/server/roomHub.ts`(공통 로직)를 Node(`src/server/coredownServer.ts`)와 Worker(`src/worker/`)가 함께 씁니다.
- 방 저장은 Durable Object 저장소에 합니다. 접속자가 없으면 객체가 내려가고, 방은 다음 접속 때 복원됩니다.
- 로컬에서 Workers 환경을 시험하려면 `npm run dev:worker`.
