import test from 'node:test'
import assert from 'node:assert/strict'
import {nearest,onRequestGet} from '../functions/index.js'

test('nearest network for each region',()=>{
  for(const [city,latitude,longitude] of [
    ['bengaluru',12.3,76.6],['chennai',12.94,80.2],['mumbai',18.52,73.85],
    ['hyderabad',17.4,78.4],['delhi',28.45,77],['bay',37.34,-121.89],
    ['madrid',40.4,-3.7],['switzerland',46.2,6.15],['taipei',25,121.5],
    ['utara',5.41,100.33],['komuter',3.1,101.7]
  ])assert.equal(nearest({latitude:String(latitude),longitude:String(longitude)}),city)
})
test('unknown coordinates preserve the default',()=>{
  for(const cf of [undefined,{}, {latitude:0,longitude:0},{latitude:'',longitude:77},
    {latitude:91,longitude:10},{latitude:45,longitude:null}])assert.equal(nearest(cf),undefined)
})
test('explicit links bypass personalization',async()=>{
  for(const query of ['city=bay','date=2025-08-12']){
    const request={url:'https://metro.ambarish.io/?'+query,cf:{latitude:13,longitude:80}}
    const page=new Response('test',{headers:{'Content-Type':'text/html'}})
    assert.equal(await onRequestGet({request,next:()=>page}),page)
  }
})
