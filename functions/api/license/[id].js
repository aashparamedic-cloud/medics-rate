import { getUser, json } from "../../_auth.js";
export async function onRequestGet({request, env, params}){
  const u = await getUser(request, env);
  if (!u || !u.isAdmin) return json({error:"forbidden"}, 403);
  const row = await env.DB.prepare("SELECT license_data, license_type FROM records WHERE id=?").bind(params.id).first();
  if (!row?.license_data) return json({error:"not found"}, 404);
  const bin = atob(row.license_data), bytes = new Uint8Array(bin.length);
  for (let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, {headers:{"Content-Type":row.license_type||"application/octet-stream","Content-Disposition":"inline","X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store"}});
}
