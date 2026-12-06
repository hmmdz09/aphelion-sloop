// Keyboard, pointer, right-click waypoint, and clickable region controller with accessible cursor affordances.
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './seeded-prng.js';

export function createExpeditionInputController(canvas) {
  const heldKeys = new Set();
  const queuedActions = [];
  const interactiveRegions = [];
  const pointer = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2, down: false, hoveredId: null };

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  }

  function refreshCursorAffordance() {
    let hit = null;
    for (let i = interactiveRegions.length - 1; i >= 0; i -= 1) {
      const r = interactiveRegions[i];
      if (pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h) {
        hit = r;
        break;
      }
    }
    pointer.hoveredId = hit ? hit.id : null;
    canvas.style.cursor = hit ? (hit.disabled ? 'not-allowed' : 'pointer') : 'crosshair';
  }

  window.addEventListener('keydown', (e) => {
    heldKeys.add(e.code);
    if (!e.repeat) {
      if (e.code === 'KeyE') queuedActions.push({ type: 'scan' });
      else if (e.code === 'KeyF') queuedActions.push({ type: 'land_or_ascend' });
      else if (e.code === 'KeyM' || e.code === 'Tab') {
        e.preventDefault();
        queuedActions.push({ type: 'toggle_chart' });
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        queuedActions.push({ type: 'pause_or_close' });
      } else if (e.code === 'KeyV') {
        queuedActions.push({ type: 'toggle_mute' });
      } else if (e.code === 'Enter') {
        queuedActions.push({ type: 'confirm' });
      } else if (/^Digit[1-6]$/.test(e.code)) {
        queuedActions.push({ type: 'digit', slot: Number(e.code.slice(5)) });
      } else if (e.code === 'KeyR') {
        queuedActions.push({ type: 'restart_if_over' });
      }
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  });

  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    heldKeys.clear();
    pointer.down = false;
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = toLogicalCoords(e.clientX, e.clientY);
    pointer.x = pt.x;
    pointer.y = pt.y;
    refreshCursorAffordance();
  });

  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    const pt = toLogicalCoords(e.clientX, e.clientY);
    pointer.x = pt.x;
    pointer.y = pt.y;
    pointer.down = true;
    refreshCursorAffordance();

    if (e.button === 2) {
      queuedActions.push({ type: 'right_click', x: pt.x, y: pt.y });
      return;
    }

    for (let i = interactiveRegions.length - 1; i >= 0; i -= 1) {
      const r = interactiveRegions[i];
      if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
        if (!r.disabled) {
          queuedActions.push(r.action);
        }
        return;
      }
    }

    queuedActions.push({ type: 'canvas_click', x: pt.x, y: pt.y });
  });

  window.addEventListener('pointerup', () => {
    pointer.down = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    pointer,
    setInteractiveRegions(regions) {
      interactiveRegions.length = 0;
      for (const r of regions) interactiveRegions.push(r);
      refreshCursorAffordance();
    },
    readContinuous() {
      const left = heldKeys.has('KeyA') || heldKeys.has('ArrowLeft');
      const right = heldKeys.has('KeyD') || heldKeys.has('ArrowRight');
      const thrust = heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0;
      const brake = heldKeys.has('KeyS') || heldKeys.has('ArrowDown');
      const spaceHeld = heldKeys.has('Space');
      return {
        turn: (right ? 1 : 0) - (left ? 1 : 0),
        thrust: thrust || (spaceHeld ? 0.5 : 0),
        brake,
        drill: spaceHeld || heldKeys.has('KeyE') || pointer.down,
      };
    },
    drainActions() {
      const copy = queuedActions.slice();
      queuedActions.length = 0;
      return copy;
    },
  };
}
