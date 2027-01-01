'use strict'
let state=null,current=null,game=null,preview=null,shownAt=null,progress={},download=0,muted=true
// Games that finished while another was open.
const fresh=new Set()
const names={chatgpt:'ChatGPT',claude:'Claude'},others={chatgpt:'claude',claude:'chatgpt'}
const works=who=>state[who].state==='ready'

const ago=at=>{
  const minutes=Math.floor((Date.now()-at)/60_000)
  return minutes<1 ? 'now' : minutes<60 ? minutes+'m' : minutes<1440 ? Math.floor(minutes/60)+'h' : Math.floor(minutes/1440)+'d'
}
function side() {
  $('new').setAttribute('aria-current',String(!current && place==='games'))
  $('games').replaceChildren(...state.games.map(item=>el('button',{'aria-current':String(item.id===current && place==='games'),onclick:()=>open(item.id)},
    el('i',{class:'dot '+item.state}),el('span',{},item.title),
      el('small',{class:fresh.has(item.id) ? 'fresh' : item.problem ? 'error' : 'muted'},fresh.has(item.id) ? 'Done' : item.state==='working' ? 'Making' : item.problem ? 'Needs you' : item.state==='paused' ? 'Paused' : ago(item.changed)))))
  $('foot').replaceChildren(...state.update ? [el('button',{class:'secondary',onclick:attempt(()=>maker.update())},'Restart to update')] : [],
    el('button',{class:'to-settings','aria-current':String(place==='settings'),onclick:()=>settings()},icon(icons.settings),el('span',{},'Settings'),state.username && el('small',{class:'muted'},'@'+state.username)))
}

const isPicture=name=>/\.(png|jpe?g|webp)$/.test(name)
// What a person added to a message.
const added=files=>files?.length>0 && el('div',{class:'chips'},files.map(name=>el('span',{class:'chip'},isPicture(name) ? el('img',{src:'/given/'+game.id+'/'+name,alt:''}) : icon(icons.file),el('span',{},name))))
const spoken=(text,files)=>el('div',{class:'entry you'},added(files),el('p',{},text))

