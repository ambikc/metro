import {mapResume,compactControls} from './map-resume.ts'
import {stationPlacement} from './station-placement.ts'
import {showStationLevel} from './station-level.ts'
import {archived,archiveDay} from './taipei-archive.ts'
import {orderedCities} from './city-order.ts'
import {cityPicker} from './city-picker.ts'
import {navigation,menus,features,sections,type Section} from './navigation.ts'
import {xray} from './xray.ts'
import {person} from './person.ts'
import {twin} from './twin.ts'
import {travel} from './travel.ts'
import {poster} from './poster.ts'
import './person.css'
import './capacity.css'
import './twin.css'
import {watch} from './watch.ts'
import './watch.css'
import './controls.css'
import './diagram-polish.css'
import './panels.css'
import {scenario} from './scenario.ts'
import {exchanges} from './exchanges.ts'
import {todayBasis} from './today.ts'
import {replayTime} from './platform.ts'
import {mapTour,type Feature} from './map-explore.ts'
import {lens} from './lens.ts'
import {postcard} from './postcard.ts'
import {registerRoutes,sources,type Profile,type Sample} from './profiles.ts'
import {phase,dwell,type Run} from './engine.ts'
import {titles,palette} from './lanes.ts'
import {insights} from './insights.ts'
import {evolution} from './evolution.ts'
import {cinematicFocus,stationPeak} from './cinematic.ts'
import {clip} from './clip.ts'
import {indiaModel,modelDates,models} from './india-model.ts'
import {stories,storyPairs} from './stories.ts'
import {rivers} from './rivers.ts'
import {createDiagram,wheelMotion} from './diagram.ts'
import {simulate,dotWeight,stationStats,type Day} from './engine.ts'
import {createScene} from './scene.ts'
import {stationLabels} from './labels.ts'

const get=(s:string)=>document.querySelector<HTMLElement>(s)!
const date=get('#date') as HTMLInputElement
const cities:Record<string,string[]>=JSON.parse(document.body.dataset.cities!)
const online=document.body.hasAttribute('data-online')
const networks=online?Object.keys(models):['hyderabad']
const query=new URLSearchParams(location.search)
const strip=exchanges()
const linked=query.get('date')
const match=Object.keys(cities).find(key=>cities[key].includes(linked??''))
const chosen=query.get('city')??match??document.body.dataset.nearest??Object.keys(cities)[0]
const city=Object.hasOwn(cities,chosen)||networks.includes(chosen)?chosen:Object.keys(cities)[0]
const unavailableCity=online&&chosen!==city
const preview=networks.includes(city)
const days=preview?modelDates(city):cities[city]??[]
const taipei=city==='taipei',bay=city==='bay'
const malaysia=city==='komuter'||city==='utara'
const periods:Record<string,string>|undefined=JSON.parse(decodeURIComponent(document.body.dataset.profiles??'{}'))[city]
const source=periods?sources[city]:undefined
const typical=!!periods&&!/^\d{4}-\d{2}-\d{2}$/.test(days[0])
let profile:Profile|undefined
let sample:Sample|undefined
let cancelBuild:(()=>void)|undefined

function buildProfile(input:Profile,id:string){
  registerRoutes(input)
  return new Promise<{day:Day,model:ReturnType<typeof simulate>}>((resolve,reject)=>{
    const worker=new Worker(new URL('./profile-worker.ts',import.meta.url),{type:'module'})
    function finish(){
      worker.terminate()
      cancelBuild=undefined
    }
    cancelBuild=()=>{finish();reject(Error('Date changed'))}
    worker.onmessage=e=>{finish();resolve(e.data)}
    worker.onerror=e=>{finish();reject(Error(e.message))}
    worker.postMessage({profile:{...input,samples:input.samples.filter(s=>s.id===id)},id})
  })
}

