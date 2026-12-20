const MAX_FILE_MB = 2;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normPhone = p => {
  let d = String(p||"").replace(/\D/g,"");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("05")) d = "966" + d.slice(1);
  else if (d.startsWith("5") && d.length === 9) d = "966" + d;
  return d;
};
function showMsg(el, text, type){ el.textContent = text; el.className = "msg " + type; }

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

/* يرجع {email,isAdmin} أو null ويعرض شاشة الدخول */
async function guard(){
  const { data:{ session } } = await db.auth.getSession();
  if (!session){
    $("#app").hidden = true; $("#loginBox").hidden = false;
    $("#loginForm").onsubmit = async e => {
      e.preventDefault();
      const { error } = await db.auth.signInWithPassword({ email: $("#lEmail").value.trim(), password: $("#lPass").value });
      if (error) return showMsg($("#loginMsg"), "الإيميل أو كلمة المرور غير صحيحة.", "err");
      location.reload();
    };
    return null;
  }
  const { data: isAdmin } = await db.rpc("is_admin");
  const me = { email: session.user.email, isAdmin: !!isAdmin };
  $("#loginBox").hidden = true; $("#app").hidden = false;
  $("#whoEmail").textContent = me.email;
  const out = $("#outBtn"); out.hidden = false;
  out.onclick = async () => { await db.auth.signOut(); location.reload(); };
  const link = $("#statsLink"); if (link) link.hidden = !me.isAdmin;
  return me;
}

