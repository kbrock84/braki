const fs = require('fs'), path = require('path');
const [kind, ...args] = process.argv.slice(2);
if (kind === 'opencode' && args[0] === '--version') console.log('opencode v2.6.7');
if (args[0] === '--version') process.exit(fs.existsSync(path.join(__dirname, kind + '.broken')) ? 1 : 0);
const after = name => args[args.indexOf(name) + 1];
const prompt = args.includes('--prompt-file') ? fs.readFileSync(after('--prompt-file'), 'utf8') : fs.readFileSync(0, 'utf8');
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
