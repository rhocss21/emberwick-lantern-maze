// Keyboard + mouse input. Keys are held-state; presses are edge events
// the main loop consumes once, so a held key never double-fires a tool.

export function makeInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    pressed: [], // edge-triggered keys, consumed by the loop
    clicks: [], // {x, y} in canvas pixels, consumed by the loop
  };
}

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
  'w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'f', 'F', 'e', 'E',
  'p', 'P', 'm', 'M', 'r', 'R', 'q', 'Q', 'Enter', 'Escape',
]);

export function bindInput(input, canvas) {
  window.addEventListener('keydown', (ev) => {
    if (GAME_KEYS.has(ev.key)) ev.preventDefault();
    switch (ev.key) {
      case 'ArrowUp': case 'w': case 'W': input.up = true; break;
      case 'ArrowDown': case 's': case 'S': input.down = true; break;
      case 'ArrowLeft': case 'a': case 'A': input.left = true; break;
      case 'ArrowRight': case 'd': case 'D': input.right = true; break;
      default: break;
    }
    if (!ev.repeat) input.pressed.push(ev.key);
  });
  window.addEventListener('keyup', (ev) => {
    switch (ev.key) {
      case 'ArrowUp': case 'w': case 'W': input.up = false; break;
      case 'ArrowDown': case 's': case 'S': input.down = false; break;
      case 'ArrowLeft': case 'a': case 'A': input.left = false; break;
      case 'ArrowRight': case 'd': case 'D': input.right = false; break;
      default: break;
    }
  });
  canvas.addEventListener('mousedown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const y = (ev.clientY - rect.top) * (canvas.height / rect.height);
    input.clicks.push({ x, y });
  });
  // Losing focus must never leave a direction stuck on.
  window.addEventListener('blur', () => {
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
  });
}
