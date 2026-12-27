// Favourite spots and food stops. lat/lon are approximate real positions.
export const ORIGIN = { lat: 21.165, lon: 72.790 };
export const SCALE = 0.36;

export function project(lat, lon) {
  return {
    x: (lon - ORIGIN.lon) * 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180) * SCALE,
    z: -(lat - ORIGIN.lat) * 110540 * SCALE,
  };
}

export const PLACES = [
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
  { id: 'locho', name: 'Locho stall', gu: 'લોચો', at: [21.1968, 72.8255], food: 'Locho',
    info: 'Soft steamed gram-flour locho with oil, sev and green chutney. Surat’s breakfast.' },
  { id: 'ghari', name: 'Ghari shop', gu: 'ઘારી', at: [21.1945, 72.8215], food: 'Ghari',
    info: 'Ghee-rich mawa sweet, eaten by the kilo on Chandani Padvo.' },
  { id: 'coco', name: 'Cold coco corner', gu: 'કોલ્ડ કોકો', at: [21.1745, 72.8050], food: 'Cold coco',
    info: 'Thick, chilled, chocolatey. Surtis drink it at any hour.' },
];
