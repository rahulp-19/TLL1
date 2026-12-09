import './styles/main.css';
import { Game } from './core/Game.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');

if (!canvas || !uiRoot) {
  throw new Error('Failed to initialize THE LAST LIGHT: missing #game-canvas or #ui-root.');
}

const game = new Game(canvas, uiRoot);
game.start();

// Expose instance only for safe inspection during development
if (import.meta.env.DEV) {
  window.__THE_LAST_LIGHT__ = game;
}
