import {capacityPanel} from './capacity.ts'
import {tripRows,type Day,type Run} from './engine.ts'
import {titles} from './lanes.ts'
import type {ShowFeature,Feature} from './map-explore.ts'
import {createAtlas,ranking} from './insights/atlas.ts'
import {element,selectField,format,type Choice} from './insights/controls.ts'

type Change={closed?:number,suspended?:number,link?:number[]}
type Example={before:number[],after:number[],count:number}

// One predecessor per ordered pair keeps large systems compact. Preserve
// the original adjacency order even if another line still serves a link.
function graph(day:Day,{closed,suspended,link}:Change={}){
  const edges=day.names.map(()=>new Set<number>())
  function connect(a:number,b:number){
    if(a===closed||b===closed)return
    edges[a].add(b);edges[b].add(a)
  }
  day.lines.forEach(({ids},line)=>{
    if(line!==suspended)for(let i=1;i<ids.length;i++)connect(ids[i-1],ids[i])
  })
  if(link)for(let i=1;i<link.length;i++)connect(link[i-1],link[i])
  const rows=edges.map((_,origin)=>{
    const prev=new Int32Array(edges.length).fill(-1)
    const distance=new Int32Array(edges.length)
    prev[origin]=origin
    const queue=[origin]
    for(const a of queue)for(const b of edges[a])if(prev[b]<0){
      prev[b]=a;distance[b]=distance[a]+1;queue.push(b)
    }
    return {prev,distance}
  })
  return {edges,rows}
}

function path(prev:Int32Array,a:number,b:number){
  const route=[b]
  while(b!==a)route.push(b=prev[b])
  return route.reverse()
}

export function experiment(day:Day){
  const base=graph(day)
  const weighted=!!(day.trips.length||day.packed?.length)
  const daily=day.names.map(()=>new Float64Array(day.names.length))
  for(const [,a,b,n] of tripRows(day))if(a!==b)daily[a][b]+=n
  const starts=daily.map(row=>row.reduce((s,n)=>s+n,0))
  const start=starts.indexOf(Math.max(...starts))
  function compare(change:Change){
    const next=graph(day,change)
    const delta=day.names.map(()=>0)
    let lost=0,changed=0,same=0,steps=0
    let example:Example|undefined,blocked:Example|undefined
    base.rows.forEach(({prev,distance},a)=>{
      const after=next.rows[a]
      for(let b=0;b<prev.length;b++){
        const n=weighted?daily[a][b]:1
        if(!n||a===b||prev[b]<0)continue
        // Equal-length alternatives never displace an intact route.
        const missing=after.prev[b]<0
        const diff=after.distance[b]-distance[b]
        if(!missing&&!diff){
          let v=b
          while(v!==a&&next.edges[v].has(prev[v]))v=prev[v]
          if(v===a){same+=n;continue}
        }
        for(let v=b;v!==a;v=prev[v])delta[v]-=n
        delta[a]-=n
        if(missing){
          lost+=n
          if(n>(blocked?.count??0))blocked={before:path(prev,a,b),after:[],count:n}
          continue
        }
        changed+=n;steps+=n*diff
        for(let v=b;v!==a;v=after.prev[v])delta[v]+=n
        delta[a]+=n
        if(n>(example?.count??0))example={before:path(prev,a,b),after:path(after.prev,a,b),count:n}
      }
    })
    return {delta,lost,changed,same,steps,example:example??blocked}
  }
  return {weighted,start,compare}
}

