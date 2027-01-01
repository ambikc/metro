import {dwell,ease,splitDots,type Run} from './engine.ts'

// Carriage-local coordinates. The renderer supplies the door position,
// orientation and scale. Reuse a scratch point across all weighted dots.
type Step={along:number,out:number}
export const doorSide=(j:number)=>Math.floor(j/6)%2?1:-1
export const platformFade=(dt:number,exit:boolean)=>
  exit?1-ease((dt-.76)/.59):ease((dt+1.6)/.48)

// Start inside the car and move through the threshold. The last file
// reaches the aisle just as the train pulls away. Times are replay minutes.
const exitTime=.16,entryTime=.24
export function doorway(dt:number,exit:boolean){
  return exit?ease(dt/exitTime):ease((dwell-dt)/entryTime)
}

// A full dot can split into singles or regroup during a stop. Blend only
// the changing slots, leaving through passengers in their original seats.
export function seatExchange(run:Run,i:number,dt:number,weight:number){
  const load=run.load[i]
  const staying=load-run.board[i]
  if(dt>=dwell||dt>=exitTime&&dt<=dwell-entryTime){
    const seats=splitDots(dt>=dwell?load:staying,weight)
    return {from:seats,to:seats,mix:1}
  }
  const exit=dt<exitTime
  const from=splitDots(exit?staying+run.off[i]:staying,weight)
  const to=splitDots(exit?staying:load,weight)
  return {from,to,mix:exit?doorway(dt,true):1-doorway(dt,false)}
}

export function platformStep(p:Step,j:number,dt:number,exit:boolean,seed=0){
  // Each pair of waves adds one row beside each door. Small groups share
  // an approach or exit heading while keeping their own walking speed.
  const door=j%12,wave=Math.floor(j/12)
  const lane=(wave+door+seed)%2?1:-1
  const row=Math.floor(wave/2)
  const group=door+Math.floor(wave/3)*13+seed*7
  const heading=(group*19%31)/30-.5
  const pace=((j*17+seed*13)%29)/29
  if(exit){
    // Clear the central aisle before the waiting queues turn in. Keep
    // neighbors together initially and fan out further down the platform.
    const elapsed=dt-.08*pace-.05*row/(row+2)
    const clear=ease(elapsed/.27)
    const walk=ease((elapsed-.09)/(1.04+.13*pace))
    const fan=ease((elapsed-.22)/.91)
    p.along=heading*154*fan+lane*(3*clear+(16+20*pace)*fan)
    p.out=30*clear+(112+heading*38+row*6+24*pace)*walk
  }else{
    // Arrive in a shallow curve and stop in two staggered files. The
    // head of each file goes first, once alighting riders have cleared.
    const approach=1-ease((dt+1.6-.24*pace-.16*Math.min(1,row/4))/1.16)
    // Back rows start to close the gap early but reach the door later.
    // Follow a quadratic turn, rounding the corner into the central aisle.
    const wait=.35+.032*pace
    const finish=.57+.035*pace+.075*row/(row+1)
    const enter=ease((dt-wait)/(finish-wait))
    const bend=approach*(1-approach)*52
    p.along=(lane*(14+3*pace+bend)+heading*106*approach)*(1-enter)**2
    p.out=(26+row*15+approach*(94+44*heading+26*pace))*(1-enter*enter)
  }
}

type TransferStep=Step & {walk:number,reach:number}
export function transferStep(p:TransferStep,j:number,elapsed:number,duration:number,seed:number){
  // Transfers have at least three minutes between arrivals plus the final
  // dwell. Reach the second platform before its train opens the doors.
  const remaining=duration-elapsed
  const group=Math.floor(j/3)
  const lag=.19*((group*11+seed)%17)/17+.035*(j%3)
  p.walk=ease((elapsed-.5-lag)/Math.min(2.1,duration-dwell-.8))
  p.reach=ease((elapsed-.16*lag)/.44)*ease((remaining-.45)/(dwell-.45))
  if(remaining<dwell){
    platformStep(p,j,Math.max(0,dwell-remaining-.055),false,seed)
    // Stand behind the front rank of local passengers until their turn.
    p.out*=1.65
  }else{
    p.along=0
    p.out=0
  }
}

// Slow the replay near the followed train's stops. All other trains use the
// same simulation clock. Short midpoint steps also handle seeks in exports.
export function replayTime(time:number,seconds:number,ride?:{start:number,step:number}){
  if(!ride)return time+seconds*dwell/2
  const {start,step}=ride
  function rate(t:number){
    const offset=(t-start)%step
    const distance=Math.min(offset-dwell,step-offset)
    return dwell/2.5+(dwell/2-dwell/2.5)*ease(distance/.22)
  }
  const steps=Math.ceil(seconds*60)
  if(!steps)return time
  const dt=seconds/steps
  for(let i=0;i<steps;i++)time+=dt*rate(time+dt*rate(time)/2)
  return time
}
