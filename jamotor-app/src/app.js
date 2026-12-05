import './style.css';import {createClient} from '@supabase/supabase-js';
const SB=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY);
// Registri tab: fitur inti + fitur tambahan dari src/features/*.js
const CORE={home:()=>home(),wo:()=>woList(),daily:()=>daily(),lapor:()=>lapor(),kelola:()=>kelola()},FEAT={},FTABS=[];
function tabsFor(){const t=[['home','Beranda'],['wo','Work Order'],['daily','Tugas Harian'],['lapor','Laporan']];if(me.role==='owner')t.push(['kelola','Kelola']);FTABS.filter(f=>!f.roles||f.roles.includes(me.role)).forEach(f=>t.push([f.id,f.label]));return t}
const ROLES={owner:'Owner',kepala_mekanik:'Kepala Mekanik',kepala_admin:'Kepala Admin',mekanik:'Mekanik',admin:'Admin'};
const ST={baru_masuk:'Baru masuk',menunggu_pemeriksaan:'Menunggu pemeriksaan',sedang_dikerjakan:'Sedang dikerjakan',menunggu_persetujuan_pelanggan:'Menunggu persetujuan pelanggan',menunggu_sparepart:'Menunggu sparepart',menunggu_verifikasi:'Menunggu verifikasi',selesai:'Selesai',sudah_diserahkan:'Sudah diserahkan'};
const KAT=['Token listrik habis','Lampu bengkel mati','Alat kerja rusak/hilang','Mekanik tidak mengikuti instruksi','Selisih kas','Pelanggan komplain','Motor bermasalah setelah pengerjaan','Lainnya'];
const FASE={datang:'Saat datang',operasional:'Selama operasional',pulang:'Sebelum pulang'};
let me,tab='home',cur=null,filt='';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=m=>{const t=document.createElement('div');t.className='toast';t.textContent=m;document.body.append(t);setTimeout(()=>t.remove(),3500)};
const today=()=>new Date(Date.now()+7*36e5).toISOString().slice(0,10);
const fmt=d=>new Date(d).toLocaleString('id-ID',{dateStyle:'short',timeStyle:'short'});
const rp=n=>'Rp'+Number(n||0).toLocaleString('id-ID');
const badge=s=>`<span class="badge s-${s}">${ST[s]}</span>`;
async function run(p,ok){const{data,error}=await p;if(error){toast(error.message);throw error}if(ok)toast(ok);return data}
const roleKey=r=>r==='kepala_mekanik'?'mekanik':r==='kepala_admin'?'admin':r;
const isKep=()=>['owner','kepala_mekanik','kepala_admin'].includes(me.role);
async function compress(f){const b=await createImageBitmap(f),s=Math.min(1,1280/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*s;c.height=b.height*s;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return new Promise(r=>c.toBlob(r,'image/jpeg',.72))}
async function upload(path,f){const blob=await compress(f);await run(SB.storage.from('wo-photos').upload(path,blob,{contentType:'image/jpeg'}));return path}
async function urls(p){p=p.filter(Boolean);if(!p.length)return{};const d=await run(SB.storage.from('wo-photos').createSignedUrls(p,3600));return Object.fromEntries(d.map(x=>[x.path,x.signedUrl]))}

async function boot(){const{data:{session}}=await SB.auth.getSession();if(!session)return login();
 const{data}=await SB.from('profiles').select('*').eq('id',session.user.id).single();me=data;
 if(!me||!me.aktif)return $('#app').innerHTML=`<div class="login"><h1>Menunggu aktivasi</h1><p>Akun Anda belum diaktifkan. Minta Owner mengaktifkan akun dan menetapkan jabatan.</p><button onclick="logout()">Keluar</button></div>`;
 shell();SB.channel('wo').on('postgres_changes',{event:'*',schema:'public',table:'work_orders'},()=>{if(tab==='home')home();else if(tab==='wo'&&!cur)woList()}).subscribe()}
function login(){$('#app').innerHTML=`<div class="login"><h1>JAMotor</h1><p class="m">Workshop System · masuk dengan akun karyawan</p><label>Email</label><input id="em" type="email" autocomplete="username"><label>Kata sandi</label><input id="pw" type="password" autocomplete="current-password"><button class="y" style="width:100%" onclick="doLogin()">Masuk</button></div>`}
async function doLogin(){const{error}=await SB.auth.signInWithPassword({email:$('#em').value.trim(),password:$('#pw').value});if(error)return toast('Email atau kata sandi salah');boot()}
async function logout(){await SB.auth.signOut();location.reload()}
function shell(){const t=tabsFor();
 $('#app').innerHTML=`<header><div><b>JAMotor</b><small>${esc(me.nama)} · ${ROLES[me.role]}</small></div><button class="g s" onclick="logout()">Keluar</button></header><main id="main"></main><nav>${t.map(x=>`<button id="n-${x[0]}" onclick="go('${x[0]}')">${x[1]}</button>`).join('')}</nav>`;go('home')}
function go(t,f){tab=t;cur=null;filt=f||'';document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.id==='n-'+t));(CORE[t]||FEAT[t])()}

