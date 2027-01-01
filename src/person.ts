import {dwell,ease,trainTravel,type Day,type Run} from './engine.ts'
import type {ShowFeature} from './map-explore.ts'
import {networkTracks} from './tracks.ts'
import {platformDistance,trainScale} from './ride.ts'
import {titles,palette} from './lanes.ts'
import {element,selectField,type Choice} from './insights/controls.ts'

type Leg={run:Run,from:number,to:number}
type Stage={kind:'wait'|'board'|'ride'|'change'|'exit'|'city',step:number,run:Run,index:number,
  begin:number,end:number,start:number,finish:number}
const stopTime=(run:Run,i:number)=>run.start+i*run.step
const indexOf=(run:Run,i:number)=>run.dir===1?i:run.load.length-1-i
const clock=(time:number)=>String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time%60)).padStart(2,'0')

// Follow a possible itinerary through modeled platform events. Aggregates
// cannot tell us which person used which service. The tracer adds no demand.
export function personPlanner(day:Day,runs:Run[]){
  const stop=(run:Run,i:number)=>day.lines[run.line].ids[indexOf(run,i)]
  const calls:{run:Run,i:number,time:number,id:number}[]=[]
  const starts=day.names.map(()=>0)
  for(const run of runs)for(let i=0;i<run.load.length-1;i++){
    const time=stopTime(run,i)
    if(time<482||time>=1259||!run.board[i])continue
    const id=stop(run,i)
    calls.push({run,i,time,id})
    starts[id]+=run.board[i]
  }
  calls.sort((a,b)=>a.time-b.time)
  // Each departure can reach any later alighting stop on that run.
  // Scanning in arrival order makes every previous transfer available.
  function from(origin:number,after=482){
    const earliest=day.names.map(()=>Infinity)
    const paths=day.names.map(()=>[] as Leg[])
    earliest[origin]=after-3
    for(const {run,i,time,id} of calls){
      if(earliest[id]+3>time+1e-7)continue
      // Filter detours back through a previous platform, even if the
      // earlier train had no alightings there.
      const visited=new Set<number>()
      for(const leg of paths[id])for(let k=leg.from;k<leg.to;k++)visited.add(stop(leg.run,k))
      visited.add(id)
      for(let j=i+1;j<run.load.length;j++){
        const at=stopTime(run,j)
        if(!run.load[j-1]||at>1259)break
        const destination=stop(run,j)
        if(visited.has(destination))break
        visited.add(destination)
        if(!run.off[j])continue
        if(earliest[destination]<at||earliest[destination]===at&&paths[destination].length<=paths[id].length+1)continue
        earliest[destination]=at
        paths[destination]=[...paths[id],{run,from:i,to:j}]
      }
    }
    return paths
  }
  // Start at a busy single-line station to showcase an interchange.
  const simple=starts.map((n,id)=>day.lines.filter(l=>l.ids.includes(id)).length===1?n:0)
  const origin=Math.max(...simple)?simple.indexOf(Math.max(...simple)):starts.indexOf(Math.max(...starts))
  function suggest(paths:Leg[][]){
    let score=-Infinity,best=-1
    paths.forEach((legs,id)=>{
      if(!legs.length)return
      const stops=legs.reduce((n,l)=>n+l.to-l.from,0)
      const value=Math.log(1+starts[id])-Math.abs(stops-7)*.75-6*Math.abs(legs.length-2)
      if(value>score){best=id;score=value}
    })
    return best
  }
  return {from,origin,suggest,stop}
}

