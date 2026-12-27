// The arrival announcement, spoken like a Surti host rather than a robot:
// a Gujarati or Hindi voice when the device has one, lines written the way
// Surat actually talks, and human pacing — phrases, breaths, small pitch
// and speed changes — instead of one flat read-out.
import { $, state } from './ui.js';

// Each line carries both scripts: Gujarati for a Gujarati voice, and a
// roman Surti-Hinglish spelling that Hindi/Indian-English voices pronounce
// warmly instead of mangling.
const WELCOME = {
  plane: [
    ['કેમ છો! સુરતમાં તમારું સ્વાગત છે.', 'Kem cho! Surat ma tamaaru swaagat chhe.'],
    ['નીચે જુઓ, આ છે હીરા નગરી સુરત.', 'Neeche juo, aa chhe Heera Nagari, Surat.'],
  ],
  train: [
    ['કેમ છો! સુરત જંકશન આવી ગયું છે, ધીમે ધીમે ઉતરજો.', 'Kem cho! Surat Junction aavi gayu chhe, dheeme dheeme utarjo.'],
    ['આવો આવો, સુરત આવી ગયું! સામાન સંભાળજો.', 'Aavo aavo, Surat aavi gayu! Saamaan sambhaaljo.'],
  ],
  bus: [
    ['કેમ છો! છેલ્લું સ્ટોપ, સુરત. બધા ઉતરી જજો.', 'Kem cho! Chhellu stop, Surat. Badha utari jajo.'],
    ['આવો, રસ્તે રસ્તે સુરત પહોંચી ગયા.', 'Aavo, raste raste Surat pahonchi gayaa.'],
  ],
};
const SIGNATURE = ['અને હા, લોચો ખાધા વગર જતા નહીં!', 'Ane haa, locho khaadha vagar jataa nahi!'];
const SPECIALS = [
  ['આજની સ્પેશિયલ, ગોપાલ લોચો. સુરત નાસ્તામાં લોચો જ ખાય છે.', 'Aajni special, Gopal Locho. Surat naasta ma locho j khaay chhe.'],
  ['શેરીઓમાં હીરા છુપાયા છે. ભેગા કરો અને તાજ પહેરો.', 'Sherio ma heera chhupaaya chhe. Bhega karo ane taaj pahero.'],
  ['પોંકની સીઝન છે. શિયાળામાં જ મળે, ચૂકતા નહીં.', 'Ponk ni season chhe. Shiyaala ma j male, chookta nahi.'],
  ['ખબર છે? સોસ્યો સોડા સુરતમાં જ જન્મ્યો હતો.', 'Khabar chhe? Sosyo soda Surat ma j janmyo hato.'],
  ['સુરતનો કિલ્લો સોળમી સદીમાં બંદર સાચવવા બન્યો હતો.', 'Surat no killo solmi sadi ma bandar saachavva banyo hato.'],
  ['સુરત ડાયમંડ બુર્સ દુનિયાની સૌથી મોટી ઓફિસ ઇમારતોમાંની એક છે.', 'Surat Diamond Bourse duniya ni sauthi moti office imaarat ma ni ek chhe.'],
  ['અનિકેતની ટિપ, સાંજે ગોલ્ફ સાઇડ પર એક રાઉન્ડ મારજો.', 'Aniket ni tip, saanje Golf Side par ek round maarjo.'],
  ['પગ અકડાઈ ગયા? રિબાઉન્સમાં જઈને કૂદી આવો.', 'Pag akdaai gayaa? Rebounce ma jaine koodi aavo.'],
  ['સુરતી નિયમ નંબર એક, કોલ્ડ કોકોને ક્યારેય ના નહીં.', 'Surti niyam number ek, cold coco ne kyaarey naa nahi.'],
  ['રસાવાળા ખમણ ચાખજો, ચમચીથી ખવાય એવા ખમણ ફક્ત સુરતમાં.', 'Rasaawaala khaman chaakhjo, chamchi thi khavaay evaa khaman fakt Surat ma.'],
  ['અનિકેતની ટિપ, દિવસ સુવાલી બીચના સૂર્યાસ્તથી પૂરો કરજો.', 'Aniket ni tip, divas Suvali Beach na suryaast thi pooro karjo.'],
  ['ગોપી તળાવ પંદરસોની શરૂઆતમાં વેપારી મલિક ગોપીએ ખોદાવ્યું હતું.', 'Gopi Talav pandarso ni sharuaat ma vepaari Malik Gopi e khodaavyu hatu.'],
];

