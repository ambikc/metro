import {isIndiaModel} from './india-model.ts'
import type {ShowFeature} from './map-explore.ts'
import {tripRows} from './engine.ts'
import type {Day} from './engine.ts'
import {paths,stopTrees} from './analysis.ts'
import {palette,titles} from './lanes.ts'

type Leg={line:number,start:number,end:number,toward:number}
type Beat={kind:'board'|'ride'|'change'|'alight',leg:number,stop:number,start:number,end:number}
type Journey={ids:number[],legs:Leg[],beats:Beat[],duration:number}
const xs=176,ys=72
const lane=(leg:number)=>82+leg%2*ys
const x=(stop:number)=>stop*xs
const smooth=(n:number)=>n*n*(3-2*n)
const clamp=(n:number)=>Math.min(1,Math.max(0,n))

// Use the existing shortest stop path. On a shared section stay on the
// service that follows the most consecutive edges of the chosen path.
export function journey(day:Day,ids:number[]):Journey{
  if(ids.length<2)throw Error('Choose two connected stops')
  const legs:Leg[]=[],beats:Beat[]=[]
  let duration=0
  function beat(kind:Beat['kind'],leg:number,stop:number,seconds:number){
    beats.push({kind,leg,stop,start:duration,end:duration+seconds})
    duration+=seconds
  }
  for(let start=0;start<ids.length-1;){
    let best:Leg|undefined
    for(let line=0;line<day.lines.length;line++){
      const stops=day.lines[line].ids
      const i=stops.indexOf(ids[start]),dir=stops.indexOf(ids[start+1])-i
      if(i<0||Math.abs(dir)!==1)continue
      let end=start
      while(end<ids.length-1&&stops[i+dir*(end+1-start)]===ids[end+1])end++
      if(end>start&&(!best||end>best.end))best={line,start,end,toward:stops[dir>0?stops.length-1:0]}
    }
    if(!best)throw Error('Missing station connection')
    const leg=legs.length
    legs.push(best)
    beat(leg?'change':'board',leg,start,leg?3.1:2)
    for(;start<best.end;start++)beat('ride',leg,start,1.65)
  }
  beat('alight',legs.length-1,ids.length-1,1.8)
  return {ids,legs,beats,duration}
}

export function storyPairs(day:Day,city:string){
  if((!day.trips.length&&!day.packed?.length)||(isIndiaModel(city)&&!day.entries))return
  const matrix=day.names.map(()=>new Float64Array(day.names.length))
  for(const [,a,b,n] of tripRows(day))matrix[a][b]+=n
  return matrix
}

// Prefer a short introductory story with a change and observed demand.
// A preview without pair observations selects by topology alone.
export function suggestions(day:Day,city:string,initial?:[number,number]){
  const routes=paths(day),counts=storyPairs(day,city)
  // A map selection wins even if another pair has stronger demand.
  // Keep the directed endpoints and let choose() honor reduced motion.
  if(initial&&initial[0]!==initial[1]&&routes[initial[0]]?.[initial[1]]){
    return {routes,counts,origin:initial[0],destination:initial[1]}
  }
  let best=-Infinity,origin=-1,destination=-1
  const memberships=day.names.map((_,i)=>day.lines.filter(l=>l.ids.includes(i)))
  const tree=stopTrees(day)
  day.names.forEach((_,a)=>{
    const {distance}=tree(a)
    for(let b=0;b<distance.length;b++){
      if(!distance[b])continue
      // Empty pairs cannot score more than 30.
      const n=counts?.[a][b]??0
      if(!n&&best>30)continue
      const direct=memberships[a].some(l=>l.ids.includes(b))
      const score=(n?100:0)+(direct?0:30)+Math.log1p(n)-Math.abs(distance[b]-8)*.8
      if(score>best){best=score;origin=a;destination=b}
    }
  })
  return {routes,counts,origin,destination}
}

