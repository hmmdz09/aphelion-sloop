// Observatory HUD, persistent Expedition Log, 24-System Astrolabe Sector Chart with Perihelion Surge front, and 3-Way Discovery Decision Modal.
import {
  SECTOR_RING_TIERS,
  computePerihelionSurgeRadius,
  computeSafeReturnEnvelope,
  evaluateRouteFuelAndSolTradeoff,
} from './sector-atlas-and-routes.js';
import { DRYDOCK_REFIT_MODULES } from './drydock-ship-refits.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './seeded-prng.js';

export function renderObservatoryHud(ctx, gameState, pointer, regions) {
  const { ship, vesselStats, currentSystem: sys } = gameState;

  // 1. Top Observatory Telemetry Bar (0..62)
  ctx.fillStyle = 'rgba(9, 17, 27, 0.95)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, 62);
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 62);
  ctx.lineTo(CANVAS_WIDTH, 62);
  ctx.stroke();

  const tierInfo = SECTOR_RING_TIERS[sys.ring - 1];
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  const headerTitle = gameState.mode === 'surface' && gameState.activeSurface
    ? `SURFACE: ${gameState.activeSurface.planet.name.toUpperCase()}`
    : `SYSTEM: ${sys.name.toUpperCase()}`;
  ctx.fillText(headerTitle, 18, 25);

  ctx.fillStyle = sys.ring >= 3 ? '#fad275' : '#3ed0c4';
  ctx.font = '11px "Consolas", monospace';
  ctx.fillText(`${tierInfo.label} (${tierInfo.yieldMultiplier.toFixed(1)}x Yield)`, 18, 46);

  drawTelemetryGauge(ctx, {
    x: 318,
    w: 215,
    label: ship.scoopingRate > 0 ? `PROPELLANT (+${ship.scoopingRate.toFixed(1)}/s)` : 'PROPELLANT FUEL',
    valueText: `${Math.round(ship.fuel)} / ${vesselStats.maxFuel} u`,
    ratio: ship.fuel / vesselStats.maxFuel,
    fillColor: ship.fuel < 28 ? '#ef6445' : '#3ed0c4',
  });

  drawTelemetryGauge(ctx, {
    x: 548,
    w: 158,
    label: 'VESSEL HULL',
    valueText: `${Math.round(ship.hull)} / ${vesselStats.maxHull}`,
    ratio: ship.hull / vesselStats.maxHull,
    fillColor: ship.hull < 35 ? '#ef6445' : '#9be8b0',
  });

  const solRatio = Math.min(1, gameState.solsElapsed / gameState.maxSols);
  drawTelemetryGauge(ctx, {
    x: 720,
    w: 196,
    label: 'PERIHELION SURGE',
    valueText: `Sol ${gameState.solsElapsed.toFixed(1)} / ${gameState.maxSols}`,
    ratio: 1 - solRatio,
    fillColor: solRatio > 0.76 ? '#ef6445' : '#d4a243',
  });

  ctx.fillStyle = '#132232';
  ctx.strokeStyle = 'rgba(212, 162, 67, 0.58)';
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
  ctx.fillStyle = '#fad275';
  ctx.fillText(`${gameState.stelesFound.size} / 3`, 1188, 43);

  // 2. Persistent Expedition Discovery Log on right (x: 958..1268)
  if (gameState.mode === 'space' || gameState.mode === 'surface') {
    renderExpeditionLogPanel(ctx, gameState);
  }

  // 3. Discovery Banner when no modal is blocking
  if (!gameState.pendingDiscoveryModal && gameState.discoveryBanner && gameState.discoveryBanner.timer > 0) {
    renderDiscoveryToast(ctx, gameState.discoveryBanner);
  }

  // 4. Bottom Action Strip
  renderBottomControlBar(ctx, gameState, pointer, regions);

  // 5. Overlays & Modals
  if (gameState.pendingDiscoveryModal) {
    renderDiscoveryDecisionModal(ctx, gameState.pendingDiscoveryModal, pointer, regions);
  } else if (gameState.mode === 'chart') {
    renderAstrolabeSectorChart(ctx, gameState, pointer, regions);
  } else if (gameState.screen === 'title') {
    renderBriefingTitleCard(ctx, gameState, pointer, regions);
  } else if (gameState.screen === 'paused') {
    renderPauseDialog(ctx, pointer, regions);
  } else if (gameState.screen === 'ended') {
    renderFinaleSummaryCard(ctx, gameState, pointer, regions);
  }
}

