// Keep new networks visible even before they get an explicit position.
const order=[
  'bengaluru','chennai','delhi','hyderabad','mumbai',
  'switzerland','bay','komuter','madrid','utara','taipei'
]

export function orderedCities(ids:string[]){
  return [...order.filter(id=>ids.includes(id)),...ids.filter(id=>!order.includes(id))]
}
