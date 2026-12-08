// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed time, with both teams driven by the same AI
// that plays the match, so the frame is what a real game looks like and the same seed
// always gives the same frame.
import { PITCH, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const SAMPLE_SECONDS = 1 / 30;

const FAKE_INPUT = {
  direction: () => ({ x: 0, y: 0 }),
  sprinting: () => false,
  charge: () => 0,
  takeActions: () => 0,
  takeClick: () => null,
  shootJustReleased: () => false,
};

/** Run the world forward in fixed steps, ignoring the fake input's actions. */
function simulate(world, seconds) {
  for (let t = 0; t < seconds; t += STEP) world.step(STEP, FAKE_INPUT, null);
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  world.state.auto = true;
  if (name === 'play') {
    world.kickoff(0);
    simulate(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    world.kickoff(0);
    simulate(world, 1.5);
    if (world.state.phase !== 'play') {
      // A freak early goal already happened: restart the move from kick-off.
      world.kickoff(0);
    }
    // Stage a real scoring chance with the real rules: the home striker takes the
    // ball at the edge of the box and shoots, and the physics steps the ball into
    // the net — the frame is a goal the game itself scored.
    const striker = world.state.players.find((p) => p.team === 0 && p.role === 'FW');
    striker.x = PITCH.x + PITCH.width - 120;
    striker.y = world.goalCentreY() - 34;
    striker.facing = 0;
    world.state.ball.owner = striker;
    world.shootBall(striker, 0.9, world.goalCentreY() + 62);
    for (let t = 0; t < 3; t += SAMPLE_SECONDS) {
      world.step(SAMPLE_SECONDS, FAKE_INPUT, null);
      if (world.state.phase === 'goal') break;
    }
    // Hold the celebration a beat so the GOAL! banner and the ball in the net show.
    simulate(world, 0.7);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    world.kickoff(0);
    simulate(world, 130);
    return { screen: SCREEN_OVER };
  }
  simulate(world, START_SECONDS);
  return { screen: SCREEN_TITLE };
}
