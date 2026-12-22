import { esc } from '../../ui/ui.js'
import { familyName, fontSize, fontStyles, genericFonts, noteFont } from '../../diagram/notes.js'
import { noteInk } from '../../canvas/art/color.js'
import { themeName } from '../../canvas/art/themes.js'

let installed
const common = ['Arial','Calibri','Cambria','Comic Sans MS','Consolas','Courier New','Georgia',
  'Helvetica','Menlo','Segoe Print','Segoe UI','Tahoma','Times New Roman','Trebuchet MS','Verdana']
const tools = {bold:'B',italic:'I',underline:'U',strike:'S'}
const button = (key,label,content)=>`<button type="button" data-format="${key}" title="${label}"
  aria-label="${label}" aria-pressed="false">${content}</button>`

export function fontControls() {
  return `<section class="noteFont" aria-label="Note typography">
    <div class="fontTitle"><b>Font</b><button type="button" data-reset>Reset font</button></div>
    <div class="fontPair">
      <select name="family" aria-label="Font family"></select>
      <input name="fontSize" aria-label="Font size in pixels" title="Font size in pixels"
        type="number" min="${fontSize.min}" max="${fontSize.max}" placeholder="${themeName()==='blackglass'?15:14}">
    </div>
    <input hidden name="customFont" aria-label="Custom font family" placeholder="Enter a font family" maxlength="100" autocomplete="off">
    <button type="button" data-load hidden>Load installed fonts</button>
    <small role="status"></small>
    <div class="fontTools">
      ${fontStyles.map(key=>button(key,key==='strike'?'Strikethrough':key[0].toUpperCase()+key.slice(1),tools[key])).join('')}
      ${['left','center','right'].map((key,i)=>button(key,'Align '+key,
        `<svg width="16" height="16" aria-hidden="true"><path d="M1 3h14M${1+i*3} 8h8M1 13h14" stroke="currentColor" stroke-width="1.5"/></svg>`)).join('')}
    </div>
    <div class="custom">
      <input type="color" aria-label="Text color">
      <input type="text" name="ink" aria-label="Text hex color" placeholder="Auto" maxlength="7"
        pattern="#?[a-fA-F0-9]{6}" title="Six hex digits, or leave blank for automatic text color" spellcheck="false">
      <button type="button" data-auto title="Use theme text color">Auto</button>
    </div>
  </section>`
}

export function bindNoteFont(form, node, saved, preview) {
  const panel=form.querySelector('.noteFont')
  const {family,customFont,fontSize:size,ink,label}=form.elements
  const picker=panel.querySelector('[type=color]')
  const load=panel.querySelector('[data-load]')
  const status=panel.querySelector('[role=status]')
  const controls=panel.querySelectorAll('[data-format]')
  const original=noteFont(saved)
  let align, marks
  function families(value) {
    const names=new Set([...genericFonts,...(installed||common)])
    if(value)names.add(value)
    family.innerHTML='<option value="">Theme default</option>'+
      [...names].map(name=>`<option>${esc(name)}</option>`).join('')+
      '<option value="*">Custom family…</option>'
    family.value=value||''
    load.hidden=!!installed||!window.queryLocalFonts
  }
  function sync() {
    for(const el of controls){
      const key=el.dataset.format
      el.setAttribute('aria-pressed',String(key===align||marks.has(key)))
    }
    customFont.hidden=family.value!=='*'
    customFont.disabled=customFont.hidden
    customFont.required=!customFont.hidden
  }
  function reset(font) {
    families(font.family)
    customFont.value=''
    size.value=font.size||''
    ink.value=font.color||''
    picker.value=font.color||noteInk(node)
    align=font.align||'left'
    marks=new Set(fontStyles.filter(key=>font[key]))
    sync()
  }
  function read() {
    const name=family.value==='*'?customFont.value.trim():family.value
    customFont.setCustomValidity(name&&!familyName(name)?'Enter a font family name.':'')
    return noteFont({family:name,size:size.valueAsNumber,color:ink.value.replace(/^#?/,'#'),align,
      ...Object.fromEntries([...marks].map(key=>[key,true]))})
  }
  const update=()=>{
    const font=read()
    if(!font.color)picker.value=noteInk(node)
    preview(label.value,font)
  }
  reset(original)
  load.onclick=async()=>{
    load.disabled=true
    try {
      const fonts=await window.queryLocalFonts()
      const names=[...new Set(fonts.map(f=>f.family).filter(familyName))].sort((a,b)=>a.localeCompare(b))
      if(!names.length)throw Error()
      installed=names
      const custom=family.value==='*'
      families(custom?'':family.value)
      if(custom)family.value='*'
      status.textContent=names.length+' installed families available'
      family.focus()
    } catch {
      status.textContent='Installed fonts unavailable. Choose Custom family to type a name.'
    } finally {load.disabled=false}
  }
  for(const el of controls)el.onclick=()=>{
    const key=el.dataset.format
    if(fontStyles.includes(key)){
      if(!marks.delete(key))marks.add(key)
    } else align=key
    sync()
    update()
  }
  panel.querySelector('[data-auto]').onclick=()=>{
    ink.value=''
    update()
  }
  panel.querySelector('[data-reset]').onclick=()=>{reset({});update()}
  panel.oninput=event=>{
    if(event.target===family)sync()
    if(event.target===picker)ink.value=picker.value
    if(event.target===ink)picker.value=read().color||noteInk(node)
    update()
  }
  label.addEventListener('input',update)
  return {read,update}
}
