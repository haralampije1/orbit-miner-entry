/**
 * Orbit Miner - Main entry point.
 * Boots the game, handles ?shot= and ?seed= URL parameters for screenshots.
 */
import { Game, STATE_TITLE, STATE_PLAY, STATE_WON, STATE_LOST } from './game.js';
import { CONFIG } from './config.js';

const canvas = document.getElementById('canvas');

async function main() {
  // Handle URL parameters for screenshots
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedParam = parseInt(params.get('seed') || '', 10);
  const seed = Number.isInteger(seedParam) ? seedParam : 12345;

  // Set seed input value
  const seedInput = document.getElementById('seed-input');
  if (seedInput) seedInput.value = seed;

  const game = new Game(canvas);
  await game.init();

  // Override seed if specified
  if (seedParam) {
    game.setSeed(seed);
  }

  // If shot parameter, stage the shot
  if (shot) {
    // Wait for game to be ready, then stage
    let staged = false;
    const checkReady = () => {
      if (!staged) {
        if (shot === 'start' && game.state === STATE_TITLE) {
          staged = true;
          setTimeout(() => {
            window.__shotReady = true;
          }, 500);
        } else if (shot === 'play' && game.state === STATE_PLAY) {
          staged = true;
          setTimeout(() => {
            window.__shotReady = true;
          }, 500);
        } else if (shot === 'end' && (game.state === STATE_WON || game.state === STATE_LOST)) {
          staged = true;
          setTimeout(() => {
            window.__shotReady = true;
          }, 500);
        }
      }
      if (!staged) {
        requestAnimationFrame(checkReady);
      }
    };
    requestAnimationFrame(checkReady);
  }
}

main().catch(console.error);