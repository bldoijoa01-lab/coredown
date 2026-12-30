import { HOTBAR_SLOT_COUNT, type PlayerInputState, type SkillId } from '../../core';
import { isKeyboardMode, setKeyboardMode, type KeyAimKind } from './keyboardAim';

export interface HudHotkeys {
  toggleCrafting: boolean;
  toggleInventory: boolean;
  toggleFullMap: boolean;
  togglePowerOverlay: boolean;
  toggleBuildOverlay: boolean;
  toggleOxygenOverlay: boolean;
  toggleSignalOverlay: boolean;
  toggleFocus: boolean;
  recallPressed: boolean;
  toggleAdvancements: boolean;
  toggleHandbook: boolean;
  pingPressed: boolean;
  helpPressed: boolean;
  ridePressed: boolean;
  escape: boolean;
}

export class BrowserInput {
  private readonly keysDown = new Set<string>();
  private dashQueued = false;
  private skillQueued: SkillId | null = null;
  /** 화면 버튼으로 쓴 기술은 가리키는 곳이 없어 가까운 적을 겨눈다. */
  private skillByTouch = false;
  private interactQueued = false;
  private toggleSetQueued = false;
  private skipBleedoutQueued = false;
  private primaryHeld = false;
  private keyPrimaryHeld = false;
  private keyInteractHeld = false;
  private keyInteractQueued = false;
  /** 마지막으로 걸은 방향. 키보드 조준의 기준이다. */
  private facing = { x: 1, y: 0 };
  /** 키보드 조작 중 마우스가 처음 있던 자리. 손바닥이 스친 정도로는 안 바뀌게 한다. */
  private pointerAnchor: { x: number; y: number } | null = null;
  private primaryPressedQueued = false;
  private primaryPointer: number | null = null;
  private rightHeld = false;
  private touchInteractHeld = false;
  private touchInteractQueued = false;
  private touchMove = { x: 0, y: 0 };
  private touchPrimaryHeld = false;
  /** 화면을 짚은 자리는 짚고 있는 동안만 겨눈다. 떼면 다시 걷는 쪽을 본다(폰·태블릿). */
  private tapQueued = false;
  public touchAim: ((facing: { x: number; y: number }, kind: KeyAimKind, moving: boolean) => { x: number; y: number }) | null = null;
  public get heading(): { x: number; y: number } { return this.facing; }
  private selectedSlot = 0;

  private pointerClientX = 0;
  private pointerClientY = 0;
  private hasPointer = false;

  private readonly hotkeys: HudHotkeys = {
    toggleCrafting: false,
    toggleInventory: false,
    toggleFullMap: false,
    togglePowerOverlay: false,
    toggleBuildOverlay: false,
    toggleOxygenOverlay: false,
    toggleSignalOverlay: false,
    toggleFocus: false,
    recallPressed: false,
    toggleAdvancements: false,
    toggleHandbook: false,
    pingPressed: false,
    helpPressed: false,
    ridePressed: false,
    escape: false,
  };

  private readonly canvas: HTMLCanvasElement;
  private readonly onZoom: (delta: number) => void;
  private readonly onSelectHotbar: (slot: number) => void;
  private readonly onUserGesture?: () => void;
  private readonly cleanupFns: Array<() => void> = [];

  constructor(
    canvas: HTMLCanvasElement,
    onZoom: (delta: number) => void,
    onSelectHotbar: (slot: number) => void,
    onUserGesture?: () => void,
    private readonly captureGameKeys: () => boolean = () => true,
  ) {
    this.canvas = canvas;
    this.onZoom = onZoom;
    this.onSelectHotbar = onSelectHotbar;
    this.onUserGesture = onUserGesture;
    this.bindEvents();
  }

  public syncHotbarSlot(slot: number): void {
    this.selectedSlot = ((slot % HOTBAR_SLOT_COUNT) + HOTBAR_SLOT_COUNT) % HOTBAR_SLOT_COUNT;
  }

