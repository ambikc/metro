// Add the film entry to an existing reviewed Pages checkout without
// regenerating unrelated datasets, the timetable or the main app bundle.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {filmFiles} from './capture.mjs'
import {datasets} from './networks.js'

const dir=process.argv[2]
if(!dir)throw Error('Supply the path to a Pages checkout')
const {files,license:thirdParty}=await filmFiles('all')
for(const path of Object.values(datasets)){
  if(!files.get(path).equals(readFileSync(join(dir,path))))throw Error('Unexpected network data: '+path)
  files.delete(path)
}
files.set('film/studio.js',readFileSync('film/studio.js','utf8'))
files.set('film/entry.js',readFileSync('film/entry.js','utf8'))
mkdirSync(join(dir,'morning'),{recursive:true})
writeFileSync(join(dir,'morning','THIRD-PARTY.txt'),thirdParty)
for(const [name,source] of files){
  const path=join(dir,'morning',name.replace(/\.ts$/,'.js'))
  mkdirSync(dirname(path),{recursive:true})
  const code=source.replace(/(from\s*['"][^'"]+)\.ts(['"])/g,'$1.js$2')
    .replace("from 'pixi.js'","from './assets/pixi.js'")
  writeFileSync(path,code)
}
writeFileSync(join(dir,'film.html'),readFileSync('film.html','utf8')
  .replace('./film/studio.js','./morning/film/studio.js'))
const home=join(dir,'index.html')
const html=readFileSync(home,'utf8')
const tag='<script type="module" src="./morning/film/entry.js"></script>'
if(!html.includes(tag))writeFileSync(home,html.replace('</body>',tag+'</body>'))
