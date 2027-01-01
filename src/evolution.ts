import type {ShowFeature} from './map-explore.ts'
import type {Day,Point} from './engine.ts'
import {theme} from './themes.ts'
import {networkOnly} from './india.ts'
import {palette,titles} from './lanes.ts'

// Cumulative year-end openings. Rows reference inclusive line indices in the
// independent CC0 preview. BART uses stable station codes. See EVOLUTION.md.
type Stage={year:number,caption:string,color:string,ids:number[]}
type Reach=[number,string,string,number,number]
const bengaluru:Reach[]=[
  [2011,'MG Road to Baiyappanahalli','purple',18,23],
  [2014,'Peenya Industry to Sampige Road','green',6,15],
  [2015,'North to Nagasandra','green',3,6],
  [2015,'Mysore Road to Magadi Road','purple',7,12],
  [2016,'Purple joins through Majestic','purple',12,18],
  [2017,'Green crosses Majestic to Yelachanahalli','green',15,26],
  [2021,'South to Silk Institute','green',26,31],
  [2021,'West to Kengeri','purple',1,7],
  [2023,'East to Whitefield','purple',23,36],
  [2023,'West to Chalaghatta','purple',0,1],
  [2024,'North to Madavara','green',0,3],
  [2025,'Yellow reaches Bommasandra','yellow',0,15],
  [2026,'Pink opens from Kalena Agrahara to Suddagunte Palya','pink',0,5]
]
const hyderabad:Reach[]=[
  [2017,'Miyapur to Ameerpet','hydRed',0,10],
  [2017,'Nagole to Ameerpet','hydBlue',0,13],
  [2018,'South to LB Nagar','hydRed',10,26],
  [2019,'West to Raidurg via HITEC City','hydBlue',13,22],
  [2020,'JBS to MG Bus Station','hydGreen',0,8]
]
const bay:[number,string,string,string][]=[
  [1972,'Fremont to MacArthur','bartOrange','FRMT UCTY SHAY HAYW BAYF SANL COLS FTVL LAKE 12TH 19TH MCAR'],
  [1973,'Richmond branch','bartOrange','MCAR ASHB DBRK NBRK PLZA DELN RICH'],
  [1973,'Concord branch','bartYellow','MCAR ROCK ORIN LAFY WCRK PHIL CONC'],
  [1973,'Daly City to Montgomery','bartRed','DALY BALB GLEN 24TH 16TH CIVC POWL MONT'],
  [1974,'Across the bay via West Oakland','bartYellow','12TH WOAK MONT'],
  [1974,'Lake Merritt connection','bartGreen','LAKE WOAK'],
  [1976,'Embarcadero opens','bartYellow','WOAK EMBR MONT'],
  [1995,'North Concord / Martinez','bartYellow','CONC NCON'],
  [1996,'Pittsburg / Bay Point','bartYellow','NCON PITT'],
  [1996,'South to Colma','bartRed','DALY COLM'],
  [1997,'Dublin / Pleasanton branch','bartBlue','BAYF CAST DUBL'],
  [2003,'San Francisco Airport and Millbrae','bartRed','COLM SSAN SBRN SFIA MLBR'],
  [2011,'West Dublin / Pleasanton opens','bartBlue','CAST WDUB DUBL'],
  [2014,'Oakland Airport connector','bartAirport','COLS OAKL'],
  [2017,'South to Warm Springs','bartGreen','FRMT WARM'],
  [2018,'East to Antioch','bartYellow','PITT PCTR ANTC'],
  [2020,'Milpitas and Berryessa','bartGreen','WARM MLPT BERY']
]
export const historyCity=(city:string)=>['bay','bengaluru','hyderabad','london','paris','tokyo'].includes(city)
export function openingStages(day:Day,city:string){
  if(!historyCity(city))throw Error('No verified chronology')
  if(day.profile){
    const points:Point[]=[]
    for(const l of day.lines)l.ids.forEach((id,i)=>{points[id]=l.path[i]})
    const years=[...new Set(day.lines.flatMap(l=>l.years!))]
    if(city==='tokyo')years.push(1939)
    const snapshots=years.sort((a,b)=>a-b).map(year=>{
      const segments:Stage[]=[],added:Stage[]=[],open=new Set<number>()
      for(const {key,years:dates,ids} of day.lines){
        const active=ids.filter((_,i)=>dates![i]<=year)
        active.forEach(id=>open.add(id))
        const color=palette[key]
        const fresh=ids.filter((_,i)=>dates![i]===year)
        if(fresh.length)added.push({year,ids:fresh,color,caption:titles[key]+' · '+fresh.length+' stops'+(year===1960?' in baseline':' added')})
        if(key==='tyG'&&year===1939)added.push({year,ids:[],color,caption:'Ginza · Through link at Shimbashi'})
        for(let j=1;j<active.length;j++){
          const a=ids.indexOf(active[j-1]),b=ids.indexOf(active[j])
          if(key==='tyG'&&year<1939&&b===7)continue
          if(key==='paris4'&&b>a+1)continue
          const start=key==='tyG'&&b===7?1939:Math.max(dates![a],dates![b])
          segments.push({year:start,ids:[ids[a],ids[b]],color,caption:titles[key]})
        }
      }
      return {year,segments,added,open}
    })
    return {snapshots,points,names:day.names}
  }
  if(city!=='bay')day=networkOnly(city)
  const stages:Stage[]=city==='bay'?bay.map(([year,caption,key,codes])=>({
    year,caption,color:palette[key],ids:codes.split(' ').map(code=>day.codes!.indexOf(code))
  })):(city==='bengaluru'?bengaluru:hyderabad).map(([year,caption,key,start,end])=>({
    year,caption,color:palette[key],ids:day.lines.find(l=>l.key===key)!.ids.slice(start,end+1)
  }))
  const points:Point[]=[]
  for(const line of day.lines)line.ids.forEach((id,j)=>{points[id]=line.path[line.indices[j]]})
  const years=[...new Set(stages.map(s=>s.year))]
  const snapshots=years.map(year=>{
    // Infill stations supersede earlier direct links only after they open.
    const segments=stages.filter(s=>s.year<=year&&!(city==='bay'&&(
      (year>=1976&&s.year===1974&&s.ids.length===3)||(year>=2011&&s.year===1997))))
    const open=new Set(segments.flatMap(s=>s.ids))
    const added=stages.filter(s=>s.year===year)
    return {year,segments,open,added}
  })
  if(snapshots.at(-1)!.open.size!==day.names.length||stages.some(s=>s.ids.some(id=>!points[id])))throw Error('Opening records do not match network')
  return {snapshots,points,names:day.names}
}

