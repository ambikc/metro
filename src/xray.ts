import {showStationLevel} from './station-level.ts'
import {dwell,ease,type Day,type Run} from './engine.ts'
import {titles,palette} from './lanes.ts'
import {theme,gateColor,passengerColors} from './themes.ts'
import {element,selectField,format,type Choice} from './insights/controls.ts'
import type {ShowFeature} from './map-explore.ts'

type Call={line:number,dir:number,at:number,on:number,off:number,first:boolean,last:boolean}
type Walk={from:Call,to:Call,count:number}
export function junctions(day:Day,runs:Run[]){
  const hubs=day.names.map((_,id)=>({
    id,lines:day.lines.flatMap((l,i)=>l.ids.includes(id)?[i]:[]),
    calls:[] as Call[],walks:[] as Walk[],activity:0,changes:0
  }))
  const stops=new Map<number,Call[]>()
  for(const r of runs){
    const ids=day.lines[r.line].ids
    const calls:Call[]=[]
    stops.set(r.index,calls)
    for(let i=0;i<ids.length;i++){
      const hub=hubs[ids[r.dir===1?i:ids.length-1-i]]
      if(hub.lines.length<2)continue
      const call={line:r.line,dir:r.dir,at:r.start+i*r.step,on:r.board[i],off:r.off[i],first:i===0,last:i===ids.length-1}
      calls[i]=call
      hub.calls.push(call)
      hub.activity+=call.on+call.off
    }
  }
  for(const r of runs)for(const c of r.connections){
    const ids=day.lines[r.line].ids
    const hub=hubs[ids[r.dir===1?c.from:ids.length-1-c.from]]
    if(hub.lines.length<2)continue
    const from=stops.get(r.index)![c.from],to=stops.get(c.next)![c.to]
    hub.walks.push({from,to,count:c.count})
    hub.changes+=c.count
  }
  return hubs.filter(h=>h.calls.length).sort((a,b)=>b.changes-a.changes||b.activity-a.activity)
}

