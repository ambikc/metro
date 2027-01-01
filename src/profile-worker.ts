import {profileDay} from './profiles.ts'
import {simulate} from './engine.ts'

self.onmessage=({data:{profile,id}})=>{
  const day=profileDay(profile,id)
  const model=simulate(day)
  self.postMessage({day,model},{transfer:[day.packed!.buffer]})
}