async function home(){const w=await run(SB.from('work_orders').select('id,no_wo,nopol,tipe_motor,status,mekanik:profiles!work_orders_mekanik_id_fkey(nama)').order('created_at',{ascending:false}).limit(300));
 const c={};w.forEach(x=>c[x.status]=(c[x.status]||0)+1);const act=w.filter(x=>x.status!=='sudah_diserahkan').slice(0,15);
 $('#main').innerHTML=`<h2>Progres pekerjaan</h2><div class="grid">${Object.keys(ST).map(k=>`<div class="stat" onclick="go('wo','${k}')"><b>${c[k]||0}</b><span>${ST[k]}</span></div>`).join('')}</div><h2 style="margin-top:18px">WO aktif terbaru</h2>${act.map(woCard).join('')||'<p class="m">Belum ada WO aktif.</p>'}`}
const woCard=x=>`<div class="card wo" onclick="woDetail('${x.id}')"><div class="sp"><span class="nopol">${esc(x.nopol)}</span>${badge(x.status)}</div><div class="m">${esc(x.no_wo)} · ${esc(x.tipe_motor)}${x.mekanik?' · '+esc(x.mekanik.nama):''}</div></div>`;
async function woList(){const canNew=['owner','admin','kepala_admin'].includes(me.role);
 $('#main').innerHTML=`<div class="sp"><h2>Work Order</h2>${canNew?'<button class="y s" onclick="woForm()">+ WO baru</button>':''}</div><input id="q" placeholder="Cari nomor polisi / pelanggan (riwayat servis)" oninput="woQ()"><select id="fs" onchange="woQ()"><option value="">Semua status</option>${Object.entries(ST).map(([k,v])=>`<option value="${k}" ${k===filt?'selected':''}>${v}</option>`).join('')}</select><div id="wl"></div>`;woQ()}
async function woQ(){let q=SB.from('work_orders').select('id,no_wo,nopol,tipe_motor,pelanggan,status,mekanik:profiles!work_orders_mekanik_id_fkey(nama)').order('created_at',{ascending:false}).limit(100);
 const s=$('#q').value.trim(),f=$('#fs').value;if(f)q=q.eq('status',f);if(s)q=q.or(`nopol.ilike.%${s.replace(/\s/g,'')}%,pelanggan.ilike.%${s}%`);
 const w=await run(q);$('#wl').innerHTML=w.map(woCard).join('')||'<p class="m">Tidak ada WO.</p>'}
function woForm(){cur='new';$('#main').innerHTML=`<h2>WO baru</h2><div class="card"><label>Nama pelanggan</label><input id="f1"><label>No. telepon</label><input id="f2" type="tel"><label>Tipe motor</label><input id="f3"><label>Nomor polisi</label><input id="f4" style="text-transform:uppercase"><label>Kilometer</label><input id="f5" type="number" inputmode="numeric"><label>Keluhan pelanggan</label><textarea id="f6"></textarea><div class="row"><button class="g" onclick="go('wo')">Batal</button><button class="y" onclick="woSave()">Buat WO</button></div></div>`}
async function woSave(){const v=i=>$('#f'+i).value.trim();if(!v(1)||!v(3)||!v(4)||!v(6))return toast('Nama, tipe motor, nopol, dan keluhan wajib diisi');
 const d=await run(SB.from('work_orders').insert({pelanggan:v(1),telp:v(2),tipe_motor:v(3),nopol:v(4),km:v(5)?+v(5):null,keluhan:v(6)}).select().single(),'WO dibuat');woDetail(d.id)}

