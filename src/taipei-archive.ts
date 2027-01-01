import type {Day} from './engine.ts'

export const archived=(city:string,date:string)=>city==='taipei'&&date>='2026-07-01'

export async function archiveDay(date:string){
  const response=await fetch('./taipei/'+date+'.bin')
  if(!response.ok||!response.body)throw Error('Missing Taipei data')
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
  const split=bytes.indexOf(10)
  const day=JSON.parse(new TextDecoder().decode(bytes.subarray(0,split))) as Day
  const n=day.names.length,cells=24*n*n
  const counts=bytes.subarray(split+1)
  if(day.date!==date||counts.length!==2*cells)throw Error('Invalid Taipei archive')
  // Banqiao has two reporting points with the same official name.
  // Keep the two IDs and their trip cells distinct throughout the replay.
  day.names=day.names.map((name,i)=>{
    const code=day.codes?.[i]
    return code==='Y16'||code==='BL07'?code+' · 板橋':name
  })
  day.trips=[]
  let total=0
  for(let i=0;i<cells;i++){
    const count=counts[i]+256*counts[i+cells]
    if(!count)continue
    day.trips.push([Math.floor(i/(n*n)),Math.floor(i/n)%n,i%n,count])
    total+=count
  }
  if(total!==day.mirrored)throw Error('Incomplete Taipei day')
  return day
}
