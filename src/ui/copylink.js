// Copying a link. Touches the page only inside functions, so it also loads under Node.

// True once the clipboard has the text; false if there is none or it refuses.
export async function copyText(text, clipboard) {
  try {
    if (typeof clipboard?.writeText !== 'function') return false;
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
