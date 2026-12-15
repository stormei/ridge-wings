export function isInformationShortcut(event) {
  return event.key?.toLowerCase() === 'i' && !event.repeat && !event.ctrlKey &&
    !event.metaKey && !event.altKey && !event.isComposing &&
    !event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
}

export function createChaseInformation(canToggle) {
  const body = document.body;
  const button = document.createElement('button');
  button.id = 'chase-information-toggle';
  button.type = 'button';
  button.setAttribute('aria-controls', 'flight-telemetry');
  button.setAttribute('aria-keyshortcuts', 'I');
  body.classList.add('compact-chase');
  body.append(button);
  let visible = true;
  function refresh() {
    body.classList.toggle('chase-information-hidden', !visible);
    button.textContent = `Info ${visible ? 'on' : 'off'} · I`;
    button.setAttribute('aria-pressed', String(visible));
    button.title = 'Show or hide chase-view flight information (I)';
  }
  function toggle() { if (canToggle()) { visible = !visible; refresh(); } }
  function keydown(event) {
    if (isInformationShortcut(event) && canToggle()) { event.preventDefault(); toggle(); }
  }
  button.addEventListener('click', toggle);
  window.addEventListener('keydown', keydown);
  refresh();
  return { dispose() {
    window.removeEventListener('keydown', keydown);
    button.remove();
    body.classList.remove('compact-chase', 'chase-information-hidden');
  } };
}
