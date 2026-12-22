import type { GameSimulation } from '../simulation/gameSimulation';
import type { PlayerInputState } from '../simulation/playerState';

/** 서버와 이만큼 벌어지면 부활·강제 이동으로 보고 서버 위치를 따른다. */
export const PREDICTION_SNAP_TILES = 4;

/**
 * 협동 참가자의 내 캐릭터를 입력 즉시 움직인다.
 * 서버는 늦게 따라오며, 무리 없는 위치면 참가자가 보낸 위치를 받아들인다.
 */
export class MovementPredictor {
  private idleSeconds = 0;

  public predict(sim: GameSimulation, input: PlayerInputState, dt: number): void {
    const p = sim.player;
    if (p.lifeState !== 'alive') {
      delete input.claimX;
      delete input.claimY;
      return;
    }
    sim.predictMovement(input, dt);
    this.idleSeconds = p.isMoving ? 0 : this.idleSeconds + dt;
    input.claimX = p.x;
    input.claimY = p.y;
  }

  /** 서버 상태를 덮어쓴 뒤에도 내 위치와 구르기는 화면에서 먼저 계산한 값을 유지한다. */
  public reconcile(sim: GameSimulation, applyServerState: () => void): void {
    const before = sim.player;
    const local = {
      x: before.x, y: before.y, layer: before.layer, aim: before.aimAngleRad, moving: before.isMoving,
      dashTimer: before.dashTimer, dashCooldownTimer: before.dashCooldownTimer, alive: before.lifeState === 'alive',
    };
    applyServerState();
    const p = sim.player;
    const gap = Math.hypot(p.x - local.x, p.y - local.y);
    if (!local.alive || p.lifeState !== 'alive' || p.layer !== local.layer || gap > PREDICTION_SNAP_TILES) return;
    // 멈춘 지 한참인데도 어긋나 있으면 서버가 받지 않은 위치이므로 천천히 맞춘다.
    const pull = this.idleSeconds > 0.8 && gap > 0.05 ? 0.2 : 0;
    p.x = local.x + (p.x - local.x) * pull;
    p.y = local.y + (p.y - local.y) * pull;
    p.aimAngleRad = local.aim;
    p.isMoving = local.moving;
    p.dashTimer = local.dashTimer;
    p.dashCooldownTimer = local.dashCooldownTimer;
  }
}
