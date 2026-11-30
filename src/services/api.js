export async function api(op,payload,key){let res;try{res=await fetch('/api/club',op?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,payload,key}),cache:'no-store'}:{cache:'no-store'})}catch{throw Error('Connection interrupted. Your entries are still here.')}
 let data;try{data=await res.json()}catch{throw Error('The Netlify function is unavailable. Check the deployment and retry.')}
 if(!res.ok)throw Object.assign(Error(data.error||'Request failed.'),{status:res.status});return data}
