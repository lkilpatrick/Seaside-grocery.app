// Fixed game data. Prices are integer cents.
// caseSize: how many units come in one box from the storeroom (issue #10).
export const PRODUCTS = [
  { id: 'apples', caseSize: 6, name: 'Apples', price: 125, emoji: '🍎', type: 'apple', theme: '#9b4b3e' },
  { id: 'bread', caseSize: 6, name: 'Bread', price: 250, emoji: '🍞', type: 'bread', theme: '#9b6a3c' },
  { id: 'milk', caseSize: 6, name: 'Milk', price: 350, emoji: '🥛', type: 'milk', theme: '#387594' },
  { id: 'bananas', caseSize: 6, name: 'Bananas', price: 175, emoji: '🍌', type: 'banana', theme: '#7b682a' },
  { id: 'peas', caseSize: 6, name: 'Peas', price: 150, emoji: '🫛', type: 'peas', theme: '#477548' },
  { id: 'tshirt', caseSize: 4, name: 'T-shirt', price: 1000, emoji: '👕', type: 'shirt', theme: '#326e71' },
  { id: 'icecream', caseSize: 4, name: 'Ice cream', price: 225, emoji: '🍦', type: 'icecream', theme: '#b0577d', unlockedBy: 'freezer' },
];
export const UPGRADES = [
  { id: 'bell', emoji: '🔔', name: 'Shop bell', cost: 1000, desc: 'A cheerful ding whenever a customer walks in.' },
  { id: 'bunting', emoji: '🎏', name: 'Bunting & fairy lights', cost: 2500, desc: 'A happy shop. Customers wait 30% longer.' },
  { id: 'sneakers', emoji: '👟', name: 'Speedy sneakers', cost: 3000, desc: 'Walk 30% faster around the store.' },
  { id: 'aquarium', emoji: '🐠', name: 'Fish tank', cost: 6000, desc: 'Customers love it. Tips are 25% bigger.' },
  { id: 'freezer', emoji: '🍦', name: 'Ice cream freezer', cost: 8000, desc: 'Sell ice cream for $2.25. Find it by the back wall.' },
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
