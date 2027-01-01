// Setting up, the first time and later in Settings: the Slop account, the AIs
// that build the games, the phone and dictation. The steps open in place, as
// on T3 Code's welcome page.
'use strict'
// How much of the plan is used, for each stretch of time it counts.
const limits=({limits})=>limits.map(({minutes,used,resets})=>el('div',{class:'limit',title:resets ? 'Resets '+clock(resets) : ''},
  el('span',{},minutes<1440 ? Math.round(minutes/60)+'-hour limit' : minutes===10_080 ? 'Weekly limit' : Math.round(minutes/1440)+'-day limit'),
  el('meter',{min:0,max:100,high:80,value:used,'aria-label':'Used'}),el('span',{},used+'%')))

// Which rows are open. What a person types in one stays when the page is drawn again.
const opened=new Set()
const set=()=>Boolean(state.username) && ['chatgpt','claude'].some(works)

const step=(number,all,title,...content)=>el('div',{class:'step'},el('span',{class:'muted small'},'Step '+number+' of '+all),el('strong',{},title),...content)
function row({key,picture,title,about,done,wait,name,body}) {
  const isOpen=opened.has(key) && Boolean(body)
  const toggle=()=>{if(isOpen)opened.delete(key);else opened.add(key);show()}
  return el('div',{class:'set-row'+(isOpen ? ' open' : ''),id:'set-'+key},el('div',{class:'set-head'},el('span',{class:'set-mark'},picture),el('div',{},el('strong',{},title),el('span',{class:'muted small'},about)),
    wait && el('i',{class:'dot working'}),done && el('span',{class:'ready'},icon(icons.check),done),name && el('button',{class:isOpen ? 'link' : 'secondary',type:'button','aria-expanded':String(isOpen),onclick:toggle},isOpen ? 'Close' : name)),
    isOpen && el('div',{class:'set-body'},body()))
}

// The app shows a code, and someone signed in to Slop allows it there, on a phone or in this computer's browser.
const joining={link:null,problem:'',at:0,codes:0,busy:false}
async function newCode(asked) {
  if(joining.busy)return
  Object.assign(joining,{busy:true,problem:'',codes:asked ? 1 : joining.codes+1})
  drawCodes()
  try {Object.assign(joining,{link:await maker.link(),at:Date.now()})} catch(error) {Object.assign(joining,{link:null,problem:error.message})}
  joining.busy=false
  drawCodes()
}
const drawCodes=()=>{for(const node of document.querySelectorAll('.join'))node.redraw()}
// While a code is on screen, looks whether it has been allowed. One works for 10 minutes. After three, a person has to ask.
setInterval(async()=>{
  if(!joining.link || joining.busy || !document.querySelector('.join'))return
  const spent=()=>{joining.link=null;if(joining.codes<3)newCode();else {joining.problem='That code has expired.';drawCodes()}}
  if(Date.now()-joining.at>9.5*60_000)return spent()
  joining.busy=true
  let over=false
  try {
    const name=await maker.linked()
    if(name) {
      Object.assign(joining,{link:null,codes:0})
      for(const node of document.querySelectorAll('.join'))node.done?.(name)
    }
  } catch(error) {over=error.code==='BAD_LINK'} finally {joining.busy=false}
  // Anything else, such as no connection, may pass.
  if(over)spent()
},3000)
function accountSteps(done) {
  const node=el('div',{class:'join'})
  node.done=done
  node.redraw=()=>{
    const {link,problem}=joining
    const picture=el('div',{class:'qr'})
    if(link) {
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path')
      svg.setAttribute('viewBox',`-4 -4 ${link.size+8} ${link.size+8}`)
      svg.setAttribute('role','img')
      svg.setAttribute('aria-label','QR code that opens Slop')
      svg.setAttribute('shape-rendering','crispEdges')
      path.setAttribute('d',link.path)
      svg.append(path)
      picture.append(svg)
    } else picture.append(problem ? el('button',{class:'secondary',type:'button',onclick:()=>newCode(true)},'Get a new code') : el('i',{class:'dot working'}))
    node.replaceChildren(picture,el('div',{class:'step'},el('strong',{},'Scan this with your phone'),
      el('p',{class:'muted small'},'Point your phone’s camera at it. Slop opens and asks you to connect this computer. Choose a username there if you don’t have one yet.'),
      problem ? el('p',{class:'error',role:'alert'},problem) : el('code',{class:'code'},link?.code ?? '····-····'),
      el('button',{class:'link small',type:'button',disabled:!link,onclick:attempt(()=>maker.openLink('site'))},'Or use this computer’s browser')))
  }
  node.redraw()
  if(!joining.link && !joining.problem)newCode()
  return node
}
const slopMark=()=>el('img',{src:'/ui/mark.svg',alt:''})
function accountRow(settings) {
  const {username}=state
  return row({key:'slop',picture:slopMark(),title:'Slop',about:username ? '@'+username+'. Your games are published here.' : 'Where your games are published, under your name.',done:username && !settings && 'Ready',
    name:!username ? 'Connect' : settings && 'Disconnect',body:username ? ()=>[el('p',{class:'muted small'},'You can’t publish, or start games from your phone, until you connect again. Your games stay on this computer.'),
      el('div',{class:'row'},el('button',{class:'secondary',type:'button',onclick:attempt(async()=>{opened.delete('slop');await maker.disconnect()})},'Disconnect @'+username))] : ()=>accountSteps(()=>{opened.delete('slop');show()})})
}

