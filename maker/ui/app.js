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
// Games that finished while another was open.
const fresh=new Set()
const draft={idea:'',size:'big',lead:null}
const names={chatgpt:'ChatGPT',claude:'Claude'},others={chatgpt:'claude',claude:'chatgpt'}
const works=who=>state[who].state==='ready'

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

const ago=at=>{
  const minutes=Math.floor((Date.now()-at)/60_000)
  return minutes<1 ? 'now' : minutes<60 ? minutes+'m' : minutes<1440 ? Math.floor(minutes/60)+'h' : Math.floor(minutes/1440)+'d'
}
// How much of the plan is used, for each stretch of time it counts.
const limits=({limits})=>limits.map(({minutes,used,resets})=>el('div',{class:'limit',title:resets ? 'Resets '+clock(resets) : ''},
  el('span',{},minutes<1440 ? Math.round(minutes/60)+'-hour limit' : minutes===10_080 ? 'Weekly limit' : Math.round(minutes/1440)+'-day limit'),
  el('meter',{min:0,max:100,high:80,value:used,'aria-label':'Used'}),el('span',{},used+'%')))
function side() {
  $('new').setAttribute('aria-current',String(!current))
  $('games').replaceChildren(...state.games.map(item=>el('button',{'aria-current':String(item.id===current),onclick:()=>open(item.id)},
    el('i',{class:'dot '+item.state}),el('span',{},item.title),
      el('small',{class:fresh.has(item.id) ? 'fresh' : item.problem ? 'error' : 'muted'},fresh.has(item.id) ? 'Done' : item.state==='working' ? 'Making' : item.problem ? 'Needs you' : item.state==='paused' ? 'Paused' : ago(item.changed)))))
  const {username}=state
  const account=who=>{
    const {state:now,plan}=state[who],name=plan && plan[0].toUpperCase()+plan.slice(1)
    const act={missing:'Set up','signed-out':'Sign in',failed:'Look'}[now]
    return [el('div',{class:'account'},el('div',{},el('span',{class:'muted'},names[who]),
      el('strong',{},{ready:name ? name+' plan' : 'Connected',missing:'Not set up',downloading:'Setting up…',checking:'Checking…','signed-out':'Signed out',failed:'Not working'}[now])),
      act && el('button',{class:'link',onclick:()=>setupDialog(who)},act)),...now==='ready' ? limits(state[who]) : []]
  }
  $('accounts').replaceChildren(...state.update ? [el('button',{class:'secondary',onclick:attempt(()=>maker.update())},'Restart to update')] : [],
    ...account('chatgpt'),...account('claude'),
    el('div',{class:'account'},el('div',{},el('span',{class:'muted'},'Slop'),el('strong',{},username ? '@'+username : 'Not connected')),
      username ? el('button',{class:'link',onclick:attempt(()=>maker.disconnect())},'Disconnect') : el('button',{class:'link',onclick:()=>connectDialog()},'Connect')),
    el('div',{class:'account'},el('div',{},el('span',{class:'muted'},'Phone'),el('strong',{},username && state.phone ? 'Linked' : 'Not linked')),
      el('button',{class:'link',onclick:()=>username ? phoneDialog() : connectDialog(phoneDialog)},username && state.phone ? 'Change' : 'Link')))
}

