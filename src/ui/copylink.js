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

// Copies `link`, and says so in `container`; if that fails, shows the link there, selected, to copy by hand.
export async function offerLink(container, link, clipboard) {
  const copied = await copyText(link, clipboard); // nothing awaited before it: it must run in the tap
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  note.textContent = copied ? 'Link copied' : 'Copy it from here';
  container.replaceChildren(note);
  if (copied) return;
  const field = document.createElement('input');
  field.type = 'text';
  field.readOnly = true;
  field.value = link;
  field.setAttribute('aria-label', 'Link to this place');
  container.append(field);
  field.focus();
  field.setSelectionRange(0, link.length);
}
