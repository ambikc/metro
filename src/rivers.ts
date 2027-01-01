import type {ShowFeature} from './map-explore.ts'
import {tripRows} from './engine.ts'
import {stopTrees} from './analysis.ts'
import type {Day,Point} from './engine.ts'
import {track} from './tracks.ts'
import {palette,titles} from './lanes.ts'

type Edge={a:number,b:number,keys:string[],points:Point[]}
const total=(v:Float64Array,i:number)=>v[2*i]+v[2*i+1]
const fmt=(n:number)=>n.toLocaleString('en-US')

// Each physical station pair has two consecutive counters, even on shared
// corridors. Slot zero follows the first line's order. Slot one is its reverse.
export function riverData(day:Day,withinLine=false){
  const edges:Edge[]=[]
  const n=day.names.length
  const slots=new Map<number,number>()
  for(const line of day.lines){
    const {p,stops}=track(line)
    let start=0,distance=0
    for(let j=1;j<line.ids.length;j++){
      const a=line.ids[j-1],b=line.ids[j]
      let end=start
      while(end+1<p.length&&distance<stops[j]-1e-6){
        end++
        distance+=Math.hypot(p[end][0]-p[end-1][0],p[end][1]-p[end-1][1])
      }
      const old=slots.get(a*n+b)
      if(old===undefined){
        slots.set(a*n+b,2*edges.length)
        slots.set(b*n+a,2*edges.length+1)
        edges.push({a,b,keys:[line.key],points:p.slice(start,end+1)})
      }else edges[Math.floor(old/2)].keys.push(line.key)
      start=end
    }
  }
  const tree=stopTrees(day)
  const parents:Int32Array[]=[]
  const routes=new Map<number,number[]>()
  // The Indian illustrative models count boardings on one line. A
  // shortcut via a different line would fabricate extra transfers.
  if(withinLine){
    for(const [line,{ids}] of day.lines.entries()){
      for(let i=0;i<ids.length;i++)for(let j=0;j<ids.length;j++){
        const step=Math.sign(j-i),route:number[]=[]
        for(let k=i;k!==j;k+=step)route.push(slots.get(ids[k]*n+ids[k+step])!)
        const key=((day.tripLines?line:0)*n+ids[i])*n+ids[j]
        if(!routes.has(key))routes.set(key,route)
      }
    }
  }
  const hours=[...new Set(day.hours??day.trips.map(t=>t[0]))].sort((a,b)=>a-b)
  const blank=()=>new Float64Array(edges.length*2)
  const byHour=new Map(hours.map(h=>[h,blank()]))
  const daily=blank()
  let row=0
  for(const [h,a,b,count] of tripRows(day)){
    const counters=byHour.get(h)
    if(!counters||!day.names[a]||!day.names[b]||!Number.isSafeInteger(count)||count<0)throw Error('Invalid river demand')
    if(withinLine){
      const line=day.tripLines?.[row++]??0
      const route=routes.get((line*n+a)*n+b)
      if(!route)throw Error('Invalid river demand')
      for(const index of route)counters[index]+=count
    }else{
      const parent=parents[a]??=tree(a).parent
      if(parent[b]<0)throw Error('Invalid river demand')
      for(let to=b;to!==a;to=parent[to])counters[slots.get(parent[to]*n+to)!]+=count
    }
  }
  let hourlyPeak=0,dailyPeak=0
  for(const counters of byHour.values()){
    for(let i=0;i<edges.length;i++){
      daily[2*i]+=counters[2*i]
      daily[2*i+1]+=counters[2*i+1]
      hourlyPeak=Math.max(hourlyPeak,total(counters,i))
      dailyPeak=Math.max(dailyPeak,total(daily,i))
    }
  }
  return {edges,hours,daily,byHour,hourlyPeak,dailyPeak}
}

// A station opens its busiest adjacent segment. A second tap cycles its
// branches in demand order, or selects the link between neighboring taps.
export function stationSegment(edges:Edge[],counts:Float64Array,id:number,last=-1,current=-1){
  const touching=edges.flatMap((e,i)=>e.a===id||e.b===id?[i]:[])
  if(!touching.length)return -1
  touching.sort((a,b)=>total(counts,b)-total(counts,a))
  if(last===id)return touching[(touching.indexOf(current)+1)%touching.length]
  return touching.find(i=>edges[i].a===last||edges[i].b===last)??touching[0]
}

