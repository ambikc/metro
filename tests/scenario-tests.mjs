import test from 'node:test'
import assert from 'node:assert/strict'
import {experiment} from '../src/scenario.ts'

const day={names:['A','B','C','D','E'],lines:[{ids:[0,1,2]},{ids:[0,3,4,2]}],
  trips:[[8,0,2,100],[8,2,0,27],[10,1,2,55],[10,2,2,1]]}

test('closures and new connections reconcile counts and retain concrete examples',()=>{
  const {compare}=experiment(day)
  assert.deepEqual(compare({closed:1}),{lost:55,changed:127,same:0,steps:127,
    delta:[0,-182,-55,127,127],example:{before:[0,1,2],after:[0,3,4,2],count:100}})
  assert.deepEqual(compare({link:[0,2]}),{lost:0,changed:127,same:55,steps:-127,
    delta:[0,-127,0,0,0],example:{before:[0,1,2],after:[0,2],count:100}})
  assert.equal(compare({link:[1,2]}).same,182)
  assert.deepEqual(compare({closed:2}).example.after,[])
})

test('suspensions preserve service on shared segments and count packed demand',()=>{
  const packed=new Uint32Array([8<<20|2,100,8<<20|2<<10,27,10<<20|1<<10|2,55])
  const {compare}=experiment({...day,packed,lines:[...day.lines,{ids:[2,1]}]})
  const result=compare({suspended:0})
  assert.equal(result.same,55)
  assert.equal(result.lost,0)
  assert.equal(result.changed,127)
  assert.deepEqual(result.delta,[0,-127,0,127,127])
})

test('a proposed line adds every consecutive link in both directions',()=>{
  const model=experiment(day)
  const line=model.compare({link:[2,0,1,4]})
  assert.equal(line.changed,127)
  assert.equal(line.steps,-127)
  assert.equal(line.lost,0)
  assert.deepEqual(line.example.after,[0,2])
  const reverse=model.compare({link:[4,1,0,2]})
  assert.deepEqual(reverse,line)
})
