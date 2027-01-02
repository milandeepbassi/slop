// The message box, on the page for a new game and in every chat: what to say,
// files, the model, the microphone and how full the AI's memory is. Its parts
// and how they behave follow T3 Code.
'use strict'
const effortNames={'':'Automatic',low:'Low',medium:'Medium',high:'High',xhigh:'Extra high',max:'Max',persistent:'Persistent'}
const shapeNames={'':'Auto',portrait:'Portrait',horizontal:'Horizontal'}
const drafts=new Map()
const draftOf=key=>drafts.get(key) ?? drafts.set(key,{text:'',files:[],shape:''}).get(key)
const usualModel=who=>state[who].models.find(model=>model.usual) ?? state[who].models[0]
const modelOf=({lead,model})=>state[lead].models.find(({id})=>id===model) ?? usualModel(lead)
const MOST_FILES=10,MOST_BYTES=20*1024*1024
const accepts='.png,.jpg,.jpeg,.webp,.mp3,.ogg,.wav,.m4a,.glb,.gltf,.bin,.hdr,.ktx2,.woff2,.ttf,.txt,.md,.json,.csv,.js,.ts,.css,.html,.glsl,.svg'

function composer({key,id,label,pick,choose,placeholder,busy=()=>false,stop,send,recall,shapes}) {
  const draft=draftOf(key)
  const text=el('textarea',{rows:1,maxLength:8000,id,'aria-label':label,value:draft.text,oninput:()=>{draft.text=text.value;refresh()},onkeydown:event=>{
    if(event.isComposing)return
    if(event.key==='Enter' && !event.shiftKey) {event.preventDefault();later=event.ctrlKey || event.metaKey;if(!go.disabled && (text.value.trim() || draft.files.length))form.requestSubmit()}
    if(event.key==='ArrowUp' && !text.value && recall) {event.preventDefault();recall()}
  }})
  const chips=el('div',{class:'chips'}),chooser=el('input',{type:'file',multiple:true,hidden:true,accept:accepts,onchange:()=>{add([...chooser.files]);chooser.value=''}})
  const attach=el('button',{class:'tool',type:'button',title:'Add files','aria-label':'Add files',onclick:()=>chooser.click()},icon(icons.attach))
  const model=el('button',{class:'tool model',type:'button','aria-label':'Model','aria-expanded':'false',onclick:()=>model.getAttribute('aria-expanded')==='true' ? closePopup() : modelPicker(model,pick(),choose)})
  const shape=shapes && el('button',{class:'tool shape',type:'button','aria-expanded':'false',onclick:()=>shape.getAttribute('aria-expanded')==='true' ? closePopup() : shapePicker(shape,draft.shape,next=>{draft.shape=next;refresh();text.focus()})})
  const context=el('span',{class:'context',hidden:true}),mic=el('button',{class:'tool',type:'button',title:'Speak (Ctrl+Shift+D)','aria-label':'Speak',onpointerenter:ready,onfocus:ready,onclick:()=>speak()},icon(icons.mic))
  const go=el('button',{class:'go',type:'submit'}),tools=el('div',{class:'tools'},attach,model,shape,el('span',{class:'space'}),context,mic),bar=el('div',{class:'bar'},tools,go)
  const form=el('form',{class:'composer',onsubmit:attempt(async()=>{
    if(voice)await voice.finish()
    const said={text:text.value.trim(),files:[...draft.files]},waits=later
    later=false
    if(!said.text && !said.files.length)return stops() ? stop() : undefined
    write('')
    draft.files=[]
    refresh()
    try {await send(said.text,said.files.map(({name,data,kept})=>({name,data,kept})),waits,draft.shape);draft.shape='';refresh()} catch(error) {
      if(!text.value)write(said.text)
      if(!draft.files.length)draft.files=said.files
      refresh()
      throw error
    }
  })},chips,text,bar,chooser)
  const write=value=>{draft.text=text.value=value;refresh()}
  const stops=()=>busy() && stop && !text.value.trim() && !draft.files.length && !voice
  let later=false,voice=null,starting=false,shown=''
  async function add(list) {
    for(const file of list) {
      try {
        if(draft.files.length>=MOST_FILES)throw Error('Add at most '+MOST_FILES+' files at once.')
        if(!accepts.split(',').some(ending=>file.name.toLowerCase().endsWith(ending)))throw Error(file.name+' can’t be used. Add pictures, sounds, 3D models, fonts or text.')
        if(file.size>MOST_BYTES)throw Error(file.name+' is larger than 20 MB.')
        const data=await base64(file)
        draft.files.push({name:file.name,size:file.size,data,picture:/^image\/(png|jpeg|webp)$/.test(file.type) && URL.createObjectURL(file)})
      } catch(error) {toast(error.message)}
    }
    refresh()
    text.focus()
  }
  form.addEventListener('paste',event=>{
    const {files}=event.clipboardData
    if(files.length) {event.preventDefault();add([...files].map((file,n)=>file.name && file.name!=='image.png' ? file : new File([file],'pasted-'+(draft.files.length+n+1)+'.png',{type:file.type})))}
  })
  // Writes down what is said while it is said, where the cursor is.
  const speak=attempt(async()=>{
    if(voice)return voice.finish()
    if(state.voice!=='ready')return voicePopup(mic)
    const levels=el('div',{class:'levels','aria-hidden':'true'},Array.from({length:32},()=>el('i'))),time=el('span',{class:'small muted'},'0:00')
    // Another press while the microphone is being opened.
    if(starting)return
    let value,before,after
    const put=said=>{
      if(!said)return
      const until=before+(before && !/\s$/.test(before) ? ' ' : '')+said
      write(until+(after && !/^\s/.test(after) ? ' ' : '')+after)
      text.setSelectionRange(until.length,until.length)
      text.scrollTop=after ? text.scrollTop : text.scrollHeight
    }
    const discard=()=>{over();write(value);listening.discard().catch(()=>{})}
    let listening
    starting=true
    try {listening=await listen({heard:put,lost:()=>voice?.finish(),level:level=>{levels.append(levels.firstChild);levels.lastChild.style.transform='scaleY('+Math.max(.12,level)+')'}})} finally {starting=false}
    // What was typed until now stays.
    value=text.value
    before=value.slice(0,text.selectionStart)
    after=value.slice(text.selectionEnd)
    const pill=el('div',{class:'recording',role:'status','aria-label':'Listening'},el('button',{class:'tool',type:'button',title:'Discard (Esc)','aria-label':'Discard',onclick:discard},icon(icons.close)),levels,time,
      el('button',{class:'secondary',type:'button',onclick:()=>voice?.finish()},'Stop'))
    const clock=setInterval(()=>{
      const seconds=Math.floor(listening.seconds())
      time.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
      if(seconds>=LONGEST-2)voice?.finish()
    },250)
    const keys=event=>{if(event.key==='Escape') {event.preventDefault();discard()}}
    addEventListener('keydown',keys,true)
    function over() {
      clearInterval(clock)
      removeEventListener('keydown',keys,true)
      voice=null
      text.readOnly=false
      pill.replaceWith(tools)
      refresh()
    }
    let ending=null
    voice={finish:()=>ending??=(async()=>{
      clearInterval(clock)
      pill.replaceChildren(el('span',{class:'muted small'},'Finishing…'))
      try {put(await listening.text())} catch(error) {toast(error.message)} finally {over();text.focus()}
    })()}
    text.readOnly=true
    tools.replaceWith(pill)
    refresh()
  })
  function refresh() {
    const now=pick(),ending=stops(),empty=!text.value.trim() && !draft.files.length && !voice
    text.placeholder=placeholder()
    text.style.height='auto'
    text.style.height=Math.min(text.scrollHeight,220)+'px'
    const print=draft.files.map(({name})=>name).join('/')
    if(print!==shown) {
      shown=print
      chips.replaceChildren(...draft.files.map(file=>el('span',{class:'chip'},file.picture ? el('img',{src:file.picture,alt:''}) : icon(icons.file),el('span',{},file.name),file.size>0 && el('small',{class:'muted'},size(file.size)),
        el('button',{type:'button','aria-label':'Remove '+file.name,onclick:()=>{draft.files=draft.files.filter(other=>other!==file);refresh()}},icon(icons.close)))))
    }
    const chosen=now.lead && modelOf(now),name=chosen?.name ?? names[now.lead]
    model.hidden=!now.lead
    if(now.lead && model.dataset.print!==[now.lead,name,now.effort].join()) {
      model.dataset.print=[now.lead,name,now.effort].join()
      model.replaceChildren(mark(now.lead),el('span',{},name),now.effort && el('span',{class:'muted'},effortNames[now.effort]),icon(icons.down))
    }
    if(shapes && shape.dataset.shape!==draft.shape) {
      shape.dataset.shape=draft.shape
      shape.setAttribute('aria-label','Shape: '+shapeNames[draft.shape])
      shape.replaceChildren(icon(icons[draft.shape || 'auto']),el('span',{},shapeNames[draft.shape]),icon(icons.down))
    }
    go.title=ending ? 'Stop' : 'Send'
    go.setAttribute('aria-label',go.title)
    if(go.dataset.stops!==String(ending)) {
      go.dataset.stops=ending
      go.replaceChildren(icon(ending ? icons.stop : icons.send))
    }
    go.disabled=!ending && empty
  }
  // How much of what it can keep in mind is used by the work it is doing.
  function hold(held) {
    context.hidden=!held
    if(!held)return
    const [used,most]=held,part=most ? Math.min(100,Math.round(used/most*100)) : null
    context.className='context'+(part>=90 ? ' full' : part>=80 ? ' high' : '')
    context.style.setProperty('--part',(part ?? 0)+'%')
    context.title=(most ? 'Context: '+part+'% used, '+tokens(used)+' of '+tokens(most)+' tokens.' : 'Context: '+tokens(used)+' tokens used.')+' When it is nearly full, the AI compacts it by itself and goes on.'
    context.replaceChildren(...most ? [el('i')] : [],part===null ? tokens(used) : part+'%')
  }
  return {node:form,text,refresh,write,add,hold,speak,close:()=>voice && dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})),empty:()=>!text.value.trim() && !draft.files.length,
    give(files) {draft.files=files;refresh()},
    async show(src) {add([new File([await (await fetch(src)).blob()],'test-picture.jpg',{type:'image/jpeg'})])}}
}

