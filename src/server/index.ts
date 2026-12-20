import { CoredownServer } from './coredownServer';

const port = Number(process.env.PORT || 8787);
const dataDir = process.env.COREDOWN_DATA_DIR || '.coredown-saves';

const server = new CoredownServer({ dataDir });
server
  .listen(port, '0.0.0.0')
  .then((boundPort) => {
    console.log(`[Coredown Server] WebSocket & WebRTC signaling listening on port ${boundPort} (dataDir: ${dataDir})`);
  })
  .catch((err) => {
    console.error('[Coredown Server] Failed to start:', err);
    process.exit(1);
  });