export function scenario(panel:HTMLElement,day:Day,show:ShowFeature,runs:Run[]=[],selected=-1){
  const model=experiment(day),atlas=createAtlas(day)
  const name=(i:number)=>day.english?.[i]||day.names[i]
  const stations=day.names.map((_,i):Choice=>[i,name(i)]).sort((a,b)=>a[1].localeCompare(b[1]))
  const fields=element(panel,'div','','fields')
  const first=selectField(fields,'Station',stations,selected>=0?selected:model.start)
  const close=-1,suspend=-2,connect=-3,drawLine=-4
  const action=selectField(fields,'Change',[
    [close,'Close station'],[suspend,'Suspend line'],[connect,'Link two stations'],[drawLine,'Draw a new line']
  ],close)
  const services=element(panel,'div','','fields')
  const advanced=element(panel,'button','Advanced · Capacity & queues','scenarioAdvanced')
  const body=element(panel,'div')
  const extension:number[]=[]
  let queues=false,target=-1,line=-1,frame=0
  let disposeCapacity:(()=>void)|undefined
  const capacity={limit:0,time:-1}
  let previousLine=-1
  const cancel=()=>{
    disposeCapacity?.()
    disposeCapacity=undefined
    cancelAnimationFrame(frame)
  }
  function pick(id:number){
    if(queues){
      if(+first.value!==id){
        extension.length=0
        target=-1
        first.value=String(id)
      }
    }else if(+action.value===drawLine){
      if(id===+first.value||extension.includes(id))return
      extension.push(id)
    }else if(+action.value===connect){
      if(id===+first.value)return
      target=id
    }else first.value=String(id)
    draw()
  }
  advanced.onclick=()=>{
    queues=!queues
    action.parentElement!.hidden=queues
    advanced.textContent=queues?'← Back to network changes':'Advanced · Capacity & queues'
    draw()
  }
  fields.onchange=()=>{extension.length=0;target=-1;draw()}

  function replay(example:Example,overview:Feature){
    const {before,after,count}=example
    const from=name(before[0]),to=name(before.at(-1)!)
    const both=[...new Set([...before,...after])]
    element(body,'b',from+' → '+to)
    element(body,'p',(model.weighted?format(count)+' modeled trips · ':'')+(before.length-1)+' stops → '+
      (after.length?(after.length-1)+' stops':'No route'),'note')
    const buttons=element(body,'div','','fields')
    const progress=element(body,'progress')
    progress.style.cssText='width:100%;accent-color:var(--accent)'
    progress.hidden=true
    const status=element(body,'p','','note')
    function trace(ids:number[],title:string){
      cancel()
      progress.hidden=false
      progress.setAttribute('aria-label',title+' route')
      status.textContent=title+' · '+ids.map(name).join(' → ')
      const start=performance.now()
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
      function animate(now:number){
        const t=reduced?1:Math.min(1,(now-start)/Math.min(9000,ids.length*490))
        progress.value=t
        const position=t*(ids.length-1),step=Math.floor(position)
        show({pick,route:ids,focus:both,step,progress:position-step,
          caption:title+' · '+name(ids[step])+' · '+step+' / '+(ids.length-1)})
        if(t<1)frame=requestAnimationFrame(animate)
      }
      animate(start)
    }
    element(buttons,'button','Trace before').onclick=()=>trace(before,'Before')
    const afterButton=element(buttons,'button','Trace after')
    afterButton.disabled=!after.length
    afterButton.onclick=()=>trace(after,'After')
    element(body,'button','Show network').onclick=()=>{cancel();progress.hidden=true;status.textContent='';show(overview)}
  }

  function draw(){
    cancel();body.replaceChildren();services.replaceChildren()
    const a=+first.value
    const mode=+action.value
    const building=!queues&&mode===drawLine
    const linking=!queues&&mode===connect
    const proposed=[a,...extension]
    if(linking){
      const other=selectField(services,'Link to',[[-1,'Choose station…'],...stations],target)
      for(const option of other.options)option.disabled=+option.value===a
      other.onchange=()=>{
        target=+other.value
        draw()
        services.querySelector('select')?.focus()
      }
      if(target<0){
        show({pick,origin:a,caption:name(a)+' · Choose the other end'})
        element(body,'p','Tap a second station or choose it above to add a two-way connection.','note')
        return
      }
    }
    if(building){
      const next=selectField(services,'Add a stop',[[-1,'Choose station…'],...stations.filter(([id])=>!proposed.includes(id))],-1)
      next.onchange=()=>{if(+next.value>=0)pick(+next.value)}
      const undo=element(services,'button','Undo stop')
      undo.disabled=!extension.length
      undo.onclick=()=>{extension.pop();draw()}
      element(body,'p',proposed.map(name).join(' → '))
      element(body,'p','Choose existing stations in order. Each consecutive pair adds a two-way connection.','note')
      if(!extension.length){
        show({pick,origin:a,caption:'Tap the next station'})
        return
      }
    }
    const byLine=queues||mode===suspend
    if(byLine){
      const choices=day.lines.flatMap(({ids,key},i):Choice[]=>ids.includes(a)?
        [[i,(titles[key]??key)+' · '+name(ids[0])+' – '+name(ids.at(-1)!)]]:[])
      if(!choices.some(([id])=>id===line))line=choices[0][0]
      const select=selectField(services,'Service through this station',choices,line)
      select.parentElement!.style.gridColumn='1 / -1'
      select.onchange=()=>{line=+select.value;draw();services.querySelector('select')?.focus()}
    }
    const {ids,key}=day.lines[byLine?line:0]
    const title=titles[key]??key
    if(queues){
      if(previousLine!==line){previousLine=line;capacity.limit=0;capacity.time=-1}
      disposeCapacity=capacityPanel(body,day,runs,line,a,show,pick,capacity)
      return
    }
    const result=model.compare(building?{link:proposed}:mode===suspend?{suspended:line}:linking?{link:[a,target]}:{closed:a})
    const {lost,changed,same,steps,delta,example}=result
    const targets=linking?[target]:[]
    const caption=building?'Proposed line · '+proposed.length+' stations':mode===suspend?title+' · Suspended':name(a)+(linking?' ↔ '+name(target):' · Closed')
    const overview:Feature={pick,origin:a,targets,counts:delta,caption,
      segments:building?[{ids:proposed,color:'#159d92'}]:byLine?[{ids,color:'#bf492b'}]:undefined}
    show(overview)
    element(body,'h3',format(changed)+(building||linking?' shortened':' rerouted')+' · '+format(lost)+' disconnected')
    const unit=model.weighted?'Estimated trips in this dataset':'Ordered station pairs only'
    element(body,'p',unit+' · '+format(same)+' unchanged','note')
    if(changed){
      const minutes=(2*Math.abs(steps)/changed).toFixed(1)
      element(body,'p',minutes+' min '+(steps<0?'saved':'added')+' per changed trip on average, assuming 2 minutes per stop and excluding waits.','note')
    }
    if(example)replay(example,overview)
    const rule=mode===suspend?'Suspending a service preserves shared links served by other lines.':mode===close?
      'A closure blocks entry, exit and through service.':'A proposed two-way link counts as one stop interval.'
    element(body,'p',rule+' Fixed demand, fewest stops, ties by route order. Excludes same-station trips. No change to the replay.','note')
    element(body,'b','Traffic including endpoints · teal gains, rust losses')
    const split=element(body,'div','','split')
    atlas(split,delta,Math.max(...delta.map(Math.abs)),{origin:a,targets})
    ranking(split,day.names,delta,true)
  }
  draw()
  return cancel
}
