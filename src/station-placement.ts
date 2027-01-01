import type {Point} from './engine.ts'

type Stop={x:number,y:number}
type Box={left:number,top:number,width:number,height:number}

// Use the same projected rail paths as the renderer. Weight by visible length
// so a finely sampled curve does not outweigh a long straight rail.
export function stationPlacement(paths:Point[][],stop:Stop,w:number,h:number,stack:Box,header:number,parts?:Box[]){
  const scale=Math.min(w,h)/1450
  const samples:[number,number,number][]=[]
  for(const path of paths)for(let i=1;i<path.length;i++){
    const x=(path[i-1][0]-stop.x)*scale,y=(path[i-1][1]-stop.y)*scale
    const dx=(path[i][0]-path[i-1][0])*scale,dy=(path[i][1]-path[i-1][1])*scale
    if(Math.min(x,x+dx)>w||Math.max(x,x+dx)<-w||Math.min(y,y+dy)>h||Math.max(y,y+dy)<-h)continue
    const length=Math.hypot(dx,dy),n=Math.ceil(length/12)
    for(let j=0;j<n;j++){
      const t=(j+.5)/n
      samples.push([x+dx*t,y+dy*t,length/n])
    }
  }
  if(parts){
    // Short landscape screens have a central gap between card and timeline.
    const x=w/2,y=Math.min(stack.top-16,Math.max(header+16,(header+stack.top)/2))
    function overlap(reverse:boolean){
      let cost=0
      parts!.forEach(({width,top},i)=>{
        const left=(i===0)!==reverse?stack.left:stack.left+stack.width-width
        for(const [u,v,len] of samples){
          if(y+v>=top-12&&y+v<=h&&x+u>=left-12&&x+u<=left+width+12)cost+=len
        }
      })
      return cost
    }
    return {left:stack.left,x,y,reverse:overlap(true)<overlap(false)}
  }
  const edge=Math.min((w-stack.width)/2,Math.max(10,w*.025))
  const middle=w/2,normal=h*.46
  const safeTop=Math.max(header+32,h*.32)
  const above=Math.max(safeTop,(header+stack.top)/2)
  const margin=Math.min(44,w*.09)
  let best=Infinity,result={left:edge,x:middle,y:normal,reverse:false}
  for(const left of [edge,w-stack.width-edge,(w-stack.width)/2]){
    const right=left+stack.width
    const beside=left<middle-stack.width/2?right+margin:left-margin
    for(const x of [middle,beside])for(const y of [Math.max(normal,safeTop),above]){
      if(x<margin-2||x>w-margin+2)continue
      const distance=(px:number,py:number)=>Math.max(left-px,px-right,stack.top-py,py-stack.top-stack.height,0)
      const gap=distance(x,y)
      // Protect the stop first, then the rails, then prefer a central camera.
      let cost=1000*Math.max(0,margin-gap)+.16*Math.abs(x-middle)+.25*Math.abs(y-normal)
      for(const [u,v,len] of samples){
        const d=distance(x+u,y+v)
        if(d<margin)cost+=len*(1-d/margin)
      }
      if(cost<best){best=cost;result={left,x,y,reverse:false}}
    }
  }
  return result
}
