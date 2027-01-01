import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {simulate,dwell,trainTravel} from '../src/engine.ts'
import {track,networkTracks} from '../src/tracks.ts'
import {carsAt,rideTraffic,trainScale,seats} from '../src/ride.ts'
import {drawTrains} from '../src/diagram-trains.ts'

test('trains leave and arrive with zero acceleration and cruise between ramps',()=>{
  const h=1e-5,speed=t=>(trainTravel(t+h)-trainTravel(t-h))/(2*h)
  assert.equal(trainTravel(-1),0)
  assert.equal(trainTravel(2),1)
  assert.ok(speed(0)<1e-8&&speed(1)<1e-8)
  for(const t of [0,1])assert.ok(Math.abs(speed(t+h)-speed(t-h))/(2*h)<.002)
  assert.ok(speed(.1)>0&&speed(.1)<speed(.2)&&speed(.2)<speed(.4))
  for(let i=0;i<=100;i++){
    const t=i/100
    assert.ok(Math.abs(trainTravel(t)+trainTravel(1-t)-1)<1e-12)
    if(i)assert.ok(trainTravel(t)>trainTravel(t-.01))
    if(i>=33&&i<=67)assert.ok(Math.abs(speed(t)-speed(.5))<1e-8)
  }
})

test('carriages span the corner while station anchors stay exactly on the rail',()=>{
  const route=track({path:[[77.57,12.97],[77.57,12.96],[77.58,12.96]],indices:[0,1,2]})
  const bend=route.stops[1],anchor=route.pose(bend),body=route.pose(bend,1)
  assert.ok(Math.abs(anchor.x)<1e-8&&Math.abs(anchor.y-1112)<1e-8)
  assert.ok(body.x>anchor.x&&body.y<anchor.y)
  assert.ok(Math.abs(body.r-Math.PI/4)<1e-8)
  for(let i=-60;i<60;i++){
    const a=route.pose(bend+i,1),b=route.pose(bend+i+1,1)
    assert.ok(Math.abs(a.r-b.r)<.03)
    assert.ok(Math.hypot(b.x-a.x,b.y-a.y)<=1.00001)
  }
})

test('108 weighted dots fill unique spaces, sides before aisles, on all six cars',()=>{
  for(let car=0;car<6;car++){
    const places=seats.filter((_,i)=>i%6===car)
    assert.equal(new Set(places.map(({x,y})=>[x,y].join())).size,18)
    assert.ok(places.every(({x,y},i)=>Math.abs(x)<=2.5&&Math.abs(y)===(i<12?1:0)))
  }
})

// Independent rectangle projection check. Both cars contribute axes.
function apart(a,b){
  return [a,b].some(p=>[[p.cos,p.sin],[-p.sin,p.cos]].some(([x,y])=>{
    const radius=q=>45.5*Math.abs(x*q.cos+y*q.sin)+22.5*Math.abs(y*q.cos-x*q.sin)
    return Math.abs(x*(b.x-a.x)+y*(b.y-a.y))>=radius(a)+radius(b)
  }))
}
test('six cars clear each other on both sides of a tight quarter turn',()=>{
  const t={pose:s=>({x:245*Math.sin(s/245),y:245*(1-Math.cos(s/245)),r:s/245})}
  for(const dir of [-1,1]){
    const cars=carsAt(t,0,dir,1)
    for(let i=0;i<6;i++)for(let j=0;j<i;j++)assert.ok(apart(cars[i],cars[j]))
  }
})

const file='public/bay/2026-03-02.json'
test('BART 09:00 Blue at Daly City and Red at Richmond retain their own cars on shared track',
  {skip:!existsSync(file)},()=>{
  const day=JSON.parse(readFileSync(file)),tracks=day.lines.map(track)
  const {runs}=simulate(day)
  const visible=runs.filter(r=>r.start<=545&&r.start+r.step*(r.load.length-1)>=539)
  const initial=JSON.stringify(visible)
  const frame=rideTraffic(tracks)
  const separated=rideTraffic(networkTracks(day.lines))
  const pair=visible.filter(r=>r.start===540&&r.dir===-1&&['bartBlue','bartGreen'].includes(day.lines[r.line].key))
  assert.equal(pair.length,2)
  for(const follow of [undefined,...pair])for(let i=1;i<=80;i++){
    const view=separated(follow,pair,540+i/20,1,0,0,1e6,1e6)
    const [a,b]=pair.map(r=>view.get(r))
    assert.equal(a.behind,0)
    assert.equal(b.behind,0)
    for(const first of a.cars)for(const second of b.cars)assert.ok(apart(first,second))
  }
  for(const [line,other,dir] of [['bartBlue','bartGreen',-1],['bartRed','bartOrange',1]]){
    const service=(key,d)=>visible.find(r=>day.lines[r.line].key===key&&r.start===540&&r.dir===d)
    const selected=service(line,dir),neighbor=service(other,-1)
    assert.ok(selected&&neighbor)
    const t=tracks[selected.line],{x,y}=t.pose(dir===1?0:t.stops.at(-1))
    const at=time=>frame(selected,visible,time,1,x,y,3000,3000)
    const start=at(540)
    assert.equal(start.get(selected).behind,0)
    assert.equal(start.get(neighbor).behind,63)
    if(line==='bartRed'){
      const opposing=visible.find(r=>r.line===selected.line&&r.start===460&&r.dir===-1)
      assert.ok(start.get(opposing).behind===0)
    }
    for(let i=0;i<=180;i++){
      const now=at(540+i/60),lead=now.get(selected)
      assert.equal(lead.behind,0)
      for(const item of now.values()){
        if(item===lead)continue
        assert.equal(item.cars.length,6)
        for(const a of lead.cars)for(const [i,b] of item.cars.entries())
          assert.ok(apart(a,b)||(item.behind&(1<<i)))
      }
    }
    assert.equal(at(540).get(neighbor).behind,63)
    const switched=frame(neighbor,visible,540,1,x,y,3000,3000)
    assert.equal(switched.get(selected).behind,63)
    assert.equal(switched.get(neighbor).behind,0)
  }
  assert.equal(JSON.stringify(visible),initial)
})