function setup(who) {
  const {state:now,problem}=state[who]
  const card=(title,text,...rest)=>el('div',{class:'card'},el('h2',{},title),el('p',{class:'muted'},text),problem && el('p',{class:'error'},problem),...rest)
  const again=el('button',{class:'secondary',type:'button',onclick:attempt(()=>maker.check(who))},'Check again')
  const signIn=(name,how,kind='primary')=>el('button',{class:kind,type:'button',onclick:attempt(()=>maker.signIn(who,how))},name)
  if(who==='claude') {
    if(now==='missing')return card('Set up Claude','Slop Maker runs Claude Code, Anthropic’s own app, with your account. It isn’t on this computer yet. Install it from Anthropic, then check again.',
      el('div',{class:'row'},el('button',{class:'primary',type:'button',onclick:attempt(()=>maker.openLink('claude'))},'Get Claude Code'),again))
    if(now==='signed-out')return card('Sign in to Claude','Claude Code opens Anthropic’s own page in your browser. Slop Maker never sees your sign-in.',
      el('div',{class:'row'},signIn('Claude subscription','claudeai'),signIn('Anthropic Console','console','secondary'),signIn('Single sign-on','sso','link'),again))
    if(now==='failed')return card('Claude Code isn’t working','Slop Maker found Claude Code but couldn’t use it. Updating it often fixes this.',el('div',{class:'row'},again))
    return null
  }
  if(now==='missing')return card('Set up ChatGPT','Slop Maker runs Codex, OpenAI’s own app, with your ChatGPT plan. It isn’t on this computer yet. Slop Maker can download it from OpenAI, about 200 MB.',
    el('div',{class:'row'},el('button',{class:'primary',type:'button',onclick:attempt(()=>maker.getCodex())},'Download Codex'),again))
  if(now==='downloading')return card('Downloading Codex','This takes a few minutes. You only need to do it once.',el('progress',{id:'download',max:1,value:download}))
  if(now==='signed-out')return card('Sign in to ChatGPT','Sign in with the account that has your plan. Your browser opens OpenAI’s own page, and Slop Maker never sees your password.',
    el('div',{class:'row'},signIn('Sign in to ChatGPT','chatgpt'),again))
  if(now==='failed')return card('Codex isn’t working','Slop Maker found Codex but couldn’t use it. Updating Codex often fixes this.',el('div',{class:'row'},again))
  return null
}
function setupDialog(who) {
  dialog(setup(who) ?? el('p',{},names[who]+' is connected.'),el('div',{class:'row'},closing('Close')))
  $('dialog').dataset.who=who
}

function startPage() {
  const able=['chatgpt','claude'].filter(works),ready=able.length>0
  const lead=able.includes(draft.lead) ? draft.lead : able[0]
  const text=el('textarea',{rows:4,maxLength:2000,id:'idea',placeholder:'A lighthouse keeper who steers ships through a storm with the beam. Each night brings new ships and stranger weather.',value:draft.idea,
    oninput:()=>{draft.idea=text.value;go.disabled=!ready || !text.value.trim()},onkeydown:event=>{if(event.key==='Enter' && (event.ctrlKey || event.metaKey) && !go.disabled)form.requestSubmit()}})
  const size=(value,title,about)=>el('label',{},el('input',{type:'radio',name:'size',value,checked:draft.size===value,onchange:()=>{draft.size=value}}),el('strong',{},title),el('span',{class:'muted small'},about))
  const go=el('button',{class:'primary',type:'submit',disabled:!ready || !draft.idea.trim()},'Make it')
  const form=el('form',{class:'start',onsubmit:attempt(async()=>{
    const id=await maker.create(draft.idea,draft.size,draft.lead ?? lead)
    draft.idea=''
    await open(id)
  })},el('h1',{},'What do you want to play?'),!ready && [setup('chatgpt'),setup('claude')],el('label',{for:'idea',class:'muted'},'Describe your game. The more you say, the closer it gets.'),text,
    el('div',{class:'sizes'},size('full','Full game','For a computer screen, with its own pictures and sound. Built over hours, and uses a lot of your plan.'),
      size('big','Big game','For phones too. Planned, then built in stages with levels and an ending.'),size('quick','Quick game','One version, tested and polished once.')),
    able.length>1 && el('fieldset',{class:'lead'},el('legend',{class:'muted'},'Who builds it? A full game can also get help from the other one.'),
      able.map(who=>el('label',{},el('input',{type:'radio',name:'lead',value:who,checked:who===lead,onchange:()=>{draft.lead=who}}),names[who]))),
    el('div',{class:'row'},go,ready && el('button',{class:'link',type:'button',onclick:attempt(()=>state.username ? bringDialog() : connectDialog(bringDialog))},'Go on with a game from Slop')))
  return form
}

// "2m 14s", as short as it can be said.
function lasted(ms) {
  const seconds=Math.max(0,Math.floor(ms/1000)),minutes=Math.floor(seconds/60),two=n=>String(n).padStart(2,'0')
  return minutes<1 ? seconds+'s' : minutes<60 ? minutes+'m '+two(seconds%60)+'s' : Math.floor(minutes/60)+'h '+two(minutes%60)+'m'
}
const clock=at=>{
  const date=new Date(at),time=date.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
  return (date.toDateString()===new Date().toDateString() ? '' : 'on '+date.toLocaleDateString([],{weekday:'short',day:'numeric',month:'short'})+' ')+'at '+time
}

/*
 * The conversation. The log is a list of lines. A request or a step of the
 * plan starts a piece of work, the lines after it are how that went, and it
 * ends with a few words from the AI. Finished work folds away, as in T3 Code.
 */