function stationSource(id:number,s:Sample){
  if(s.missing?.includes(id))return 'No separate passenger count in this release'
  const combined=s.combined?.find(group=>group.includes(id))
  const j=combined?.[0]??id
  const prefix=combined?'Combined with '+day.names[combined.find(i=>i!==id)!]+' · ':''
  if(s.pairs)return format(day.entries![id])+' survey starts · '+format(day.exits![id])+' destinations'
  if(s.activity)return format(s.activity[id])+' reported entries + exits · '+format(day.entries![id])+' estimated starts'
  if(s.modeled)return format(day.entries![id])+' estimated starts · '+format(day.exits![id])+' estimated destinations'
  if(s.exits)return prefix+format(s.entries![j])+' reported entries · '+format(s.exits[j])+' exits'
  return format(day.entries![id])+(s.suppressed?.includes(id)?' known validations (partial)':' validations')+' · '+format(day.exits![id])+' estimated destinations'
}
const available=periods?Object.values(periods).join(', '):days.map(dateLabel).join(', ')
const metroNames:Record<string,string>={delhi:'Delhi',mumbai:'Mumbai',chennai:'Chennai',switzerland:'Switzerland',madrid:'Madrid',helsinki:'Helsinki',london:'London',paris:'Paris',tokyo:'Tokyo',bengaluru:'Bengaluru',taipei:'Taipei',bay:'Bay Area',hyderabad:'Hyderabad',komuter:'Klang Valley',utara:'KTM Utara',shanghai:'Shanghai'}
const choices:Record<string,string>={switzerland:'Switzerland · Partial coverage',madrid:'Madrid · Spain',helsinki:'Helsinki · Espoo · Finland',london:'London · Underground',paris:'Paris · Métro',tokyo:'Tokyo · Metro + Toei',bay:'San Francisco Bay Area · BART',komuter:'Klang Valley · KTM Komuter',utara:'Northern Malaysia · KTM Utara',shanghai:'Shanghai · Metro',taipei:'Taipei · Six lines'}
const cityIds=orderedCities([...Object.keys(cities),...networks])
const illustrative=(id:string)=>networks.includes(id)||!!sources[id]?.synthetic
const modeled=illustrative(city)
const cityLabels=Object.fromEntries(cityIds.map(id=>[id,(choices[id]??metroNames[id])+(illustrative(id)?' · Fully modeled':online||networks.includes(id)||sources[id]?.estimate?' · Estimated flows':'')]))
const picker=cityPicker(city,cityLabels,id=>{
  const url=new URL(location.href)
  url.searchParams.set('city',id)
  url.searchParams.delete('tool')
  url.searchParams.delete('review')
  url.searchParams.delete('estimate')
  url.searchParams.delete('date')
  location.assign(url.href)
})
const title=metroNames[city]
if(query.has('city')||query.has('date'))document.title='Metro in Motion · '+title
get('h1').textContent=get('#city').textContent=title
get('canvas').ariaLabel=city==='switzerland'?'Swiss passenger rail · Estimated flows · Partial coverage':'Animated '+title+' metro ridership'
get('#zone').textContent=taipei||malaysia?'UTC+8':bay?'PT':'IST'
if(source){
  get('#zone').textContent=source.zone
  get('#credit').textContent=source.credit
  get('footer p').textContent=source.estimate?'Estimated passenger flows':city==='tokyo'?'Pass survey · Modeled hours and trains':'Station counts · Estimated trips and trains'
  get('#attribution').innerHTML=(source.estimate?.credits.join(' · ')??source.credit)+' · <a href="./'+city.toUpperCase()+'.txt">Sources and licenses</a>'
  if(city==='london')get('#attribution').append(' © Crown copyright. Contains public sector information licensed under the Open Government Licence v2.0 and v3.0.')
  get('#basis').textContent=source.scope
}else if(preview){
  get('canvas').ariaLabel=title+' metro · Fully modeled passenger flows'
  get('footer p').textContent='Estimated riders · Modeled hours, stations and trains'
  get('#credit').textContent='Wikidata contributors · CC0 geography'
  get('#legend em').hidden=true
  get('#legend span').hidden=true
  get('#method h2').textContent=title+' · Fully modeled flows'
  get('#basis').parentElement!.textContent='The model assigns the daily total to boarding hours from 06:00 through 22:59 with assumed morning and evening peaks. It splits each hour across illustrative departures and weights departures by the number and proximity of reachable stops, with extra weight for interchange destinations. Integer remainders are preserved. The replay shows 08:00–21:00.'
  get('#sources').textContent='No measured ridership is used. A visual scale of 5,000 simulated boardings per mapped station sets the network total. Each trip stays on one line.'+
    (city==='hyderabad'?' Parade Ground and JBS share one map point.':city==='mumbai'?' Line 2B positions are approximate. Its six stops form a separate section.':city==='delhi'?' Includes Rapid Metro Gurugram. Noida Aqua and regional rail are excluded.':'')
  get('#weight').parentElement!.lastChild!.textContent=' estimated riders. One small dot represents one estimated rider. No station pairs, transfer paths or hourly counts were observed for these estimates.'
  get('#attribution').innerHTML='Station names and approximate positions from <a href="https://www.wikidata.org/wiki/Wikidata:Licensing">Wikidata (CC0)</a>. <a href="./INDIA.txt">Network sources and limitations</a>.'
}else if(taipei){
  get('#credit').textContent='Taipei Rapid Transit Corporation · Open Government Data License 1.0'
  get('#attribution').innerHTML='Adapted from Taipei Rapid Transit Corporation data under <a href="https://data.gov.tw/license">Taiwan Open Government Data License 1.0</a>. <a href="./TAIPEI.txt">Sources and limitations</a>.'
}else if(online&&bay){
  get('#credit').textContent='BART · CC BY · USDOT BTS geography · CC BY 3.0 US'
  get('#attribution').innerHTML='Adapted from <a href="https://www.bart.gov/about/reports/ridership">BART hourly exits</a> and the USDOT Bureau of Transportation Statistics National Transit Map. <a href="./PUBLIC-BART.txt">Sources and licenses</a>.'
}else if(malaysia){
  get('#credit').textContent='KTMB / Ministry of Transport Malaysia · data.gov.my · CC BY 4.0'
  get('#attribution').innerHTML='Adapted from KTMB ticket transactions and GTFS stops under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. <a href="./MALAYSIA.txt">Sources and limitations</a>.'
  get('#basis').textContent='KTMB reports transaction hours without specifying the gate event. We model each hour as an arrival window.'
}else if(bay){
  get('#credit').textContent='Bay Area Rapid Transit · CC BY ridership · GTFS geography'
  get('#attribution').innerHTML='Independent visualization of <a href="https://www.bart.gov/about/reports/ridership">BART ridership</a> and GTFS station geography. <a href="./BART.txt">Sources and limitations</a>.'
}else{
  get('#attribution').innerHTML='BMRCL RTI via Vivek Matthew (Vonter), bmrcl-ridership-hourly. © OpenStreetMap contributors via BangaloreMetroExplorer. ODbL 1.0. <a href="./DATA-SOURCES.txt">Sources and limitations</a>.'
}
if(online)get('footer p').textContent='Estimated passenger flows · Modeled trains'
const slider=get('input[type=range]') as HTMLInputElement
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const format=(n:number)=>n.toLocaleString('en-US')
const pad=(n:number)=>String(n).padStart(2,'0')
const message=get('section')
let playing=!reduced,overview=false,hidden=false,seconds=0,time=540,last=0,exporting=false
let schematic=query.get('view')==='schematic'
let diagram:ReturnType<typeof createDiagram>|undefined
let journeyPair:[number,number]|undefined
let pairs:ReturnType<typeof storyPairs>
let selected=-1,show=true,ready=false,generation=0,network='',hour=-1
let scene:Awaited<ReturnType<typeof createScene>>,labels:ReturnType<typeof stationLabels>
let changes:number[]=[]
let estimatedStops:number[][][]=[]
let day:Day,totals:ReturnType<typeof stationStats>

