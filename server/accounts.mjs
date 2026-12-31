import {profileStore} from './profiles.mjs'
import {linkStore} from './links.mjs'
import {orderStore} from './orders.mjs'
import {chatStore} from './chats.mjs'
import {ApiError,invalid,isGameId,isGeneratedId,text} from './validation.mjs'

const profilePath=/^\/api\/profile(?:\/(claim|login|logout|rotate))?$/
export const accountHourly={claim:8,login:40,rotate:12,logout:60,prompt:40,draft:90,crash:20,computer:900,chat:6000}
const who=p=>p?{username:p.username}:null

// A profile session is independent of the anonymous visitor cookie. In
// particular, presenting a guest cookie never proves a creator's identity.
export function accountSession(db,headers,secure) {
  const profiles=profileStore(db),links=linkStore(db)
  const cookie=headers||''
  let active
  const current=()=>active??=profiles.current(cookie)
  const requireProfile=async()=>{
    const profile=await current()
    if(!profile)throw new ApiError(401,'PROFILE_REQUIRED','Claim a username or sign in first.')
    return profile
  }
  async function route(method,path,body,limit,setCookie) {
    const match=profilePath.exec(path)
    if(!match)return null
    const action=match[1]
    if(!action && method==='GET')return [{profile:who(await current())},200]
    if(!action||method!=='POST')throw new ApiError(405,'METHOD_NOT_ALLOWED','Method not allowed.')
    await limit(action)
    const json=await body()
    const allowed=action==='claim'?['username']:action==='login'?['username','code']:[]
    if(Object.keys(json).some(key=>!allowed.includes(key)))throw invalid('Unexpected profile field.')
    const result=action==='claim'? await profiles.claim(json.username,cookie,secure)
      :action==='login'? await profiles.login(json.username,json.code,cookie,secure)
      :action==='rotate'? await profiles.rotate(cookie,secure)
      :await profiles.logout(cookie,secure)
    setCookie(result.cookie)
    return [{profile:who(result.profile),...(result.code?{code:result.code}:{})},action==='claim'?201:200]
  }
  // Slop Maker asks for a code, a player allows it, and the app gets a session.
  const allow=async code=>links.allow(code,await requireProfile())
  async function connect(secret) {
    const key=await links.take(secret)
    return key===null ? {waiting:true} : profiles.open(key)
  }
  return {route,current,requireProfile,link:links.create,allow,connect,orders:orderStore(db),chats:chatStore(db)}
}

