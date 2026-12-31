'use strict'
const $=id=>document.getElementById(id)
// Text always goes in as text, never as HTML.
function el(tag,props={},...children) {
  const node=document.createElement(tag)
  for(const [key,value] of Object.entries(props)) {
    if(key==='class')node.className=value
    else if(key.startsWith('on'))node.addEventListener(key.slice(2),value)
    else if(key in node)node[key]=value
    else node.setAttribute(key,value)
  }
  node.append(...children.flat().filter(child=>child!==null && child!==false && child!==undefined))
  return node
}
let state=null,current=null,game=null,preview=null,shownAt=null,progress={},download=0,muted=true
const draft={idea:'',size:'big'}

let toastTimer
function toast(text) {
  $('toast').textContent=text
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>{$('toast').textContent=''},5000)
}
const attempt=run=>async event=>{
  event?.preventDefault?.()
  const button=event?.submitter ?? event?.currentTarget
  if(button)button.disabled=true
  try {return await run(event)} catch(error) {toast(error.message)} finally {if(button)button.disabled=false}
}

function side() {
  $('new').setAttribute('aria-current',String(!current))
  $('games').replaceChildren(...state.games.map(item=>el('button',{'aria-current':String(item.id===current),onclick:()=>open(item.id)},
    el('i',{class:'dot '+item.state,title:{working:'Being made',ready:'Ready',paused:'Paused'}[item.state] ?? ''}),el('span',{},item.title))))
  const {codex,username}=state,plan=codex.plan ? codex.plan[0].toUpperCase()+codex.plan.slice(1) : ''
  $('accounts').replaceChildren(...state.update ? [el('button',{class:'secondary',onclick:attempt(()=>maker.update())},'Restart to update')] : [],
    el('div',{class:'account'},el('div',{},el('span',{class:'muted'},'ChatGPT'),
      el('strong',{},{ready:plan ? plan+' plan' : 'Connected',missing:'Needs setup',downloading:'Setting up…',checking:'Checking…','signed-out':'Signed out',failed:'Not working'}[codex.state]))),
    el('div',{class:'account'},el('div',{},el('span',{class:'muted'},'Slop'),el('strong',{},username ? '@'+username : 'Not connected')),
      username ? el('button',{class:'link',onclick:attempt(()=>maker.disconnect())},'Disconnect') : el('button',{class:'link',onclick:()=>connectDialog()},'Connect')))
}

function setup() {
  const {state:now,problem}=state.codex
  const card=(title,text,...rest)=>el('div',{class:'card'},el('h2',{},title),el('p',{class:'muted'},text),problem && el('p',{class:'error'},problem),...rest)
  const again=el('button',{class:'secondary',onclick:attempt(()=>maker.checkCodex())},'Check again')
  if(now==='missing')return card('Set up ChatGPT','Slop Maker makes games with your own ChatGPT plan, through OpenAI’s Codex. It isn’t on this computer yet. Slop Maker can download it from OpenAI, about 200 MB.',
    el('div',{class:'row'},el('button',{class:'primary',onclick:attempt(()=>maker.getCodex())},'Download Codex'),again))
  if(now==='downloading')return card('Downloading Codex','This takes a few minutes. You only need to do it once.',el('progress',{id:'download',max:1,value:download}))
  if(now==='signed-out')return card('Sign in to ChatGPT','Sign in with the account that has your plan. Your browser opens OpenAI’s own page, and Slop Maker never sees your password.',
    el('div',{class:'row'},el('button',{class:'primary',onclick:attempt(()=>maker.signIn())},'Sign in to ChatGPT'),again))
  if(now==='failed')return card('Codex isn’t working','Slop Maker found Codex but couldn’t use it. Updating Codex often fixes this.',el('div',{class:'row'},again))
  return null
}