function pieces({log,state}) {
  const list=[]
  let work=null
  const pause=at=>{if(work?.from) {work.ms+=at-work.from;work.from=0}}
  for(const line of log) {
    const {kind,text,at}=line
    if(kind==='you' || kind==='step') {pause(at);list.push(work={kind,text,at,from:at,ms:0,lines:[]})}
    else if(work && kind==='again') {pause(at);work.from=at;work.lines.push(line)}
    else if(work && ['thought','work'].includes(kind))work.lines.push(line)
    else if(work && ['said','skipped'].includes(kind)) {pause(at);Object.assign(work,{said:text,skipped:kind==='skipped',version:line.version});work=null}
    else {pause(at);list.push(line)}
  }
  if(work && state==='working')work.live=true
  return list
}
function planCard() {
  const {plan,step,versions}=game
  return el('ol',{class:'plan card'},[{name:'First version'},...plan.steps].map(({name},n)=>
    el('li',{class:n===0 ? versions.length ? 'done' : 'now' : n<=step ? 'done' : versions.length && n===step+1 ? 'now' : ''},name)))
}
const lines=list=>list.map(({kind,text})=>el('p',{class:'line '+kind},text))
function pieceView(piece,open) {
  const {kind,text,lines:did,live,ms,said,skipped,version}=piece
  if(!did)return el('p',{class:'entry '+kind},text)
  const old=version && version!==game.versions.at(-1) && game.versions.includes(version),recent=live ? did.slice(-4) : [],earlier=live ? did.slice(0,-4) : did
  return el('article',{},el('p',{class:'entry '+kind,title:'Started '+clock(piece.at)},text),
    earlier.length>0 && el('details',{open},el('summary',{},live ? earlier.length+' earlier' : 'Worked for '+lasted(ms)),lines(earlier)),
    recent.length>0 && el('div',{class:'recent'},lines(recent)),
    said && el('p',{class:'entry '+(skipped ? 'skipped' : 'said')},said),
    text==='Planning your game' && game.plan && planCard(),
    old && el('button',{class:'link small',onclick:()=>backDialog(version,text)},'Go back to this version'))
}
function doing() {
  const {testing,written,doing:what}=progress
  return what ? what : testing ? 'Playing it to find problems' : written ? 'Writing, '+written.toLocaleString()+' characters' : 'Thinking'
}

let page=null,follow=true
const main=$('main')
let lastTop=0
main.addEventListener('scroll',()=>{
  const left=main.scrollHeight-main.scrollTop-main.clientHeight
  // Only someone scrolling up stops it from following. New lines don't.
  if(left<24)follow=true
  else if(main.scrollTop<lastTop-2)follow=false
  lastTop=main.scrollTop
  if(page)page.end.hidden=follow
},{passive:true})
function toEnd() {main.scrollTop=main.scrollHeight;lastTop=main.scrollTop}
const sizes=new ResizeObserver(()=>{if(page && follow)toEnd()})
sizes.observe(main)

