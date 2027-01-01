import snapshot from '../data/station-details.json' with {type:'json'}

type Grade='E'|'G'|'U'|'EU'
export type StationDetails={
  grade?:Grade
  id?:string
  corridor?:'2B'
  tracks?:number
  platforms?:Partial<Record<'Hausperron'|'Aussenperron'|'Mittelperron'|'Zwischenperron',number>>
  uic?:string
  guide?:string
  access?:string[]
}

// Reviewed station identities only. Never infer a station grade from a nearby
// coordinate, an adjacent stop, a platform count or a building floor.
const rows=snapshot as Record<string,Record<string,StationDetails>>
export function stationDetails(city:string,name:string){
  if(Object.hasOwn(rows,city)&&Object.hasOwn(rows[city],name))return rows[city][name]
}
export function stationLevel(city:string,name:string){
  return stationDetails(city,name)?.grade
}
export const gradeLabels={E:'Elevated',G:'At ground level',U:'Underground',EU:'Elevated and underground'}
export const platformLabels={
  Hausperron:'station-side',Aussenperron:'outer',Mittelperron:'island',Zwischenperron:'intermediate'
}
export function stationGuides(city:string,info:StationDetails){
  const id=info.guide
  if(city==='madrid')return (info.access??[]).map((path,i)=>({
    title:info.access!.length===1?'Entrances':'Entrances '+(i+1),
    url:'https://www.metromadrid.es/es/linea/'+path
  }))
  if(id){
    if(city==='bay')return [{title:'Station maps',url:'https://www.bart.gov/stations/'+id}]
    if(city==='taipei')return [{title:'Station map',url:'https://web.metro.taipei/pages/en/station/'+id}]
    if(city==='switzerland')return [{title:'Indoor plan',url:'https://plans.trafimage.ch/'+id}]
    if(city==='chennai')return [{title:'Station guide',url:'https://chennaimetrorail.org/station-information/'+id+'/'}]
  }
  return []
}
