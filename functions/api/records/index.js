import { getUser, json } from "../../_auth.js";
const MAX = 1024*1024, TYPES = ["image/jpeg","image/png","image/webp","application/pdf"];
const clip = (v,n) => String(v||"").trim().slice(0,n);

export async function onRequestGet({request, env}){
  const u = await getUser(request, env);
  if (!u) return json({error:"unauthorized"}, 401);
  if (!u.isAdmin) return json({error:"forbidden"}, 403);
  const { results } = await env.DB.prepare(
    "SELECT id,created_at,email,role,name,phone,license_no,(license_data IS NOT NULL) AS has_license,kind,category,priority,message,status FROM records ORDER BY id DESC"
  ).all();
  return json(results);
}

export async function onRequestPost({request, env}){
  const u = await getUser(request, env);
  if (!u) return json({error:"unauthorized"}, 401);
  const f = await request.formData();
  const phone = clip(f.get("phone"),20).replace(/\D/g,"");
  const message = clip(f.get("message"),3000);
  if (phone.length < 11 || message.length < 5) return json({error:"بيانات ناقصة"}, 400);
  const role = ["متطوع","إداري"].includes(f.get("role")) ? f.get("role") : "متطوع";
  const kind = ["اقتراح","شكوى"].includes(f.get("kind")) ? f.get("kind") : "اقتراح";
  const priority = f.get("priority")==="عاجل" ? "عاجل" : "عادي";

  let licenseData = null, licenseType = null;
  const file = f.get("license");
  if (file && typeof file === "object" && file.size > 0){
    if (file.size > MAX) return json({error:"حجم الرخصة أكبر من 1 ميجا"}, 400);
    if (!TYPES.includes(file.type)) return json({error:"نوع الملف غير مدعوم (صورة أو PDF)"}, 400);
    const buf = new Uint8Array(await file.arrayBuffer());
    let bin = ""; for (let i=0;i<buf.length;i+=8192) bin += String.fromCharCode(...buf.subarray(i,i+8192));
    licenseData = btoa(bin); licenseType = file.type;
  }
  await env.DB.prepare(
    "INSERT INTO records (email,role,name,phone,license_no,license_data,license_type,kind,category,priority,message) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(u.email, role, clip(f.get("name"),100), phone, clip(f.get("licenseNo"),50), licenseData, licenseType, kind, clip(f.get("category"),50), priority, message).run();
  return json({ok:true});
}
