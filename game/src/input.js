// Keyboard and mouse input. WASD or arrows move, Shift sprints, Space charges a shot
// (release to shoot), X passes, and a mouse click passes toward that spot on the pitch.
// Clicking also starts the match from the title and full-time screens.
export const ACTION_CONFIRM = 1;
export const ACTION_PASS = 2;
export const ACTION_PAUSE = 4;

export function createInput(canvas) {
  const keys = new Set();
  let queuedActions = 0;
  let shootHeld = false;
  let shootReleased = false;
  let shootCharge = 0;
  let clickPoint = null;
  let clickQueued = false;

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'enter') {
      shootHeld = true;
      shootCharge = 0;
      queuedActions |= ACTION_CONFIRM;
    }
    if (key === 'x' || key === 'k') queuedActions |= ACTION_PASS;
    if (key === 'p' || key === 'escape') queuedActions |= ACTION_PAUSE;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
    if (event.key === ' ') {
      shootHeld = false;
      shootReleased = true;
    }
  });
  window.addEventListener('blur', () => {
    keys.clear();
    shootHeld = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clickPoint = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
    clickQueued = true;
    queuedActions |= ACTION_CONFIRM;
  });

  return {
    /** Movement direction, normalised, from the held keys. */
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (x !== 0 && y !== 0) {
        const length = Math.hypot(x, y);
        x /= length;
        y /= length;
      }
      return { x, y };
    },
    sprinting() {
      return keys.has('shift');
    },
    shooting() {
      return shootHeld;
    },
    /** True once when Space is released, so the shot fires on release. */
    shootJustReleased() {
      const released = shootReleased;
      shootReleased = false;
      return released;
    },
    /** Charge grows while Space is held, 0 to 1 over about 0.7 s. */
    charge(dt) {
      if (shootHeld) shootCharge = Math.min(1, shootCharge + dt / 0.7);
      return shootCharge;
    },
    resetCharge() {
      shootCharge = 0;
    },
    takeActions() {
      const actions = queuedActions;
      queuedActions = 0;
      return actions;
    },
    /** The last clicked pitch point, once, when a click queued a pass. */
    takeClick() {
      if (!clickQueued) return null;
      clickQueued = false;
      return clickPoint;
    },
  };
}
