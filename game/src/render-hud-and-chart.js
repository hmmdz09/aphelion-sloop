// Diegetic brass-and-obsidian observatory HUD, live Expedition Discovery Log, Astrolabe Sector Chart, and Drydock Refit bay.
import { RING_TIERS, computeJumpRouteCost } from './sector-generation.js';
import { SHIPYARD_REFITS } from './shipyard-upgrades.js';
import { VIEWPORT_HEIGHT, VIEWPORT_WIDTH } from './seeded-rng.js';

export function renderDiegeticHud(ctx, gameState, pointer, regions) {
  const { ship, vesselStats, currentSystem: sys } = gameState;

  // 1. Top Observatory Telemetry Bar (0..62)
  ctx.fillStyle = 'rgba(10, 18, 28, 0.94)';
  ctx.fillRect(0, 0, VIEWPORT_WIDTH, 62);
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 62);
  ctx.lineTo(VIEWPORT_WIDTH, 62);
  ctx.stroke();

  // Current system & depth multiplier badge
  const tierInfo = RING_TIERS[sys.ring - 1];
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  const modeTag = gameState.mode === 'surface' && gameState.activeSurface
    ? `SURFACE: ${gameState.activeSurface.planet.name.toUpperCase()}`
    : `SYSTEM: ${sys.name.toUpperCase()}`;
  ctx.fillText(modeTag, 18, 25);

  ctx.fillStyle = sys.ring >= 3 ? '#f5cb6c' : '#3ed0c4';
  ctx.font = '11px "Consolas", monospace';
  ctx.fillText(`${tierInfo.label} (${tierInfo.yieldMultiplier.toFixed(1)}x Yield)`, 18, 46);

  // Propellant Gauge
  drawGaugeBlock(ctx, {
    x: 318,
    w: 215,
    label: ship.scoopingRate > 0 ? `PROPELLANT (+${ship.scoopingRate.toFixed(1)}/s)` : 'PROPELLANT FUEL',
    valueText: `${Math.round(ship.fuel)} / ${vesselStats.maxFuel} u`,
    ratio: ship.fuel / vesselStats.maxFuel,
    fillColor: ship.fuel < 26 ? '#ef6445' : '#3ed0c4',
  });

  // Hull Integrity Gauge
  drawGaugeBlock(ctx, {
    x: 548,
    w: 158,
    label: 'VESSEL HULL',
    valueText: `${Math.round(ship.hull)} / ${vesselStats.maxHull}`,
    ratio: ship.hull / vesselStats.maxHull,
    fillColor: ship.hull < 35 ? '#ef6445' : '#9be8b0',
  });

  // Perihelion Surge Clock
  const solRatio = Math.min(1, gameState.solsElapsed / gameState.maxSols);
  drawGaugeBlock(ctx, {
    x: 720,
    w: 196,
    label: 'PERIHELION WINDOW',
    valueText: `Sol ${gameState.solsElapsed.toFixed(1)} / ${gameState.maxSols}`,
    ratio: 1 - solRatio,
    fillColor: solRatio > 0.78 ? '#ef6445' : '#d4a243',
  });

  // Isotope Cores, Survey Data & Wayfinder Steles summary
  ctx.fillStyle = '#132232';
  ctx.strokeStyle = 'rgba(212, 162, 67, 0.55)';
  ctx.lineWidth = 1;
  ctx.fillRect(932, 8, 334, 46);
  ctx.strokeRect(932, 8, 334, 46);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '10px "Consolas", monospace';
  ctx.fillText('ISOTOPE CORES', 944, 23);
  ctx.fillText('CARTOGRAPHY DATA', 1044, 23);
  ctx.fillText('STELES', 1188, 23);

  ctx.font = 'bold 15px "Consolas", monospace';
  ctx.fillStyle = '#ef6445';
  ctx.fillText(`${gameState.isotopeCores}`, 944, 43);
  ctx.fillStyle = '#f2ead8';
  ctx.fillText(`${gameState.surveyData} bits`, 1044, 43);
  ctx.fillStyle = '#f5cb6c';
  ctx.fillText(`${gameState.stelesFound.size} / 3`, 1188, 43);

  // 2. Right-side Persistent Expedition Discovery Log (when in space or surface mode)
  if (gameState.mode === 'space' || gameState.mode === 'surface') {
    renderDiscoveryLogPanel(ctx, gameState);
  }

  // 3. Discovery Landed Banner (center-top celebratory card)
  if (gameState.discoveryBanner && gameState.discoveryBanner.timer > 0) {
    renderDiscoveryBanner(ctx, gameState.discoveryBanner);
  }

  // 4. Bottom Interactive Action Strip (742..800)
  renderBottomActionStrip(ctx, gameState, pointer, regions);

  // 5. Modal overlays: Title Briefing, Sector Astrolabe Chart & Refit, Pause, or Expedition Finale
  if (gameState.mode === 'chart') {
    renderSectorAstrolabeChart(ctx, gameState, pointer, regions);
  } else if (gameState.screen === 'title') {
    renderTitleOverlay(ctx, gameState, pointer, regions);
  } else if (gameState.screen === 'paused') {
    renderPauseOverlay(ctx, pointer, regions);
  } else if (gameState.screen === 'ended') {
    renderExpeditionFinale(ctx, gameState, pointer, regions);
  }
}

