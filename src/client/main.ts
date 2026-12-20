import './ui/styles.css';
import { LocalTransport, type GameSimulation } from '../core';
import { SoundFx } from './audio/soundFx';
import { BrowserInput } from './input/browserInput';
import { PixiRenderer } from './render/pixiRenderer';
import { Stage1Hud } from './ui/hud';

async function bootstrap(): Promise<void> {
  const gameRoot = document.getElementById('game-root');
  const hudRoot = document.getElementById('hud-root');
  if (!gameRoot || !hudRoot) {
    throw new Error('Missing #game-root or #hud-root containers.');
  }

  let currentSeed = (Date.now() & 0x7fffffff) || 2026;
  const transport = new LocalTransport(currentSeed, 256);
  const renderer = new PixiRenderer();
  const sfx = new SoundFx();
  await renderer.init(gameRoot, transport.getSimulation());

  let simUnsubs: Array<() => void> = [];
  let hud: Stage1Hud;

  const wireSimEvents = (sim: GameSimulation): void => {
    for (const unsub of simUnsubs) unsub();
    simUnsubs = [
      sim.onToast((msg) => hud.showToast(msg)),
      sim.onWaveWarningStarted(() => sfx.playWarningSiren()),
      sim.onMeleeSwing(() => sfx.playMelee()),
      sim.onShot((ev) => sfx.playShot(ev.source === 'turret')),
      sim.onExplosion(() => sfx.playExplosion()),
      sim.onCorePulse(() => sfx.playCorePulse()),
    ];
  };

  hud = new Stage1Hud(
    hudRoot,
    transport,
    () => {
      currentSeed = (currentSeed + 1337) & 0x7fffffff;
      const nextSim = transport.resetSeed(currentSeed);
      renderer.bindSimulation(nextSim);
      input.syncHotbarSlot(0);
      wireSimEvents(nextSim);
      hud.forceRefresh();
      hud.showToast(`새 행성 시드 ${currentSeed} 착륙! [기지 코어 키트]를 원하는 위치에 설치하세요.`, 3.2);
    },
    {
      isEffectsEnabled: () => renderer.atmosphere.effectsEnabled,
      toggleEffects: () => {
        renderer.atmosphere.effectsEnabled = !renderer.atmosphere.effectsEnabled;
      },
      getTimeModeLabel: () => renderer.atmosphere.getTimeModeLabel(),
      getTimeShortLabel: () => renderer.atmosphere.getTimeLabel(),
      cycleTimeMode: () => {
        renderer.atmosphere.cycleTimeMode();
      },
      isRainEnabled: () => renderer.atmosphere.rainEnabled,
      toggleRain: () => {
        renderer.atmosphere.rainEnabled = !renderer.atmosphere.rainEnabled;
      },
    },
  );

  const input = new BrowserInput(
    renderer.canvas,
    (delta) => renderer.adjustZoom(delta),
    (slot) => transport.requestSelectHotbar(slot),
    () => sfx.unlock(),
  );

  wireSimEvents(transport.getSimulation());
  hud.showToast(`행성 시드 ${currentSeed} 착륙! 기지 위치를 정하고 코어를 설치하세요.`, 3.5);

  let lastTime = performance.now();
  const loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    const sim = transport.getSimulation();
    const { input: frameInput, hotkeys } = input.poll(
      dt,
      (cx, cy) => renderer.screenToWorld(cx, cy),
      sim.player.x + 1,
      sim.player.y,
    );

    if (hotkeys.toggleCrafting || hotkeys.toggleInventory) hud.toggleMenu();
    if (hotkeys.toggleHelp) hud.toggleHelp();
    if (hotkeys.escape) hud.closePanels();

    transport.sendInput(frameInput);
    transport.tick(dt, renderer.atmosphere.isNight());

    renderer.render(dt, frameInput.aimWorldX, frameInput.aimWorldY);
    hud.update(dt);

    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

bootstrap().catch((err) => {
  console.error('Coredown bootstrap failed:', err);
});
