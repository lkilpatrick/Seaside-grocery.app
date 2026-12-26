// Share these vector parts across all guide portraits. Keep the gradients in
// the same document as their uses, including on WebKit and offline.
export const pellyArt = `<svg aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute;pointer-events:none"><defs>
  <!-- The plumage inherits currentColor from each portrait. All hats fit the same head. -->
    <linearGradient id="pelly-feather-light" x1=".3" y1="0" x2=".68" y2="1">
      <stop stop-color="#fff" stop-opacity=".89"/>
      <stop offset=".53" stop-color="#fff" stop-opacity=".22"/>
      <stop offset="1" stop-color="#c57947" stop-opacity=".24"/>
    </linearGradient>
    <linearGradient id="pelly-pouch" x2=".2" y2="1">
      <stop stop-color="#ffdc51"/>
      <stop offset=".65" stop-color="#ff9724"/>
      <stop offset="1" stop-color="#fa6c23"/>
    </linearGradient>
    <linearGradient id="pelly-cap-blue" x1=".4" y1="0" x2=".64" y2="1">
      <stop stop-color="#6de1eb"/>
      <stop offset=".4" stop-color="#19adc5"/>
      <stop offset="1" stop-color="#00708c"/>
    </linearGradient>
    <linearGradient id="pelly-gold" x2=".25" y2="1">
      <stop stop-color="#fff2a3"/>
      <stop offset=".54" stop-color="#ffcf44"/>
      <stop offset="1" stop-color="#ee8d26"/>
    </linearGradient>
    <path id="pelly-chest" d="M8 156q18-13 22-31 5-21 20-28l30-2q25 7 41 29 14 23-8 42-18 15-49 13-27-1-41-16l-12 1q-9 0-3-8Z"/>
    <path id="pelly-profile" d="M39 122q8-12 1-27-7-15 0-31l-9 3q-3-11 14-19-6-4-17-3 10-13 30-10-6-10-2-15 11 3 19 14 36-4 46 33l2 32q-15 14-15 36l-10-6 1 12-13-5q2 11 0 13-16-5-27-20l-2 8q-12-5-18-15Z"/>
    <path id="pelly-wing-shape" d="M66 113q14 17-3 39-10 13-25 14l4-7q-16 7-25 2l6-8q-12 1-17-3 10-6 16-21 9-24 24-25 13-1 20 9Z"/>
  <g id="pelly-body" stroke-linecap="round" stroke-linejoin="round">
    <use href="#pelly-chest" fill="currentColor" stroke="#183e54" stroke-width="5"/>
    <use href="#pelly-chest" fill="url(#pelly-feather-light)"/>
    <path fill="#ae6548" opacity=".23" d="M38 109q21 38 71 34l-3 9 15-12q-22 31-52 36-25-2-43-14Z"/>
    <path stroke="#fff" opacity=".66" stroke-width="4" d="m105 157 9-8"/>
    <path fill="#107792" stroke="#183e54" stroke-width="3" d="M52 95Q12 91 7 114q19-1 37-10-18 12-19 26 26-5 32-32Z"/>
    <path fill="#27bdc9" d="M11 111q11-14 31-12Z"/>
  </g>
  <g id="pelly-head" stroke-linejoin="round" stroke-linecap="round">
    <use href="#pelly-profile" fill="currentColor" stroke="#183e54" stroke-width="5"/>
    <use href="#pelly-profile" fill="url(#pelly-feather-light)"/>
    <path d="M42 67q7-25 36-26 28-2 37 22-23-14-44-4L46 77Z" fill="#557790" opacity=".12"/>
    <path fill="#fff" opacity=".7" d="M80 114q4 11 13 17l-9-2-1 8q-13-11-14-24Z"/>
    <ellipse cx="68" cy="93" rx="12" ry="7" fill="#ff8972" opacity=".58"/>
    <path d="m62 94 2-4m4 5 2-4m4 4 2-4" stroke="#d86d5e" opacity=".6" stroke-width="1.6"/>
    <path d="M85 93q5 38 28 41 28 6 77-45l-32-4Z" fill="url(#pelly-pouch)" stroke="#693c2a" stroke-width="4.3"/>
    <path d="M91 104q23 9 83-7-34 29-56 32-10 1-19-8 6 11 22 11 24-2 65-42l-97 3Z" fill="#d75322" opacity=".47"/>
    <path d="M109 126q12 6 31-6" fill="none" stroke="#ffe28e" stroke-width="3"/>
    <path d="M86 88q4-15 17-13l84 5q11 1 9 8-2 5-26 8-53 8-82-1-5-2-2-7Z" fill="url(#pelly-gold)" stroke="#713924" stroke-width="4.3"/>
    <path d="M94 93q39 5 92-7" stroke="#fff0b5" fill="none" stroke-width="3" opacity=".85"/>
    <path d="M92 84q4-7 16-5l39 3" stroke="#fffaca" stroke-width="4" fill="none"/>
    <path d="M115 84h6" stroke="#d57a21" stroke-width="3.5"/>
    <path d="M85 96q-2-6 3-10" stroke="#713924" stroke-width="4" fill="none"/>
    <path d="M74 63q5-5 11-4" stroke="#875742" stroke-width="3.6" fill="none"/>
  </g>
  <g id="pelly-eye">
    <ellipse cx="81" cy="76" rx="7.7" ry="9.6" fill="#122f41"/>
    <circle cx="83" cy="72" r="3.1" fill="white"/>
    <circle cx="78" cy="80" r="1.3" fill="#64c9d8"/>
  </g>
  <path id="pelly-smile" d="M72 80q7-16 16-4" stroke="#17364a" stroke-width="5.5" stroke-linecap="round" fill="none"/>
  <g id="pelly-wing" stroke-linecap="round" stroke-linejoin="round">
    <use href="#pelly-wing-shape" fill="currentColor" stroke="#183e54" stroke-width="4"/>
    <use href="#pelly-wing-shape" fill="url(#pelly-feather-light)"/>
    <path d="M8 150q8-5 13-16 0 7 9 5-3 9 9 6-1 11 17 4l8-5q-6 14-21 19l3-8q-12 8-25 5l6-9q-14 2-19-1Z" fill="#486884"/>
    <path d="M27 132q3-17 18-20" stroke="white" stroke-width="5" fill="none" opacity=".74"/>
  </g>
  <g id="pelly-captain" stroke="#133f57" stroke-width="4.5" stroke-linejoin="round">
    <path d="M38 63C9 58 6 34 27 21 55 3 107 0 126 21q16 19-8 31Z" fill="url(#pelly-cap-blue)"/>
    <path d="M25 45Q16 20 76 12" fill="none" stroke="#deffff" stroke-width="4" stroke-linecap="round" opacity=".85"/>
    <path d="M38 52q26-28 72-16l10 13Q78 42 45 70Z" fill="#114661"/>
    <path d="M42 56q28-24 67-17" stroke="#ffd359" stroke-width="4" fill="none"/>
    <path d="M62 58q18-15 50-15 21 0 30 7-6 10-37 5-19-3-43 3Z" fill="#183e54"/>
    <path d="M110 47q18 0 25 4" stroke="#4896b0" stroke-width="3" stroke-linecap="round"/>
    <g transform="translate(90 28) rotate(-9)">
      <circle r="15" fill="url(#pelly-gold)" stroke-width="3"/>
      <circle r="10.5" fill="#096481" stroke="none"/>
      <g stroke="#ffe690" fill="none" stroke-width="2.4" stroke-linecap="round">
        <circle cy="-5" r="2"/><path d="M0-3V7M-4 0h8M-7 2Q0 12 7 2"/>
      </g>
    </g>
  </g>
  <g id="pelly-sun" stroke="#744a29" stroke-width="4.5" stroke-linejoin="round">
    <path d="M35 60Q20 10 65 8q37-3 44 37Z" fill="url(#pelly-gold)"/>
    <path d="M33 42Q69 21 107 29l5 17q-43-3-76 19Z" fill="#f76e52"/>
    <path d="M31 51Q-9 68 11 75q14 4 42-14 32-19 81-15 19 1 9-7-34-19-112 12Z" fill="url(#pelly-gold)"/>
    <path d="M46 29q6-11 23-14" stroke="#fff2b0" stroke-linecap="round" fill="none"/>
    <path d="M41 42c-10-17-23 4-10 6-5 14 14 16 13 4 13 6 17-12 5-12 3-9-8-12-8 2Z" fill="#fffcde" stroke-width="3"/>
    <circle cx="41" cy="46" r="5" stroke="none" fill="#ff9e32"/>
  </g>
  <g id="pelly-crown" stroke="#653927" stroke-width="4.5" stroke-linejoin="round">
    <path d="M39 55 22 20 51 31 63 6 85 25 104 8 107 44Q70 39 39 55Z" fill="url(#pelly-gold)"/>
    <path d="M38 49Q69 34 106 38l1 9q-38-1-65 11Z" fill="#ffb834" stroke-width="3"/>
    <path d="m69 19 9 8-6 10-9-7Z" fill="#ff6556" stroke-width="2.5"/>
    <circle cx="22" cy="20" r="5" fill="#ffdf77" stroke-width="3"/>
    <circle cx="104" cy="8" r="5" fill="#ffdf77" stroke-width="3"/>
  </g>
  <g id="pelly-bucket" stroke="#463458" stroke-width="4.5" stroke-linejoin="round">
    <path d="M34 55q-3-16-9-28Q48-1 96 8q12 11 16 32Z" fill="#b092eb"/>
    <path d="M35 44q29-25 73-18l4 14q-40-5-75 19Z" fill="#f8acd1" stroke-width="3"/>
    <path d="M26 55q32-28 91-23l19 18q-64-5-110 27Z" fill="#9176d9"/>
    <path d="m80 13 1 2m8-1 1 2M44 58q36-19 78-14" stroke="#eadcfd" stroke-width="4" stroke-linecap="round" stroke-dasharray="6 6" fill="none"/>
  </g>
</defs></svg>`;