function drawGaugeBlock(ctx, { x, w, label, valueText, ratio, fillColor }) {
  ctx.fillStyle = '#132232';
  ctx.strokeStyle = 'rgba(184, 196, 208, 0.28)';
  ctx.lineWidth = 1;
  ctx.fillRect(x, 8, w, 46);
  ctx.strokeRect(x, 8, w, 46);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '10px "Consolas", monospace';
  ctx.fillText(label, x + 10, 22);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 12px "Consolas", monospace';
  ctx.fillText(valueText, x + w - 10, 22);

  ctx.fillStyle = '#070d14';
  ctx.fillRect(x + 10, 31, w - 20, 12);
  ctx.fillStyle = fillColor;
  ctx.fillRect(x + 10, 31, Math.max(0, Math.min(1, ratio)) * (w - 20), 12);
}

export function renderDiscoveryLogPanel(ctx, gameState) {
  const px = 958;
  const py = 74;
  const pw = 310;
  const ph = 656;

  ctx.fillStyle = 'rgba(10, 18, 28, 0.90)';
  ctx.strokeStyle = 'rgba(212, 162, 67, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeRect(px, py, pw, ph);

  // Header
  ctx.fillStyle = '#132232';
  ctx.fillRect(px + 1, py + 1, pw - 2, 36);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5cb6c';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillText('EXPEDITION DISCOVERY LOG', px + 12, py + 23);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '11px "Consolas", monospace';
  ctx.fillText(`${gameState.discoveryLog.length} entries`, px + pw - 12, py + 23);

  // Objective tracker box
  ctx.fillStyle = 'rgba(19, 34, 50, 0.85)';
  ctx.fillRect(px + 10, py + 46, pw - 20, 56);
  ctx.strokeStyle = 'rgba(62, 208, 196, 0.42)';
  ctx.strokeRect(px + 10, py + 46, pw - 20, 56);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#3ed0c4';
  ctx.font = 'bold 11px "Consolas", monospace';
  const nextGoal = gameState.stelesFound.size < 3
    ? `MISSION: DECODE WAYFINDER STELES (${gameState.stelesFound.size}/3)`
    : gameState.apexHarmonized
      ? 'MISSION COMPLETE: CHOIR HARMONIZED'
      : 'APEX UNLOCKED: JUMP TO THE QUIET CHOIR';
  ctx.fillText(nextGoal, px + 18, py + 64);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '11px "Trebuchet MS", sans-serif';
  const subHint = gameState.mode === 'surface'
    ? 'Drive Scarab-4 east & hold Space to drill.'
    : 'Scan worlds [E], land rover [F], chart jumps [M].';
  ctx.fillText(subHint, px + 18, py + 84);

  // Log entries (or honest informative empty state per R-27)
  const entries = gameState.discoveryLog.slice(0, 6);
  if (entries.length === 0) {
    ctx.fillStyle = '#b8c4d0';
    ctx.font = '12px "Trebuchet MS", sans-serif';
    ctx.fillText('No anomalies logged yet.', px + 16, py + 136);
    ctx.fillText('Press [E] to emit a harmonic scan', px + 16, py + 156);
    ctx.fillText('wave and reveal nearby worlds.', px + 16, py + 176);
    return;
  }

  let cursorY = py + 112;
  for (const item of entries) {
    if (cursorY + 90 > py + ph - 6) break;
    ctx.fillStyle = item.highlight ? 'rgba(28, 44, 58, 0.92)' : 'rgba(16, 28, 42, 0.85)';
    ctx.strokeStyle = item.kind === 'relic' ? '#f5cb6c' : item.kind === 'surface' ? '#3ed0c4' : 'rgba(184, 196, 208, 0.25)';
    ctx.lineWidth = 1;
    ctx.fillRect(px + 10, cursorY, pw - 20, 88);
    ctx.strokeRect(px + 10, cursorY, pw - 20, 88);

    ctx.textAlign = 'left';
    ctx.fillStyle = item.kind === 'relic' ? '#f5cb6c' : '#f2ead8';
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    ctx.fillText(truncateText(item.title, 28), px + 18, cursorY + 18);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#b8c4d0';
    ctx.font = '10px "Consolas", monospace';
    ctx.fillText(`Sol ${item.sol.toFixed(1)}`, px + pw - 18, cursorY + 18);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#b8c4d0';
    ctx.font = '11px "Trebuchet MS", sans-serif';
    ctx.fillText(truncateText(item.location, 36), px + 18, cursorY + 35);

    ctx.fillStyle = '#8ef0e6';
    ctx.font = '10px "Consolas", monospace';
    drawWrappedLines(ctx, item.effect, px + 18, cursorY + 53, pw - 34, 14, 2);

    cursorY += 94;
  }
}

