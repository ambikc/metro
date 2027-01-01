import {parseArgs} from 'node:util'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,copyFileSync,existsSync,mkdtempSync,readdirSync,rmSync} from 'node:fs'
import {films,notes} from './networks.js'
import {capture} from './capture.mjs'

const {values:{city,story,preview,music}}=parseArgs({options:{
  city:{type:'string',default:'bengaluru'},story:{type:'string',default:'rush-hour'},
  preview:{type:'boolean'},music:{type:'string'}
}})
if(!Object.hasOwn(films,city)||story!=='rush-hour')throw Error('Choose a rush-hour network from '+Object.keys(films).join(', '))
const dir='exports/'+city+'-'+story
mkdirSync(dir,{recursive:true})
mkdirSync('private',{recursive:true})
const tmp=mkdtempSync('private/film-')
await capture(tmp,preview,city)
for(const file of readdirSync(tmp).filter(f=>f.endsWith('.png')))copyFileSync(tmp+'/'+file,dir+'/'+file)
if(!preview){
  const run=(cmd,...args)=>execFileSync(cmd,args,{stdio:'inherit'})
  run('swiftc','-suppress-warnings','-O','-module-cache-path','private/film-swift-cache','film/render.swift','-o',tmp+'/render')
  const score=music??(existsSync('private/music/score.wav')?'private/music/score.wav':'film/morning.wav')
  run(tmp+'/render',tmp,dir,'render',score)
  copyFileSync(dir+'/portrait.mp4',dir+'/youtube-shorts.mp4')
  const url='https://metro.ambarish.io/?city='+city
  if(city==='switzerland'){
    const credit='Modeled trains and passenger flows. Partial coverage. Adapted by Ambarish KC (@ambarish) from BFS Public Transport Statistics (OeV), Jul–Sep 2026, and SBB timetable, 19 Dec 2026. https://opentransportdata.swiss/'
    writeFileSync(dir+'/captions.txt',`X\nSwitzerland at 9 AM. Follow the S9 through Zürich HB and glide back to Zürich Stadelhofen. Modeled flows, partial coverage.\n${url}\n\nPortrait\nA morning on the S9. Which Swiss station would you like to see next?\n${credit}\n#Zurich #SwissRail #CreativeCoding\n\nYouTube Shorts\nSwitzerland at 9 AM | The S9 through Zürich HB\n${credit}\n${url}\n`)
    writeFileSync(dir+'/credits.txt',credit+'\nhttps://statistik.admin.ch/de/asset/36947505\nhttps://metro.ambarish.io/SWITZERLAND.txt\n')
  }else if(city==='bay'){
    const credit='Modeled trains and estimated station flows. Adapted from BART provisional exits, Sep–Nov 2026 (CC BY), and USDOT BTS National Transit Map (CC BY 3.0 US). https://metro.ambarish.io/PUBLIC-BART.txt'
    writeFileSync(dir+'/captions.txt',`X\nBay Area at 9 AM. Follow a simulated BART train through Powell St and Civic Center, then glide back to the opening station.\n${url}\n\nPortrait\nYour morning on the Blue Line. Where do you get off?\n${credit}\n#BART #BayArea #CreativeCoding\n\nYouTube Shorts\nBay Area at 9 AM | BART through San Francisco\n${credit}\n${url}\n`)
    writeFileSync(dir+'/credits.txt',credit+'\nhttps://www.bart.gov/about/reports/ridership\nhttps://creativecommons.org/licenses/by/3.0/us/\n')
  }else if(city!=='chennai'&&city!=='bengaluru'){
    const {title,label,station,source}=films[city]
    const credit=(source?'Estimated passenger flows and simulated trains.':'Simulated trains and riders. Approximate stations from Wikidata (CC0).')+' '+notes(city)
    const caption=title+' at 9 AM · '+label+' through '+station+'\n'+credit+'\n'+url+'\n'
    writeFileSync(dir+'/captions.txt',caption)
    writeFileSync(dir+'/credits.txt',credit+'\n')
  }else{
    const credit='Simulated trains and riders. No observed passenger counts. Station geography adapted from Wikidata contributors (CC0).'
    if(city==='chennai')writeFileSync(dir+'/captions.txt',`X\nChennai at 9 AM. Follow a simulated Blue Line train through High Court and Chennai Central, then glide back to the opening station.\n${url}\n\nPortrait\nChennai at 9 AM. Where would you board?\n${credit}\n#Chennai #ChennaiMetro #CreativeCoding\n\nYouTube Shorts\nChennai at 9 AM | A simulated ride through Chennai Central\n${credit}\n${url}\n`)
    else writeFileSync(dir+'/captions.txt',`X\nI built a simulation of Bengaluru’s morning metro. Follow one Purple Line train into Majestic, then glide back to the opening station.\n${url}\n\nPortrait\nBengaluru at 9 AM. Where would you change trains?\n${credit}\n#Bengaluru #NammaMetro #CreativeCoding\n\nYouTube Shorts\nBengaluru at 9 AM | A simulated ride into Majestic\n${credit}\n${url}\n`)
    writeFileSync(dir+'/credits.txt',credit+'\nhttps://www.wikidata.org/wiki/Wikidata:Licensing\n'+url+'\n')
  }
}
rmSync(tmp,{recursive:true,force:true})
console.log(dir)