test('schematic omits overlapping cars, hit targets and riders while preserving opposite direction',()=>{
  const run={line:0,start:540,step:2,dir:1,board:[0,0],load:[25,0],off:[0,25],
    transferOn:[0,0],transferOff:[0,0],connections:[]}
  const duplicate={...run,load:[50,0]},opposing={...run,dir:-1}
  const hit=[]
  let dots=0
  const noop=()=>{}
  const ctx={canvas:{width:1000,height:1000},getTransform:()=>({a:1,d:1,e:300,f:300}),
    beginPath:noop,fillRect:noop,roundRect:noop,moveTo:noop,fill:noop,stroke:noop,save:noop,restore:noop,
    arc:()=>dots++}
  const render=time=>drawTrains(ctx,{lines:[{}]},[duplicate,run,opposing],time,25,[{x:[0,176],y:0,color:'#abc'}],r=>hit.push(r),run)
  render(540.1)
  assert.deepEqual(hit,[]) // Not yet visible enough to tap.
  assert.equal(dots,2)
  dots=0
  render(540+dwell*.75)
  assert.deepEqual(hit,[opposing,run])
  assert.equal(dots,2)
})

import {platformDistance} from '../src/ride.ts'
import {trainCenter} from '../src/diagram-trains.ts'
import {plan} from '../src/lanes.ts'
import {profileDay} from '../src/profiles.ts'
import {networkOnly} from '../src/india.ts'
import {releases} from '../scripts/releases.js'

for(const city of [...Object.keys(releases),'london','paris','tokyo','madrid','helsinki','bengaluru','hyderabad']){
  const path=releases[city]?'public/'+(city==='taipei'?'':city+'/')+releases[city].dates[0]+'.json':
    city==='madrid'?'data/madrid.json':city==='helsinki'?'data/finland.json':
    ['bengaluru','hyderabad'].includes(city)?null:city==='tokyo'?'private/tokyo/profiles.json':'private/'+city+'/input.json'
  test(city+' both terminal platforms keep every car on the route in both directions',{skip:!!path&&!existsSync(path)},()=>{
    const data=path?JSON.parse(readFileSync(path)):networkOnly(city)
    const d=data.samples?profileDay(data,data.samples[0].id):data
    const {lanes}=plan(d),tracks=networkTracks(d.lines)
    for(const [l,line] of d.lines.entries()){
      const t=tracks[l],length=t.stops.at(-1),lane=lanes[l]
      for(const dir of [-1,1]){
        const run={dir,start:0,step:2,load:line.ids}
        for(const time of [0,.39,.55,run.load.length*2-2.25,run.load.length*2-2]){
          const {x}=trainCenter(lane,run,time)
          assert.ok(x-66>=Math.min(...lane.x)&&x+66<=Math.max(...lane.x))
        }
        for(const u of new Set([1,2.8,5,10].map(n=>trainScale(t,n)))){
          let last=-Infinity
          for(let i=0;i<=100;i++){
            const center=platformDistance(t,i*length/100,u)
            assert.ok(center>last&&center-281*u>=0&&center+281*u<=length)
            last=center
          }
          for(const end of [0,length]){
            const cars=carsAt(t,platformDistance(t,end,u),dir,u)
            const edge=t.pose(end)
            const car=cars[end===0?0:5]
            const inward=(end===0?1:-1)*((car.x-edge.x)*Math.cos(edge.r)+(car.y-edge.y)*Math.sin(edge.r))
            assert.ok(inward>=45.5*u,[city,line.key,dir,u,end,inward].join(' '))
          }
        }
      }
    }
  })
}

test('crossings keep all cars and isolate occlusion to the affected seats',()=>{
  const line=(ids,path)=>({key:'test',ids,path,indices:ids.map((_,i)=>i)})
  const trunk=line([0,1,2],[[77.55,13],[77.57,13],[77.59,13]])
  const reverse=line([2,1,0],trunk.path.slice().reverse())
  const cross=line([3,1,4],[[77.57,12.98],[77.57,13],[77.57,13.02]])
  const tracks=networkTracks([trunk,reverse,cross])
  assert.deepEqual(tracks[2].p,track(cross).p)
  const frame=rideTraffic(tracks)
  const runs=[0,1,2].map(line=>({line,index:line,dir:line===1?-1:1,step:2,start:0,load:[1,1,0]}))
  for(const follow of [undefined,...runs]){
    let crossed=false
    for(let i=1;i<240;i++){
      const view=frame(follow,i%2?runs:runs.slice().reverse(),i/60,1,0,0,1e5,1e5)
      assert.equal(view.size,3)
      assert.equal([...view.keys()].at(-1),follow??runs[2])
      const order=[...view.values()]
      for(const [j,lower] of order.entries()){
        assert.equal(lower.cars.length,6)
        assert.notEqual(lower.behind,63)
        for(const [k,car] of lower.cars.entries()){
          const touches=order.slice(j+1).some(top=>top.cars.some(upper=>!apart(car,upper)))
          if(touches){
            crossed=true
            assert.ok(lower.behind&(1<<k))
          }
        }
      }
    }
    assert.ok(crossed)
  }
})
