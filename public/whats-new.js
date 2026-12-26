// A short "What's new" card, shown once after the game updates (issue #20).
// New players never see it: there is nothing "new" on your first day.
export const RELEASE = '0.36.1';
export const WHATS_NEW = {
  title: "What's new in your shop",
  items: [
    ['⚓', 'Pelly has a new look! Tap your guide or open Shop list, then Your guide. Try a hat and a feather colour before you save.'],
    ['🏝️', 'Continue shows your day and store money on the new home screen. Open My shop to save or load a postcard.'],
    ['🐙', 'Find the Seaside stamp book under your order from Day 5, after the lessons. Can you collect all six sea creatures?'],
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
  d.innerHTML = `<form method="dialog">
    <header class="menu-head">
      <h2 id="whats-new-title" tabindex="-1" autofocus>🎉 ${WHATS_NEW.title}</h2>
      <button class="menu-close" aria-label="Close what's new">×</button>
    </header>
    <ul>${WHATS_NEW.items.map(([e, t]) => `<li><span aria-hidden="true">${e}</span> ${t}</li>`).join('')}</ul>
    <button value="ok">Let's go!</button>
  </form>`;
  doc.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.showModal();
  return d;
}
