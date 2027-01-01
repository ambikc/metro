import {phase,type Day,type Run,type Point} from './engine.ts'
import {networkTracks} from './tracks.ts'
import {palette} from './lanes.ts'
import {theme} from './themes.ts'
import {sources as profileSources} from './profiles.ts'
import {watchActivity} from './watch.ts'

type Data={day:Day,runs:Run[]}
const timeLabel=(minute:number)=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(Math.floor(minute%60)).padStart(2,'0')
const format=(n:number)=>n.toLocaleString('en-US')
const sources:Record<string,string>={
  london:'TfL · London Datastore · DfT NaPTAN · OGL v2/v3',
  paris:'Île-de-France Mobilités · Licence Ouverte 2.0',
  tokyo:'Wikidata CC0',
  bay:'Provisional BART · CC BY · USDOT BTS · CC BY 3.0 US',
  shanghai:'Wikidata CC0',
  taipei:'Taipei Rapid Transit Corporation · OGDL 1.0',
  komuter:'KTMB · Ministry of Transport Malaysia · CC BY 4.0',
  utara:'KTMB · Ministry of Transport Malaysia · CC BY 4.0',
  hyderabad:'Fully modeled · Wikidata CC0',
  delhi:'Fully modeled · Wikidata CC0',
  mumbai:'Fully modeled · Wikidata CC0 · Approximate Line 2B positions',
  chennai:'Fully modeled · Wikidata CC0',
  bengaluru:'Fully modeled · Wikidata CC0'
}

// Each side has its own denominator. Keep counts as integers even though
// pulse sizes interpolate between windows to make playback smooth.
export function localProfile({day,runs}:Data){
  const {on,off,total,sample}=watchActivity(day,runs)
  const peak=Math.max(...total)
  const windows=Array.from(total,(sum,i)=>{
    let busiest=-1,activity=0,boarding=0
    for(let j=0;j<day.names.length;j++){
      boarding+=on[i][j]
      const events=on[i][j]+off[i][j]
      if(events>activity){busiest=j;activity=events}
    }
    return {boarding,exiting:sum-boarding,busiest,activity,share:peak?sum/peak:0}
  })
  return {sample,windows,peakMinute:peak?480+total.indexOf(peak)*15:null}
}

function painter(canvas:HTMLCanvasElement,{day,runs}:Data){
  const lines=networkTracks(day.lines)
  const tracks=lines.map((t,l)=>{
    const path=new Path2D()
    for(const [x,y] of t.p)path.lineTo(x,y)
    return {path,color:palette[day.lines[l].key]??theme.ink}
  })
  const positions:Point[]=[]
  day.lines.forEach((line,l)=>line.ids.forEach((id,i)=>{
    positions[id]??=lines[l].p[lines[l].indices[i]]
  }))
  const xs=positions.map(p=>p[0]),ys=positions.map(p=>p[1])
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
  const ctx=canvas.getContext('2d')!
  const base=document.createElement('canvas')
  const bg=base.getContext('2d')!
  const buckets:Array<Run[]>=Array.from({length:52},()=>[])
  for(const r of runs){
    const first=Math.max(0,Math.floor((r.start-480)/15))
    const last=Math.min(51,Math.floor((r.start+r.step*(r.load.length-1)+1-480)/15))
    for(let i=first;i<=last;i++)buckets[i].push(r)
  }
  let width=0,height=0,scale=1,rx=0,ry=0,dpr=1
  function size(){
    width=canvas.clientWidth;height=canvas.clientHeight
    dpr=Math.min(2,devicePixelRatio)
    base.width=canvas.width=Math.round(width*dpr)
    base.height=canvas.height=Math.round(height*dpr)
    scale=Math.max(.00001,Math.min((width-26)/Math.max(x1-x0,1),(height-26)/Math.max(y1-y0,1)))
    rx=(width-(x0+x1)*scale)/2;ry=(height-(y0+y1)*scale)/2
    bg.setTransform(dpr*scale,0,0,dpr*scale,dpr*rx,dpr*ry)
    bg.lineWidth=(width>320?2.25:1.55)/scale
    bg.lineJoin=bg.lineCap='round'
    for(const {path,color} of tracks){
      bg.strokeStyle=color
      bg.stroke(path)
    }
  }
  size()
  function draw(time:number,index:number,levels:number[],hub:number){
    if(!canvas.width||!canvas.height)return
    ctx.resetTransform()
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.globalAlpha=.77;ctx.drawImage(base,0,0);ctx.globalAlpha=1
    ctx.setTransform(dpr,0,0,dpr,rx*dpr,ry*dpr)
    const unit=width>320?1:.78
    ctx.fillStyle=theme.ink
    for(let i=0;i<positions.length;i++){
      const [x,y]=positions[i]
      const volume=levels[i]
      ctx.globalAlpha=.24+volume*.56
      ctx.beginPath();ctx.arc(x*scale,y*scale,(.85+volume*6)*unit,0,Math.PI*2);ctx.fill()
    }
    // Compact moving markers identify modeled trains, not passenger units.
    ctx.strokeStyle=theme.sheet
    ctx.lineWidth=1.1
    for(const r of buckets[index]){
      const state=phase(r,time)
      if(!state)continue
      const tr=lines[r.line]
      const i=r.dir===1?state.i:tr.stops.length-1-state.i
      const a=tr.stops[i],b=tr.stops[i+r.dir]??a
      const {x,y,r:angle}=tr.pose(a+(b-a)*state.travel)
      ctx.globalAlpha=state.opacity
      ctx.fillStyle=tracks[r.line].color
      ctx.beginPath()
      ctx.ellipse(x*scale,y*scale,3.7*unit,1.9*unit,angle,0,2*Math.PI)
      ctx.fill();ctx.stroke()
    }
    ctx.globalAlpha=1
    if(hub>=0){
      const [x,y]=positions[hub]
      ctx.strokeStyle=theme.ink
      ctx.lineWidth=1.6
      ctx.beginPath();ctx.arc(x*scale,y*scale,unit*10,0,2*Math.PI);ctx.stroke()
    }
  }
  return {draw,size}
}

