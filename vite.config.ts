import { defineConfig, type Plugin } from 'vite';
import { CoredownServer } from './src/server/coredownServer';

function coredownWsPlugin(): Plugin {
  return {
    name: 'coredown-ws-server',
    configureServer(viteServer) {
      if (!viteServer.httpServer) return;
      const wsServer = new CoredownServer({ dataDir: '.coredown-saves' });
      viteServer.middlewares.use('/api/account', (req, res) => wsServer.handleAccount(req, res));
      wsServer.attachToHttpServer(viteServer.httpServer as unknown as Parameters<CoredownServer['attachToHttpServer']>[0], '/ws');
      viteServer.httpServer.once('close', () => {
        void wsServer.close();
      });
    },
  };
}

export default defineConfig({
  plugins: [coredownWsPlugin()],
  server: {
    host: '0.0.0.0',
    allowedHosts: ['.e2b.app'],
    port: 5173,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
    // 3D 시험 화면은 따로 떨어진 페이지라 게임을 여는 속도에 영향을 주지 않는다.
    rollupOptions: { input: ['index.html', '3d.html'] },
  },
});
