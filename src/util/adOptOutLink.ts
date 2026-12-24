/**
 * AdSense shows visitors in some US states a "Do Not Sell or Share My Personal
 * Information" link, as an unstyled white bar at the very end of <body>. The
 * documented `overrideDnsLink` setting only works in Ad Manager, so instead we
 * move Google's own button into the footer and style it like our other links.
 *
 * The button keeps Google's click handler. If Google changes its markup, this
 * finds nothing and visitors still get Google's original bar.
 */
const FOOTER_STYLES = `
  .ipr-container {
    margin: 0;
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: inherit;
  }
  .ipr-button {
    color: var(--color-lum-accent);
    font: inherit;
    text-align: inherit;
  }
  .ipr-button:hover {
    text-decoration: underline;
  }
`;

function moveLink(slot: HTMLElement) {
  for (const host of document.body.children) {
    const root = host.shadowRoot;
    if (!root?.querySelector('.ipr-container .ipr-button')) continue;

    const style = document.createElement('style');
    style.textContent = FOOTER_STYLES;
    root.appendChild(style);

    // Google resets every property inline with !important, so hand the
    // footer's text styles back the same way.
    for (const property of ['color', 'font']) {
      (host as HTMLElement).style.setProperty(property, 'inherit', 'important');
    }

    slot.replaceChildren(host);
    return;
  }
}

/** Keep Google's opt-out link in `slot`. Returns a function that stops. */
export function keepAdOptOutLinkIn(slot: HTMLElement) {
  moveLink(slot);
  const observer = new MutationObserver(() => moveLink(slot));
  observer.observe(document.body, { childList: true });
  return () => observer.disconnect();
}
