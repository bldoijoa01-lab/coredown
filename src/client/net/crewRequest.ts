import type { HostToClientMessage, SignalMessage } from '../../core';
import type { CrewRoomView } from '../../core/net/crew';
import { defaultWsUrl } from './webSocketTransport';

type CrewRequest = Extract<SignalMessage, { type: 'crew_list' | 'crew_create' | 'crew_edit' }>;

/** 방 목록을 묻거나 바꾸는 한 번짜리 요청. 로그인 정보는 이 사이트의 서버에만 보낸다. */
export function crewRequest(request: CrewRequest): Promise<readonly CrewRoomView[]> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(defaultWsUrl());
    const done = (finish: () => void) => { clearTimeout(timer); finish(); socket.close(); };
    const fail = () => done(() => reject(new Error('서버에 연결하지 못했어요.')));
    const timer = setTimeout(fail, 8000);
    socket.addEventListener('open', () => socket.send(JSON.stringify(request)));
    socket.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as HostToClientMessage;
      if (msg.type === 'crew_rooms') done(() => resolve(msg.rooms));
      else if (msg.type === 'error') done(() => reject(new Error(msg.message)));
    });
    socket.addEventListener('error', fail);
    socket.addEventListener('close', fail);
  });
}
