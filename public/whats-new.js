// A short "What's new" card, shown once after the game updates (issue #20).
// New players never see it: there is nothing "new" on your first day.
export const RELEASE = '0.36.0';
export const WHATS_NEW = {
  title: "What's new in your shop",
  items: [
    ['🐙', 'Try the Seaside stamp book! From Day 5, after Pelly’s lessons, tap the stamp under your order. Pick a challenge and collect all six sea creatures.'],
    ['🐠', 'Your shelves and checkouts stay where you put them when you add a fish tank.'],
    ['🧾', 'Pip now remembers Auto serve from either button. See your own checkout answers and how your team did at closing.'],
    ['🏖️', 'A free cashier can cover a teammate’s day off. Short shifts can finish without a break.'],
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
