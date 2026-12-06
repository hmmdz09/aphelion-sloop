// Planetary surface renderer: alien sky & ringed horizon world, geological strata, SV Meridiana lander, Wayfinder Steles, and articulated 6-wheel Scarab-4 rover.
import { clamp, VIEWPORT_HEIGHT, VIEWPORT_WIDTH } from './seeded-rng.js';
import { SURFACE_SPAN, terrainHeightAt } from './surface-rover.js';

export function renderPlanetarySurfaceScene(ctx, gameState) {
  const surface = gameState.activeSurface;
  if (!surface) return;
  const { planet, rover } = surface;
  const arch = planet.archetype;

  const playWidth = 958;
  const camX = clamp(rover.x - playWidth * 0.54, 0, SURFACE_SPAN - playWidth);

  ctx.fillStyle = '#070d14';
  ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 62, playWidth, 680);
  ctx.clip();

  // 1. Atmospheric sky gradient
  const skyGrad = ctx.createLinearGradient(0, 62, 0, 600);
  skyGrad.addColorStop(0, arch.skyTop);
  skyGrad.addColorStop(0.68, arch.skyHorizon);
  skyGrad.addColorStop(1, arch.groundPrimary);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 62, playWidth, 680);

  // Stars visible through upper exosphere
  ctx.fillStyle = 'rgba(242, 234, 216, 0.65)';
  for (let i = 0; i < 55; i += 1) {
    const sx = ((i * 197 - camX * 0.08) % playWidth + playWidth) % playWidth;
    const sy = 74 + ((i * 89) % 230);
    ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1.5, i % 3 === 0 ? 2 : 1.5);
  }

  // 2. Dramatic parent star & ringed sister giant hanging on the horizon
  drawHorizonBodies(ctx, surface, camX);

  // 3. Distant parallax mountain ridge
  ctx.fillStyle = arch.groundSecondary;
  ctx.globalAlpha = 0.46;
  ctx.beginPath();
  ctx.moveTo(0, VIEWPORT_HEIGHT);
  for (let sx = 0; sx <= playWidth; sx += 24) {
    const wx = sx + camX * 0.38;
    const my = 445 + Math.sin(wx * 0.0055) * 44 + Math.cos(wx * 0.013) * 20;
    ctx.lineTo(sx, my);
  }
  ctx.lineTo(playWidth, VIEWPORT_HEIGHT);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.translate(-camX, 0);

  // 4. Foreground geological crust & strata lines
  ctx.fillStyle = arch.groundPrimary;
  ctx.beginPath();
  ctx.moveTo(camX, VIEWPORT_HEIGHT);
  for (let wx = Math.floor(camX / 12) * 12; wx <= camX + VIEWPORT_WIDTH + 24; wx += 12) {
    ctx.lineTo(wx, terrainHeightAt(surface, wx));
  }
  ctx.lineTo(camX + VIEWPORT_WIDTH + 24, VIEWPORT_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Lit rim along terrain crest
  ctx.strokeStyle = arch.accentColor;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let wx = Math.floor(camX / 12) * 12; wx <= camX + VIEWPORT_WIDTH + 24; wx += 12) {
    const wy = terrainHeightAt(surface, wx);
    if (wx === Math.floor(camX / 12) * 12) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  // Subsurface geological layer stripe
  ctx.strokeStyle = 'rgba(242, 234, 216, 0.14)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let wx = Math.floor(camX / 16) * 16; wx <= camX + VIEWPORT_WIDTH + 24; wx += 16) {
    const wy = terrainHeightAt(surface, wx) + 42;
    if (wx === Math.floor(camX / 16) * 16) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  // Basalt rocks & crystal outcrops
  for (const rock of surface.strataRocks) {
    if (rock.x < camX - 60 || rock.x > camX + VIEWPORT_WIDTH + 60) continue;
    ctx.fillStyle = arch.groundSecondary;
    ctx.beginPath();
    if (rock.spire) {
      ctx.moveTo(rock.x - rock.w * 0.4, rock.y + 4);
      ctx.lineTo(rock.x, rock.y - rock.h * 1.45);
      ctx.lineTo(rock.x + rock.w * 0.4, rock.y + 4);
    } else {
      ctx.rect(rock.x - rock.w * 0.5, rock.y - rock.h * 0.6, rock.w, rock.h * 0.7);
    }
    ctx.fill();
  }

  // Cryo/thermal geysers
  for (const geyser of surface.geysers) {
    ctx.fillStyle = '#0c1520';
    ctx.beginPath();
    ctx.moveTo(geyser.x - 14, geyser.y + 3);
    ctx.lineTo(geyser.x - 6, geyser.y - 8);
    ctx.lineTo(geyser.x + 6, geyser.y - 8);
    ctx.lineTo(geyser.x + 14, geyser.y + 3);
    ctx.closePath();
    ctx.fill();
  }

  // 5. Landed SV Meridiana cradle at x = 280
  drawLandedMeridiana(ctx, surface.landerX, terrainHeightAt(surface, surface.landerX), rover.x);

  // 6. Surface survey sites & Wayfinder Stele monuments
  for (const site of surface.sites) {
    drawSurfaceSurveySite(ctx, site, gameState.elapsedTime);
  }

  // 7. Surface particles (geyser mist, drill sparks, jump jets)
  for (const pt of surface.particles) {
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 8. Articulated 6-wheel Scarab-4 rover & seismic core laser
  drawScarabRover(ctx, rover);

  ctx.restore();
}

function drawHorizonBodies(ctx, surface, camX) {
  const gx = 540 - camX * 0.12;
  const gy = 228;
  const r = 86;

  // Ringed sister world in sky
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(-0.26);

  ctx.strokeStyle = 'rgba(233, 216, 180, 0.35)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.9, r * 0.44, 0, Math.PI, Math.PI * 2);
  ctx.stroke();

  const pGrad = ctx.createLinearGradient(-r, -r, r, r);
  pGrad.addColorStop(0, '#d4a243');
  pGrad.addColorStop(0.55, '#2b6778');
  pGrad.addColorStop(1, '#09131d');
  ctx.fillStyle = pGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(233, 216, 180, 0.62)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.9, r * 0.44, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawLandedMeridiana(ctx, x, y, roverX) {
  ctx.save();
  ctx.translate(x, y);

  // Landing struts
  ctx.strokeStyle = '#b8c4d0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-28, -22);
  ctx.lineTo(-44, 0);
  ctx.moveTo(28, -22);
  ctx.lineTo(44, 0);
  ctx.stroke();

  // Vessel hull resting horizontally
  ctx.fillStyle = '#245869';
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(52, -26);
  ctx.lineTo(-46, -22);
  ctx.lineTo(-52, -36);
  ctx.lineTo(28, -40);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brass astrolabe dome
  ctx.fillStyle = '#3ed0c4';
  ctx.strokeStyle = '#d4a243';
  ctx.beginPath();
  ctx.arc(4, -38, 9, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  const nearShip = Math.abs(roverX - x) < 130;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.88)';
  ctx.strokeStyle = nearShip ? '#3ed0c4' : '#d4a243';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-92, -84, 184, 32);
  ctx.strokeRect(-92, -84, 184, 32);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 11px "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(nearShip ? 'SV MERIDIANA · [F] LAUNCH ORBIT' : 'SV MERIDIANA LANDING CRADLE', 0, -64);

  ctx.restore();
}

function drawSurfaceSurveySite(ctx, site, time) {
  ctx.save();
  ctx.translate(site.x, site.y);

  if (site.isPrimary) {
    // Towering Brass Astrolabe Wayfinder Stele / Relic Pylon
    ctx.fillStyle = '#3a2f1d';
    ctx.strokeStyle = '#f5cb6c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, 2);
    ctx.lineTo(-13, -82);
    ctx.lineTo(0, -98);
    ctx.lineTo(13, -82);
    ctx.lineTo(22, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rotating concentric astrolabe rings atop monument
    ctx.save();
    ctx.translate(0, -64);
    ctx.rotate(time * 0.7);
    ctx.strokeStyle = site.completed ? '#9be8b0' : '#3ed0c4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f5cb6c';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0.4, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();
  } else {
    // Crystalline resource vein
    ctx.fillStyle = site.index === 0 ? '#3ed0c4' : '#ef6445';
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 1.3;
    for (let c = -1; c <= 1; c += 1) {
      ctx.beginPath();
      ctx.moveTo(c * 11 - 6, 2);
      ctx.lineTo(c * 13, -32 - (c === 0 ? 12 : 0));
      ctx.lineTo(c * 11 + 6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Label & progress bar above site
  const tagY = site.isPrimary ? -136 : -78;
  const w = 198;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.90)';
  ctx.strokeStyle = site.completed ? '#9be8b0' : site.isPrimary ? '#f5cb6c' : '#3ed0c4';
  ctx.lineWidth = 1.3;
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
    ctx.fillStyle = '#f5cb6c';
    ctx.fillRect(-w / 2 + 12, tagY + 20, (w - 24) * site.progress, 9);
  } else {
    ctx.fillStyle = '#8ef0e6';
    ctx.font = '10px "Consolas", monospace';
    ctx.fillText('HOLD [SPACE / CLICK] CORE LASER', 0, tagY + 29);
  }

  ctx.restore();
}

export function drawScarabRover(ctx, rover) {
  // Seismic core laser beam when actively excavating
  if (rover.drilling && rover.drillTarget) {
    const tx = rover.drillTarget.x;
    const ty = rover.drillTarget.y - (rover.drillTarget.isPrimary ? 46 : 18);
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 100, 69, 0.92)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(rover.x + rover.facing * 16, rover.y - 18);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.strokeStyle = '#fff5cc';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(rover.x + rover.facing * 16, rover.y - 18);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(rover.x, rover.y);
  ctx.rotate(rover.pitch);

  // Rocker-bogie suspension struts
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

  // Armored Scarab-4 rover body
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

  // Sensor mast & laser turret
  const dir = rover.facing;
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(dir * 10, -12);
  ctx.lineTo(dir * 14, -24);
  ctx.stroke();

  ctx.fillStyle = '#f5cb6c';
  ctx.beginPath();
  ctx.arc(dir * 15, -25, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // 6 articulated treaded wheels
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

  // Compact rover telemetry badge offset cleanly behind the laser mast
  ctx.fillStyle = 'rgba(10, 18, 28, 0.88)';
  ctx.fillRect(rover.x - 86, rover.y - 48, 124, 18);
  ctx.fillStyle = '#3ed0c4';
  ctx.font = 'bold 10px "Consolas", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`SCARAB-4 · BAT ${Math.round(rover.battery)}%`, rover.x - 24, rover.y - 35);
}
