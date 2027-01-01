import {seatExchange,doorway,platformStep,transferStep,platformFade,doorSide,replayTime} from '../src/platform.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, existsSync} from 'node:fs'
import {simulate,splitDots,dotWeight,phase,dwell} from '../src/engine.ts'

function audit(day){
  const {runs,transfers}=simulate(day)
  const unit=dotWeight(runs)
  const on=runs.map(r=>r.board.map(()=>0)),off=runs.map(r=>r.off.map(()=>0))
  const station=(r,i)=>day.lines[r.line].ids[r.dir===1?i:r.board.length-i-1]
  let people=0
  for(const r of runs)for(const {next,from,to,count} of r.connections){
    const n=runs[next]
    assert.equal(station(r,from),station(n,to))
    assert.ok(n.start+n.step*to-(r.start+r.step*from)>=3-1e-7)
    off[r.index][from]+=count
    on[next][to]+=count
    const {groups,singles}=splitDots(count,unit)
    people+=groups*unit+singles
  }
  assert.equal(people,transfers)
  for(const [i,r] of runs.entries()){
    assert.deepEqual(r.transferOn,on[i])
    assert.deepEqual(r.transferOff,off[i])
    assert.ok(r.board.every((n,j)=>n>=on[i][j]))
    assert.ok(r.off.every((n,j)=>n>=off[i][j]))
  }
  return people
}
test('synthetic two interchanges in each direction with direct and through passengers',()=>{
  assert.equal(audit({names:['A','B','C','D'],lines:[
    {key:'purple',ids:[0,1]},{key:'green',ids:[1,2]},{key:'yellow',ids:[2,3]}
  ],trips:[[14,0,3,51],[13,3,0,22],[14,1,2,23],[15,0,2,1]]}),147)
})
for(const date of ['2025-08-12','2022-03-01','2026-03-03']){
  const path='public/'+date+'.json'
  test(date+' transfer links match both platform events and exact weights',{skip:!existsSync(path)},()=>{
    assert.ok(audit(JSON.parse(readFileSync(path)))>0)
  })
}

test('shared KTM corridor does not force an unnecessary transfer',()=>{
  const day={names:['A','B','C','D'],lines:[
    {key:'ktmSeremban',ids:[0,1,2]},{key:'ktmKlang',ids:[1,2,3]}
  ],trips:[[14,1,3,51],[13,3,1,22],[14,1,2,23]]}
  assert.equal(audit(day),0)
  assert.equal(simulate(day).unplaced,0)
})

for(const folder of ['komuter','utara','bay','shanghai']){
  const date=folder==='bay'?'2026-03-02':folder==='shanghai'?'2017-05-01':'2026-11-17'
  const path='public/'+folder+'/'+date+'.json'
  test(folder+' '+date+' all transfer links conserve counts and respect platform timing',
    {skip:!existsSync(path)},()=>audit(JSON.parse(readFileSync(path))))
}


test('train opacity eases only during terminal dwells in either direction',()=>{
  for(const dir of [-1,1])for(const stops of [2,3,41]){
    const run={start:480,step:1.75,dir,load:Array(stops).fill(0)}
    const arrival=run.start+(stops-1)*run.step
    const opacity=time=>phase(run,time)?.opacity??0
    assert.equal(opacity(run.start-.01),0)
    assert.equal(opacity(arrival+dwell+.01),0)
    for(let frame=0;frame<=30;frame++){
      const t=frame/30,expected=t*t*(3-2*t)
      assert.ok(Math.abs(opacity(run.start+t*dwell)-expected)<1e-10)
      assert.ok(Math.abs(opacity(arrival+t*dwell)-(1-expected))<1e-10)
    }
    for(let i=0;i<stops-1;i++){
      assert.equal(opacity(run.start+i*run.step+.8),1)
      if(i)assert.equal(opacity(run.start+i*run.step+.1),1)
    }
  }
})

test('platform waves separate and clear each doorway without reversing',()=>{
  const p={along:0,out:0}
  for(let j=0;j<180;j++){
    assert.equal(doorSide(j),-doorSide(j+6))
    platformStep(p,j,0,false)
    assert.ok(Math.abs(p.along)>=14)
    const queued={...p}
    platformStep(p,j,.35,false)
    assert.deepEqual(p,queued)
    platformStep(p,j,.35,true)
    assert.ok(p.out>=29)
    platformStep(p,j,dwell-.12,false)
    assert.equal(p.out,0)
    platformStep(p,j,0,true)
    assert.equal(p.out,0)
    for(const exit of [false,true]){
      let previous=exit?0:Infinity
      for(let i=-160;i<=135;i++){
        const dt=i/100
        platformStep(p,j,dt,exit)
        assert.ok(exit?p.out>=previous:p.out<=previous)
        assert.ok(Number.isFinite(p.along))
        previous=p.out
      }
      if(exit)assert.ok(previous>110)
      else assert.equal(previous,0)
    }
  }
  assert.equal(platformFade(-1.6,false),0)
  assert.equal(platformFade(1.35,true),0)
})

test('changing seats and doorway dots hand off the same passenger weight throughout a stop',()=>{
  for(const [before,off,board] of [[26,4,5],[0,0,157],[53,53,0],[602,349,250],[77,0,0]]){
    const after=before-off+board
    const run={load:[after],off:[off],board:[board]}
    for(const weight of [25,40,80]){
      const count=slots=>slots.groups*weight+slots.singles
      const seated=dt=>{
        const {from,to,mix}=seatExchange(run,0,dt,weight)
        return count(from)*(1-mix)+count(to)*mix
      }
      assert.equal(seated(0),before)
      assert.equal(seated(dwell/2),before-off)
      assert.equal(seated(dwell),after)
      for(let frame=0;frame<=120;frame++){
        const dt=dwell*frame/120
        const walking=off*doorway(dt,true)+board*doorway(dt,false)
        assert.ok(Math.abs(seated(dt)+walking-before-board)<1e-8)
      }
    }
  }
})

