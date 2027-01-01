import test from 'node:test'
import assert from 'node:assert/strict'
import {stationStats} from '../src/engine.ts'
import {cinematicFocus,stationPeak} from '../src/cinematic.ts'

const day={names:['A','B','C'],lines:[{ids:[0,1,2]}]}
test('Cinematic ranks combined activity across runs and starts near the busiest call',()=>{
  const runs=[
    {line:0,dir:1,start:540,step:3,board:[12,8,0],off:[0,6,14]},
    {line:0,dir:-1,start:600,step:3,board:[9,10,0],off:[0,7,12]}
  ]
  assert.deepEqual(cinematicFocus(day,runs,stationStats(day,runs)),{station:1,time:602})
})
test('Cinematic follows direction and excludes calls outside the replay when choosing a time',()=>{
  const runs=[400,550].map(start=>({line:0,dir:-1,start,step:3,board:[18,0,0],off:[0,8,10]}))
  assert.deepEqual(cinematicFocus(day,runs,stationStats(day,runs)),{station:2,time:549})
})

test('station peaks combine nearby calls across lines and directions',()=>{
  const network={names:day.names,lines:[{ids:[0,1,2]},{ids:[1,2]}]}
  const runs=[
    {line:0,dir:1,start:540,step:3,board:[22,15,0],off:[0,3,20]},
    {line:0,dir:-1,start:600,step:3,board:[3,5,0],off:[0,5,1]},
    {line:1,dir:-1,start:600.5,step:3,board:[12,0],off:[0,12]}
  ]
  assert.equal(stationPeak(network,runs,0),539)
  assert.equal(stationPeak(network,runs,1),602)
  assert.equal(stationPeak(network,runs,2),545)
})

test('station peak respects the replay bounds and has no invented time for missing service',()=>{
  const call=start=>({line:0,dir:1,start,step:2,board:[10,0,0],off:[0,1,9]})
  assert.equal(stationPeak(day,[call(480)],0),480)
  assert.equal(stationPeak(day,[call(1256)],2),1259)
  assert.equal(stationPeak(day,[call(300),call(1300)],1),undefined)
})
