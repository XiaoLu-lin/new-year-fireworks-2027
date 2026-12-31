export function shouldHandleShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
  return !(event.target instanceof HTMLElement && event.target.closest('button, a[href], [role=button], input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'));
}