test('riders cross the threshold continuously and only enter after the exit wave',()=>{
  const p={along:0,out:0}
  for(const exit of [true,false]){
    assert.equal(doorway(0,exit),exit?0:1)
    assert.equal(doorway(dwell,exit),exit?1:0)
    assert.equal(doorway(.35,exit),1)
    const end=exit?0:dwell
    assert.ok(doorway(end+(exit?1:-1)*.0001,exit)<.000002)
    for(let j=0;j<72;j++){
      let previous=exit?0:Infinity
      for(let f=0;f<=120;f++){
        const dt=dwell*f/120
        platformStep(p,j,dt,exit,197)
        const distance=6+14*doorway(dt,exit)+p.out
        assert.ok(exit?distance>=previous:distance<=previous)
        previous=distance
      }
    }
  }
})

test('ride eases at stops and matches export time across frame rates',()=>{
  const ride={start:540,step:2}
  assert.equal(replayTime(540,2),540+dwell)
  assert.ok(Math.abs(replayTime(540,2.5,ride)-540-dwell)<1e-8)
  const end=replayTime(540,12,ride)
  for(const fps of [24,30,60,120]){
    let t=540
    for(let i=0;i<12*fps;i++)t=replayTime(t,1/fps,ride)
    assert.ok(Math.abs(t-end)<.0002)
  }
})


test('passenger parties follow reproducible paths and alight between two queues',()=>{
  const p={along:0,out:0}
  for(const seed of [0,1,279,14253]){
    for(let j=0;j<12;j++){
      platformStep(p,j,0,false,seed)
      const first=p.along
      platformStep(p,j+12,0,false,seed)
      assert.ok(first*p.along<0)
      platformStep(p,j+24,0,false,seed)
      assert.ok(first*p.along>0&&p.out>26)
      platformStep(p,j,.21,true,seed)
      assert.ok(Math.abs(p.along)<=3)
      platformStep(p,j,1,true,seed)
      const target={...p}
      platformStep(p,j,.04,true,seed)
      platformStep(p,j,1,true,seed)
      assert.deepEqual(p,target)
    }
  }
  platformStep(p,0,1,true,0)
  const original=p.along
  platformStep(p,0,1,true,1)
  assert.notEqual(p.along,original)
})

test('transfers leave the first door, walk once, wait and board after passengers exit',()=>{
  const p={along:0,out:0,walk:0,reach:0}
  for(const duration of [3+dwell,5.25+dwell,23+dwell])for(let j=0;j<80;j++){
    const seed=127
    transferStep(p,j,0,duration,seed)
    assert.equal(p.reach,0)
    assert.equal(p.walk,0)
    let last=0
    for(let i=0;i<=200;i++){
      transferStep(p,j,duration*i/200,duration,seed)
      assert.ok(p.walk>=last&&p.walk<=1)
      assert.ok(p.reach>=0&&p.reach<=1)
      if(p.walk>0&&p.walk<1)assert.equal(p.reach,1)
      last=p.walk
    }
    transferStep(p,j,duration-dwell,duration,seed)
    assert.equal(p.walk,1)
    assert.ok(p.reach>.999)
    transferStep(p,j,duration-dwell+.36,duration,seed)
    assert.equal(p.reach,0)
    assert.ok(p.out>26&&Math.abs(p.along)>=14)
    transferStep(p,j,duration-.04,duration,seed)
    assert.equal(p.out,0)
    assert.equal(Math.abs(p.along),0)
  }
})

import {stationTour} from '../src/opening.ts'
test('partial pullbacks glide between busy, distinct stations before looping',()=>{
  const day={lines:[{ids:[0,1,2]},{ids:[3,1,4]}]}
  const runs=[0,1].map(line=>({line,dir:1,start:542,step:1,board:line?[80,0,0]:[5,10,100],off:[0,0,0]}))
  const tour=stationTour(day,runs,[0,1,2,3,4].map(i=>({x:i*4000,y:0})))
  const at=t=>tour(t,540+(t-7.75)*.4,2)
  assert.equal(at(0).zoom,1)
  for(let i=1;i<=30;i++)assert.ok(at(i/4).zoom<at((i-1)/4).zoom)
  for(const t of [7.5,7.625,7.75])assert.equal(at(t).zoom,0)
  assert.ok(at(7.8).zoom>0)
  assert.equal(at(7.8).id,3)
  const visited=[2]
  for(let i=0;i<10;i++){
    const t=7.75+i*16.25
    const {id,zoom}=at(t)
    assert.equal(zoom,0)
    assert.notEqual(id,visited.at(-1))
    visited.push(id)
    const start=at(t-.01),end=at(t+.01)
    assert.equal(start.from,visited.at(-2))
    assert.equal(start.to,id)
    assert.equal(end.to,id)
    assert.ok(start.travel>0 && end.travel>start.travel && end.travel-start.travel<.01)
    assert.equal(at(t+5).travel,1)
    assert.equal(at(t+5).id,id)
    assert.equal(at(t+5).zoom,1)
    assert.equal(at(t+11).zoom,1)
    assert.equal(at(t+11).from,id)
    assert.equal(at(t+11).travel,0)
    assert.ok(at(t+13).pullingBack)
    assert.equal(at(t+16).zoom,0)
    assert.equal(at(t+16.24).zoom,0)
    assert.ok(at(t+16.26).zoom>0)
  }
  for(const i of [0,5])assert.equal(new Set(visited.slice(i,i+5)).size,5)
})
