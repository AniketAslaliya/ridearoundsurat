// The arrival announcement, spoken by the browser's own voice.
import { $, state } from './ui.js';

const WELCOME = {
  plane: ['Ladies and gentlemen, welcome to Surat.', 'This is your captain. Below us, the Diamond City.', 'Cabin crew, we are landing in Surat.'],
  train: ['Attention please. You are arriving at Surat Junction.', 'Passengers, this is Surat. Please mind the gap.', 'The train is pulling into the Diamond City.'],
  bus: ['Surat bus station. Everybody down, please.', 'Last stop, Surat. Collect your bags.', 'You have reached the Diamond City by road.'],
};
export const SIGNATURE = 'Enjoy the good taste of Flowjo. Come on.';
const SPECIALS = [
  'Today’s special: oil locho at Gopal Locho. Surat eats it for breakfast.',
  'Diamonds are hiding on the streets. Collect them and buy yourself a crown.',
  'It is ponk season. Roasted green jowar with sev, only in winter.',
  'Did you know? The Sosyo soda was born right here in Surat.',
  'Surat Castle was built in the sixteenth century to guard the port.',
  'The Surat Diamond Bourse is one of the largest office buildings in the world.',
  'Aniket’s tip: swing a club at The Golf Side after dark.',
  'Legs stiff from the journey? Go and jump at Rebounce.',
  'Surti rule number one: never say no to cold coco.',
  'Try rasawala khaman, the only khaman you eat with a spoon.',
  'Aniket’s tip: end the day with a sunset at Suvali Beach.',
  'Gopi Talav was first dug in the early fifteen hundreds by a merchant.',
];

// a random start for each new visitor, then the next line on every arrival
function turn() {
  let n;
  try { n = Number(localStorage.getItem('surat-announce') ?? NaN); } catch { /* private window */ }
  if (!Number.isInteger(n)) n = Math.floor(Math.random() * 3600);
  try { localStorage.setItem('surat-announce', String(n + 1)); } catch { /* private window */ }
  return n;
}

const voices = window.speechSynthesis;
voices?.getVoices(); // some browsers load the list only after it is first asked for

// Phones only allow speech that begins with a tap, so call this from the start button.
export function unlockVoice() {
  if (voices && !state.muted) voices.speak(new SpeechSynthesisUtterance(' '));
}

export function hush() {
  voices?.cancel();
}

let timer = 0;
export function announce(arrival) {
  const n = turn(), welcomes = WELCOME[arrival] || WELCOME.train;
  const lines = [`${welcomes[n % welcomes.length]}${state.name ? ` Welcome, ${state.name}.` : ''}`, SIGNATURE, SPECIALS[n % SPECIALS.length]];
  $('announce').textContent = `📢 ${lines.join(' ')}`;
  $('announce').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('announce').hidden = true), 14000);
  if (!voices || state.muted) return;
  voices.cancel();
  const all = voices.getVoices();
  const voice = all.find((v) => v.lang.replace('_', '-') === 'en-IN') || all.find((v) => v.lang.startsWith('en'));
  for (const line of lines) {
    const u = new SpeechSynthesisUtterance(line);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || 'en-IN';
    u.rate = 0.95;
    voices.speak(u);
  }
}
