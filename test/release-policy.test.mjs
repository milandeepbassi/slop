import assert from 'node:assert/strict'
import test from 'node:test'
import {approvedMerge} from '../.github/release-policy.mjs'

test('a current approval and an owner merge are required for contributor releases',()=>{
  const owner='owner',repo='owner/arcade',sha='merged'
  const pr={merge_commit_sha:sha,base:{ref:'main',repo:{full_name:repo}},head:{sha:'head',repo:{full_name:'someone/arcade'}},
    user:{login:'someone'},merged_by:{login:owner},merged_at:'2026-12-20'}
  const approved={user:{login:owner},state:'APPROVED',commit_id:'head'}
  const allowed=(reviews,patch={})=>approvedMerge({owner,repo,sha,reviews,pr:{...pr,...patch}})
  assert.equal(allowed([approved]),true)
  assert.equal(allowed([approved,{...approved,state:'COMMENTED'}]),true)
  for(const reviews of [[],[{...approved,commit_id:'old'}],[{...approved,user:{login:'someone'}}],
      [approved,{...approved,state:'CHANGES_REQUESTED'}],[approved,{...approved,state:'DISMISSED'}]])
    assert.equal(allowed(reviews),false)
  for(const patch of [{merged_by:{login:'someone'}},{base:{ref:'next',repo:{full_name:repo}}},
    {merge_commit_sha:'old'},{merged_at:null},{base:{ref:'main',repo:{full_name:'someone/arcade'}}}])
    assert.equal(allowed([approved],patch),false)
  assert.equal(allowed([],{user:{login:owner}}),false)
  assert.equal(allowed([],{user:{login:owner},head:{sha:'head',repo:{full_name:repo}}}),true)
})
