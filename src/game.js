// Score, timed missions and crash bookkeeping.
import { $ } from './ui.js';
import { VIBES } from './onboarding.js';
import { wallet } from './diamonds.js';

export function createGame(city, { onTarget, onToast, onChime }) {
  const game = { score: 0, crashes: 0, topHit: 0, damage: 0, delivered: 0, mission: null };
  let trail = [], next = 0, wait = 0, metres = 0, best = 0;
  try { best = Number(localStorage.getItem('surat-best')) || 0; } catch { /* private window */ }

  function add(points) {
    game.score += Math.round(points);
    if (game.score > best) {
      best = game.score;
      try { localStorage.setItem('surat-best', String(best)); } catch { /* private window */ }
    }
  }

  function begin(player) {
    let place = city.places.find((p) => p.id === trail[next]);
    if (!place) { // trail finished: pick somewhere new and not too far
      const near = city.places
        .map((p) => ({ p, d: Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) }))
        .filter((o) => o.d > 250 && o.d < 4000);
      place = near[(Math.random() * near.length) | 0]?.p || city.places[0];
    }
    next++;
    const distance = Math.hypot(place.pos.x - player.pos.x, place.pos.z - player.pos.z);
    game.mission = { place, time: distance / 9 + 40, reward: Math.round((200 + distance / 4) / 10) * 10 };
    onTarget(place);
  }

  return Object.assign(game, {
    best: () => best,
    start(vibe) {
      game.vibe = vibe;
      trail = (VIBES[vibe] || VIBES.history).trail;
      next = 0;
      game.mission = null;
      wait = 3;
    },
    goTo(place, player) {
      const distance = Math.hypot(place.pos.x - player.pos.x, place.pos.z - player.pos.z);
      game.mission = { place, time: distance / 9 + 40, reward: 200 };
      onTarget(place);
    },
    skip(player) {
      game.mission = null;
      wait = 0;
      begin(player);
    },
    bonus(points) { add(points); },
    hit(speed) {
      game.crashes++;
      game.topHit = Math.max(game.topHit, Math.round(speed * 3.6));
      game.damage = Math.min(100, game.damage + speed * 1.8);
      const points = Math.round(speed * speed * 0.5) * (game.vibe === 'chaos' ? 3 : 1);
      add(points);
      return points;
    },
    update(player, dt) {
      metres += Math.abs(player.speed) * dt;
      if (metres > 25) { add(metres / 5); metres = 0; }
      game.damage = Math.max(0, game.damage - dt * 2.5);
      const m = game.mission;
      if (game.busy) {
        // a delivery or a challenge has the mission panel
      } else if (!m) {
        if (trail.length && (wait -= dt) <= 0) begin(player);
      } else {
        m.time -= dt;
        const d = Math.hypot(m.place.pos.x - player.pos.x, m.place.pos.z - player.pos.z);
        if (d < m.place.radius) {
          const bonus = Math.max(0, Math.round(m.time)) * 4;
          add(m.reward + bonus);
          game.delivered++;
          wallet.missions++;
          wallet.earn(5);
          onChime();
          onToast(`🎯 ${m.place.name}! +${m.reward + bonus} · 💎 5`);
          game.mission = null;
          wait = 5;
          onTarget(null);
        } else {
          $('mission-title').textContent = m.place.name;
          $('mission-meta').textContent = `${d > 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`} · ${
            m.time > 0 ? `⏱ ${Math.floor(m.time / 60)}:${String(Math.floor(m.time % 60)).padStart(2, '0')} for bonus` : 'no rush now'} · +${m.reward}`;
        }
      }
      $('mission').hidden = !game.mission;
      $('score').textContent = game.score.toLocaleString('en-IN');
      $('crash-count').textContent = game.crashes;
      $('gem-count').textContent = wallet.diamonds;
      $('damage').style.width = `${game.damage}%`;
    },
  });
}