export function personTimeline(day:Day,legs:Leg[]){
  const route:number[]=[],colors:string[]=[],transfers:number[]=[],stages:Stage[]=[]
  let duration=0
  for(const [n,{run,from,to}] of legs.entries()){
    const {ids,key}=day.lines[run.line]
    function stage(kind:Stage['kind'],index:number,begin:number,end:number,seconds:number){
      stages.push({kind,index,run,step:route.length-1,begin,end,start:duration,finish:duration+seconds})
      duration+=seconds
    }
    const at=stopTime(run,from)
    if(n===0){
      route.push(ids[indexOf(run,from)])
      stage('wait',from,at-2,at,3)
    }else{
      transfers.push(route.at(-1)!)
      const prev=legs[n-1]
      stage('change',from,stopTime(prev.run,prev.to),at,4)
    }
    stage('board',from,at,at+dwell,2.1)
    for(let i=from;i<to;i++){
      stage('ride',i,stopTime(run,i)+(i===from?dwell:0),stopTime(run,i+1),2)
      route.push(ids[indexOf(run,i+1)])
      colors.push(palette[key])
    }
    if(n===legs.length-1){
      const end=stopTime(run,to)
      stage('exit',to,end,end+.95,2.4)
      stage('city',to,end+.95,end+.95,3)
    }
  }
  function sample(seconds:number){
    const s=stages.find(s=>seconds<s.finish)??stages.at(-1)!
    const fraction=Math.max(0,Math.min(1,(seconds-s.start)/(s.finish-s.start)))
    const time=s.begin+fraction*(s.end-s.begin)
    const move=s.kind==='ride'?trainTravel((time-stopTime(s.run,s.index)-dwell)/(s.run.step-dwell)):0
    return {s,time,move,fraction}
  }
  return {stages,duration,route,colors,transfers,sample}
}

