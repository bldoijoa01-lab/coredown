import { GamePhase, getObjectDefinition, type GameSimulation, type RaidReportEntry } from '../../../core';
import { raidMapLabel } from './shared';
import { HudBanner } from './banner';

/** 습격 뒤 보고. */
export abstract class HudRaidReport extends HudBanner {
  protected hideRaidReport(): void {
    this.reportPanel.hidden = true;
    this.reportButton.setAttribute('aria-expanded', 'false');
  }

  protected renderRaidReport(sim: GameSimulation): void {
    const report = sim.latestRaidReport;
    const warningDirection = raidMapLabel(sim);
    const mapLabel = warningDirection ? `전체 지도 열기 (M) · ${warningDirection}` : '전체 지도 열기 (M)';
    if (this.minimapButton.getAttribute('aria-label') !== mapLabel) this.minimapButton.setAttribute('aria-label', mapLabel);
    const combat = sim.threat.isWarningActive || sim.enemies.some(e => !e.isNestGuard && !e.nightRoamer);
    this.reportButton.hidden = !report || combat || sim.phase !== GamePhase.ActiveDefense;
    if (this.reportButton.hidden && !this.reportPanel.hidden) this.hideRaidReport();
    if (!report) { this.renderedReportWave = null; return; }
    if (this.renderedReportWave === report.wave) return;
    this.renderedReportWave = report.wave;

    const categories = ([
      ['structure', '파괴된 구조물'], ['wire', '끊긴 전선'], ['ammo', '탄약이 빈 포탑'],
    ] as const).filter(([kind]) => kind === 'structure' || (kind === 'wire' ? false : false));
    const wave = document.createElement('p');
    wave.className = 'raid-report-wave';
    wave.textContent = sim.nights ? '지난 습격 · 방어 완료' : `${report.wave}차 습격 · 방어 완료`;
    this.reportBody.replaceChildren(wave);
    if (!report.entries.length) {
      const empty = document.createElement('p');
      empty.textContent = '복구할 피해 없음';
      this.reportBody.append(empty);
      return;
    }
    for (const [kind, title] of categories) {
      const entries = report.entries.filter(entry => entry.kind === kind);
      const heading = document.createElement('h3');
      heading.textContent = `${title} · ${entries.length}`;
      this.reportBody.append(heading);
      if (!entries.length) continue;
      const list = document.createElement('ul');
      for (const entry of entries) {
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.className = 'hud-control';
        const label = this.raidEntryLabel(entry);
        const position = `${entry.coord.x}, ${entry.coord.y}`;
        button.textContent = `${label} · (${position}) →`;
        button.setAttribute('aria-label', `${label} (${position}) 지도에서 보기`);
        button.onclick = () => {
          this.focusMap(entry.coord, `${label} · (${position})`);
        };
        li.append(button);
        list.append(li);
      }
      this.reportBody.append(list);
    }
  }

  protected raidEntryLabel(entry: RaidReportEntry): string {
    if (entry.kind === 'structure') return getObjectDefinition(entry.object).displayName;
    if (entry.kind === 'ammo') return '포탑 재보급';
    return entry.reason === 'fuse' ? '퓨즈 차단' : entry.reason === 'overload' ? '과부하 단선' : '파괴된 전선';
  }
}
