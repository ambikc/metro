// The public build accepts only reviewed inputs. Dates describe the underlying
// service period or current station inventory, never the file download alone.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'

export const cutoff='2026-07-01'
export const snapshots=JSON.parse(readFileSync('data/current/catalog.json','utf8'))

export function reviewed(city,source){
  const {stations,passengers,digest}=snapshots[city]
  for(const date of passengers===null?[stations]:[stations,passengers]){
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<cutoff||new Date(date).toISOString().slice(0,10)!==date)
      throw Error('Invalid or outdated source for '+city)
  }
  const bytes=readFileSync(source)
  const content=source.endsWith('.bin')?gunzipSync(bytes):bytes
  if(createHash('sha256').update(content).digest('hex')!==digest)throw Error('Unreviewed '+city+' input')
  return bytes
}

// Illustrative volumes use an explicit scale, never a previous survey.
// Weight connected stations by the number and proximity of reachable stops.
export function project(city,geo){
  const {names,lines}=geo
  if(city==='madrid'){
    if(geo.samples.length!==1||geo.samples[0].id!==snapshots.madrid.passengers.slice(0,7))
      throw Error('Unreviewed INE period')
    return geo
  }
  if(geo.samples)throw Error('Unexpected passenger records in '+city)
  const graph=names.map(()=>new Set())
  for(const {ids} of lines)for(let i=1;i<ids.length;i++){
    graph[ids[i-1]].add(ids[i])
    graph[ids[i]].add(ids[i-1])
  }
  const weights=graph.map((neighbors,origin)=>{
    if(!neighbors.size)throw Error('Isolated station '+names[origin])
    const queue=[origin],dist=names.map(()=>-1)
    dist[origin]=0
    let score=0
    for(const i of queue)for(const j of graph[i])if(dist[j]===-1){
      dist[j]=dist[i]+1
      score+=1/dist[j]
      queue.push(j)
    }
    return score*Math.sqrt(neighbors.size)
  })
  const london=city==='london'
  const total=london?Math.round(98900000/28):5000*names.length
  const sum=weights.reduce((a,b)=>a+b)
  const shares=weights.map(w=>total*w/sum),entries=shares.map(Math.floor)
  const remainder=total-entries.reduce((a,b)=>a+b)
  const ranked=shares.map((v,i)=>({i,f:v-entries[i]})).sort((a,b)=>b.f-a.f)
  for(const {i} of ranked.slice(0,remainder))entries[i]++
  const id=london?'avg-2026':'model-2026-12'
  const label=london?'18 Oct–14 Nov 2026 · Daily average':'December 2026 geography · Fully modeled'
  return {...geo,samples:[{id,label,entries,modeled:true}]}
}
