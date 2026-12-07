// Fixed game data. Prices are integer cents.
// dept: the department a product belongs to (issue #13). unlockedBy: an upgrade or plot that unlocks it.
// caseSize: how many units come in one box (issue #10). cost: what Harbor Wholesale charges per unit,
// in cents, about 55% of the price (issue #11). Every amount of money is a whole number of cents.
export const PRODUCTS = [
  { id: 'apples', cost: 70, caseSize: 6, name: 'Apples', price: 125, emoji: '🍎', type: 'apple', theme: '#9b4b3e', dept: 'Produce' },
  { id: 'bread', cost: 140, caseSize: 6, name: 'Bread', price: 250, emoji: '🍞', type: 'bread', theme: '#9b6a3c', dept: 'Bakery' },
  { id: 'milk', cost: 190, caseSize: 6, name: 'Milk', price: 350, emoji: '🥛', type: 'milk', theme: '#387594', dept: 'Chilled' },
  { id: 'bananas', cost: 95, caseSize: 6, name: 'Bananas', price: 175, emoji: '🍌', type: 'banana', theme: '#7b682a', dept: 'Produce' },
  { id: 'peas', cost: 85, caseSize: 6, name: 'Peas', price: 150, emoji: '🫛', type: 'peas', theme: '#477548', dept: 'Pantry' },
  { id: 'tshirt', cost: 550, caseSize: 4, name: 'T-shirt', price: 1000, emoji: '👕', type: 'shirt', theme: '#326e71', dept: 'Clothing' },
  { id: 'icecream', cost: 125, caseSize: 4, name: 'Ice cream', price: 225, emoji: '🍦', type: 'icecream', theme: '#b0577d', unlockedBy: 'freezer', dept: 'Freezer' },
  { id: 'sunscreen', cost: 330, caseSize: 4, name: 'Sunscreen', price: 600, emoji: '🧴', type: 'sunscreen', theme: '#c7782a', unlockedBy: 'annex', dept: 'Beach' },
  { id: 'fish', cost: 440, caseSize: 4, name: 'Fresh fish', price: 800, emoji: '🐟', type: 'fish', theme: '#2f6f8f', unlockedBy: 'dock', dept: 'Seafood' },
  // A quiet nod to the Mia Kingtide books: the storybook on the shelf is Book 1, The Octopus' Gift.
  { id: 'book', cost: 440, caseSize: 4, name: 'Storybook', price: 800, emoji: '📘', type: 'book', theme: '#2b5f8a', unlockedBy: 'bookcorner', dept: 'Books' },
  // A bigger catalogue (v0.34): enough to choose what kind of shop to be, a fruit stand, a bakery,
  // a corner deli... New products always go on the end, because saves store products by index.
  { id: 'carrots', cost: 85, caseSize: 6, name: 'Carrots', price: 150, emoji: '🥕', type: 'carrot', theme: '#b45f2a', dept: 'Produce' },
  { id: 'tomatoes', cost: 95, caseSize: 6, name: 'Tomatoes', price: 175, emoji: '🍅', type: 'tomato', theme: '#a8443a', dept: 'Produce' },
  { id: 'strawberries', cost: 165, caseSize: 6, name: 'Strawberries', price: 300, emoji: '🍓', type: 'strawberry', theme: '#a83a4f', dept: 'Produce' },
  { id: 'lemons', cost: 55, caseSize: 6, name: 'Lemons', price: 100, emoji: '🍋', type: 'lemon', theme: '#8f8424', dept: 'Produce' },
  { id: 'pineapple', cost: 195, caseSize: 4, name: 'Pineapple', price: 350, emoji: '🍍', type: 'pineapple', theme: '#8f7524', dept: 'Produce' },
  { id: 'watermelon', cost: 250, caseSize: 4, name: 'Watermelon', price: 450, emoji: '🍉', type: 'watermelon', theme: '#3f7d4a', dept: 'Produce' },
  { id: 'croissants', cost: 110, caseSize: 6, name: 'Croissants', price: 200, emoji: '🥐', type: 'croissant', theme: '#9b6a3c', dept: 'Bakery' },
  { id: 'donuts', cost: 85, caseSize: 6, name: 'Donuts', price: 150, emoji: '🍩', type: 'donut', theme: '#a45274', dept: 'Bakery' },
  { id: 'cupcakes', cost: 140, caseSize: 6, name: 'Cupcakes', price: 250, emoji: '🧁', type: 'cupcake', theme: '#9a5680', dept: 'Bakery' },
  { id: 'cookies', cost: 70, caseSize: 6, name: 'Cookies', price: 125, emoji: '🍪', type: 'cookie', theme: '#7f5534', dept: 'Bakery' },
  { id: 'cheese', cost: 250, caseSize: 4, name: 'Cheese', price: 450, emoji: '🧀', type: 'cheese', theme: '#987a24', dept: 'Chilled' },
  { id: 'eggs', cost: 165, caseSize: 6, name: 'Eggs', price: 300, emoji: '🥚', type: 'egg', theme: '#86705a', dept: 'Chilled' },
  { id: 'soda', cost: 80, caseSize: 6, name: 'Soda', price: 150, emoji: '🥤', type: 'soda', theme: '#36658f', dept: 'Drinks' },
  { id: 'honey', cost: 275, caseSize: 4, name: 'Honey', price: 500, emoji: '🍯', type: 'honey', theme: '#946a1c', dept: 'Pantry' },
  { id: 'coconut', cost: 220, caseSize: 4, name: 'Coconut', price: 400, emoji: '🥥', type: 'coconut', theme: '#6b4b2e', unlockedBy: 'annex', dept: 'Beach' },
  { id: 'mussels', cost: 360, caseSize: 4, name: 'Mussels', price: 650, emoji: '🦪', type: 'mussel', theme: '#2f5f7f', unlockedBy: 'dock', dept: 'Seafood' },
];
// A new shop opens with three shelves of products picked at random from these (anything that needs
// no upgrade or room), so every shop starts different and the player decides what it grows into.
export const STARTER_POOL = PRODUCTS.map((p, i) => i).filter(i => !PRODUCTS[i].unlockedBy);
export function pickStarter(seed) {
  // Mix the seed (small seeds otherwise all start the same way), then draw.
  let x = Math.abs(Math.floor(Number(seed) || 0)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0; x = ((x ^ (x >>> 16)) % 2147483646) + 1;
  const next = () => (x = (x * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 4; i++) next();
  const pool = [...STARTER_POOL], out = [];
  while (out.length < 3) out.push(pool.splice(Math.floor(next() * pool.length), 1)[0]);
  return out;
}
export const UPGRADES = [
  { id: 'bell', emoji: '🔔', name: 'Shop bell', cost: 1000, desc: 'A cheerful ding whenever a customer walks in.' },
  { id: 'bunting', emoji: '🎏', name: 'Bunting & fairy lights', cost: 2500, desc: 'A happy shop. Customers wait 30% longer.' },
  { id: 'sneakers', emoji: '👟', name: 'Speedy sneakers', cost: 3000, desc: 'You walk 30% faster, and your helpers 15% faster.' },
  { id: 'aquarium', emoji: '🐠', name: 'Fish tank', cost: 6000, desc: 'Customers love it. Tips are 25% bigger.' },
  { id: 'scanner', emoji: '📟', name: 'Fast scanner', cost: 6000, desc: 'Pip and your cashiers serve 30% faster.' },
  { id: 'storeroom', emoji: '🗃️', name: 'Bigger storeroom', cost: 8000, desc: 'Room for 100 of each product instead of 60.' },
  { id: 'freezer', emoji: '🍦', name: 'Ice cream freezer', cost: 8000, desc: 'Sell ice cream for $2.25. Find it by the back wall.' },
  { id: 'bookcorner', emoji: '📚', name: 'Book corner', cost: 4000, needsRoom: true, desc: 'Sell storybooks about a girl who loves tide pools. A box of 8 arrives; build a Storybook shelf for them.' },
];
export const NAMES = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Casey', 'Riley', 'Morgan', 'Jamie', 'Avery', 'Quinn', 'Rowan', 'Skyler', 'Marina', 'Coral', 'Finn', 'Pearl', 'Kai', 'Shelly', 'Ollie', 'Luna', 'Max', 'Ruby', 'Theo', 'Ivy'];
// The first two customers of a brand-new shop are always the same, as a gentle tutorial.
// Items here are positions in the shop's starting three (see starterOf), not product numbers.
export const TUTORIAL_ORDERS = [
  { name: 'Alex', items: [2] },
  { name: 'Sam', items: [0, 1] },
];
export const START_CASH = 10000;
export const BASKET_LIMIT = 10;
export const money = cents => '$' + (cents / 100).toFixed(2);
