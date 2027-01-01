import test from 'node:test'
import assert from 'node:assert/strict'
import {postcardFrame,postcardRoute} from '../src/postcard.ts'
import {networkOnly} from '../src/india.ts'
import {suggestions} from '../src/stories.ts'
import {palette} from '../src/lanes.ts'

test('postcard timing holds both endpoints and stays synchronized with the map',()=>{
  for(const length of [2,10,142]){
    const ids=Array.from({length},(_,i)=>i)
    assert.deepEqual(postcardFrame(ids,.05),{step:0,progress:0})
    assert.deepEqual(postcardFrame(ids,.96),{step:length-1,progress:0})
    let last=0
    for(let i=0;i<=240;i++){
      const {step,progress}=postcardFrame(ids,i/240)
      assert.ok(step>=0&&step<length&&progress>=0&&progress<1)
      assert.ok(step+progress>=last)
      last=step+progress
    }
  }
})
for(const city of ['bengaluru','hyderabad'])test(city+' postcards follow actual edges in either direction',()=>{
  const day=networkOnly(city)
  const {routes,origin,destination}=suggestions(day,city)
  const route=routes[origin][destination]
  for(const ids of [route,[...route].reverse()]){
    const {edges,tracks,colors,transfers}=postcardRoute(day,ids)
    assert.ok(transfers.length)
    assert.equal(edges.length,ids.length-1)
    edges.forEach((edge,i)=>{
      const line=day.lines.findIndex(({key})=>palette[key]===colors[i])
      const stops=day.lines[line].ids
      const {p,indices}=tracks[line]
      const at=id=>p[indices[stops.indexOf(id)]]
      assert.deepEqual(edge[0],at(ids[i]))
      assert.deepEqual(edge.at(-1),at(ids[i+1]))
    })
  }
})