let panned=false,riding:Run|undefined,runs:Run[]=[],lastStop=''
// Only quiet secondary controls during uninterrupted playback. Keep their
// hit targets in place so the first tap still performs the requested action.
let idleTimer=0,pullback=false,wheelTimer=0
function revealControls(){
  document.body.classList.remove('quiet','clear-map')
  clearTimeout(wheelTimer)
  clearTimeout(idleTimer)
  if(!ready||!playing||hidden||reduced||selected>=0||riding)return
  idleTimer=window.setTimeout(()=>{
    if(!document.querySelector('dialog[open],.map-expanded,#cityList:popover-open,#quick:not([hidden]),:focus-visible,button:active')&&
       ready&&playing&&!hidden&&!document.hidden){
      document.body.classList.add('quiet')
      if(pullback&&!schematic)document.body.classList.add('clear-map')
    }
  },4000)
}
for(const event of ['pointerdown','pointermove','pointerup','wheel','keydown','focusin','visibilitychange','close']){
  document.addEventListener(event,revealControls,{capture:true,passive:true})
}
const stack=get('.replay-stack')
let anchor:ReturnType<typeof stationPlacement>|undefined
function placeStation(){
  if(selected<0||schematic||hidden){
    stack.classList.remove('station-focus')
    stack.style.removeProperty('--station-left')
    anchor=undefined
    return
  }
  stack.classList.add('station-focus')
  const header=Math.max(get('header').getBoundingClientRect().bottom,get('aside').getBoundingClientRect().bottom)
  const split=innerHeight<=460&&innerWidth>=540
  const parts=split?[get('article'),get('footer')].map(el=>el.getBoundingClientRect()):undefined
  anchor=stationPlacement(scene.paths,scene.stations[selected],innerWidth,innerHeight,stack.getBoundingClientRect(),header,parts)
  stack.toggleAttribute('data-reverse',anchor.reverse)
  stack.style.setProperty('--station-left',anchor.left+'px')
}
function controls(){
  revealControls()
  for(const el of ['header','footer','aside','#experiences'])get(el).hidden=hidden
  get('article').hidden=hidden||(selected<0&&!riding)
  get('#annotations').hidden=hidden||schematic
  get('#geography').hidden=schematic
  get('#views').hidden=false
  get('#navigate').hidden=!schematic
  get('#mapView').ariaPressed=String(!schematic)
  get('#schemaView').ariaPressed=String(schematic)
  document.body.classList.toggle('schematic',schematic)
  diagram?.active(schematic)
  get('#play').textContent=playing?'II':'Play'
  get('#play').ariaLabel=playing?'Pause':'Play'
  get('#inside').hidden=selected<0||day.lines.filter(l=>l.ids.includes(selected)).length<2
  get('#stationActions').hidden=selected<0
  get('#discover').textContent=preview?'Flows':'Destinations'
  get('#share').hidden=!online
  get('#camera').textContent=riding?'End ride':panned&&!schematic?'Recenter':schematic?(diagram?.isFit()?'Detail':'Fit'):overview&&selected<0?'Cinema':'Overview'
  get('#labels').ariaPressed=String(show)
  if(selected<0||schematic||hidden||!anchor)placeStation()
}
function resetCamera(){
  journeyPair=undefined
  riding=undefined
  scene.follow(undefined);diagram!.follow(undefined)
  panned=false;scene.resetPan()
  lastStop=''
}
function ride(run:Run){
  if(!phase(run,time))return
  resetCamera()
  selected=-1;riding=run
  labels.clear();controls()
  if(schematic)diagram!.focus(-1)
  scene.follow(run);diagram!.follow(run)
  paint();labels.refresh(false)
}
function rideInfo(run:Run){
  const state=phase(run,time)
  if(!state){
    resetCamera();overview=true;controls()
    if(schematic)diagram!.resize()
    else labels.refresh()
    return
  }
  const {i,elapsed}=state
  const waiting=elapsed<dwell
  const stamp=i+'-'+waiting
  if(stamp===lastStop)return
  lastStop=stamp
  const {ids,key}=day.lines[run.line]
  const name=(j:number)=>day.names[ids[run.dir===1?j:ids.length-1-j]]
  showStationLevel(get('#stationLevel'),city,name(i),waiting?'At station':'Last station')
  get('article strong').textContent=titles[key]+' → '+name(ids.length-1)
  get('#flows').textContent=(waiting?'At ':'From ')+name(i)+(i+1<ids.length?' · Next '+name(i+1):' · Terminus')
  get('#exits').textContent='Estimated passengers aboard · '+format(run.load[i]-(waiting?run.board[i]:0))
  get('#modeled').textContent='At '+name(i)+' · '+format(run.board[i])+' boarded · '+format(run.off[i])+' got off (est.)'
  if(!schematic)labels.refresh(false)
}
function fromHere(id:number){
  journeyPair=[id,id]
  explore('stories')
}
function station(id:number){
  resetCamera()
  selected=id
  anchor=undefined
  if(id>=0){
    const t=totals[id]
    let popular=''
    if(!preview){
      pairs??=storyPairs(day,city)
      const row=pairs?.[id]
      let best=-1
      row?.forEach((n,i)=>{if(i!==id&&n>0&&(best<0||n>row[best]))best=i})
      if(row&&best>=0)popular='Top destination · '+(day.english?.[best]||day.names[best])+' · '+format(row[best])+(day.profile||day.period?' estimated trips':' trips')
    }
    showStationLevel(get('#stationLevel'),city,day.names[id])
    get('#popular').textContent=popular
    const code=day.codes?.[id]
    get('article strong').textContent=(code&&!day.names[id].startsWith(code+' · ')?code+' · ':'')+day.names[id]
    get('#flows').textContent=day.entries&&day.exits?
      'Daily gates · '+format(day.entries[id])+' entries · '+format(day.exits[id])+' exits':day.origins&&day.exits?
      day.unavailableExits?.includes(id)?format(day.origins[id])+' estimated origins · Exit counts unavailable':
      (day.period?'Estimated daily average':'Recorded for the day')+' · '+format(day.origins[id])+(day.unavailableExits?' origins to covered exits · ':' origins · ')+format(day.exits[id])+(malaysia?' destinations':' exits'):''
    if(sample)get('#flows').textContent=stationSource(id,sample)
    if(preview)get('#flows').textContent=day.lines.filter(l=>l.ids.includes(id)).map(l=>city==='mumbai'?'Line '+titles[l.key]:titles[l.key]+' Line').join(' · ')
    get('#modeled').textContent=(preview?'Estimated daily riders · ':'Estimated daily totals · ')+format(t.board)+' boarded · '+format(t.off)+' got off'+
      (changes[id]?' · incl. '+format(changes[id])+' transfers':'')
  }else overview=true
  hour=-1
  labels.clear();controls()
  if(schematic){diagram!.focus(id);controls()}
  else labels.refresh()
  paint()
}
function paint(){
  if(!ready||tour)return
  if(riding)rideInfo(riding)
  const h=Math.floor(time/60)
  const label=pad(h)+':'+pad(Math.floor(time%60))
  if(get('time').textContent!==label){
    get('time').textContent=label
    slider.value=String(time)
    slider.setAttribute('aria-valuetext',label)
  }
  if(selected>=0&&hour!==h){
    const n=day.hourlyExits?.[selected][h]
    const entries=day.hourlyEntries?.[selected][h]
    get('#exits').textContent=n==null?'':pad(h)+':00–'+pad(h)+':59 · '+
      (day.period?'Estimated ':'')+(entries==null?'':format(entries)+' entries · ')+format(n)+(malaysia?' destination transactions':' exits')
    if(sample)get('#exits').textContent=sample.missing?.includes(selected)||sample.combined?.some(g=>g[1]===selected)?'':pad(h)+':00–'+pad(h)+':59 · '+format(entries!)+' estimated starts'
    if(preview){
      const [on,off]=estimatedStops[h][selected]
      get('#exits').textContent=pad(h)+':00–'+pad(h)+':59 · Estimated '+format(on)+' boarded · '+format(off)+' got off'
    }
    hour=h
  }
  strip.begin(day,time,selected,riding)
  if(schematic)diagram!.draw(time,show&&!hidden,hidden,strip.arrival)
  else{
    const v=scene.draw(time,seconds,overview,selected,undefined,strip.arrival,anchor)
    const moving=v.pullingBack&&playing&&!hidden&&!reduced&&!panned
    if(moving!==pullback){
      pullback=moving
      document.body.classList.toggle('clear-map',moving&&!document.querySelector('dialog[open],.map-expanded,#cityList:popover-open,#quick:not([hidden]),:focus-visible'))
    }
    if(!hidden)labels.layout(v,selected,show)
  }
  strip.finish()
}
const resumePan=mapResume()
compactControls()
function loop(now:number){
  if(exporting)return
  if(ready&&!playing&&scene.flying()&&!tour&&!schematic)paint()
  if(ready&&playing&&tour&&tools.open&&!modeNow&&!riding){
    const delta=last?Math.min(.25,(now-last)/1000):0
    time=replayTime(time,delta,riding)
    if(time>1260)time=480
    tour.refresh()
  }else if(ready&&playing&&!document.querySelector('dialog[open]')){
    const delta=last?Math.min(.25,(now-last)/1000):0
    if(panned&&!overview&&!riding&&selected<0&&!schematic&&!reduced)
      resumePan(now,scene,change)
    else if(!panned&&!riding&&selected<0)seconds+=delta
    time=replayTime(time,delta,riding)
    if(time>1260)time=480
    paint()
  }
  last=now
  requestAnimationFrame(loop)
}
function unavailable(reason:string){
  get('section p').textContent=reason
  get('#dates').hidden=false
}
const basis=todayBasis(city,days)
const compact:Record<string,string>={'2026-Q3':'Jul–Sep 2026','2026-10':'Aug–Oct 2026','avg-2026':'Oct–Nov 2026 avg','model-2026-12':'Dec 2026 model'}
let expanded=linked!==null
let record=unavailableCity?'':linked??(online?basis.id:days[0])??''
let reference:Day|undefined
const period=get('#period')
const sourceFooter=get('footer p').textContent
const sourceZone=get('#zone').textContent
function displayPeriod(){
  if(!online)return
  period.hidden=false
  const label=!days.includes(record)?'Choose record':typical?compact[record]??periods?.[record]:dateLabel(record)
  period.textContent=expanded?'Period ▴':label+' ▾'
  period.title=expanded?'Close archive':'Choose a date or profile'
  period.setAttribute('aria-expanded',String(expanded))
  get('#quick').hidden=!expanded
  date.hidden=!expanded||preview||typical||days.length===1
  get('#zone').textContent=sourceZone
}
function choose(value:string){
  record=value
  displayPeriod()
  date.value=preview||typical?'':value
  const url=new URL(location.href)
  url.searchParams.delete('estimate')
  url.searchParams.set('city',city)
  url.searchParams.set('date',value)
  if(location.protocol!=='file:')history.replaceState(null,'',url)
  void load(value)
}
async function load(value:string){
  const ticket=++generation
  cancelBuild?.()
  if(scene&&diagram)resetCamera()
  for(const el of document.querySelectorAll<HTMLButtonElement>('#quick button')){
    el.setAttribute('aria-current',String(value===el.value))
  }
  ready=false
  get('#views').hidden=true
  get('main').hidden=get('footer').hidden=get('aside').hidden=get('#experiences').hidden=get('article').hidden=true
  get('#summary').textContent='Available '+available
  get('time').textContent=''
  get('#clock').hidden=true
  message.hidden=false
  get('#dates').hidden=true
  get('section p').textContent=source?'Preparing '+title+' · '+source.lines+' lines…':'Preparing the network…'
  if(ticket===1&&unavailableCity){
    unavailable('This network has no approved replay. Choose a network above or open '+title+' below.')
    return
  }
  if(preview){
    if(!days.includes(value)){unavailable("Choose one of the available estimates.");return}
  }else{
    date.disabled=false
    if(!days.includes(value)){
      unavailable('No data for this date. Choose '+available+'.')
      return
    }
  }
  // Recreate both canvases before fetching across the documented R01 opening.
  // Loading first would flash the preparation screen twice and fetch the day twice.
  const r01Opening='2026-08-30'
  if(taipei&&day&&(day.date>=r01Opening)!==(value>=r01Opening)){
    location.reload()
    return
  }
  try{
    const estimate=preview?indiaModel(city,value):undefined
    let next=estimate?.day
    let prepared:ReturnType<typeof simulate>|undefined
    if(periods){
      if(!profile){
        const response=await fetch('./'+city+'/profiles.json')
        if(!response.ok)throw Error('Missing profile')
        profile=await response.json() as Profile
      }
      if(ticket!==generation)return
      const result=await buildProfile(profile,value)
      next=result.day
      prepared=result.model
      sample=profile.samples.find(s=>s.id===value)!
    }
    if(!next){
      const prefix=online&&!taipei?city+'/':''
      if(reference?.date===value)next=reference
      else if(archived(city,value)){
        next=await archiveDay(value)
        if(online&&value===basis.id)reference=next
      }
      else{
        const response=await fetch('./'+prefix+value+'.json')
        if(!response.ok||!response.headers.get('content-type')?.includes('json'))throw Error('Missing dataset')
        next=await response.json() as Day
        if(online&&value===basis.id)reference=next
      }
    }
    if(ticket!==generation)return
    if(!preview&&next.date!==value)throw Error('Date mismatch')
    if(!preview&&Array.from({length:14},(_,i)=>8+i).some(h=>!next.hours?.includes(h))){
      unavailable('Missing hourly observations. This day cannot be replayed.')
      return
    }
    const topology=JSON.stringify([next.names,next.lines,next.codes])
    if(network&&topology!==network){
      // R01 first appears in service on 30 August. Rebuild both renderers
      // from the selected URL so no station IDs survive the topology change.
      if(taipei&&day.names.length!==next.names.length){location.reload();return}
      throw Error('Unexpected network')
    }
    network=topology
    const model=estimate??prepared??simulate(next)
    if(!scene){
      date.disabled=true
      try{scene=await createScene(next,model.runs)}
      finally{date.disabled=false}
      labels=stationLabels(next,scene.stations,station)
    }else scene.update(model.runs)
    if(ticket!==generation)return
    day=next
    if(!diagram)diagram=createDiagram(day,model.runs,station,paint)
    else diagram.update(model.runs)
    pairs=undefined
    runs=model.runs
    diagram.onRide(ride)
    totals=stationStats(day,model.runs)
    changes=day.names.map(()=>0)
    for(const run of model.runs){
      const ids=day.lines[run.line].ids
      run.transferOff.forEach((n,j)=>{changes[ids[run.dir===1?j:ids.length-1-j]]+=n})
    }
    const weight=String(dotWeight(model.runs))
    get('#legend b').textContent=get('#weight').textContent=weight
    if(preview){
      estimatedStops=Array.from({length:25},()=>day.names.map(()=>[0,0]))
      for(const r of runs){
        const ids=day.lines[r.line].ids
        r.board.forEach((count,i)=>{
          const row=estimatedStops[Math.floor((r.start+i*r.step)/60)][ids[r.dir===1?i:ids.length-1-i]]
          row[0]+=count;row[1]+=r.off[i]
        })
      }
      get('#summary').textContent=day.names.length+' stations · Fully modeled'
      get('footer p').textContent='Estimated flows · No observed counts'
      get('#counts').textContent=dateLabel(value)+' · '+format(model.total)+' simulated boardings.'
    }else if(source){
      get('#method h2').textContent=title+' · '+day.profile
      const count=format(model.total)
      get('#summary').textContent=modeled?day.names.length+' stations · Fully modeled':count+(city==='switzerland'?' · Estimated flows · Partial coverage':' rides · Estimated flows')
      get('footer p').textContent=modeled?'Illustrative flows · No observed counts':city==='switzerland'?'Estimated passenger flows · Partial coverage':'Estimated passenger flows · Modeled trains'
      get('#counts').textContent=day.names.length+' mapped stations · '+count+(modeled?' simulated trips. ':' estimated rides. ')+format(model.unplaced)+' outside service. '+format(model.transfers)+' modeled changes, including branch joins.'
      get('#sources').textContent=source.estimate.method+(city==='switzerland'?'':' Routes minimize stops. Start hours and transfers are estimates.')
    }else{
      get('#weekday').textContent=day.period?'Daily average · '+day.period:new Date(value+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'})
      get('#counts').textContent=(day.period?'Estimated daily average over 91 days · ':'')+format(model.total)+' journeys between included stations. We set aside '+format(model.local)+' same-station records and '+format(model.unplaced)+' outside the model schedule. '+format(model.total-model.local-model.unplaced)+' journeys were assigned to trains, with '+format(model.transfers)+' modeled transfers.'
      if(taipei){
        const gap=day.official!-day.mirrored!
        get('#sources').textContent=day.unavailableExits?
          'TRTC hourly station pairs · '+format(day.mirrored!)+' trips across '+(day.names.length-day.unavailableExits.length)+' reported exit stations. Eleven stations lack exit data. Origins count trips to covered exits only. Official daily average '+format(day.official!)+', a difference of '+format(Math.abs(gap))+' ('+(100*Math.abs(gap)/day.official!).toFixed(3)+'%).':
          'Six lines · 2022. Station totals cover all recorded destinations and origins, including same-station trips. The ShihWen mirror contains '+format(day.mirrored!)+' system journeys, '+gap+' fewer than the official '+format(day.official!)+' ('+(100*gap/day.official!).toFixed(3)+'%). Individual counts have not been checked against the original file. No records for 02:00–04:59.'
      }
      if(bay){
        get('#sources').textContent='Provisional BART hourly exit counts by station pair. Service-day hours after midnight belong to the preceding operating date. Shared tracks are simplified. Timing and transfers are modeled.'
      }else if(malaysia){
        get('#sources').textContent='Commuter rail · '+format(day.official!)+' transactions per day on average. '+format(day.official!-model.total)+' have an unknown or out-of-network endpoint. Totals include only mapped pairs. Lines connect published stops schematically.'
      }else if(!taipei){
        get('#sources').textContent='The station entry file reports '+format(day.entryTotal!)+' entries. The station-pair file reports '+format(model.total)+' exits. The difference is unresolved. Gate counts are shown as reported. Transfers and train movements are modeled.'
      }
      get('#summary').textContent=format(model.total)+(day.period?' · Estimated flows':(malaysia?' transactions · ':(bay&&online?' provisional · ':' journeys · '))+day.names.length+' stations')
    }
    if(online&&!source&&!preview)get('footer p').textContent=sourceFooter
    message.hidden=true
    get('#clock').hidden=false
    get('main').hidden=false
    seconds=last=0;time=540
    ready=true
    controls()
    if(selected>=0)station(selected)
    else {if(schematic)diagram.resize();else labels.refresh();paint()}
    const tool=query.get("tool")
    if(ticket===1&&online&&tool&&navigation(tool,malaysia,!preview)&&(!preview||!["destinations","pulse","compare"].includes(tool)))explore(tool)
    Object.assign(window,{renderFrame:(s:number)=>{
      if(!exporting){exporting=true;hidden=true;controls()}
      if(schematic)diagram!.draw(replayTime(540,s),false,true)
      else scene.draw(replayTime(540,s),s,false)
    }})
  }catch(e){
    if(ticket!==generation)return
    ready=false
    get('main').hidden=get('footer').hidden=get('aside').hidden=true
    message.hidden=false
    unavailable(online||taipei?'No local ridership data for this date. Try another day or retry.':'No local ridership data. Run npm run data before starting the replay.')
    console.error(e)
  }
}
function view(next:boolean){
  if(!ready||schematic===next)return
  schematic=next
  const url=new URL(location.href)
  if(next)url.searchParams.set('view','schematic')
  else url.searchParams.delete('view')
  if(location.protocol!=='file:')history.replaceState(null,'',url)
  labels.clear();controls()
  if(next){diagram!.focus(selected);controls()}
  else labels.refresh()
  paint()
}
get('#mapView').onclick=()=>view(false)
get('#schemaView').onclick=()=>view(true)
get('#plus').onclick=()=>{diagram!.zoom(1.25);controls()}
get('#minus').onclick=()=>{diagram!.zoom(.8);controls()}
function pause(){playing=!playing;controls()}
function change(){
  if(riding){station(-1);return}
  if(panned&&!schematic){panned=false;scene.resetPan();controls();labels.refresh();paint();return}
  if(schematic){diagram!.toggleFit();controls();paint();return}
  if(selected>=0){station(-1);return}
  overview=!overview;controls();labels.refresh();paint()
}
function hide(){hidden=!hidden;labels.clear();controls();if(!hidden&&!schematic)labels.refresh();paint()}
get('#play').onclick=pause
get('#camera').onclick=change
get('#hide').onclick=hide
get('#labels').onclick=()=>{show=!show;controls();if(!schematic)labels.refresh();paint()}
get('article button').onclick=()=>station(-1)
const surface=get('main')
let drag:{id:number,x:number,y:number,train?:Run}|undefined,moved=false
function moveMap(dx:number,dy:number,factor=1,x=innerWidth/2,y=innerHeight/2){
  if(!ready||schematic)return
  if(riding&&factor===1)station(-1)
  if(!panned&&!riding){panned=true;controls();labels.refresh(false)}
  if(factor!==1)scene.zoomAt(factor,x,y)
  if(!riding&&(dx||dy))scene.pan(dx,dy)
  paint()
  if(factor<1&&!reduced&&!document.querySelector('dialog[open],:focus-visible')){
    document.body.classList.add('clear-map')
    wheelTimer=window.setTimeout(revealControls,650)
  }
}
surface.addEventListener('wheel',e=>{
  if(!ready||schematic)return
  e.preventDefault()
  const motion=wheelMotion(e)
  if(motion.pan||motion.factor!==1)moveMap(-motion.pan,0,motion.factor,e.clientX,e.clientY)
},{passive:false})
const touches=new Map<number,{x:number,y:number}>()
surface.onpointerdown=e=>{
  if(schematic||!ready||e.button!==0)return
  if(e.pointerType==='touch'){
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(touches.size>1){
      for(const id of touches.keys())surface.setPointerCapture(id)
      moved=true
      drag=undefined
      return
    }
  }
  if(!e.isPrimary)return
  moved=false
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,train:scene.hit(e.clientX,e.clientY)}
}
surface.addEventListener('pointermove',e=>{
  const finger=touches.get(e.pointerId)
  if(finger&&touches.size===2){
    const other=[...touches.values()].find(p=>p!==finger)!
    const x=(finger.x+other.x)/2,y=(finger.y+other.y)/2
    const length=Math.max(1,Math.hypot(finger.x-other.x,finger.y-other.y))
    finger.x=e.clientX;finger.y=e.clientY
    const next=Math.max(1,Math.hypot(finger.x-other.x,finger.y-other.y))
    // pan() uses the last rendered scale. Zoom about the new midpoint
    // so its old world point follows both fingers without drift.
    const px=(finger.x+other.x)/2,py=(finger.y+other.y)/2
    moveMap(px-x,py-y,next/length,px,py)
    return
  }
  if(finger){finger.x=e.clientX;finger.y=e.clientY}
  if(!drag||e.pointerId!==drag.id||!e.buttons||!ready)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!moved&&Math.hypot(dx,dy)<5)return
  if(!moved){surface.setPointerCapture(e.pointerId);surface.classList.add('dragging')}
  moved=true;drag.x=e.clientX;drag.y=e.clientY
  moveMap(dx,dy)
})
surface.onpointerup=e=>{
  surface.classList.remove('dragging')
  touches.delete(e.pointerId)
  if(touches.size===1){
    const [id,point]=touches.entries().next().value!
    drag={id,...point}
  }
}
surface.onpointercancel=e=>{
  surface.classList.remove('dragging')
  touches.delete(e.pointerId)
  drag=undefined
}
get('#geography').onkeydown=e=>{
  if(e.code==='Escape'&&tools.open){e.preventDefault();tools.close();return}
  const step:Record<string,[number,number]>={ArrowUp:[0,80],ArrowDown:[0,-80],ArrowLeft:[80,0],ArrowRight:[-80,0]}
  if(step[e.key]){e.preventDefault();moveMap(...step[e.key])}
  if(!e.ctrlKey&&!e.metaKey&&['+','=','-'].includes(e.key)){
    e.preventDefault()
    moveMap(0,0,e.key==='-'?.8:1.25)
  }
}
surface.onclick=e=>{
  if(!ready)return
  if(schematic){if(hidden)hide();return}
  const train=drag?.train
  drag=undefined
  if(moved){moved=false;return}
  if(!hidden&&train&&!(e.target as HTMLElement).closest('[data-station]')){ride(train);return}
  const id=labels.nearest(e)
  if(!hidden&&id>=0)station(id)
  else if(!hidden&&scene.showFlow(e.clientX,e.clientY))return
  else if(!hidden&&selected>=0)station(-1)
  else hide()
}
get('#info').onclick=()=>(get('#method') as HTMLDialogElement).showModal()
slider.oninput=()=>{time=+slider.value;paint()}
// Reserve the measured header space when a station card and the timeline
// share a short screen. Recompute after theme, date and orientation changes.
const chromeBounds=new ResizeObserver(()=>{
  const top=Math.max(...['header','aside'].map(tag=>get(tag).getBoundingClientRect().bottom))
  get('.replay-stack').style.setProperty('--controls-bottom',Math.ceil(top)+'px')
})
for(const tag of ['header','aside','#experiences'])chromeBounds.observe(get(tag))
// Re-evaluate only on layout changes, never as individual trains move.
const stationBounds=new ResizeObserver(()=>{
  if(!ready||selected<0||hidden||schematic||tour)return
  placeStation()
  labels.refresh(false)
  paint()
})
for(const target of [stack,get('header'),get('aside')])stationBounds.observe(target)
let resizeEnd=0
onresize=()=>{
  if(!ready)return
  if(tour){tour.reframe();return}
  if(schematic){diagram!.resize();paint();return}
  placeStation()
  if(!hidden)labels.refresh(false)
  paint()
  clearTimeout(resizeEnd)
  resizeEnd=window.setTimeout(()=>{if(ready&&!hidden&&!schematic){labels.refresh(false);paint()}},260)
}
onkeydown=e=>{
  if(e.code==='Escape'&&tools.open){e.preventDefault();tools.close();return}
  if(!ready||document.querySelector('dialog[open]')||e.repeat||e.target===date||e.target===picker)return
  if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();pause()}
  if(e.code==='KeyO')change()
  if(e.code==='KeyH'||e.code==='Escape'&&hidden)hide()
  else if(e.code==='Escape'&&(selected>=0||riding))station(-1)
}
{
  date.hidden=preview||typical
  const quick=document.createElement('div')
  quick.id='quick'
  get('header').insertBefore(quick,get('#views'))
  for(const d of days){
    const button=document.createElement('button')
    if(periods)button.title=periods[d]
    button.textContent=online&&!typical?dateLabel(d):typical?compact[d]??periods![d]:preview?dateLabel(d):new Date(d+'T00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short'})
    button.onclick=()=>choose(d)
    button.value=d
    quick.append(button)
    const retry=button.cloneNode(true) as HTMLButtonElement
    retry.onclick=()=>choose(d)
    get('#dates').append(retry)
  }
  date.onchange=()=>choose(date.value)
}
function dateLabel(d:string){
  if(online&&!periods&&!preview)return 'Sep–Nov 2026'
  return d==='model-2026-12'?'Dec 2026 model':new Date(d+'T00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'})
}
period.onclick=()=>{
  expanded=!expanded
  displayPeriod()
  if(ready){
    if(schematic)diagram?.resize()
    else labels.refresh(false)
    paint()
  }
}
displayPeriod()
date.value=preview||typical?'':record
void load(record)
requestAnimationFrame(loop)

