import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'

const size={width:390,height:760}
// Taps for the pictures, as fractions of the screen.
const taps=[[.5,.5],[.3,.6],[.7,.6],[.5,.75],[.5,.4]]

// Plays games in a hidden window. One at a time, because each uses the
// graphics card. `BrowserWindow` is passed in so this file loads without Electron.
export function createTester({BrowserWindow,url,session}) {
  let queue=Promise.resolve()
  async function run(recipe,folder,signal) {
    const window=new BrowserWindow({...size,show:false,frame:false,
      webPreferences:{offscreen:true,sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,session}})
    const page=window.webContents,stop=()=>{if(!window.isDestroyed())window.destroy()}
    signal?.addEventListener('abort',stop,{once:true})
    // A game that never yields blocks the page, and its own timer with it.
    const within=async(work,ms,other)=>{
      let timer
      try {return await Promise.race([work,new Promise(resolve=>{timer=setTimeout(()=>resolve(other),ms)})])} finally {clearTimeout(timer)}
    }
    try {
      page.setAudioMuted(true)
      page.setFrameRate(30)
      await window.loadURL(url)
      const code=JSON.stringify(recipe)
      const stuck={score:0,report:'The game did not respond. A loop may never end.'}
      const result=await within(page.executeJavaScript('testGame('+code+',90000)'),95_000,stuck)
      if(result.score===0)return {...result,shots:[]}
      const shots=[]
      try {
        await mkdir(folder,{recursive:true})
        if(await within(page.executeJavaScript('openGame('+code+',15000)'),16_000,false)) {
          // Real mouse events don't reach a frame inside a hidden window, so
          // hand the game the events a finger would cause.
          const game=page.mainFrame.frames[0]
          const click=async([x,y])=>{
            for(const type of ['pointerdown','pointerup']) {
              await within(game.executeJavaScript(`dispatchEvent(new PointerEvent('${type}',{pointerId:1,isPrimary:true,button:0,bubbles:true,clientX:${x}*innerWidth,clientY:${y}*innerHeight})),0`),2000)
              await wait(60)
            }
          }
          const shoot=async name=>{
            const file=join(folder,Date.now()+'-'+name+'.jpg')
            const image=await within(page.capturePage(),5000,null)
            if(!image || image.isEmpty())return
            await writeFile(file,image.toJPEG(82))
            shots.push(file)
          }
          await click(taps[0])
          await wait(1200)
          await shoot('start')
          for(const tap of taps) {await click(tap);await wait(700)}
          await shoot('play')
        }
      } catch(error) {if(signal?.aborted)throw error}
      return {...result,shots}
    } finally {
      signal?.removeEventListener('abort',stop)
      stop()
    }
  }
  return (recipe,folder,signal)=>{
    const next=queue.catch(()=>{}).then(()=>{signal?.throwIfAborted();return run(recipe,folder,signal)})
    queue=next
    return next
  }
}
