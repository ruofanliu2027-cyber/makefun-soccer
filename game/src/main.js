// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP, TEAM_HOME } from './config.js';
import { createRandom } from './random.js';
import { createSoundBank } from './audio.js';
import { createWorld, EVENT_GOAL, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSoundBank();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    sound.unlock();
    sound.click();
    world.reset();
    world.kickoff(TEAM_HOME);
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.whistle(1);
    announce('Playing. Riverside Rovers against Harbor Hawks. Two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const goals = world.state.score[0];
    if (goals > best) {
      best = goals;
      saveBest(best);
    }
    announce(`Full time. Riverside ${world.state.score[0]}, Harbor ${world.state.score[1]}.`);
  }

  /** Passes and shots are fired from the input actions, here, not inside the world. */
  function handlePlayActions(actions) {
    const state = world.state;
    const carrier = state.ball.owner;
    const click = input.takeClick();
    if (carrier && carrier.team === TEAM_HOME && state.controlled === carrier) {
      if (actions & ACTION_PASS) {
        const dir = input.direction();
        const dx = dir.x !== 0 || dir.y !== 0 ? dir.x : 1;
        const dy = dir.x !== 0 || dir.y !== 0 ? dir.y : 0;
        if (world.passBall(carrier, dx, dy)) sound.pass();
      } else if (click) {
        const dx = click.x - carrier.x;
        const dy = click.y - carrier.y;
        const d = Math.hypot(dx, dy);
        if (d > 10 && world.passBall(carrier, dx / d, dy / d)) sound.pass();
      }
      if (input.shootJustReleased()) {
        const power = Math.max(0.25, state.shotPower);
        const aimY = world.goalCentreY() + (input.direction().y * 55);
        if (world.shootBall(carrier, power, aimY)) {
          sound.kick(power);
          input.resetCharge();
        }
      }
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  }

  function handleActions() {
    // Actions are taken exactly once per frame, here: screen changes first, then,
    // while playing, the pass and shot actions for that frame.
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    handlePlayActions(actions);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, input, null);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, input, sound);
    if (events & EVENT_GOAL) {
      sound.cheer();
      announce(`${world.state.message} ${world.state.score[0]} — ${world.state.score[1]}.`);
    } else if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Riverside Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
