import wasm from '../target/preview/braki.wasm';
import { handle } from './handler.mjs';

export default {
  fetch(request, env) { return handle(request, env, wasm); },
};
