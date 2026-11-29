/**
 * Screenshot staging for make.fun evaluation.
 * Supports ?shot=start|play|end&seed=NNN URL parameters.
 */
export function initShots(game) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = parseInt(params.get('seed') || '12345', 10);

  if (!shot) return null;

  // Override seed for consistent screenshots
  game.setSeed(seed);

  return {
    shot,
    seed,
    ready: false,
    capture: () => {
      const canvas = document.getElementById('canvas');
      return canvas.toDataURL('image/jpeg', 0.9);
    }
  };
}

export function checkShotReady(shots, game) {
  if (!shots) return false;

  switch (shots.shot) {
    case 'start':
      // Title screen visible
      return !document.getElementById('title-screen').classList.contains('hidden');

    case 'play':
      // In gameplay, HUD visible, player on asteroid
      return !document.getElementById('hud').classList.contains('hidden') &&
             game.state === 'play' &&
             game.player && game.player.mesh;

    case 'end':
      // Win or lose screen visible
      return !document.getElementById('win-screen').classList.contains('hidden') ||
             !document.getElementById('lose-screen').classList.contains('hidden');

    default:
      return false;
  }
}