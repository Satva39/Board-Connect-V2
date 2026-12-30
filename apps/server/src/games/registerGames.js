import snakeLaddersEngine from './snake_ladders/engine.js';
import businessEngine from './business/engine.js';
import { registerGameEngine } from './registry.js';

// Register only complete, tested game modules here.
registerGameEngine('snake_ladders', snakeLaddersEngine);
registerGameEngine('business', businessEngine);
