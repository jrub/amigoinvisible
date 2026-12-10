// Copying and sending the group link.
import { el } from './dom.js';

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// whatsapp:// is handled by the phone itself: the text (with the link) never
// passes through a web server, unlike wa.me links.
export function whatsappButton(label, text) {
  const button = el('a', { class: 'button secondary' }, label);
  button.href = `whatsapp://send?text=${encodeURIComponent(text)}`;
  return button;
}
