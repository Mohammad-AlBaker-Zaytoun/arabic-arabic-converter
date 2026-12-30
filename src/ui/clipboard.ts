/** Copy with the old command, for browsers and pages where the clipboard is refused. */
function copySelected(field: HTMLTextAreaElement): boolean {
  try {
    // Deprecated, but it is the only other way, and it still works where the newer one is blocked.
    return document.execCommand('copy') && field.selectionEnd > field.selectionStart;
  } catch {
    return false;
  }
}

export function selectAll(field: HTMLTextAreaElement): void {
  field.focus({ preventScroll: true });
  field.select();
  field.setSelectionRange(0, field.value.length); // iOS ignores select()
}

/**
 * Copy `text`. When the browser refuses, `reveal` must show the field that holds the text;
 * it is then left selected so the person can copy it by hand.
 */
export async function copy(text: string, reveal: () => HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = reveal();
    selectAll(field);
    return copySelected(field);
  }
}
