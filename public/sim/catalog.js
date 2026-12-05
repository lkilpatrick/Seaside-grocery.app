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
];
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
export const TUTORIAL_ORDERS = [
  { name: 'Alex', items: [2] },
  { name: 'Sam', items: [0, 1] },
];
export const START_CASH = 10000;
export const BASKET_LIMIT = 10;
export const money = cents => '$' + (cents / 100).toFixed(2);
