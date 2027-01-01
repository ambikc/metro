import test from 'node:test'
import assert from 'node:assert/strict'
import {busyStation,filmTime} from '../film/junction.js'

test('station selection combines both directions and follows the selected time',()=>{
  const day={names:['A','B','C'],lines:[{ids:[0,1,2]}]}
  const runs=[
    {line:0,dir:1,start:540,step:2,board:[10,4,0],off:[0,3,10]},
    {line:0,dir:-1,start:540,step:2,board:[2,5,0],off:[0,1,4]},
    {line:0,dir:-1,start:1080,step:2,board:[10,1,0],off:[0,0,11]}
  ]
  assert.equal(busyStation(day,runs,540).id,1)
  const evening=busyStation(day,runs,1080)
  assert.equal(evening.id,2)
  assert.equal(evening.other,1)
  assert.equal(busyStation(day,runs,90),undefined)
})

test('film clock formats midnight, noon and the next day in local time',()=>{
  assert.deepEqual([0,540,720,1085,1442].map(filmTime),['12:00 AM','09:00 AM','12:00 PM','06:05 PM','12:02 AM'])
})

test('a station override pins the loop even between trains and handles terminals',()=>{
  const day={names:['A','B','C'],lines:[{ids:[0,1,2]}]}
  const runs=[{line:0,dir:-1,start:540,step:2,board:[2,15,0],off:[0,1,16]}]
  assert.equal(busyStation(day,runs,540).id,1)
  assert.deepEqual(busyStation(day,runs,540,2),{id:2,index:2,other:1,line:0,change:2,at:540})
  assert.deepEqual(busyStation(day,runs,540,0),{id:0,index:0,other:1,line:0,change:0,at:540})
  assert.equal(busyStation(day,runs,540,99),undefined)
  assert.equal(busyStation(day,runs,90,0),undefined)
})