function targets(w){const r=me.role,s=w.status,t=[],mine=r==='mekanik'&&w.mekanik_id===me.id,kp=r==='kepala_mekanik'||r==='owner';
 if(r==='owner')return Object.keys(ST).filter(x=>x!==s);
 if(mine||kp){if(s==='menunggu_pemeriksaan')t.push('sedang_dikerjakan');if(s==='sedang_dikerjakan')t.push('menunggu_persetujuan_pelanggan','menunggu_sparepart','menunggu_verifikasi');if(['menunggu_persetujuan_pelanggan','menunggu_sparepart'].includes(s))t.push('sedang_dikerjakan')}
 if(kp&&s==='menunggu_verifikasi')t.push('selesai','sedang_dikerjakan');
 if(['admin','kepala_admin'].includes(r)&&s==='selesai')t.push('sudah_diserahkan');return t}
async function woDetail(id){cur=id;const[w,ck,pt,ph,lg]=await Promise.all([run(SB.from('work_orders').select('*,mekanik:profiles!work_orders_mekanik_id_fkey(nama)').eq('id',id).single()),
 run(SB.from('wo_checklist').select('*').eq('wo_id',id).order('item')),run(SB.from('wo_parts').select('*').eq('wo_id',id).order('created_at')),run(SB.from('wo_photos').select('*').eq('wo_id',id).order('created_at')),run(SB.from('wo_log').select('*').eq('wo_id',id).order('waktu'))]);
 const U=await urls(ph.map(p=>p.path)),can=!['selesai','sudah_diserahkan'].includes(w.status)&&(['owner','kepala_mekanik'].includes(me.role)||(me.role==='mekanik'&&w.mekanik_id===me.id));
 let mk='';if(['owner','kepala_mekanik'].includes(me.role)&&can){const m=await run(SB.from('profiles').select('id,nama').eq('role','mekanik').eq('aktif',true));
  mk=`<div class="card"><h3>Penugasan mekanik</h3><select id="as"><option value="">— pilih —</option>${m.map(x=>`<option value="${x.id}" ${x.id===w.mekanik_id?'selected':''}>${esc(x.nama)}</option>`).join('')}</select><button class="s" onclick="assign('${id}')">Tugaskan</button></div>`}
 const grp=j=>{const a=ph.filter(p=>p.jenis===j);return `<div class="card"><div class="sp"><h3>Foto ${j.toUpperCase()} (${a.length}/3 min.)</h3>${can?`<label class="btn y s">+ Foto<input type="file" accept="image/*" capture="environment" multiple hidden onchange="addPh('${id}','${j}',this.files)"></label>`:''}</div><div class="pg"><i style="width:${Math.min(100,a.length/3*100)}%"></i></div><div class="ph">${a.map(p=>`<img src="${U[p.path]||''}" onclick="window.open(this.src)">`).join('')}</div></div>`};
 const ro=can?'':'readonly',dr=k=>localStorage.getItem(`d:${id}:${k}`)??w[k]??'';
 const tg=targets(w);
 $('#main').innerHTML=`<button class="g s" onclick="go('wo')">← Daftar WO</button><div class="card" style="margin-top:10px"><div class="sp"><b style="font-size:20px">${esc(w.nopol)}</b>${badge(w.status)}</div><div class="m">${esc(w.no_wo)} · ${esc(w.tipe_motor)} · ${w.km??'-'} km</div><p><b>${esc(w.pelanggan)}</b> · ${esc(w.telp||'-')}<br>Keluhan: ${esc(w.keluhan)}<br><span class="m">Mekanik: ${esc(w.mekanik?.nama||'belum ditugaskan')}${w.verified_at?` · Diverifikasi ${fmt(w.verified_at)}`:''}</span></p></div>${mk}${grp('before')}
 <div class="card"><h3>Checklist pemeriksaan (${ck.filter(c=>c.ok).length}/${ck.length})</h3>${ck.map(c=>`<label class="chk"><input type="checkbox" ${c.ok?'checked':''} ${can?'':'disabled'} onchange="tick('${c.id}',this.checked)"><span style="color:var(--t);font-weight:500">${esc(c.item)}</span></label>`).join('')}</div>
 <div class="card"><h3>Diagnosis & catatan</h3><label>Diagnosis kerusakan</label><textarea id="dg" ${ro} oninput="dft('${id}','diagnosis',this.value)">${esc(dr('diagnosis'))}</textarea><label>Catatan pekerjaan</label><textarea id="ct" ${ro} oninput="dft('${id}','catatan',this.value)">${esc(dr('catatan'))}</textarea><label>Hasil pengujian kendaraan</label><textarea id="hu" ${ro} oninput="dft('${id}','hasil_uji',this.value)">${esc(dr('hasil_uji'))}</textarea>${can?`<button style="width:100%" onclick="saveTxt('${id}')">Simpan catatan</button>`:''}</div>
 <div class="card"><h3>Sparepart diganti</h3>${pt.map(p=>`<div class="sp chk"><span>${p.qty}× ${esc(p.nama)} <span class="m">${esc(p.ket||'')}</span></span>${can?`<button class="g s" onclick="delPart('${p.id}','${id}')">Hapus</button>`:''}</div>`).join('')||'<p class="m">Belum ada.</p>'}${can?`<div class="row"><input id="pn" placeholder="Nama sparepart" style="flex:3"><input id="pq" type="number" value="1" min="1" style="flex:1"></div><button class="g s" onclick="addPart('${id}')">+ Tambah</button>`:''}</div>${grp('after')}
 ${tg.length?`<div class="card"><h3>Ubah status</h3><div class="row">${tg.map(s=>`<button class="${s==='selesai'?'ok':s==='sedang_dikerjakan'&&w.status==='menunggu_verifikasi'?'er':''}" onclick="setSt('${id}','${s}')">${s==='selesai'?'Setujui: Selesai':s==='sedang_dikerjakan'&&w.status==='menunggu_verifikasi'?'Tolak: kerjakan ulang':ST[s]}</button>`).join('')}</div></div>`:''}
 <div class="card"><h3>Riwayat status</h3>${lg.map(l=>`<div class="m">${fmt(l.waktu)} · ${esc(l.nama||'-')}: ${l.dari?ST[l.dari]+' → ':''}${ST[l.ke]}</div>`).join('')}</div>`}
