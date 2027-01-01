import {gradeLabels,platformLabels,stationDetails,stationGuides} from './levels.ts'

function symbol(paths:string[]){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 32 24')
  svg.setAttribute('aria-hidden','true')
  for(const [i,d] of paths.entries()){
    const line=document.createElementNS(svg.namespaceURI,'path')
    line.setAttribute('d',d)
    line.setAttribute('stroke','currentColor')
    line.setAttribute('stroke-width',i?'4':'1.5')
    if(!i)line.setAttribute('stroke-dasharray','3 2')
    svg.append(line)
  }
  return svg
}

export function showStationLevel(host:HTMLElement,city:string,name:string,context=''){
  const info=stationDetails(city,name)
  host.replaceChildren()
  host.hidden=!info
  if(!info)return
  function link(text:string,url:string,source:string){
    const a=document.createElement('a')
    a.textContent=text
    a.href=url
    a.target='_blank'
    a.rel='noopener noreferrer'
    a.ariaLabel=text+' · '+name+' · '+source+' (opens in a new tab)'
    a.title=source
    host.append(a)
    return a
  }
  if(context){
    const label=document.createElement('span')
    label.textContent=context
    host.append(label)
  }
  const {grade,tracks,platforms,corridor}=info
  if(grade||tracks){
    const label=[corridor?'Line '+corridor:'',grade&&gradeLabels[grade],tracks&&tracks+' platform tracks'].filter(Boolean).join(' · ')
    const a=corridor?link(label,'https://mmrda.maharashtra.gov.in/en/projects/transport/metro-line-2b/overview','MMRDA corridor overview'):
      link(label,'https://www.wikidata.org/wiki/'+info.id,'Wikidata contributors · CC0')
    if(grade){
      const y={E:5,G:12,U:19}
      a.prepend(symbol(['M1 12H31',...Array.from(grade,g=>'M6 '+y[g as keyof typeof y]+'h20')]))
    }
  }
  for(const {title,url} of stationGuides(city,info))link(title,url,'Operator reference').className='station-guide'
  if(platforms){
    const parts=Object.entries(platforms).map(([kind,n])=>n+' '+platformLabels[kind as keyof typeof platformLabels])
    link('SBB platforms · '+parts.join(', '),'https://data.sbb.ch/explore/dataset/perron/table/?refine.bpuic='+info.uic,
      'SBB · data.sbb.ch · 29 Dec 2026 · grouped by Ambarish KC')
  }
}
