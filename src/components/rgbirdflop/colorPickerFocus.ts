// Both the published picker (swatches) and newer versions (sliders first)
// expose native controls. Wait for Qwik to show the popup before focusing it.
export function focusColorPicker(input: HTMLInputElement, popupId: string) {
  requestAnimationFrame(() => {
    if (!input.matches(':focus')) return;
    const popup = document.getElementById(popupId);
    popup
      ?.querySelector<HTMLElement>('input[type="range"], button:not(:disabled)')
      ?.focus();
  });
}

export function opensColorPicker(event: KeyboardEvent) {
  return (
    event.key === 'ArrowDown' &&
    !event.isComposing &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.defaultPrevented
  );
}
