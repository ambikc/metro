import type {Day,Point} from './engine.ts'
import {palette,titles} from './lanes.ts'
import type {demand} from './demand.ts'

type Camera={x:number,y:number,scale:number}
type Track={p:Point[],indices:number[]}
type Flow=ReturnType<typeof demand>

// Index the exact, offset curves used to paint the bands. A bounding box
// per station pair keeps the detailed distance test local even on long lines.
export function segmentPicker(tracks:Track[]){
  const segments=tracks.flatMap(({indices,p},line)=>indices.slice(1).map((end,i)=>{
    const start=indices[i]
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
    for(let j=start;j<=end;j++){
      left=Math.min(left,p[j][0]);right=Math.max(right,p[j][0])
      top=Math.min(top,p[j][1]);bottom=Math.max(bottom,p[j][1])
    }
    return {line,i,start,end,left,right,top,bottom}
  }))
  return (x:number,y:number,radius:number,view:Camera)=>{
    const u=(x-view.x)/view.scale,v=(y-view.y)/view.scale,r=radius/view.scale
    let nearest:typeof segments[number]|undefined,best=r*r
    for(const s of segments){
      if(s.left>u+r||s.right<u-r||s.top>v+r||s.bottom<v-r)continue
      const p=tracks[s.line].p
      for(let j=s.start;j<s.end;j++){
        const a=p[j],b=p[j+1]
        const dx=b[0]-a[0],dy=b[1]-a[1]
        const t=Math.max(0,Math.min(1,((u-a[0])*dx+(v-a[1])*dy)/(dx*dx+dy*dy||1)))
        const d=(u-a[0]-dx*t)**2+(v-a[1]-dy*t)**2
        // At a crossing the last stroke is on top.
        if(d<=best){best=d;nearest=s}
      }
    }
    return nearest
  }
}

type Segment=NonNullable<ReturnType<ReturnType<typeof segmentPicker>>>
export function flowLabel(day:Day,flow:Flow,hour:number,{line,i}:Segment){
  const count=flow.hourly[hour]?.[line]?.[i]
  if(count===undefined)return
  const {ids,key}=day.lines[line]
  const name=(id:number)=>day.english?.[id]||day.names[id]
  const range=String(hour).padStart(2,'0')+':00–'+String(hour+1).padStart(2,'0')+':00'
  return (titles[key]||key)+' · '+name(ids[i])+' ↔ '+name(ids[i+1])+'\n'+
    range+' · '+count.toLocaleString('en-US')+' estimated '+(count===1?'rider':'riders')+' · directions combined'
}

export function flowHints(day:Day,tracks:Track[],camera:()=>Camera,getFlow:()=>Flow,getHour:()=>number){
  const pick=segmentPicker(tracks)
  const map=document.querySelector('main')!
  const annotations=document.querySelector<HTMLElement>('#annotations')!
  const tip=document.createElement('div')
  tip.id='flowTip'
  tip.hidden=true
  tip.style.cssText='position:fixed;z-index:2;pointer-events:none;white-space:pre-line;max-width:min(90vw,380px);background:var(--sheet);color:var(--type);border-left:5px solid;border-radius:10px;padding:8px 12px;box-shadow:0 4px 18px var(--shadow);font:600 12px/1.55 system-ui'
  map.append(tip)
  let frame=0,timeout=0,hover=false,x=0,y=0
  let last:Segment|undefined,hour=-1,shownX=NaN,shownY=NaN
  let scanned:Camera|undefined
  function clearFlow(){
    if(frame)cancelAnimationFrame(frame)
    if(timeout)clearTimeout(timeout)
    frame=timeout=0
    tip.hidden=true
    hover=false
    last=undefined;scanned=undefined
  }
  function flowAt(x:number,y:number,radius=9){
    const s=pick(x,y,radius,camera())
    return s&&flowLabel(day,getFlow(),getHour(),s)
  }
  function display(s:Segment,x:number,y:number){
    if(last!==s||hour!==getHour()){
      hour=getHour()
      const text=flowLabel(day,getFlow(),hour,s)
      if(!text){clearFlow();return false}
      last=s
      tip.textContent=text
      tip.style.borderLeftColor=palette[day.lines[s.line].key]
      tip.hidden=false
    }else if(x===shownX&&y===shownY)return true
    shownX=x;shownY=y
    tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,x-tip.offsetWidth/2))+'px'
    // Keep the readout toward the map center, clear of header controls
    // and playback chrome when the pointer is near the top or bottom.
    tip.style.top=(y<innerHeight*.46?y+20:y-20-tip.offsetHeight)+'px'
    return true
  }
  function showFlow(x:number,y:number,radius=16){
    clearFlow()
    const s=pick(x,y,radius,camera())
    if(!s)return false
    tip.setAttribute('role','status')
    if(!display(s,x,y))return false
    timeout=window.setTimeout(clearFlow,5000)
    return true
  }
  function scan(){
    frame=0
    if(map.inert||annotations.hidden)return clearFlow()
    // Give the station tooltip and direct station actions priority.
    const view=camera()
    if(scanned?.x===view.x&&scanned.y===view.y&&scanned.scale===view.scale&&
       x===shownX&&y===shownY&&hour===getHour()&&last)return
    scanned=view
    for(const {p,indices} of tracks)for(const j of indices){
      const [a,b]=p[j]
      if((view.x+a*view.scale-x)**2+(view.y+b*view.scale-y)**2<18**2)return clearFlow()
    }
    const s=pick(x,y,9,view)
    if(!s)return clearFlow()
    display(s,x,y)
  }
  map.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||e.buttons)return
    if((e.target as HTMLElement).closest('[data-station]'))return clearFlow()
    if(!hover){clearFlow();tip.removeAttribute('role');hover=true}
    x=e.clientX;y=e.clientY
    if(!frame)frame=requestAnimationFrame(scan)
  })
  map.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')clearFlow()})
  map.addEventListener('wheel',clearFlow,{passive:true})
  document.addEventListener('pointerdown',clearFlow)
  window.addEventListener('blur',clearFlow)
  window.addEventListener('resize',clearFlow)
  function refresh(){
    if(!last||frame)return
    if(map.inert||annotations.hidden){clearFlow();return}
    if(hover)scan()
    else if(hour!==getHour())clearFlow()
  }
  return {showFlow,clearFlow,flowAt,refresh}
}
