// Kortbakside med selburose: åttebladet stjerne i hvitt og messing på dyp rød bunn.
export function cardBackSvg(): string {
  let petals = '';
  for (let k = 0; k < 8; k++)
    petals +=
      `<g transform="rotate(${k * 45})"><path d="M0 -3L3.6 -10L0 -19L-3.6 -10Z" fill="#F3EFE4"/>` +
      `<path d="M0 -8.5L1.5 -10.5L0 -13.5L-1.5 -10.5Z" fill="#8B1E2E"/></g>` +
      `<circle transform="rotate(${k * 45 + 22.5})" cx="0" cy="-14" r="1.3" fill="#C9A24A"/>`;
  let crosses = '';
  for (let x = 11; x < 50; x += 7.6)
    for (let y = 11; y < 78; y += 7.6)
      if (Math.hypot(x - 30, y - 44) > 22)
        crosses += `<path d="M${x - 1.6} ${y}H${x + 1.6}M${x} ${y - 1.6}V${y + 1.6}" stroke="#C9A24A" stroke-width=".9" opacity=".7"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 88"><rect width="60" height="88" fill="#8B1E2E"/>` +
    `<rect x="3.5" y="3.5" width="53" height="81" rx="3" fill="none" stroke="#F3EFE4" stroke-width="1.2"/>` +
    `<rect x="6" y="6" width="48" height="76" rx="2" fill="none" stroke="#C9A24A" stroke-width=".6"/>` +
    `${crosses}<g transform="translate(30 44)">${petals}` +
    `<rect x="-2.6" y="-2.6" width="5.2" height="5.2" transform="rotate(45)" fill="#C9A24A"/></g></svg>`
  );
}

export function installCardBack() {
  document.documentElement.style.setProperty('--back', `url("data:image/svg+xml,${encodeURIComponent(cardBackSvg())}")`);
}
