import wasm from '../target/preview/wasm32-unknown-unknown/release/braki.wasm';
import { handle } from './handler.mjs';

export default {
  fetch(request, env) { return handle(request, env, wasm); },
};
