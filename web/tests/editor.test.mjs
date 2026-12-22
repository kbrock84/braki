import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { add, byId, compiler, expression, layout, position, positions, revealOffset, samples, view } from '../src/diagram/model.js'
import { colorOf, colorPanel, isColor, restyle, noteInk } from '../src/canvas/art/color.js'
import { division } from '../src/canvas/art/draft.js'
import { initialAppearance, isDark, themes } from '../src/canvas/art/themes.js'
import { isShape, shape, shapes } from '../src/canvas/art/cards.js'
import { artworkFile, block, size } from '../src/canvas/drawing.js'
import { isNoteSize, sizeLook, noteFont, setNoteFont } from '../src/diagram/notes.js'
import { annotate, studio, removeHints } from '../src/diagram/studio.js'
import { renameLabel } from '../src/features/inspector/inline-label.js'
import { draft, save } from '../src/storage/storage.js'

const inspect = await compiler(await readFile(new URL('../dist/braki.wasm', import.meta.url)))
const release = samples['release-pipeline.braki']
function parse(source, files) {
  const result = inspect('example.braki', source, files)
  assert.ok(result.valid, JSON.stringify(result.issues))
  return result
}

test('the editor and review examples use the real Braki parser and planner', async () => {
  for (const source of Object.values(samples)) parse(source)
  const source = await readFile(new URL('../../examples/editor-review.braki',import.meta.url),'utf8')
  const review = parse(source)
  assert.equal(review.runnable, true)
  assert.equal(review.nodes.filter(n=>n.kind==='prompt').length, 4)
  assert.equal(review.edges.filter(e=>e.to==='summary').length, 3)
  assert.equal(review.nodes.some(n=>n.source.looks.includes('edit')), false)
  assert.equal(inspect('broken.braki','diagram[').valid, false)
})

test('the starter workflow can run from a single saved draft',async()=>{
  const source=await readFile(new URL('../src/diagram/software-factory.braki',import.meta.url),'utf8')
  const factory=parse(source)
  assert.ok(factory.runnable,JSON.stringify(factory.issues))
  assert.equal(factory.edges.filter(e=>e.to==='verdict').length,4)
  assert.deepEqual(factory.edges.filter(e=>e.from==='slo').map(e=>e.to).sort(),['promote','rollback'])
})

test('collapsed groups show boundary wires and hide their internal steps', () => {
  const m = parse(release)
  assert.ok(m.runnable)
  const root = view(m,null), nested = view(m,'build')
  assert.equal(root.nodes.length,7)
  assert.equal(root.edges.length,8)
  assert.ok(root.edges.some(e=>e.a==='release' && e.b==='build'))
  assert.ok(root.edges.some(e=>e.a==='build' && e.b==='approve'))
  assert.deepEqual(nested.nodes.map(n=>n.id),['compile','pack'])
  assert.equal(nested.edges.length,1)
  const next = add(release,m,'build','group')
  assert.equal(byId(parse(next.source),next.id).group,'build')
})

test('styling a nested workflow preserves instructions, comments and native options', () => {
  const source = '// 🧪 Ünicode\r\n' + release.replace('Review code','Review (red) 🚀').replace('blockers.")','blockers.")(model blue can edit) // keep')
  let text = source
  function style(id,value,match) {
    text=restyle(text,byId(parse(text),id),value,match)
  }
  style('review','#FcA',isColor)
  style('review','diamond',isShape)
  const node = byId(parse(text),'review')
  assert.equal(colorOf(node),'#ffccaa')
  assert.equal(shape(node),'diamond')
  assert.equal(node.source.work,byId(parse(source),'review').source.work)
  assert.ok(text.includes('(model blue can edit #FcA diamond) // keep'))
  style('review','',isColor)
  style('review','',isShape)
  assert.equal(text,source)
  style('build','frame',isShape)
  style('build','pink',isColor)
  assert.equal(text,source.replace('(teal) {','(frame pink) {'))
  assert.ok(parse(text).runnable)
})

test('inline labels and group boundaries survive changing color and shape', () => {
  const source = 'a = [First]\n{a} > '+expression('node','Last | "step" >')
  const last = parse(source).nodes.find(n=>n.id!=='a')
  const changed = restyle(source,last,'#013abc',isColor)
  assert.equal(changed,source+'(#013abc)')
  assert.equal(parse(changed).edges.length,1)
  assert.equal(parse(changed).nodes.find(n=>n.id!=='a').text,'Last | "step" >')
})

