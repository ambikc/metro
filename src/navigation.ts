// Stable URL keys let older links open a specific view within an experience.
export const menus={
  Watch:['wake','stories','history'],
  Explore:['lens','rivers','xray','twin'],
  Experiment:['what'],
  Share:['film']
}
export type Section=keyof typeof menus
export const sections=Object.keys(menus) as Section[]
export const features:Record<string,[string,string]>={
  wake:['A Day in Motion','Replay a day or watch the city pulse'],
  stories:['Take a Journey','Pick two stops, follow a rider or ride a train'],
  history:['Time Tunnel','Compare the network across years'],
  lens:['Station Lens','Inspect boardings, exits and peak hours'],
  rivers:['Passenger Flows','Trace demand along routes and from stations'],
  xray:['Interchange X-Ray','Unfold platforms and follow a change of trains'],
  twin:['Two Cities, One Clock','Compare networks at the same local time'],
  what:['What If?','Test closures, connections and capacity'],
  film:['Cinematic','Record a station close-up']
}
const variants:Record<string,[string,string][]>={
  wake:[['wake','Daylight'],['heartbeat','Heartbeat']],
  stories:[['stories','Route'],['person','One rider'],['ride','Train'],['last','Last train']],
  rivers:[['rivers','Routes'],['destinations','Destinations']]
}
// Previously shared standalone views remain addressable, outside the menus.
const archive:Record<string,string>={postcard:'Postcard',pulse:'Station pulse',compare:'Rush-hour comparison',reach:'How Far Can I Go?',dna:'Metro DNA'}
export function navigation(key:string,malaysia:boolean,stationPairs:boolean){
  const parent=Object.keys(variants).find(id=>variants[id].some(([mode])=>mode===key))??key
  if(!Object.hasOwn(features,parent)&&!Object.hasOwn(archive,parent))return
  const section=sections.find(group=>menus[group].includes(parent))??'Explore'
  const tabs=(variants[parent]??[]).filter(([mode])=>
    (mode!=='last'||malaysia)&&(mode!=='destinations'||stationPairs))
  return {parent,section,title:features[parent]?.[0]??archive[parent],tabs}
}