const icon=path=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),line=document.createElementNS(svg.namespaceURI,'path')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  line.setAttribute('d',path)
  svg.append(line)
  return svg
}
// The parts of a game's page stay in place, so nothing a person types, selects or reads jumps.
function makePage(id) {
  const text=el('textarea',{rows:1,maxLength:1000,id:'wish','aria-label':'Ask for a change',value:draft[id] ?? '',
    oninput:()=>{draft[id]=text.value;compose()},onkeydown:event=>{
      if(event.isComposing)return
      if(event.key==='Enter' && !event.shiftKey) {event.preventDefault();if(text.value.trim())form.requestSubmit()}
      if(event.key==='ArrowUp' && !text.value) {event.preventDefault();recall()}
    }})
  const go=el('button',{class:'go',type:'submit'})
  const form=el('form',{class:'compose',onsubmit:attempt(async()=>{
    const wish=text.value
    if(!wish.trim())return game.state==='working' ? maker.stop(id) : undefined
    write('')
    follow=true
    try {await maker.ask(id,wish)} catch(error) {if(!text.value)write(wish);throw error}
  })},text,go)
  const write=value=>{draft[id]=text.value=value;compose()}
  function compose() {
    const stops=game.state==='working' && !text.value.trim()
    text.placeholder=game.state==='working' ? 'Steer it: “make the storm scarier”' : 'Ask for a change: “add a boss at the end”'
    text.style.height='auto'
    text.style.height=Math.min(text.scrollHeight+2,180)+'px'
    go.setAttribute('aria-label',stops ? 'Stop' : 'Send')
    go.title=stops ? 'Stop' : 'Send'
    if(go.dataset.stops!==String(stops)) {
      go.dataset.stops=stops
      go.replaceChildren(icon(stops ? 'M7 7h10v10H7z' : 'M12 19V5M5.5 11.5 12 5l6.5 6.5'))
    }
    go.disabled=!stops && !text.value.trim()
  }
  async function take(place) {
    const wish=game.requests[place]
    if(!await maker.unask(id,place,wish))throw Error('It has already been started.')
    return wish
  }
  // Up in an empty box brings back what was said last.
  const recall=attempt(async()=>{
    if(game.requests.length)return write(await take(game.requests.length-1))
    const said=game.log.findLast(line=>line.kind==='you')
    if(said)write(said.text)
  })
  const edit=place=>attempt(async()=>{
    if(text.value.trim())throw Error('Send or clear what you’re writing first.')
    write(await take(place))
    text.focus()
  })
  const parts={id,compose,edit,take,seen:[],head:el('header',{class:'game-head'}),log:el('div',{class:'log'}),live:el('div',{class:'live'},el('i',{class:'dot working'}),el('span')),
    queue:el('div',{class:'queue'}),note:el('div',{class:'note'}),end:el('button',{class:'secondary end',type:'button',hidden:true,onclick:()=>{follow=true;toEnd()}},'Scroll to end')}
  for(const part of [parts.log,parts.queue,parts.note])sizes.observe(part)
  main.replaceChildren(parts.head,parts.log,parts.live,parts.queue,el('div',{class:'dock'},parts.end,parts.note,form))
  return parts
}
function tick() {
  if(!page || !game)return
  const now=pieces(game).findLast(piece=>piece.live)
  page.live.hidden=game.state!=='working'
  page.live.lastChild.textContent=doing()+(now?.from ? ' · '+lasted(now.ms+Date.now()-now.from) : '')
}
setInterval(tick,1000)
// What stands between the person and a finished game, if anything.
function note() {
  const {problem,waits,unfinished,state:now,lead}=game,other=others[lead]
  if(now!=='paused')return []
  const swap=unfinished && works(other) && el('button',{class:'secondary',onclick:attempt(async()=>{await maker.lead(game.id,other);await maker.resume(game.id)})},'Continue with '+names[other])
  if(!works(lead))return [setup(lead) ?? el('p',{class:'muted'},'Checking '+names[lead]+'…'),swap]
  const resets=problem?.until>Date.now() && clock(problem.until)
  const more=(name,kind)=>unfinished && el('button',{class:kind,onclick:attempt(()=>maker.resume(game.id))},name)
  if(!problem)return unfinished ? [el('span',{class:'muted'},'Paused'),more('Continue','primary'),swap] : []
  if(!resets)return [el('span',{},problem.message),more('Try again','secondary'),swap]
  return [el('span',{},'Your '+names[lead]+' plan has reached its limit. It resets '+resets+(waits ? ', and your game goes on by itself then, if Slop Maker is open.' : '.')),
    el('button',{class:'secondary',onclick:attempt(()=>maker.wait(game.id,!waits))},waits ? 'Don’t continue automatically' : 'Continue automatically'),swap,more('Try now','link')]
}
function drawGame() {
  if(page?.id!==game.id) {page=makePage(game.id);follow=true}
  const {head,log,queue,seen}=page
  head.replaceChildren(el('div',{},el('h2',{},game.title),el('span',{class:'muted small'},'Built by '+names[game.lead]+(game.phone ? ', started on your phone' : ''))),el('div',{class:'row'},
    game.size==='full' && el('button',{class:'link',title:'Add pictures, sounds or models of your own, then ask for them to be used',onclick:attempt(()=>maker.openLink('folder',game.id))},'Open folder'),
    el('button',{class:'link',onclick:()=>removeDialog()},'Delete')))
  const list=[{kind:'you',text:game.idea},...pieces(game)]
  list.forEach((piece,n)=>{
    const {from,...rest}=piece,print=JSON.stringify([rest,piece.lines && [game.versions.at(-1),game.versions.includes(piece.version)],piece.text==='Planning your game' && [game.plan,game.step,game.versions.length>0]])
    if(seen[n]===print)return
    const old=log.children[n],next=pieceView(piece,old?.querySelector('details')?.open ?? false)
    seen[n]=print
    if(old)old.replaceWith(next)
    else log.append(next)
  })
  while(log.children.length>list.length)log.lastChild.remove()
  seen.length=list.length
  queue.replaceChildren(...game.requests.map((wish,place)=>el('div',{class:'queued'},el('p',{class:'entry you'},wish),
    el('div',{class:'row small muted'},'Up next',el('button',{class:'link',onclick:page.edit(place)},'Edit'),el('button',{class:'link',onclick:attempt(()=>page.take(place))},'Remove')))))
  page.note.replaceChildren(...note().filter(Boolean))
  page.compose()
  tick()
  if(follow)toEnd()
}

