import test from 'node:test'
import assert from 'node:assert/strict'
import {indiaModel} from '../src/india-model.ts'
import {watchActivity,watchMoment} from '../src/watch.ts'

test('the film covers only the replay interval in 60 seconds, with smooth daylight',()=>{
  assert.equal(watchMoment(0,false).time,480)
  assert.equal(watchMoment(30,false).time,870)
  assert.equal(watchMoment(60,false).time,1259.99)
  assert.equal(watchMoment(30,true).time,540)
  assert.equal(watchMoment(0,false).night,1)
  assert.equal(watchMoment(30,false).night,0)
  let prev=0
  for(let i=0;i<=3600;i++){
    const {time,night}=watchMoment(i/60,false)
    assert.ok(time>prev&&time<1260)
    assert.ok(night>=0&&night<=1)
    prev=time
  }
})

test('watch windows respect train direction, end boundaries, and empty service',()=>{
  const day={names:['A','B','C'],lines:[{ids:[0,1,2]}]}
  const run={start:478,step:2,line:0,dir:-1,board:[3,4,0],off:[0,2,5]}
  const {total,sample,on,off}=watchActivity(day,[run,{...run,start:1258,dir:1}])
  assert.equal(total[0],11)
  assert.equal(on[0][1],4)
  assert.equal(off[0][0],5)
  assert.equal(total.at(-1),3)
  assert.equal(total.reduce((a,b)=>a+b),14)
  assert.equal(sample(480)[1],1)
  assert.deepEqual(sample(750),[0,0,0])
  assert.deepEqual(watchActivity(day,[]).sample(780),[0,0,0])
})

test('watch activity matches Bengaluru train events, including transfers, over the replay',()=>{
  const {day,runs}=indiaModel('bengaluru','model-2026-12')
  const {total,sample,on,off}=watchActivity(day,runs)
  let events=0
  for(const r of runs)r.board.forEach((v,i)=>{
    const t=r.start+r.step*i
    if(t>=480&&t<1260)events+=v+r.off[i]
  })
  assert.equal(total.reduce((v,n)=>v+n),events)
  for(let k=0;k<52;k++){
    const levels=sample(480+k*15+7.5)
    assert.equal(levels.length,day.names.length)
    assert.ok(levels.every(n=>n>=0&&n<=1))
    assert.equal(total[k],levels.reduce((n,_,id)=>n+on[k][id]+off[k][id],0))
  }
})

test('heartbeat accelerates with station activity and stays continuous across intervals',()=>{
  const {rhythm}=watchActivity({names:['A'],lines:[{ids:[0]}]},[
    {start:495,step:1,line:0,dir:1,board:[23],off:[7]}
  ])
  assert.ok(rhythm(510)-rhythm(495)>rhythm(495)-rhythm(480))
  assert.ok(Math.abs(rhythm(495.0001)-rhythm(494.9999))<.001)
  assert.equal(rhythm(0),0)
})