// Dropping files anywhere on the page adds them to the message.
let writing=null,voicePart=0
addEventListener('dragover',event=>{if(event.dataTransfer?.types.includes('Files')) {event.preventDefault();document.body.classList.toggle('dropping',Boolean(writing))}})
addEventListener('dragleave',event=>{if(!event.relatedTarget)document.body.classList.remove('dropping')})
addEventListener('drop',event=>{
  event.preventDefault()
  document.body.classList.remove('dropping')
  writing?.add([...event.dataTransfer.files])
})
addEventListener('keydown',event=>{
  if((event.ctrlKey || event.metaKey) && event.shiftKey && event.code==='KeyD' && writing) {event.preventDefault();writing.speak()}
})

// Gets the model into memory before the button is pressed.
function ready() {if(state.voice==='ready')maker.prepareVoice().catch(()=>{})}

function voicePopup(button) {
  const draw=()=>state.voice==='downloading' ? [el('strong',{},'Getting dictation ready'),el('progress',{class:'voice-part',max:1,...voicePart && {value:voicePart}}),el('p',{class:'muted small'},'You can go on typing meanwhile.')]
    : state.voice==='ready' ? [el('strong',{},'Dictation is ready'),el('p',{class:'muted small'},'Press the microphone and speak.')]
    : state.voice==='apple' ? [el('strong',{},'Speak instead of typing'),el('p',{class:'muted small'},'Your Mac turns your voice into text itself. It isn’t sent anywhere and costs nothing.'),
      el('button',{class:'primary',type:'button',onclick:()=>{maker.getVoice().catch(error=>toast(error.message))}},'Set up dictation')]
    : [el('strong',{},'Speak instead of typing'),el('p',{class:'muted small'},'Your voice is turned into text on this computer. It isn’t sent anywhere and costs nothing. It understands English.'),
      el('button',{class:'primary',type:'button',onclick:()=>{const got=maker.getVoice();got.catch(error=>toast(error.message));}},'Download (731 MB, once)')]
  const node=el('div',{id:'voice-popup'},draw())
  node.redraw=()=>node.replaceChildren(...draw())
  popup(button,node,'small-popup')
}

