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

test('a signed-in player gets a code that connects Slop Maker',async({page,playwright,home})=>{
  await page.goto(home+'/me')
  await button(page,'Claim username').click()
  const dialog=sheet(page)
  await dialog.getByLabel('Username',{exact:true}).fill('Moon_Pilot')
  await button(dialog,'Claim username').click()
  await readCode(page)
  await button(dialog,'I saved my code').click()
  await button(page,'Manage profile').click()
  await button(dialog,'Connect Slop Maker').click()
  await expect(dialog).toHaveAccessibleName('Connect Slop Maker')
  const code=await dialog.locator('.profile-code').innerText()
  expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  expect(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true)
  await expect(button(dialog,'Done')).toBeInViewport({ratio:1})
  const app=await playwright.request.newContext()
  try {
    const answer=await app.post(home+'/api/generation',{headers:{origin:home},data:{connect:code}})
    expect((await answer.json()).username).toBe('moon_pilot')
  } finally {await app.dispose()}
  await button(dialog,'Done').click()
  await expect(dialog).toHaveCount(0)
})

test('Slop Maker’s link leads a new player to the code it asks for',async({page,home})=>{
  await page.goto(home+'/#slop-maker')
  const dialog=sheet(page)
  await dialog.getByLabel('Username',{exact:true}).fill('Moon_Pilot')
  await button(dialog,'Claim username').click()
  await readCode(page)
  await button(dialog,'I saved my code').click()
  await expect(dialog).toHaveAccessibleName('Connect Slop Maker')
  await expect(dialog.locator('.profile-code')).toHaveText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  await button(dialog,'Done').click()
  await expect(dialog).toHaveCount(0)
  // Someone who is signed in gets it at once.
  await page.evaluate(()=>{location.hash='slop-maker'})
  await expect(dialog.locator('.profile-code')).toHaveText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  expect(new URL(page.url()).hash).toBe('')
})