export function person(panel:HTMLElement,day:Day,runs:Run[],show:ShowFeature,initial?:[number,number]){
  const planner=personPlanner(day,runs),tracks=networkTracks(day.lines)
  const name=(id:number)=>day.english?.[id]||day.names[id]
  const choices=day.names.map((_,id):Choice=>[id,name(id)]).sort((a,b)=>a[1].localeCompare(b[1]))
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const fields=element(panel,'div','','fields')
  const start=selectField(fields,'From',choices,planner.origin)
  const end=selectField(fields,'To',choices,-1)
  const hint=element(panel,'p','','note')
  const player=element(panel,'div','','personPlayer')
  const stamp=element(player,'small'),heading=element(player,'div'),note=element(player,'p')
  const controls=element(player,'div','','personTransport')
  const play=element(controls,'button','Play')
  const seek=element(controls,'input')
  seek.type='range';seek.min='0';seek.step='.01';seek.ariaLabel='Follow one person progress'
  const replay=element(controls,'button','Restart')
  const chapters=element(panel,'div','','personChapters')
  element(panel,'p','One simulated rider on modeled trains. Allow two minutes to enter and at least three to transfer. No individual is tracked.','note')
  let frame=0,previous=0,position=0,playing=false,picking=false,last=''
  let trip:ReturnType<typeof personTimeline>
  function cancel(){cancelAnimationFrame(frame);playing=false;previous=0;play.textContent='Play'}
  function pick(id:number){
    if(!picking){
      cancel();picking=true;start.value=String(id)
      player.hidden=true;chapters.replaceChildren()
      hint.textContent=name(id)+' · Tap a different destination.'
      show({origin:id,pick,caption:'Choose where to go'})
      return
    }
    if(id!==+start.value){end.value=String(id);choose()}
  }
  function platform(run:Run,index:number,move:number,walk:number){
    const track=tracks[run.line],i=indexOf(run,index)
    const a=track.stops[i],b=track.stops[i+run.dir]??a
    const u=trainScale(track,1)
    const {x,y,r}=track.pose(platformDistance(track,a+(b-a)*move,u))
    const offset=run.dir*(30*u+125*walk)
    return {x:x-offset*Math.sin(r),y:y+offset*Math.cos(r)}
  }
  function draw(){
    const {route,colors,transfers,duration}=trip
    const {s,move,time,fraction}=trip.sample(position)
    const {kind,step,run,index}=s
    const key=day.lines[run.line].key,line=titles[key]??key
    const stop=name(route[step]),next=kind==='ride'?name(route[step+1]):''
    const title=kind==='wait'?'Enter '+stop:kind==='board'?'Board '+line:
      kind==='change'?'Change at '+stop:kind==='exit'?'Exit at '+stop:
      kind==='city'?'Back to the city':'Next · '+next
    const text=kind==='wait'?'Your train arrives at '+clock(s.end):
      kind==='board'?'Toward '+name(planner.stop(run,run.load.length-1)):
      kind==='change'?'Walk to '+line+' · Board at '+clock(s.end):
      kind==='exit'?'Your final stop · Leave the platform':
      kind==='city'?(route.length-1)+' stops · '+transfers.length+' changes · '+Math.round(time-trip.stages[0].begin)+' min':
      line+' · '+run.load[index].toLocaleString('en-US')+' estimated aboard after departure'
    const label=clock(time)+' · '+(kind==='city'?'Complete':kind==='ride'?'On board':kind)
    if(last!==label+step){
      last=label+step;stamp.textContent=label;heading.textContent=title;note.textContent=text
      player.style.setProperty('--service',palette[key])
      seek.setAttribute('aria-valuetext',clock(time)+' '+title)
    }
    seek.value=String(position)
    const city=kind==='city'
    const focus=city?[]:kind==='ride'?route.slice(step,step+2):[route[step]]
    const walk=kind==='wait'||kind==='change'||city?1:kind==='exit'?ease(fraction):
      kind==='board'?1-ease((fraction-.43)/.47):0
    const pin=platform(run,index,move,walk)
    if(kind==='change'){
      const previous=trip.stages[trip.stages.indexOf(s)-1]
      const source=platform(previous.run,previous.index+1,0,ease(fraction/.24))
      const t=ease((fraction-.24)/.62)
      pin.x=source.x+(pin.x-source.x)*t
      pin.y=source.y+(pin.y-source.y)*t
    }
    show({route,colors,transfers,step,progress:move,focus,pin,time,pick,caption:clock(time)+' · '+title})
    if(position>=duration){cancel();play.textContent='Replay'}
  }
  function tick(now:number){
    if(previous)position=Math.min(trip.duration,position+(now-previous)/1000)
    previous=now;draw()
    if(playing)frame=requestAnimationFrame(tick)
  }
  function run(){
    if(position>=trip.duration)position=0
    playing=true;play.textContent='Pause';frame=requestAnimationFrame(tick)
  }
  function choose(auto=false){
    cancel();picking=false;last='';position=0;chapters.replaceChildren()
    const origin=+start.value
    let paths=planner.from(origin,525)
    let dest=auto?planner.suggest(paths):+end.value
    if(!paths[dest]?.length){
      paths=planner.from(origin)
      if(auto)dest=planner.suggest(paths)
    }
    end.value=String(dest)
    player.hidden=!paths[dest]?.length
    if(player.hidden){
      hint.textContent='No matching modeled ride from 08:00 to 21:00. Try another station.'
      show({origin,pick,caption:name(origin)})
      return
    }
    hint.textContent='Tap two stations to change the trip.'
    trip=personTimeline(day,paths[dest])
    seek.max=String(trip.duration)
    for(const stage of trip.stages){
      if(!['wait','change','exit'].includes(stage.kind))continue
      const button=element(chapters,'button',clock(stage.begin)+' · '+name(trip.route[stage.step]))
      button.onclick=()=>{cancel();position=stage.start;draw()}
    }
    draw()
    if(!reduced)run()
  }
  start.onchange=()=>choose(true)
  end.onchange=()=>choose()
  play.onclick=()=>playing?cancel():run()
  replay.onclick=()=>{cancel();position=0;draw();run()}
  seek.oninput=()=>{cancel();position=+seek.value;draw()}
  const reset=()=>{previous=0}
  document.addEventListener('visibilitychange',reset)
  if(initial&&initial[0]!==initial[1]){
    start.value=String(initial[0]);end.value=String(initial[1])
    choose()
  }else choose(true)
  return ()=>{cancel();document.removeEventListener('visibilitychange',reset)}
}