// Whether a new game is upright or wide.
function shapePicker(button,now,choose) {
  const about={'':'The AI picks what suits your idea',portrait:'Upright, like a phone',horizontal:'Wide, like a computer screen. A bigger project that takes longer and uses more of your plan.'}
  popup(button,el('div',{class:'shapes',role:'listbox','aria-label':'Shape'},Object.keys(about).map(shape=>el('button',{type:'button',role:'option','aria-selected':String(shape===now),onclick:()=>{closePopup();choose(shape)}},
    icon(icons[shape || 'auto']),el('span',{},el('b',{},shapeNames[shape]),el('small',{},about[shape])),shape===now && icon(icons.check)))))
  document.querySelector('.shapes [aria-selected=true]').focus()
}

// The models of each AI the person has, and how hard they think.
function modelPicker(button,now,choose) {
  let shown=now.lead,query='',at=0
  const rail=el('div',{class:'rail',role:'tablist'}),list=el('div',{class:'models',role:'listbox','aria-label':'Models'}),efforts=el('div',{class:'efforts',role:'listbox','aria-label':'Effort'}),foot=el('div',{class:'plan-use'})
  const search=el('input',{type:'text',placeholder:'Search models','aria-label':'Search models',spellcheck:false,oninput:()=>{query=search.value.toLowerCase();at=0;draw()},onkeydown:event=>{
    const move={ArrowDown:1,ArrowUp:-1}[event.key]
    if(move) {event.preventDefault();at=Math.max(0,Math.min(found().length-1,at+move));draw()}
    if(event.key==='Enter') {event.preventDefault();const model=found()[at];if(model)take(model)}
  }})
  // With words to look for, every AI's models are searched.
  const found=()=>['chatgpt','claude'].filter(who=>works(who) && (query || who===shown)).flatMap(who=>state[who].models.map(model=>({who,...model}))).filter(({name,who})=>(names[who]+' '+name).toLowerCase().includes(query))
  const current=()=>modelOf(now)
  async function set(next) {
    const before=now
    now=next
    draw()
    try {await choose(next)} catch(error) {now=before;draw();toast(error.message)}
  }
  const take=({who,id,efforts,usual})=>set({lead:who,model:usual ? '' : id,effort:efforts.includes(now.effort) ? now.effort : ''})
  function draw() {
    rail.replaceChildren(...['chatgpt','claude'].map(who=>el('button',{type:'button',role:'tab','aria-selected':String(shown===who && !query),'aria-label':names[who],title:names[who]+(works(who) ? '' : ', not set up'),class:works(who) ? '' : 'off',
      onclick:()=>{shown=who;query=search.value='';at=0;draw()}},mark(who))))
    if(!query && !works(shown)) {
      list.replaceChildren(el('div',{class:'none'},el('strong',{},names[shown]+' isn’t set up'),el('p',{class:'muted small'},'Use your own '+names[shown]+' plan to build games too.'),el('button',{class:'secondary',type:'button',onclick:()=>{closePopup();settings(shown)}},'Set up')))
      efforts.replaceChildren()
      foot.replaceChildren()
      return
    }
    const all=found(),mine=current()
    list.replaceChildren(...all.map((model,n)=>{
      const on=model.who===now.lead && model.id===mine?.id
      return el('button',{type:'button',role:'option','aria-selected':String(on),class:n===at && query ? 'at' : '',onclick:()=>take(model)},el('span',{},el('b',{},query && mark(model.who),model.name),model.about && el('small',{},model.about)),on && icon(icons.check))
    }),...all.length ? [] : [el('div',{class:'none muted small'},state[shown].models.length || query ? 'No model by that name.' : names[shown]+' picks the model by itself.')])
    const levels=['',...mine?.efforts ?? []]
    efforts.replaceChildren(el('h3',{},'Effort'),...levels.map(level=>el('button',{type:'button',role:'option','aria-selected':String(level===now.effort),title:level ? '' : 'As much as each step of your game needs',onclick:()=>set({...now,effort:level})},el('span',{},effortNames[level]),level===now.effort && icon(icons.check))))
    foot.replaceChildren(...now.effort==='persistent' ? [el('p',{class:'small'},'Persistent builds, plays and improves your game in one long run, which can take hours. It uses your plan much faster. You can steer or stop it at any time. Small games use Automatic instead.')] : [],...limits(state[query ? now.lead : shown]))
  }
  draw()
  const node=el('div',{class:'picker'},el('div',{class:'picker-main'},rail,el('div',{class:'picker-list'},el('label',{class:'search'},icon(icons.search),search),list),efforts),foot)
  node.redraw=draw
  popup(button,node,'model-popup')
  search.focus()
}