const plans=who=>{const {plan}=state[who];return plan ? names[who]+' '+plan[0].toUpperCase()+plan.slice(1)+' plan' : names[who]}
const programs={chatgpt:'Codex',claude:'Claude Code'}
function aiRow(who,settings) {
  const {state:now,problem}=state[who],ready=now==='ready'
  const again=el('button',{class:'link',type:'button',onclick:attempt(()=>maker.check(who))},'Check again')
  const signIn=(name,how,kind='primary')=>el('button',{class:kind,type:'button',onclick:attempt(()=>maker.signIn(who,how))},name)
  const why=problem && el('p',{class:'error'},problem)
  const get=who==='claude' ? step(1,2,'Install Claude Code',el('p',{class:'muted small'},'It is Anthropic’s own app, and it runs your games’ work on your account. Install it from Anthropic, then come back here.'),why,
      el('div',{class:'row'},el('button',{class:'primary',type:'button',onclick:attempt(()=>maker.openLink('claude'))},'Get Claude Code'),again))
    : step(1,2,now==='downloading' ? 'Downloading Codex' : 'Get Codex',el('p',{class:'muted small'},now==='downloading' ? 'This takes a few minutes. You only need to do it once.' : 'It is OpenAI’s own app, and it runs your games’ work on your ChatGPT plan. Slop Maker downloads it from OpenAI, about 200 MB.'),why,
      now==='downloading' ? el('progress',{id:'download',max:1,value:download}) : el('div',{class:'row'},el('button',{class:'primary',type:'button',onclick:attempt(()=>maker.getCodex())},'Download Codex'),again))
  const enter=step(2,2,'Sign in to '+names[who],el('p',{class:'muted small'},who==='claude' ? 'Your browser opens Anthropic’s own page. Slop Maker never sees your sign-in.' : 'Your browser opens OpenAI’s own page. Slop Maker never sees your password.'),why,
    el('div',{class:'row'},...who==='claude' ? [signIn('Claude subscription','claudeai'),signIn('Anthropic Console','console','secondary'),signIn('Single sign-on','sso','link')] : [signIn('Sign in to ChatGPT','chatgpt')],again))
  const body={missing:()=>get,downloading:()=>get,'signed-out':()=>enter,failed:()=>[why,el('p',{class:'muted small'},'Updating '+programs[who]+' often fixes this.'),el('div',{class:'row'},again)],
    ready:settings && (()=>[el('div',{class:'plan-use'},limits(state[who]).length ? limits(state[who]) : el('p',{class:'muted small'},'How much of your plan is used shows here after the first piece of work.')),el('div',{class:'row'},signIn('Use another account',who==='claude' ? 'claudeai' : 'chatgpt','secondary'),again)])}[now]
  return row({key:who,picture:mark(who),title:names[who],about:{ready:plans(who)+' is connected.',checking:'Looking for '+programs[who]+'…',downloading:'Getting Codex…',missing:who==='claude' ? 'Use your Claude plan.' : 'Use your ChatGPT plan.','signed-out':programs[who]+' is on this computer. Sign in to use your plan.',failed:programs[who]+' is on this computer, but it isn’t working.'}[now],
    wait:now==='checking',done:ready && 'Ready',name:body && {ready:'Details',missing:'Set up',downloading:'Show','signed-out':'Sign in',failed:'Look'}[now],body})
}

