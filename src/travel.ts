import {dwell,type Day,type Run} from './engine.ts'
// Derived timetable is included only in the verified public build.
declare const __KTMB_TIMETABLE__:Record<string,number[][]>
const schedule:Record<string,number[][]>=typeof __KTMB_TIMETABLE__==='undefined'?{}:__KTMB_TIMETABLE__
import {element,selectField,type Choice} from './insights/controls.ts'
import type {ShowFeature} from './map-explore.ts'
import {palette,titles} from './lanes.ts'
import {nightTimeline,nightTrain} from './night.ts'

export type Leg={from:number,to:number,start:number,end:number,train:number,line:number}
const change=5
const clock=(n:number)=>String(Math.floor(n/60)%24).padStart(2,'0')+':'+String(Math.floor(n)%60).padStart(2,'0')+(n>=1440?' +1':'')
export function services(day:Day,runs:Run[],city:string,timetable=schedule){
  const legs:Leg[]=[]
  if(timetable[city]){
    timetable[city].forEach((row,train)=>{
      for(let i=1;i+3<row.length;i+=3)legs.push({train,line:row[0],from:row[i],to:row[i+3],start:row[i+2],end:row[i+4]})
    })
  }else runs.forEach((r,train)=>{
    const ids=day.lines[r.line].ids
    for(let j=0;j+1<ids.length;j++){
      const k=r.dir>0?j:ids.length-1-j
      legs.push({train,line:r.line,from:ids[k],to:ids[k+r.dir],start:r.start+j*r.step+dwell,end:r.start+(j+1)*r.step})
    }
  })
  return legs.sort((a,b)=>a.start-b.start||a.end-b.end)
}

