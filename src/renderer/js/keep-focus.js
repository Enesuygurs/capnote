// Tab stays inside a window that covers the rest of the page: from its last stop to its first and
// back

const STOPS = 'button, input, [tabindex]';

export function keepTabInside(e, box) {
  const stops = [...box.querySelectorAll(STOPS)].filter(
    (el) => el.tabIndex === 0 && !el.disabled && el.checkVisibility({ visibilityProperty: true })
  );
  if (!stops.length) return;
  const at = stops.indexOf(document.activeElement);
  const next = at < 0 && e.shiftKey ? -1 : at + (e.shiftKey ? -1 : 1);
  e.preventDefault();
  stops[(next + stops.length) % stops.length].focus();
}
