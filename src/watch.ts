import type {Day,Run} from './engine.ts'
import type {ShowFeature} from './map-explore.ts'

const first=8*60,last=21*60,minutes=15
const bins=(last-first)/minutes
const fmt=(value:number)=>value.toLocaleString('en-US')
const clock=(time:number)=>String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time%60)).padStart(2,'0')

// Use the same arrival time and direction as the train renderer. These are
// platform events, so a transfer counts once on each train involved.
export function watchActivity(day:Day,runs:Run[]){
  const blank=()=>Array.from({length:bins},()=>new Float64Array(day.names.length))
  const on=blank(),off=blank()
  const total=new Float64Array(bins)
  let peak=0
  for(const r of runs){
    const ids=day.lines[r.line].ids
    for(let i=0;i<ids.length;i++){
      const k=Math.floor((r.start+i*r.step-first)/minutes)
      if(k<0||k>=bins)continue
      const id=ids[r.dir===1?i:ids.length-1-i]
      on[k][id]+=r.board[i]
      off[k][id]+=r.off[i]
      total[k]+=r.board[i]+r.off[i]
      peak=Math.max(peak,on[k][id]+off[k][id])
    }
  }
  // Only the display intensity eases between windows. The readout always
  // uses the exact counts for the marked interval, including any zeroes.
  const levels=day.names.map(()=>0)
  function sample(time:number){
    const pos=Math.max(0,Math.min(bins-1,(time-first)/minutes-.5))
    const a=Math.floor(pos),b=Math.min(bins-1,a+1)
    const t=pos-a,w=t*t*(3-2*t)
    for(let i=0;i<levels.length;i++){
      const v=(on[a][i]+off[a][i])*(1-w)+(on[b][i]+off[b][i])*w
      levels[i]=Math.sqrt(v/(peak||1))
    }
    return levels
  }
  // Integrate beats over each 15-minute interval. This keeps phase
  // continuous at a change of pace, including after a scrub.
  const busiest=Math.max(...total)||1
  const beats=[0]
  for(const volume of total)beats.push(beats.at(-1)!+minutes/2*(.36+.72*volume/busiest))
  function rhythm(time:number){
    const pos=Math.max(0,Math.min(bins,(time-first)/minutes))
    const i=Math.min(bins-1,Math.floor(pos))
    return (beats[i]+(pos-i)*(beats[i+1]-beats[i]))/.58
  }
  return {on,off,total,sample,rhythm}
}

// Stylized daylight for the 60-second film, independent of actual sunrise.
export function watchMoment(seconds:number,heartbeat:boolean){
  const time=Math.max(first,Math.min(last-.01,first+seconds*(heartbeat?2:(last-first)/60)))
  const dusk=Math.max(0,(time-16*60)/(last-16*60),(10*60-time)/120)
  const night=heartbeat?.65:dusk*dusk*(3-2*dusk)
  return {time,night,phase:seconds,heartbeat}
}