function closePreview() {document.body.classList.remove('large');preview?.close();preview=null;shownAt=null}
function stage() {
  if(!game) {closePreview();$('stage').replaceChildren();return}
  if(!game.recipe) {
    closePreview()
    $('stage').replaceChildren(el('div',{class:game.size==='full' ? 'screen' : 'phone'},el('div',{class:'wait'},'You can play here as soon as the first version works.')))
    return
  }
  const key=game.id+game.made
  // Someone may be playing, so only a new version restarts it.
  if(shownAt!==key) {
    closePreview()
    shownAt=key
    const {full}=game.recipe,saves='save-'+game.id
    preview=gameFrame(game.recipe,{title:'Play '+game.title,src:full && '/full/'+full+'/index.html',onEvent({type,data}) {
      if(type==='slop:ready')preview.send('mute',{muted})
      if(type==='slop:load')preview.send('saved',{data:localStorage.getItem(saves)})
      if(type==='slop:save' && typeof data==='string' && data.length<=200_000)localStorage.setItem(saves,data)
      if(type==='slop:failed')toast('This version stopped with an error. Ask for a fix below.')
    }})
    $('stage').replaceChildren(el('div',{class:full ? 'screen' : 'phone'},preview.frame),el('div',{class:'row',id:'actions'}))
  }
  const changed=game.publishedAt!==game.made
  const full=game.size==='full',large=document.body.classList.contains('large')
  $('actions').replaceChildren(...[
    full && el('button',{class:'secondary',onclick:()=>{document.body.classList.toggle('large');preview.frame.focus();stage()}},large ? 'Smaller' : 'Fill the window'),
    el('button',{class:'secondary',onclick:()=>{muted=!muted;preview.send('mute',{muted});stage()}},muted ? 'Sound on' : 'Sound off'),
    game.url && el('button',{class:'secondary',onclick:attempt(()=>maker.openLink('game',game.id))},'Open on Slop'),
    full && game.url && !changed && el('button',{class:'secondary',onclick:()=>screensDialog()},'Where it plays'),
    el('button',{class:'primary',disabled:!changed || game.state==='working',onclick:()=>state.username ? publishDialog() : connectDialog(publishDialog)},
      !game.url ? 'Publish' : changed ? 'Publish update' : 'Published')].filter(Boolean))
}

function show() {
  if(!state)return
  side()
  if(game)drawGame()
  else {
    const active=document.activeElement?.id,at=document.activeElement?.selectionStart
    page=null
    main.replaceChildren(startPage())
    if(active==='idea') {$(active).focus();$(active).setSelectionRange(at,at)}
  }
  stage()
}
async function open(id) {
  current=id
  progress={}
  fresh.delete(id)
  const next=id ? await maker.game(id) : null
  // Someone may have opened another one meanwhile.
  if(current!==id)return
  game=next
  show()
}

