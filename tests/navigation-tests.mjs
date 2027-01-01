import test from 'node:test'
import assert from 'node:assert/strict'
import {navigation,menus} from '../src/navigation.ts'

test('eight experiences across three groups, exports separate',()=>{
  const all=[...menus.Watch,...menus.Explore,...menus.Experiment]
  assert.equal(new Set(all).size,8)
  for(const key of all){
    const {section,parent}=navigation(key,false,true)
    assert.equal(key,parent)
    assert.ok(menus[section].includes(key))
  }
  assert.deepEqual(menus.Share,['film'])
  assert.deepEqual(navigation('film',false,true),{parent:'film',section:'Share',title:'Cinematic',tabs:[]})
  assert.equal(navigation('constructor',true,true),undefined)
})
test('only show supported tools while retaining old URL keys',()=>{
  assert.equal(navigation('ride',false,true).parent,'stories')
  assert.equal(navigation('heartbeat',false,true).parent,'wake')
  assert.ok(!navigation('rivers',false,false).tabs.some(([id])=>id==='destinations'))
  assert.ok(!navigation('stories',false,true).tabs.some(([id])=>id==='last'))
  assert.ok(navigation('stories',true,true).tabs.some(([id])=>id==='last'))
  for(const key of ['postcard','pulse','compare','reach','dna'])assert.ok(navigation(key,false,true))
})
