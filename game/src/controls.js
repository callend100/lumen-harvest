// Keyboard and mouse, folded into one intent the world understands: where the drone
// should head, whether dash is held, and one-shot actions (confirm, pause, mute).
// The pointer wins while it moves; keys take over the moment one is pressed.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

/**
 * Attach listeners to the canvas and window. `view` maps client pixels to field pixels
 * (the canvas is CSS-scaled, so the boot code supplies the conversion).
 */
export function createControls(canvas, view) {
  const held = new Set();
  let pointerX = null; // field-space x of the pointer, or null when keys are in charge
  let dashHeld = false;
  let actions = 0;

  function onKeyDown(event) {
    const code = event.code;
    if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(code);
    if (code === 'ArrowLeft' || code === 'ArrowRight' || code === 'KeyA' || code === 'KeyD') {
      pointerX = null; // keyboard takes over from the pointer
    }
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') dashHeld = true;
    if (code === 'Enter' || code === 'Space' || code === 'KeyR') actions |= ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'KeyM') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    held.delete(event.code);
    if (event.code === 'Space' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      dashHeld = held.has('Space') || held.has('ShiftLeft') || held.has('ShiftRight');
    }
  }

  function onPointerMove(event) {
    pointerX = view.toFieldX(event.clientX);
  }

  function onPointerDown(event) {
    pointerX = view.toFieldX(event.clientX);
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** -1, 0 or 1 from the keys, for when the pointer is not steering. */
    keyDirection() {
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** Field-space x the pointer wants the drone centre at, or null under key control. */
    pointerTarget() {
      return pointerX;
    },
    dashHeld() {
      return dashHeld;
    },
    /** Bitmask of one-shot actions since the last call; reading clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