const dft=(id,k,v)=>localStorage.setItem(`d:${id}:${k}`,v);
async function saveTxt(id){await run(SB.from('work_orders').update({diagnosis:$('#dg').value,catatan:$('#ct').value,hasil_uji:$('#hu').value}).eq('id',id),'Catatan tersimpan');['diagnosis','catatan','hasil_uji'].forEach(k=>localStorage.removeItem(`d:${id}:${k}`))}
async function assign(id){const v=$('#as').value;if(!v)return toast('Pilih mekanik');await run(SB.from('work_orders').update({mekanik_id:v}).eq('id',id),'Mekanik ditugaskan');woDetail(id)}
async function tick(cid,v){await run(SB.from('wo_checklist').update({ok:v}).eq('id',cid));woDetail(cur)}
async function addPh(id,j,files){toast('Mengunggah foto…');for(const f of files){const p=`wo/${id}/${j}/${crypto.randomUUID()}.jpg`;await upload(p,f);await run(SB.from('wo_photos').insert({wo_id:id,jenis:j,path:p}))}woDetail(id)}
async function addPart(id){const n=$('#pn').value.trim();if(!n)return;await run(SB.from('wo_parts').insert({wo_id:id,nama:n,qty:+$('#pq').value||1}));woDetail(id)}
async function delPart(pid,id){await run(SB.from('wo_parts').delete().eq('id',pid));woDetail(id)}
async function setSt(id,s){if(can_txt())await saveTxt(id).catch(()=>{});await run(SB.from('work_orders').update({status:s}).eq('id',id),'Status: '+ST[s]);woDetail(id)}
const can_txt=()=>!!$('#dg')&&!$('#dg').readOnly;

