import { imageUrl, limit } from './site/format.mjs';

export function guide(origin) {
  return `# Braki diagram images

Only include public information. URLs expose the complete source in logs and history.
Loopback URLs work only on the machine running this prototype.

Return a direct SVG URL. For Markdown, use a descriptive image label.
![Request flow](${imageUrl(origin, '[Request]>api[API]>db[Orders]')})
![Release decision](${imageUrl(origin, 'gate=if[Ready?]\n{gate:yes}>ok[Deploy]\n{gate:no}>err[Hold]', true)})

1. Write plain Braki. One statement per line. [Label] creates a node. Use > for
   a connection or -label> for a named arrow. Prefix labels with user, api,
   service, queue, worker, db, cache, if, ok or err to select a shape and icon.
   Name shared nodes with orders=db[Orders] and refer to them with {orders}.
   The default direction is down. Start with diagram[Title](right) for horizontal flow.
2. Encode UTF-8 source once as the d query value on ${origin}/render.svg.
   Standard percent encoding works. Use + or %20 for spaces, %0A for a newline,
   %2B for plus, %26 for &, %23 for #, %25 for %, %28 and %29 for parentheses.
   For compact URLs you can leave brackets, braces and > readable.
   Append &dark=1 for dark mode. Light is the default.
3. Keep the complete serialized URL within ${limit} bytes. Split longer diagrams.
   This renderer draws static diagrams only. Imports are disabled and links are inert.
4. Verify with GET if possible. Expect 200 and image/svg+xml. On 400 check the
   query. On 422 read the diagnostic and fix the source. On 413 or 414 simplify it.
`;
}
