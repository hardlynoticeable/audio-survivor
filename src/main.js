import './style.css'
import { AudioInput } from './audio.js'
import { Game } from './game.js'

const app = document.querySelector('#app')
app.innerHTML = `
  <div id="game-container">
    <div id="ui-overlay">
        <h1>Audio Survivor</h1>
        <button id="start-btn">START GAME</button>
        <div id="game-over" style="display: none; text-align: center;">
            <h2 style="font-size: 3em; color: #f00;">GAME OVER</h2>
            <p id="final-score" style="font-size: 1.5em; margin-bottom: 20px;">Score: 0</p>
            <button id="restart-btn">TRY AGAIN</button>
        </div>
        <div id="hud" style="display: none;">
            <!-- Note display removed as requested -->
        </div>
    </div>
    <canvas id="game-canvas"></canvas>
  </div>
`

const canvas = document.getElementById('game-canvas');
const game = new Game(canvas);
window.game = game; // Expose for debugging
const audio = new AudioInput();

const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const title = document.querySelector('h1');

const gameOverScreen = document.getElementById('game-over');
const finalScoreDisplay = document.getElementById('final-score');
const restartBtn = document.getElementById('restart-btn');

startBtn.addEventListener('click', async () => {
  try {
    await audio.init();
    startGame();
  } catch (e) {
    console.error(e);
    alert('Could not start audio engine.');
  }
});

restartBtn.addEventListener('click', () => {
  startGame();
});

function startGame() {
  startBtn.style.display = 'none';
  title.style.display = 'none';
  gameOverScreen.style.display = 'none';
  hud.style.display = 'block';

  game.start();

  // Start audio polling loop if not already running
  if (!window.audioPollStarted) {
    requestAnimationFrame(pollAudio);
    window.audioPollStarted = true;
  }
}

window.addEventListener('gameover', (e) => {
  hud.style.display = 'none';
  gameOverScreen.style.display = 'block';
  finalScoreDisplay.innerText = `Final Score: ${e.detail.score}`;
});

// Debug: Keyboard controls
const keysPressed = {};
window.addEventListener('keydown', (e) => {
  const key = e.key.toUpperCase();
  const validNotes = ["A", "B", "C", "D", "E", "F", "G"];
  if (validNotes.includes(key)) {
    keysPressed[key] = true;
  }
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toUpperCase();
  if (keysPressed[key]) {
    delete keysPressed[key];
  }
});

function pollAudio() {
  let note = null;

  // Check Keyboard first (Debug priority)
  const debugKeys = Object.keys(keysPressed);
  if (debugKeys.length > 0) {
    note = debugKeys[0]; // Just take first
  } else {
    // Check Mic
    const pitchData = audio.getPitch();
    if (pitchData && pitchData.note) {
      note = pitchData.note;
    }
  }

  // Send to game
  game.setInput(note);

  requestAnimationFrame(pollAudio);
}

// The pollAudio function is now defined inside the click listener to have access to keysPressed and game.setInput
// The original global pollAudio function is removed.
