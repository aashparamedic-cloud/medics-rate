// يتحقق من توكن Cloudflare Access ويرجع {email,isAdmin} أو null
const b64 = s => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")), c => c.charCodeAt(0));
const json = (o, status=200) => new Response(JSON.stringify(o), {status, headers:{"Content-Type":"application/json"}});
export { json };

export async function getUser(request, env){
  let email = null;
  if (env.DEV_EMAIL) email = env.DEV_EMAIL.toLowerCase();           // للتجربة المحلية فقط
  else {
    const token = request.headers.get("Cf-Access-Jwt-Assertion");
    if (!token || !env.TEAM_DOMAIN || !env.POLICY_AUD) return null;
    try {
      const [h,p,s] = token.split(".");
      const head = JSON.parse(new TextDecoder().decode(b64(h)));
      const payload = JSON.parse(new TextDecoder().decode(b64(p)));
      const certs = await (await fetch(`https://${env.TEAM_DOMAIN}/cdn-cgi/access/certs`, {cf:{cacheTtl:3600}})).json();
      const jwk = certs.keys.find(k => k.kid === head.kid);
      if (!jwk) return null;
      const key = await crypto.subtle.importKey("jwk", jwk, {name:"RSASSA-PKCS1-v1_5", hash:"SHA-256"}, false, ["verify"]);
      const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(s), new TextEncoder().encode(`${h}.${p}`));
      const aud = [].concat(payload.aud);
      if (!ok || !aud.includes(env.POLICY_AUD) || payload.exp < Date.now()/1000 || !payload.email) return null;
      email = payload.email.toLowerCase();
    } catch { return null; }
  }
  const admins = (env.ADMIN_EMAILS||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
  return { email, isAdmin: admins.includes(email) };
}
