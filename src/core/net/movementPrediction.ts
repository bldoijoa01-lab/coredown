import type { GameSimulation } from '../simulation/gameSimulation';
import type { PlayerInputState } from '../simulation/playerState';

/**
 * 참가자가 옮겨 갈 수 있는 거리. 1초에 SPEED칸씩 쌓이고 움직인 만큼 줄어든다.
 * 회선이 밀렸다가 위치가 여러 번에 나뉘어 도착해도 그동안 걸은 만큼은 모두 받아들인다.
 */
export const CLAIM_BUDGET = { START: 30, MAX: 75, SPEED: 13 } as const;
export const CLAIM_BLOCKED_SECONDS = 0.5;

/**
 * 협동 참가자의 내 캐릭터를 입력 즉시 움직인다.
 * 서버는 참가자가 보낸 위치를 따라오고, 강제로 옮겼을 때만 moveEpoch를 올려 참가자 화면을 되돌린다.
 */
export class MovementPredictor {
  public predict(sim: GameSimulation, input: PlayerInputState, dt: number): void {
    const p = sim.player;
    if (p.lifeState !== 'alive') {
      delete input.claimX;
      delete input.claimY;
      return;
    }
    sim.predictMovement(input, dt);
    input.claimX = p.x;
    input.claimY = p.y;
    input.claimEpoch = p.moveEpoch;
  }

  /** 서버 상태를 덮어쓴 뒤에도 내 위치와 구르기는 화면에서 먼저 계산한 값을 유지한다. */
  public reconcile(sim: GameSimulation, applyServerState: () => void): void {
    const before = sim.player;
    const local = {
      x: before.x, y: before.y, layer: before.layer, epoch: before.moveEpoch, aim: before.aimAngleRad, moving: before.isMoving,
      dashTimer: before.dashTimer, dashCooldownTimer: before.dashCooldownTimer, rushTimer: before.rushTimer, rushCooldown: before.rushCooldown, alive: before.lifeState === 'alive',
    };
    applyServerState();
    const p = sim.player;
    if (!local.alive || p.lifeState !== 'alive' || p.layer !== local.layer || p.moveEpoch !== local.epoch) return;
    p.x = local.x;
    p.y = local.y;
    p.aimAngleRad = local.aim;
    p.isMoving = local.moving;
    p.dashTimer = local.dashTimer;
    p.dashCooldownTimer = local.dashCooldownTimer;
    p.rushTimer = local.rushTimer;
    p.rushCooldown = local.rushCooldown;
  }
}
