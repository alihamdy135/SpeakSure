import { randomUUID } from "node:crypto";
import { authorized } from "../../../lib/access.js";
import { deviceCollection, storageReady } from "../../../lib/store.js";
import { exercises } from "../../../lib/exercises.js";
export const runtime = "nodejs";
const reply = (body,status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request) {
  if (!authorized(request,process.env.DASHBOARD_TOKEN)) return reply({error:"Invalid dashboard key."},401);
  if (!storageReady()) return reply({error:"Configure MongoDB first."},503);
  try {
    const devices=await deviceCollection();
    const [heartbeat,controller]=await Promise.all([devices.findOne({_id:"heartbeat"}),devices.findOne({_id:"controller"})]);
    let job=controller?.job||null;
    const now=Date.now();
    const liveStatuses=["queued","prompting","awaiting_start","recording","processing"];
    const leaseTime=job?.leaseUntil ? new Date(job.leaseUntil).getTime() : new Date(job?.updatedAt||job?.createdAt||0).getTime()+180000;
    if(job && liveStatuses.includes(job.status) && Number.isFinite(leaseTime) && now>leaseTime){
      const error="This request expired while the Pi was disconnected. Restore its internet connection, then try again.";
      const expired=await devices.updateOne({_id:"controller","job.id":job.id,"job.status":job.status},{$set:{"job.status":"failed","job.error":error,"job.updatedAt":new Date(now).toISOString()}});
      if(expired.modifiedCount)job={...job,status:"failed",error,updatedAt:new Date(now).toISOString()};
      else job=(await devices.findOne({_id:"controller"}))?.job||job;
    }
    return reply({online:!!heartbeat && now-new Date(heartbeat.lastSeen).getTime()<20000,lastSeen:heartbeat?.lastSeen||null,job});
  } catch {return reply({error:"Device status is unavailable."},503);}
}
export async function POST(request) {
  if (!authorized(request,process.env.DASHBOARD_TOKEN)) return reply({error:"Invalid dashboard key."},401);
  try {
    const raw=await request.text();if(raw.length>4096)return reply({error:"Request too large."},413);
    const body=JSON.parse(raw);
    const exercise=exercises.find(x=>x.id===body.exerciseId);
    const english = exercise?.english || (typeof body.english === "string" ? body.english.trim() : "");
    if ((!exercise && body.exerciseId !== "custom") || !english || english.length > 600 || !/[a-z]/i.test(english)) {
      return reply({error:"Enter an English prompt of up to 600 characters."},422);
    }
    const devices=await deviceCollection();
    const heartbeat=await devices.findOne({_id:"heartbeat"});
    if(!heartbeat || Date.now()-new Date(heartbeat.lastSeen).getTime()>20000)return reply({error:"The Pi is offline. Start its device service first."},409);
    if (body.playPrompt != null && typeof body.playPrompt !== "boolean") return reply({error:"Invalid prompt-playback option."},400);
    const job={id:randomUUID(),exerciseId:body.exerciseId,english,playPrompt:body.playPrompt === true,seconds:8,status:"queued",createdAt:new Date().toISOString()};
    try {await devices.updateOne({_id:"controller"},{$setOnInsert:{job:null}},{upsert:true});}catch(e){if(e.code!==11000)throw e;}
    const updated=await devices.updateOne({_id:"controller",$or:[{job:null},{"job.status":{$in:["completed","failed"]}}]},{$set:{job}});
    if(!updated.modifiedCount)return reply({error:"A recording is already queued or processing."},409);
    return reply({job},201);
  } catch {return reply({error:"Could not queue a recording."},503);}
}
export async function PATCH(request) {
  if(!authorized(request,process.env.DEVICE_TOKEN))return reply({error:"Invalid device key."},401);
  try {
    const raw=await request.text();if(raw.length>4096)return reply({error:"Request too large."},413);
    const body=JSON.parse(raw);
    if(!["prompting","awaiting_start","recording","processing","completed","failed"].includes(body.status)||typeof body.id!=="string")return reply({error:"Invalid status."},422);
    const update={"job.status":body.status,"job.updatedAt":new Date().toISOString()};
    if(body.status==="failed")update["job.error"]=typeof body.error==="string"&&body.error.trim()?body.error.trim().slice(0,220):"Device attempt failed. Check its service log and retry.";
    else if(body.status!=="completed")delete update["job.error"];
    const result=await(await deviceCollection()).updateOne({_id:"controller","job.id":body.id,"job.status":{$in:["prompting","awaiting_start","recording","processing"]}},{$set:update});
    return reply({updated:!!result.modifiedCount});
  }catch{return reply({error:"Could not update device status."},503);}
}