function drawTelemetryGauge(ctx, { x, w, label, valueText, ratio, fillColor }) {
  ctx.fillStyle = '#132232';
  ctx.strokeStyle = 'rgba(184, 196, 208, 0.30)';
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

export function renderExpeditionLogPanel(ctx, gameState) {
  const px = 958;
  const py = 72;
  const pw = 310;
  const ph = 660;

  ctx.fillStyle = 'rgba(10, 18, 28, 0.92)';
  ctx.strokeStyle = 'rgba(212, 162, 67, 0.58)';
  ctx.lineWidth = 1.4;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeRect(px, py, pw, ph);

  ctx.fillStyle = '#132232';
  ctx.fillRect(px + 1, py + 1, pw - 2, 36);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fad275';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillText('EXPEDITION DISCOVERY LOG', px + 12, py + 23);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '11px "Consolas", monospace';
  ctx.fillText(`${gameState.discoveryLog.length} finds`, px + pw - 12, py + 23);

  ctx.fillStyle = 'rgba(19, 34, 50, 0.88)';
  ctx.fillRect(px + 10, py + 44, pw - 20, 54);
  ctx.strokeStyle = 'rgba(62, 208, 196, 0.45)';
  ctx.strokeRect(px + 10, py + 44, pw - 20, 54);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#3ed0c4';
  ctx.font = 'bold 11px "Consolas", monospace';
  const missionHeader = gameState.stelesFound.size < 3
    ? `TRIANGULATE STELES (${gameState.stelesFound.size}/3 FOUND)`
    : gameState.apexHarmonized
      ? 'CHOIR ENGINE HARMONIZED'
      : 'APEX VAULT OPEN: JUMP TO QUIET CHOIR';
  ctx.fillText(missionHeader, px + 18, py + 62);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '11px "Trebuchet MS", sans-serif';
  const hint = gameState.mode === 'surface'
    ? 'Drive Scarab-4 east & hold Space to drill.'
    : 'Scan [E], land rover [F], plot 24-star chart [M].';
  ctx.fillText(hint, px + 18, py + 82);

  const items = gameState.discoveryLog.slice(0, 5);
  if (items.length === 0) {
    ctx.fillStyle = '#b8c4d0';
    ctx.font = '12px "Trebuchet MS", sans-serif';
    ctx.fillText('No discoveries logged yet.', px + 16, py + 134);
    ctx.fillText('Press [E] to emit a harmonic scan', px + 16, py + 154);
    ctx.fillText('wave and reveal nearby worlds.', px + 16, py + 174);
    return;
  }

  let cy = py + 108;
  for (const item of items) {
    if (cy + 96 > py + ph - 6) break;
    ctx.fillStyle = item.highlight ? 'rgba(26, 44, 58, 0.94)' : 'rgba(15, 27, 40, 0.88)';
    ctx.strokeStyle = item.kind === 'relic' ? '#fad275' : item.kind === 'surface' ? '#3ed0c4' : 'rgba(184, 196, 208, 0.25)';
    ctx.lineWidth = 1.1;
    ctx.fillRect(px + 10, cy, pw - 20, 92);
    ctx.strokeRect(px + 10, cy, pw - 20, 92);

    ctx.textAlign = 'left';
    ctx.fillStyle = item.kind === 'relic' ? '#fad275' : '#f2ead8';
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    ctx.fillText(clipLine(item.title, 28), px + 18, cy + 18);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#b8c4d0';
    ctx.font = '10px "Consolas", monospace';
    ctx.fillText(`Sol ${item.sol.toFixed(1)}`, px + pw - 18, cy + 18);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#b8c4d0';
    ctx.font = '11px "Trebuchet MS", sans-serif';
    ctx.fillText(clipLine(item.location, 36), px + 18, cy + 35);

    ctx.fillStyle = '#8ef0e6';
    ctx.font = '10px "Consolas", monospace';
    drawWordWrapped(ctx, item.effect, px + 18, cy + 53, pw - 34, 14, 2);

    cy += 98;
  }
}

export function renderDiscoveryDecisionModal(ctx, modal, pointer, regions) {
  ctx.fillStyle = 'rgba(5, 10, 16, 0.76)';
  ctx.fillRect(0, 62, 958, 680);

  const mw = 860;
  const mh = 540;
  const mx = 49;
  const my = 128;

  ctx.fillStyle = 'rgba(10, 19, 30, 0.97)';
  ctx.strokeStyle = '#fad275';
  ctx.lineWidth = 2.2;
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeRect(mx, my, mw, mh);

  // Top specimen blueprint & spectral resonance header
  ctx.fillStyle = '#132436';
  ctx.fillRect(mx + 2, my + 2, mw - 4, 132);

  // Procedural Astrolabe Specimen Blueprint diagram on left of modal header
  const gx = mx + 76;
  const gy = my + 68;
  ctx.save();
  ctx.translate(gx, gy);
  ctx.strokeStyle = '#fad275';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#3ed0c4';
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
    ctx.lineTo(Math.cos(a) * 42, Math.sin(a) * 42);
  }
  ctx.stroke();
  ctx.fillStyle = '#fad275';
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fad275';
  ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
  ctx.fillText(modal.title, mx + 144, my + 38);

  ctx.fillStyle = '#b8c4d0';
  ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillText(modal.subtitle, mx + 144, my + 64);

  ctx.fillStyle = '#8ef0e6';
  ctx.font = 'bold 12px "Consolas", monospace';
  ctx.fillText(modal.baseYieldText, mx + 144, my + 90);

  // Harmonic Spectral Signature Waveform
  ctx.strokeStyle = '#3ed0c4';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let x = 0; x <= 264; x += 6) {
    const wy = my + 114 + Math.sin(x * 0.09) * 8 * Math.cos(x * 0.025);
    if (x === 0) ctx.moveTo(mx + 144 + x, wy);
    else ctx.lineTo(mx + 144 + x, wy);
  }
  ctx.stroke();
  ctx.fillStyle = '#fad275';
  ctx.font = 'bold 11px "Consolas", monospace';
  ctx.fillText('RESONANCE LOCKED · SELECT PROTOCOL [1-3]:', mx + 428, my + 118);

  // 3 Interactive Tactical Consequence Cards
  let cardY = my + 152;
  for (const opt of modal.options) {
    const cx = mx + 26;
    const cw = mw - 52;
    const ch = 114;

    ctx.fillStyle = '#122233';
    ctx.strokeStyle = opt.slot === 2 ? '#fad275' : '#3ed0c4';
    ctx.lineWidth = 1.5;
    ctx.fillRect(cx, cardY, cw, ch);
    ctx.strokeRect(cx, cardY, cw, ch);

    ctx.textAlign = 'left';
    ctx.fillStyle = opt.slot === 2 ? '#fad275' : '#3ed0c4';
    ctx.font = 'bold 11px "Consolas", monospace';
    ctx.fillText(`PROTOCOL ${opt.keyLabel} · ${opt.tag}`, cx + 20, cardY + 26);

    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    ctx.fillText(opt.title, cx + 20, cardY + 52);

    ctx.fillStyle = '#b8c4d0';
    ctx.font = '13px "Trebuchet MS", sans-serif';
    drawWordWrapped(ctx, opt.summary, cx + 20, cardY + 78, cw - 220, 18, 2);

    drawActionButton(ctx, {
      id: `modal-choice-${opt.slot}`,
      x: cx + cw - 178,
      y: cardY + 34,
      w: 156,
      h: 46,
      label: `APPLY ${opt.keyLabel}`,
      disabled: false,
      accent: opt.slot === 2,
      action: { type: 'resolve_discovery_choice', slot: opt.slot },
      pointer,
      regions,
    });

    cardY += 124;
  }
}

