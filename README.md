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

- 서버 코드는 `src/server/roomHub.ts`(공통 로직)를 Node(`src/server/coredownServer.ts`)와 Worker(`src/worker/`)가 함께 씁니다.
- 방 저장은 Durable Object 저장소에 합니다. 접속자가 없으면 객체가 내려가고, 방은 다음 접속 때 복원됩니다.
- 로컬에서 Workers 환경을 시험하려면 `npm run dev:worker`.