export async function requestGame(context,studio,store,body,consume,browser) {
  const input=await body()
  // Anyone who hits a crash can report it. This never asks the AI for anything.
  if(Object.hasOwn(input,'crash')) {
    if(Object.keys(input).some(key=>!['crash','error','version'].includes(key)) || !isGeneratedId(input.crash) ||
       (input.version!==undefined && !isGeneratedId(input.version)))throw invalid('Choose one game to report.')
    const error=text(input.error,'Error',300)
    await consume('crash')
    await studio.crashed(input.crash,error,input.version)
    return {ok:true}
  }
  if(Object.hasOwn(input,'link')) {
    if(Object.keys(input).length>1 || input.link!==true)throw invalid('Unexpected field.')
    await consume('login')
    return context.link()
  }
  // The app asks this every few seconds while it shows the code.
  if(Object.hasOwn(input,'connect')) {
    if(Object.keys(input).length>1)throw invalid('Send only the secret.')
    await consume('computer')
    return context.connect(input.connect)
  }
  const profile=await context.requireProfile()
  if(Object.hasOwn(input,'allow')) {
    if(Object.keys(input).length>1)throw invalid('Send only the code.')
    await consume('login')
    return context.allow(input.allow)
  }
  // Games started on a phone and made by Slop Maker at home.
  const [step,...others]=Object.keys(input)
  if(['orders','order','computer'].includes(step)) {
    if(others.length || (step==='orders' && input.orders!==true))throw invalid('Unexpected field.')
    await consume('computer')
    const {orders,chats}=context,name=profile.username
    if(step==='order')return orders.order(name,input.order)
    if(step==='orders')return {...await orders.look(name),chats:await chats.list(name)}
    if(input.computer?.off===true)await chats.forget(name,input.computer.id ?? '')
    return orders.report(name,input.computer)
  }
  // The app's conversations, read and answered on a phone.
  if(['chat','desk'].includes(step)) {
    if(others.length)throw invalid('Unexpected field.')
    await consume('chat')
    return context.chats[step](profile.username,input[step])
  }
  // Slop Maker sends the code in parts, because hosts limit a request's size.
  if(Object.hasOwn(input,'made')) {
    await consume('draft')
    const {made,...rest}=input
    if(!isGeneratedId(made))throw invalid('Send one game.')
    if(Object.hasOwn(rest,'part')) {
      await studio.receivePart(made,rest,profile)
      return {ok:true}
    }
    // A full game's files go to their own host, with a ticket from here.
    if(Object.hasOwn(rest,'files')) {
      if(Object.keys(rest).length>1 || rest.files!==true)throw invalid('Send one game.')
      return studio.fullTicket(made,profile)
    }
    const {full,replaces,...other}=rest
    if(full!==undefined && (!full || typeof full!=='object' || Object.keys(other).length))throw invalid('Send one game.')
    const id=full ? await studio.publishFull(made,full,replaces,profile) : await studio.publishMade(made,rest,profile)
    return {id,game:await store.getGame(id,browser())}
  }
  if(Object.hasOwn(input,'screens')) {
    const {screens,to,...rest}=input
    if(Object.keys(rest).length || !isGeneratedId(screens))throw invalid('Choose one game.')
    await consume('draft')
    const id=await studio.changeScreens(screens,to,profile)
    return {id,game:await store.getGame(id,browser())}
  }
  // A new game waits as a draft while its maker's browser tests it.
  if(Object.hasOwn(input,'drop')) {
    if(Object.keys(input).length>1 || !isGeneratedId(input.drop))throw invalid('Choose one draft.')
    await consume('draft')
    await studio.dropDraft(input.drop,profile)
    return {ok:true}
  }
  if(Object.hasOwn(input,'publish') || Object.hasOwn(input,'draft')) {
    const {publish,draft,report,prompt,style}=input,id=publish ?? draft
    if(Object.keys(input).some(key=>!(publish===undefined ? ['draft','report','prompt','style'] : ['publish']).includes(key)) || !isGeneratedId(id))
      throw invalid('Choose one draft.')
    await consume('draft')
    const out=async id=>({id,game:await store.getGame(id,browser()),budget:await studio.status()})
    if(publish!==undefined)return out(await studio.publishDraft(id,profile))
    const next=report===undefined ? await studio.draftFor(id,profile) : await studio.review(id,text(report,'Report',900),prompt,profile,style)
    if(next.published)return out(next.published)
    return {draft:next,budget:await studio.status()}
  }
  // Besides a new idea, a creator can improve or undo and anyone can remix.
  const {prompt,test,style,...target}=input
  const [[action,game]=[],...extra]=Object.entries(target)
  if(extra.length || (action && (!['improve','remix','undo'].includes(action) || !(action==='remix' ? isGameId : isGeneratedId)(game))))throw invalid('Choose one game to change.')
  if(action==='undo' ? prompt!==undefined : typeof prompt!=='string')throw invalid('Describe one game idea.')
  if(test!==undefined && (!isGeneratedId(test) || ['improve','undo'].includes(action)))throw invalid('Only new games are tested.')
  if(style!==undefined && ['improve','undo'].includes(action))throw invalid('Only new games and remixes take a picture.')
  await consume('prompt')
  const id=action==='undo' ? await studio.undo(game,profile)
    : await studio.prompt(prompt,profile,action && {kind:action,id:game},test,style)
  if(id.published)return {id:id.published,game:await store.getGame(id.published,browser()),budget:await studio.status()}
  if(test)return {draft:id,budget:await studio.status()}
  return {id,game:await store.getGame(id,browser()),budget:await studio.status()}
}