export function stories(root:HTMLElement,day:Day,city:string,show?:ShowFeature,initial?:[number,number]):()=>void{
  const {routes,counts,origin,destination}=suggestions(day,city,initial)
  if(origin<0){root.textContent='No connected stations available.';return ()=>root.replaceChildren()}
  root.innerHTML=`<div class="mapOnly routeTip" data-pick></div><div class="fields">

    <label>A · Origin<select aria-label="Origin"></select></label>
    <label>B · Destination<select aria-label="Destination"></select></label>
  </div>
  <div data-caption class="note" style="margin:9px 0"></div>
  <div class="journeyStep">
    <div style="padding:14px 16px 0;min-height:90px">
      <small></small>
      <div data-action></div>
    </div>
    <svg role="img" style="display:block;width:100%;height:clamp(186px,29dvh,238px);mask-image:linear-gradient(to right,transparent,black 10%,black 90%,transparent)" preserveAspectRatio="xMidYMid meet">
      <g data-track></g><g data-train></g>
      <circle data-rider r="7" fill="#26251f" stroke="#fffaf0" stroke-width="2.5"/>
    </svg>
  </div>
  <div style="display:flex;align-items:center;gap:6px;margin:10px 0">
    <button type="button" class="primaryAction" style="min-width:76px;padding:10px">Play</button>
    <input type="range" min="0" step="0.01" value="0" aria-label="Journey progress">
    <button type="button" style="padding:10px">Reset</button>
  </div>
  <div data-chapters style="display:flex;gap:5px;flex-wrap:wrap"></div>
  <p class="note">The moving dot represents one example traveler. No individual is tracked. Routes use the fewest stops in this map. Changes and timing are modeled.</p>`
  const prompt=root.querySelector<HTMLElement>('[data-pick]')!
  let pending=-1
  let colors:string[]=[],transfers:number[]=[]
  function pick(id:number){
    if(pending<0){
      pause();pending=id
      prompt.textContent='A · '+name(id)+' — tap a different station for B'
      const cancel=document.createElement('button')
      cancel.textContent='Cancel'
      cancel.onclick=choose
      prompt.append(' ',cancel)
      root.classList.add('choosingEnd')
      show?.({origin:id,pick,caption:'A · '+name(id)+' → Choose B'})
      return
    }
    if(pending===id)return
    if(!routes[pending][id]){
      show?.({origin:pending,pick,caption:'No connecting route. Choose another station.'})
      return
    }
    from.value=String(pending)
    to.value=String(id)
    choose()
  }
  const [from,to]=root.querySelectorAll('select')
  const [play,reset]=root.querySelectorAll('button')
  const progress=root.querySelector('input')!
  const svg=root.querySelector('svg')!
  const track=svg.querySelector<SVGGElement>('[data-track]')!
  const train=svg.querySelector<SVGGElement>('[data-train]')!
  const rider=svg.querySelector<SVGCircleElement>('circle')!
  const chapters=root.querySelector<HTMLElement>('[data-chapters]')!
  const heading=root.querySelector('small')!,action=root.querySelector<HTMLElement>('[data-action]')!
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const name=(i:number)=>day.english?.[i]||day.names[i]
  const sorted=day.names.map((_,i)=>i).sort((a,b)=>name(a).localeCompare(name(b)))
  for(const id of sorted){
    from.add(new Option(name(id),String(id)))
    to.add(new Option(name(id),String(id)))
  }
  from.value=String(origin);to.value=String(destination)
  let story:Journey,time=0,frame=0,last=0,current=-1,half=320
  const ns='http://www.w3.org/2000/svg'
  function draw(parent:SVGElement,tag:string,attrs:Record<string,string|number>){
    const el=document.createElementNS(ns,tag)
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value))
    parent.append(el)
    return el
  }
  for(let k=-1;k<=1;k++){
    const left=k*38-17
    draw(train,'rect',{x:left,y:-10,width:34,height:20,rx:5,fill:'currentColor',stroke:'#322e24','stroke-width':1.1})
    for(let j=0;j<3;j++)draw(train,'rect',{x:left+4+j*9,y:-5,width:7,height:8,rx:1.6,fill:'#fffaf0'})
  }
  const key=(leg:number)=>day.lines[story.legs[leg].line].key
  function layout(){
    track.replaceChildren()
    const {ids,legs}=story
    for(let i=0;i<ids.length;i++)draw(track,'line',{x1:x(i),x2:x(i),y1:0,y2:236,stroke:'#e7ddc7'})
    legs.forEach(({start,end},leg)=>{
      const y=lane(leg),color=palette[key(leg)]
      draw(track,'line',{x1:x(start),x2:x(end),y1:y,y2:y,stroke:color,'stroke-width':9,'stroke-linecap':'round'})
      if(leg)draw(track,'line',{x1:x(start),x2:x(start),y1:lane(leg-1),y2:y,stroke:'#807560','stroke-width':3,'stroke-dasharray':'4 5'})
      for(let i=start;i<=end;i++){
        const hub=i===start||i===end
        draw(track,'circle',{cx:x(i),cy:y,r:hub?9:6,fill:'#fffaf0',stroke:hub?'#2a2a22':color,'stroke-width':3})
        if(leg&&i===start)continue
        const above=leg%2===0
        const label=draw(track,'text',{x:x(i),y:above?25:209,'text-anchor':'middle',fill:'#38352c','font-weight':hub?700:500,'font-size':14})
        const text=name(ids[i])
        // Split long names on word boundaries and fit remaining long strings.
        const words=text.split(' ')
        const lines=[words.shift()!]
        for(const word of words){
          if(lines.length===1&&lines[0].length+word.length>16)lines.push(word)
          else lines[lines.length-1]+=' '+word
        }
        for(let n=0;n<lines.length;n++){
          const span=draw(label,'tspan',{x:x(i),dy:n?17:0})
          span.textContent=lines[n]
          if((span as SVGTSpanElement).getComputedTextLength()>158){
            span.setAttribute('textLength','158');span.setAttribute('lengthAdjust','spacingAndGlyphs')
          }
        }
      }
    })
    chapters.replaceChildren()
    for(const [i,b] of story.beats.entries()){
      if(b.kind==='ride')continue
      const button=document.createElement('button')
      button.type='button'
      button.style.cssText='font-size:12px;padding:7px 10px;border-radius:10px;border-left:5px solid '+palette[key(b.leg)]
      button.textContent=b.kind==='alight'?'Alight':(b.kind==='board'?'Board ':'Change to ')+titles[key(b.leg)]
      button.textContent+=' · '+name(ids[b.stop])
      button.title=name(ids[b.stop])+(b.kind==='alight'?'':' · Toward '+name(legs[b.leg].toward))
      button.dataset.beat=String(i)
      button.onclick=()=>{pause();time=b.start;paint()}
      chapters.append(button)
    }
  }
  function paint(){
    const {beats,ids}=story
    const index=time>=story.duration?beats.length-1:beats.findIndex(b=>time<b.end)
    const {kind,leg,stop,start,end}=beats[index]
    const t=clamp((time-start)/(end-start)),move=smooth(clamp((t-.06)/.8))
    if(pending<0)show?.({route:ids,colors,transfers,pick,step:stop,progress:kind==='ride'?move:0,focus:ids,
      caption:kind==='ride'?name(ids[stop])+' → '+name(ids[stop+1]):
        (kind==='change'?'Change to '+titles[key(leg)]+' at ':kind==='board'?'Board '+titles[key(leg)]+' at ':'Arrive at ')+name(ids[stop])})
    const tx=x(stop)+(kind==='ride'?move*xs:0)
    const previous=kind==='change'&&t<.5
    const y=lane(leg),old=previous?lane(leg-1):y
    const lift=21
    let dot=y-lift,alpha=1
    if(kind==='board')dot=y-lift*smooth(clamp((t-.25)*2))
    if(kind==='alight'){
      dot=y-lift*(1-smooth(clamp(t*2)))
      alpha=1-clamp((t-.55)*3)
    }
    if(kind==='change'){
      const before=lane(leg-1)
      dot=before-lift*(1-smooth(clamp(t*5)))+(y-before)*smooth(clamp((t-.2)/.55))-lift*smooth(clamp((t-.75)*5))
      alpha=previous?1-clamp((t-.2)*4):clamp((t-.5)*4)
    }
    track.setAttribute('transform','translate('+(half-tx)+' 0)')
    train.setAttribute('transform','translate('+half+' '+(old-lift)+')')
    train.setAttribute('opacity',String(alpha))
    train.style.color=palette[key(previous?leg-1:leg)]
    rider.setAttribute('cx',String(half));rider.setAttribute('cy',String(dot))
    progress.value=String(time)
    if(current!==index){
      current=index
      const line=titles[key(leg)]
      heading.textContent=(kind==='ride'?line+' · '+(stop+1)+' of '+(ids.length-1):kind==='board'?'Board '+line:kind==='change'?'Change to '+line:'Alight')
      action.textContent=kind==='ride'?'Next · '+name(ids[stop+1]):name(ids[stop])
      svg.setAttribute('aria-label',heading.textContent+' · '+action.textContent)
      progress.setAttribute('aria-valuetext',svg.getAttribute('aria-label')!)
      for(const button of chapters.querySelectorAll('button')){
        const b=beats[Number(button.dataset.beat)]
        const selected=b.leg===leg&&(b.kind==='alight')===(kind==='alight')
        button.setAttribute('aria-current',String(selected))
      }
    }
  }
  function pause(){
    cancelAnimationFrame(frame);frame=0;last=0
    play.textContent=time>=story.duration?'Replay':'Play'
  }
  function animate(now:number){
    if(last)time=Math.min(story.duration,time+Math.min(.15,(now-last)/1000))
    last=now;paint()
    if(time>=story.duration)pause()
    else frame=requestAnimationFrame(animate)
  }
  function start(){
    if(time>=story.duration)time=0
    play.textContent='Pause';frame=requestAnimationFrame(animate)
  }
  function resize(){
    half=118*svg.clientWidth/(svg.clientHeight||236)
    svg.setAttribute('viewBox','0 0 '+half*2+' 236')
    paint()
  }
  function choose(){
    pending=-1
    root.classList.remove('choosingEnd')
    prompt.textContent='Tap a start station, then an end station. Follow the orange dot. Dark rings mark transfers.'
    const a=Number(from.value)
    for(const option of to.options)option.disabled=Number(option.value)===a||!routes[a][Number(option.value)]
    if(to.selectedOptions[0]?.disabled)to.value=Array.from(to.options).find(o=>!o.disabled)!.value
    const b=Number(to.value)
    story=journey(day,routes[a][b]!)
    colors=story.legs.flatMap(l=>Array(l.end-l.start).fill(palette[day.lines[l.line].key]))
    transfers=story.legs.slice(1).map(l=>story.ids[l.start])
    time=0;current=-1;pause()
    progress.max=String(story.duration)
    const changes=story.legs.length-1
    const count=counts?.[a][b]
    const evidence=count===undefined?'No observed pair data':count?count.toLocaleString('en-US')+(day.period||day.profile?' estimated trips · '+(day.period||day.profile):' trips in this direction on '+day.date):'No matching trips in this extract'
    root.querySelector('[data-caption]')!.textContent=evidence+' · '+(story.ids.length-1)+' stops · '+(changes?changes+' change'+(changes===1?'':'s'):'Direct')
    layout();resize()
    if(!reduced.matches)start()
  }
  from.onchange=to.onchange=choose
  progress.oninput=()=>{time=Math.min(+progress.value,story.duration);pause();paint()}
  play.onclick=()=>frame?pause():start()
  reset.onclick=()=>{time=0;pause();paint()}
  choose()
  if(initial&&(initial[0]!==origin||initial[1]!==destination)&&routes[initial[0]]){
    pick(initial[0])
    if(initial[0]!==initial[1])prompt.prepend('No connecting route. ')
  }
  const observer=new ResizeObserver(resize)
  observer.observe(svg)
  return ()=>{pause();observer.disconnect();root.replaceChildren()}
}
