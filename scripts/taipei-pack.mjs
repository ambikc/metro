// Lossless station-pair archive. Store the low and high bytes separately so
// common small counts compress well. Each date can be fetched independently.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {snapshots} from './current-release.js'
const taipeiDates=[snapshots.taipei.passengers]
import assert from 'node:assert/strict'
const audit=createHash('sha256')
let size=0,sum=0
for(const date of taipeiDates){
  const path='public/taipei/'+date
  const {trips,...day}=JSON.parse(readFileSync(path+'.json'))
  assert.equal(day.date,date)
  const n=day.names.length
  assert.equal(n,date<'2026-08-30'?119:120)
  assert.ok(Math.abs(day.official-day.mirrored)<day.official*.0025)
  const cells=24*n*n
  const counts=Buffer.alloc(cells*2)
  const out=Array(n).fill(0),into=out.slice()
  const hours=Array.from({length:n},()=>Array(24).fill(0))
  for(const [h,a,b,c] of trips){
    const i=(h*n+a)*n+b
    assert.ok(day.hours.includes(h)&&a>=0&&a<n&&b>=0&&b<n&&Number.isInteger(c)&&c>0&&c<=65535)
    assert.ok(!counts[i]&&!counts[i+cells])
    counts[i]=c&255
    counts[i+cells]=c>>8
    out[a]+=c;into[b]+=c;hours[b][h]+=c
  }
  assert.deepEqual(out,day.origins)
  assert.deepEqual(into,day.exits)
  assert.equal(into.reduce((a,b)=>a+b),day.mirrored)
  day.hourlyExits.forEach((row,b)=>row.forEach((value,h)=>{
    assert.equal(value,day.hours.includes(h)&&!day.unavailableExits.includes(b)?hours[b][h]:null)
  }))
  const bytes=Buffer.concat([Buffer.from(JSON.stringify(day)+'\n'),counts])
  audit.update(bytes)
  const packed=gzipSync(bytes,{level:5})
  size+=packed.length
  sum+=day.mirrored
  writeFileSync(path+'.bin',packed)
}
console.log(taipeiDates.length,sum,size,audit.digest('hex'))
