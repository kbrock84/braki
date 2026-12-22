# Local image renderer

Start in the repository root with Rust's wasm32-unknown-unknown target, Wrangler 4 and Node 22 or newer. Build the optional preview module into its own directory so the editor build stays independent.

```sh
cargo rustc --lib --features url-preview --target-dir target/preview --locked --release --target wasm32-unknown-unknown --crate-type cdylib -- -C link-arg=--max-memory=67108864
wrangler dev --local --config preview/wrangler.jsonc --ip 127.0.0.1 --port 8789 --inspector-port 9239
```

Open [the playground](http://127.0.0.1:8789/) or give a local agent [the image guide](http://127.0.0.1:8789/llms.txt). Run `node --test preview/test.mjs` in a second terminal. Run `cargo test --locked --test preview` for the native renderer checks.

To test a different local port, set `BRAKI_PREVIEW_ORIGIN` to the origin of your running Worker, such as `http://127.0.0.1:8790`. To run the same checks without Wrangler, build the WebAssembly module above and run `node preview/test.mjs --in-process`. Linux CI uses this mode.

GET or HEAD `/render.svg?d=[Request]>api[API]>db[Orders]&dark=1` uses the same restricted SVG preview as the CLI. Each request gets a new WebAssembly instance with a 64 MiB linear memory ceiling. The prototype accepts URLs up to 2,048 serialized bytes and SVG responses up to 512 KiB. Count the complete URL, including the scheme, host, encoded query and theme. The URL limit is a prototype decision. External Markdown clients may encode more characters or apply their own limits.

Use public examples only. Anyone with a URL can decode the entire source. Browsers, proxies and development logs can retain it. GitHub cannot fetch a loopback image. There is no public route configured. Before exposing the image route, test worst-case render time, enforce CPU and request limits, review query logging and check GitHub proxy behavior.
