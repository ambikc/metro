import type {Line,Point} from './engine.ts'

// Local tangent-plane approximation, metres east and south.
function project([lon,lat]:Point):Point{
  if(lat>59&&lon>23&&lon<26)return [(lon-24.94)*55500,(60.17-lat)*111400]
  if(lon> -5&&lon< -3&&lat>39&&lat<42)return [(lon+3.70)*84900,(40.42-lat)*111000]
  if(lat>50)return [(lon+.12)*69400,(51.51-lat)*111200]
  // One projection for all of Switzerland, including both sides of 47° N.
  if(lon>5&&lon<11&&lat>45&&lat<49)return [(lon-8.2)*76150,(46.8-lat)*111160]
  if(lat>47)return [(lon-2.35)*73300,(48.86-lat)*111200]
  if(lon>135)return [(lon-139.75)*90300,(35.68-lat)*111000]
  if(lon>76&&lon<78&&lat>27&&lat<30)return [(lon-77.21)*97800,(28.62-lat)*110830]
  if(lon>72&&lon<74&&lat>18&&lat<21)return [(lon-72.87)*105220,(19.11-lat)*110700]
  if(lon>80&&lon<81)return [(lon-80.23)*108460,(13.06-lat)*110650]
  if(lon>78&&lon<79)return [(lon-78.46)*106250,(17.42-lat)*110700]
  if(lon<0)return [(lon+122.17)*88000,(37.73-lat)*111000]
  if(lon>110&&lat>28)return [(lon-121.47)*95150,(31.23-lat)*110870]
  if(lon>95&&lon<110)return [(lon-101)*110800,(4-lat)*110600]
  if(lon>110)return [(lon-121.515)*100900,(25.055-lat)*110800]
  return [(lon-77.57)*108480,(12.97-lat)*111200]
}
export function track(line:Line){
  // On schematic networks interpolate station anchors once. Rails and
  // train poses use identical samples so the cars stay on the drawn line.
  const national=line.key?.startsWith('ch')
  const schematic=national||!!line.years||/^(ktm|mad|helM|shM|sh[0-9])/.test(line.key)||
    (line.path.length===line.indices.length&&/^(purple|green|yellow|hyd|cmrl|dl|mum)/.test(line.key))
  const raw=line.path.map(project)
  const p:Point[]=[], indices:number[]=[]
  if(schematic){
    const points=line.indices.map(i=>raw[i])
    const steps=national?10:24
    for(let i=0;i<points.length-1;i++){
      indices.push(p.length)
      const a=points[i-1]??points[i],b=points[i],c=points[i+1],d=points[i+2]??c
      // Limit the influence of long express hops on the tangent through
      // adjacent local stops. This prevents loops at changes of service.
      const length=Math.hypot(c[0]-b[0],c[1]-b[1])
      const tangent=(x:Point,y:Point)=>national?
        .35*Math.min(1,2*length/(Math.hypot(x[0]-y[0],x[1]-y[1])||1)):.35
      const u=tangent(a,c),v=tangent(b,d)
      for(let j=0;j<steps;j++){
        const t=j/steps,s=1-t
        const at=(k:number)=>b[k]*s*s*(1+2*t)+c[k]*t*t*(1+2*s)
          +t*s*(u*s*(c[k]-a[k])-v*t*(d[k]-b[k]))
        p.push([at(0),at(1)])
      }
    }
    indices.push(p.length)
    p.push(points.at(-1)!)
  }else{
    p.push(...raw)
    indices.push(...line.indices)
  }
  return measure(p,indices)
}

function measure(p:Point[],indices:number[]){
  const d=[0]
  for(let i=1;i<p.length;i++)d.push(d[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]))
  function sample(s:number):Point{
    let a=0,b=d.length-1
    while(b-a>1){
      const mid=(a+b)>>1
      if(d[mid]<s)a=mid
      else b=mid
    }
    while(b<d.length-1&&d[b]===d[a])b++
    while(a>0&&d[b]===d[a])a--
    const t=(s-d[a])/(d[b]-d[a])
    return [p[a][0]+(p[b][0]-p[a][0])*t,p[a][1]+(p[b][1]-p[a][1])*t]
  }
  function pose(s:number,carScale=0){
    if(carScale){
      // Fit a rigid carriage to two pairs of rail samples. The inner pair
      // keeps it close to the bend while the longer chord steadies the yaw.
      const u=Math.min(3,carScale)
      const [ax,ay]=sample(s-20*u),[bx,by]=sample(s+20*u)
      const [cx,cy]=sample(s-52*u),[dx,dy]=sample(s+52*u)
      return {x:(ax+bx)*.35+(cx+dx)*.15,y:(ay+by)*.35+(cy+dy)*.15,
        r:Math.atan2(by-ay+dy-cy,bx-ax+dx-cx)}
    }
    const [x,y]=sample(s),[a,b]=sample(s-50),[c,e]=sample(s+50)
    return {x,y,r:Math.atan2(e-b,c-a)}
  }
  return {p,indices,stops:indices.map(i=>d[i]),pose}
}

// Route stripes are a display offset in projected metres. Only consecutive
// shared station pairs qualify. Crossing at one station never implies a trunk.
// Anchor the normal to the first service so reversed listings keep their side.
export function networkTracks(lines:Line[]){
  const tracks=lines.map(track)
  type Edge={line:number,i:number}
  const edges=new Map<string,Edge[]>()
  lines.forEach(({ids},line)=>{
    for(let i=1;i<ids.length;i++){
      const a=ids[i-1],b=ids[i],key=a<b?a+'/'+b:b+'/'+a
      const group=edges.get(key)??[]
      group.push({line,i})
      edges.set(key,group)
    }
  })
  const shifts=lines.map(l=>l.ids.map(()=>({x:0,y:0,count:0})))
  for(const group of edges.values()){
    if(group.length<2)continue
    const first=group[0],t=tracks[first.line]
    const [x,y]=t.p[t.indices[first.i-1]],[u,v]=t.p[t.indices[first.i]]
    const length=Math.hypot(u-x,v-y)
    if(!length)continue
    // Limit distortion at very close stations. Remaining conflicts are
    // resolved against actual carriage rectangles at the current zoom.
    const spacing=Math.min(150,length*.48/group.length)
    group.forEach(({line,i},rank)=>{
      const offset=(rank-(group.length-1)/2)*spacing/length
      for(const j of [i-1,i]){
        const s=shifts[line][j]
        s.x+=(y-v)*offset;s.y+=(u-x)*offset;s.count++
      }
    })
  }
  return tracks.map((t,k)=>{
    const shift=shifts[k]
    if(!shift.some(s=>s.count))return t
    for(const s of shift)if(s.count){s.x/=s.count;s.y/=s.count}
    let i=0
    const p=t.p.map(([x,y],j):Point=>{
      while(i<shift.length-2&&j>t.indices[i+1])i++
      const a=shift[i],b=shift[i+1]
      const f=Math.max(0,Math.min(1,(j-t.indices[i])/Math.max(1,t.indices[i+1]-t.indices[i])))
      const w=f*f*(3-2*f)
      return [x+a.x+(b.x-a.x)*w,y+a.y+(b.y-a.y)*w]
    })
    return measure(p,t.indices)
  })
}