async function daily(){const key=roleKey(me.role),tgl=today();let h=`<h2>Tugas harian</h2>`;
 if(key!=='owner'){const[t,l]=await Promise.all([run(SB.from('checklist_templates').select('*').eq('peran',key).eq('aktif',true).order('urut')),run(SB.from('daily_logs').select('*').eq('user_id',me.id).eq('tanggal',tgl))]);
  const L=Object.fromEntries(l.map(x=>[x.template_id,x])),U=await urls(l.map(x=>x.foto_path)),done=l.filter(x=>x.selesai).length;
  h+=`<div class="card"><div class="sp"><b>${done}/${t.length} selesai</b><span class="m">${new Date().toLocaleDateString('id-ID',{dateStyle:'full'})}</span></div><div class="pg"><i style="width:${t.length?done/t.length*100:0}%"></i></div></div>`;
  for(const f in FASE){const a=t.filter(x=>x.fase===f);if(!a.length)continue;h+=`<div class="card"><h3>${FASE[f]}</h3>${a.map(x=>{const g=L[x.id];
   if(x.tipe==='cek')return `<label class="chk"><input type="checkbox" ${g?.selesai?'checked':''} ${g?.approved_at?'disabled':''} onchange="dTick('${x.id}',this.checked)"><span style="color:var(--t);font-weight:500">${esc(x.item)}</span></label>`;
   if(x.tipe==='foto')return `<div class="chk"><span style="flex:1">${esc(x.item)}${g?.foto_path?` <span class="badge s-selesai">✓ foto</span>`:''}</span>${g?.foto_path?`<img src="${U[g.foto_path]}" width="44" height="44" style="border-radius:8px;object-fit:cover">`:''}<label class="btn y s">Foto<input type="file" accept="image/*" capture="environment" hidden onchange="dFoto('${x.id}',this.files[0])"></label></div>`;
   return `<div class="chk"><span style="flex:1">${esc(x.item)}</span><input type="number" inputmode="numeric" style="width:130px;margin:0" value="${g?.nominal??''}" onchange="dNom('${x.id}',this.value)"></div>`}).join('')}</div>`}}
 if(isKep()){const roles=me.role==='owner'?['admin','mekanik','kepala_admin','kepala_mekanik']:[me.role==='kepala_mekanik'?'mekanik':'admin'];
  const[u,t,l]=await Promise.all([run(SB.from('profiles').select('id,nama,role').in('role',roles).eq('aktif',true)),run(SB.from('checklist_templates').select('peran').eq('aktif',true)),run(SB.from('daily_logs').select('user_id,selesai,approved_at').eq('tanggal',tgl))]);
  h+=`<h2 style="margin-top:18px">Persetujuan tugas harian tim</h2>${u.map(p=>{const tot=t.filter(x=>x.peran===roleKey(p.role)).length,mine=l.filter(x=>x.user_id===p.id),d=mine.filter(x=>x.selesai).length,ap=mine.length&&mine.every(x=>x.approved_at);
   return `<div class="card sp"><div><b>${esc(p.nama)}</b><div class="m">${ROLES[p.role]} · ${d}/${tot} selesai</div></div>${ap?'<span class="badge s-selesai">Disetujui</span>':`<button class="ok s" ${mine.length?'':'disabled'} onclick="appr('${p.id}')">Setujui</button>`}</div>`}).join('')||'<p class="m">Belum ada karyawan.</p>'}`}
 $('#main').innerHTML=h}
const dUp=async o=>{await run(SB.from('daily_logs').upsert({user_id:me.id,tanggal:today(),...o},{onConflict:'user_id,tanggal,template_id'}));daily()};
const dTick=(t,v)=>dUp({template_id:t,selesai:v});
const dNom=(t,v)=>dUp({template_id:t,nominal:+v,selesai:v!==''});
async function dFoto(t,f){if(!f)return;const p=`daily/${me.id}/${today()}/${crypto.randomUUID()}.jpg`;toast('Mengunggah…');await upload(p,f);dUp({template_id:t,foto_path:p,selesai:true})}
async function appr(u){await run(SB.rpc('approve_daily',{p_user:u,p_tgl:today()}),'Disetujui');daily()}

