const MAX_FILE_MB = 1;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normPhone = p => {
  let d = String(p||"").replace(/\D/g,"");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("05")) d = "966" + d.slice(1);
  else if (d.startsWith("5") && d.length === 9) d = "966" + d;
  return d;
};
function showMsg(el, text, type){ el.textContent = text; el.className = "msg show " + type; el.scrollIntoView({block:"center"}); }

async function getMe(){
  try {
    const r = await fetch("/api/me");
    if (!r.ok) throw 0;
    return await r.json();
  } catch {
    const d = $("#denied"); d.hidden = false; $("#app").hidden = true;
    d.innerHTML = "<h2>لا تملك صلاحية</h2><p>سجّل الدخول بإيميل مصرّح له.</p>";
    return null;
  }
}
function setupHeader(me){
  const link = $("#statsLink"); if (link) link.hidden = !me.isAdmin;
  $("#who").insertAdjacentHTML("afterbegin", `<span dir="ltr">${esc(me.email)}</span>`);
}

/* ===== الفورم ===== */
async function initForm(){
  const me = await getMe(); if (!me) return;
  setupHeader(me);
  const f = $("#theForm");

  f.onsubmit = async e => {
    e.preventDefault();
    const msg = $("#formMsg"), btn = f.querySelector('[type=submit]');
    const phone = normPhone(f.phone.value);
    if (phone.length < 11) return showMsg(msg, "رقم الجوال غير صحيح.", "err");
    if (f.message.value.trim().length < 5) return showMsg(msg, "اكتب نص الاقتراح أو الشكوى.", "err");
    const file = f.license.files[0];
    if (file && file.size > MAX_FILE_MB*1024*1024) return showMsg(msg, `حجم الرخصة أكبر من ${MAX_FILE_MB} ميجا.`, "err");

    const fd = new FormData(f);
    fd.set("phone", phone);
    btn.disabled = true;
    try {
      const r = await fetch("/api/records", {method:"POST", body:fd});
      const j = await r.json().catch(()=>({}));
      if (!r.ok) throw new Error(j.error || "تعذّر الإرسال");
      showMsg(msg, "تم الإرسال بنجاح. شكراً لك.", "ok");
      f.message.value=""; f.licenseNo.value=""; f.license.value="";
    } catch(err){ showMsg(msg, err.message, "err"); }
    btn.disabled = false;
  };
  $("#clearBtn").onclick = () => { f.message.value=""; f.licenseNo.value=""; f.license.value=""; $("#formMsg").className="msg"; };
}

/* ===== الإحصائيات ===== */
async function initStats(){
  const me = await getMe(); if (!me) return;
  setupHeader(me);
  if (!me.isAdmin){
    $("#app").hidden = true; const d = $("#denied"); d.hidden = false;
    d.innerHTML = "<h2>هذه الصفحة للمسؤول فقط</h2>"; return;
  }
  let ALL = [];
  async function load(){
    const r = await fetch("/api/records");
    ALL = r.ok ? await r.json() : [];
    render();
  }
  ["fKind","fRole","fStatus","fSearch"].forEach(i => $("#"+i).addEventListener("input", render));
  $("#exportBtn").onclick = exportCSV;

  const filtered = () => {
    const k=$("#fKind").value, r=$("#fRole").value, st=$("#fStatus").value, q=$("#fSearch").value.trim();
    return ALL.filter(x => (!k||x.kind===k)&&(!r||x.role===r)&&(!st||x.status===st)&&
      (!q||(x.name+x.phone+x.email+x.message+x.category+(x.license_no||"")).includes(q)));
  };
  function render(){
    $("#nAll").textContent = ALL.length;
    $("#nSug").textContent = ALL.filter(x=>x.kind==="اقتراح").length;
    $("#nCom").textContent = ALL.filter(x=>x.kind==="شكوى").length;
    $("#nNew").textContent = ALL.filter(x=>x.status==="جديد").length;
    const list = filtered(), box = $("#list");
    if (!list.length){ box.innerHTML = '<div class="empty">لا توجد سجلات مطابقة.</div>'; return; }
    box.innerHTML = list.map(x => {
      const wa = `https://wa.me/${x.phone}?text=${encodeURIComponent("السلام عليكم "+x.name+"، بخصوص "+x.kind+" التي أرسلتها: ")}`;
      const lic = x.has_license ? `<a href="/api/license/${x.id}" target="_blank" rel="noopener">عرض الرخصة</a>` : "بدون مرفق";
      return `<article class="rec">
        <div class="head">
          <h3>${esc(x.name)} <span class="tag">${esc(x.role)}</span></h3>
          <div><span class="tag ${x.kind==="شكوى"?"c":"s"}">${esc(x.kind)}</span><span class="tag">${esc(x.category)}</span>${x.priority==="عاجل"?'<span class="tag high">عاجل</span>':""}</div>
        </div>
        <p>${esc(x.message)}</p>
        <div class="meta">
          <a class="wa" href="${wa}" target="_blank" rel="noopener">واتساب ${esc(x.phone)}</a>
          <span dir="ltr">${esc(x.email)}</span>
          <span>رقم الرخصة: ${esc(x.license_no)||"—"}</span>
          <span>${lic}</span>
          <span>${new Date(x.created_at).toLocaleString("ar-SA")}</span>
          <select data-id="${x.id}" class="st" aria-label="الحالة" style="width:auto;padding:3px 8px">
            ${["جديد","قيد المتابعة","تم الحل"].map(o=>`<option ${o===x.status?"selected":""}>${o}</option>`).join("")}
          </select>
          <button class="btn ghost del" data-id="${x.id}" style="padding:3px 12px">حذف</button>
        </div>
      </article>`;
    }).join("");
    box.querySelectorAll(".st").forEach(el => el.onchange = async () => {
      await fetch("/api/records/"+el.dataset.id, {method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:el.value})});
      load();
    });
    box.querySelectorAll(".del").forEach(el => el.onclick = async () => {
      if (!confirm("حذف هذا السجل نهائياً؟")) return;
      await fetch("/api/records/"+el.dataset.id, {method:"DELETE"}); load();
    });
  }
  function exportCSV(){
    const rows = [["التاريخ","الصفة","الاسم","الإيميل","الجوال","رقم الرخصة","النوع","التصنيف","الأولوية","الحالة","النص"]];
    filtered().forEach(x => rows.push([x.created_at,x.role,x.name,x.email,x.phone,x.license_no,x.kind,x.category,x.priority,x.status,x.message]));
    const csv = "\ufeff"+rows.map(r=>r.map(c=>'"'+String(c??"").replace(/"/g,'""')+'"').join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
    a.download = "records.csv"; a.click();
  }
  load();
}