type Hub=ReturnType<typeof junctions>[number]
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const clock=(t:number)=>[Math.floor(t/60)%24,Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
const busy=(call:Call)=>call.on+call.off
export function highlight(hub:Hub,t:number){
  // Prefer a connection near the current playhead. On networks without
  // linked trips, pick a busy call and never infer a transfer.
  const score=(at:number,n:number)=>Math.log(1+n)-Math.abs(at-t)/12
  const walk=hub.walks.reduce<Walk|undefined>((best,w)=>!best||score(w.from.at,w.count)>score(best.from.at,best.count)?w:best,undefined)
  const call=walk?.from??hub.calls.reduce((a,b)=>score(a.at,busy(a))>=score(b.at,busy(b))?a:b)
  return {call,walk}
}

export function xray(panel:HTMLElement,day:Day,runs:Run[],show:ShowFeature,selected:number,time:number,city:string){
  const hubs=junctions(day,runs)
  if(!hubs.length){panel.append('No shared stations with train calls on this network.');return}
  const name=(id:number)=>day.english?.[id]||day.names[id]
  let hub=hubs.find(h=>h.id===selected)??hubs[0]
  const choices=hubs.map(({id}):Choice=>[id,name(id)]).sort((a,b)=>a[1].localeCompare(b[1]))
  const picker=selectField(element(panel,'div','','fields'),'Interchange',choices,hub.id)
  const level=element(panel,'div','','station-level')
  const card=element(panel,'div','','xrayCard')
  const route=element(card,'div','','xrayRoute')
  const stats=element(card,'div','','xrayStats')
  const replay=element(panel,'div','','xrayReplay')
  const detail=element(replay,'div','','xrayStatus')
  const slider=element(replay,'input')
  slider.type='range';slider.min='0';slider.max='1000';slider.ariaLabel='Station replay'
  const bar=element(panel,'div','','pair xrayActions')
  const play=element(bar,'button'),collapse=element(bar,'button','Choose on map')
  const note=element(panel,'p','','note xrayNote')
  function service(line:number){
    const tag=element(route,'span',titles[day.lines[line].key])
    tag.style.setProperty('--service',palette[day.lines[line].key])
  }
  function metric(count:number,label:string){
    const cell=element(stats,'div')
    element(cell,'strong',format(count))
    element(cell,'span',label)
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let playing=!reduced,frame=0,previous=0,progress=0,open=true
  let clip=highlight(hub,time)
  function choose(id:number){
    const next=hubs.find(h=>h.id===id)
    if(!next){note.textContent=name(id)+' has no shared platform view. Choose a highlighted interchange.';return}
    hub=next;picker.value=String(id);clip=highlight(hub,time)
    progress=reduced?(clip.walk?.22:.43):0
    open=true;previous=0
    const {call,walk}=clip
    showStationLevel(level,city,day.names[id])
    card.hidden=false
    route.replaceChildren()
    stats.replaceChildren()
    service(call.line)
    if(walk){
      element(route,'b','→')
      service(walk.to.line)
      metric(walk.count,'modeled transfers')
      metric(hub.changes,'at station all day')
    }else{
      element(route,'small','Estimated riders')
      metric(call.off,'getting off')
      metric(call.on,'boarding')
    }
    note.textContent=walk?'The ring follows one rider between these trains. Waits are compressed and platforms are illustrative.':
      'No linked transfers are modeled here. The ring follows one rider on an illustrative platform.'
    update()
  }
  function fold(){
    if(!open){choose(hub.id);return}
    open=false;cancelAnimationFrame(frame)
    collapse.textContent='Reopen station'
    play.disabled=slider.disabled=true
    card.hidden=true
    note.textContent='Tap a highlighted station to open its services.'
    detail.textContent='Choose an interchange'
    show({focus:hubs.map(h=>h.id),counts:day.names.map((_,id)=>hubs.some(h=>h.id===id)?1:0),pick:choose,caption:'Choose an interchange'})
  }
  function update(){
    cancelAnimationFrame(frame)
    const {call,walk}=clip
    const end=walk?.to.at??call.at
    const t=call.at+(walk?(progress<.3?progress*6-1:progress<.7?dwell+(progress-.3)/.4*(end-call.at-dwell):end-call.at+(progress-.7)*6):progress*2.8-1)
    const state=t<call.at?'Arriving':t<call.at+dwell*.46?'Getting off':
      walk&&t<end?'Changing platforms':t<end+dwell?'Boarding':'Departing'
    const status=clock(t)+' · '+state
    if(slider.getAttribute('aria-valuetext')!==status||slider.disabled){
      detail.replaceChildren()
      element(detail,'time',clock(t))
      element(detail,'strong',state)
      slider.setAttribute('aria-valuetext',status)
    }
    slider.value=String(Math.round(progress*1000))
    play.disabled=slider.disabled=false
    const action=playing?'Pause':progress>=1?'Replay':'Play'
    if(play.textContent!==action)play.textContent=action
    if(collapse.textContent!=='Choose on map')collapse.textContent='Choose on map'
    show({focus:[hub.id],caption:name(hub.id)+' · Schematic',cutaway:{
      fold,draw:(ctx,w,h,k)=>drawLevels(ctx,w,h,k,day,hub,t,call,walk)
    }})
    if(playing)frame=requestAnimationFrame(tick)
  }
  function tick(now:number){
    if(previous)progress=Math.min(1,progress+Math.min(100,now-previous)/(clip.walk?16000:9000))
    previous=now
    if(progress===1)playing=false
    update()
  }
  play.onclick=()=>{if(progress===1)progress=0;playing=!playing;previous=0;update()}
  slider.oninput=()=>{playing=false;progress=Number(slider.value)/1000;update()}
  collapse.onclick=fold
  picker.onchange=()=>choose(Number(picker.value))
  choose(hub.id)
  return ()=>cancelAnimationFrame(frame)
}

function drawLevels(ctx:CanvasRenderingContext2D,w:number,h:number,k:number,day:Day,hub:Hub,t:number,call:Call,walk?:Walk){
  const gap=Math.min(190,(h-84)/hub.lines.length)
  const unit=Math.min(1.5,w/480,gap/105)
  const y=(line:number)=>h*.47+(hub.lines.indexOf(line)-(hub.lines.length-1)/2)*gap*k
  const color=(line:number)=>palette[day.lines[line].key]
  ctx.save()
  ctx.globalAlpha=k*.96;ctx.fillStyle=theme.map;ctx.fillRect(0,0,w,h)
  ctx.translate(w/2,0)
  ctx.globalAlpha=k
  function box(x:number,y:number,width:number,height:number,r:number,fill:string){
    ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,width,height,r);ctx.fill()
  }
  function dot(x:number,y:number,r:number,fill:string,ring=false){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()
    if(ring){
      ctx.beginPath();ctx.arc(x,y,Math.max(6,r+2),0,Math.PI*2)
      ctx.lineWidth=4;ctx.strokeStyle=theme.sheet;ctx.stroke()
      ctx.lineWidth=2;ctx.strokeStyle=theme.ink;ctx.stroke()
    }
  }
  for(const line of hub.lines){
    ctx.save()
    ctx.translate(0,y(line));ctx.transform(unit,-.14*unit,.4*unit,unit,0,0)
    const paint=color(line)
    box(-200,-34,400,80,19,theme.link)
    box(-200,-40,400,80,19,theme.sheet)
    for(const dir of [-1,1]){
      box(-202,dir*23-5,404,10,5,theme.guide)
      box(-202,dir*23-1,404,2,1,paint)
    }
    // Platform edge markings stay behind the moving passengers.
    for(const side of [-1,1]){
      for(let x=-184;x<184;x+=8)box(x,side*12,4,1.5,.75,theme.link)
    }
    box(-188,-9,5,18,2,paint)
    ctx.fillStyle=theme.ink;ctx.font='bold 15px system-ui';ctx.textAlign='left'
    ctx.fillText(titles[day.lines[line].key],-176,5,120)
    for(const c of hub.calls){
      if(c.line!==line)continue
      const dt=t-c.at
      if(dt< -1||dt>dwell+1)continue
      const x=c.dir*303*(c.first&&dt<0?0:c.last&&dt>dwell?0:clamp(dt-dwell)**2-clamp(-dt)**2)
      const lane=c.dir*23
      ctx.save()
      ctx.beginPath();ctx.rect(-200,-36,400,72);ctx.clip()
      ctx.globalAlpha=k*(c.first&&dt<0?1+dt:c.last&&dt>dwell?1+dwell-dt:1)
      for(let i=0;i<6;i++){
        const a=x-96+i*32
        box(a,lane-8,30,16,4,paint)
        for(let j=0;j<4;j++)box(a+3+j*6.5,lane-4,4.5,6,1,'#ffffffce')
      }
      ctx.restore()
      if(dt>=0&&dt<=dwell){
        const exit=dt<dwell*.46,n=exit?c.off:c.on
        const phase=exit?dt/(dwell*.46):(dwell-dt)/(dwell*.54)
        for(let i=0;i<Math.min(24,n);i++){
          const u=ease(clamp(phase*1.3-i%4*.1))
          dot(-40+(i%12)*12,lane*(1-u)+Math.floor(i/12)*6,2.4,passengerColors[gateColor(exit)],!walk&&c===call&&i===0&&(call.off?exit:!exit))
        }
      }
    }
    ctx.restore()
  }
  if(walk){
    const a=y(call.line),b=y(walk.to.line)
    const at=call.at+dwell*.46,until=walk.to.at+dwell*.46
    const phase=clamp((t-at)/(until-at))
    const path=(u:number)=>[unit*66*Math.sin(u*Math.PI),a+(b-a)*u]
    ctx.beginPath()
    for(let i=0;i<=40;i++){const [x,v]=path(i/40);ctx.lineTo(x,v)}
    ctx.strokeStyle=theme.link;ctx.lineWidth=14*unit;ctx.stroke()
    ctx.strokeStyle=theme.sheet;ctx.lineWidth=10*unit;ctx.stroke()
    ctx.setLineDash([3*unit,5*unit])
    ctx.strokeStyle=theme.accent;ctx.lineWidth=1.6*unit;ctx.stroke()
    ctx.setLineDash([])
    for(const v of [a,b])dot(0,v,4*unit,theme.accent)
    if(t>=call.at&&t<at||t>until&&t<=walk.to.at+dwell){
      const exit=t<at
      const c=exit?call:walk.to
      const remaining=exit?1-ease((t-c.at)/(dwell*.46)):ease((t-until)/(dwell*.54))
      const shift=remaining*23*unit*c.dir
      dot(.4*shift,y(c.line)+shift,6,'#ffa51f',true)
    }
    if(t>=at&&t<=until){
      for(let i=Math.min(16,walk.count)-1;i>=0;i--){
        const u=clamp(phase+Math.sin(Math.PI*phase)*(i%2?1:-1)*i*.018)
        const [x,v]=path(u)
        dot(x,v,i===0?6:3,'#ffa51f',i===0)
      }
    }
  }
  ctx.restore()
}
