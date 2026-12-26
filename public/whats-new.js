// A short "What's new" card, shown once after the game updates (issue #20).
// New players never see it: there is nothing "new" on your first day.
export const RELEASE = '0.35.0';
export const WHATS_NEW = {
  title: "What's new in your shop",
  items: [
    ['☕', "Mia's idea: helpers need breaks and days off! See how happy and rested your team is in Staff, tap Break now or give someone a day off. Look after them, or they might decide to leave."],
    ['🛒', '26 things to sell, and every new shop starts with three surprise shelves. Add up to three more of your choice: will yours be a fruit stand, a bakery or a deli?'],
    ['🌅', 'The light follows the clock: a fresh morning, a sunny midday and a golden sunset at closing time.'],
    ['👒', 'Shoppers in sun hats, caps and sunglasses, and some bring their kids along.'],
    ['🕰️', 'New rooms come decorated: a beach umbrella in the annex, a ship wheel and barrels on the dock, flowers in the garden. The wall clock now follows the day, from 9 to 5.'],
    ['🏖️', 'A seaside makeover: a beach and boardwalk outside, painted pictures, a produce stand, a wall clock, a surfboard and sunny windows.'],
    ['💬', 'Speech bubbles are crisp again, with no extra thick line around them, and they stay readable behind shelves.'],
    ['🦩', 'Pelly points the way now: a bouncing arrow and a ring show where to tap, and Pelly helps inside the Staff, Order and checkout screens.'],
    ['🧾', 'Auto serve is one tap now: look for the button under the speed button.'],
    ['📚', 'Grown your shop? Look for the new Book corner in the shop upgrades. 🐙'],
    ['🚶', 'People glide smoothly now, and shoppers wait patiently while you work out the change.'],
    ['🧍', 'New shoppers and helpers: real little people with their own hair, skin and clothes, and they walk properly now.'],
    ['💥', 'Your shop looks like an anime now: new people with big bright eyes, hand-drawn groceries and a sparkling sea. Prefer the old look? Switch it in Settings.'],
    ['🛒', 'Grown your shop? Build another checkout and hire a cashier for it!'],
    ['💬', 'Interview job seekers: ask what they are best at and how they want to be paid.'],
    ['🧑‍🤝‍🧑', 'Real little shoppers and helpers walk around your shop.'],
    ['🛒', 'New shelves, a shiny register and real groceries to sell.'],
    ['⏩', 'Speed up time, or pause, whenever you like.'],
    ['📮', 'Save a shop postcard in Settings to keep your shop safe.'],
    ['🤝', 'Pip now remembers Auto serve when you come back.'],
    ['🔨', 'Building is easier: tap a spot, then tap it again to place.'],
    ['🏗️', 'New shops start with three shelves. Buy a new room to add more!'],
  ],
};
export const SEEN_KEY = 'seaside-groceries-seen-release';

// Should the card show? Only for a returning player whose last seen release is older.
export function shouldShow(storage, { hasSave }) {
  let seen = null;
  try { seen = storage.getItem(SEEN_KEY); } catch (_) { return false; }
  if (seen === RELEASE) return false;
  try { storage.setItem(SEEN_KEY, RELEASE); } catch (_) {}
  return !!hasSave;
}

export function showWhatsNew(doc = document) {
  const d = doc.createElement('dialog');
  d.className = 'shop-dialog whats-new';
  d.setAttribute('aria-labelledby', 'whats-new-title');
  d.innerHTML = `<form method="dialog"><h2 id="whats-new-title">🎉 ${WHATS_NEW.title}</h2><ul>${WHATS_NEW.items.map(([e, t]) => `<li><span aria-hidden="true">${e}</span> ${t}</li>`).join('')}</ul><button value="ok" autofocus>Let's go!</button></form>`;
  doc.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.showModal();
  return d;
}
