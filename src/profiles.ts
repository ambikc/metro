import {specs,packedStationBits,type Day,type Point} from './engine.ts'
import {stopTrees} from './analysis.ts'
import {palette,titles} from './lanes.ts'
import {split,hours,weights} from './india-model.ts'

export type Sample={
  id:string,label:string,modeled?:boolean,missing?:number[],suppressed?:number[],combined?:number[][],activity?:number[],
  entries?:number[],exits?:number[],hourly?:number[][],pairs?:[number,number,number][]
}
export type Profile={
  names:string[],japanese?:string[],coords:Point[],lines:{key:string,title:string,color:string,ids:number[],years?:number[]}[],samples:Sample[]
}

const simulation='All volumes are simulated. For visual scale the total is 5,000 journeys per mapped station. The model weights stations by connectivity and proximity, then distributes starts over two assumed peaks. No passenger counts are used.'
const wikidata='Wikidata contributors · CC0'
type Source={credit:string,scope:string,zone:string,lines:number,synthetic?:boolean,estimate:{method:string,credits:string[]}}
function illustrative(lines:number,zone:string,scope:string,credit=wikidata):Source{
  return {lines,zone,scope,credit,synthetic:true,estimate:{method:simulation,credits:[credit,'December 2026 geography · Fully modeled flows']}}
}
export const sources:Record<string,Source>={
  shanghai:illustrative(19,'UTC+8','Shanghai Metro · Lines 1–18 and Pujiang. Simplified branches and interchanges.'),
  helsinki:illustrative(2,'Helsinki time','Helsinki–Espoo Metro · M1 and M2. Short turns and temporary changes are omitted.'),
  paris:illustrative(17,'Paris time','Métro only. Line 18 runs separately. No trips cross disconnected sections.','Île-de-France Mobilités · Oct–Dec 2026 · Licence Ouverte 2.0'),
  tokyo:illustrative(13,'JST','Tokyo Metro and Toei Subway. Shared names are grouped. Suburban through services are excluded.'),
  london:{
    credit:'TfL · London Datastore · DfT NaPTAN · OGL',zone:'London time',lines:11,
    scope:'Underground only. Branches and loop closures are drawn as separate paths.',
    estimate:{
      method:'98.9 million Underground journeys from 18 Oct to 14 Nov 2026, divided by 28. Station shares use current network connectivity and proximity. Destinations and two daily peaks are modeled.',
      credits:['TfL via London Datastore · DfT NaPTAN · © Crown copyright','Contains public sector information licensed under the Open Government Licence v2.0 and v3.0']
    }},
  switzerland:{
    credit:'BFS · OeV · opentransportdata.swiss',zone:'Swiss time',lines:211,
    scope:'Swiss passenger rail · Partial coverage. BFS reports 138.56 million provisional journeys in July–September 2026 for railways with at least 200 million passenger-km annually and complete comparison data. Smaller operators are excluded. The map covers a broader network.',
    estimate:{
      method:'We divide the quarterly figure by 92 days. Estimated starts follow scheduled calls on the December network. Destinations favor direct services and busier stops. Train times, two daily peaks, transfers and all station flows are modeled. No station counts were observed.',
      credits:['BFS · Public Transport Statistics (OeV) · 2 Dec 2026','opentransportdata.swiss · SBB · 19 Dec 2026','Adapted by Ambarish KC · Partial coverage']
    }},
  madrid:{
    credit:'INE · 11 Dec 2026 · CC BY 4.0 · Wikidata CC0',zone:'Madrid time',lines:13,
    scope:'Metro de Madrid · 13 lines including the Ramal. Monthly system totals are provisional. No observed station pairs or hourly counts.',
    estimate:{
      method:'The August–October INE totals are summed, divided by 92 calendar days and rounded. Station shares use network centrality and line count. Destinations use distance and estimated station activity. Hours use an illustrative two-peak pattern.',
      credits:['Elaboración propia con datos extraídos del sitio web del INE: www.ine.es','Table 20193 · 11 Dec 2026 · CC BY 4.0 · Wikidata CC0']
    }}
}

export function registerRoutes(profile:Profile){
  for(const [i,{key,color,title,ids}] of profile.lines.entries()){
    palette[key]=color
    titles[key]=title
    if(key.startsWith('ch')){
      // Stagger both directions of the illustrative half-hourly service.
      const minutes=3*(ids.length-1)
      const start=(i*7)%30-Math.floor(minutes/300)*300
      specs[key]=[minutes,30,start,start+15]
    }else specs[key]=[2*(ids.length-1),5,-120,-118]
  }
}