async function lapor(){const l=await run(SB.from('reports').select('*,p:profiles(nama)').order('created_at',{ascending:false}).limit(30));
 const U=await urls(l.flatMap(x=>x.foto_paths||[]));
 $('#main').innerHTML=`<h2>Laporan khusus</h2><div class="card"><label>Jenis laporan</label><select id="rk">${KAT.map(k=>`<option>${k}</option>`).join('')}</select><label>Kronologi</label><textarea id="rc" placeholder="Apa yang terjadi, kapan, siapa yang terlibat"></textarea><label class="btn g" style="display:block;text-align:center">Lampirkan foto<input id="rf" type="file" accept="image/*" capture="environment" multiple hidden onchange="this.parentNode.firstChild.textContent=this.files.length+' foto dipilih'"></label><button class="y" style="width:100%;margin-top:10px" onclick="sendRep()">Kirim laporan</button></div>
 ${l.map(x=>`<div class="card"><div class="sp"><b>${esc(x.kategori)}</b><span class="m">${fmt(x.created_at)}</span></div><div class="m">${esc(x.p?.nama||'')}</div><p>${esc(x.kronologi)}</p><div class="ph">${(x.foto_paths||[]).map(p=>`<img src="${U[p]||''}" onclick="window.open(this.src)">`).join('')}</div></div>`).join('')}`}
async function sendRep(){const k=$('#rc').value.trim();if(!k)return toast('Tulis kronologi dulu');const ps=[];toast('Mengirim…');for(const f of $('#rf').files)ps.push(await upload(`lapor/${me.id}/${crypto.randomUUID()}.jpg`,f));
 await run(SB.from('reports').insert({kategori:$('#rk').value,kronologi:k,foto_paths:ps}),'Laporan terkirim');lapor()}

async function kelola(){const[p,t]=await Promise.all([run(SB.from('profiles').select('*').order('created_at')),run(SB.from('checklist_templates').select('*').order('peran').order('fase').order('urut'))]);
 $('#main').innerHTML=`<h2>Karyawan</h2><p class="m">Buat akun baru di Supabase › Authentication › Users, lalu aktifkan dan atur jabatannya di sini.</p>${p.map(x=>`<div class="card"><input value="${esc(x.nama)}" onchange="upP('${x.id}',{nama:this.value})"><div class="row"><select onchange="upP('${x.id}',{role:this.value})">${Object.entries(ROLES).map(([k,v])=>`<option value="${k}" ${k===x.role?'selected':''}>${v}</option>`).join('')}</select><label class="chk" style="border:0"><input type="checkbox" ${x.aktif?'checked':''} onchange="upP('${x.id}',{aktif:this.checked})"><span>Aktif</span></label></div></div>`).join('')}
 <h2 style="margin-top:18px">Tambah checklist harian</h2><div class="card"><div class="row"><select id="tp"><option value="admin">Admin</option><option value="mekanik">Mekanik</option></select><select id="tf">${Object.entries(FASE).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><select id="tt"><option value="cek">Centang</option><option value="foto">Foto</option><option value="nominal">Nominal</option></select></div><input id="ti" placeholder="Isi tugas"><button class="y" style="width:100%" onclick="addT()">Tambah</button></div>
 ${t.map(x=>`<div class="card sp"><div><b>${esc(x.item)}</b><div class="m">${x.peran} · ${FASE[x.fase]} · ${x.tipe}</div></div><label class="chk" style="border:0"><input type="checkbox" ${x.aktif?'checked':''} onchange="upT('${x.id}',this.checked)"></label></div>`).join('')}`}
async function upP(id,o){await run(SB.from('profiles').update(o).eq('id',id),'Tersimpan')}
async function upT(id,v){await run(SB.from('checklist_templates').update({aktif:v}).eq('id',id),'Tersimpan')}
async function addT(){const i=$('#ti').value.trim();if(!i)return;await run(SB.from('checklist_templates').insert({peran:$('#tp').value,fase:$('#tf').value,tipe:$('#tt').value,item:i,urut:99}),'Ditambahkan');kelola()}

if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
Object.assign(window,{go,doLogin,logout,woForm,woSave,woDetail,woQ,assign,tick,addPh,addPart,delPart,setSt,saveTxt,dft,dTick,dNom,dFoto,appr,sendRep,upP,upT,addT});
const ctx={SB,run,$,esc,toast,fmt,rp,upload,urls,badge,ST,ROLES,today,go,me:()=>me};
Object.values(import.meta.glob(['./features/*.js','!./features/_*.js'],{eager:true})).forEach(m=>{const f=m.default(ctx);FEAT[f.id]=f.render;FTABS.push(f)});
boot();
