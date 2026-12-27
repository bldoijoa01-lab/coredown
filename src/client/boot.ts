import { retryBoot } from './appUpdate';
import { loading } from './loading/loadingScreen';

// 로딩 화면을 먼저 띄우고, 큰 게임 파일은 그 뒤에 받는다.
loading.reach(0.45);
import('./main').catch((error: unknown) => {
  console.error('Coredown failed to load:', error);
  if (retryBoot()) return;
  loading.hide();
  const message = document.createElement('div'), again = document.createElement('button');
  // 게임의 모양 파일도 못 받았을 수 있어 여기서 직접 꾸민다.
  message.setAttribute('role', 'alert');
  message.style.cssText = 'position:fixed;inset:0;z-index:10001;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#101820;color:#d6eee6;font:15px system-ui';
  again.textContent = '다시 불러오기'; again.style.cssText = 'padding:10px 18px;font:inherit;cursor:pointer';
  again.onclick = () => window.location.reload();
  message.append('게임을 불러오지 못했어요.', again);
  document.body.append(message);
});
