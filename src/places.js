// Favourite spots, food stops and shops. lat/lon are approximate real positions.
import { FAVOURITES, coordinates } from './favourites.js';

export const ORIGIN = { lat: 21.165, lon: 72.790 };
export const SCALE = 1; // the city data is 1:1, in metres

export function project(lat, lon) {
  return {
    x: (lon - ORIGIN.lon) * 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180) * SCALE,
    z: -(lat - ORIGIN.lat) * 110540 * SCALE,
  };
}

const CITY = [
  { id: 'station', name: 'Surat Railway Station', gu: 'સુરત સ્ટેશન', at: [21.2051, 72.8411], model: 'station', station: true,
    info: 'One of the busiest stations on the Mumbai–Delhi line. Half the city seems to be catching a train.' },
  { id: 'bus', name: 'Central Bus Station', gu: 'બસ સ્ટેશન', at: [21.2035, 72.8385], model: 'busdepot',
    info: 'Buses to every corner of Gujarat leave from here, right beside the railway station.' },
  { id: 'airport', name: 'Surat Airport', gu: 'સુરત એરપોર્ટ', at: [21.1175, 72.7420], model: 'terminal',
    info: 'Surat International Airport, out on Dumas Road.' },
  { id: 'castle', name: 'Surat Castle', gu: 'સુરતનો કિલ્લો', at: [21.1958, 72.8183], model: 'castle',
    info: 'Built in the 16th century on the bank of the Tapi to guard the city and its port against Portuguese raids.' },
  { id: 'clock', name: 'Clock Tower', gu: 'ઘડિયાળ ટાવર', at: [21.1990, 72.8340], model: 'clocktower',
    info: 'A Victorian-era tower that once could be seen from across the old city.' },
  { id: 'gopi', name: 'Gopi Talav', gu: 'ગોપી તળાવ', at: [21.1893, 72.8290], model: 'gopi_talav',
    info: 'A stepped lake first dug in the early 1500s by the merchant Malik Gopi, restored as a city garden.' },
  { id: 'textile', name: 'Textile Market', gu: 'કાપડ માર્કેટ', at: [21.1885, 72.8425], model: 'textile_market',
    info: 'Ring Road’s cloth markets. A huge share of India’s synthetic sarees starts its journey here.' },
  { id: 'bridge', name: 'Cable-stayed Bridge', gu: 'કેબલ બ્રિજ', at: [21.1810, 72.7975], bridge: true,
    info: 'The lit-up cable bridge across the Tapi. Evening is the best time to cross it.' },
  { id: 'temple', name: 'Ambika Niketan Temple', gu: 'અંબિકા નિકેતન', at: [21.1785, 72.7935], model: 'temple',
    info: 'A much-loved temple to Ambaji on the Athwalines side of the river.' },
  { id: 'science', name: 'Science Centre', gu: 'સાયન્સ સેન્ટર', at: [21.1710, 72.7925], model: 'science_centre',
    info: 'Planetarium dome, museum and galleries at City Light.' },
  { id: 'diamond', name: 'Surat Diamond Bourse', gu: 'ડાયમંડ બુર્સ', at: [21.1135, 72.7925], model: 'diamond_bourse',
    info: 'One of the largest office buildings in the world, built for the trade that cuts most of the planet’s diamonds.' },
  { id: 'dumas', name: 'Dumas Beach', gu: 'ડુમસ બીચ', at: [21.0795, 72.7130], beach: true,
    info: 'Black sand, sea breeze, and a plate of bhajiya. Surat’s Sunday evening.' },
  { id: 'river', name: 'Tapi Riverfront', gu: 'તાપી રિવરફ્રન્ટ', at: [21.1935, 72.8125], dock: true,
    info: 'The Tapi is the city’s spine. Take a boat out and see the bridges from below.' },
  { id: 'suvali', name: 'Suvali Beach', gu: 'સુવાલી બીચ', at: [21.1621, 72.6411], beach: true,
    info: 'A quiet, wide stretch of Arabian Sea coast beyond Hazira.' },
  { id: 'sarthana', name: 'Sarthana Nature Park', gu: 'સરથાણા નેચર પાર્ક', at: [21.2350, 72.8850], model: 'neem',
    info: 'Surat’s zoo and nature park on the Kamrej road — lions, tigers and a lot of shade.' },
  { id: 'aquarium', name: 'Bose Aquarium, Pal', gu: 'માછલીઘર, પાલ', at: [21.1830, 72.7820], model: 'science_centre',
    info: 'The Jagdishchandra Bose Aquarium at Pal, where half of Surat learnt what a shark looks like.' },
  { id: 'vr', name: 'VR Surat, Dumas Road', gu: 'વીઆર સુરત', at: [21.1430, 72.7630], model: 'office',
    info: 'The big mall on Dumas Road — Vesu and Piplod’s weekend living room.' },
  // ---- where Surat eats
  { id: 'locho', name: 'Gopal Locho', gu: 'ગોપાલ લોચો', at: [21.2047, 72.8380], dish: 'locho',
    info: 'Soft steamed gram-flour locho with oil, sev and green chutney. Surat’s breakfast.' },
  { id: 'jani', name: 'Jani Locho & Khaman', gu: 'જાની લોચો', at: [21.1868, 72.8135], dish: 'locho',
    info: 'A Surti favourite, with more kinds of locho than you thought possible.' },
  { id: 'khaman', name: 'Surat Khaman House', gu: 'ખમણ', at: [21.1939, 72.8250], dish: 'khaman',
    info: 'Soft, spongy khaman with tempered mustard seeds and green chilli, in Gopipura.' },
  { id: 'coco', name: 'A One Cold Coco', gu: 'કોલ્ડ કોકો', at: [21.1971, 72.8213], dish: 'coco',
    info: 'Thick, chilled, chocolatey. Surtis drink it at any hour.' },
  { id: 'ghari', name: 'Shah Jamnadas Ghariwala', gu: 'ઘારી', at: [21.1988, 72.8248], dish: 'ghari',
    info: 'Ghee-rich mawa sweet, eaten by the kilo on Chandani Padvo.' },
  { id: 'ponk', name: 'Jay Jalaram Ponk', gu: 'પોંક', at: [21.1985, 72.8109], dish: 'ponk',
    info: 'Tender roasted green jowar with sev. It only comes in winter.' },
  { id: 'alupuri', name: 'Khalid Alu Puri', gu: 'આલુ પુરી', at: [21.2216, 72.7953], dish: 'alupuri',
    info: 'Rander’s alu puri: crisp puris buried under hot ragda.' },
  { id: 'bhajiya', name: 'Lashkari Bhajiya House', gu: 'ભજિયા', at: [21.0836, 72.7199], dish: 'bhajiya',
    info: 'The Dumas ritual: hot tomato bhajiya before the beach.' },
  { id: 'khavsa', name: 'J J Aloo Puri & Khavsa', gu: 'ખાવસા', at: [21.1850, 72.8142], dish: 'khavsa',
    info: 'Khavsa: noodles under coconut curry and crunchy toppings, a Burmese visitor that Surat made its own.' },
  { id: 'rasawala', name: 'Jalaram Rasawala Khaman', gu: 'રસાવાળા ખમણ', at: [21.1961, 72.8203], dish: 'rasawala',
    info: 'Khaman drowned in a hot, tangy rasa. Only in Surat would khaman come as a soup.' },
  { id: 'dhokla', name: 'Ashirwad Dhokla', gu: 'ઢોકળા', at: [21.2068, 72.8495], dish: 'dhokla',
    info: 'Steamed white dhokla with a dusting of red chilli.' },
  { id: 'frankie', name: 'Jay Ambe Frankie', gu: 'ફ્રેન્કી', at: [21.1562, 72.7671], dish: 'frankie',
    info: 'Rolled, grilled and eaten standing up on an evening out.' },
  { id: 'khamni', name: 'Madhi Ni Khamni', gu: 'સેવ ખમણી', at: [21.2035, 72.7942], dish: 'khamni',
    info: 'Crumbled chana dal under a blanket of sev, pomegranate on top.' },
  { id: 'nankhatai', name: 'Dotivala Bakery', gu: 'નાનખટાઈ', at: [21.1867, 72.8124], dish: 'nankhatai',
    info: 'Surat’s nankhatai and Irani biscuits have roots in the Dutch bakers of the old port.' },
  { id: 'undhiyu', name: 'Jalaram Khichdi', gu: 'ઊંધિયું', at: [21.1706, 72.7888], dish: 'undhiyu',
    info: 'Winter vegetables cooked together. Surti undhiyu is green, with papdi and ponk-season flavour.' },
  { id: 'egg', name: 'Bobby Eggs Centre', gu: 'ઈંડા', at: [21.1970, 72.8366], dish: 'egg',
    info: 'Surat’s egg carts and centres turn out more dishes than most people can name.' },
];