test('diagram swatches deduplicate custom colors from nested and visible blocks', () => {
  const m = parse(release.replace('Build assets", "npm run build")','Build assets", "npm run build")(#abc)')
    .replace('(chat red)','(chat #AABBCC)').replace('(deploy green)','(deploy #123456)'))
  const panel = colorPanel(byId(m,'ship'),m.nodes)
  assert.equal(panel.match(/aria-label="Use #aabbcc"/g)?.length,1)
  assert.doesNotMatch(panel,/aria-label="Use #123456"/)
  assert.doesNotMatch(panel,/aria-label="Use #0d949e"/)
})

test('every selectable shape compiles, can be cleared and coexists with custom color', () => {
  const source = 'n = run("Check", "echo (green)")(#0099aa)'
  const node = byId(parse(source),'n')
  for (const name of Object.keys(shapes)) {
    const text = restyle(source,node,name,isShape)
    const styled = byId(parse(text),'n')
    assert.equal(shape(styled),name)
    assert.equal(colorOf(styled),'#0099aa')
    assert.equal(restyle(text,styled,'',isShape),source)
  }
})

test('the native SVG follows color mode without affecting the editable diagram', () => {
  const light = inspect('demo.braki',release)
  const dark = inspect('demo.braki',release,{},true)
  assert.match(light.svg,/<rect width="100%" height="100%" fill="#ffffff"/)
  assert.match(dark.svg,/<rect width="100%" height="100%" fill="#11151c"/)
  assert.deepEqual(dark.nodes,light.nodes)
  assert.deepEqual(dark.edges,light.edges)
  assert.equal(dark.runnable,light.runnable)
})

test('Studio mode compacts cards independently of the palette and keeps flowchart geometry', () => {
  const node = parse('[Request]').nodes[0]
  try {
    for (const style of Object.keys(themes)) {
      const dataset = { style, geometry: 'cards', studioMode: 'off' }
      globalThis.document = { documentElement: { dataset } }
      const normal = size(node)
      dataset.studioMode = 'on'
      assert.ok(size(node).h < normal.h, style)
      dataset.geometry = 'flow'
      assert.deepEqual(size(node), normal)
    }
  } finally {
    delete globalThis.document
  }
})

test('compact CRT labels leave room for the connector without losing the last letters', () => {
  const node = parse('[Acceptance criteria]').nodes[0]
  try {
    globalThis.document={documentElement:{dataset:{style:'crt',geometry:'cards',studioMode:'on'}}}
    const label = block(node).match(/<text x="([\d.]+)"[^>]*textLength="([\d.]+)"[^>]*>Acceptance criteria<\/text>/)
    assert.ok(label)
    assert.ok(Number(label[1])+Number(label[2]) <= size(node).w-12)
  } finally {
    delete globalThis.document
  }
})

test('the OS supplies the initial pair and saved choices survive OS changes', () => {
  assert.deepEqual(initialAppearance(null,null,true),{style:'draft',dark:false})
  assert.deepEqual(initialAppearance(null,null,false),{style:'blackglass',dark:true})
  assert.deepEqual(initialAppearance('plotter','dark',true),{style:'plotter',dark:true})
  assert.deepEqual(initialAppearance('crt','light',false),{style:'crt',dark:false})
  assert.deepEqual(initialAppearance('crt',null,true),{style:'crt',dark:true})
  assert.deepEqual(initialAppearance(null,'light',false),{style:'blackglass',dark:false})
})

test('Draft keeps ruler labels spaced across zoom levels', () => {
  for (const scale of [.1,.25,.5,1,1.75,2.5]) {
    const spacing = division(scale) * scale
    assert.ok(spacing >= 72 && spacing <= 180)
  }
})