export function watch(panel:HTMLElement,day:Day,runs:Run[],mode:string,show:ShowFeature,initial?:number){
  const heartbeat=mode==='heartbeat'
  const duration=heartbeat?(last-first)/2:60
  const {on,off,total,sample,rhythm}=watchActivity(day,runs)
  if(!Math.max(...total)){
    panel.textContent='No modeled stops with passenger activity in this replay.'
    return ()=>{}
  }
  panel.className='watchPlayer'
  panel.innerHTML=`
    <div class="watchTop"><time></time><strong></strong></div>
    <div class="watchSeek">
      <div aria-hidden="true"></div>
      <input type="range" aria-label="Local replay time" min="480" max="1260" step="1">
    </div>
    <div class="watchEnds"><span>08:00</span><span>21:00</span></div>
    <div class="watchActions">
      <button type="button" data-play></button>
      <button type="button" data-restart>Restart</button>
      <button type="button" data-peak>Go to peak</button>
    </div>
    <p class="watchDetail"></p>
    <p class="note"></p>`
  const el=<T extends HTMLElement>(s:string)=>panel.querySelector<T>(s)!
  const clockFace=el('time'),section=el('strong'),detail=el('.watchDetail')
  const seek=el<HTMLInputElement>('input'),play=el('button[data-play]')
  const peak=el<HTMLButtonElement>('button[data-peak]'),restart=el('button[data-restart]')
  el('.note').textContent=heartbeat?
    'Tap a station to inspect its chart, then tap again to reset. The city beats faster as activity rises. Larger pulses mean more estimated boardings and exits in 15 minutes. Transfers count at both trains.':
    'A 60-second replay with stylized daylight. Bar heights show modeled boardings and exits per 15 minutes, including transfers.'
  const graph=el('.watchSeek div')
  const bars=Array.from(total,()=>{
    const bar=document.createElement('i')
    graph.append(bar)
    return bar
  })
  let second=initial===undefined?(heartbeat?30:0):(initial-first)*duration/(last-first),frame=0,previous=0,selected=-1,windowId=-1,minute=-1
  let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
  const focus:number[]=[]
  const volumes=total.slice()
  function chart(){
    for(let k=0;k<bins;k++)volumes[k]=selected<0?total[k]:on[k][selected]+off[k][selected]
    const high=Math.max(...volumes)
    bars.forEach((bar,k)=>bar.style.height=100*volumes[k]/(high||1)+'%')
    peak.disabled=!high
    peak.title=selected<0?'Busiest network interval':'Busiest interval at this station'
  }
  chart()
  function pick(id:number){
    selected=selected===id?-1:id
    chart()
    windowId=-1
    draw()
  }
  function draw(){
    const moment=watchMoment(second,heartbeat)
    const time=moment.time,k=Math.floor((time-first)/minutes)
    if(Math.floor(time)!==minute){
      minute=Math.floor(time)
      clockFace.textContent=clock(time)
      seek.value=String(minute)
      seek.setAttribute('aria-valuetext',clock(time))
    }
    if(k!==windowId){
      windowId=k
      bars.forEach((bar,i)=>bar.className=i===k?'current':i<k?'past':'')
      section.textContent=time<11*60?'Morning':time<14*60?'Midday':time<17*60?'Afternoon':time<19*60?'Evening':'Night'
      const start=first+k*minutes
      const period=clock(start)+'–'+clock(start+minutes)
      detail.textContent=period+' · '+(selected<0?fmt(total[k])+' estimated boardings + exits':
        fmt(on[k][selected])+' boarding · '+fmt(off[k][selected])+' exiting (est.)')
    }
    const caption=selected>=0?(day.english?.[selected]||day.names[selected]):clock(time)+' · '+section.textContent
    if(heartbeat){
      moment.phase=rhythm(time)
      const high=Math.max(...volumes)
      section.textContent=high?Math.round(100*volumes[k]/high)+'% of '+(selected<0?'city':'station')+' peak':'No activity'
    }
    show({watch:{...moment,levels:sample(time)},focus,caption,pick:heartbeat?pick:undefined})
  }
  function label(){
    play.textContent=playing?'Pause':second>=duration?'Replay':'Play'
  }
  function tick(now:number){
    if(!playing)return
    if(previous)second+=Math.max(0,now-previous)/1000
    previous=now
    if(second>=duration){
      if(heartbeat)second%=duration
      else{second=duration;playing=false;label()}
    }
    draw()
    if(playing)frame=requestAnimationFrame(tick)
  }
  function update(run:boolean,position=second){
    cancelAnimationFrame(frame)
    second=position
    previous=0
    playing=run
    draw();label()
    if(playing)frame=requestAnimationFrame(tick)
  }
  const seekTo=(time:number)=>update(false,(time-first)*duration/(last-first))
  seek.oninput=()=>seekTo(Number(seek.value))
  peak.onclick=()=>seekTo(first+volumes.indexOf(Math.max(...volumes))*minutes+minutes/2)
  restart.onclick=()=>update(true,0)
  play.onclick=()=>update(!playing,second>=duration?0:second)
  // A background tab should resume where the viewer stopped watching.
  function resetClock(){previous=0}
  document.addEventListener('visibilitychange',resetClock)
  update(playing)
  return ()=>{
    playing=false
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange',resetClock)
  }
}
