import test from 'node:test'
import assert from 'node:assert/strict'
import {capacityModel} from '../src/capacity.ts'
import {indiaModel} from '../src/india-model.ts'

const train=(start,board,off,dir=1)=>({start,step:2,board,off,dir,line:0})
const runs=[
  train(480,[7,4,0],[0,3,8]),
  train(490,[1,2,0],[0,0,3])
]

test('exit releases seats before boarding and deferred riders keep their destinations',()=>{
  const snapshot=structuredClone(runs)
  const result=capacityModel(runs,0,5)
  const {demand,boarded,waiting,peak,peakAt,peakLoad}=result
  assert.deepEqual({demand,boarded,waiting,peak,peakAt,peakLoad},
    {demand:14,boarded:13,waiting:1,peak:3,peakAt:482*60,peakLoad:5})
  assert.deepEqual(result.events.map(e=>[e.off,e.board,e.waiting,e.load]),[
    [0,5,2,5],[3,3,1,5],[0,3,0,3],[0,2,1,5]
  ])
  assert.deepEqual(runs,snapshot)
})

test('extra service clears existing queues between runs without new demand or extended service',()=>{
  const extra=capacityModel(runs.toReversed(),0,5,true)
  assert.equal(extra.demand,14)
  assert.equal(extra.boarded,14)
  assert.equal(extra.waiting,0)
  assert.deepEqual(extra.events.map(e=>e.at/60),[480,482,485,487,490,492])
  assert.deepEqual(extra.events.map(e=>e.arrivals),[7,4,0,0,1,2])
  const ample=capacityModel(runs,0,20)
  assert.equal(ample.peak,0)
  assert.equal(ample.peakLoad,8)
  assert.throws(()=>capacityModel(runs,0,0))
})

test('opposite platforms stay separate and simultaneous changes are counted once',()=>{
  const model=capacityModel([train(1,[9,0],[0,9]),train(1,[8,0],[0,8],-1),train(3,[0,0],[0,0],-1)],0,5)
  assert.equal(model.waiting,4)
  assert.equal(model.peak,7)
  assert.deepEqual(model.timeline,[{at:60,waiting:7},{at:180,waiting:4}])
})

test('Bengaluru all lines reconcile modeled stop counts through capacity constraints',()=>{
  const {runs,day}=indiaModel('bengaluru','model-2026-12')
  for(const line of day.lines.keys()){
    const originals=runs.filter(r=>r.line===line)
    const demand=originals.reduce((s,r)=>s+r.board.reduce((a,b)=>a+b,0),0)
    for(const twice of [false,true]){
      const model=capacityModel(runs,line,300,twice)
      assert.equal(model.demand,demand)
      assert.equal(model.waiting+model.boarded,demand)
      assert.ok(model.events.every(e=>e.load<=300&&e.load>=0&&e.waiting>=0))
    }
    const unconstrained=capacityModel(runs,line,demand)
    assert.equal(unconstrained.waiting,0)
    assert.equal(unconstrained.peakLoad,Math.max(...originals.flatMap(r=>r.load)))
  }
})

test('extra service keeps demand in both directions and excludes other lines',()=>{
  const services=[train(480,[20,0,0],[0,5,15]),train(480,[16,9,0],[0,0,25],-1),
    {...train(480,[40,0,0],[0,0,40]),line:1},train(490,[0,0,0],[0,0,0]),train(490,[0,0,0],[0,0,0],-1)]
  const original=structuredClone(services)
  const result=capacityModel(services,0,13,true)
  assert.equal(result.peakLoad,13)
  assert.equal(result.demand,45)
  assert.equal(result.boarded,45)
  assert.deepEqual(services,original)
})