function dialog(...content) {
  const box=$('dialog')
  box.replaceChildren(...content)
  delete box.dataset.who
  if(!box.open)box.showModal()
  return box
}
const closing=(name='Cancel')=>el('button',{class:'secondary',type:'button',onclick:()=>$('dialog').close()},name)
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
function phoneDialog() {
  const {phone,username}=state
  dialog(form(async()=>{
    await maker.phone(!phone)
    $('dialog').close()
    toast(phone ? 'Your phone is no longer linked.' : 'Linked. On your phone, open Slop as @'+username+' and choose Generate.')
  },el('h2',{},phone ? 'Your phone is linked' : 'Start games from your phone'),
    el('p',{class:'muted'},'When you’re out, open Slop on your phone, signed in as @'+username+', and describe a game. This computer makes it with your own plan, and you publish it from the phone.'),
    el('p',{class:'muted'},'It works while this computer is awake and Slop Maker is open. Anyone signed in to your Slop account can start games this way.'),
    el('div',{class:'row'},el('button',{class:phone ? 'secondary' : 'primary',type:'submit'},phone ? 'Unlink' : 'Link'),closing(phone ? 'Close' : 'Cancel'))))
}
// Games that Slop's own AI made, to make them bigger here.
async function bringDialog() {
  const games=await maker.onSlop()
  dialog(el('h2',{},'Your games on Slop'),el('p',{class:'muted'},games.length ? 'Choose one to go on with it here. Publishing it later updates it on Slop.' : 'There are no games to bring here. Games you generate on Slop will show up.'),
    el('div',{class:'bring'},games.map(({id,title})=>el('button',{class:'secondary',onclick:attempt(async()=>{
      const key=await maker.bring(id)
      $('dialog').close()
      await open(key)
    })},title))),el('div',{class:'row'},closing('Close')))
}
// Where people can play a full game. Its maker decides, and can change it later.
function screens(chosen) {
  const choice=(value,name,about)=>el('label',{},el('input',{type:'radio',name:'screens',value,checked:value===chosen}),el('strong',{},name),el('span',{class:'muted'},about))
  return el('fieldset',{class:'sizes'},el('legend',{class:'muted'},'Where can people play it?'),
    choice('desktop','Desktop only','Phones show a short clip and a link to play it on a computer.'),
    choice('both','Phone and desktop','Choose this only if it plays well by touch on a phone.'))
}
const chosenScreens=()=>document.querySelector('input[name=screens]:checked')?.value
function screensDialog() {
  dialog(form(async()=>{
    await maker.screens(game.id,chosenScreens())
    $('dialog').close()
    toast('Changed on Slop.')
  },el('h2',{},'Where it plays'),screens(game.screens),
    game.screens!=='both' && el('button',{class:'link',type:'button',onclick:()=>{
      $('dialog').close()
      $('wish').value='Make it play well on a phone too: touch controls that only show on a touch screen, text that is easy to read on a small screen, and lighter effects. Keep it the same on a computer.'
      $('wish').focus()
    }},'Ask for a phone version'),
    el('div',{class:'row'},el('button',{class:'primary',type:'submit'},'Save'),closing())))
}
function publishDialog() {
  const full=game.size==='full'
  dialog(form(async()=>{
    await maker.publish(game.id,full ? chosenScreens() : null)
    $('dialog').close()
    toast('It’s on Slop.')
  },el('h2',{},game.url ? 'Publish this update?' : 'Publish '+game.title+'?'),
    el('p',{class:'muted'},game.url ? 'It replaces the version on Slop and keeps its votes and comments.' : 'Everyone on Slop can play it, under @'+state.username+'. It appears in the feed right away.'),
    full && screens(game.screens || 'desktop'),full && el('p',{class:'muted',id:'sending',role:'status'}),
    el('div',{class:'row'},el('button',{class:'primary',type:'submit'},'Publish'),closing())))
}
function backDialog(at,name) {
  const {id,versions}=game,lost=versions.length-1-versions.indexOf(at)
  dialog(form(async()=>{
    await maker.back(id,at)
    $('dialog').close()
  },el('h2',{},'Go back to this version?'),el('p',{class:'muted'},'You get the game as it was after “'+(name.length>60 ? name.slice(0,60)+'…' : name)+'”. The '+(lost===1 ? 'version' : lost+' versions')+' made since '+(lost===1 ? 'is' : 'are')+' lost.'),
    el('div',{class:'row'},el('button',{class:'primary',type:'submit'},'Go back'),closing())))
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
    const before=state && [state.chatgpt.state,state.claude.state].join()
    for(const {id,state:now} of change.state.games) {
      const was=state?.games.find(item=>item.id===id)?.state
      if(was==='working' && now==='ready' && id!==current)fresh.add(id)
      if(now==='working')fresh.delete(id)
    }
    state=change.state
    // Typing an idea should not be interrupted by another game's progress.
    if(before && before!==[state.chatgpt.state,state.claude.state].join()) {
      show()
      const {open:shown,dataset:{who}}=$('dialog')
      if(shown && who) {if(works(who))$('dialog').close();else setupDialog(who)}
    } else side()
  }
  if(change.game?.id===current) {game=change.game;progress={};show()}
  if(change.progress?.id===current && current) {
    progress=change.progress
    tick()
  }
  if(change.sending?.id===current && $('sending')) {
    const {there,all}=change.sending,mb=n=>(n/1048576).toFixed(1)
    $('sending').textContent=all ? 'Sent '+mb(there)+' of '+mb(all)+' MB' : 'Almost there…'
  }
  if(change.download!==undefined) {download=change.download;if($('download'))$('download').value=download}
})
maker.state().then(next=>{state=next;show()})