// Scan in timetable order. Remaining on the same train incurs no transfer.
export function reach(legs:Leg[],size:number,origin:number,at:number){
  const arrival=Array<number>(size).fill(Infinity),aboard=new Set<number>()
  arrival[origin]=at
  for(const l of legs){
    if(l.start<at)continue
    if(l.start>at+60)break
    if(!aboard.has(l.train)&&arrival[l.from]+(l.from===origin?0:change)>l.start)continue
    aboard.add(l.train)
    arrival[l.to]=Math.min(arrival[l.to],l.end)
  }
  return arrival.map(n=>Math.max(0,Math.ceil(n-at-1e-7)))
}
type Path={leg:Leg,next?:Path}
// Reverse scan with a separate through-service label for each train.
export function latest(legs:Leg[],size:number,destination:number){
  const best=Array<Path|undefined>(size),through=new Map<number,Path>()
  for(let i=legs.length-1;i>=0;i--){
    const leg=legs[i],other=best[leg.to]
    const next=leg.to===destination?undefined:through.get(leg.train)??
      (other&&other.leg.start>=leg.end+change?other:undefined)
    if(leg.to!==destination&&!next)continue
    const path={leg,next}
    through.set(leg.train,path)
    if(!best[leg.from])best[leg.from]=path
  }
  return best
}
export function travel(panel:HTMLElement,day:Day,runs:Run[],city:string,last:boolean,show:ShowFeature,selected:number){
  if(last&&!schedule[city]){
    element(panel,'p','No verified last departures for this network. Explore a historical timetable in Malaysia.')
    for(const [key,label] of [['komuter','Klang Valley'],['utara','KTM Utara']]){
      const a=element(panel,'a',label+' ↗')
      a.href='?city='+key+'&tool=last'
      a.style.cssText='display:block;color:inherit;padding:10px'
    }
    return ()=>{}
  }
  const legs=services(day,runs,city)
  const name=(i:number)=>day.english?.[i]||day.names[i]
  const options:Choice[]=day.names.map((_,i):Choice=>[i,name(i)]).sort((a,b)=>a[1].localeCompare(b[1]))
  const fields=element(panel,'div','','fields')
  const defaults=day.lines[last?1:0].ids
  const origin=selectField(fields,'From',options,selected>=0?selected:defaults[0])
  const destination=last?selectField(fields,'Home',options,+origin.value===defaults.at(-1)?defaults[0]:defaults.at(-1)!):selectField(fields,'Travel minutes',[15,30,45,60].map(n=>[n,String(n)]),30)
  const hour=last?null:selectField(fields,'Leave at',Array.from({length:13},(_,i)=>[480+i*60,clock(480+i*60)]),540)
  let end=false,frame=0
  const choose=element(panel,'button','','mapOnly')
  choose.hidden=!last
  choose.onclick=()=>{end=!end;draw()}
  const body=element(panel,'div')
  const pick=(id:number)=>{(end?destination:origin).value=String(id);draw()}
  function draw(){
    cancelAnimationFrame(frame);body.replaceChildren()
    const a=+origin.value,b=+destination.value
    choose.textContent=end?'Picking home · Switch to start':'Picking start · Switch to home'
    if(last){
      const options=latest(legs,day.names.length,b)
      const first=options[a]
      const path=[a],transfers:number[]=[]
      if(a===b||!first){
        show({pick,origin:a,caption:name(a)})
        element(body,'p',a===b?'Choose two different stations.':'No scheduled connection in this service day.')
      }else{
        let node:Path|undefined=first,arrival=first.leg.end
        const journey:Leg[]=[]
        const summary=element(body,'h3')
        const actions=element(body,'div','','pair')
        const play=element(actions,'button'),restart=element(actions,'button','Restart')
        const seek=element(body,'input')
        seek.type='range';seek.min='0';seek.max='1000';seek.ariaLabel='Scheduled journey playback'
        seek.style.cssText='width:100%;margin:12px 0 0;accent-color:var(--accent)'
        const detail=element(body,'p')
        while(node){
          const {leg,next}:Path=node
          journey.push(leg)
          path.push(leg.to)
          if(path.length===2||transfers.at(-1)===leg.from)
            element(body,'p',clock(leg.start)+' · '+name(leg.from)+' · '+titles[day.lines[leg.line].key])
          if(next&&next.leg.train!==leg.train)transfers.push(leg.to)
          node=next;arrival=leg.end
        }
        summary.textContent='Leave by '+clock(first.leg.start)
        element(body,'p',clock(arrival)+' · Arrive at '+name(b))
        const timeline=nightTimeline(journey)
        const colors=journey.map(l=>palette[day.lines[l.line].key])
        const levels=day.names.map(()=>0)
        const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
        let second=0,previous=0,playing=false,planning=false
        function render(){
          const state=timeline.sample(second)
          const {step,time,progress,waiting,change,arrived}=state
          const leg=journey[step]
          const place=arrived?'Arrive at '+name(leg.to):change?'Change at '+name(leg.from):
            waiting?'At '+name(leg.from):'To '+name(leg.to)
          const caption=clock(time)+' · '+place
          if(detail.textContent!==caption){
            detail.textContent=caption
            seek.setAttribute('aria-valuetext',caption)
          }
          seek.value=String(Math.round(1000*second/timeline.duration))
          levels.fill(0)
          levels[leg.from]=1-progress
          levels[leg.to]=progress
          // Keep modeled passenger trains off this archived timetable replay.
          // The watch camera pulls back from the departure as the route unfolds.
          const phase=reduced?20:Math.min(20,second*20/Math.min(8,timeline.duration))
          show({pick,route:path,transfers,focus:path,step,progress,colors,caption,time:0,
            train:(ctx,path)=>nightTrain(journey,state,ctx,path),
            watch:{time,phase,night:1,heartbeat:false,levels}})
        }
        function tick(now:number){
          if(previous)second=Math.min(timeline.duration,second+Math.max(0,Math.min(100,now-previous))/1000)
          previous=now
          render()
          if(second<timeline.duration)frame=requestAnimationFrame(tick)
          else{playing=false;play.textContent='Replay'}
        }
        function replay(run:boolean,at:number){
          cancelAnimationFrame(frame)
          previous=0;second=at;playing=run;planning=false
          play.textContent=playing?'Pause':second>=timeline.duration?'Replay':'Play'
          render()
          if(playing)frame=requestAnimationFrame(tick)
        }
        play.onclick=()=>replay(!playing,planning||second>=timeline.duration?0:second)
        restart.onclick=()=>replay(true,0)
        seek.oninput=()=>replay(false,timeline.duration*Number(seek.value)/1000)
        element(body,'p','Test a departure time')
        const slider=element(body,'input')
        slider.type='range';slider.min=String(Math.max(0,first.leg.start-120));slider.max=String(Math.max(first.leg.start,...options.map(p=>p?.leg.start??0))+1)
        slider.value=String(first.leg.start);slider.ariaLabel='Evening departure time';slider.style.width='100%'
        const status=element(body,'p')
        const update=()=>{
          const time=+slider.value
          const counts=Array.from(options,x=>Number(!!x&&x.leg.start>=time))
          const caption=clock(time)+' · '+(time>first.leg.start?'Missed the last connection':counts.filter(Boolean).length+' origins can still reach home')
          status.textContent=caption
          slider.setAttribute('aria-valuetext',clock(time))
          cancelAnimationFrame(frame)
          planning=true;playing=false
          play.textContent='Play journey'
          detail.textContent='Showing all starting stations that can still get home.'
          show({pick,counts,route:time<=first.leg.start?path:undefined,transfers,caption,focus:path})
        }
        slider.oninput=update
        update();replay(!reduced,0)
        element(body,'p','Stylized night view · Scheduled times, simulated movement. Long stops and transfers are compressed.','note')
      }
    }else{
      const times=reach(legs,day.names.length,a,+hour!.value)
      const sorted=times.map((t,id)=>({t,id})).filter(s=>s.id!==a&&s.t<=b).sort((x,y)=>x.t-y.t)
      element(body,'h3',sorted.length+' stops within '+b+' min')
      const play=element(body,'button','Replay wave')
      const list=element(body,'details')
      element(list,'summary','Reachable stations')
      for(const {id,t} of sorted)element(list,'p',name(id)+' · '+t+' min')
      function animate(){
        cancelAnimationFrame(frame)
        const start=performance.now(),still=matchMedia('(prefers-reduced-motion: reduce)').matches
        const focus=[a,...sorted.map(row=>row.id)]
        function tick(now:number){
          const limit=still?b:Math.min(b,Math.max(0,now-start)*b/4000)
          const counts=times.map((t,i)=>i===a||t>limit?0:1-t/(b+10))
          show({pick,origin:a,focus,counts,caption:Math.floor(limit)+' min · '+counts.filter(Boolean).length+' stops'})
          if(limit<b)frame=requestAnimationFrame(tick)
        }
        tick(start)
      }
      play.onclick=animate;animate()
    }
    element(body,'p',(schedule[city]?'KTMB timetable · 30 Dec 2026 · local time. +1 means next day.':'Estimate from replay trains. Missing services can limit coverage.')+' Includes waiting and assumes five minutes to change trains. For illustration only.','note')
  }
  fields.onchange=draw;draw()
  return ()=>cancelAnimationFrame(frame)
}
