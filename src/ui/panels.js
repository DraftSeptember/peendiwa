// N8: one panel at a time. Each card (the journal and its Sent card, the gear panel and the shop) registers here; opening one closes any other first, so no card ever lies over
// another card's buttons (P2 found the journal opened under the gear panel, its close button out of reach). Each panel still closes itself on Esc.
const list = new Map();
export const panels = {
  add(id, p) { list.set(id, p); },   // p: { get open(), close() }
  claim(id) { for (const [k, p] of list) if (k !== id && p.open) p.close(); },   // call before showing panel `id`
  get open() { for (const [k, p] of list) if (p.open) return k; return null; },
};
