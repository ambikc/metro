import {protections} from '../src/pages-security.js'

// Representative hubs for each network, in degrees latitude and longitude.
const hubs = {
  bay:[37.775,-122.419], bengaluru:[12.972,77.595], chennai:[13.083,80.271],
  delhi:[28.614,77.209], hyderabad:[17.385,78.487], mumbai:[19.076,72.878],
  madrid:[40.417,-3.704], switzerland:[47.377,8.54], taipei:[25.047,121.517],
  komuter:[3.134,101.687], utara:[5.395,100.364]
}

function coordinate(value,limit){
  if(typeof value!=='number' && (typeof value!=='string'||!value.trim()))return NaN
  return Math.abs(Number(value))<=limit ? Number(value) : NaN
}

export function nearest(cf){
  const lat=coordinate(cf?.latitude,90), lon=coordinate(cf?.longitude,180)
  if(!Number.isFinite(lat+lon)||(lat===0&&lon===0))return
  const rad=Math.PI/180
  let best=Infinity,city
  for(const [id,[y,x]] of Object.entries(hubs)){
    // Haversine is monotonic in great-circle distance.
    const score=Math.sin((y-lat)*rad/2)**2+
      Math.cos(lat*rad)*Math.cos(y*rad)*Math.sin((x-lon)*rad/2)**2
    if(score<best){best=score;city=id}
  }
  return city
}

export async function onRequestGet({request,next}){
  const query=new URL(request.url).searchParams
  const city=query.has('city')||query.has('date') ? undefined : nearest(request.cf)
  const page=await next()
  for(const [key,value] of Object.entries(protections))page.headers.set(key,value)
  if(!city||page.status!==200||!page.headers.get('content-type')?.includes('text/html'))return page
  const result=new HTMLRewriter().on('body',{
    element(body){body.setAttribute('data-nearest',city)}
  }).transform(page)
  result.headers.set('Cache-Control','private, no-store')
  result.headers.delete('ETag')
  result.headers.delete('Last-Modified')
  return result
}