// Where a person starts: what to build, and nothing else to decide.
let start=null
function startPage() {
  if(!start) {
    const box=composer({key:'new',id:'idea',label:'Describe your game',pick:()=>usual(),choose:next=>maker.choose(null,next),
      placeholder:()=>'Describe your game. Add pictures, sounds or models if you have them.',shapes:true,send:async(text,files,_,shape)=>open(await maker.create(text,files,shape))})
    start={box,node:el('div',{class:'start'},el('h1',{},'What should we build?'),box.node,
      el('p',{class:'muted small hint'},'The AI works out how big it should be and which screens it suits. ',el('button',{class:'link',type:'button',onclick:attempt(()=>state.username ? bringDialog() : connectDialog(bringDialog))},'Or go on with a game from Slop')))}
  }
  start.box.refresh()
  return start.node
}
// The AI a new game gets: the last one chosen, if it can be used.
function usual() {
  const {pick}=state,lead=pick.lead || 'chatgpt'
  return works(lead) || !works(others[lead]) ? {...pick,lead} : {lead:others[lead],model:'',effort:''}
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
    if(kind==='you' || kind==='step') {pause(at);list.push(work={kind,text,at,from:at,ms:0,lines:[],files:line.files})}
    else if(work && kind==='again') {pause(at);work.from=at;work.lines.push(line)}
    else if(['thought','work','words','did'].includes(kind)) {
      // It goes on after it gave the player a version.
      if(!work)list.push(work={kind:'more',at,from:at,ms:0,lines:[]})
      work.lines.push(line)
    }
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
// What a person opened stays open while more work comes in.
const unfolded=new Set()
const picture=name=>{
  const src='/seen/'+game.id+'/'+name
  return el('button',{type:'button','aria-label':'Look at this picture of the test',onclick:()=>dialog(el('img',{class:'seen',src,alt:'The game during the test'}),el('div',{class:'row'},
    el('button',{class:'secondary',type:'button',onclick:()=>{$('dialog').close();page.box.show(src)}},'Use it in a message'),closing('Close')))},el('img',{src,alt:'',loading:'lazy'}))
}
const changes=more=>el('pre',{},more.split('\n').map(line=>el('span',{class:line[0]==='+' ? 'in' : 'out'},line+'\n')))
function lineView({kind,text,at,more,shots}) {
  if(kind==='words')return el('div',{class:'line words'},rich(text))
  const key=at+text
  if(more)return el('details',{class:'line '+kind,open:unfolded.has(key),ontoggle:event=>unfolded[event.currentTarget.open ? 'add' : 'delete'](key)},el('summary',{},text),changes(more))
  return el('div',{class:'line '+kind},text,shots?.length>0 && el('div',{class:'shots'},shots.map(picture)))
}
// Reading and looking around is one line, however often it happens.
function lines(list) {
  const out=[]
  let quiet=0
  for(const line of list) {
    const looks=line.kind==='did' && /^(Read|Searched|Looked)/.test(line.text)
    if(looks && quiet++) {const last=out.at(-1);last.replaceChildren('Read and searched '+quiet+' times');continue}
    if(!looks)quiet=0
    out.push(lineView(line))
  }
  return out
}
function pieceView(piece,open) {
  const {kind,text,lines:did,live,ms,said,skipped,version}=piece
  if(!did)return kind==='you' ? spoken(text,piece.files) : el('div',{class:'entry '+kind},rich(text))
  const old=version && version!==game.versions.at(-1) && game.versions.includes(version),recent=live ? did.slice(-8) : [],earlier=live ? did.slice(0,-8) : did
  return el('article',{},kind==='you' ? spoken(text,piece.files) : kind!=='more' && el('p',{class:'entry '+kind,title:'Started '+clock(piece.at)},text),
    earlier.length>0 && el('details',{open},el('summary',{},live ? earlier.length+' earlier' : 'Worked for '+lasted(ms)),lines(earlier)),
    recent.length>0 && el('div',{class:'recent'},lines(recent)),
    said && el('div',{class:'entry '+(skipped ? 'skipped' : 'said')},rich(said)),
    text==='Planning your game' && game.plan && planCard(),
    old && el('button',{class:'link small',onclick:()=>backDialog(version,text)},'Go back to this version'))
}
function doing() {
  const {testing,written,doing:what,compacting}=progress
  return compacting ? 'Compacting the conversation to make room' : progress.words ? 'Writing' : what ? what : testing ? 'Playing it to find problems' : written ? 'Writing, '+written.toLocaleString()+' characters' : 'Thinking'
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

// A full game is one conversation, so what is said reaches the AI while it works.
const steers=()=>game.size==='full' && game.state==='working'
// The parts of a game's page stay in place, so nothing a person types, selects or reads jumps.
function makePage(id) {
  const box=composer({key:id,id:'wish',label:'Ask for a change',pick:()=>({lead:game.lead,model:game.model,effort:game.effort}),choose:next=>maker.choose(id,next),
    placeholder:()=>game.state==='working' ? steers() ? 'Steer it, or press Ctrl+Enter to send for later' : 'Say what should come next' : 'Ask for a change or ask a question: “add a boss at the end”',
    busy:()=>game.state==='working',stop:()=>maker.stop(id),send:(text,files,later)=>{follow=true;return maker.ask(id,text,files,later)},recall:()=>recall()})
  async function take(place) {
    const wish=game.requests[place]
    if(!await maker.unask(id,place,wish.text))throw Error('It has already been started.')
    return wish
  }
  // Files that came with it are still with the game, so only their names go back.
  const putBack=wish=>{box.write(wish.text);box.give(wish.files.map(name=>({name,kept:true,size:0,picture:isPicture(name) && '/given/'+id+'/'+name})));box.text.focus()}
  // Up in an empty box brings back what was said last.
  const recall=attempt(async()=>{
    if(game.requests.length)return putBack(await take(game.requests.length-1))
    const said=game.log.findLast(line=>line.kind==='you')
    if(said)box.write(said.text)
  })
  const now=place=>attempt(async()=>{
    const wish=await take(place)
    await maker.ask(id,wish.text,wish.files.map(name=>({name,kept:true})),false)
  })
  const edit=place=>attempt(async()=>{
    if(!box.empty())throw Error('Send or clear what you’re writing first.')
    putBack(await take(place))
  })
  const parts={id,box,edit,take,now,seen:[],head:el('header',{class:'game-head'}),log:el('div',{class:'log'}),words:el('div',{class:'words now'}),live:el('div',{class:'live'},el('i',{class:'dot working'}),el('span')),
    queue:el('div',{class:'queue'}),note:el('div',{class:'note'}),end:el('button',{class:'secondary end',type:'button',hidden:true,onclick:()=>{follow=true;toEnd()}},'Scroll to end')}
  for(const part of [parts.log,parts.words,parts.queue,parts.note])sizes.observe(part)
  main.replaceChildren(parts.head,parts.log,parts.words,parts.live,parts.queue,el('div',{class:'dock'},parts.end,parts.note,box.node))
  return parts
}
function tick() {
  if(!page || !game)return
  const now=pieces(game).findLast(piece=>piece.live)
  page.live.hidden=game.state!=='working'
  page.words.replaceChildren(...progress.words && game.state==='working' ? rich(progress.words) : [])
  page.live.lastChild.textContent=doing()+(now?.from ? ' · '+lasted(now.ms+Date.now()-now.from) : '')
}
setInterval(tick,1000)
// What stands between the person and a finished game, if anything.
function note() {
  const {problem,waits,unfinished,state:now,lead}=game,other=others[lead]
  if(now!=='paused')return []
  const swap=unfinished && works(other) && el('button',{class:'secondary',onclick:attempt(async()=>{await maker.choose(game.id,{lead:other,model:'',effort:''});await maker.resume(game.id)})},'Continue with '+names[other])
  if(!works(lead))return state[lead].state==='checking' ? [el('span',{class:'muted'},'Checking '+names[lead]+'…'),swap] : [el('span',{},names[lead]+' isn’t connected, so this game waits.'),el('button',{class:'primary',onclick:()=>settings(lead)},'Connect '+names[lead]),swap]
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
  head.replaceChildren(el('div',{},el('h2',{},game.title),el('span',{class:'muted small'},(!game.size ? 'New game' : shapeNames[game.shape]+(game.meant==='desktop' ? ', for computers' : ', for phones and computers'))+(game.phone ? ', started on your phone' : ''))),el('div',{class:'row'},
    game.size==='full' && el('button',{class:'link',title:'Add pictures, sounds or models of your own, then ask for them to be used',onclick:attempt(()=>maker.openLink('folder',game.id))},'Open folder'),
    el('button',{class:'link',onclick:()=>removeDialog()},'Delete')))
  const list=[{kind:'you',text:game.idea,files:game.files},...pieces(game)]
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
  queue.replaceChildren(...game.requests.map((wish,place)=>el('div',{class:'queued'},spoken(wish.text,wish.files),
    el('div',{class:'row small muted'},wish.later || !steers() ? 'Up next' : 'The AI reads this in a moment',wish.later && steers() && el('button',{class:'link',onclick:page.now(place)},'Send now'),el('button',{class:'link',onclick:page.edit(place)},'Edit'),el('button',{class:'link',onclick:attempt(()=>page.take(place))},'Remove')))))
  page.note.replaceChildren(...note().filter(Boolean))
  page.box.refresh()
  page.box.hold(game.context)
  tick()
  if(follow)toEnd()
}

// A person can look at a game in the other shape too. It starts in its own.
let turned=null
const frameClass=()=>(game.shape==='portrait')!==(turned===game.id) ? 'phone' : 'screen'
function closePreview() {document.body.classList.remove('large');preview?.close();preview=null;shownAt=null}
function stage() {
  if(!game || place!=='games') {closePreview();$('stage').replaceChildren();return}
  if(!game.recipe) {
    closePreview()
    $('stage').replaceChildren(...game.size ? [el('div',{class:game.shape==='portrait' ? 'phone' : 'screen'},el('div',{class:'wait'},'You can play here as soon as the first version works.'))] : [])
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
    $('stage').replaceChildren(el('div',{class:frameClass()},preview.frame),el('div',{class:'row',id:'actions'}))
  }
  const changed=game.publishedAt!==game.made
  const full=Boolean(game.recipe.full),large=document.body.classList.contains('large')
  preview.frame.parentNode.className=frameClass()
  $('actions').replaceChildren(...[
    full && el('button',{class:'secondary',onclick:()=>{document.body.classList.toggle('large');preview.frame.focus();stage()}},large ? 'Smaller' : 'Fill the window'),
    !large && el('button',{class:'secondary turn',title:'Only changes how you see it here',onclick:()=>{turned=turned===game.id ? null : game.id;stage();$('actions').querySelector('.turn').focus()}},icon(icons[frameClass()==='phone' ? 'horizontal' : 'portrait']),frameClass()==='phone' ? 'View horizontal' : 'View portrait'),
    el('button',{class:'secondary',onclick:()=>{muted=!muted;preview.send('mute',{muted});stage()}},muted ? 'Sound on' : 'Sound off'),
    game.url && el('button',{class:'secondary',onclick:attempt(()=>maker.openLink('game',game.id))},'Open on Slop'),
    full && game.url && !changed && el('button',{class:'secondary',onclick:()=>screensDialog()},'Where it plays'),
    el('button',{class:'primary',disabled:!changed || game.state==='working',onclick:()=>state.username ? publishDialog() : connectDialog(publishDialog)},
      !game.url ? 'Publish' : changed ? 'Publish update' : 'Published')].filter(Boolean))
}

// "games" or "settings". Setting up comes before either.
let place='games',settingUp=false
// Starting Codex and Claude Code takes a moment when the app opens. Someone who has set the app up waits for the
// AI they use, but not for long. Anyone else sees the setup page at once, which says what has been found so far.
let opening=true
setTimeout(()=>{if(opening) {opening=false;show()}},12_000)
function stillOpening() {
  const {username,pick}=state,looking=who=>state[who].state==='checking'
  opening&&=Boolean(username) && (pick.lead ? looking(pick.lead) || !works(pick.lead) && looking(others[pick.lead]) : !set() && Object.keys(names).some(looking))
  return opening
}
function show() {
  if(!state)return
  if(stillOpening()) {
    document.body.classList.add('first')
    if(!main.querySelector('.opening'))main.replaceChildren(el('div',{class:'opening',role:'status'},slopMark(),el('p',{class:'muted'},'Getting Slop Maker ready…')))
    return
  }
  if(!set() && !current && place==='games' && !Object.keys(names).some(who=>state.username && state[who].state==='checking'))settingUp=true
  const setsUp=settingUp && !current && place==='games'
  document.body.classList.toggle('first',setsUp && !state.games.length)
  side()
  if(place==='settings' || setsUp || !game)page=null
  if(place==='settings' || setsUp) {
    // What a person was typing in or about to press stays under their hands.
    const {id,selectionStart:at}=document.activeElement ?? {},top=main.scrollTop
    main.replaceChildren(place==='settings' ? settingsPage() : setupPage())
    main.scrollTop=top
    if(id==='code' && $(id)) {$(id).focus();$(id).setSelectionRange(at,at)}
    writing=null
  }
  else if(game) {drawGame();writing=page.box}
  else {
    const shown=startPage()
    if(shown.parentNode!==main) {main.replaceChildren(shown);start.box.text.focus()}
    writing=start.box
  }
  stage()
}
async function open(id) {
  writing?.close()
  closePopup()
  place='games'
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
  dialog(el('h2',{},'Connect your Slop account'),el('p',{class:'muted'},'Your games are published under it.'),accountSteps(name=>{
    $('dialog').close()
    toast('Connected as @'+name)
    next?.()
  }),el('div',{class:'row'},closing()))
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
      page.box.write('Make it play well on a phone too: touch controls that only show on a touch screen, text that is easy to read on a small screen, and lighter effects. Keep it the same on a computer.')
      page.box.text.focus()
    }},'Ask for a phone version'),
    el('div',{class:'row'},el('button',{class:'primary',type:'submit'},'Save'),closing())))
}
function publishDialog() {
  const full=Boolean(game.recipe.full)
  dialog(form(async()=>{
    await maker.publish(game.id,full ? chosenScreens() : null)
    $('dialog').close()
    toast('It’s on Slop.')
  },el('h2',{},game.url ? 'Publish this update?' : 'Publish '+game.title+'?'),
    el('p',{class:'muted'},game.url ? 'It replaces the version on Slop and keeps its votes and comments.' : 'Everyone on Slop can play it, under @'+state.username+'. It appears in the feed right away.'),
    full && screens(game.screens || game.meant || 'desktop'),full && el('p',{class:'muted',id:'sending',role:'status'}),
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
    const about=now=>JSON.stringify([now.chatgpt,now.claude,now.username,now.phone,now.voice,now.pick]),before=state && about(state)
    for(const {id,state:now} of change.state.games) {
      const was=state?.games.find(item=>item.id===id)?.state
      if(was==='working' && now==='ready' && id!==current)fresh.add(id)
      if(now==='working')fresh.delete(id)
    }
    state=change.state
    // Typing an idea should not be interrupted by another game's progress.
    if(before!==about(state)) {
      show()
      // What is open over the page shows it too, such as models that have just been found.
      document.querySelector('.popup > *')?.redraw?.()
    } else side()
  }
  if(change.game?.id===current) {game=change.game;progress={};show()}
  if(change.progress?.id===current && current) {
    progress=change.progress
    tick()
  }
  if(change.context?.id===current && game) {game.context=change.context.held;page?.box.hold(game.context)}
  if(change.sending?.id===current && $('sending')) {
    const {there,all}=change.sending,mb=n=>(n/1048576).toFixed(1)
    $('sending').textContent=all ? 'Sent '+mb(there)+' of '+mb(all)+' MB' : 'Almost there…'
  }
  if(change.download!==undefined) {download=change.download;if($('download'))$('download').value=download}
  if(change.voice!==undefined) {voicePart=change.voice;for(const bar of document.querySelectorAll('.voice-part'))bar.value=voicePart}
})
maker.state().then(next=>{state=next;show()})
