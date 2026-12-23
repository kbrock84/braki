export const limit = 2048;

export function imageUrl(origin, source, dark = false) {
  const data = encodeURIComponent(source)
    .replaceAll('(', '%28').replaceAll(')', '%29')
    .replaceAll('%5B', '[').replaceAll('%5D', ']').replaceAll('%3E', '>')
    .replaceAll('%7B', '{').replaceAll('%7D', '}').replaceAll('%20', '+');
  return origin + '/render.svg?d=' + data + (dark ? '&dark=1' : '');
}

export const examples = {
  'Event stream': 'diagram[Order events](right)\napi[Orders] > queue[Events] > worker[Router] > db[Ledger]',
  'Approval': 'diagram[Release](right)\ngate = if[Approved?]\nrepo[Change] > {gate}\n{gate:yes} > ok[Deploy]\n{gate:no} > err[Revise]',
  'Storage': 'api[API] -write> db[Orders]\n[Report] -read> cache[Daily totals]',
};
