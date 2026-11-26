// SKYFERRY HUD: the readouts, the mission card and the lit instruments —
// an attitude indicator, a compass strip, a vertical-speed needle and the
// gear and stall lights, all drawn live from the flight state.
import { msToKt } from './flight.js';

function $(id) { return document.getElementById(id); }

function starsFor(score) {
  const n = Math.max(1, Math.min(5, 1 + Math.floor(score / 400)));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

export class Hud {
  constructor() {
    this.gauges = $('gauges');
    this.gctx = this.gauges.getContext('2d');
    this.bannerTimer = null;
    this.toastTimer = null;
  }

  setMission(mission, craftName) {
    $('missionName').textContent = mission.name;
    $('missionSub').textContent = `${craftName} · ${mission.short}`;
    $('missionObj').textContent = mission.objective;
  }

  update(flight, mission, score, target) {
    $('altVal').textContent = flight.altitudeFt.toLocaleString('en-US');
    $('spdVal').textContent = flight.speedKt;
    $('hdgVal').textContent = String(flight.headingDeg).padStart(3, '0');
    const fuelBar = $('fuelBar');
    fuelBar.firstElementChild.style.width = `${Math.max(0, flight.fuel)}%`;
    fuelBar.classList.toggle('low', flight.fuel < 25);
    $('thrBar').firstElementChild.style.width = `${Math.round(flight.throttle * 100)}%`;
    $('scoreVal').textContent = score;
    $('repVal').textContent = starsFor(score);
    $('windVal').textContent = `WIND ${flight.windKt} KT`;
    if (mission) $('missionProg').textContent = mission.progressText();
    this.drawGauges(flight, target);
  }

  drawGauges(flight, target) {
    const g = this.gctx;
    const W = 420, H = 96;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#160d26';
    g.fillRect(0, 0, W, H);

    // --- Attitude indicator (left, 96x96) ---
    const cx = 48, cy = 48, R = 40;
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
    g.translate(cx, cy);
    g.rotate(-flight.bank);
    const pitchPx = flight.pitch * 55;
    g.fillStyle = '#3a6ea8';
    g.fillRect(-R, -R - pitchPx, R * 2, R + pitchPx);
    g.fillStyle = '#7a5230';
    g.fillRect(-R, -pitchPx, R * 2, R + pitchPx);
    g.strokeStyle = '#fff3dd'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-R, -pitchPx); g.lineTo(R, -pitchPx); g.stroke();
    g.restore();
    // Fixed aircraft symbol over the horizon.
    g.strokeStyle = '#ffd27a'; g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx - 26, cy); g.lineTo(cx - 6, cy); g.moveTo(cx + 6, cy); g.lineTo(cx + 26, cy);
    g.moveTo(cx, cy - 4); g.lineTo(cx, cy + 4);
    g.stroke();
    g.strokeStyle = '#ffb347'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    if (flight.stalled) {
      g.fillStyle = '#ff6b5e';
      g.font = 'bold 11px sans-serif';
      g.textAlign = 'center';
      g.fillText('STALL', cx, cy + R + 12 > H ? H - 4 : cy + R - 2);
    }

    // --- Compass strip (centre, 190px wide) ---
    const stripX = 108, stripW = 190, stripY = 48;
    g.save();
    g.beginPath(); g.rect(stripX, 8, stripW, 80); g.clip();
    const pxPerDeg = stripW / 120;
    const hdg = flight.headingDeg;
    g.fillStyle = '#1d1230';
    g.fillRect(stripX, 8, stripW, 80);
    g.font = '11px monospace';
    g.textAlign = 'center';
    for (let d = -60; d <= 60; d += 5) {
      const deg = (hdg + d + 360) % 360;
      const x = stripX + stripW / 2 + d * pxPerDeg;
      const major = deg % 30 === 0;
      g.strokeStyle = major ? '#fff3dd' : '#8a7a9a';
      g.lineWidth = major ? 2 : 1;
      g.beginPath(); g.moveTo(x, major ? 30 : 38); g.lineTo(x, 48); g.stroke();
      if (major && x > stripX + 14 && x < stripX + stripW - 14) {
        const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg).padStart(3, '0');
        g.fillStyle = '#fff3dd';
        g.fillText(label, x, 24);
      }
    }
    // Target bearing marker (orange diamond at the top of the strip).
    if (target) {
      const bearing = (Math.atan2(target.x - flight.x, -(target.z - flight.z)) * 180) / Math.PI;
      let rel = ((bearing - hdg + 540) % 360) - 180;
      rel = Math.max(-58, Math.min(58, rel));
      const tx = stripX + stripW / 2 + rel * pxPerDeg;
      g.fillStyle = '#ffb347';
      g.beginPath();
      g.moveTo(tx, 52); g.lineTo(tx + 6, 60); g.lineTo(tx, 68); g.lineTo(tx - 6, 60);
      g.closePath(); g.fill();
      g.fillStyle = '#ffb347';
      g.font = '10px monospace';
      g.fillText(target.label, stripX + stripW / 2, 84);
    }
    g.restore();
    // Centre caret.
    g.fillStyle = '#ffb347';
    g.beginPath();
    g.moveTo(stripX + stripW / 2, 48); g.lineTo(stripX + stripW / 2 - 6, 38); g.lineTo(stripX + stripW / 2 + 6, 38);
    g.closePath(); g.fill();

    // --- Vertical speed + lights (right) ---
    const vx = 318;
    g.fillStyle = '#8a7a9a'; g.font = '10px monospace'; g.textAlign = 'left';
    g.fillText('V/S', vx, 20);
    const vs = flight.verticalSpeed * 196.85; // m/s -> ft/min
    g.fillStyle = '#fff3dd'; g.font = 'bold 15px monospace';
    g.fillText(`${vs >= 0 ? '+' : ''}${Math.round(vs)}`, vx, 40);
    g.fillStyle = '#8a7a9a'; g.font = '10px monospace';
    g.fillText('FT/MIN', vx, 54);
    // Gear light: green when down, amber when up.
    g.fillStyle = flight.gearDown ? '#7ddc7d' : '#ffb347';
    g.beginPath(); g.arc(vx + 8, 72, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff3dd'; g.font = '10px monospace';
    g.fillText(flight.gearDown ? 'GEAR DOWN' : 'GEAR UP', vx + 20, 76);
    // Fuel warning.
    if (flight.fuel < 25) {
      g.fillStyle = (Math.floor(performance.now() / 400) % 2) ? '#ff6b5e' : '#ffb347';
      g.font = 'bold 11px monospace';
      g.fillText('LOW FUEL', vx, 92);
    }
  }

  banner(big, small, ms = 2600) {
    $('bannerBig').textContent = big;
    $('bannerSmall').textContent = small || '';
    $('banner').classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => $('banner').classList.remove('show'), ms);
  }

  toast(msg, ms = 3200) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  announce(msg) {
    $('status').textContent = msg;
  }
}