export function renderAstrolabeSectorChart(ctx, gameState, pointer, regions) {
  ctx.fillStyle = 'rgba(6, 12, 19, 0.97)';
  ctx.fillRect(0, 62, CANVAS_WIDTH, 680);

  const cx = 414;
  const cy = 412;
  const chartScale = 0.84;

  ctx.fillStyle = '#0a1420';
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.5;
  ctx.fillRect(18, 74, 792, 656);
  ctx.strokeRect(18, 74, 792, 656);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fad275';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText('24-SYSTEM GLASS SHOALS ASTROLABE · SURGE & FUEL ROUTE PLANNER', 34, 102);
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '12px "Trebuchet MS", sans-serif';
  ctx.fillText('Outrun the expanding Perihelion Surge. Outer rings pay up to 5.0x Data; 3 Steles triangulate The Quiet Choir.', 34, 122);

  // Expanding Fiery Perihelion Solar Surge Hazard Disk!
  const surgeRad = computePerihelionSurgeRadius(gameState.solsElapsed, gameState.maxSols);
  const sGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, surgeRad * chartScale);
  sGrad.addColorStop(0, 'rgba(239, 100, 69, 0.24)');
  sGrad.addColorStop(0.75, 'rgba(239, 100, 69, 0.12)');
  sGrad.addColorStop(1, 'rgba(239, 100, 69, 0.02)');
  ctx.fillStyle = sGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, surgeRad * chartScale, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(239, 100, 69, 0.72)';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, surgeRad * chartScale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#ef6445';
  ctx.font = 'bold 10px "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`PERIHELION SURGE FRONT (SOL ${gameState.solsElapsed.toFixed(1)})`, cx, cy + surgeRad * chartScale + 13);

  // Concentric depth tier rings
  const ringDefs = [
    { r: 115, label: 'RING I · 1.0x', angle: -0.78 },
    { r: 218, label: 'RING II · 2.2x RIFT', angle: -0.66 },
    { r: 325, label: 'RING III · 3.6x STELES', angle: -0.50 },
  ];
  for (const rd of ringDefs) {
    ctx.strokeStyle = 'rgba(212, 162, 67, 0.24)';
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, rd.r * chartScale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const lx = cx + Math.cos(rd.angle) * rd.r * chartScale;
    const ly = cy + Math.sin(rd.angle) * rd.r * chartScale;
    ctx.font = '10px "Consolas", monospace';
    const tw = ctx.measureText(rd.label).width + 10;
    ctx.fillStyle = 'rgba(10, 20, 32, 0.90)';
    ctx.fillRect(lx - tw / 2, ly - 10, tw, 15);
    ctx.fillStyle = '#d4a243';
    ctx.textAlign = 'center';
    ctx.fillText(rd.label, lx, ly + 1);
  }

  const sysById = new Map(gameState.atlas.systems.map((s) => [s.id, s]));
  for (const [idA, idB] of gameState.atlas.jumpLinks) {
    const a = sysById.get(idA);
    const b = sysById.get(idB);
    if (!a.unlocked || !b.unlocked) continue;
    ctx.strokeStyle = 'rgba(184, 196, 208, 0.16)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + a.chartX * chartScale, cy + a.chartY * chartScale);
    ctx.lineTo(cx + b.chartX * chartScale, cy + b.chartY * chartScale);
    ctx.stroke();
  }

  const selectedSys = sysById.get(gameState.selectedChartSystemId) || gameState.currentSystem;
  const routeCost = evaluateRouteFuelAndSolTradeoff(gameState.currentSystem, selectedSys, gameState.vesselStats, surgeRad);
  const fuelAfter = Math.round(gameState.ship.fuel - routeCost.fuelCost);
  const returnEnv = computeSafeReturnEnvelope(gameState.atlas, selectedSys, fuelAfter, gameState.vesselStats);

  // Plotted jump vector
  if (selectedSys.id !== gameState.currentSystem.id && selectedSys.unlocked) {
    const x0 = cx + gameState.currentSystem.chartX * chartScale;
    const y0 = cy + gameState.currentSystem.chartY * chartScale;
    const x1 = cx + selectedSys.chartX * chartScale;
    const y1 = cy + selectedSys.chartY * chartScale;
    const canJump = routeCost.inRange && gameState.ship.fuel >= routeCost.fuelCost;

    ctx.strokeStyle = canJump ? '#3ed0c4' : '#ef6445';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Clickable 24 star system nodes
  for (const sys of gameState.atlas.systems) {
    if (!sys.unlocked) continue;
    const nx = cx + sys.chartX * chartScale;
    const ny = cy + sys.chartY * chartScale;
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
      ctx.strokeStyle = isCurrent ? '#3ed0c4' : '#fad275';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(nx, ny, 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = sys.charted || sys.visited ? sys.starColor : '#586f84';
    ctx.beginPath();
    ctx.arc(nx, ny, sys.isApex ? 9.5 : 6.8, 0, Math.PI * 2);
    ctx.fill();

    if (sys.hasDepot) {
      ctx.strokeStyle = '#3ed0c4';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(nx - 9, ny - 9, 18, 18);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = isCurrent ? '#3ed0c4' : isSelected ? '#fad275' : '#e6dfd0';
    ctx.font = isCurrent || isSelected ? 'bold 10px "Trebuchet MS", sans-serif' : '10px "Trebuchet MS", sans-serif';
    const label = sys.charted || sys.visited || sys.ring === 1 ? sys.name : `Uncharted R${sys.ring}`;
    ctx.fillText(label, nx, ny + 20);

    if (sys.steleIndex && (sys.charted || sys.visited)) {
      const done = gameState.stelesFound.has(sys.steleIndex);
      ctx.fillStyle = done ? '#9be8b0' : '#fad275';
      ctx.font = 'bold 9px "Consolas", monospace';
      ctx.fillText(done ? 'STELE OK' : `STELE ${sys.steleIndex}`, nx, ny - 15);
    }
  }

  // Bottom Route Trade-Off & Return-Margin Decision Bar
  ctx.fillStyle = '#132232';
  ctx.strokeStyle = 'rgba(62, 208, 196, 0.55)';
  ctx.fillRect(32, 650, 764, 68);
  ctx.strokeRect(32, 650, 764, 68);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillText(`ROUTE TO: ${selectedSys.name.toUpperCase()} (Ring ${selectedSys.ring} · ${SECTOR_RING_TIERS[selectedSys.ring - 1].yieldMultiplier.toFixed(1)}x Yield)`, 46, 673);

  if (selectedSys.id === gameState.currentSystem.id) {
    ctx.fillStyle = '#3ed0c4';
    ctx.font = '12px "Consolas", monospace';
    ctx.fillText('SV Meridiana is in orbit here. Select any star node to inspect fuel, Sols, and return safety.', 46, 699);
  } else {
    const safetyLabel = fuelAfter < 0
      ? 'NO FUEL'
      : returnEnv.safe
        ? `SAFE (${fuelAfter}u left, depot reachable)`
        : `ONE-WAY RISK (${fuelAfter}u left)`;
    ctx.fillStyle = fuelAfter >= 0 && returnEnv.safe ? '#8ef0e6' : '#ef6445';
    ctx.font = '11px "Consolas", monospace';
    ctx.fillText(
      `${routeCost.distanceLy} ly · -${routeCost.fuelCost}u Fuel · +${routeCost.solCost} Sols · Storm -${routeCost.stormDamage} · ${safetyLabel}`,
      46,
      699,
    );

    const canJump = routeCost.inRange && gameState.ship.fuel >= routeCost.fuelCost;
    drawActionButton(ctx, {
      id: 'btn-engage-jump',
      x: 614,
      y: 662,
      w: 170,
      h: 44,
      label: canJump ? '[ENTER] HYPER-JUMP' : routeCost.inRange ? 'LOW PROPELLANT' : 'OUT OF RANGE',
      disabled: !canJump,
      accent: canJump,
      action: { type: 'execute_jump', systemId: selectedSys.id },
      pointer,
      regions,
    });
  }

  // Right Pane: Keel Drydock Ship & Scarab-4 Refit Bay
  const rx = 824;
  const rw = 438;
  ctx.fillStyle = '#0a1420';
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 1.5;
  ctx.fillRect(rx, 74, rw, 656);
  ctx.strokeRect(rx, 74, rw, 656);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fad275';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText('KEEL DRYDOCK · SHIP & ROVER REFITS', rx + 16, 102);
  ctx.fillStyle = '#b8c4d0';
  ctx.font = '11px "Consolas", monospace';
  ctx.fillText(` Stockpile: ${gameState.isotopeCores} Isotope Cores  ·  ${gameState.surveyData} Cartography Data`, rx + 12, 122);

  let cardY = 136;
  for (const mod of DRYDOCK_REFIT_MODULES) {
    const installed = gameState.installedRefits.has(mod.id);
    const canAfford = !installed && gameState.isotopeCores >= mod.costCores && gameState.surveyData >= mod.costData;

    ctx.fillStyle = installed ? 'rgba(26, 54, 56, 0.88)' : '#132232';
    ctx.strokeStyle = installed ? '#9be8b0' : canAfford ? '#3ed0c4' : 'rgba(184, 196, 208, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(rx + 14, cardY, rw - 28, 92);
    ctx.strokeRect(rx + 14, cardY, rw - 28, 92);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    ctx.fillText(`[${mod.slotKey}] ${mod.name}`, rx + 24, cardY + 21);

    ctx.fillStyle = '#d4a243';
    ctx.font = '10px "Consolas", monospace';
    ctx.fillText(`${mod.subsystem} · ${mod.costCores} Cores, ${mod.costData}b`, rx + 24, cardY + 38);

    ctx.fillStyle = '#b8c4d0';
    ctx.font = '11px "Trebuchet MS", sans-serif';
    drawWordWrapped(ctx, mod.summary, rx + 24, cardY + 56, rw - 158, 15, 2);

    drawActionButton(ctx, {
      id: `refit-${mod.id}`,
      x: rx + rw - 126,
      y: cardY + 40,
      w: 100,
      h: 42,
      label: installed ? 'INSTALLED' : canAfford ? `FIT [${mod.slotKey}]` : 'LOCKED',
      disabled: installed || !canAfford,
      accent: canAfford,
      action: { type: 'buy_refit', refitId: mod.id },
      pointer,
      regions,
    });

    cardY += 97;
  }
}

function renderDiscoveryToast(ctx, banner) {
  const bx = 24;
  const by = 74;
  const bw = 528;
  const bh = 86;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 20, 32, 0.94)';
  ctx.strokeStyle = banner.isApex ? '#fff0c2' : '#fad275';
  ctx.lineWidth = 2;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeRect(bx, by, bw, bh);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fad275';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillText(banner.title, bx + 16, by + 24);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 11px "Consolas", monospace';
  ctx.fillText(banner.yieldText, bx + 16, by + 46);

  ctx.fillStyle = '#3ed0c4';
  ctx.font = '12px "Trebuchet MS", sans-serif';
  ctx.fillText(banner.consequenceText, bx + 16, by + 68);
  ctx.restore();
}

function renderBottomControlBar(ctx, gameState, pointer, regions) {
  const barY = 742;
  ctx.fillStyle = 'rgba(9, 17, 27, 0.96)';
  ctx.fillRect(0, barY, CANVAS_WIDTH, CANVAS_HEIGHT - barY);
  ctx.strokeStyle = 'rgba(212, 162, 67, 0.62)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, barY);
  ctx.lineTo(CANVAS_WIDTH, barY);
  ctx.stroke();

  const canLand = gameState.mode === 'space'
    && gameState.ship.nearestPlanet
    && gameState.ship.nearestDist <= gameState.ship.nearestPlanet.radius + 102;
  const canAscend = gameState.mode === 'surface';

  const buttons = [
    {
      id: 'btn-scan',
      x: 14,
      w: 174,
      label: gameState.mode === 'surface' ? '[SPACE] CORE LASER' : '[E] HARMONIC SCAN',
      action: { type: 'scan' },
      disabled: gameState.mode === 'space' && gameState.scanCooldownTimer > 0,
      accent: gameState.mode === 'space' && gameState.scanCooldownTimer <= 0,
    },
    {
      id: 'btn-land',
      x: 196,
      w: 218,
      label: canAscend
        ? '[F] ASCEND TO ORBIT'
        : canLand
          ? `[F] LAND ON ${gameState.ship.nearestPlanet.name.toUpperCase()}`
          : '[F] APPROACH WORLD TO LAND',
      action: { type: 'land_or_ascend' },
      disabled: !canLand && !canAscend,
      accent: Boolean(canLand || canAscend),
    },
    {
      id: 'btn-chart',
      x: 422,
      w: 228,
      label: gameState.mode === 'chart' ? '[M] RETURN TO FLIGHT' : '[M] 24-STAR CHART & REFITS',
      action: { type: 'toggle_chart' },
      disabled: false,
      accent: gameState.mode === 'chart',
    },
    {
      id: 'btn-pause',
      x: 658,
      w: 118,
      label: gameState.screen === 'paused' ? '[P] RESUME' : '[P] PAUSE',
      action: { type: 'pause_or_close' },
      disabled: false,
      accent: false,
    },
    {
      id: 'btn-audio',
      x: 784,
      w: 132,
      label: gameState.audioMuted ? '[V] AUDIO: OFF' : '[V] AUDIO: ON',
      action: { type: 'toggle_mute' },
      disabled: false,
      accent: false,
    },
  ];

  for (const btn of buttons) {
    drawActionButton(ctx, {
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
    ? 'A/D Drive · W Jump · Space Laser'
    : 'WASD Thrust & Turn · S Brake · Right-Click Route';
  ctx.fillText(steerHint, CANVAS_WIDTH - 16, barY + 33);
}

function renderBriefingTitleCard(ctx, gameState, pointer, regions) {
  const pw = 660;
  const ph = 376;
  const px = (958 - pw) * 0.5;
  const py = (CANVAS_HEIGHT - ph) * 0.5;

  ctx.fillStyle = 'rgba(9, 16, 26, 0.95)';
  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 2;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeRect(px, py, pw, ph);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fad275';
  ctx.font = 'bold 12px "Consolas", monospace';
  ctx.fillText('OBSERVATORY EXPEDITION BRIEFING · 24 STAR SYSTEMS · 54.0 SOL WINDOW', px + 32, py + 38);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.fillText('SV MERIDIANA & SCARAB-4', px + 32, py + 76);
  ctx.fillStyle = '#3ed0c4';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText('Deep-Field Ship and Planetary Rover Survey of the Glass Shoals', px + 32, py + 102);

  const lines = [
    '1. Pilot SV Meridiana with Newtonian thrust & gravity slingshots; emit Scan Waves [E].',
    '2. Land on alien worlds [F] and drive the 6-wheel Scarab-4 rover over seismic strata.',
    '3. Every major relic discovery opens 3 tactical choices that reshape fuel, routes, or sensors.',
    '4. Outrun the expanding Perihelion Surge across 24 systems [M] (up to 5.0x outer yield).',
    '5. Decode all 3 Ring-III Wayfinder Steles to unlock & harmonize The Quiet Choir.',
  ];
  ctx.fillStyle = '#f2ead8';
  ctx.font = '14px "Trebuchet MS", sans-serif';
  lines.forEach((line, idx) => {
    ctx.fillText(line, px + 32, py + 144 + idx * 28);
  });

  drawActionButton(ctx, {
    id: 'btn-launch-expedition',
    x: px + 32,
    y: py + 304,
    w: 286,
    h: 48,
    label: 'LAUNCH SURVEY EXPEDITION [ENTER]',
    disabled: false,
    accent: true,
    action: { type: 'confirm' },
    pointer,
    regions,
  });

  if (gameState.bestScore > 0) {
    ctx.fillStyle = '#fad275';
    ctx.font = 'bold 13px "Consolas", monospace';
    ctx.fillText(`BEST CARTOGRAPHY: ${gameState.bestScore} bits`, px + 340, py + 333);
  }
}

function renderPauseDialog(ctx, pointer, regions) {
  const pw = 420;
  const ph = 210;
  const px = (CANVAS_WIDTH - pw) * 0.5;
  const py = (CANVAS_HEIGHT - ph) * 0.5;

  ctx.fillStyle = 'rgba(9, 16, 26, 0.95)';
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
  ctx.fillText('Orbital drift and Perihelion Surge clock are held.', px + pw / 2, py + 92);

  drawActionButton(ctx, {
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

function renderFinaleSummaryCard(ctx, gameState, pointer, regions) {
  const pw = 620;
  const ph = 350;
  const px = (CANVAS_WIDTH - pw) * 0.5;
  const py = (CANVAS_HEIGHT - ph) * 0.5;

  ctx.fillStyle = 'rgba(9, 16, 26, 0.96)';
  ctx.strokeStyle = gameState.apexHarmonized ? '#fad275' : '#ef6445';
  ctx.lineWidth = 2.2;
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeRect(px, py, pw, ph);

  ctx.textAlign = 'left';
  ctx.fillStyle = gameState.apexHarmonized ? '#9be8b0' : '#ef6445';
  ctx.font = 'bold 13px "Consolas", monospace';
  ctx.fillText(gameState.endReasonLabel, px + 32, py + 42);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
  ctx.fillText(gameState.apexHarmonized ? 'THE QUIET CHOIR HARMONIZED' : 'EXPEDITION LOG TRANSMITTED', px + 32, py + 78);

  const visitedCount = gameState.atlas.systems.filter((s) => s.visited).length;
  const summaryLines = [
    `Final Cartography Data: ${gameState.surveyData} bits (Best: ${gameState.bestScore} bits)`,
    `Systems Visited: ${visitedCount} / ${gameState.atlas.systems.length}   ·   Wayfinder Steles: ${gameState.stelesFound.size} / 3`,
    `Drydock Refits Installed: ${gameState.installedRefits.size} / 6   ·   Logged Discoveries: ${gameState.discoveryLog.length}`,
    `Elapsed Time: Sol ${gameState.solsElapsed.toFixed(1)} of ${gameState.maxSols}`,
  ];

  ctx.fillStyle = '#f2ead8';
  ctx.font = '14px "Consolas", monospace';
  summaryLines.forEach((line, idx) => {
    ctx.fillText(line, px + 32, py + 126 + idx * 32);
  });

  drawActionButton(ctx, {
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

function drawActionButton(ctx, { id, x, y, w, h, label, disabled, accent, action, pointer, regions }) {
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

function clipLine(str, maxLen) {
  return str.length <= maxLen ? str : `${str.slice(0, maxLen - 1)}…`;
}

function drawWordWrapped(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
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
        ctx.fillText(words.slice(i).join(' '), x, y + drawn * lineHeight);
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
