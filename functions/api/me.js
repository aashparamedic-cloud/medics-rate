import { getUser, json } from "../_auth.js";
export async function onRequestGet({request, env}){
  const u = await getUser(request, env);
  return u ? json(u) : json({error:"unauthorized"}, 401);
}
