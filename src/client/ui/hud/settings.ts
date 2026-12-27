import { DIFFICULTY_MODIFIERS, type GameSimulation } from '../../../core';
import { getHudIconUrl } from '../pixelUiSprites';
import { HudRadio } from './radio';

/** 게임 메뉴의 설정. */
export abstract class HudSettings extends HudRadio {
  protected renderSettings(sim: GameSimulation, visualSig: string): void {
    const vc = this.visualControls;
    const code = this.transport.roomCode;
    const sig = `${code ?? ''}|${sim.difficulty}|${sim.hardcore ? 1 : 0}|${visualSig}`;
    if (sig === this.lastSettingsSig) return;
    this.lastSettingsSig = sig;
    const box = this.settingsElement;
    box.innerHTML = '';
    const info = document.createElement('p');
    info.textContent = `난이도 ${DIFFICULTY_MODIFIERS[sim.difficulty].label}${sim.hardcore ? ' · 하드코어' : ''}${code ? ` · 방 코드 ${code}` : ''}`;
    box.appendChild(info);
    if (vc) {
      const overlayRow = document.createElement('div');
      overlayRow.className = 'overlay-row';

      const pwrOvBtn = document.createElement('button');
      pwrOvBtn.className = `btn ${vc.isPowerOverlayEnabled() ? 'btn-active' : ''}`;
      pwrOvBtn.setAttribute('aria-pressed', String(vc.isPowerOverlayEnabled()));
      pwrOvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayPower')}" width="12" height="12" alt="" />전력 F1`;
      pwrOvBtn.addEventListener('click', () => {
        vc.togglePowerOverlay();
        this.forceRefresh();
      });

      const bldOvBtn = document.createElement('button');
      bldOvBtn.className = `btn ${vc.isBuildOverlayEnabled() ? 'btn-active' : ''}`;
      bldOvBtn.setAttribute('aria-pressed', String(vc.isBuildOverlayEnabled()));
      bldOvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayBuild')}" width="12" height="12" alt="" />영역 F2`;
      bldOvBtn.addEventListener('click', () => {
        vc.toggleBuildOverlay();
        this.forceRefresh();
      });

      const o2OvBtn = document.createElement('button');
      o2OvBtn.className = `btn ${vc.isOxygenOverlayEnabled() ? 'btn-active' : ''}`;
      o2OvBtn.setAttribute('aria-pressed', String(vc.isOxygenOverlayEnabled()));
      o2OvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayO2')}" width="12" height="12" alt="" />산소 F3`;
      o2OvBtn.addEventListener('click', () => {
        vc.toggleOxygenOverlay();
        this.forceRefresh();
      });

      const signalBtn = document.createElement('button'); signalBtn.className = `btn ${vc.isSignalOverlayEnabled() ? 'btn-active' : ''}`; signalBtn.textContent = '신호 F4';
      signalBtn.setAttribute('aria-pressed', String(vc.isSignalOverlayEnabled()));
      signalBtn.addEventListener('click', () => { vc.toggleSignalOverlay(); this.forceRefresh(); });
      overlayRow.append(...([]), bldOvBtn, ...([]), signalBtn);
      box.appendChild(overlayRow);

      const visualRow = document.createElement('div');
      visualRow.className = 'visual-row';

      const qualityBtn = document.createElement('button');
      qualityBtn.className = 'btn';
      qualityBtn.textContent = `그래픽 품질: ${vc.getQualityLabel()}`;
      qualityBtn.addEventListener('click', () => {
        vc.cycleQuality();
        this.forceRefresh();
      });

      visualRow.append(qualityBtn);
      box.appendChild(visualRow);

      if (vc.isSfxEnabled && vc.toggleSfx && vc.isBgmEnabled && vc.toggleBgm) {
        const audioRow = document.createElement('div');
        audioRow.className = 'visual-row';
        const sfxOn = vc.isSfxEnabled();
        const bgmOn = vc.isBgmEnabled();

        const sfxBtn = document.createElement('button');
        sfxBtn.className = `btn ${sfxOn ? 'btn-active' : ''}`;
        sfxBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('audio')}" alt="" />효과음 ${sfxOn ? 'ON' : 'OFF'}`;
        sfxBtn.addEventListener('click', () => {
          vc.toggleSfx!();
          this.forceRefresh();
        });

        const bgmBtn = document.createElement('button');
        bgmBtn.className = `btn ${bgmOn ? 'btn-active' : ''}`;
        bgmBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('audio')}" alt="" />BGM ${bgmOn ? 'ON' : 'OFF'}`;
        bgmBtn.addEventListener('click', () => {
          vc.toggleBgm!();
          this.forceRefresh();
        });

        audioRow.append(sfxBtn, bgmBtn);
        if (vc.isVoiceEnabled && vc.toggleVoice) {
          const on = vc.isVoiceEnabled(), voice = document.createElement('button');
          voice.className = `btn ${on ? 'btn-active' : ''}`; voice.textContent = `나레이션 ${on ? 'ON' : 'OFF'}`; voice.setAttribute('aria-pressed', String(on));
          voice.addEventListener('click', () => { vc.toggleVoice!(); this.forceRefresh(); });
          audioRow.append(voice);
        }
        box.appendChild(audioRow);
      }
    }
  }
}