export function twin(panel:HTMLElement,city:string,day:Day,runs:Run[],cities:Record<string,string>,load:(city:string)=>Promise<Data>){
  panel.className='twin'
  panel.innerHTML=`
    <div class="twinClock">
      <button data-twin-play></button><time></time>
      <input type="range" aria-label="Shared local time" min="480" max="1259" step="1">
      <span></span>
    </div>
    <div class="twinPair"></div>
    <p class="twinStatus" role="status"></p>
    <p class="note">Same local time in both networks. Each chart shows estimated boardings plus exits relative to that network’s busiest 15 minutes from 08:00 to 21:00. A transfer counts on both trains. The ring marks the busiest stop. Dates, scales and data coverage differ.</p>`
  const el=<T extends HTMLElement>(s:string)=>panel.querySelector<T>(s)!
  const clock=el('time'),period=el('.twinClock span'),play=el<HTMLButtonElement>('[data-twin-play]')
  const slider=el<HTMLInputElement>('input'),status=el('.twinStatus')
  let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
  let time=540,frame=0,prior=0,lastMinute=-1,closed=false
  function side(label:string){
    const root=document.createElement('div')
    root.className='twinSide'
    el('.twinPair').append(root)
    root.innerHTML=`<select></select><div class="twinBasis"></div>
      <canvas aria-hidden="true"></canvas>
      <div class="twinValue"><strong></strong> of peak</div>
      <div class="twinBars" aria-hidden="true"></div>
      <div class="twinNumbers"></div>
      <div class="twinStop"></div>
      <button data-twin-peak></button><div class="twinCredit"></div>`
    const select=root.querySelector('select')!
    select.ariaLabel=label+' network'
    for(const [key,name] of Object.entries(cities))select.add(new Option(name,key))
    const peak=root.querySelector<HTMLButtonElement>('button')!
    peak.hidden=true
    const bars=root.querySelector('.twinBars')!
    const count=root.querySelector('.twinNumbers')!,stop=root.querySelector('.twinStop')!
    const stat=root.querySelector('strong')!
    const basis=root.querySelector('.twinBasis')!,credit=root.querySelector('.twinCredit')!
    let paint:ReturnType<typeof painter>|undefined,profile:ReturnType<typeof localProfile>|undefined
    let names:string[]=[],key='',last=-1
    function set(id:string,data:Data){
      key=id;select.value=id;last=-1
      paint=painter(root.querySelector('canvas')!,data)
      names=data.day.names.map((name,i)=>data.day.english?.[i]||name)
      basis.textContent=(data.day.period||data.day.profile||(data.day.date==='model-2026-12'?'December 2026 · Fully modeled':data.day.date))+' · '+names.length+' stops'+(id!=='switzerland'&&(data.day.period||profileSources[id]?.estimate)?' · Estimated flows':'')
      const privateBengaluru=id==='bengaluru'&&!document.body.hasAttribute('data-online')
      credit.textContent=privateBengaluru?'BMRCL via Vonter · © OpenStreetMap contributors · ODbL':profileSources[id]?.estimate?.credits.join(' · ')??sources[id]??''
      profile=localProfile(data)
      const minute=profile.peakMinute
      peak.hidden=false
      peak.disabled=minute===null
      peak.textContent=minute===null?'No peak':'Peak '+timeLabel(minute)
      peak.onclick=()=>{if(minute!==null)seek(minute)}
      bars.replaceChildren(...profile.windows.map(w=>{
        const bar=document.createElement('i')
        bar.style.height=w.share*100+'%'
        return bar
      }))
    }
    function draw(i:number){
      if(!profile)return
      const w=profile.windows[i]
      paint!.draw(time,i,profile.sample(time),w.busiest)
      if(last===i)return
      if(last>=0)bars.children[last].className=''
      bars.children[i].className='current';last=i
      stat.textContent=profile.peakMinute===null?'—':Math.round(w.share*100)+'%'
      count.textContent=format(w.boarding)+' in · '+format(w.exiting)+' out'
      stop.textContent=w.busiest<0?'No modeled stops':names[w.busiest]+' · '+format(w.activity)
    }
    return {select,set,draw,key:()=>key,resize:()=>paint?.size()}
  }
  const left=side('Left'),right=side('Right')
  function draw(){
    const i=Math.floor((time-480)/15)
    if(lastMinute!==Math.floor(time)){
      lastMinute=Math.floor(time)
      slider.value=String(lastMinute)
      slider.ariaValueText=clock.textContent=timeLabel(time)
      period.textContent=timeLabel(480+i*15)+'–'+timeLabel(495+i*15)
    }
    left.draw(i);right.draw(i)
  }
  function tick(now:number){
    if(prior)time=480+(time-480+Math.min(250,now-prior)*.002)%780
    prior=now;draw()
    frame=requestAnimationFrame(tick)
  }
  function run(active:boolean){
    playing=active;prior=0;cancelAnimationFrame(frame)
    play.textContent=playing?'Pause':'Play'
    if(playing)frame=requestAnimationFrame(tick)
  }
  function seek(t:number){run(false);time=t;draw()}
  slider.oninput=()=>seek(+slider.value)
  play.onclick=()=>run(!playing)
  const initial={day,runs}
  left.set(city,initial)
  function enable(){
    for(const [side,other] of [[left,right],[right,left]]){
      side.select.disabled=false
      for(const opt of side.select.options)opt.disabled=opt.value===other.key()
    }
  }
  async function change(target:typeof left,id:string){
    const resume=playing
    run(false);left.select.disabled=right.select.disabled=play.disabled=slider.disabled=true
    target.select.value=id
    status.textContent='Preparing '+cities[id]+'…'
    try{
      const data=id===city?initial:await load(id)
      if(closed)return
      target.set(id,data)
      status.textContent=''
    }catch{
      if(closed)return
      target.select.value=target.key()
      status.textContent='Could not load '+cities[id]+'. Choose another network.'
    }
    enable();play.disabled=slider.disabled=false
    draw();run(resume)
  }
  left.select.onchange=()=>change(left,left.select.value)
  right.select.onchange=()=>change(right,right.select.value)
  const second=['bengaluru','bay',...Object.keys(cities)].find(k=>k!==city&&Object.hasOwn(cities,k))
  if(second)void change(right,second)
  else status.textContent='A second network is unavailable in this build.'
  // Resizing a paused comparison must repaint after both backing stores change.
  const resize=new ResizeObserver(()=>{left.resize();right.resize();draw()})
  resize.observe(panel)
  return ()=>{closed=true;cancelAnimationFrame(frame);resize.disconnect()}
}
