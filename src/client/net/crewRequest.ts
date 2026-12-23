import type { HostToClientMessage, SignalMessage } from '../../core';
import type { CrewRoomView, OpenRoomView } from '../../core/net/crew';
import { defaultWsUrl } from './webSocketTransport';

type CrewRequest = Extract<SignalMessage, { type: 'crew_list' | 'crew_create' | 'crew_edit' }>;

export interface CrewRooms {
  /** 내가 만들었거나 들어가 본 방. */
  readonly rooms: readonly CrewRoomView[];
  /** 그 밖에 누구나 들어갈 수 있는 방. */
  readonly open: readonly OpenRoomView[];
}

/** 방 목록을 묻거나 바꾸는 한 번짜리 요청. 로그인 정보는 이 사이트의 서버에만 보낸다. */
export function crewRequest(request: CrewRequest): Promise<CrewRooms> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(defaultWsUrl());
    const done = (finish: () => void) => { clearTimeout(timer); finish(); socket.close(); };
    const fail = () => done(() => reject(new Error('서버에 연결하지 못했어요.')));
    const timer = setTimeout(fail, 8000);
    socket.addEventListener('open', () => socket.send(JSON.stringify(request)));
    socket.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as HostToClientMessage;
      if (msg.type === 'crew_rooms') done(() => resolve({ rooms: msg.rooms, open: msg.open ?? [] }));
      else if (msg.type === 'error') done(() => reject(new Error(msg.message)));
    });
    socket.addEventListener('error', fail);
    socket.addEventListener('close', fail);
  });
}
