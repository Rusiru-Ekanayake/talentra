// Bounded in-memory rate limit for the local prototype. Production hosting would use a shared limiter.
export function publicRateLimit({limit,windowMs,maxKeys=10000}){
  const buckets=new Map();
  return (req,res,next)=>{
    const now=Date.now();
    // Express uses the direct peer address; do not trust arbitrary forwarded headers.
    const key=req.ip||"unknown";
    for(const [k,v] of buckets) if(v.until<=now)buckets.delete(k);
    let item=buckets.get(key);
    if(!item){
      if(buckets.size>=maxKeys)return res.status(429).json({error:"Too many requests. Try again later."});
      item={count:0,until:now+windowMs};buckets.set(key,item);
    }
    if(++item.count>limit){res.set("Retry-After",String(Math.ceil((item.until-now)/1000)));return res.status(429).json({error:"Too many requests. Try again later."})}
    next();
  };
}
