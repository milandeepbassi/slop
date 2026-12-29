import {appendFileSync,readFileSync} from 'node:fs'
import {approvedMerge} from './release-policy.mjs'
const {GITHUB_SHA:sha,GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_OWNER:owner,
  GITHUB_EVENT_NAME:event,GITHUB_ACTOR:actor,GITHUB_EVENT_PATH,GITHUB_OUTPUT}=process.env
const run=JSON.parse(readFileSync(GITHUB_EVENT_PATH)).workflow_run
const get=async path=>{
  const result=await fetch('https://api.github.com/repos/'+repo+'/'+path,{redirect:'error',
    headers:{authorization:'Bearer '+process.env.GH_TOKEN,accept:'application/vnd.github+json'}})
  if(!result.ok)throw Error('Could not verify release eligibility ('+result.status+')')
  return result.json()
}
async function everyPage(path){
  const all=[]
  for(let page=1;page<=50;page++){
    const rows=await get(path+'?per_page=100&page='+page)
    all.push(...rows)
    if(rows.length<100)return all
  }
  throw Error('Review list truncated')
}
async function eligible(){
  if((await get('commits/main')).sha!==sha)return false
  if(event==='workflow_dispatch' && actor===owner){
    const {workflow_runs}=await get('actions/workflows/checks.yml/runs?branch=main&event=push&head_sha='+sha+'&per_page=10')
    return workflow_runs.some(r=>r.head_sha===sha && r.conclusion==='success')
  }
  if(event!=='workflow_run' || run?.event!=='push' || run.head_sha!==sha ||
    run.head_branch!=='main' || run.conclusion!=='success' || run.head_repository?.full_name!==repo)return false
  const pulls=await everyPage('commits/'+sha+'/pulls')
  for(const candidate of pulls){
    if(candidate.merge_commit_sha!==sha)continue
    const pr=await get('pulls/'+Number(candidate.number))
    const reviews=await everyPage('pulls/'+Number(candidate.number)+'/reviews')
    if(approvedMerge({owner,repo,sha,pr,reviews}))return true
  }
  return false
}
const approved=await eligible()
appendFileSync(GITHUB_OUTPUT,'approved='+approved+'\n')
console.log(approved?'Release approved for the current main commit.':'No approved merge at the current main commit.')
if(event==='workflow_dispatch'&&!approved)process.exitCode=1
