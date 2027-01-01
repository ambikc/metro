// Use a single intact historical profile so station totals, transfers and
// hourly cells remain consistent. No synthetic growth or holiday multiplier.
const zones:Record<string,string>={
  switzerland:'Europe/Zurich',madrid:'Europe/Madrid',helsinki:'Europe/Helsinki',
  bay:'America/Los_Angeles',london:'Europe/London',paris:'Europe/Paris',
  tokyo:'Asia/Tokyo',taipei:'Asia/Taipei',shanghai:'Asia/Shanghai',
  delhi:'Asia/Kolkata',mumbai:'Asia/Kolkata',chennai:'Asia/Kolkata',bengaluru:'Asia/Kolkata',hyderabad:'Asia/Kolkata',komuter:'Asia/Kuala_Lumpur',utara:'Asia/Kuala_Lumpur'
}

export function todayBasis(city:string,days:string[],now=new Date()){
  const timeZone=zones[city]
  const today=now.toLocaleDateString('sv-SE',{timeZone})
  // The published catalog contains exactly one reviewed snapshot per network.
  const id=days[0]
  return {today,id,reason:'Latest available replay',timeZone}
}