const phoneWords=()=>state.username ? 'Open Slop on your phone as @'+state.username+' to start games, read their chats and ask for changes, under You, then My games. This computer does the work, on your plan, while Slop Maker is open. Anyone signed in to that account can do this.'
  : 'You can also start games, read their chats and ask for changes from your phone. This computer does the work, on your plan. Anyone signed in to your Slop account can do this.'
const group=(title,about,...rows)=>el('section',{class:'set-group'},el('h2',{},title),about && el('p',{class:'muted small'},about),el('div',{class:'set-rows'},rows))
const plainRow=(picture,title,about,act)=>el('div',{class:'set-row'},el('div',{class:'set-head'},el('span',{class:'set-mark'},picture),el('div',{},el('strong',{},title),el('span',{class:'muted small'},about)),act))

function setupPage() {
  const ready=set()
  // One thing at a time: the first that is missing opens by itself.
  if(!setupPage.began) {
    setupPage.began=true
    opened.clear()
    if(!state.username)opened.add('slop')
  }
  return el('div',{class:'setup'},el('header',{},el('h1',{},'Set up Slop Maker'),el('p',{class:'muted'},'Connect your Slop account and an AI, and you can build games.')),
    group('Your account',null,accountRow()),
    group('Who builds your games','Your own plan does the work. Connect one, or both to use them together.',aiRow('chatgpt'),aiRow('claude')),
    el('p',{class:'phone-line muted small'},icon(icons.phone),el('span',{},phoneWords()+' You can turn it off in Settings.')),
    el('footer',{},el('button',{class:'primary',type:'button',disabled:!ready,onclick:()=>{settingUp=false;opened.clear();show()}},'Start making games')))
}

// What the last look for an update came to. Forgotten when the page is left.
let checked=''
async function checkUpdate() {
  checked='Checking…'
  show()
  try {checked=await maker.checkUpdate() ? '' : 'You have the newest version.'} catch(error) {checked=error.message}
  show()
}
function settings(who) {
  if(checked!=='Checking…')checked=''

  opened.clear()
  if(who)opened.add(who)
  writing?.close()
  closePopup()
  place='settings'
  show()
  if(who)$('set-'+who)?.scrollIntoView({block:'center'})
}
function settingsPage() {
  const {phone,username,voice,version,update}=state
  const flip=el('button',{class:'switch',type:'button',role:'switch','aria-checked':String(Boolean(username && phone)),'aria-label':'Use Slop Maker from your phone',disabled:!username,onclick:attempt(()=>maker.phone(!phone))},el('i'))
  return el('div',{class:'setup'},el('header',{},el('h1',{},'Settings')),
    group('Your account',null,accountRow(true),plainRow(icon(icons.phone),'Your phone',phoneWords(),flip)),
    group('Who builds your games','You choose the model in the message box.',aiRow('chatgpt',true),aiRow('claude',true)),
    group('This app',null,plainRow(icon(icons.mic),'Dictation',voice==='ready' ? 'Speech is turned into text on this computer.' : voice==='apple' ? 'Speak instead of typing. Your Mac turns it into text itself.' : 'Speak English instead of typing. Your voice stays on this computer.',
      voice==='ready' ? el('span',{class:'ready'},icon(icons.check),'Ready') : voice==='downloading' ? el('progress',{class:'voice-part',max:1,...voicePart && {value:voicePart}}) : el('button',{class:'secondary',type:'button',onclick:()=>{maker.getVoice().catch(error=>toast(error.message))}},voice==='apple' ? 'Set up' : 'Download (731 MB)')),
    plainRow(slopMark(),'Slop Maker '+version,update ? 'Version '+update+' is ready.' : el('span',{role:'status'},checked || 'It keeps itself up to date.'),
      update ? el('button',{class:'secondary',type:'button',onclick:attempt(()=>maker.update())},'Restart to update') : el('button',{class:'secondary',type:'button',disabled:checked==='Checking…',onclick:checkUpdate},'Check for updates'))))
}