test('all themes export cards and flowcharts in both modes with custom colors intact', () => {
  const m = parse(release.replace('Release version','<script>&').replace('teal','#123abc'))
  const graph = view(m,null)
  try {
    for (const [style,[,light,dark]] of Object.entries(themes)) {
      assert.notEqual(light[0],dark[0])
      for (const theme of ['light','dark']) for (const geometry of ['flow','cards']) {
        globalThis.document={documentElement:{dataset:{style,geometry,theme}}}
        const background=(isDark()?dark:light)[0]
        const properties = {
          '--board':background, '--cardFont':'"Example Mono", monospace',
          '--glassBody':'.72', '--glassEdge':'.38', '--glassDye':'.018',
          '--glassRim':'.32', '--glassSky':'.16', '--glassWindow':'.32'
        }
        const css={getPropertyValue:key=>properties[key] ?? '#223344'}
        const svg = artworkFile(graph,layout(graph,m.direction),m.direction,css)
        assert.match(svg,/^<svg /)
        assert.match(svg,/class="glassSurface"/)
        assert.match(svg,/font-family="&quot;Example Mono&quot;, monospace"/)
        assert.match(svg,/fill-opacity="\.72"/)
        assert.match(svg,/opacity="\.38" filter="blur\(4px\)"/)
        assert.ok(svg.includes(`fill="${theme==='dark'?dark[0]:light[0]}"`))
        assert.match(svg,/&lt;script&gt;&amp;/)
        assert.match(svg,/#123abc/)
        // A standalone file cannot resolve the editor's shared lighting definitions.
        for (const [,id] of svg.matchAll(/url\(#([\w-]+)\)/g)) assert.ok(svg.includes(`id="${id}"`),id)
        assert.doesNotMatch(svg,/<script>|undefined|NaN|var\(/)
        assert.equal(svg.includes('M113 1 224 41 113 81 2 41Z'),geometry==='flow')
      }
    }
  } finally {
    delete globalThis.document
  }
})

test('resizing a note saves native dimensions and keeps its tint and connections', () => {
  for (const prefix of ['', 'idea = ']) {
    const source = 'diagram[Sketch]\n'+prefix+'note[Ideas](#df728e) ~ [Next]\n'
    const note = text => parse(text).nodes.find(n=>n.kind==='note')
    const box = {w:320,h:160}
    const resized = restyle(source,note(source),sizeLook(box),isNoteSize)
    assert.deepEqual(size(note(resized)),box)
    assert.equal(restyle(resized,note(resized),sizeLook(size(note(source))),isNoteSize),source)
  }
})

test('inline editing replaces just the label in an agent step or note', () => {
  for(const text of ['diagram[Plan]\na = prompt("Title", "Keep this instruction")\n',
    'diagram[Plan]\na = note[Title | Detail](blue 320x120) ~ [Other]\n']){
    const name='New "title" [draft]'
    const next=renameLabel(text,byId(parse(text),'a'),name)
    const node=byId(parse(next),'a')
    assert.equal(node.source.label,name)
    assert.equal(renameLabel(next,node,'Title'),text.replace('[Title |','["Title" |'))
  }
})

test('note formatting travels with the source and stays on the right note after deletion', () => {
  const source='diagram[Sketch]\nnote[First]\nnote[Second]\n// @position #2 30 100\n'
  const style={family:'Segoe UI',size:23,color:'#33ccff',bold:true,align:'right'}
  const text=annotate(source,d=>setNoteFont(d,'#2',style))
  const model=parse(text)
  const next=removeHints(text.replace('note[First]\n',''),model,new Set(),['#1'])
  assert.deepEqual(studio(next).noteFonts,{'#1':style})
  assert.match(next,/@position #1 30 100/)
  assert.ok(!annotate(next,d=>setNoteFont(d,'#1',{})).includes('@studio'))
  assert.deepEqual(noteFont({family:'x" onload="bad',color:'url(bad)',size:-10}),{})
})

test('switching modes recalculates automatic note ink while preserving explicit ink', () => {
  const node=parse('diagram[Ideas]\nnote[Plan](#df728e)\n').nodes[0]
  const dataset={style:'blackglass',theme:'dark'}
  try {
    globalThis.document={documentElement:{dataset}}
    const dark=noteInk(node)
    assert.equal(noteInk(node,'#a05030'),'#a05030')
    dataset.theme='light'
    assert.notEqual(noteInk(node),dark)
    assert.equal(noteInk(node,'#a05030'),'#a05030')
    dataset.theme='dark'
    assert.equal(noteInk(node),dark)
  } finally {
    delete globalThis.document
  }
})

test('glass notes export their translucent surface, writing and custom tint in both modes', () => {
  const m = parse('diagram[Ideas]\nnote[Design & review](#df728e)\n')
  const graph = view(m,null)
  try {
    for (const [theme,paper] of [['dark','#050e11'],['light','#fff']]) {
      globalThis.document={documentElement:{dataset:{style:'blackglass',geometry:'flow',theme}}}
      const css={getPropertyValue:key=>key==='--paper'?paper:'#223344'}
      const svg=artworkFile(graph,layout(graph,m.direction),m.direction,css)
      assert.ok(svg.includes('fill="#df728e" fill-opacity=".06"'))
      assert.doesNotMatch(svg,/fill="url\(#braki-sky\)"/)
      assert.match(svg,/Design &amp; review/)
      assert.match(svg,/#df728e/)
      assert.doesNotMatch(svg,/var\(|undefined|NaN/)
    }
  } finally {
    delete globalThis.document
  }
})

test('CRT notes keep a single prompt on the last visible line after rewrapping', () => {
  const node=parse('diagram[Ideas]\nnote[Keep the last good snapshot for offline use](#df728e)\n').nodes[0]
  try {
    const dataset={style:'crt',theme:'dark'}
    globalThis.document={documentElement:{dataset}}
    for(const w of [112,226,480]) {
      const face=block(node,null,{w,h:82})
      const rows=[...face.matchAll(/<text x="\d+" y="(\d+)"/g)]
      const prompt=[...face.matchAll(/class="notePrompt" transform="translate\(0 (\d+)\)"/g)]
      assert.equal(prompt.length,1)
      assert.equal(prompt[0][1],rows.at(-1)[1])
      assert.equal(rows.length>1,w<480)
    }
    dataset.style='blackglass'
    assert.doesNotMatch(block(node),/notePrompt|crtNote/)
  } finally {
    delete globalThis.document
  }
})

test('docking the inspector moves a zoomed block only on clipped axes', () => {
  // A 226px card and its 10px port were visible before a 288px dock opened.
  assert.deepEqual(revealOffset(700,160,1,1048,734),{x:0,y:0})
  assert.deepEqual(revealOffset(700,160,1,760,734),{x:-188,y:0})
  assert.deepEqual(revealOffset(512,160,1,760,734),{x:0,y:0})
  assert.deepEqual(revealOffset(80,300,1,390,380),{x:0,y:-74})
  assert.deepEqual(revealOffset(-20,0,1,390,380),{x:32,y:62})
  assert.deepEqual(revealOffset(0,100,2,390,380),{x:-41,y:0})
})

test('positions round-trip through comments, even for IDs shared with object properties', () => {
  const source='constructor = [Start]\nnext = [Next]\n{constructor} > {next}\n'
  const m = parse(source)
  const moved = position(source,m.nodes,{next:{x:-20.3,y:17}})
  const points = layout(view(m,null),m.direction,positions(moved))
  assert.deepEqual(points.next,{x:-20,y:17})
  assert.ok(Number.isFinite(points.constructor.x))
  assert.equal(position(moved,m.nodes),moved)
  assert.equal(parse(moved).nodes.length,2)
})

test('Auto layout clears only the visible positions, including blocks that were never moved', () => {
  const m = parse(release)
  const moved = position(release,m.nodes,{release:{x:8,y:14},compile:{x:30,y:10}})
  const reset = Object.fromEntries(view(m,null).nodes.map(n=>[n.id,null]))
  const cleared = position(moved,m.nodes,reset)
  assert.deepEqual(positions(cleared),{compile:{x:30,y:10}})
  assert.equal(position(cleared,m.nodes,{compile:null}),release)
  assert.equal(position(release,m.nodes,reset),release)
})

test('a second save waits for the first and uses its new version', async () => {
  const f = draft('local.braki','v1',1)
  const writes = []
  const store = {async write(name,source,version) {
    writes.push([source,version])
    return version+1
  }}
  f.source='v2'
  f.changes++
  const work=save(f,store,()=>{})
  f.source='v3'
  f.changes++
  await Promise.all([work, save(f,store,()=>{})])
  assert.deepEqual(writes,[['v2',1],['v3',2]])
  assert.equal(f.saved,'v3')
  assert.equal(f.savedChanges,f.changes)
})

test('a stale disk save keeps local edits and does not retry over the external version', async () => {
  const f = draft('local.braki','old','v1',true)
  f.source='mine'
  f.changes++
  let attempts=0
  const store={async write(){attempts++; throw Error('changed on disk')}}
  await save(f,store,()=>{})
  await save(f,store,()=>{})
  assert.equal(attempts,1)
  assert.equal(f.error,'changed on disk')
  assert.equal(f.saved,'old')
  assert.equal(f.source,'mine')
  assert.equal(f.version,'v1')
})