export function rivers(root:HTMLElement,day:Day,city:string,show?:ShowFeature,initial=-1):()=>void{
  const model=!!day.tripLines
  const basis=day.profile?'Estimated start':model?'Illustrative boarding':city==='komuter'||city==='utara'?'Transaction':city==='shanghai'?'Inferred entry':'Exit'
  const {edges,hours,daily,byHour,hourlyPeak,dailyPeak}=riverData(day,model)
  if(!edges.length||!hours.length||!dailyPeak){
    root.textContent='No journeys between stations for this selection.'
    return ()=>{}
  }
  root.innerHTML=`
    <p class="mapOnly routeTip">Wider lines mean more estimated riders. Dashes show the busier direction. Tap a line or station to inspect a segment.</p>
    <p style="margin:0 0 12px" data-basis></p>
    <div style="display:flex;align-items:end;flex-wrap:wrap;gap:8px">
      <div class="fields" style="grid-template-columns:1fr;flex:1;min-width:135px">
        <label>${basis} hour<select id="riverHour"></select></label>
      </div>
      <button type="button" id="riverPlay">Play hours</button>
    </div>
    <div class="riverInset" style="background:#f8f0dc;border-radius:18px;margin:12px 0;overflow:hidden">
      <svg role="img" aria-label="Modeled demand along station segments" viewBox="0 0 590 350" style="display:block;width:100%;max-height:39dvh;min-height:200px">
        <style>
          @media(prefers-reduced-motion:no-preference){
            .riverDash{animation:riverCurrent 1.25s linear infinite}
            @keyframes riverCurrent{to{stroke-dashoffset:-20}}
          }
        </style>
        <g fill="none" stroke-linecap="round" stroke-linejoin="round"></g>
      </svg>
      <div data-key style="padding:3px 15px 11px;font-size:12px;color:#524937;text-align:center"></div>
    </div>
    <div class="fields" style="grid-template-columns:1fr">
      <label>Inspect segment<select id="riverSegment"></select></label>
    </div>
    <div data-stats style="margin:12px 0;font-variant-numeric:tabular-nums;overflow-wrap:anywhere"></div>
    <div class="note">Width follows the square root of modeled volume in both directions. Dashes move toward the busier direction. Colors follow lines, with shared tracks in slate. Tap a segment to inspect it. ${model?'Illustrative trips follow their line.':'The model assigns each pair to a fewest-stop path, breaking ties by line order.'} A trip counts once on each segment it uses. The hour groups trips by their source record and does not indicate when a train passed.</div>`
  const find=<T extends Element>(selector:string)=>root.querySelector<T>(selector)!
  find('[data-basis]').textContent=day.profile?'Modeled crossings for trips starting in the selected hour.':model?
    'Fully modeled from station geography. No passenger counts were observed.':
    'Modeled routes from aggregate station pairs on the included network. Segment counts are estimates.'
  const hour=find<HTMLSelectElement>('#riverHour'),segment=find<HTMLSelectElement>('#riverSegment')
  const play=find<HTMLButtonElement>('#riverPlay')
  const group=find<SVGGElement>('svg g')
  const name=(e:Edge)=>day.names[e.a]+' ↔ '+day.names[e.b]
  hour.add(new Option('Whole day','-1'))
  for(const h of hours)hour.add(new Option(String(h%24).padStart(2,'0')+':00'+(h>=24?' +1':''),String(h)))
  segment.add(new Option('Follow busiest segment','-1'))
  edges.map((e,i)=>({label:name(e),i})).sort((a,b)=>a.label.localeCompare(b.label))
    .forEach(({label,i})=>segment.add(new Option(label,String(i))))
  const points=edges.flatMap(e=>e.points)
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
  const scale=Math.min(535/w,300/h)
  const xy=([a,b]:Point)=>[(295+(a-x-w/2)*scale).toFixed(2),(175+(b-y-h/2)*scale).toFixed(2)]
  function add<K extends keyof SVGElementTagNameMap>(tag:K,attributes:Record<string,string>){
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [key,value] of Object.entries(attributes))el.setAttribute(key,value)
    group.append(el)
    return el
  }
  const positions=new Map<number,string[]>()
  const lines=edges.map((e,i)=>{
    const points=e.points.map(p=>xy(p).join(',')).join(' ')
    positions.set(e.a,xy(e.points[0]))
    positions.set(e.b,xy(e.points.at(-1)!))
    const color=e.keys.length>1?'#456372':palette[e.keys[0]]
    const rail=add('polyline',{points,stroke:color})
    const dash=add('polyline',{points,stroke:'#fff9eb','stroke-dasharray':'4 6',class:'riverDash'})
    const hit=add('polyline',{points,stroke:'transparent','stroke-width':'15',cursor:'pointer'})
    hit.onclick=()=>{segment.value=String(i);update()}
    const title=document.createElementNS('http://www.w3.org/2000/svg','title')
    hit.append(title)
    return {rail,dash,hit,title}
  })
  for(const [cx,cy] of positions.values())add('circle',{cx,cy,r:'1.8',fill:'#fff6df',stroke:'#453a34','stroke-width':'.65','pointer-events':'none'})
  const focus=add('polyline',{stroke:'#24231f','stroke-width':'3','pointer-events':'none'})
  const ends=[0,1].map(()=>add('circle',{r:'5',stroke:'#24231f',fill:'#fff6df','stroke-width':'2.5','pointer-events':'none'}))
  for(const {hit} of lines)group.append(hit)
  let lastStop=initial
  if(initial>=0)segment.value=String(stationSegment(edges,daily,initial))
  function update(){
    const v=byHour.get(+hour.value)??daily,maximum=v===daily?dailyPeak:hourlyPeak
    let peak=0
    lines.forEach(({rail,dash,title},i)=>{
      const count=total(v,i)
      if(count>total(v,peak))peak=i
      const width=1.5+17*Math.sqrt(count/(maximum||1))
      rail.style.strokeWidth=String(width)
      rail.style.opacity=count?'.92':'.16'
      dash.style.strokeWidth=String(Math.min(width*.28,3))
      dash.style.visibility=v[2*i]===v[2*i+1]?'hidden':'visible'
      dash.style.animationDirection=v[2*i]>v[2*i+1]?'normal':'reverse'
      title.textContent=name(edges[i])+' · '+fmt(count)
    })
    const i=segment.value==='-1'?peak:+segment.value
    const edge=edges[i],amount=total(v,i)
    function inspect(index:number){
      segment.value=String(index)
      update()
    }
    show?.({
      rivers:edges.map((e,j)=>({
        a:e.a,b:e.b,points:e.points,color:e.keys.length>1?'#456372':palette[e.keys[0]],
        width:1+13*Math.sqrt(total(v,j)/(maximum||1)),direction:Math.sign(v[2*j]-v[2*j+1])
      })),
      station:lastStop,edge:i,pickEdge:index=>{lastStop=-1;inspect(index)},
      pick:id=>{
        const selected=stationSegment(edges,v,id,lastStop,i)
        lastStop=id
        if(selected>=0)inspect(selected)
      },
      caption:name(edge)+' · '+fmt(amount)+' estimated crossings'
    })
    focus.setAttribute('points',lines[i].rail.getAttribute('points')!)
    ends.forEach((dot,k)=>{
      const [x,y]=positions.get(k?edge.b:edge.a)!
      dot.setAttribute('cx',x);dot.setAttribute('cy',y)
    })
    const stats=find<HTMLElement>('[data-stats]')
    stats.replaceChildren()
    const head=document.createElement('strong')
    head.textContent=(i===peak&&amount?'Busiest · ':'')+name(edge)
    const detail=document.createElement('div')
    detail.textContent=edge.keys.map(key=>titles[key]).join(' / ')+' · '+fmt(amount)+' modeled crossings'
    const directions=document.createElement('div')
    for(const k of [0,1]){
      const row=document.createElement('div')
      row.className='riverDirection'
      row.textContent=day.names[k?edge.b:edge.a]+' → '+day.names[k?edge.a:edge.b]
      const n=document.createElement('b')
      n.textContent=fmt(v[2*i+k])
      row.append(n);directions.append(row)
    }
    stats.append(head,detail,directions)
    const hint=document.createElement('p')
    hint.className='mapOnly note'
    hint.textContent='Tap a station for its busiest segment. Tap again to cycle branches, or tap a neighboring station to select that link.'
    stats.append(hint)
    find('[data-key]').textContent='Thickest width · '+fmt(maximum)+(v===daily?' over the day':' across all hours')
  }
  let timer=0
  function stop(){
    clearInterval(timer);timer=0
    play.textContent='Play hours'
  }
  function next(){
    hour.selectedIndex=hour.selectedIndex%hours.length+1
    update()
  }
  hour.onchange=()=>{stop();update()}
  segment.onchange=update
  play.onclick=()=>{
    if(timer){stop();return}
    if(hour.selectedIndex===0)next()
    play.textContent='Pause hours'
    timer=window.setInterval(next,2100)
  }
  update()
  return stop
}
