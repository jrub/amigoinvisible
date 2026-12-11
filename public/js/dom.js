// The only way the app builds the page. Text always goes in as text nodes,
// never as HTML, so nothing read from the server can run as code.
import { splitLinks, safeUrl } from './text.js';

const FORBIDDEN_ATTRIBUTE = /^(on|href$|src$|srcdoc$|formaction$|style$)/i;

// el('button', { class: 'big' }, 'Sí') → <button class="big">Sí</button>
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (FORBIDDEN_ATTRIBUTE.test(name)) throw new Error(`Attribute not allowed: ${name}`);
    if (value === false || value === null || value === undefined) continue;
    node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

// External link that opens in a new tab and tells the other site nothing.
// With onOpen, a tap calls it instead of opening the link (to warn first).
export function link(href, text, onOpen) {
  const url = safeUrl(href);
  if (!url) return document.createTextNode(text);
  const anchor = el('a', { target: '_blank', rel: 'noopener noreferrer nofollow' }, text);
  anchor.href = url;
  if (onOpen) {
    anchor.addEventListener('click', (event) => {
      event.preventDefault();
      onOpen(url);
    });
  }
  return anchor;
}

// A wish as text, with its http/https links made tappable.
export function richText(text, onOpenLink) {
  const fragment = document.createDocumentFragment();
  for (const part of splitLinks(text)) {
    fragment.append(part.type === 'link'
      ? link(part.href, part.value, onOpenLink)
      : document.createTextNode(part.value));
  }
  return fragment;
}

// A line-drawn icon from fixed shapes in the code (never from data). Built
// in the SVG namespace: el() makes HTML elements, which would not draw.
const SVG = 'http://www.w3.org/2000/svg';
export function icon(shapes) {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [name, value] of Object.entries({
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
  })) svg.setAttribute(name, value);
  for (const [tag, attributes] of shapes) {
    const shape = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    svg.append(shape);
  }
  return svg;
}

export function replaceContent(container, ...children) {
  container.replaceChildren(...children.flat(Infinity).filter(Boolean));
}
