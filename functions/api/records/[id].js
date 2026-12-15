import { getUser, json } from "../../_auth.js";
async function admin(request, env){ const u = await getUser(request, env); return u && u.isAdmin ? u : null; }

export async function onRequestPatch({request, env, params}){
  if (!await admin(request, env)) return json({error:"forbidden"}, 403);
  const { status } = await request.json();
  if (!["جديد","قيد المتابعة","تم الحل"].includes(status)) return json({error:"bad status"}, 400);
  await env.DB.prepare("UPDATE records SET status=? WHERE id=?").bind(status, params.id).run();
  return json({ok:true});
}
export async function onRequestDelete({request, env, params}){
  if (!await admin(request, env)) return json({error:"forbidden"}, 403);
  await env.DB.prepare("DELETE FROM records WHERE id=?").bind(params.id).run();
  return json({ok:true});
}
