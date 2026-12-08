// Everything the eye sees: the pitch and its markings, both goals, the two kits, the
// ball with its shadow, the crowd, the scoreboard and clock, and the title, goal and
// full-time screens. Pure drawing from the world state; no game logic here.
import {
  BALL_RADIUS, GOAL, HUD_HEIGHT, MATCH_SECONDS, PITCH, PLAYER_RADIUS, STEP, TEAMS,
  TEAM_HOME, VIEW_HEIGHT, VIEW_WIDTH,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function formatClock(secondsLeft) {
  const total = Math.max(0, Math.ceil(secondsLeft));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  let time = 0;

  function drawCrowd(y, height, excitement, seedOffset) {
    // Two stands of dots: each fan a coloured speck that hops when the crowd roars.
    for (let i = 0; i < 220; i += 1) {
      const x = 8 + ((i * 53 + seedOffset) % (VIEW_WIDTH - 16));
      const row = Math.floor(i / 55);
      const baseY = y + 8 + row * ((height - 16) / 3);
      const bounce = excitement * excitement * Math.abs(Math.sin(time * 9 + i * 1.7)) * 7;
      const hue = (i * 37 + seedOffset) % 360;
      ctx.fillStyle = `hsl(${hue} 60% ${38 + (i % 5) * 6}%)`;
      ctx.beginPath();
      ctx.arc(x, baseY - bounce, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    ctx.fillStyle = '#2e8b3a';
    ctx.fillRect(0, HUD_HEIGHT, VIEW_WIDTH, VIEW_HEIGHT - HUD_HEIGHT);
    // Mowing stripes.
    ctx.fillStyle = '#2a7f35';
    for (let i = 0; i < 8; i += 1) {
      if (i % 2 === 0) ctx.fillRect(PITCH.x + (i * PITCH.width) / 8, PITCH.y, PITCH.width / 8, PITCH.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 3, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and penalty spots, both ends.
    for (const side of [0, 1]) {
      const left = side === 0;
      const boxW = 118;
      const boxH = 250;
      const sixW = 52;
      const sixH = 150;
      const boxX = left ? PITCH.x : PITCH.x + PITCH.width - boxW;
      const sixX = left ? PITCH.x : PITCH.x + PITCH.width - sixW;
      ctx.strokeRect(boxX, PITCH.y + (PITCH.height - boxH) / 2, boxW, boxH);
      ctx.strokeRect(sixX, PITCH.y + (PITCH.height - sixH) / 2, sixW, sixH);
      const spotX = left ? PITCH.x + 84 : PITCH.x + PITCH.width - 84;
      ctx.beginPath();
      ctx.arc(spotX, PITCH.y + PITCH.height / 2, 3, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      const cx = left ? PITCH.x : PITCH.x + PITCH.width;
      const cyTop = PITCH.y;
      const cyBottom = PITCH.y + PITCH.height;
      ctx.beginPath();
      ctx.arc(cx, cyTop, 12, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cyBottom, 12, left ? -Math.PI / 2 : Math.PI, left ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
  }

  function drawGoal(side) {
    const left = side === 0;
    const x = left ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
    const y0 = PITCH.y + PITCH.height / 2 - GOAL.mouth / 2;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x, y0, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x, y0 + (i * GOAL.mouth) / 5);
      ctx.lineTo(x + GOAL.depth, y0 + (i * GOAL.mouth) / 5);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(left ? PITCH.x - 4 : PITCH.x + PITCH.width, y0 - 4, 4, GOAL.mouth + 8);
    ctx.fillRect(left ? PITCH.x - 4 : PITCH.x + PITCH.width, y0 - 4, GOAL.depth + 4, 4);
    ctx.fillRect(left ? PITCH.x - 4 : PITCH.x + PITCH.width, y0 + GOAL.mouth, GOAL.depth + 4, 4);
  }

  function drawPlayer(player, isControlled) {
    const team = TEAMS[player.team];
    const kit = player.role === 'GK' ? team.keeper : team.kit;
    // Stamina ring under the controlled player, and a marker above.
    if (isControlled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 14);
      ctx.lineTo(player.x - 6, player.y - PLAYER_RADIUS - 22);
      ctx.lineTo(player.x + 6, player.y - PLAYER_RADIUS - 22);
      ctx.closePath();
      ctx.fill();
    }
    // Shadow, body, trim ring and shirt number.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(player.x + 2, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS - 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.num), player.x, player.y + 0.5);
    // A tired player shows a small stamina bar.
    if (player.stamina < 55) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(player.x - 14, player.y + PLAYER_RADIUS + 4, 28, 4);
      ctx.fillStyle = player.stamina < 25 ? '#f59e0b' : '#facc15';
      ctx.fillRect(player.x - 14, player.y + PLAYER_RADIUS + 4, 28 * (player.stamina / 100), 4);
    }
  }

  function drawBall(ball) {
    // The shadow stays on the grass while the ball itself rises with its height.
    const shadowScale = Math.max(0.4, 1 - ball.z / 220);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y, BALL_RADIUS * shadowScale, BALL_RADIUS * 0.45 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const y = ball.y - ball.z;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, y, BALL_RADIUS - 1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(ball.x, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Motion streak when the ball flies.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 420) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 26, y - (ball.vy / speed) * 26);
      ctx.lineTo(ball.x - (ball.vx / speed) * 8, y - (ball.vy / speed) * 8);
      ctx.stroke();
    }
  }

  function drawScoreboard(state) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, VIEW_WIDTH, HUD_HEIGHT);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cy = HUD_HEIGHT / 2;
    ctx.fillText(TEAMS[0].name, 190, cy);
    ctx.fillText(TEAMS[1].name, VIEW_WIDTH - 190, cy);
    // Score chips in each team's kit colour.
    ctx.fillStyle = TEAMS[0].kit;
    roundRect(ctx, 330, cy - 16, 52, 32, 6);
    ctx.fill();
    ctx.fillStyle = TEAMS[1].kit;
    roundRect(ctx, VIEW_WIDTH - 382, cy - 16, 52, 32, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(String(state.score[0]), 356, cy + 1);
    ctx.fillText(String(state.score[1]), VIEW_WIDTH - 356, cy + 1);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('–', VIEW_WIDTH / 2, cy);
    // The clock, and the cup name beneath the score.
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(formatClock(MATCH_SECONDS - state.clock), VIEW_WIDTH / 2, cy - 22 > 8 ? cy - 22 : cy);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('RIVERSIDE CUP', VIEW_WIDTH / 2, cy + 18);
    // Shot-charge meter while the user holds Space.
    if (state.shotPower > 0 && state.ball.owner === state.controlled) {
      const w = 130;
      const x = VIEW_WIDTH / 2 - w / 2;
      const y = HUD_HEIGHT - 8;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x, y, w, 6);
      ctx.fillStyle = state.shotPower > 0.66 ? '#ef4444' : '#facc15';
      ctx.fillRect(x, y, w * state.shotPower, 6);
    }
  }

  function drawBanner(text, subtext, colour) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, VIEW_HEIGHT / 2 - 62, VIEW_WIDTH, 124);
    ctx.fillStyle = colour;
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 12);
    if (subtext) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = '20px sans-serif';
      ctx.fillText(subtext, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 38);
    }
  }

  function drawOverlay(state, screen) {
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(4,20,10,0.72)';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 58px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RIVERSIDE CUP', VIEW_WIDTH / 2, 168);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('Street Strikers Soccer', VIEW_WIDTH / 2, 212);
      ctx.font = '18px sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('5-a-side arcade football — outscore the Harbor Hawks before full time.', VIEW_WIDTH / 2, 258);
      ctx.fillText('WASD / Arrows — move     Shift — sprint (drains stamina)', VIEW_WIDTH / 2, 300);
      ctx.fillText('Hold SPACE — charge a shot, release to shoot     X or CLICK — pass', VIEW_WIDTH / 2, 328);
      ctx.fillText('Your controlled player wears the white ring. Press hard, pass smart.', VIEW_WIDTH / 2, 356);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('Press SPACE or click to kick off', VIEW_WIDTH / 2, 420 + Math.sin(time * 3) * 4);
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      drawBanner('PAUSED', 'Press P or SPACE to resume', '#f8fafc');
    } else if (screen === SCREEN_OVER) {
      ctx.fillStyle = 'rgba(4,20,10,0.78)';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      const home = state.score[0];
      const away = state.score[1];
      const result = home === away ? 'DRAW' : home > away ? 'RIVERSIDE WIN!' : 'HARBOR WIN';
      drawBanner('FULL TIME', `${TEAMS[0].short} ${home} — ${away} ${TEAMS[1].short}    •    ${result}`, home >= away ? '#fbbf24' : '#f87171');
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Press SPACE or click to play again', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 92);
    } else if (state.phase === 'goal') {
      const team = TEAMS[state.goalTeam ?? 0];
      drawBanner('GOAL!', `${team.name} — ${state.score[0]} : ${state.score[1]}`, '#fbbf24');
    }
  }

  function draw(state, screen, best) {
    time += STEP;
    ctx.fillStyle = '#0b1f14';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    drawCrowd(HUD_HEIGHT + 2, PITCH.y - HUD_HEIGHT - 4, state.crowd, 0);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    drawCrowd(PITCH.y + PITCH.height + 4, VIEW_HEIGHT - PITCH.y - PITCH.height - 8, state.crowd, 900);
    // Draw the ball under the players when it is on the ground, over them in the air.
    const ballHigh = state.ball.z > 30;
    if (!ballHigh) drawBall(state.ball);
    for (const player of state.players) drawPlayer(player, state.controlled === player && screen === SCREEN_PLAY);
    if (ballHigh) drawBall(state.ball);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY && state.phase === 'play') {
      const hint = 'WASD move · Shift sprint · hold SPACE shoot · X / click pass · P pause';
      ctx.font = '12px sans-serif';
      const hintWidth = ctx.measureText(hint).width;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(8, VIEW_HEIGHT - 22, hintWidth + 12, 18);
      ctx.fillStyle = 'rgba(248,250,252,0.9)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(hint, 14, VIEW_HEIGHT - 9);
    }
    drawOverlay(state, screen);
    void best;
  }

  return { draw };
}
