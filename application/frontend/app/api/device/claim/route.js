import { authorized } from "../../../../lib/access.js";
import { deviceCollection } from "../../../../lib/store.js";
export const runtime="nodejs";
export async function POST(request) {
  if(!authorized(request,process.env.DEVICE_TOKEN))return Response.json({error:"Invalid device key."},{status:401});
  try {
    const devices=await deviceCollection(),now=new Date();
    await devices.updateOne({_id:"heartbeat"},{$set:{lastSeen:now}},{upsert:true});
    await devices.updateOne({_id:"controller","job.status":"queued","job.createdAt":{$lt:new Date(now.getTime()-60000).toISOString()}},{$set:{"job.status":"failed","job.error":"Recording request expired. Try again."}});
    const controller=await devices.findOneAndUpdate({_id:"controller",$or:[{"job.status":"queued"},{"job.status":{$in:["prompting","awaiting_start","recording","processing"]},"job.leaseUntil":{$lt:now}}]},{$set:{"job.status":"prompting","job.leaseUntil":new Date(now.getTime()+180000)}},{returnDocument:"after"});
    return Response.json({job:controller?.job||null},{headers:{"Cache-Control":"no-store"}});
  }catch{return Response.json({error:"Device queue unavailable."},{status:503});}
}