// Shops that exist only in the game: walk in and spend the diamonds you find.
const SHOPS = [
  { id: 'jeweller', name: 'Heera Jewellers', gu: 'હીરા જ્વેલર્સ', at: [21.1972, 72.8305], shop: 'jewellery', model: 'shop_red',
    info: 'Chains and crowns for a Surti who has done well.' },
  { id: 'polisher', name: 'Diamond Workshop', gu: 'હીરા ઘસુ', at: [21.2012, 72.8312], shop: 'diamond', model: 'shop_green',
    info: 'Mahidharpura’s lanes are where rough stones learn to shine.' },
  { id: 'cloth', name: 'Surti Cloth House', gu: 'કાપડ ભંડાર', at: [21.1872, 72.8398], shop: 'cloth', model: 'shop_red',
    info: 'Turbans and shades, fresh off the Ring Road.' },
];

const KIND = { cafe: 'cafe', restaurant: 'food', jewellery: 'jewellery', diamond: 'diamond', cloth: 'cloth', golf: 'golf', trampoline: 'trampoline' };
const MINE = FAVOURITES.map((f) => ({
  id: `fav-${f.name.toLowerCase().replace(/\W+/g, '-')}`, name: f.name, gu: '★ Aniket’s pick', at: coordinates(f),
  shop: KIND[f.kind], dish: f.dish || (f.kind === 'cafe' ? 'coffee' : f.kind === 'restaurant' ? 'thali' : undefined),
  model: 'shop_green', favourite: true, info: f.note || 'One of Aniket’s favourite places in Surat.',
})).filter((f) => f.at);

export const PLACES = [...CITY, ...SHOPS, ...MINE];
