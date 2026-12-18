import { esc } from '../../ui/ui.js'

// Tokenize before escaping. Braki code remains plain text in a real textarea.
export function highlight(source){
  const token=/\/\/[^\n]*|"(?:\\.|[^"\\\n])*"?|[()[\]{}]|[a-zA-Z_]\w*:?|[>~=:-]+/g
  let html='',index=0,depth=0
  for(const {0:value,index:start} of source.matchAll(token)){
    html+=esc(source.slice(index,start))
    index=start+value.length
    let type=''
    if(value.startsWith('//'))type='comment'
    else if(value.startsWith('"'))type='string'
    else if(/^[()[\]{}]$/.test(value)){
      if(')]}'.includes(value))depth=Math.max(0,depth-1)
      type='bracket'+depth%3
      if('([{'.includes(value))depth++
    }else if(value.endsWith(':')||source[start-1]==='{'||/^\s*=/.test(source.slice(index,index+40)))type='ref'
    else if(source[start-1]===':')type='outcome'
    else if(/^[>~=-]/.test(value)||['(','['].includes(source[index]))type='operator'
    html+=type?'<span class="'+type+'">'+esc(value)+'</span>':esc(value)
  }
  return html+esc(source.slice(index))+'\n'
}
