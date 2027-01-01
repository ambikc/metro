import test from 'node:test'
import assert from 'node:assert/strict'
import {flowLabel,segmentPicker} from '../src/hover.ts'
import {demand} from '../src/demand.ts'

const view={x:120,y:84,scale:2}
const curved={p:[[0,0],[20,20],[40,0],[60,0]],indices:[0,2,3]}
test('hover matches the painted curve at a stable pixel tolerance across zooms',()=>{
  const pick=segmentPicker([curved])
  assert.equal(pick(160,124,9,view).i,0)
  assert.equal(pick(160,84,9,view),undefined)
  assert.equal(pick(220,93,9,view).i,1)
  assert.equal(pick(220,94,9,view),undefined)
  assert.equal(pick(220,94,16,view).i,1)
  const wide={x:-10,y:88,scale:.5}
  assert.equal(pick(15,97,9,wide).i,1)
  assert.equal(pick(15,98,9,wide),undefined)
})

test('nearby shared lines resolve by distance then by paint order',()=>{
  const offset={p:[[40,4],[60,4]],indices:[0,1]}
  const pick=segmentPicker([curved,offset])
  assert.equal(pick(220,85,9,view).line,0)
  assert.equal(pick(220,88,9,view).line,1)
  assert.equal(pick(220,92,9,view).line,1)
})

test('segment hints show both directions for the actual line and departure hour',()=>{
  const day={names:['A','B','C'],english:[null,'Bee'],lines:[{key:'red',ids:[0,1,2]}]}
  const run={start:539,line:0,dir:1,step:2,load:[33,22,0]}
  const flow=demand(day,[run,{...run,dir:-1,start:540,load:[10,1,0]}])
  const hit=segmentPicker([curved])(220,90,9,view)
  assert.match(flowLabel(day,flow,9,hit),/Red · Bee ↔ C\n09:00–10:00 · 32 estimated riders/)
  assert.match(flowLabel(day,flow,8,hit),/08:00–09:00 · 0 estimated riders/)
  assert.equal(flowLabel(day,flow,-1,hit),undefined)
})
