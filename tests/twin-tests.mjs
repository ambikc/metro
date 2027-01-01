import test from 'node:test'
import assert from 'node:assert/strict'
import {localProfile} from '../src/twin.ts'

const day={names:['A','B','C'],lines:[{ids:[0,1,2]}]}
const trains=n=>[
  {line:0,dir:-1,start:480,step:3,board:[n,0,0],off:[0,n,0]},
  {line:0,dir:1,start:495,step:3,board:[n*2,0,0],off:[0,0,n*2]}
]

test('clock compares each network to its own busiest quarter hour',()=>{
  const first=localProfile({day,runs:trains(10)})
  const second=localProfile({day,runs:trains(50)})
  assert.equal(first.peakMinute,495)
  assert.deepEqual(first.windows[0],{boarding:10,exiting:10,busiest:1,activity:10,share:.5})
  assert.equal(second.windows[0].share,.5)
  assert.equal(second.windows[0].boarding,50)
  assert.equal(first.windows[1].share,1)
  assert.equal(second.windows[2].share,0)
})

test('no demand gives no peak or busiest stop',()=>{
  const {windows,peakMinute}=localProfile({day,runs:[]})
  assert.equal(peakMinute,null)
  assert.equal(windows.length,52)
  assert.ok(windows.every(w=>w.share===0&&w.busiest===-1))
})