function renderDiscoveryBanner(ctx, banner) {
  const bx = 26;
  const by = 74;
  const bw = 512;
  const bh = 88;

  ctx.save();
  ctx.fillStyle = 'rgba(12, 22, 34, 0.94)';
  ctx.strokeStyle = banner.isApex ? '#fff0c2' : '#f5cb6c';
  ctx.lineWidth = 2;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeRect(bx, by, bw, bh);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5cb6c';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillText(banner.title, bx + 16, by + 24);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 11px "Consolas", monospace';
  ctx.fillText(banner.yieldText, bx + 16, by + 46);

  ctx.fillStyle = '#3ed0c4';
  ctx.font = '12px "Trebuchet MS", sans-serif';
  ctx.fillText(banner.consequenceText, bx + 16, by + 69);
  ctx.restore();
}

function renderBottomActionStrip(ctx, gameState, pointer, regions) {
  const barY = 742;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.95)';
  ctx.fillRect(0, barY, VIEWPORT_WIDTH, VIEWPORT_HEIGHT - barY);
  ctx.strokeStyle = 'rgba(212, 162, 67, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, barY);
  ctx.lineTo(VIEWPORT_WIDTH, barY);
  ctx.stroke();

  const canLand = gameState.mode === 'space'
    && gameState.ship.nearestPlanet
    && gameState.ship.nearestDist <= gameState.ship.nearestPlanet.radius + 95;
  const canAscend = gameState.mode === 'surface';

  const buttons = [
    {
      id: 'btn-scan',
      x: 16,
      w: 186,
      label: gameState.mode === 'surface' ? '[SPACE] CORE DRILL' : '[E] HARMONIC SCAN',
      action: { type: 'scan' },
      disabled: gameState.mode === 'space' && gameState.scanCooldownTimer > 0,
      accent: false,
    },
    {
      id: 'btn-land',
      x: 212,
      w: 222,
      label: canAscend ? '[F] LAUNCH TO ORBIT' : canLand ? `[F] LAND ON ${gameState.ship.nearestPlanet.name.split(' ')[0].toUpperCase()}` : '[F] APPROACH WORLD TO LAND',
      action: { type: 'land_or_ascend' },
      disabled: !canLand && !canAscend,
      accent: canLand || canAscend,
    },
    {
      id: 'btn-chart',
      x: 444,
      w: 248,
      label: gameState.mode === 'chart' ? '[M] RETURN TO FLIGHT' : '[M] ASTROLABE CHART & REFITS',
      action: { type: 'toggle_chart' },
      disabled: false,
      accent: gameState.mode === 'chart',
    },
    {
      id: 'btn-pause',
      x: 702,
      w: 136,
      label: gameState.screen === 'paused' ? '[P] RESUME' : '[P] PAUSE',
      action: { type: 'pause_or_close' },
      disabled: false,
      accent: false,
    },
    {
      id: 'btn-audio',
      x: 848,
      w: 146,
      label: gameState.audioMuted ? '[V] AUDIO: OFF' : '[V] AUDIO: ON',
      action: { type: 'toggle_mute' },
      disabled: false,
      accent: false,
    },
  ];

  for (const btn of buttons) {
    drawInteractiveButton(ctx, {
      id: btn.id,
      x: btn.x,
      y: barY + 7,
      w: btn.w,
      h: 44,
      label: btn.label,
      disabled: btn.disabled,
      accent: btn.accent,
      action: btn.action,
      pointer,
      regions,
    });
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '11px "Consolas", monospace';
  const steerHint = gameState.mode === 'surface'
    ? 'A/D Drive · W Jump · Space Drill'
    : 'W Thrust · A/D Turn · S Retro-Brake';
  ctx.fillText(steerHint, VIEWPORT_WIDTH - 16, barY + 33);
}

