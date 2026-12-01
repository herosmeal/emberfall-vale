// Keyboard and mouse input. Held keys give a movement direction; one-shot
// presses (start, pause, eat, craft, swing) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice. The mouse position is kept in canvas pixels and the
// loop converts it to world coordinates with the camera.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_CRAFT_FIRE = 8;
export const ACTION_CRAFT_SPEAR = 16;
export const ACTION_CRAFT_TORCH = 32;
export const ACTION_FEED = 64;
export const ACTION_RESTART = 128;
export const ACTION_MUTE = 256;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const EAT = new Set(['KeyF']);
const FEED = new Set(['KeyE']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;

  function key(code, pressed) {
    if (UP.has(code)) up = pressed;
    else if (DOWN.has(code)) down = pressed;
    else if (LEFT.has(code)) left = pressed;
    else if (RIGHT.has(code)) right = pressed;
    else if (pressed) {
      if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
      else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
      else if (EAT.has(code)) actions |= ACTION_EAT;
      else if (FEED.has(code)) actions |= ACTION_FEED;
      else if (RESTART.has(code)) actions |= ACTION_RESTART;
      else if (MUTE.has(code)) actions |= ACTION_MUTE;
      else if (code === 'Digit1') actions |= ACTION_CRAFT_FIRE;
      else if (code === 'Digit2') actions |= ACTION_CRAFT_SPEAR;
      else if (code === 'Digit3') actions |= ACTION_CRAFT_TORCH;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    key(event.code, true);
    if (
      UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code) ||
      CONFIRM.has(event.code) || PAUSE.has(event.code)
    ) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    key(event.code, false);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    mouseDown = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseDown = true;
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  return {
    /** -1/0/1 movement on each axis from the held keys. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    get mouseDown() {
      return mouseDown;
    },
    get mouse() {
      return { x: mouseX, y: mouseY };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