function startPage() {
  const ready=state.codex.state==='ready'
  const text=el('textarea',{rows:4,maxLength:2000,id:'idea',placeholder:'A lighthouse keeper who steers ships through a storm with the beam. Each night brings new ships and stranger weather.',value:draft.idea,
    oninput:()=>{draft.idea=text.value;go.disabled=!ready || !text.value.trim()},onkeydown:event=>{if(event.key==='Enter' && (event.ctrlKey || event.metaKey) && !go.disabled)form.requestSubmit()}})
  const size=(value,title,about)=>el('label',{},el('input',{type:'radio',name:'size',value,checked:draft.size===value,onchange:()=>{draft.size=value}}),el('strong',{},title),el('span',{class:'muted small'},about))
  const go=el('button',{class:'primary',type:'submit',disabled:!ready || !draft.idea.trim()},'Make it')
  const form=el('form',{class:'start',onsubmit:attempt(async()=>{
    const id=await maker.create(draft.idea,draft.size)
    draft.idea=''
    await open(id)
  })},el('h1',{},'What do you want to play?'),setup(),el('label',{for:'idea',class:'muted'},'Describe your game. The more you say, the closer it gets.'),text,
    el('div',{class:'sizes'},size('big','Big game','Planned, then built in stages with levels and an ending. Uses more of your plan.'),size('quick','Quick game','One version, tested and polished once.')),
    el('div',{class:'row'},go))
  return form
}

function live() {
  if(game.state!=='working')return null
  const {testing,written}=progress
  return el('div',{class:'live',id:'live'},el('i',{class:'dot working'}),testing ? 'Playing it to find problems…' : written ? 'Writing… '+written.toLocaleString()+' characters' : 'Thinking…')
}
function gamePage() {
  const working=game.state==='working',{plan}=game
  const text=el('textarea',{rows:2,maxLength:1000,id:'wish','aria-label':'Ask for a change',placeholder:working ? 'Steer it: “make the storm scarier”' : 'Ask for a change: “add a boss at the end”',value:draft[game.id] ?? '',
    oninput:()=>{draft[game.id]=text.value},onkeydown:event=>{if(event.key==='Enter' && !event.shiftKey) {event.preventDefault();form.requestSubmit()}}})
  const form=el('form',{class:'compose',onsubmit:attempt(async()=>{
    if(!text.value.trim())return
    const wish=text.value
    draft[game.id]=''
    text.value=''
    try {await maker.ask(game.id,wish)} catch(error) {draft[game.id]=text.value=wish;throw error}
  })},text,el('button',{class:'secondary',type:'submit'},'Send'))
  return [
    el('header',{class:'game-head'},el('h2',{},game.title),el('div',{class:'row'},
      working ? el('button',{class:'secondary',onclick:attempt(()=>maker.stop(game.id))},'Stop')
        : game.state==='paused' && el('button',{class:'primary',onclick:attempt(()=>maker.resume(game.id))},'Continue'),
      !working && game.versions>1 && el('button',{class:'secondary',onclick:attempt(()=>maker.back(game.id))},'Go back a version'),
      el('button',{class:'link',onclick:()=>removeDialog()},'Delete'))),
    el('div',{class:'log'},el('p',{class:'entry you'},game.idea),
      plan && el('div',{class:'card'},el('p',{},plan.pitch),el('ol',{class:'plan'},
        [{name:'First version'},...plan.steps].map(({name},n)=>el('li',{class:n===0 ? game.versions ? 'done' : 'now' : n<=game.step ? 'done' : game.versions && n===game.step+1 ? 'now' : ''},name)))),
      game.log.map(({kind,text})=>el('p',{class:'entry '+kind},text)),live()),
    form]
}

function closePreview() {preview?.close();preview=null;shownAt=null}
function stage() {
  if(!game) {closePreview();$('stage').replaceChildren();return}
  if(!game.recipe) {
    closePreview()
    $('stage').replaceChildren(el('div',{class:'phone'},el('div',{class:'wait'},'You can play here as soon as the first version works.')))
    return
  }
  const key=game.id+game.made
  // Someone may be playing, so only a new version restarts it.
  if(shownAt!==key) {
    closePreview()
    shownAt=key
    preview=gameFrame(game.recipe,{title:'Play '+game.title,onEvent({type}) {
      if(type==='slop:ready')preview.send('mute',{muted})
      if(type==='slop:failed')toast('This version stopped with an error. Ask for a fix below.')
    }})
    $('stage').replaceChildren(el('div',{class:'phone'},preview.frame),el('div',{class:'row',id:'actions'}))
  }
  const fresh=game.publishedAt!==game.made
  $('actions').replaceChildren(...[
    el('button',{class:'secondary',onclick:()=>{muted=!muted;preview.send('mute',{muted});stage()}},muted ? 'Sound on' : 'Sound off'),
    game.url && el('button',{class:'secondary',onclick:attempt(()=>maker.openLink('game',game.id))},'Open on Slop'),
    el('button',{class:'primary',disabled:!fresh || game.state==='working',onclick:()=>state.username ? publishDialog() : connectDialog(publishDialog)},
      !game.url ? 'Publish' : fresh ? 'Publish update' : 'Published')].filter(Boolean))
}

