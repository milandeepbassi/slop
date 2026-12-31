import {test as base,expect} from '@playwright/test'
import {createArcade} from '../server/index.mjs'

const test=base.extend({
  home:async({},use)=>{
    const app=createArcade({port:0,dataDir:':memory:'})
    const {port}=await app.listen()
    try{await use('http://127.0.0.1:'+port)}finally{await app.close()}
  }
})
test.use({viewport:{width:320,height:568},isMobile:true,hasTouch:true,screenshot:'off',trace:'off'})

const button=(scope,name)=>scope.getByRole('button',{name,exact:true})
const sheet=page=>page.locator('dialog.profile-sheet[open]')
const enter=async(page,code)=>{
  const dialog=sheet(page)
  await dialog.getByLabel('Username',{exact:true}).fill('@Moon_Pilot')
  const secret=dialog.getByLabel('Sign-in code',{exact:true})
  await expect(secret).toHaveAttribute('type','password')
  await secret.fill(code)
  await button(dialog,'Sign in').click()
}
const readCode=async page=>{
  const dialog=sheet(page)
  await expect(dialog).toHaveAccessibleName('Save your sign-in code')
  await expect(dialog.getByText('@moon_pilot')).toBeVisible()
  const code=(await dialog.locator('.profile-code').innerText()).replace(/[\s-]/g,'')
  expect(/^[A-Z0-9]{30}$/.test(code)).toBe(true)
  expect(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true)
  return code
}

test('save a username, sign in elsewhere, replace a lost code and log out',async({page,browser,home})=>{
  await page.goto(home+'/me')
  await button(page,'Claim username').click()
  const dialog=sheet(page)
  const name=dialog.getByLabel('Username',{exact:true})
  await button(dialog,'Close').focus()
  await page.keyboard.press('Shift+Tab')
  await expect(button(dialog,'Sign in')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button(dialog,'Close')).toBeFocused()
  await name.fill('___')
  await button(dialog,'Claim username').click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await name.fill('Moon_Pilot')
  await button(dialog,'Claim username').click()
  const first=await readCode(page)
  await page.keyboard.press('Escape')
  await button(dialog,'Back to my code').click()
  expect(await readCode(page)===first).toBe(true)
  await button(dialog,'I saved my code').click()
  await expect(page.locator('.profile-panel')).toContainText('@moon_pilot')
  await expect(page.locator('.profile-code')).toHaveCount(0)
  expect(await page.evaluate(value=>JSON.stringify([localStorage,sessionStorage,location.href,history.state])
    .replace(/[\s-]/g,'').includes(value),first)).toBe(false)
  await page.reload()
  await expect(page.locator('.profile-panel')).toContainText('@moon_pilot')

  const other=await browser.newPage()
  try{
    await other.goto(home+'/me')
    await button(other,'Sign in').click()
    await enter(other,first.toLowerCase())
    await expect(other.locator('.profile-panel')).toContainText('@moon_pilot')
    await expect(other.locator('.profile-code')).toHaveCount(0)

    await button(page,'Manage profile').click()
    await button(dialog,'Get a new code').click()
    await button(dialog,'Cancel').click()
    await button(dialog,'Get a new code').click()
    await button(dialog,'Get a new code').click()
    const replacement=await readCode(page)
    expect(first!==replacement).toBe(true)
    await button(dialog,'I saved my code').click()
    await other.reload()
    await button(other,'Sign in').click()
    await enter(other,first)
    await expect(sheet(other).getByRole('alert')).toBeVisible()
    await enter(other,replacement)
    await expect(other.locator('.profile-panel')).toContainText('@moon_pilot')
  }finally{await other.close()}

  await button(page,'Manage profile').click()
  await button(dialog,'Log out').click()
  await button(dialog,'Log out').click()
  await expect(button(page,'Claim username')).toBeVisible()
  await page.reload()
  await expect(button(page,'Sign in')).toBeVisible()
})

test('scanning the code that Slop Maker shows connects it, also for a new player',async({page,playwright,home})=>{
  const app=await playwright.request.newContext()
  const ask=async data=>(await app.post(home+'/api/generation',{headers:{origin:home},data})).json()
  try {
    const {code,secret}=await ask({link:true})
    await page.goto(home+'/#slop-maker='+code.replace('-',''))
    const dialog=sheet(page)
    await expect(dialog).toHaveAccessibleName('Connect Slop Maker')
    await button(dialog,'Claim username').click()
    await dialog.getByLabel('Username',{exact:true}).fill('Moon_Pilot')
    await button(dialog,'Claim username').click()
    await readCode(page)
    await button(dialog,'I saved my code').click()
    // Nothing is connected until the player says so.
    await expect(dialog.locator('.profile-code')).toHaveText(code)
    expect(await ask({connect:secret})).toEqual({waiting:true})
    expect(new URL(page.url()).hash).toBe('')
    expect(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true)
    await expect(button(dialog,'Connect this computer')).toBeInViewport({ratio:1})
    await button(dialog,'Connect this computer').click()
    await expect(dialog).toContainText('Your computer is connected.')
    expect((await ask({connect:secret})).username).toBe('moon_pilot')
    await button(dialog,'Done').click()
    await expect(dialog).toHaveCount(0)
    // The code can also be typed, as on a Home Screen where the camera opens another browser.
    const next=await ask({link:true})
    await page.goto(home+'/me')
    await button(page,'Manage profile').click()
    await button(dialog,'Connect Slop Maker').click()
    await dialog.getByLabel('Code on your computer').fill('AAAA-2222')
    await button(dialog,'Connect this computer').click()
    await expect(dialog).toContainText('That code is wrong or has expired.')
    await dialog.getByLabel('Code on your computer').fill(next.code.toLowerCase())
    await button(dialog,'Connect this computer').click()
    await expect(dialog).toContainText('Your computer is connected.')
    expect((await ask({connect:next.secret})).username).toBe('moon_pilot')
  } finally {await app.dispose()}
})
