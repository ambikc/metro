import {indiaLines} from './india-lines.ts'
import type {Day} from './engine.ts'

export const palette:Record<string,string>={
  bartYellow:'#eba917',bartOrange:'#fb8123',bartGreen:'#179855',bartRed:'#db3847',bartBlue:'#277cc1',bartAirport:'#767570',
  ktmSeremban:'#2450ad',ktmKlang:'#e95539',ktmIpoh:'#149577',ktmPadang:'#913abc',
  redShuttle:'#e94242',jadeShuttle:'#009968',orangeBranch:'#ff9219',circular:'#e5b326',
  sh2east:'#86b529',sh4:'#7753ac',sh4close:'#7753ac',sh5:'#a750bb',sh6:'#dc3074',
  sh10branch:'#aa69bd',sh11branch:'#913abc',sh16:'#2ebca4',
  sh1:'#e53240',sh2:'#86b529',sh3:'#edac0c',sh7:'#ed7921',sh8:'#008fce',
  sh9:'#69b8cb',sh10:'#aa69bd',sh11:'#8e293c',sh12:'#078368',sh13:'#ed789d',
  red:'#e94242',blue:'#246cdc',jade:'#04996b',brown:'#a35c36',orange:'#ff9219'}

export const titles:Record<string,string>={
  bartYellow:'Yellow',bartOrange:'Orange',bartGreen:'Green',bartRed:'Red',bartBlue:'Blue',bartAirport:'Oakland',
  ktmSeremban:'Seremban',ktmKlang:'Klang',ktmIpoh:'Ipoh',ktmPadang:'Padang Besar',
  redShuttle:'Xinbeitou',jadeShuttle:'Xiaobitan',orangeBranch:'Luzhou',circular:'Circular',
  sh2east:'2 East',sh3:'Line 3',sh4:'Line 4',sh4close:'4 Loop',sh5:'Line 5',sh6:'Line 6',sh7:'Line 7',
  sh9:'Line 9',sh10branch:'10 Branch',sh11:'Line 11',sh11branch:'11 Branch',sh12:'Line 12',sh13:'Line 13',sh16:'Line 16',
  sh1:'Line 1',sh2:'Line 2',sh8:'Line 8',sh10:'Line 10',
  red:'Red',blue:'Blue',jade:'Green',brown:'Brown',orange:'Orange'
}
for(const [key,[title,color]] of Object.entries(indiaLines)){
  titles[key]=title
  palette[key]=color
}
// Keep the route legible in overview and leave room for the cars and
// passengers at close zoom. Pixi scales world widths with the camera.
// Quantize on the same logarithmic grid as the map symbols so a moving
// camera can reuse the stroke geometry between size changes.
export function mapRailWidth(unit:number,scale:number){
  const width=Math.max(1.5/scale,Math.min(16*unit,6/scale))
  return 2**(Math.round(Math.log2(width)*12)/12)
}

export function diagramRailWidth(zoom:number){
  return Math.max(2,Math.min(8*zoom,10))
}

// Editorial row order and horizontal alignment only. Original station order
// is retained for run indices. Distances and times are deliberately absent.
const rows:Record<string,[number,number]>={
  bartAirport:[0,-4],bartOrange:[1,-12],bartGreen:[2,-12],bartBlue:[3,-8],bartYellow:[4,-13],bartRed:[5,-9],
  ktmSeremban:[0,-20],ktmKlang:[1,-21],ktmIpoh:[0,-11],ktmPadang:[1,1],
  // Align branch junctions with their parent corridors. Direction in the
  // diagram can be reversed independently of the timetable and route IDs.
  dlRed:[0,-14],dlYellow:[1,-12],dlViolet:[2,-1],dlBlue:[3,-25],dlBlueBranch:[4,8],
  dlGrey:[5,-17],dlGreenBranch:[6,-4],dlGreen:[7,-3],dlPink:[8,-14],dlPinkNorth:[9,-14],
  dlMagentaNorth:[10,-20],dlMagenta:[11,16],dlAirport:[12,2],dlRapid:[13,16],dlRapidLoop:[14,24],
  mum2B:[0,-3],mum3:[1,1],mum1:[2,-3],mum2A:[3,14],mum7:[4,14],mum9:[5,14],
  cmrlBlue:[0,-12],cmrlGreen:[1,-4],cmrlYellow:[2,-2],
  hydRed:[1,-10],hydBlue:[0,-13],hydGreen:[2,1],
  pink:[3,10],purple:[0,-22],green:[1,-16],yellow:[2,7],
  orangeBranch:[5,-1],redShuttle:[6,0],jadeShuttle:[7,-1],circular:[8,-6],
  brown:[0,-10],blue:[1,-11],red:[2,-8],jade:[3,-9],orange:[4,-5]
}
const reverseRows=new Set(['ktmPadang','dlMagenta','dlAirport','dlRapidLoop','mum2A','mum7'])
export type Stop={line:number,id:number,x:number,y:number}
export function plan(day:Day){
  const groups:Stop[][]=day.names.map(()=>[])
  const lanes=day.lines.map(({key,ids},line)=>{
    const [row,start]=rows[key]??[line,-Math.floor(ids.length/2)]
    const y=row*200
    const x=ids.map((id,i)=>{
      const x=(start+(reverseRows.has(key)?-i:i))*176
      groups[id].push({x,y,id,line})
      return x
    })
    return {y,x,color:palette[key],title:titles[key]}
  })
  const connections:[Stop,Stop][]=[]
  for(const group of groups){
    group.sort((a,b)=>a.y-b.y)
    for(let i=1;i<group.length;i++)connections.push([group[i-1],group[i]])
  }
  const stops=groups.flat()
  const left=Math.min(...stops.map(s=>s.x))-100,right=Math.max(...stops.map(s=>s.x))+100
  return {lanes,groups,connections,stops,left,right,height:lanes.length*200}
}
