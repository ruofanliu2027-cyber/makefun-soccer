// The match itself: players, the ball, possession, passing, shooting, stamina, pressing
// AI, goals and the clock. No drawing here; render.js paints this state.
import {
  BALL_FRICTION, BALL_GRAVITY, BALL_RADIUS, DRIBBLE_SPEED, FORMATION, GOAL, MATCH_SECONDS,
  PASS_SPEED, PITCH, PLAYER_RADIUS, PLAYER_SPEED, POSSESSION_RADIUS, SHOT_MAX_SPEED,
  SHOT_MIN_SPEED, SHOT_RISE, SPRINT_MULTIPLIER, STAMINA_DRAIN, STAMINA_MAX, STAMINA_REGEN,
  STEP, TACKLE_RADIUS, TACKLE_SECONDS, TEAM_AWAY, TEAM_HOME, TEAMS, GOAL_HOLD_SECONDS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_STEAL = 16;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Where a player stands at kick-off, from the formation fractions. */
function formationSpot(player, attackRight) {
  const spot = FORMATION[player.slot];
  const fx = attackRight ? spot.x : 1 - spot.x;
  return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + spot.y * PITCH.height };
}

function makePlayer(team, slot, random) {
  const player = {
    team, slot, num: FORMATION[slot].num, role: FORMATION[slot].role,
    x: 0, y: 0, vx: 0, vy: 0, stamina: STAMINA_MAX,
    facing: team === TEAM_HOME ? 0 : Math.PI,
    tackleTime: 0, pressJitter: random.range(0, Math.PI * 2),
  };
  return player;
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, receiver: null },
    clock: 0,
    score: [0, 0],
    phase: 'title',
    goalTimer: 0,
    goalTeam: null,
    crowd: 0.25,
    message: '',
    kickoffTeam: TEAM_HOME,
    controlled: null,
    lastTouch: null,
    auto: false,
    shotPower: 0,
  };

  function resetPositions(kickoffTeam) {
    for (const player of state.players) {
      const attackRight = player.team === TEAM_HOME;
      const spot = formationSpot(player, attackRight);
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.stamina = STAMINA_MAX;
      player.tackleTime = 0;
    }
    const kickoffPlayer = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    state.ball.x = PITCH.x + PITCH.width / 2;
    state.ball.y = PITCH.y + PITCH.height / 2;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = kickoffPlayer;
    state.ball.receiver = null;
    state.controlled = kickoffTeam === TEAM_HOME ? kickoffPlayer : null;
    state.lastTouch = kickoffPlayer;
  }

  function reset() {
    state.players = [];
    for (let team = 0; team < 2; team += 1) {
      for (let slot = 0; slot < FORMATION.length; slot += 1) state.players.push(makePlayer(team, slot, random));
    }
    state.clock = 0;
    state.score = [0, 0];
    state.phase = 'title';
    state.goalTimer = 0;
    state.goalTeam = null;
    state.crowd = 0.25;
    state.message = '';
    state.kickoffTeam = TEAM_HOME;
    state.shotPower = 0;
    resetPositions(TEAM_HOME);
  }

  /** The goal a team attacks: home attacks right, away attacks left. */
  function attackGoalX(team) {
    return team === TEAM_HOME ? PITCH.x + PITCH.width : PITCH.x;
  }

  function goalCentreY() {
    return PITCH.y + PITCH.height / 2;
  }

  function goalMouth(team) {
    const x = team === TEAM_HOME ? PITCH.x + PITCH.width : PITCH.x;
    return { x, y0: goalCentreY() - GOAL.mouth / 2, y1: goalCentreY() + GOAL.mouth / 2 };
  }

  /** Pick the home player who should be under the user's control right now. */
  function pickControlled() {
    const ball = state.ball;
    let best = null;
    let bestDistance = Infinity;
    for (const player of state.players) {
      if (player.team !== TEAM_HOME) continue;
      const d = distance(player, ball) + (player.role === 'GK' ? 400 : 0);
      if (d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    state.controlled = best;
  }

  /** A pass to the teammate best placed in the given direction (or toward a point). */
  function passBall(from, dirX, dirY) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== from.team || mate === from) continue;
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const d = Math.hypot(dx, dy);
      if (d < 30) continue;
      const align = (dx * dirX + dy * dirY) / d;
      const forward = mate.x * (from.team === TEAM_HOME ? 1 : -1);
      const score = align * 2 - d / 500 + forward / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return false;
    const dx = best.x - from.x;
    const dy = best.y - from.y;
    const d = Math.hypot(dx, dy);
    const speed = Math.min(PASS_SPEED, 320 + d * 0.9);
    state.ball.owner = null;
    state.ball.receiver = best;
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.vz = 0;
    state.ball.x = from.x + (dx / d) * (PLAYER_RADIUS + BALL_RADIUS + 2);
    state.ball.y = from.y + (dy / d) * (PLAYER_RADIUS + BALL_RADIUS + 2);
    state.lastTouch = from;
    return true;
  }

  /** A shot at the opposing goal; power 0..1 sets speed and how high the ball rises. */
  function shootBall(from, power, aimY) {
    // goalMouth(team) is the goal that team attacks, so the shooter aims at its own.
    const mouth = goalMouth(from.team);
    const targetX = mouth.x + (from.team === TEAM_HOME ? 6 : -6);
    const targetY = clamp(aimY ?? goalCentreY(), mouth.y0 + 12, mouth.y1 - 12);
    const dx = targetX - from.x;
    const dy = targetY - from.y;
    const d = Math.hypot(dx, dy);
    const speed = SHOT_MIN_SPEED + (SHOT_MAX_SPEED - SHOT_MIN_SPEED) * power;
    state.ball.owner = null;
    state.ball.receiver = null;
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.vz = SHOT_RISE * (0.35 + power);
    state.ball.x = from.x + (dx / d) * (PLAYER_RADIUS + BALL_RADIUS + 2);
    state.ball.y = from.y + (dy / d) * (PLAYER_RADIUS + BALL_RADIUS + 2);
    state.lastTouch = from;
    return true;
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    state.phase = 'goal';
    state.goalTimer = GOAL_HOLD_SECONDS;
    state.crowd = 1;
    state.message = `${TEAMS[team].name} score!`;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
  }

  function kickoff(team) {
    state.kickoffTeam = team;
    state.phase = 'play';
    state.message = '';
    resetPositions(team);
  }

  /** Where a player wants to be: formation spot, shifted upfield when attacking. */
  function supportSpot(player, hasBall) {
    const attackRight = player.team === TEAM_HOME;
    const spot = formationSpot(player, attackRight);
    const shift = hasBall ? 90 : 0;
    const dir = attackRight ? 1 : -1;
    return { x: clamp(spot.x + dir * shift, PITCH.x + 20, PITCH.x + PITCH.width - 20), y: spot.y };
  }

  /** Steer one AI player toward a point, at its (stamina-scaled) speed. */
  function steer(player, tx, ty, urgent) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      player.vx = 0;
      player.vy = 0;
      return;
    }
    const tired = 0.62 + 0.38 * (player.stamina / STAMINA_MAX);
    const speed = PLAYER_SPEED * tired * (urgent ? 1.12 : 0.85);
    player.vx = (dx / d) * speed;
    player.vy = (dy / d) * speed;
    player.facing = Math.atan2(dy, dx);
  }

  function updatePlayer(player, dt, input) {
    const isControlled = !state.auto && state.controlled === player && state.phase === 'play';
    if (isControlled) {
      const dir = input.direction();
      const hasBall = state.ball.owner === player;
      const sprint = input.sprinting() && (dir.x !== 0 || dir.y !== 0);
      if (sprint && player.stamina > 0) player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
      else player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN * dt);
      const tired = 0.62 + 0.38 * (player.stamina / STAMINA_MAX);
      const speed = PLAYER_SPEED * tired * (sprint ? SPRINT_MULTIPLIER : 1) * (hasBall ? DRIBBLE_SPEED : 1);
      player.vx = dir.x * speed;
      player.vy = dir.y * speed;
      if (dir.x !== 0 || dir.y !== 0) player.facing = Math.atan2(dir.y, dir.x);
    } else {
      aiMove(player, dt);
    }
    player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
  }

  function aiMove(player, dt) {
    const ball = state.ball;
    const myTeamHasBall = ball.owner !== null && ball.owner.team === player.team;
    const ballLoose = ball.owner === null;
    if (player.role === 'GK') {
      // The keeper holds the line and shadows the ball's height.
      const mouth = goalMouth(player.team === TEAM_HOME ? TEAM_AWAY : TEAM_HOME);
      const lineX = player.team === TEAM_HOME ? PITCH.x + 16 : PITCH.x + PITCH.width - 16;
      const targetY = clamp(ball.y, mouth.y0 - 26, mouth.y1 + 26);
      const targetX = lineX + (ballLoose || !myTeamHasBall ? (player.team === TEAM_HOME ? 1 : -1) * clamp(Math.abs(ball.x - lineX) / 14, 0, 26) : 0);
      steer(player, targetX, targetY, false);
      return;
    }
    if (ball.owner === player) {
      // The carrier drives at goal, veering away from the nearest tackler.
      const goalX = attackGoalX(player.team);
      let tx = goalX;
      let ty = goalCentreY() + Math.sin(player.pressJitter + state.clock) * 40;
      let nearest = null;
      let nearestD = Infinity;
      for (const opp of state.players) {
        if (opp.team === player.team) continue;
        const d = distance(opp, player);
        if (d < nearestD) {
          nearestD = d;
          nearest = opp;
        }
      }
      if (nearest && nearestD < 90) {
        const away = Math.atan2(player.y - nearest.y, player.x - nearest.x);
        tx = player.x + Math.cos(away) * 60 + (goalX - player.x) * 0.4;
        ty = player.y + Math.sin(away) * 60;
      }
      steer(player, tx, ty, true);
      // AI shoots when close, passes when crowded.
      const goalDist = Math.abs(goalX - player.x);
      if (goalDist < 260 && Math.abs(player.y - goalCentreY()) < 140 && random.next() < dt * 0.9) {
        shootBall(player, 0.55 + random.next() * 0.4, goalCentreY() + random.range(-50, 50));
      } else if (nearestD < 55 && random.next() < dt * 2.2) {
        const dirX = player.team === TEAM_HOME ? 1 : -1;
        passBall(player, dirX, random.range(-0.6, 0.6));
      }
      return;
    }
    if (myTeamHasBall) {
      // Off the ball, teammates push into space upfield.
      const spot = supportSpot(player, true);
      steer(player, spot.x, spot.y, false);
      return;
    }
    // Defending: the nearest outfielder presses the ball, the rest hold shape.
    let nearestMate = null;
    let nearestD = Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate.role === 'GK' || mate === player) continue;
      const d = distance(mate, ball);
      if (d < nearestD) {
        nearestD = d;
        nearestMate = mate;
      }
    }
    if (nearestMate === player || ballLoose) {
      steer(player, ball.x, ball.y, true);
    } else {
      const spot = supportSpot(player, false);
      steer(player, spot.x, spot.y, false);
    }
  }

  function updateBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const carrier = ball.owner;
      const fx = Math.cos(carrier.facing);
      const fy = Math.sin(carrier.facing);
      ball.x = carrier.x + fx * (PLAYER_RADIUS + BALL_RADIUS + 1);
      ball.y = carrier.y + fy * (PLAYER_RADIUS + BALL_RADIUS + 1);
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= BALL_GRAVITY * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
    const drag = Math.exp(-BALL_FRICTION * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    const inMouth = ball.y > goalCentreY() - GOAL.mouth / 2 && ball.y < goalCentreY() + GOAL.mouth / 2;
    // The keeper saves a fast ball he can reach right on his own goal line: the shot
    // is parried back into play instead of crossing the line.
    const speed = Math.hypot(ball.vx, ball.vy);
    const nearLine = (ball.vx < 0 && ball.x < PITCH.x + 14) || (ball.vx > 0 && ball.x > PITCH.x + PITCH.width - 14);
    if (inMouth && ball.z < 50 && speed > 350 && nearLine) {
      const threatened = ball.vx < 0 ? TEAM_HOME : TEAM_AWAY;
      const keeper = state.players.find((p) => p.team === threatened && p.role === 'GK');
      if (keeper && distance(keeper, ball) < 46) {
        ball.vx = -ball.vx * 0.45;
        ball.vy += random.range(-140, 140);
        ball.vz = 150;
        ball.x = threatened === TEAM_HOME ? PITCH.x + 4 : PITCH.x + PITCH.width - 4;
        state.crowd = Math.min(1, state.crowd + 0.2);
        return;
      }
    }
    // The ball crosses the line: a goal when it is inside the mouth and under the bar.
    if (ball.x < PITCH.x - 2) {
      if (inMouth && ball.z < GOAL.barHeight) {
        ball.x = PITCH.x - 10;
        scoreGoal(TEAM_AWAY);
        return;
      }
      ball.x = PITCH.x - 2;
      ball.vx = Math.abs(ball.vx) * 0.55;
    } else if (ball.x > PITCH.x + PITCH.width + 2) {
      if (inMouth && ball.z < GOAL.barHeight) {
        ball.x = PITCH.x + PITCH.width + 10;
        scoreGoal(TEAM_HOME);
        return;
      }
      ball.x = PITCH.x + PITCH.width + 2;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    if (ball.y < PITCH.y + BALL_RADIUS) {
      ball.y = PITCH.y + BALL_RADIUS;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y > PITCH.y + PITCH.height - BALL_RADIUS) {
      ball.y = PITCH.y + PITCH.height - BALL_RADIUS;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    // A loose ball is picked up by the first player close enough to reach it.
    if (ball.z < 24 && Math.hypot(ball.vx, ball.vy) < 620) {
      for (const player of state.players) {
        if (distance(player, ball) < POSSESSION_RADIUS) {
          ball.owner = player;
          ball.receiver = null;
          state.lastTouch = player;
          if (player.team === TEAM_HOME && !state.auto) pickControlled();
          break;
        }
      }
    }
  }

  /** A defender standing on the carrier wins the ball back after a short press. */
  function updateTackles(dt) {
    const ball = state.ball;
    if (!ball.owner || state.phase !== 'play') return;
    for (const opp of state.players) {
      if (opp.team === ball.owner.team) continue;
      if (distance(opp, ball.owner) < TACKLE_RADIUS) {
        opp.tackleTime += dt;
        if (opp.tackleTime > TACKLE_SECONDS) {
          const carrier = ball.owner;
          opp.tackleTime = 0;
          ball.owner = opp;
          ball.receiver = null;
          state.lastTouch = opp;
          state.crowd = Math.min(1, state.crowd + 0.15);
          if (opp.team === TEAM_HOME && !state.auto) pickControlled();
          return;
        }
      } else {
        opp.tackleTime = Math.max(0, opp.tackleTime - dt * 2);
      }
    }
  }

  function step(dt, input, sound) {
    let events = 0;
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      state.crowd = Math.max(0.3, state.crowd - dt * 0.1);
      if (state.goalTimer <= 0) kickoff(state.goalTeam === TEAM_HOME ? TEAM_AWAY : TEAM_HOME);
      return events;
    }
    if (state.phase !== 'play') return events;

    state.clock += dt;
    state.crowd = Math.max(0.2, state.crowd - dt * 0.02);
    if (state.clock >= MATCH_SECONDS) {
      state.clock = MATCH_SECONDS;
      state.phase = 'over';
      state.message = state.score[0] === state.score[1] ? 'Draw!' : `${TEAMS[state.score[0] > state.score[1] ? 0 : 1].name} win!`;
      if (sound) sound.whistle(3);
      return EVENT_OVER;
    }

    const carrier = state.ball.owner;
    if (!state.auto && carrier && carrier.team === TEAM_HOME && state.controlled === carrier) {
      // The user's shot charge is read by the renderer; shooting and passing are
      // triggered from main.js, which owns the input actions.
      state.shotPower = input.charge(dt);
    }
    for (const player of state.players) updatePlayer(player, dt, input);
    updateBall(dt);
    updateTackles(dt);
    if (state.phase === 'goal') events |= EVENT_GOAL;
    return events;
  }

  return {
    state,
    reset,
    kickoff,
    passBall,
    shootBall,
    pickControlled,
    step,
    goalCentreY,
    attackGoalX,
  };
}
