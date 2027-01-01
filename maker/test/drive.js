// Presses the app's buttons as a person would. It runs in the app's own page,
// in a build with the "drive" feature. `plan` comes from app.mjs.
;(async()=>{
  const steps=[]
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  async function until(what,find,seconds=15) {
    const end=Date.now()+seconds*1000
    for(;;) {
      let found=null
      try {found=find()} catch {}
      if(found) {steps.push(what);return found}
      if(Date.now()>end)throw Error('Gave up waiting for: '+what)
      await wait(100)
    }
  }
  const button=(name,scope=document)=>[...scope.querySelectorAll('button')].find(b=>(b.textContent===name || b.getAttribute('aria-label')===name) && !b.disabled)
  const press=async(name,scope)=>(await until('the button '+name,()=>button(name,scope?.()))).click()
  const box=()=>$('dialog').open ? $('dialog') : {querySelectorAll:()=>[]}
  const type=(field,text)=>{field.value=text;field.dispatchEvent(new Event('input'))}
  const says=(text,seconds)=>until('“'+text+'”',()=>document.body.innerText.includes(text),seconds)
  const publish=async button=>{
    await press(button)
    await until('the publish question',()=>box().querySelector?.('h2').textContent.startsWith('Publish'))
    await press('Publish',box)
    await until('Published',()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Published'))
  }
  const heard=[]
  const popup=()=>document.querySelector('.model-popup') ?? {querySelectorAll:()=>[]}
  // Picks a model as in the message box: the AI, then the name.
  const pickModel=async(who,name)=>{
    await press('Model')
    await press(who,popup)
    ;(await until(name,()=>[...popup().querySelectorAll('.models [role=option]')].find(b=>b.textContent.startsWith(name)))).click()
    await until('the choice of '+name,()=>button('Model').textContent.includes(name))
  }
  addEventListener('message',({data})=>{if(typeof data?.type==='string')heard.push(data.type)})
  let error=null
  try {
    if(plan.full) {
      type(await until('the idea',()=>$('idea')),'A golden knot in a quiet room')
      await press('Shape: Auto')
      ;(await until('the shapes',()=>[...document.querySelectorAll('.shapes button')].find(b=>b.textContent.startsWith('Portrait')))).click()
      await until('the choice of portrait',()=>button('Shape: Portrait'))
      await pickModel(...plan.model)
      await press('Send')
      await says('I’ll build this for computers')
      await until('a picture of a test',()=>document.querySelector('.shots img')?.naturalWidth>100,120)
      await says('Your game is ready to play.',420)
      for(const text of ['Tried it out: no problems',...plan.expect])if(!game.log.some(line=>line.text.startsWith(text)))throw Error('Never happened: '+text+'\n'+game.log.map(line=>line.text).join('\n'))
      await until('the game itself',()=>document.querySelector('.phone iframe') && heard.includes('slop:ready'))
      await press('View horizontal')
      await until('the game in a wide frame',()=>{const {width,height}=document.querySelector('.screen iframe').getBoundingClientRect();return width>height})
      await wait(plan.pause)
      await press('View portrait')
      await until('the game upright',()=>document.querySelector('.phone iframe'))
      await press('Fill the window')
      await wait(plan.pause)
      await press('Smaller')
      await publish('Publish')
      await press('Where it plays')
      ;(await until('the choice of both',()=>box().querySelector('input[value=both]'))).click()
      await press('Save',box)
      await until('the change',()=>game.screens==='both')
      steps.push('versions '+game.versions.length)
    } else if(plan.phone) {
      await says('@space_fox')
      const made=await until('the game from the phone',()=>state.games.length>1 && state.games[0],60)
      await open(made.id)
      await says('started on your phone')
      await until('it on Slop',()=>game.url,420)
      await wait(plan.pause)
      await press('New game')
      await press('Or go on with a game from Slop')
      await press(plan.bring,box)
      type(await until('the wish',()=>$('wish')),'Give it a gold table')
      await press('Send')
      await until('a finished change',()=>game.log.some(line=>line.text==='The table is gold now.') && button('Publish update'),240)
      await publish('Publish update')
    } else if(plan.first) {
      // Nothing can be made before there is an account.
      await says('Set up Slop Maker',30)
      await says('ChatGPT Plus plan is connected.',30)
      await until('the QR code',()=>document.querySelector('.qr path'))
      if($('idea') || button('Start making games'))throw Error('It can be used without an account')
      await wait(plan.pause)
      // app.mjs sees which page this opens, and allows the code there.
      await press('Or use this computer’s browser')
      await says('@space_fox',30)
      await wait(plan.pause)
      await press('Start making games')
      if(plan.microphone && !navigator.mediaDevices?.getUserMedia)throw Error('The app can’t reach a microphone')
      type(await until('the idea',()=>$('idea')),'A tarot reader in a candle-lit tent')
      await pickModel('ChatGPT','GPT-Small')
      await press('Medium',popup)
      await says('1-hour limit')
      await wait(plan.pause)
      await press('Model')
      writing.add([new File(['The cards are called Fox, Moon and Lamp.'],'names.txt',{type:'text/plain'})])
      await says('names.txt')
      await press('Send')
      await says('This suits one hand')
      type(await until('the wish',()=>$('wish')),'Give it a gold table')
      await press('Send')
      // It waits its turn, and can be taken back until then.
      await says('Up next')
      await press('Remove')
      await until('an empty queue',()=>!document.querySelector('.queued'))
      type($('wish'),'Give it a gold table')
      await press('Send')
      await until('how full the context is',()=>[...document.querySelectorAll('.context')].some(c=>!c.hidden && c.textContent==='12%'))
      await says('Your game is ready to play.',420)
      await says('The table is gold now.')
      await until('the folded work',()=>document.querySelectorAll('summary').length>1)
      for(const work of document.querySelectorAll('summary'))work.click()
      await says('Wrote it, with a mistake in the code')
      await says('Looking at the table')
      await until('the game itself',()=>document.querySelector('.phone iframe') && heard.includes('slop:ready'))
      await wait(plan.pause)
      await publish('Publish')
    } else {
      // Everything is still there after a restart, and an update replaces the game.
      await says('@space_fox')
      ;(await until('Settings',()=>document.querySelector('.to-settings'))).click()
      for(const on of [false,true]) {
        await press('Use Slop Maker from your phone')
        await until('the phone '+on,()=>state.phone===on)
      }
      // Only a release updates itself. test/update.sh tries that.
      await press('Check for updates')
      await says('This is a test version')
      await wait(plan.pause)
      ;(await until('the game in the list',()=>document.querySelector('#games button'))).click()
      type(await until('the wish',()=>$('wish')),'Something small')
      await press('Send')
      await until('a finished change',()=>button('Publish update'),240)
      await publish('Publish update')
    }
  } catch(why) {error=why.message+'\n'+document.body.innerText.slice(-1500)}
  await fetch('/do/driven',{method:'POST',headers:{'x-maker':document.querySelector('meta[name=token]').content},body:JSON.stringify({error,steps})})
})()
