import {tripRows} from './engine.ts'
import type {Day} from './engine.ts'

// Read-only matrix view for large networks. A caller selecting a station
// only needs one origin row, which stays cached until the selection changes.
function lazyRows<T>(n:number,build:(id:number)=>T){
  const rows:T[]=[]
  let last=-1,cached:T
  for(let i=0;i<n;i++)Object.defineProperty(rows,i,{enumerable:true,get(){
    if(i!==last){cached=build(i);last=i}
    return cached
  }})
  return rows
}

export function observations(day:Day){
  const n=day.names.length
  const hours=[...day.hours!].sort((a,b)=>a-b)
  const row=()=>new Float64Array(n)
  const daily=day.names.map(row)
  const byHour=new Map<number,Float64Array[]>()
  const sparse=new Map<number,number[][]>()
  for(const hour of hours){
    if(n<=1024)byHour.set(hour,day.names.map(row))
    else{
      // Store alternating destination and count pairs until queried. An
      // eager matrix for each of 17 Swiss time bins would exceed 390 MiB.
      const pairs:number[][]=day.names.map(()=>[])
      sparse.set(hour,pairs)
      byHour.set(hour,lazyRows(n,id=>{
        const counts=row(),list=pairs[id]
        for(let i=0;i<list.length;i+=2)counts[list[i]]+=list[i+1]
        return counts
      }))
    }
  }
  const at=hours.map(()=>row())
  const slots=new Map(hours.map((h,i)=>[h,at[i]]))
  for(const [h,a,b,count] of tripRows(day)){
    daily[a][b]+=count
    if(sparse.size)sparse.get(h)![a].push(b,count)
    else byHour.get(h)![a][b]+=count
    slots.get(h)![b]+=count
  }
  return {daily,byHour,at,hours}
}

// Shortest-path trees in service order. Follow parent links to reconstruct
// a requested route without retaining a path array for every station pair.
export function stopTrees(day:{names:string[],lines:{ids:number[]}[]},closed=-1,link?:[number,number]){
  const edges=day.names.map(()=>new Map<number,number>())
  function join(a:number,b:number,line:number){
    if(a===closed||b===closed||edges[a].has(b))return
    edges[a].set(b,line);edges[b].set(a,line)
  }
  day.lines.forEach(({ids},line)=>{
    for(let i=1;i<ids.length;i++)join(ids[i-1],ids[i],line)
  })
  if(link)join(link[0],link[1],day.lines.length)
  return (origin:number)=>{
    const parent=new Int32Array(edges.length).fill(-1)
    const distance=new Int32Array(edges.length)
    const changes=new Int32Array(edges.length)
    const order:number[]=[]
    if(origin!==closed){
      parent[origin]=origin
      order.push(origin)
      for(const a of order){
        const previous=edges[a].get(parent[a])
        for(const [b,line] of edges[a])if(parent[b]===-1){
          parent[b]=a
          distance[b]=distance[a]+1
          changes[b]=changes[a]+Number(a!==origin&&previous!==line)
          order.push(b)
        }
      }
    }
    return {parent,distance,changes,order}
  }
}

export function paths(day:Day,closed=-1,link?:[number,number]){
  const tree=stopTrees(day,closed,link)
  function from(a:number){
    const {order,parent}=tree(a)
    const found:(number[]|undefined)[]=new Array(day.names.length)
    for(const b of order)found[b]=a===b?[a]:[...found[parent[b]]!,b]
    return found
  }
  return day.names.length>1024?lazyRows(day.names.length,from):day.names.map((_,a)=>from(a))
}
export function scenario(day:Day,base:ReturnType<typeof paths>,a:number,b:number,daily?:Float64Array[]){
  const next=b<0?paths(day,a):paths(day,-1,[a,b])
  let lost=0,changed=0,same=0,steps=0
  const delta=day.names.map(()=>0)
  for(let i=0;i<base.length;i++)for(let j=0;j<base.length;j++){
    const before=base[i][j],after=next[i][j]
    const n=daily?daily[i][j]:1
    if(!n||i===j||!before)continue
    if(!after)lost+=n
    else if(b<0?before.includes(a):after.length<before.length){
      changed+=n
      steps+=n*(after.length-before.length)
      for(const id of after)delta[id]+=n
    }else{same+=n;continue}
    for(const id of before)delta[id]-=n
  }
  return {lost,changed,same,steps,delta}
}