const tools=get('#tools') as HTMLDialogElement,root=get('#toolBody')
let cleanup:(()=>void)|undefined
let tour:ReturnType<typeof mapTour>|undefined
let projection:Feature={}
function project(data:Feature){
  projection=data
  tour?.show(data)
}
let modeNow=''
const foldPanel=get('#foldPanel')
const phone=matchMedia('(max-width:760px) and (orientation:portrait)')
let scrollBeforeFold=0
function fold(collapsed:boolean,tall=false){
  const wasCollapsed=tools.classList.contains('compact')
  if(collapsed&&!wasCollapsed)scrollBeforeFold=tools.scrollTop
  tools.classList.toggle('tall',tall)
  tools.classList.toggle('compact',collapsed)
  foldPanel.ariaExpanded=String(!collapsed)
  foldPanel.textContent=collapsed?'‹':'›'
  foldPanel.ariaLabel=collapsed?'Show controls':'Collapse controls'
  foldPanel.title=foldPanel.ariaLabel
  if(!collapsed&&wasCollapsed)tools.scrollTop=scrollBeforeFold
  if(tools.open)tour?.reframe()
}
let gripStart=0,swiped=false
foldPanel.onpointerdown=e=>{
  swiped=false
  if(!phone.matches)return
  gripStart=e.clientY
  foldPanel.setPointerCapture(e.pointerId)
}
foldPanel.onpointerup=e=>{
  if(!foldPanel.hasPointerCapture(e.pointerId)||!phone.matches)return
  const distance=e.clientY-gripStart
  if(Math.abs(distance)<24)return
  swiped=true
  if(distance>0)fold(!tools.classList.contains('tall'))
  else fold(false,!tools.classList.contains('compact'))
}
foldPanel.onclick=e=>{
  if(!e.detail||!swiped)fold(!tools.classList.contains('compact'))
  swiped=false
}
foldPanel.onkeydown=e=>{
  if(!phone.matches)return
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){
    e.preventDefault()
    fold(false,e.key==='ArrowUp')
  }
}
phone.onchange=()=>{if(tools.open)fold(false)}
function mapLayout(active:boolean){
  document.body.classList.toggle('mapTools',active)
  for(const tag of ['header','footer','aside','#experiences','article','main'])get(tag).inert=active
  get('#geography').hidden=!active&&schematic
  tools.classList.toggle('dock',active)
  if(!active)fold(false)
  if(active){
    if(schematic)scene.draw(time,seconds,true)
    tour=mapTour(day,scene.stations,tools,v=>scene.draw(projection.time??projection.watch?.time??time,seconds,overview,selected,v),scene.camera())
  }else{
    tour?.close();tour=undefined
    if(ready){
      if(schematic)diagram!.resize()
      else labels.refresh()
      paint()
    }
  }
}
function dispose(){
  cleanup?.();cleanup=undefined;root.replaceChildren()
}
tools.onclose=()=>{
  if(tools.open)return
  dispose();projection={};last=0
  mapLayout(false)
  controls()
  get('#'+sectionName.toLowerCase()).focus({preventScroll:true})
  if(location.protocol!=='file:'&&query.has('tool')){
    const url=new URL(location.href);url.searchParams.delete('tool');history.replaceState(null,'',url)
  }
}
// Secondary networks use the same historical basis and allowlist as the home page.
async function loadComparison(id:string){
  if(!online)throw Error('Comparison requires the public build')
  if(networks.includes(id))return indiaModel(id,todayBasis(id,modelDates(id)).id)
  if(!Object.hasOwn(cities,id))throw Error('Unknown network')
  const key=todayBasis(id,cities[id]).id
  if(!cities[id].includes(key))throw Error('No matching profile')
  const profile=Object.hasOwn(sources,id)
  if(archived(id,key)){
    const day=await archiveDay(key)
    return {day,runs:simulate(day).runs}
  }
  const response=await fetch('./'+(id==='taipei'?'':id+'/')+(profile?'profiles':key)+'.json')
  if(!response.ok)throw Error('Network unavailable')
  if(profile){
    const result=await buildProfile(await response.json(),key)
    return {day:result.day,runs:result.model.runs}
  }
  const next:Day=await response.json()
  if(next.date!==key||!Array.from({length:14},(_,i)=>8+i).every(h=>next.hours?.includes(h)))throw Error('Incomplete day')
  return {day:next,runs:simulate(next).runs}
}
let sectionName:Section='Explore'
let originStation=-1
let menuScroll=0
function explore(mode='',returning=''){
  if(tools.classList.contains('compact')||tools.classList.contains('tall'))fold(false)
  const opening=!tools.open
  const watchTime=!opening&&(modeNow==='heartbeat'||modeNow==='wake')?projection.watch?.time:undefined
  modeNow=mode
  const feature=navigation(mode,malaysia,!preview)
  if(feature)sectionName=feature.section
  if(opening){scene.clearFlow();originStation=selected}
  if(opening)menuScroll=0
  dispose()
  get('#context').textContent=title+' · '+(day.period?day.period+' · Estimated flows':day.profile?day.profile+(city==='switzerland'?'':' · Estimates'):preview?dateLabel(day.date)+' · Estimates':day.date)
  get('#toolName').textContent=feature?.title??sectionName
  tools.dataset.mode=mode
  if(opening){
    tools.show()
    mapLayout(true)
  }
  project({caption:mode==='film'?title+' · Cinematic export':title+' · '+day.names.length+' stations'})
  if(!reduced)root.animate([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'})
  tools.scrollTop=0
  if(!mode){
    project({caption:'Tap a station to inspect it',pick:id=>{
      originStation=id
      explore('lens')
    }})
    const grid=document.createElement('div')
    grid.className='ideas';grid.setAttribute('role','group');grid.ariaLabel=sectionName;root.append(grid)
    for(const id of menus[sectionName]){
      const [name,description]=features[id]
      const b=document.createElement('button')
      b.dataset.tool=id
      b.disabled=!online&&id==='twin'
      const label=document.createElement('b')
      const copy=document.createElement('span')
      label.textContent=name;copy.append(label,b.disabled?'Public networks only':description)
      b.append(copy)
      b.onclick=()=>{menuScroll=tools.scrollTop;explore(id)}
      grid.append(b)
    }
    if(returning){
      tools.scrollTop=menuScroll
      root.querySelector<HTMLButtonElement>('[data-tool="'+returning+'"]')?.focus({preventScroll:true})
    }
    return
  }
  const back=document.createElement('button')
  const direct=menus[sectionName].length===1
  back.textContent='← '+sectionName
  back.onclick=()=>explore('',feature?.parent)
  back.className='back'
  const panel=document.createElement('div')
  if(!direct)root.append(back)
  const tabs=feature?.tabs??[]
  if(tabs.length>1){
    const bar=document.createElement('div')
    bar.className='variants';bar.setAttribute('role','group');bar.ariaLabel=feature!.title
    for(const [key,label] of tabs){
      const button=document.createElement('button')
      button.dataset.variant=key;button.textContent=label
      button.ariaPressed=String(mode===key)
      button.onclick=()=>{
        if(key===mode)return
        if(mode==='stories'||mode==='person'){
          const [start,end]=panel.querySelectorAll('select')
          if(start?.value&&end?.value)journeyPair=[Number(start.value),Number(end.value)]
        }
        if(mode==='rivers'&&projection.station!==undefined)originStation=projection.station
        if(mode==='destinations')originStation=Number(panel.querySelector('select')?.value??originStation)
        explore(key)
        root.querySelector<HTMLButtonElement>('[data-variant="'+key+'"]')?.focus({preventScroll:true})
      }
      bar.append(button)
    }
    root.append(bar)
  }
  root.append(panel)
  const focusTarget=direct?get('#tools form button'):back
  focusTarget.focus({preventScroll:true})
  if((source||modeled)&&!['history','twin','last'].includes(mode)){
    const note=document.createElement('p')
    note.className='note'
    note.textContent=modeled?'Fully modeled from station geography. No observed passenger counts.':'Estimated passenger flows. Station pairs, hours, routes and transfers are modeled.'
    if(mode==='xray')note.textContent=modeled?'Fully modeled · No observed counts':'Estimated passenger flows'
    if(city==='switzerland')note.textContent='Estimated passenger flows · Partial coverage'
    root.insertBefore(note,panel)
  }
  if(mode==='xray'){
    cleanup=xray(panel,day,runs,project,originStation,time,city)
    const stationChoice=panel.querySelector('select')
    if(stationChoice){
      const links=document.createElement('div')
      links.className='junctionActions'
      for(const [label,key] of [['Start journey','stories'],[preview?'Flows':'Destinations',preview?'rivers':'destinations']]){
        const b=document.createElement('button');b.textContent=label
        b.onclick=()=>{originStation=Number(stationChoice.value);if(key==='stories')fromHere(originStation);else explore(key)}
        links.append(b)
      }
      panel.append(links)
    }
  }
  else if(mode==='person')cleanup=person(panel,day,runs,project,journeyPair)
  else if(mode==='twin'){
    const available=Object.fromEntries(cityIds.map(id=>[id,metroNames[id]]))
    cleanup=twin(panel,city,day,runs,available,loadComparison)
  }else if(mode==='reach'||mode==='last')cleanup=travel(panel,day,runs,city,mode==='last',project,selected)
  else if(mode==='dna')cleanup=poster(panel,day,runs,city,title)
  else if(mode==='lens')cleanup=lens(panel,day,runs,project,originStation,time)
  else if(mode==='postcard'&&online&&(preview||city!=='bengaluru'))cleanup=postcard(panel,day,runs,city,title,project,selected)
  else if(mode==='wake'||mode==='heartbeat')cleanup=watch(panel,day,runs,mode,project,watchTime)
  else if(mode==='what')cleanup=scenario(panel,day,project,runs,selected)
  else if(mode==='ride'){
    panel.append('Choose a direction to ride. Use Play to move if paused.')
    const list=document.createElement('div');list.className='rides';panel.append(list)
    const seen=new Set<string>()
    function pick(id:number){
      choice.replaceChildren()
      const options=active.flatMap(r=>{
        const ids=day.lines[r.line].ids
        const index=ids.indexOf(id)
        if(index<0)return []
        const stop=r.dir===1?index:ids.length-1-index
        const wait=r.start+stop*r.step-time
        if(stop===ids.length-1||wait<=-dwell)return []
        return [{r,wait}]
      }).sort((a,b)=>a.wait-b.wait)
      const best=options[0]
      if(!best){
        project({pick,origin:id,caption:day.names[id]+' · No approaching train in this replay frame'})
        return
      }
      const ids=day.lines[best.r.line].ids
      const toward=day.names[best.r.dir===1?ids.at(-1)!:ids[0]]
      project({pick,origin:id,caption:day.names[id]+' → '+toward})
      const button=document.createElement('button')
      button.textContent='Ride from '+day.names[id]+' toward '+toward+' · '+Math.max(0,Math.ceil(best.wait))+' min to stop (est.)'
      button.onclick=()=>board(best.r)
      choice.replaceChildren(button)
      tools.scrollTop=0
    }
    const choice=document.createElement('div')
    choice.className='mapOnly rideChoice'
    panel.insertBefore(choice,list)
    function board(r:Run){
      const from=tour&&!schematic&&!reduced?scene.camera():undefined
      tools.close()
      if(tour)mapLayout(false)
      ride(r)
      if(from){scene.flyFrom(from);paint()}
    }
    const active=runs.filter(r=>phase(r,time)&&r.start+r.step*(r.load.length-1)>time)
    active.sort((a,b)=>a.line-b.line||a.dir-b.dir||b.start-a.start)
    for(const r of active){
      const {ids,key}=day.lines[r.line]
      const tag=key+r.dir
      if(seen.has(tag))continue
      seen.add(tag)
      const i=phase(r,time)!.i
      const name=(j:number)=>day.names[ids[r.dir===1?j:ids.length-1-j]]
      const b=document.createElement('button')
      b.textContent=titles[key]+' → '+name(ids.length-1)+' · Next '+name(i+1)
      b.style.borderLeft='6px solid '+palette[key]
      const highlight=()=>{const stops=r.dir===1?ids:ids.slice().reverse()
        project({pick,origin:stops[i+1],caption:titles[key]+' · Next '+name(i+1)})}
      if(seen.size===1)highlight()
      b.onmouseenter=b.onfocus=highlight
      b.onclick=()=>board(r)
      list.append(b)
    }
    if(!seen.size)project({pick,caption:'No trains underway'})
    if(!seen.size)list.append('No trains underway. Move the playback slider and try again.')
  }else if(mode==='stories')cleanup=stories(panel,day,city,project,journeyPair)
  else if(mode==='rivers')cleanup=rivers(panel,day,city,project,originStation)
  else if(mode==='history')cleanup=evolution(panel,day,city,online||city!=='bengaluru'?project:undefined)
  else if(mode==='film'){
    const focus=cinematicFocus(day,runs,totals)
    const names=day.names.map((name,id)=>day.english?.[id]||name)
    const center=(id:number,at:number)=>project({focus:[id],time:at,caption:names[id]+' · Cinematic'})
    center(focus.station,focus.time)
    const stop=clip(panel,get('#geography') as HTMLCanvasElement,city,day.date,focus.time,(at,s)=>{
      const t=replayTime(at,s)
      projection.time=t
      scene.draw(t,seconds,overview,-1,tour?.filmCamera())
    },()=>tour?.restoreCamera(),{names,initial:focus.station,center,peak:id=>stationPeak(day,runs,id)},day.period)
    cleanup=()=>{stop();paint()}
  }else cleanup=insights(panel,preview?{...day,date:'',trips:[]}:day,city,mode,originStation,project)
}
for(const group of sections)get('#'+group.toLowerCase()).onclick=()=>{
  sectionName=group
  journeyPair=undefined
  explore(menus[group].length===1?menus[group][0]:'')
}
get('#inside').onclick=e=>{e.preventDefault();explore('xray')}
get('#discover').onclick=e=>{e.preventDefault();explore(preview?'rivers':'destinations')}
get('#startHere').onclick=e=>{e.preventDefault();fromHere(selected)}
get('#magnify').onclick=e=>{e.preventDefault();explore('lens')}