export function renderSectorAstrolabeChart(ctx, gameState, pointer, regions) {
  ctx.fillStyle = 'rgba(7, 13, 20, 0.96)';
  ctx.fillRect(0, 62, VIEWPORT_WIDTH, 680);

  // Left pane: 16-System Concentric Astrolabe Star Chart
  const cx = 415;
  const cy = 404;
  const chartScale = 0.86;

  ctx.fillStyle = '#0b1520';
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.5;
  ctx.fillRect(18, 76, 792, 652);
  ctx.strokeRect(18, 76, 792, 652);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5cb6c';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText('GLASS SHOALS ASTROLABE CHART · ROUTE & FUEL PLANNER', 34, 104);
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '12px "Trebuchet MS", sans-serif';
  ctx.fillText('Outer rings multiply survey yield up to 5.0x. Decode 3 Ring-III Wayfinder Steles to unlock The Quiet Choir.', 34, 124);

  // Concentric depth tier rings with non-colliding diagonal pill badges
  const ringRadii = [
    { r: 122, label: 'RING I · 1.0x', angle: -0.78 },
    { r: 222, label: 'RING II · 2.1x SQUALLS', angle: -0.68 },
    { r: 325, label: 'RING III · 3.4x STELES', angle: -0.52 },
  ];
  for (const rr of ringRadii) {
    ctx.strokeStyle = 'rgba(212, 162, 67, 0.24)';
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy + 16, rr.r * chartScale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const lx = cx + Math.cos(rr.angle) * rr.r * chartScale;
    const ly = cy + 16 + Math.sin(rr.angle) * rr.r * chartScale;
    ctx.font = '10px "Consolas", monospace';
    const tw = ctx.measureText(rr.label).width + 10;
    ctx.fillStyle = 'rgba(11, 21, 32, 0.88)';
    ctx.fillRect(lx - tw / 2, ly - 10, tw, 15);
    ctx.fillStyle = '#d4a243';
    ctx.textAlign = 'center';
    ctx.fillText(rr.label, lx, ly + 1);
  }

  // Jump links
  const sysById = new Map(gameState.atlas.systems.map((s) => [s.id, s]));
  for (const [idA, idB] of gameState.atlas.jumpLinks) {
    const a = sysById.get(idA);
    const b = sysById.get(idB);
    if (!a.unlocked || !b.unlocked) continue;
    ctx.strokeStyle = 'rgba(184, 196, 208, 0.17)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + a.chartX * chartScale, cy + 16 + a.chartY * chartScale);
    ctx.lineTo(cx + b.chartX * chartScale, cy + 16 + b.chartY * chartScale);
    ctx.stroke();
  }

  const selectedSys = sysById.get(gameState.selectedChartSystemId) || gameState.currentSystem;
  const routeCost = computeJumpRouteCost(gameState.currentSystem, selectedSys, gameState.vesselStats);

  // Plotted jump vector from current system to selected system
  if (selectedSys.id !== gameState.currentSystem.id && selectedSys.unlocked) {
    const x0 = cx + gameState.currentSystem.chartX * chartScale;
    const y0 = cy + 16 + gameState.currentSystem.chartY * chartScale;
    const x1 = cx + selectedSys.chartX * chartScale;
    const y1 = cy + 16 + selectedSys.chartY * chartScale;
    const affordable = routeCost.inRange && gameState.ship.fuel >= routeCost.fuelCost;

    ctx.strokeStyle = affordable ? '#3ed0c4' : '#ef6445';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // System nodes (clickable!)
  for (const sys of gameState.atlas.systems) {
    if (!sys.unlocked) continue;
    const nx = cx + sys.chartX * chartScale;
    const ny = cy + 16 + sys.chartY * chartScale;
    const isCurrent = sys.id === gameState.currentSystem.id;
    const isSelected = sys.id === selectedSys.id;

    regions.push({
      id: `sys-${sys.id}`,
      x: nx - 22,
      y: ny - 22,
      w: 44,
      h: 44,
      disabled: false,
      action: { type: 'select_chart_system', systemId: sys.id },
    });

    if (isCurrent || isSelected) {
      ctx.strokeStyle = isCurrent ? '#3ed0c4' : '#f5cb6c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(nx, ny, 15, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = sys.charted || sys.visited ? sys.starColor : '#5e7387';
    ctx.beginPath();
    ctx.arc(nx, ny, sys.isApex ? 10 : 7.5, 0, Math.PI * 2);
    ctx.fill();

    if (sys.hasDepot) {
      ctx.strokeStyle = '#3ed0c4';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(nx - 10, ny - 10, 20, 20);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = isCurrent ? '#3ed0c4' : isSelected ? '#f5cb6c' : '#f2ead8';
    ctx.font = isCurrent || isSelected ? 'bold 11px "Trebuchet MS", sans-serif' : '11px "Trebuchet MS", sans-serif';
    const displayName = sys.charted || sys.visited || sys.ring === 1 ? sys.name : `Uncharted R${sys.ring}`;
    ctx.fillText(displayName, nx, ny + 23);

    if (sys.steleIndex && (sys.charted || sys.visited)) {
      const done = gameState.stelesFound.has(sys.steleIndex);
      ctx.fillStyle = done ? '#9be8b0' : '#f5cb6c';
      ctx.font = 'bold 9px "Consolas", monospace';
      ctx.fillText(done ? 'STELE DECODED' : `STELE ${sys.steleIndex}`, nx, ny - 16);
    }
  }

  // Route Decision Bar inside bottom of chart panel
  ctx.fillStyle = '#132232';
  ctx.strokeStyle = 'rgba(62, 208, 196, 0.5)';
  ctx.fillRect(32, 650, 764, 66);
  ctx.strokeRect(32, 650, 764, 66);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillText(`TARGET: ${selectedSys.name.toUpperCase()} (Ring ${selectedSys.ring}${selectedSys.hasDepot ? ' · Fuel Depot' : ''})`, 46, 673);

  if (selectedSys.id === gameState.currentSystem.id) {
    ctx.fillStyle = '#3ed0c4';
    ctx.font = '12px "Consolas", monospace';
    ctx.fillText('SV Meridiana is currently in orbit here. Click any other star to plot a route.', 46, 698);
  } else {
    const fuelAfter = Math.round(gameState.ship.fuel - routeCost.fuelCost);
    const marginText = fuelAfter >= 28 ? `SAFE (${fuelAfter}u left)` : fuelAfter >= 0 ? `LOW (${fuelAfter}u left)` : 'NO FUEL';
    ctx.fillStyle = fuelAfter >= 28 ? '#8ef0e6' : '#ef6445';
    ctx.font = '11px "Consolas", monospace';
    ctx.fillText(
      `${routeCost.distanceLy} ly · -${routeCost.fuelCost}u Fuel · +${routeCost.solCost} Sols · Storm -${routeCost.stormDamage} · ${marginText}`,
      46,
      698,
    );

    const canJump = routeCost.inRange && gameState.ship.fuel >= routeCost.fuelCost;
    drawInteractiveButton(ctx, {
      id: 'btn-engage-jump',
      x: 612,
      y: 661,
      w: 172,
      h: 44,
      label: canJump ? '[ENTER] HYPER-JUMP' : routeCost.inRange ? 'NEED MORE FUEL' : 'OUT OF JUMP RANGE',
      disabled: !canJump,
      accent: canJump,
      action: { type: 'execute_jump', systemId: selectedSys.id },
      pointer,
      regions,
    });
  }

  // Right pane: Drydock Ship & Scarab-4 Rover Refits (824..1262)
  const rx = 824;
  const rw = 438;
  ctx.fillStyle = '#0b1520';
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.5;
  ctx.fillRect(rx, 76, rw, 652);
  ctx.strokeRect(rx, 76, rw, 652);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5cb6c';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText('KEEL DRYDOCK · SHIP & ROVER REFITS', rx + 16, 104);
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '11px "Consolas", monospace';
  ctx.fillText(`Available: ${gameState.isotopeCores} Isotope Cores  ·  ${gameState.surveyData} Survey Data`, rx + 16, 124);

  let cardY = 138;
  for (const refit of SHIPYARD_REFITS) {
    const installed = gameState.installedRefits.has(refit.id);
    const canAfford = !installed && gameState.isotopeCores >= refit.costCores && gameState.surveyData >= refit.costData;

    ctx.fillStyle = installed ? 'rgba(26, 54, 56, 0.85)' : '#132232';
    ctx.strokeStyle = installed ? '#9be8b0' : canAfford ? '#3ed0c4' : 'rgba(184, 196, 208, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(rx + 14, cardY, rw - 28, 92);
    ctx.strokeRect(rx + 14, cardY, rw - 28, 92);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    ctx.fillText(`[${refit.slotKey}] ${refit.name}`, rx + 24, cardY + 21);

    ctx.fillStyle = '#d4a243';
    ctx.font = '10px "Consolas", monospace';
    ctx.fillText(`${refit.target}  ·  Cost: ${refit.costCores} Cores + ${refit.costData} Data`, rx + 24, cardY + 38);

    ctx.fillStyle = '#b8c4d0';
    ctx.font = '11px "Trebuchet MS", sans-serif';
    drawWrappedLines(ctx, refit.summary, rx + 24, cardY + 56, rw - 168, 15, 2);

    drawInteractiveButton(ctx, {
      id: `refit-${refit.id}`,
      x: rx + rw - 134,
      y: cardY + 38,
      w: 108,
      h: 44,
      label: installed ? 'INSTALLED' : canAfford ? `FIT [${refit.slotKey}]` : 'LOCKED',
      disabled: installed || !canAfford,
      accent: canAfford,
      action: { type: 'buy_refit', refitId: refit.id },
      pointer,
      regions,
    });

    cardY += 97;
  }
}

function renderTitleOverlay(ctx, gameState, pointer, regions) {
  const pw = 650;
  const ph = 370;
  const px = (VIEWPORT_WIDTH - 310 - pw) * 0.5 + 24;
  const py = (VIEWPORT_HEIGHT - ph) * 0.5;

  ctx.fillStyle = 'rgba(9, 16, 26, 0.94)';
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 2;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeRect(px, py, pw, ph);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5cb6c';
  ctx.font = 'bold 12px "Consolas", monospace';
  ctx.fillText('OBSERVATORY EXPEDITION BRIEFING · 54.0 SOL WINDOW', px + 32, py + 38);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.fillText('APHELION SLOOP', px + 32, py + 76);
  ctx.fillStyle = '#3ed0c4';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText('Ship & Rover Survey of the Glass Shoals', px + 32, py + 102);

  const lines = [
    'Command the catamaran survey cutter SV Meridiana and 6-wheel rover Scarab-4.',
    '1. Emit Harmonic Scan Pulses [E] in orbit to locate cryo-fuel and ancient relics.',
    '2. Land on alien worlds [F] and drive Scarab-4 across terrain to drill core veins.',
    '3. Plot fuel-and-Sol routes [M] into Rings II and III (up to 3.4x survey yield).',
    '4. Excavate all 3 Wayfinder Steles before Sol 54.0 to triangulate The Quiet Choir.',
  ];
  ctx.fillStyle = '#f2ead8';
  ctx.font = '14px "Trebuchet MS", sans-serif';
  lines.forEach((line, idx) => {
    ctx.fillText(line, px + 32, py + 144 + idx * 28);
  });

  drawInteractiveButton(ctx, {
    id: 'btn-launch-expedition',
    x: px + 32,
    y: py + 300,
    w: 280,
    h: 48,
    label: 'LAUNCH SURVEY EXPEDITION [ENTER]',
    disabled: false,
    accent: true,
    action: { type: 'confirm' },
    pointer,
    regions,
  });

  if (gameState.bestScore > 0) {
    ctx.fillStyle = '#d4a243';
    ctx.font = 'bold 13px "Consolas", monospace';
    ctx.fillText(`BEST CARTOGRAPHY: ${gameState.bestScore} bits`, px + 334, py + 329);
  }
}

function renderPauseOverlay(ctx, pointer, regions) {
  const pw = 420;
  const ph = 210;
  const px = (VIEWPORT_WIDTH - pw) * 0.5;
  const py = (VIEWPORT_HEIGHT - ph) * 0.5;

  ctx.fillStyle = 'rgba(9, 16, 26, 0.94)';
  ctx.strokeStyle = '#3ed0c4';
  ctx.lineWidth = 2;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeRect(px, py, pw, ph);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
  ctx.fillText('CHRONOMETER PAUSED', px + pw / 2, py + 56);
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '14px "Trebuchet MS", sans-serif';
  ctx.fillText('Orbital drift and Perihelion Sol timer are held.', px + pw / 2, py + 92);

  drawInteractiveButton(ctx, {
    id: 'btn-resume-play',
    x: px + 90,
    y: py + 132,
    w: 240,
    h: 46,
    label: 'RESUME EXPEDITION [P]',
    disabled: false,
    accent: true,
    action: { type: 'pause_or_close' },
    pointer,
    regions,
  });
}

export function renderExpeditionFinale(ctx, gameState, pointer, regions) {
  const pw = 620;
  const ph = 350;
  const px = (VIEWPORT_WIDTH - pw) * 0.5;
  const py = (VIEWPORT_HEIGHT - ph) * 0.5;

  ctx.fillStyle = 'rgba(9, 16, 26, 0.96)';
  ctx.strokeStyle = gameState.apexHarmonized ? '#f5cb6c' : '#ef6445';
  ctx.lineWidth = 2.2;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeRect(px, py, pw, ph);

  ctx.textAlign = 'left';
  ctx.fillStyle = gameState.apexHarmonized ? '#9be8b0' : '#ef6445';
  ctx.font = 'bold 13px "Consolas", monospace';
  ctx.fillText(gameState.endReasonLabel, px + 32, py + 42);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
  const headline = gameState.apexHarmonized
    ? 'THE QUIET CHOIR HARMONIZED'
    : 'EXPEDITION LOG TRANSMITTED';
  ctx.fillText(headline, px + 32, py + 78);

  const visitedCount = gameState.atlas.systems.filter((s) => s.visited).length;
  const summaryLines = [
    `Final Cartography Data: ${gameState.surveyData} bits (Best: ${gameState.bestScore} bits)`,
    `Systems Charted & Visited: ${visitedCount} / ${gameState.atlas.systems.length}   ·   Wayfinder Steles: ${gameState.stelesFound.size} / 3`,
    `Drydock Refits Installed: ${gameState.installedRefits.size} / 6   ·    Logged Discoveries: ${gameState.discoveryLog.length}`,
    `Elapsed Time: Sol ${gameState.solsElapsed.toFixed(1)} of ${gameState.maxSols}`,
  ];

  ctx.fillStyle = '#f2ead8';
  ctx.font = '14px "Consolas", monospace';
  summaryLines.forEach((line, idx) => {
    ctx.fillText(line, px + 32, py + 126 + idx * 32);
  });

  drawInteractiveButton(ctx, {
    id: 'btn-new-voyage',
    x: px + 32,
    y: py + 276,
    w: 270,
    h: 48,
    label: 'BEGIN NEW SURVEY VOYAGE [R]',
    disabled: false,
    accent: true,
    action: { type: 'restart_if_over' },
    pointer,
    regions,
  });
}

function drawInteractiveButton(ctx, { id, x, y, w, h, label, disabled, accent, action, pointer, regions }) {
  regions.push({ id, x, y, w, h, disabled, action });
  const hovered = !disabled && pointer.hoveredId === id;
  const active = hovered && pointer.down;

  if (disabled) {
    ctx.fillStyle = 'rgba(19, 30, 42, 0.55)';
    ctx.strokeStyle = 'rgba(184, 196, 208, 0.22)';
  } else if (active) {
    ctx.fillStyle = accent ? '#c88f2e' : '#1f4959';
    ctx.strokeStyle = '#fff5cc';
  } else if (hovered) {
    ctx.fillStyle = accent ? '#e0aa42' : '#245869';
    ctx.strokeStyle = '#f2ead8';
  } else {
    ctx.fillStyle = accent ? '#204b57' : '#132232';
    ctx.strokeStyle = accent ? '#3ed0c4' : '#d4a243';
  }

  ctx.lineWidth = hovered ? 2 : 1.3;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.textAlign = 'center';
  ctx.fillStyle = disabled ? '#6c7c8c' : active && accent ? '#070d14' : '#f2ead8';
  ctx.font = 'bold 11px "Consolas", monospace';
  ctx.fillText(label, x + w / 2, y + h / 2 + 4);
}

function truncateText(str, maxLen) {
  return str.length <= maxLen ? str : `${str.slice(0, maxLen - 1)}…`;
}

function drawWrappedLines(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '';
  let drawn = 0;
  for (let i = 0; i < words.length; i += 1) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + drawn * lineHeight);
      drawn += 1;
      line = words[i];
      if (drawn >= maxLines - 1) {
        const rest = words.slice(i).join(' ');
        ctx.fillText(rest, x, y + drawn * lineHeight);
        return;
      }
    } else {
      line = test;
    }
  }
  if (line && drawn < maxLines) {
    ctx.fillText(line, x, y + drawn * lineHeight);
  }
}