export function evolution(root:HTMLElement,day:Day,city:string,showMap?:ShowFeature):()=>void{
  root.replaceChildren()
  if(!historyCity(city)){
    const msg=document.createElement('p')
    msg.textContent='Opening years for this network are still unverified. Explore the networks with a published timeline.'
    root.append(msg)
    for(const [id,name] of [['bay','Bay Area'],['bengaluru','Bengaluru'],['hyderabad','Hyderabad']]){
      const a=document.createElement('a')
      a.href='?city='+id+'&tool=history'
      a.textContent=name+' ↗'
      a.style.cssText='display:inline-block;margin:4px 12px 4px 0;color:inherit'
      root.append(a)
    }
    return ()=>root.replaceChildren()
  }
  const {points,names,snapshots}=openingStages(day,city)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  root.innerHTML=`<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap">
      <strong data-year style="font:40px/1 Georgia,serif;letter-spacing:-.04em"></strong>
      <span data-delta style="font-variant-numeric:tabular-nums"></span>
    </div>
    <svg viewBox="0 0 640 350" style="display:block;width:100%;max-height:40dvh;background:#f8efdc;border-radius:15px;margin:10px 0" role="img"></svg>
    <div style="display:flex;gap:8px;align-items:center">
      <button type="button" class="primaryAction" style="min-width:80px"></button>
      <input type="range" aria-label="Opening year" min="0" step="1">
    </div>
    <label class="compareYear">Compare with
      <select aria-label="Compare opening years"><option value="-1">Previous milestone</option></select>
    </label>
    <div data-years></div>
    <div data-reaches style="min-height:3em"></div>
    <details style="margin:6px 0;font-size:13px"><summary style="cursor:pointer"></summary><p></p></details>
    <div style="font-size:12px;color:#655942">Year-end snapshots · Dark dots mark additions. Pale lines show future links. Current station locations and names are approximate. Colors distinguish corridors. Historical service patterns may differ.</div>
    <div style="font-size:12px;margin-top:5px"><a style="color:inherit" href="https://github.com/ambikc/metro/blob/main/docs/EVOLUTION.md">Opening sources and limits</a> · ${city==='bay'?'BART · USDOT BTS geography, CC BY 3.0 US':'Wikidata contributors · CC0'}</div>`
  if(day.profile){
    const footer=root.querySelector('details')!.nextElementSibling!
    footer.textContent='Selected corridors · Milestones on the mapped network. Dots mark newly shown stops. Links are approximate.'+(city==='london'?' The 1960 baseline groups earlier openings.':'')
    const link=root.querySelector('a')!
    link.href='./'+city.toUpperCase()+'.txt'
    link.parentElement!.replaceChildren(link)
  }
  const svg=root.querySelector('svg')!
  if(!day.profile&&matchMedia('(max-width: 540px)').matches){
    const width=city==='bay'?358:city==='hyderabad'?422:506
    svg.setAttribute('viewBox',[(640-width)/2,0,width,350].join(' '))
  }
  // The project insets use endpoint order only. Their dashed paths carry no
  // implied coordinates, opening dates, service or passenger estimates.
  const proposed=city==='bengaluru'?[
    ['JP Nagar 4th Phase','Kempapura'],['Hosahalli','Kadabagere']
  ]:city==='bay'?[['Berryessa','28th St / Little Portugal','Downtown San José','Diridon','Santa Clara']]:[]
  if(proposed.length){
    const card=document.createElement('details')
    card.className='expansion'
    const summary=document.createElement('summary')
    summary.textContent='Beyond the timeline · '+(city==='bay'?'Silicon Valley Phase II':'Bengaluru Phase 3')
    card.append(summary)
    for(const corridor of proposed){
      const list=document.createElement('ol')
      for(const name of corridor){
        const item=document.createElement('li')
        item.textContent=name;list.append(item)
      }
      card.append(list)
    }
    card.append(city==='bay'?'VTA project · Four planned stations beyond Berryessa.':'Cabinet approval, 2024 · Two planned corridors, 44.65 km. Only endpoints shown.')
    card.append(' Diagram only. Opening dates and service are outside this replay.')
    root.append(card)
  }
  const slider=root.querySelector('input')!,play=root.querySelector('button')!
  const years=root.querySelector<HTMLElement>('[data-years]')!
  const reaches=root.querySelector<HTMLElement>('[data-reaches]')!
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2
  const ratio=Math.cos(cy*Math.PI/180)
  const scale=Math.min(604/(Math.max(...xs)-Math.min(...xs))/ratio,314/(Math.max(...ys)-Math.min(...ys)))
  const coords=points.map(([lon,lat])=>[320+(lon-cx)*scale*ratio,175-(lat-cy)*scale])
  slider.max=String(snapshots.length-1)
  let current=0,timer=0
  const compare=root.querySelector('select')!
  snapshots.forEach(({year},i)=>compare.add(new Option(String(year),String(i))))
  compare.onchange=()=>{pause();show(current)}
  const buttons=snapshots.map(({year},i)=>{
    const b=document.createElement('button')
    b.type='button'
    b.textContent=String(year)
    b.onclick=()=>{pause();show(i)}
    years.append(b)
    return b
  })
  function show(index:number,station?:number){
    const reference=Number(compare.value)
    const base=reference<0?index-1:Math.min(reference,index)
    const target=reference<0?index:Math.max(reference,index)
    const {year}=snapshots[index]
    const {open,segments}=snapshots[target]
    const added=snapshots.slice(base+1,target+1).flatMap(s=>s.added)
    const label=reference<0?String(year):snapshots[base].year+'–'+snapshots[target].year
    current=index
    const fresh=[...open].filter(id=>!snapshots[base]?.open.has(id))
    const display=reference<0?segments:segments.map(s=>s.year<=snapshots[base].year?{...s,color:theme.link}:s)
    showMap?.({segments:display,fresh,pick:id=>{
      const i=snapshots.findIndex(s=>s.open.has(id))
      if(i>=0){pause();show(i,id)}
    },focus:[...open],caption:(station===undefined?'':names[station]+' · ')+label+' · '+open.size+' open stops'})
    slider.value=String(index)
    slider.setAttribute('aria-valuetext',String(year))
    buttons.forEach((b,i)=>{
      b.setAttribute('aria-current',String(i===index))
    })
    root.querySelector('[data-year]')!.textContent=String(year)
    root.querySelector('[data-delta]')!.textContent=open.size+' mapped stops · +'+fresh.length+(reference<0?' this year':' from '+label+' · earlier lines in gray')
    root.querySelector('summary')!.textContent='New stops · '+label
    root.querySelector('details p')!.textContent=fresh.map(id=>names[id]).join(' · ')
    reaches.replaceChildren()
    for(const s of added){
      const row=document.createElement('div')
      row.style.cssText='margin:4px 0;padding-left:9px;border-left:4px solid '+s.color
      row.textContent=s.caption
      reaches.append(row)
    }
    svg.replaceChildren()
    svg.setAttribute('aria-label',year+' · '+open.size+' stops. '+added.map(s=>s.caption).join('. '))
    function shape(tag:string,attrs:Record<string,string|number>){
      const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
      for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value))
      svg.append(node)
      return node
    }
    function line(s:Stage,ghost:boolean){
      const node=shape('polyline',{points:s.ids.map(id=>coords[id].join(',')).join(' '),fill:'none',
        stroke:ghost?'#ddd2bb':s.color,'stroke-width':ghost?4:6,'stroke-linecap':'round','stroke-linejoin':'round',pathLength:1})
      if(!ghost&&!reduced&&s.year===year){
        node.style.strokeDasharray='1'
        node.animate([{strokeDashoffset:'1'},{strokeDashoffset:'0'}],{duration:850,easing:'ease-in-out'})
      }
    }
    for(const s of snapshots.at(-1)!.segments)if(s.year>year)line(s,true)
    for(const s of segments)line(s,false)
    for(const id of open){
      const [cx,cy]=coords[id]
      const added=fresh.includes(id)
      const marker=shape('circle',{cx,cy,r:added?4.8:3.2,fill:added?'#332f24':'#fff9eb',stroke:added?'#fff9eb':'#332f24','stroke-width':1.5})
      const title=document.createElementNS(svg.namespaceURI,'title')
      title.textContent=names[id]
      marker.append(title)
      if(added&&!reduced)marker.animate([{opacity:0},{opacity:1}],{duration:450,delay:350,fill:'backwards'})
    }
    play.textContent=timer?'Pause':index===snapshots.length-1?'Replay':'Play'
  }
  function pause(){
    clearInterval(timer)
    timer=0
    play.textContent=current===snapshots.length-1?'Replay':'Play'
  }
  function start(){
    if(current===snapshots.length-1)show(0)
    play.textContent='Pause'
    timer=window.setInterval(()=>{
      show(current+1)
      if(current===snapshots.length-1)pause()
    },2650)
  }
  play.onclick=()=>timer?pause():start()
  slider.oninput=()=>{pause();show(+slider.value)}
  show(0)
  if(!reduced)start()
  return ()=>{pause();root.replaceChildren()}
}