function show() {
  if(!state)return
  side()
  const main=$('main'),active=document.activeElement?.id,at=document.activeElement?.selectionStart,near=main.scrollHeight-main.scrollTop-main.clientHeight<80
  main.replaceChildren(...(game ? gamePage() : [startPage()]))
  if(['idea','wish'].includes(active)) {$(active)?.focus();$(active)?.setSelectionRange(at,at)}
  if(game && near)main.scrollTop=main.scrollHeight
  stage()
}
async function open(id) {
  current=id
  progress={}
  game=id ? await maker.game(id) : null
  show()
  if(id)$('main').scrollTop=$('main').scrollHeight
}

function dialog(...content) {
  const box=$('dialog')
  box.replaceChildren(...content)
  if(!box.open)box.showModal()
  return box
}
const closing=()=>el('button',{class:'secondary',type:'button',onclick:()=>$('dialog').close()},'Cancel')
function form(run,...content) {
  const problem=el('p',{class:'error',role:'alert'})
  return el('form',{onsubmit:async event=>{
    event.preventDefault()
    const {submitter}=event
    submitter.disabled=true
    problem.textContent=''
    try {await run()} catch(error) {problem.textContent=error.message} finally {submitter.disabled=false}
  }},...content.slice(0,-1),problem,content.at(-1))
}
function connectDialog(next) {
  const code=el('input',{class:'code',maxLength:12,placeholder:'ABCD-2345',autocomplete:'off',spellcheck:false,'aria-label':'Code from Slop'})
  dialog(form(async()=>{
    const name=await maker.connect(code.value)
    $('dialog').close()
    toast('Connected as @'+name)
    next?.()
  },el('h2',{},'Connect your Slop account'),el('p',{class:'muted'},'On Slop, open your profile, choose Manage profile, then Connect Slop Maker. Type the code here.'),
    el('button',{class:'link',type:'button',onclick:attempt(()=>maker.openLink('site'))},'Open Slop'),code,
    el('div',{class:'row'},el('button',{class:'primary',type:'submit'},'Connect'),closing())))
  code.focus()
}
function publishDialog() {
  dialog(form(async()=>{
    game=await maker.publish(game.id)
    $('dialog').close()
    show()
    toast('It’s on Slop.')
  },el('h2',{},game.url ? 'Publish this update?' : 'Publish '+game.title+'?'),
    el('p',{class:'muted'},game.url ? 'It replaces the version on Slop and keeps its votes and comments.' : 'Everyone on Slop can play it, under @'+state.username+'. It appears in the feed right away.'),
    el('div',{class:'row'},el('button',{class:'primary',type:'submit'},'Publish'),closing())))
}
function removeDialog() {
  const {id,title,url}=game
  dialog(form(async()=>{
    await maker.remove(id)
    $('dialog').close()
    if(current===id)await open(null)
  },el('h2',{},'Delete '+title+'?'),el('p',{class:'muted'},'It is removed from this computer for good.'+(url ? ' The version on Slop stays.' : '')),
    el('div',{class:'row'},el('button',{class:'primary',type:'submit'},'Delete'),closing())))
}

$('new').onclick=()=>open(null)
maker.onChange(change=>{
  if(change.state) {
    const before=state?.codex
    state=change.state
    // Typing an idea should not be interrupted by another game's progress.
    if(!game && before && JSON.stringify(before)!==JSON.stringify(state.codex))show()
    else side()
  }
  if(change.game?.id===current) {game=change.game;progress={};show()}
  if(change.progress?.id===current && current) {
    progress=change.progress
    const now=live()
    if(now)$('live')?.replaceWith(now)
  }
  if(change.download!==undefined) {download=change.download;if($('download'))$('download').value=download}
})
maker.state().then(next=>{state=next;show()})