/* ===== الفورم ===== */
async function initForm(){
  const f = $("#theForm");
  const today = new Date(Date.now() - new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  f.cdate.value = today; f.cdate.max = today;
  const syncLic = () => { $("#licFile").hidden = f.hasLicense.value !== "yes"; if (f.hasLicense.value !== "yes") f.license.value = ""; };
  const syncKind = () => { $("#cdateLbl").textContent = {"شكوى":"تاريخ الشكوى","اقتراح":"تاريخ الاقتراح"}[f.kind.value] || "التاريخ"; };
  f.querySelectorAll('[name=hasLicense]').forEach(r => r.onchange = syncLic);
  f.querySelectorAll('[name=kind]').forEach(r => r.onchange = syncKind);
  syncLic(); syncKind();
  f.onsubmit = async e => {
    e.preventDefault();
    const msg = $("#formMsg"), btn = f.querySelector('[type=submit]');
    if (f.website && f.website.value) return showMsg(msg, "تم الإرسال بنجاح. شكراً لك.", "ok");
    const phone = normPhone(f.phone.value);
    if (phone.length < 11) return showMsg(msg, "رقم الجوال غير صحيح.", "err");
    if (f.message.value.trim().length < 5) return showMsg(msg, "اكتب نص الاقتراح أو الشكوى.", "err");
    const hasLic = f.hasLicense.value === "yes";
    const file = hasLic ? f.license.files[0] : null;
    const exts = {"image/jpeg":"jpg","image/png":"png","image/webp":"webp","application/pdf":"pdf"};
    if (file && !exts[file.type]) return showMsg(msg, "الرخصة: صورة أو PDF فقط.", "err");
    if (file && file.size > MAX_FILE_MB*1024*1024) return showMsg(msg, `حجم الرخصة أكبر من ${MAX_FILE_MB} ميجا.`, "err");

    btn.disabled = true;
    let path = null;
    try {
      if (file){
        path = crypto.randomUUID() + "." + exts[file.type];
        const up = await db.storage.from("licenses").upload(path, file, {contentType:file.type});
        if (up.error) throw up.error;
      }
      const { error } = await db.from("records").insert({
        role: f.role.value, name: f.name.value.trim(), phone,
        has_license: hasLic, license_path: path, complaint_date: f.complaintDate.value || null,
        kind: f.kind.value, category: f.category.value, priority: f.priority.value,
        message: f.message.value.trim()
      });
      if (error){ if (path) await db.storage.from("licenses").remove([path]); throw error; }
      showMsg(msg, "تم الإرسال بنجاح. شكراً لك.", "ok");
      f.message.value=""; f.license.value=""; f.cdate.value = today;
    } catch(err){ showMsg(msg, "تعذّر الإرسال: " + (err.message||""), "err"); }
    btn.disabled = false;
  };
  $("#clearBtn").onclick = () => { f.message.value=""; f.license.value=""; $("#formMsg").className="msg"; $("#formMsg").textContent=""; };
}

/* ===== الإحصائيات ===== */
async function initStats(){
  const me = await guard(); if (!me) return;
  if (!me.isAdmin){
    $("#app").hidden = true; const d = $("#denied"); d.hidden = false;
    d.innerHTML = "<h2>هذه الصفحة للمسؤول فقط</h2>"; return;
  }
  let ALL = [];
  async function load(){
    const { data } = await db.from("records").select("*").order("created_at", {ascending:false});
    ALL = data || []; render();
  }
  ["fKind","fRole","fStatus","fSearch"].forEach(i => $("#"+i).addEventListener("input", render));
  $("#exportBtn").onclick = exportCSV;

  const filtered = () => {
    const k=$("#fKind").value, r=$("#fRole").value, st=$("#fStatus").value, q=$("#fSearch").value.trim();
    return ALL.filter(x => (!k||x.kind===k)&&(!r||x.role===r)&&(!st||x.status===st)&&
      (!q||(x.name+x.phone+x.email+x.message+x.category+"").includes(q)));
  };
  function render(){
    $("#nAll").textContent = ALL.length;
    $("#nSug").textContent = ALL.filter(x=>x.kind==="اقتراح").length;
    $("#nCom").textContent = ALL.filter(x=>x.kind==="شكوى").length;
    $("#nOth").textContent = ALL.filter(x=>x.kind==="أخرى").length;
    $("#nNew").textContent = ALL.filter(x=>x.status==="جديد").length;
    $("#nUrg").textContent = ALL.filter(x=>x.priority==="عاجل").length;

    const cats = {}; ALL.forEach(x => cats[x.category||"عام"] = (cats[x.category||"عام"]||0)+1);
    const max = Math.max(1, ...Object.values(cats));
    $("#barsCat").innerHTML = Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([k,v]) =>
      `<div class="bar"><span class="n">${esc(k)}</span><span class="t"><i style="width:${v/max*100}%"></i></span><span class="c">${v}</span></div>`).join("")
      || '<div class="empty">لا توجد بيانات.</div>';

    const list = filtered(), body = $("#rows");
    if (!list.length){ body.innerHTML = '<tr><td colspan="11" class="empty">لا توجد سجلات مطابقة.</td></tr>'; return; }
    body.innerHTML = list.map(x => {
      const wa = `https://wa.me/${x.phone}?text=${encodeURIComponent("السلام عليكم "+x.name+"، بخصوص "+x.kind+" التي أرسلتها: ")}`;
      const hasLic = x.has_license ?? !!x.license_path;
      const lic = x.license_path ? 'نعم — <a href="#" class="lic" data-path="'+esc(x.license_path)+'">عرض</a>' : (hasLic ? "نعم (بدون مرفق)" : "لا");
      return `<tr>
        <td>${new Date(x.created_at).toLocaleDateString("ar-SA")}</td>
        <td>${x.complaint_date ? new Date(x.complaint_date+"T00:00:00").toLocaleDateString("ar-SA") : "—"}</td>
        <td><span class="tag">${esc(x.role)}</span></td>
        <td>${esc(x.name)}</td>
        <td><a class="wa" href="${wa}" target="_blank" rel="noopener">${esc(x.phone)}</a></td>
        <td>${lic}</td>
        <td><span class="tag ${x.kind==="شكوى"?"c":""}">${esc(x.kind)}</span>${x.priority==="عاجل"?' <span class="tag u">عاجل</span>':""}</td>
        <td>${esc(x.category)}</td>
        <td><select data-id="${x.id}" class="st" aria-label="الحالة">${["جديد","قيد المتابعة","تم الحل"].map(o=>`<option ${o===x.status?"selected":""}>${o}</option>`).join("")}</select></td>
        <td class="msgcell">${esc(x.message)}</td>
        <td><button class="del" data-id="${x.id}">حذف</button></td>
      </tr>`;
    }).join("");
    body.querySelectorAll(".st").forEach(el => el.onchange = async () => {
      await db.from("records").update({status:el.value}).eq("id", el.dataset.id); load();
    });
    body.querySelectorAll(".del").forEach(el => el.onclick = async () => {
      if (!confirm("حذف هذا السجل نهائياً؟")) return;
      const r = ALL.find(v => v.id == el.dataset.id);
      if (r?.license_path) await db.storage.from("licenses").remove([r.license_path]);
      await db.from("records").delete().eq("id", el.dataset.id); load();
    });
    body.querySelectorAll(".lic").forEach(el => el.onclick = async e => {
      e.preventDefault();
      const w = window.open("", "_blank");
      const { data, error } = await db.storage.from("licenses").createSignedUrl(el.dataset.path, 120);
      if (error){ w.close(); return alert("تعذّر فتح الرخصة"); }
      w.location = data.signedUrl;
    });
  }
  const doPrint = cls => {
    $("#printDate").textContent = "تاريخ الطباعة: " + new Date().toLocaleString("ar-SA");
    document.body.className = cls; window.print();
    setTimeout(() => document.body.className = "", 500);
  };
  $("#printStats").onclick = () => doPrint("print-stats");
  $("#printRec").onclick = () => doPrint("print-records");
  function exportCSV(){
    const rows = [["تاريخ الإرسال","تاريخ الشكوى","الصفة","الاسم","الجوال","هل يوجد رخصة","النوع","التصنيف","الأولوية","الحالة","النص"]];
    filtered().forEach(x => rows.push([x.created_at,x.complaint_date||"",x.role,x.name,x.phone,(x.has_license??!!x.license_path)?"نعم":"لا",x.kind,x.category,x.priority,x.status,x.message]));
    const csv = "\ufeff"+rows.map(r=>r.map(c=>'"'+String(c??"").replace(/"/g,'""')+'"').join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    a.download = "records.csv"; a.click();
  }
  load();
}