// Only distances are needed for the gravity model. Reuse a breadth-first
// traversal per origin instead of materializing every station path.
function distances(profile:Profile){
  const graph=profile.names.map(()=>[] as number[])
  for(const {ids} of profile.lines)ids.slice(1).forEach((b,i)=>{
    graph[ids[i]].push(b)
    graph[b].push(ids[i])
  })
  return (a:number)=>{
    const hops=graph.map(()=>-1),queue=[a]
    hops[a]=0
    for(const x of queue)for(const b of graph[x])if(hops[b]<0){
      hops[b]=hops[x]+1
      queue.push(b)
    }
    // Unreachable destinations get zero weight (e.g. the Paris Line 18 segment).
    return hops.map(h=>Math.max(0,h))
  }
}

// Country-scale profiles would otherwise allocate an hourly N×N matrix.
// Allocate equal-mass strata from a weighted distribution of reachable stops.
// A stable phase per hour avoids repeatedly picking the same few destinations.
const strata=8
function sparseDemand(profile:Profile,sample:Sample,bins:number[],record:(h:number,a:number,b:number,n:number)=>void){
  const entries=sample.entries!
  const tree=stopTrees(profile)
  const cumulative=new Float64Array(entries.length)
  let seed=17
  entries.forEach((count,a)=>{
    if(!count)return
    const {distance,changes}=tree(a)
    let sum=0
    for(let b=0;b<entries.length;b++){
      const d=distance[b]
      if(d)sum+=Math.sqrt(entries[b])*d*Math.exp(-d/5)*.12**changes[b]
      cumulative[b]=sum
    }
    if(!sum)throw Error('No reachable destinations for '+profile.names[a])
    split(count,sample.hourly?.[a]??weights).forEach((n,i)=>{
      const groups=Math.min(n,strata)
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const phase=seed/2**32
      let b=0,amount=0
      for(let j=0;j<groups;j++){
        const target=(j+phase)/groups*sum
        while(cumulative[b]<=target){
          if(amount){record(bins[i],a,b,amount);amount=0}
          b++
        }
        amount+=Math.floor((j+1)*n/groups)-Math.floor(j*n/groups)
      }
      if(amount)record(bins[i],a,b,amount)
    })
  })
}

export function profileDay(profile:Profile,id:string){
  const sample=profile.samples.find(s=>s.id===id)!
  const {names,coords}=profile
  registerRoutes(profile)
  const lines=profile.lines.map(({key,ids,years})=>({
    key,ids,years,path:ids.map(i=>coords[i]),indices:ids.map((_,i)=>i)
  }))
  const bins=sample.hourly?Array.from({length:24},(_,h)=>h):hours
  const day:Day={date:id,names,lines,codes:profile.japanese,basis:'inferredEntry',trips:[],hours:bins,reportedExits:sample.exits,
    profile:sample.label,entries:names.map(()=>0),exits:names.map(()=>0),
    hourlyEntries:names.map(()=>Array(24).fill(0)),hourlyExits:names.map(()=>Array(24).fill(null))}
  const bits=packedStationBits(names.length)
  const sparse=names.length>1024&&!sample.pairs
  const capacity=bins.length*(sample.pairs?.length??(sparse?strata*names.length:names.length**2))
  let used=0
  const packed=new Uint32Array(2*capacity)
  function record(h:number,a:number,b:number,n:number){
    if(!n)return
    if(a>=1<<bits||b>=1<<bits||n<0||n>0xffffffff||used>=packed.length)throw Error('Trip overflow')
    packed[used++]=(h<<(bits*2))|(a<<bits)|b
    packed[used++]=n
    day.entries![a]+=n
    day.exits![b]+=n
    day.hourlyEntries![a][h]+=n
  }
  if(sample.pairs){
    // Distribute each pair systematically, with a reproducible phase for
    // small pairs. The last bin absorbs any floating-point residual.
    const sum=weights.reduce((a,b)=>a+b)
    let seed=17
    for(const [a,b,n] of sample.pairs){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      let cumulative=seed/2**32,allocated=0
      hours.forEach((h,i)=>{
        cumulative+=weights[i]*n/sum
        const end=i===hours.length-1?n:Math.floor(cumulative)
        record(h,a,b,end-allocated)
        allocated=end
      })
    }
  }else if(sparse){
    sparseDemand(profile,sample,bins,record)
  }else{
    const hops=distances(profile)
    sample.entries!.forEach((count,a)=>{
      if(!count)return
      const attraction=hops(a).map((d,b)=>{
        return Math.sqrt((sample.exits??sample.entries!)[b])*d*Math.exp(-d/5)
      })
      const hourly=sample.hourly?.[a]??weights
      split(count,hourly).forEach((n,i)=>{
        if(n)split(n,attraction).forEach((v,b)=>record(bins[i],a,b,v))
      })
    })
  }
  day.packed=packed.subarray(0,used)
  return day
}
