import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'

// Apply operator display spellings after matching passenger records to station IDs.
const labels=JSON.parse(readFileSync('data/station-labels.json','utf8'))
export const averages=JSON.parse(readFileSync('data/averages.json','utf8'))

export function reviewAverage(id,path){
  const {stations,first,last,digest}=averages[id]
  const month=Number(first.slice(5,7))
  const end=new Date(Date.UTC(2026,month+2,0))
  if(!/^2026-(0[789]|10)-01$/.test(first)||last!==end.toISOString().slice(0,10)||
     !/^2026-(0[789]|1[012])-\d\d$/.test(stations)||new Date(stations).toISOString().slice(0,10)!==stations||
     Date.now()<end.getTime()+86400000)throw Error('Incomplete quarter for '+id)
  const bytes=readFileSync(path)
  const raw=id==='taipei'?gunzipSync(bytes):bytes
  if(createHash('sha256').update(raw).digest('hex')!==digest)throw Error('Unreviewed average for '+id)
  const data=JSON.parse((id==='taipei'?raw.subarray(0,raw.indexOf(10)):raw).toString())
  const days=1+(end-Date.parse(first))/86400000
  if(id==='switzerland'){
    const [sample]=data.samples
    if(first!=='2026-07-01'||days!==92||data.quarterlyTotal!==138560000||data.samples.length!==1||
       sample.id!=='2026-Q3'||!sample.modeled||!sample.label.includes('Partial coverage')||
       sample.entries.length!==data.names.length||!sample.entries.every(n=>Number.isSafeInteger(n)&&n>=0)||
       sample.entries.reduce((a,b)=>a+b,0)!==Math.round(data.quarterlyTotal/days))
      throw Error('Swiss partial-coverage baseline mismatch')
  }else if(id==='madrid'){
    const totals=Array.from({length:3},(_,i)=>data.monthlyTotals['2026-'+String(month+i).padStart(2,'0')])
    const sum=a=>a.reduce((x,y)=>x+y,0)
    if(!totals.every(n=>n>0)||data.samples.length!==1||sum(data.samples[0].entries)!==Math.round(sum(totals)/days))
      throw Error('Missing monthly totals')
  }else if(data.date!==last||data.dailyTotals.length!==days||!data.dailyTotals.every(n=>n>0))
    throw Error('Missing service days for '+id)
  if(Object.hasOwn(labels,id)){
    const replacements=labels[id]
    for(const key of Object.keys(replacements)){
      if(!data.names.includes(key))throw Error('Stale '+id+' station alias: '+key)
    }
    data.names=data.names.map(name=>Object.hasOwn(replacements,name)?replacements[name]:name)
    if(new Set(data.names).size!==data.names.length)throw Error('Ambiguous station labels in '+id)
    return {bytes:Buffer.from(JSON.stringify(data)),data}
  }
  return {bytes,data}
}