// Short things the city says while you ride (spoken now and then, softly).
export const SURTI_SPOKEN = [
  ['કેમ છો, રાઇડર!', 'Kem cho, rider!'],
  ['લોચો ખાધો?', 'Locho khaadho?'],
  ['ચા પીશો?', 'Cha peesho?'],
  ['કાયપો છે!', 'Kaypo chhe!'],
  ['ધીમે ધીમે, શહેર ક્યાંય ભાગતું નથી.', 'Dheeme dheeme, shaher kyaay bhaagtu nathi.'],
  ['ઘારી ખાધી?', 'Ghari khaadhi?'],
  ['કાપડ માર્કેટ, ફેક્ટરી રેટમાં સાડી!', 'Kaapad Market, factory rate ma saadi!'],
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
voices?.addEventListener?.('voiceschanged', () => voices.getVoices());

// Prefer a voice that sounds like home: Gujarati first, then Hindi, then
// Indian English — warmer named voices ahead of the flat default ones.
function pickVoice() {
  const all = voices?.getVoices() || [];
  const lang = (v) => v.lang.replace('_', '-').toLowerCase();
  const warm = /heera|priya|lekha|kalpana|swara|veena|female|woman/i;
  const rank = (v) =>
    (lang(v).startsWith('gu') ? 0 : lang(v).startsWith('hi') ? 1 : lang(v) === 'en-in' ? 2 : lang(v).startsWith('en') ? 3 : 9)
    - (warm.test(v.name) ? 0.5 : 0)
    - (v.localService ? 0.1 : 0);
  return all.slice().sort((a, b) => rank(a) - rank(b))[0] || null;
}

// Speak phrase by phrase with breaths between, and let pitch and pace
// wander a little the way a person's do. `soft` is for passing remarks.
let speaking = 0;
function speakPhrases(phrases, { soft = false } = {}) {
  if (!voices || state.muted) return;
  const voice = pickVoice();
  const gujarati = voice?.lang.replace('_', '-').toLowerCase().startsWith('gu');
  const ticket = ++speaking;
  let i = 0;
  const next = () => {
    if (ticket !== speaking || i >= phrases.length || state.muted) return;
    const text = phrases[i][gujarati ? 0 : 1];
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || 'hi-IN';
    // a greeting lifts, a tip settles; nothing sits at one flat speed
    u.rate = (soft ? 0.98 : 0.94) + (i % 3) * 0.035 + Math.random() * 0.02;
    u.pitch = 1.04 + (i === 0 ? 0.07 : 0) + Math.random() * 0.05;
    u.volume = soft ? 0.55 : 0.92;
    u.onend = () => setTimeout(next, soft ? 120 : 260 + Math.random() * 220); // a breath
    u.onerror = () => setTimeout(next, 60);
    i++;
    voices.speak(u);
  };
  next();
}

// Phones only allow speech that begins with a tap, so call this from the start button.
export function unlockVoice() {
  if (voices && !state.muted) voices.speak(new SpeechSynthesisUtterance(' '));
}

export function hush() {
  speaking++;
  voices?.cancel();
}

// One short Surti remark, now and then, while riding.
export function speakSurti(index) {
  if (!voices || state.muted || voices.speaking) return;
  speakPhrases([SURTI_SPOKEN[index % SURTI_SPOKEN.length]], { soft: true });
}

let timer = 0;
export function announce(arrival) {
  const n = turn(), welcomes = WELCOME[arrival] || WELCOME.train;
  const phrases = [welcomes[n % welcomes.length], SIGNATURE, SPECIALS[n % SPECIALS.length]];
  if (state.name) phrases.splice(1, 0, [`સ્વાગત છે, ${state.name}.`, `Swaagat chhe, ${state.name}.`]);
  $('announce').textContent = `📢 ${phrases.map((p) => p[1]).join(' ')}`;
  $('announce').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('announce').hidden = true), 14000);
  voices?.cancel();
  speakPhrases(phrases);
}
