const fs = require('fs'), path = require('path');
const [kind, ...args] = process.argv.slice(2);
if (kind === 'opencode' && args[0] === '--version') console.log('opencode v2.6.7');
if (args[0] === '--version') process.exit(fs.existsSync(path.join(__dirname, kind + '.broken')) ? 1 : 0);
if (kind === 'codex' && args[0] === 'app-server') {
  const reply = (id, result) => console.log(JSON.stringify({ id, result }));
  const model = (name, hidden = false) => ({
    id: 'picker-' + name, model: name, hidden, displayName: 'Luna',
    supportedReasoningEfforts: ['low', 'max'].map(reasoningEffort => ({ reasoningEffort }))
  });
  require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
    const { id, method, params } = JSON.parse(line);
    fs.appendFileSync(path.join(__dirname, 'discovery.txt'), method + '\n');
    if (method === 'initialize') {
      if (process.env.EXPECT_BRAKI_VERSION) {
        require('node:assert/strict').equal(params.clientInfo.version, process.env.EXPECT_BRAKI_VERSION);
      }
      return reply(id, {});
    }
    if (method === 'initialized') return console.log('{"method":"ready"}');
    if (method !== 'model/list' || params.includeHidden) process.exit(1);
    if (!params.cursor) return reply(id, {
      data: [model('gpt-6-luna'), model('hidden', true)], nextCursor: 'page "two"'
    });
    if (params.cursor !== 'page "two"') process.exit(2);
    if (process.env.TEST_CODEX === 'error') return console.log(JSON.stringify({ id, error: { message: 'private notice' } }));
    const name = process.env.TEST_CODEX || 'gpt-5.6-luna';
    reply(id, { data: [model(name)], nextCursor: null });
  });
  return;
}
if (kind === 'grok' && args[0] === 'models') {
  fs.appendFileSync(path.join(__dirname, 'discovery.txt'), 'grok models\n');
  if (process.env.GROK_FIXTURE === 'failed') process.exit(1);
  console.log(process.env.GROK_FIXTURE || 'Default model: g-1\n\nAvailable models:\n  - default\n  * g-1 (default)\n  - gemini-2\n  - gpt-3.2');
  return;
}
if (kind === 'agy' && args[0] === 'models') {
  console.log(process.env.AGY_FIXTURE || 'gemini-demo-low\tGemini Demo (Low)\ngemini-demo-high\tGemini Demo (High)\nplain-id\tSimple');
  return;
}
const after = name => args[args.indexOf(name) + 1];
let prompt = args.includes('--prompt-file') ? fs.readFileSync(after('--prompt-file'), 'utf8') : fs.readFileSync(0, 'utf8');
if (kind === 'agy') {
  if (after('--input-format') !== 'stream-json' || after('--output-format') !== 'stream-json') process.exit(1);
  const input = JSON.parse(prompt);
  if (input.event !== 'user') process.exit(1);
  prompt = input.message.content;
}
fs.appendFileSync(path.join(__dirname, 'calls.txt'), JSON.stringify({ kind, args, prompt }) + '\n');
const rounds = fs.readFileSync(path.join(__dirname, 'calls.txt'), 'utf8').split('\n').filter(l => l.includes('REVIEW')).length;
if (prompt.includes('BREAK')) {
  console.error('secret-token-123');
  if (kind === 'codex') console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'no such model' } }));
  process.exit(1);
}
if (prompt.includes('HANG')) { setInterval(() => {}, 1000); return; }
if (prompt.includes('WRITE')) fs.writeFileSync('made.txt', 'by the agent');
if (prompt.includes('RELINK')) { const f = fs.openSync('.git', 'r+'); fs.writeSync(f, 'gitdir: elsewhere'); fs.closeSync(f); };
const decides = prompt.includes('`answer` is exactly one of');
const answer = prompt.includes('LIE') ? 'whatever' : rounds === 1 ? 'not yet' : 'good';
const data = { answer, result: 'round ' + rounds };
const text = prompt.startsWith('SAY ') ? prompt.slice(4) : `${kind} was here`;
const usage = { input_tokens: 10, output_tokens: 5, total_tokens: 15 };
if (kind === 'claude') console.log('{"type":"system","env":"secret-token-123"}\n' + JSON.stringify({ type: 'result', is_error: false, result: text, structured_output: decides ? data : undefined, usage }));
if (kind === 'grok') console.log('secret-token-123\n' + JSON.stringify({ type: 'result', is_error: false, result: decides ? JSON.stringify(data) : text, usage }));
if (kind === 'agy') {
  console.log(JSON.stringify({event:'step_update', step_update:{step_type:'tool', text_delta:'secret-token-123'}}));
  const result = {status:prompt === 'FAIL' ? 'FAILED' : 'SUCCESS', response:text, usage};
  if (decides && args.includes('--json-schema') && !prompt.includes('NO_SCHEMA')) result.structured_output = data;
  console.log(JSON.stringify({event:'result', result}));
  if (prompt === 'DUPLICATE') console.log(JSON.stringify({event:'result', result}));
}
if (kind === 'opencode') {
  const agent = after('--agent');
  const rules = JSON.parse(process.env.OPENCODE_CONFIG_CONTENT).agents[agent].permissions;
  if (rules.some(rule => rule.action === 'edit' && rule.effect === 'allow') !== (agent === 'build')) process.exit(1);
  console.log(JSON.stringify({type:'step_start'}));
  console.log(JSON.stringify({type:'text', part:{type:'text', text:decides ? JSON.stringify(data) : text}}));
  console.log(JSON.stringify({type:'step_finish', part:{reason:'stop', tokens:{input:10,output:5}}}));
}
if (kind === 'codex') {
  console.log(JSON.stringify({ type: 'servers', env: 'secret-token-123' }));
  console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: decides ? JSON.stringify(data) : text } }));
  console.log(JSON.stringify({ type: 'turn.completed', usage }));
}
