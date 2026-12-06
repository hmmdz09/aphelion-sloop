// Planetary surface renderer: aurora sky, ringed horizon world, subterranean seismic sonar strata, SV Meridiana floodlight, and Scarab-4 rover.
import { CANVAS_HEIGHT, CANVAS_WIDTH, clampValue } from './seeded-prng.js';
import { SURFACE_WORLD_SPAN, sampleTerrainElevation } from './planetary-surface-rover.js';

export function renderPlanetarySurfaceViewport(ctx, gameState) {
  const surface = gameState.activeSurface;
  if (!surface) return;
  const { planet, rover } = surface;
  const arch = planet.archetype;

  const playWidth = 958;
  const playTop = 62;
  const playHeight = 680;
  const camX = clampValue(rover.x - playWidth * 0.50, 0, SURFACE_WORLD_SPAN - playWidth);

  ctx.fillStyle = '#070d14';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, playTop, playWidth, playHeight);
  ctx.clip();

  // 1. Rich atmospheric sky + upper-exosphere aurora curtains
  const skyGrad = ctx.createLinearGradient(0, playTop, 0, 560);
  skyGrad.addColorStop(0, arch.skyTop);
  skyGrad.addColorStop(0.65, arch.skyHorizon);
  skyGrad.addColorStop(1, arch.groundPrimary);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, playTop, playWidth, playHeight);

  // Shimmering aurora curtain waves
  for (let band = 0; band < 2; band += 1) {
    const ay = 128 + band * 34;
    const aGrad = ctx.createLinearGradient(0, ay - 26, 0, ay + 42);
    aGrad.addColorStop(0, 'rgba(62, 208, 196, 0)');
    aGrad.addColorStop(0.5, band === 0 ? 'rgba(62, 208, 196, 0.14)' : 'rgba(250, 210, 117, 0.11)');
    aGrad.addColorStop(1, 'rgba(7, 13, 20, 0)');
    ctx.fillStyle = aGrad;
    ctx.beginPath();
    ctx.moveTo(0, ay);
    for (let sx = 0; sx <= playWidth; sx += 32) {
      ctx.lineTo(sx, ay + Math.sin(sx * 0.012 + band * 2 + camX * 0.004) * 18);
    }
    ctx.lineTo(playWidth, ay + 55);
    ctx.lineTo(0, ay + 55);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(242, 234, 216, 0.7)';
  for (let i = 0; i < 58; i += 1) {
    const sx = ((i * 197 - camX * 0.08) % playWidth + playWidth) % playWidth;
    const sy = 74 + ((i * 89) % 210);
    ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1.4, i % 3 === 0 ? 2 : 1.4);
  }

  // 2. Banded & ringed sister giant + crescent moon on the horizon
  drawHorizonCelestials(ctx, camX);

  // 3. Two-tier parallax canyon ridges
  for (let layer = 0; layer < 2; layer += 1) {
    ctx.fillStyle = layer === 0 ? arch.groundSecondary : arch.strataColor;
    ctx.globalAlpha = layer === 0 ? 0.38 : 0.62;
    ctx.beginPath();
    ctx.moveTo(0, CANVAS_HEIGHT);
    for (let sx = 0; sx <= playWidth; sx += 22) {
      const wx = sx + camX * (0.28 + layer * 0.18);
      const baseH = layer === 0 ? 392 : 436;
      const my = baseH + Math.sin(wx * (0.005 + layer * 0.003)) * (40 - layer * 12) + Math.cos(wx * 0.014) * 16;
      ctx.lineTo(sx, my);
    }
    ctx.lineTo(playWidth, CANVAS_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.translate(-camX, 0);

  // 4. Foreground geological crust + Subterranean Seismic Sonar Cross-Section (zero dead black slab!)
  drawSubsurfaceSeismicStrata(ctx, surface, camX, playWidth);

  // 5. Crystalline outcrops & canyon spires
  for (const rock of surface.canyonSpires) {
    if (rock.x < camX - 60 || rock.x > camX + playWidth + 60) continue;
    ctx.fillStyle = rock.crystalline ? 'rgba(62, 208, 196, 0.48)' : arch.groundSecondary;
    ctx.strokeStyle = rock.crystalline ? '#9ef0e6' : 'rgba(242, 234, 216, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rock.x - rock.w * 0.38, rock.y + 4);
    ctx.lineTo(rock.x - rock.w * 0.08, rock.y - rock.h);
    ctx.lineTo(rock.x + rock.w * 0.36, rock.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  for (const geyser of surface.geysers) {
    ctx.fillStyle = '#0c1520';
    ctx.strokeStyle = '#3ed0c4';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(geyser.x - 15, geyser.y + 3);
    ctx.lineTo(geyser.x - 6, geyser.y - 9);
    ctx.lineTo(geyser.x + 6, geyser.y - 9);
    ctx.lineTo(geyser.x + 15, geyser.y + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 6. Landed SV Meridiana with floodlight cone
  drawLandedMeridianaFloodlight(ctx, surface.landerX, sampleTerrainElevation(surface, surface.landerX), rover.x);

  // 7. Surface survey monuments & resource veins
  for (const site of surface.sites) {
    drawSurfaceMonumentOrVein(ctx, site, gameState.elapsedTime);
  }

  // 8. Geyser mist & laser spark particles
  for (const pt of surface.particles) {
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 9. Articulated 6-wheel Scarab-4 rover with headlight & seismic core laser
  drawArticulatedScarabRover(ctx, rover);

  ctx.restore();
}

function drawHorizonCelestials(ctx, camX) {
  const gx = 595 - camX * 0.10;
  const gy = 214;
  const r = 84;

  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(-0.24);

  ctx.strokeStyle = 'rgba(235, 220, 190, 0.38)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.95, r * 0.44, 0, Math.PI, Math.PI * 2);
  ctx.stroke();

  const pGrad = ctx.createLinearGradient(-r, -r, r, r);
  pGrad.addColorStop(0, '#e8b658');
  pGrad.addColorStop(0.45, '#2b6c7e');
  pGrad.addColorStop(1, '#08121c');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Atmospheric cloud bands across horizon giant
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  for (let b = -3; b <= 3; b += 1) {
    ctx.fillStyle = b % 2 === 0 ? 'rgba(250, 210, 117, 0.16)' : 'rgba(12, 28, 40, 0.22)';
    ctx.fillRect(-r, b * 19, r * 2, 8);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(235, 220, 190, 0.68)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.95, r * 0.44, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();

  // Companion moon beside ringed giant
  ctx.fillStyle = '#dce8f2';
  ctx.beginPath();
  ctx.arc(gx + 168, gy - 54, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a1624';
  ctx.beginPath();
  ctx.arc(gx + 174, gy - 56, 13, 0, Math.PI * 2);
  ctx.fill();
}

export function drawSubsurfaceSeismicStrata(ctx, surface, camX, playWidth) {
  const arch = surface.planet.archetype;
  const startX = Math.floor(camX / 12) * 12;
  const endX = camX + playWidth + 24;

  // Main upper regolith crust
  const crustGrad = ctx.createLinearGradient(0, 470, 0, 742);
  crustGrad.addColorStop(0, arch.groundPrimary);
  crustGrad.addColorStop(0.45, '#0e1b26');
  crustGrad.addColorStop(1, '#081119');
  ctx.fillStyle = crustGrad;
  ctx.beginPath();
  ctx.moveTo(startX, 742);
  for (let wx = startX; wx <= endX; wx += 12) {
    ctx.lineTo(wx, sampleTerrainElevation(surface, wx));
  }
  ctx.lineTo(endX, 742);
  ctx.closePath();
  ctx.fill();

  // Illuminated surface horizon rim
  ctx.strokeStyle = arch.accentColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let wx = startX; wx <= endX; wx += 12) {
    const wy = sampleTerrainElevation(surface, wx);
    if (wx === startX) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  // Three geological sedimentary strata fault lines
  const offsets = [38, 86, 144];
  offsets.forEach((off, idx) => {
    ctx.strokeStyle = idx === 0 ? 'rgba(62, 208, 196, 0.24)' : 'rgba(212, 162, 67, 0.18)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let wx = startX; wx <= endX; wx += 16) {
      const wy = sampleTerrainElevation(surface, wx) + off + Math.sin(wx * 0.02 + idx) * 6;
      if (wx === startX) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  });

  // Buried subsurface crystal aquifers, isotope veins & ancient astrolabe gears revealed by seismic sonar!
  for (const pocket of surface.subsurfacePockets) {
    if (pocket.x < camX - 100 || pocket.x > camX + playWidth + 100) continue;
    ctx.save();
    ctx.translate(pocket.x, pocket.y);
    if (pocket.kind === 'aquifer') {
      ctx.fillStyle = 'rgba(62, 208, 196, 0.22)';
      ctx.strokeStyle = 'rgba(62, 208, 196, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, pocket.rx, pocket.ry, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(142, 240, 230, 0.78)';
      ctx.font = '10px "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SUBSURFACE CRYO-AQUIFER', 0, 4);
    } else if (pocket.kind === 'isotope') {
      ctx.fillStyle = 'rgba(239, 100, 69, 0.20)';
      ctx.strokeStyle = 'rgba(239, 100, 69, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, pocket.rx * 0.85, pocket.ry, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 190, 150, 0.80)';
      ctx.font = '10px "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('THERMAL ISOTOPE POCKET', 0, 4);
    } else {
      ctx.strokeStyle = 'rgba(250, 210, 117, 0.52)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(250, 210, 117, 0.78)';
      ctx.font = '10px "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BURIED RELIC CONDUIT', 0, 34);
    }
    ctx.restore();
  }

  // Expanding downward ground-penetrating seismic sonar arcs beneath Scarab-4 rover
  const rx = surface.rover.x;
  const ry = surface.rover.y + 14;
  for (let ring = 0; ring < 3; ring += 1) {
    const frac = (surface.rover.sonarPulse + ring * 0.33) % 1;
    const rad = 28 + frac * 175;
    ctx.strokeStyle = `rgba(62, 208, 196, ${((1 - frac) * 0.42).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0.18, Math.PI - 0.18);
    ctx.stroke();
  }
}

export function drawLandedMeridianaFloodlight(ctx, x, y, roverX) {
  ctx.save();
  ctx.translate(x, y);

  // Warm floodlight cone illuminating landing pad
  const cone = ctx.createLinearGradient(25, -34, 155, 12);
  cone.addColorStop(0, 'rgba(250, 210, 117, 0.28)');
  cone.addColorStop(1, 'rgba(250, 210, 117, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(26, -32);
  ctx.lineTo(165, 8);
  ctx.lineTo(35, 8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#b8c4d0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-30, -24);
  ctx.lineTo(-48, 0);
  ctx.moveTo(30, -24);
  ctx.lineTo(48, 0);
  ctx.stroke();

  ctx.fillStyle = '#235a6c';
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(56, -28);
  ctx.lineTo(-48, -24);
  ctx.lineTo(-56, -40);
  ctx.lineTo(30, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3ed0c4';
  ctx.strokeStyle = '#fad275';
  ctx.beginPath();
  ctx.arc(5, -42, 10, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  const nearShip = Math.abs(roverX - x) < 135;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.90)';
  ctx.strokeStyle = nearShip ? '#3ed0c4' : '#d4a243';
  ctx.lineWidth = 1.3;
  ctx.fillRect(-94, -88, 188, 30);
  ctx.strokeRect(-94, -88, 188, 30);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 11px "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(nearShip ? 'SV MERIDIANA · [F] ASCEND' : 'SV MERIDIANA CRADLE', 0, -69);

  ctx.restore();
}

function drawSurfaceMonumentOrVein(ctx, site, time) {
  ctx.save();
  ctx.translate(site.x, site.y);

  if (site.isPrimary) {
    // Towering Brass Wayfinder Stele with glowing harmonic beam
    const beam = ctx.createLinearGradient(0, -195, 0, 0);
    beam.addColorStop(0, 'rgba(250, 210, 117, 0)');
    beam.addColorStop(1, 'rgba(250, 210, 117, 0.22)');
    ctx.fillStyle = beam;
    ctx.fillRect(-18, -195, 36, 195);

    ctx.fillStyle = '#3d311d';
    ctx.strokeStyle = '#fad275';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-25, 2);
    ctx.lineTo(-15, -88);
    ctx.lineTo(0, -108);
    ctx.lineTo(15, -88);
    ctx.lineTo(25, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -68);
    ctx.rotate(time * 0.75);
    ctx.strokeStyle = site.completed ? '#9be8b0' : '#3ed0c4';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fad275';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0.3, Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.fillStyle = site.index === 0 ? '#3ed0c4' : '#ef6445';
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 1.4;
    for (let c = -1; c <= 1; c += 1) {
      ctx.beginPath();
      ctx.moveTo(c * 12 - 7, 2);
      ctx.lineTo(c * 14, -36 - (c === 0 ? 14 : 0));
      ctx.lineTo(c * 12 + 7, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  const tagY = site.isPrimary ? -148 : -84;
  const w = 198;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.92)';
  ctx.strokeStyle = site.completed ? '#9be8b0' : site.isPrimary ? '#fad275' : '#3ed0c4';
  ctx.lineWidth = 1.4;
  ctx.fillRect(-w / 2, tagY, w, 36);
  ctx.strokeRect(-w / 2, tagY, w, 36);

  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(site.label.toUpperCase(), 0, tagY + 14);

  if (site.completed) {
    ctx.fillStyle = '#9be8b0';
    ctx.font = '11px "Consolas", monospace';
    ctx.fillText('EXCAVATION COMPLETE', 0, tagY + 29);
  } else if (site.progress > 0) {
    ctx.fillStyle = '#182b3a';
    ctx.fillRect(-w / 2 + 12, tagY + 20, w - 24, 9);
    ctx.fillStyle = '#fad275';
    ctx.fillRect(-w / 2 + 12, tagY + 20, (w - 24) * site.progress, 9);
  } else {
    ctx.fillStyle = '#8ef0e6';
    ctx.font = '10px "Consolas", monospace';
    ctx.fillText('HOLD [SPACE / CLICK] DRILL', 0, tagY + 29);
  }

  ctx.restore();
}

export function drawArticulatedScarabRover(ctx, rover) {
  // Headlight illumination beam ahead of Scarab-4
  ctx.save();
  const dir = rover.facing;
  const beamGrad = ctx.createLinearGradient(rover.x, rover.y - 10, rover.x + dir * 155, rover.y + 18);
  beamGrad.addColorStop(0, 'rgba(158, 240, 230, 0.28)');
  beamGrad.addColorStop(1, 'rgba(158, 240, 230, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(rover.x + dir * 22, rover.y - 10);
  ctx.lineTo(rover.x + dir * 165, rover.y - 42);
  ctx.lineTo(rover.x + dir * 165, rover.y + 24);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Seismic core laser beam
  if (rover.drilling && rover.drillTarget) {
    const tx = rover.drillTarget.x;
    const ty = rover.drillTarget.y - (rover.drillTarget.isPrimary ? 50 : 20);
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 100, 69, 0.95)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(rover.x + dir * 17, rover.y - 22);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.strokeStyle = '#fff7d6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rover.x + dir * 17, rover.y - 22);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(rover.x, rover.y);
  ctx.rotate(rover.pitch);
  ctx.scale(1.15, 1.15);

  ctx.strokeStyle = '#d4a243';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-20, 2);
  ctx.lineTo(-24, 12);
  ctx.moveTo(0, 2);
  ctx.lineTo(0, 13);
  ctx.moveTo(20, 2);
  ctx.lineTo(24, 12);
  ctx.stroke();

  ctx.fillStyle = '#2b9eb3';
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-24, 2);
  ctx.lineTo(-18, -12);
  ctx.lineTo(16, -12);
  ctx.lineTo(26, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(dir * 10, -12);
  ctx.lineTo(dir * 15, -24);
  ctx.stroke();

  ctx.fillStyle = '#fad275';
  ctx.beginPath();
  ctx.arc(dir * 16, -25, 4.8, 0, Math.PI * 2);
  ctx.fill();

  for (const wx of [-23, 0, 23]) {
    ctx.save();
    ctx.translate(wx, 12);
    ctx.rotate(rover.wheelPhase);
    ctx.fillStyle = '#111c26';
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  ctx.fillStyle = 'rgba(10, 18, 28, 0.90)';
  ctx.strokeStyle = '#3ed0c4';
  ctx.lineWidth = 1;
  ctx.fillRect(rover.x - 94, rover.y - 54, 132, 19);
  ctx.strokeRect(rover.x - 94, rover.y - 54, 132, 19);
  ctx.fillStyle = '#8ef0e6';
  ctx.font = 'bold 10px "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`SCARAB-4 · SONAR ${Math.round(rover.battery)}%`, rover.x - 28, rover.y - 41);
}