  /** 화면 조이스틱·버튼에서 들어오는 입력. */
  public setTouchMove(x: number, y: number): void { this.touchMove = { x, y }; }
  public pressTouchPing(help: boolean): void {
    if (help) this.hotkeys.helpPressed = true;
    else this.hotkeys.pingPressed = true;
  }

  public pressTouchDash(): void { this.dashQueued = true; }
  public pressTouchRide(): void { this.hotkeys.ridePressed = true; }
  public pressTouchSkill(id: SkillId): void { this.skillQueued = id; this.skillByTouch = true; }
  public setTouchPrimary(down: boolean): void {
    if (down && !this.touchPrimaryHeld) this.primaryPressedQueued = true;
    this.touchPrimaryHeld = down;
  }
  public setTouchInteract(down: boolean): void {
    if (down && !this.touchInteractHeld) this.touchInteractQueued = true;
    this.touchInteractHeld = down;
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!target || !(target instanceof HTMLElement)) return false;
    return (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target.isContentEditable
    );
  }

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (this.onUserGesture) this.onUserGesture();
      const code = e.code;
      if (!this.captureGameKeys()) return;

      if (['Space', 'Enter', 'Tab'].includes(code) && e.target instanceof Element &&
          e.target.closest('.raid-report, .fullmap-modal, .raid-report-button, .minimap-wrap, .journal-button, .side-modal:has(.shared-storage-panel)')) return;
      if (code === 'Tab' && document.querySelector('.side-modal > .shared-storage-panel')) return;

      if (this.isTypingTarget(e.target)) {
        if (code === 'Escape' && !e.repeat) {
          this.hotkeys.escape = true;
        }
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'F1', 'F2', 'F3', 'F4'].includes(code) && !(e.target instanceof Element && e.target.closest('dialog, .flight-title, .lobby-card, .flight-crash'))) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          // 상자 화면의 Shift+클릭이 구르기로 이어져 상자에서 멀어지지 않게 한다.
          if (code === 'Space' || !document.querySelector('.side-modal > .shared-storage-panel')) this.dashQueued = true;
        } else if (code === 'KeyF' || code === 'KeyG') {
          if (code === 'KeyF') { this.keyPrimaryHeld = true; this.primaryPressedQueued = true; }
          else { this.keyInteractHeld = true; this.keyInteractQueued = true; }
          this.pointerAnchor = null;
          setKeyboardMode(true);
        } else if (code === 'KeyX' || code === 'KeyZ' || code === 'KeyT' || code === 'KeyY' || code === 'KeyU') {
          this.skillQueued = code === 'KeyX' ? 'slam' : code === 'KeyZ' ? 'rush' : code === 'KeyT' ? 'parry' : code === 'KeyY' ? 'whirl' : 'star';
          this.skillByTouch = false;
        } else if (code === 'KeyJ') {
          this.hotkeys.ridePressed = true;
        } else if (code === 'KeyQ') {
          this.toggleSetQueued = true;
        } else if (code === 'KeyR') {
          this.skipBleedoutQueued = true;
        } else if (code === 'KeyC') {
          this.hotkeys.toggleCrafting = true;
        } else if (code === 'KeyE' || code === 'KeyI' || code === 'Tab') {
          this.hotkeys.toggleInventory = true;
        } else if (code === 'KeyM') {
          this.hotkeys.toggleFullMap = true;
        } else if (code === 'F1') {
          this.hotkeys.togglePowerOverlay = true;
        } else if (code === 'F2') {
          this.hotkeys.toggleBuildOverlay = true;
        } else if (code === 'F3') {
          this.hotkeys.toggleOxygenOverlay = true;
        } else if (code === 'F4') {
          this.hotkeys.toggleSignalOverlay = true;
        } else if (code === 'KeyL') {
          this.hotkeys.toggleAdvancements = true;
        } else if (code === 'KeyB') {
          this.hotkeys.toggleHandbook = true;
        } else if (code === 'KeyH') {
          this.hotkeys.recallPressed = true;
        } else if (code === 'KeyV') {
          this.hotkeys.toggleFocus = true;
        } else if (code === 'KeyN') {
          this.hotkeys.helpPressed = true;
        } else if (code === 'KeyP') {
          this.hotkeys.pingPressed = true;
        } else if (code === 'Escape') {
          this.hotkeys.escape = true;
        } else if (code.startsWith('Digit')) {
          const digit = Number(code.slice(5));
          if (digit >= 1 && digit <= 9) {
            this.selectedSlot = digit - 1;
            this.onSelectHotbar(this.selectedSlot);
          } else if (digit === 0) {
            this.selectedSlot = 9;
            this.onSelectHotbar(9);
          }
        }
      }
      this.keysDown.add(code);
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      this.keysDown.delete(e.code);
      if (e.code === 'KeyF') this.keyPrimaryHeld = false;
      if (e.code === 'KeyG') this.keyInteractHeld = false;
    };

    const onBlur = (): void => {
      this.keysDown.clear();
      this.primaryHeld = false;
      this.primaryPointer = null;
      this.rightHeld = false;
      this.keyPrimaryHeld = false;
      this.keyInteractHeld = false;
      this.touchInteractHeld = false;
      this.touchPrimaryHeld = false;
      this.touchMove = { x: 0, y: 0 };
    };

    const onPointerMove = (e: PointerEvent): void => {
      // 누르고 있는 손가락이 있으면 다른 손가락은 조준을 바꾸지 않는다.
      if (this.primaryPointer !== null && e.pointerId !== this.primaryPointer) return;
      this.pointerClientX = e.clientX;
      this.pointerClientY = e.clientY;
      this.hasPointer = true;
      if (isKeyboardMode()) {
        this.pointerAnchor ??= { x: e.clientX, y: e.clientY };
        if (Math.hypot(e.clientX - this.pointerAnchor.x, e.clientY - this.pointerAnchor.y) > 12) setKeyboardMode(false);
      }
    };

    const onPointerDown = (e: PointerEvent): void => {
      if (this.onUserGesture) this.onUserGesture();
      setKeyboardMode(false);
      this.pointerClientX = e.clientX;
      this.pointerClientY = e.clientY;
      this.hasPointer = true;
      if (e.button === 0) {
        this.primaryHeld = true;
        this.primaryPressedQueued = true;
        this.primaryPointer = e.pointerId;
        this.tapQueued = true;
      } else if (e.button === 1) {
        e.preventDefault();
        this.hotkeys.pingPressed = true;
      } else if (e.button === 2) {
        this.interactQueued = true;
        this.rightHeld = true;
      }
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (e.pointerId === this.primaryPointer && e.button !== 2) {
        this.primaryHeld = false;
        this.primaryPointer = null;
      }
      if (e.button === 2) this.rightHeld = false;
    };

    const onContextMenu = (e: MouseEvent): void => {
      e.preventDefault();
    };

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      if (e.ctrlKey || e.shiftKey) {
        this.onZoom(e.deltaY < 0 ? 0.3 : -0.3);
        return;
      }
      const dir = e.deltaY > 0 ? 1 : -1;
      this.selectedSlot = (this.selectedSlot + dir + HOTBAR_SLOT_COUNT) % HOTBAR_SLOT_COUNT;
      this.onSelectHotbar(this.selectedSlot);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.canvas.addEventListener('pointermove', onPointerMove);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    this.canvas.addEventListener('contextmenu', onContextMenu);
    this.canvas.addEventListener('wheel', onWheel, { passive: false });

    this.cleanupFns.push(
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => window.removeEventListener('blur', onBlur),
      () => this.canvas.removeEventListener('pointermove', onPointerMove),
      () => this.canvas.removeEventListener('pointerdown', onPointerDown),
      () => window.removeEventListener('pointerup', onPointerUp),
      () => window.removeEventListener('pointercancel', onPointerUp),
      () => this.canvas.removeEventListener('contextmenu', onContextMenu),
      () => this.canvas.removeEventListener('wheel', onWheel),
    );
  }

  public poll(
    dt: number,
    screenToWorld: (clientX: number, clientY: number) => { x: number; y: number },
    fallbackAimX: number,
    fallbackAimY: number,
    keyAim?: (facing: { x: number; y: number }, kind: KeyAimKind) => { x: number; y: number },
  ): { input: PlayerInputState; hotkeys: HudHotkeys } {
    let moveX = 0;
    let moveY = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveX -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveX += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveY -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveY += 1;

    if (this.keysDown.has('BracketLeft') || this.keysDown.has('PageUp')) {
      this.onZoom(-2.0 * dt);
    }
    if (this.keysDown.has('BracketRight') || this.keysDown.has('PageDown')) {
      this.onZoom(2.0 * dt);
    }

    if (this.touchMove.x || this.touchMove.y) { moveX = this.touchMove.x; moveY = this.touchMove.y; }

    if (moveX || moveY) this.facing = { x: moveX, y: moveY };
    const kind: KeyAimKind = this.keyInteractQueued || this.keyInteractHeld || this.touchInteractQueued || this.touchInteractHeld ? 'interact'
      : this.skillQueued && this.skillByTouch ? 'skill' : this.keyPrimaryHeld || this.touchPrimaryHeld || this.primaryPressedQueued || this.skillQueued ? 'primary' : 'idle';

    // 버튼을 누르면 화면을 짚은 자리보다 버튼이 먼저다.
    const byButton = this.touchPrimaryHeld || this.touchInteractQueued || this.touchInteractHeld || this.skillByTouch && !!this.skillQueued;
    const tapping = !byButton && (this.primaryPointer !== null || this.tapQueued);
    this.tapQueued = false;
    const aim = this.touchAim && !tapping && !isKeyboardMode() ? this.touchAim(this.facing, kind, !!(moveX || moveY)) : keyAim && isKeyboardMode() ? keyAim(this.facing, kind) : this.hasPointer
      ? screenToWorld(this.pointerClientX, this.pointerClientY)
      : { x: fallbackAimX, y: fallbackAimY };

    const input: PlayerInputState = {
      moveX,
      moveY,
      aimWorldX: aim.x,
      aimWorldY: aim.y,
      dashPressed: this.dashQueued,
      ...(this.skillQueued ? { skillPressed: this.skillQueued } : {}),
      primaryHeld: this.primaryHeld || this.keyPrimaryHeld || this.touchPrimaryHeld,
      primaryPressed: this.primaryPressedQueued,
      interactPressed: this.interactQueued || this.keyInteractQueued || this.touchInteractQueued,
      interactHeld: this.rightHeld || this.keyInteractHeld || this.touchInteractHeld,
      selectedHotbarSlot: this.selectedSlot,
      toggleHotbarSetPressed: this.toggleSetQueued,
      skipBleedoutPressed: this.skipBleedoutQueued,
    };

    this.dashQueued = false;
    this.skillQueued = null;
    this.primaryPressedQueued = false;
    this.touchInteractQueued = false;
    this.interactQueued = false;
    this.keyInteractQueued = false;
    this.toggleSetQueued = false;
    this.skipBleedoutQueued = false;

    const hotkeys: HudHotkeys = { ...this.hotkeys };
    this.hotkeys.toggleCrafting = false;
    this.hotkeys.toggleInventory = false;
    this.hotkeys.toggleFullMap = false;
    this.hotkeys.togglePowerOverlay = false;
    this.hotkeys.toggleBuildOverlay = false;
    this.hotkeys.toggleOxygenOverlay = false;
    this.hotkeys.toggleSignalOverlay = false;
    this.hotkeys.toggleFocus = false;
    this.hotkeys.recallPressed = false;
    this.hotkeys.toggleAdvancements = false;
    this.hotkeys.toggleHandbook = false;
    this.hotkeys.pingPressed = false;
    this.hotkeys.helpPressed = false;
    this.hotkeys.ridePressed = false;
    this.hotkeys.escape = false;

    return { input, hotkeys };
  }

  public dispose(): void {
    for (const fn of this.cleanupFns) {
      fn();
    }
    this.cleanupFns.length = 0;
  }
}
