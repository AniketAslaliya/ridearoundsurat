// ★ Your own Surat: cafés, restaurants, play areas, jewellers, diamond units, event venues.
//
// Add one line per place. Open it in Google Maps, copy the address-bar link (or
// right-click the pin and copy the two numbers) and paste it here:
//
//   { name: 'My favourite café', kind: 'cafe', link: 'https://www.google.com/maps/place/…', note: 'Where I wrote my first app' },
//   { name: 'Sunday dinner', kind: 'restaurant', at: [21.1702, 72.8311], note: 'Order the undhiyu' },
//
// kind: cafe | restaurant | golf | trampoline | event | jewellery | diamond | cloth
// Only list real businesses you are happy to show publicly on your site.
export const FAVOURITES = [
  { name: 'Meraki The Coffee House', kind: 'cafe', at: [21.14913, 72.77593] },
  { name: 'The Good Stuff', kind: 'cafe', at: [21.13791, 72.77442] },
  { name: 'Nothing Before Coffee', kind: 'cafe', at: [21.1429, 72.79361] },
  { name: 'Truffle & Co by Cheno', kind: 'cafe', dish: 'pizza', at: [21.239, 72.824],
    note: 'Italian and specialty coffee on Ramkatha Road, Katargam. Slow-fermented Biga pizzas.' },
  { name: 'Avadh Family Restaurant', kind: 'restaurant', at: [21.2081, 72.84589] },
  { name: 'Jassi De Parathe', kind: 'restaurant', dish: 'paratha', at: [21.14773, 72.76572] },
  { name: 'Gujju’s Cheese Angoori', kind: 'restaurant', dish: 'angoori', at: [21.21768, 72.82244],
    note: 'Cheese balls in a rich, creamy gravy, on Ved Road. Come hungry.' },
  { name: 'K’s Charcoal Pizza', kind: 'restaurant', dish: 'pizza', at: [21.16053, 72.7721],
    note: 'Charcoal pizza near Iscon Mall.' },
  { name: 'Table Talk', kind: 'restaurant', at: [21.16377, 72.79589] },
  { name: 'The Golf Side', kind: 'golf', at: [21.15583, 72.76692], note: 'Floodlit driving bays on Dumas Road. Swing a few with a friend, best after dark.' },
  { name: 'Rebounce', kind: 'trampoline', at: [21.14565, 72.76509], note: 'Trampolines, and one of Aniket’s favourite things to do.' },
  { name: 'Uncle Goons', kind: 'cafe', at: [21.155268, 72.763273],
    note: 'Viral molten cookies at Treat Food Mall, Piplod, behind Valentine Cinema.' },
];

// Pull latitude and longitude out of a Google Maps link. Short maps.app.goo.gl
// links hide them, so open those first and copy the long address.
export function coordinates({ at, link = '' }) {
  if (at) return at;
  const m = link.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || link.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || link.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
