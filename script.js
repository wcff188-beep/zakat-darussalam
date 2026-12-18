const API='https://script.google.com/macros/s/AKfycbyJOHlWzmSsIP4xM9Mje3lC5nt1fdY2cvmsp-Xy4KSZqE9DREi8TrxACNOeypF1BP46/exec';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const rp=n=>'Rp '+(+n||0).toLocaleString('id-ID'),num=s=>parseInt(String(s).replace(/\D/g,''))||0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmtNum=n=>Number((+n||0).toFixed(2)).toLocaleString('id-ID');
const JN={mal:'Zakat Mal',beras:'Zakat Fitrah (Beras)',uang:'Zakat Fitrah (Uang)',gabung:'Zakat Fitrah (Beras & Uang)'};
const KAT=['Infaq','Zakat Mal','Dana Yatim','Pembangunan','Dhuafa'];
const M3=['Transfer Bank','QRIS','Langsung ke Panitia'];
const HD=['No','ID Transaksi','Tanggal & Waktu','Nama Muzakki','No. WhatsApp','Alamat','Jenis Zakat','Jumlah Jiwa','Jiwa Bayar Beras','Jiwa Bayar Uang','Jumlah Beras Diterima (Liter)','Total Nominal (Rp)','Metode Pembayaran','Status Pembayaran','Catatan','Anggota Keluarga'];

const DEF_CFG={tahun:'1448 H',perJiwa:45000,literJiwa:3.5,bank:'BSI',norek:'',an:'Masjid Darussalam Al-Amin',qris:'qris.png',lokasi:'Sekretariat Masjid Darussalam Al-Amin, Kalibaru, Cilincing, Jakarta Utara'};
let CFG=Object.assign({},DEF_CFG);
if(!CFG.literJiwa)CFG.literJiwa=3.5;

let type='mal',kat='Zakat Mal',busy=false,rid='',TK=sessionStorage.tk||'',ROWS=[];

const LIT=()=>+CFG.literJiwa||3.5;
const gju=r=>r[17]!==undefined&&r[17]!==''?+r[17]||0:(r[7]==='Uang'?+r[8]||0:0);
const gjb=r=>r[16]!==undefined&&r[16]!==''?+r[16]||0:(r[7]==='Beras'?+r[8]||0:0);
const geq=r=>r[18]!==undefined&&r[18]!==''?+r[18]||0:Math.round(gju(r)*LIT()*100)/100;
const sumi=(l,i)=>l.reduce((t,x)=>t+(+x[i]||0),0);
const r2=n=>Math.round(n*100)/100;
/* Ringkasan: uang fitrah = pemasukan; beras fitrah uang = kewajiban beras (persediaan bisa minus) */
function ringkas(rows){
  const ok=rows.filter(r=>r[14]==='Berhasil'),mal=sumi(ok.filter(r=>r[6]==='Mal'),11),uang=sumi(ok.filter(r=>r[6]==='Fitrah'),11),beras=r2(sumi(ok,9)),ekuiv=r2(ok.reduce((t,r)=>t+geq(r),0));
  return{mal,uang,beras,ekuiv,stok:r2(beras-ekuiv),pemasukan:mal+uang};
}
const norm=(r,i)=>[i+1,r[0],r[1],r[2],r[3],r[4],r[5],r[8]!==''?Number(r[8]):0,gjb(r),gju(r),r[9]!==''?Number(r[9]):0,r[11]!==''?Number(r[11]):0,r[12],r[14],r[15]||'',r[19]||''];
const jml=r=>{const b=+r[9]||0,u=+r[11]||0,p=[];if(b>0)p.push(fmtNum(b)+' liter beras');if(u>0||r[6]==='Mal')p.push(rp(u));return p.join(' + ')||'-'};
const jiwaTxt=r=>{const jb=gjb(r),ju=gju(r);return r[8]?(jb&&ju?`${r[8]} jiwa (${jb} beras + ${ju} uang)`:`${r[8]} jiwa`):'-'};

async function api(b){
  if(!API || API.includes('GANTI_DENGAN_URL')){
    return {ok:false,error:'Server bersama belum dihubungkan. Admin dan data belum dapat digunakan. Hubungkan URL Web App Google Apps Script pada baris pertama script.js.'};
  }
  try{
    const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(b)});
    return await r.json();
  }catch(e){
    return {ok:false,error:'Gagal terhubung ke server bersama. Periksa koneksi internet atau deployment Apps Script.'};
  }
}

async function loadPublicConfig(){
  if(!API || API.includes('GANTI_DENGAN_URL')) return;
  try{
    const r=await fetch(API+'?action=config');
    const data=await r.json();
    if(data.ok){CFG=Object.assign({},DEF_CFG,data.config);if(!CFG.literJiwa)CFG.literJiwa=3.5;if(typeof calc==='function')calc();}
  }catch(e){console.warn('Konfigurasi server belum dapat dimuat',e);}
}
loadPublicConfig();

let CUR_VIEW='home',NAV_HIST=[];
function show(id,isBack=false){
  if(!isBack&&CUR_VIEW&&CUR_VIEW!==id){
    if(id==='home')NAV_HIST=[];
    else if(CUR_VIEW!=='adminlogin')NAV_HIST.push(CUR_VIEW);
  }
  CUR_VIEW=id;
  $$('.view').forEach(v=>v.classList.toggle('active',v.id===id));
  const n=['pilih','zis','fitrah','form','bukti'].includes(id)?'home':id;
  $$('.nav a').forEach(a=>a.classList.toggle('on',a.dataset.go===n));
  const bb=$('#backBtn');if(bb)bb.hidden=(id==='home');
  $('#nav').classList.remove('open');
  scrollTo(0,0);
  if(id==='admin')loadAdmin();
  if(id==='laporan')loadLap();
}
function goBack(){
  if(NAV_HIST.length){show(NAV_HIST.pop(),true);return;}
  const fb=CUR_VIEW==='form'?(type==='mal'?'zis':'fitrah'):((CUR_VIEW==='fitrah'||CUR_VIEW==='zis')?'pilih':'home');
  show(fb,true);
}
$('#mb').onclick=()=>$('#nav').classList.toggle('open');

let LAP=null,lapTab='fitrah',lapMax=1e9,lapAt='';
async function loadLap(){
  const b=$('#lapTab');b.innerHTML='<div class="lp-load">Memuat laporan…</div>';
  try{
    if(!API || API.includes('GANTI_DENGAN_URL'))throw new Error('Server bersama belum dihubungkan.');
    const r=await(await fetch(API+'?action=laporan')).json();if(!r.ok)throw 0;LAP=r;
    lapAt=new Date().toLocaleString('id-ID',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
    lapMax=1e9;renderLap();
  }catch(e){LAP=null;b.innerHTML='<div class="lp-load">Laporan belum tersedia. Silakan coba lagi nanti.</div>'}
}
const hl=(t,q)=>{let h=esc(t);q.forEach(w=>{const e=esc(w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');if(e)h=h.replace(new RegExp('('+e+')(?![^<]*>)','gi'),'<mark>$1</mark>')});return h};
const ini=n=>String(n).trim().split(/\s+/).filter(w=>!/^(keluarga|kel\.?|bpk\.?|bapak|ibu|hj\.?|h\.?)$/i.test(w)).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
function renderLap(){
  if(!LAP)return;
  const raw=$('#lq').value.trim(),q=raw.toLowerCase().split(/\s+/).filter(Boolean),m=n=>q.every(w=>String(n).toLowerCase().includes(w));
  $('#lqx').hidden=!raw;
  const S=(l,k)=>l.reduce((t,x)=>t+(+x[k]||0),0);
  $('#lpMeta').textContent=`Tahun ${CFG.tahun||'1448 H'} · Kalibaru, Cilincing, Jakarta Utara · Diperbarui ${lapAt}`;
  
  $$('.tab').forEach(t=>{const on=t.dataset.t===lapTab;t.classList.toggle('on',on);t.setAttribute('aria-selected',on)});
  const all=lapTab==='mal'?LAP.mal:LAP.fitrah,l=all.filter(x=>m(x.nama+' '+(x.anggota||[]).join(' '))),shown=l.slice(0,lapMax);
  const empty=`<div class="lp-empty"><b>${q.length?'Nama tidak ditemukan':'Belum ada data'}</b><span>${q.length?'Coba kata kunci lain, misalnya sebagian nama atau nama keluarga.':'Pembayaran yang sudah tercatat akan tampil di sini.'}</span></div>`;
  let h='';
  if(!l.length)h=empty;
  else if(lapTab==='mal'){
    h=`<div class="tw lpt"><table><thead><tr><th class="n">No</th><th>Nama</th><th>Jenis</th><th class="r">Nominal</th></tr></thead><tbody>${shown.map((x,i)=>`<tr><td class="n">${i+1}</td><td>${hl(x.nama,q)}${x.anggota&&x.anggota.length?`<small class="agn">${hl(x.anggota.join(', '),q)}</small>`:''}</td><td data-l="Jenis"><span class="chip g">${esc(x.kategori||'Zakat Mal')}</span></td><td class="r" data-l="Nominal"><b>${rp(x.nominal)}</b></td></tr>`).join('')}</tbody><tfoot><tr><td></td><td colspan="2">Total${q.length?' (hasil pencarian)':''}</td><td class="r">${rp(S(l,'nominal'))}</td></tr></tfoot></table></div>`;
  }else{
    h=`<div class="tw lpt"><table><thead><tr><th class="n">No</th><th>Nama / Keluarga</th><th class="r">Jiwa</th><th class="r">Beras (liter)</th><th class="r">Tunai (Rp)</th></tr></thead><tbody>${shown.map((x,i)=>`<tr><td class="n">${i+1}</td><td>${hl(x.nama,q)}${x.anggota&&x.anggota.length?`<small class="agn">${hl(x.anggota.join(', '),q)}</small>`:''}</td><td class="r" data-l="Jiwa">${x.jiwa}</td><td class="r" data-l="Beras">${x.beras>0?`<span class="chip g">${fmtNum(x.beras)} L</span>`:'<span class="dash">–</span>'}</td><td class="r" data-l="Tunai">${x.tunai>0?`<span class="chip a">${rp(x.tunai)}</span>`:'<span class="dash">–</span>'}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td>Total${q.length?' (hasil pencarian)':''}</td><td class="r">${S(l,'jiwa')}</td><td class="r">${fmtNum(S(l,'beras'))} L</td><td class="r">${rp(S(l,'tunai'))}</td></tr></tfoot></table></div>`;
  }
  if(l.length>shown.length)h+=`<div class="lp-more noprint"><button type="button" class="btn out" id="lpMore">Tampilkan lebih banyak (${l.length-shown.length} lagi)</button></div>`;
  $('#lapTab').innerHTML=h;
}
$('#lq').addEventListener('input',()=>{lapMax=1e9;renderLap()});
$('#lqx').onclick=()=>{$('#lq').value='';lapMax=1e9;renderLap();$('#lq').focus()};
document.addEventListener('click',e=>{
  const t=e.target.closest('.tab');if(t){lapTab=t.dataset.t;lapMax=1e9;renderLap();return}
  if(e.target.closest('#lpMore')){lapMax+=50;renderLap()}
});

document.addEventListener('click',e=>{if(e.target.closest('[data-back]')){e.preventDefault();goBack();return}const g=e.target.closest('[data-go]');if(!g)return;e.preventDefault();const v=g.dataset.go;v.startsWith('f-')?openForm(v.slice(2),g.dataset.kat):show(v)});
if(location.hash==='#admin')show('admin');


/* Anggota keluarga */
const angList=()=>$$('#agWrap input').map(i=>i.value.trim()).filter(Boolean);
function agRender(list){
  const w=$('#agWrap');w.innerHTML='';
  (list&&list.length?list:['']).forEach(v=>agRow(v));agInfo();
}
function agRow(v=''){
  const w=$('#agWrap'),r=document.createElement('div');r.className='ag-row';
  r.innerHTML='<span></span><input maxlength="80" placeholder="Nama anggota keluarga" autocomplete="off"><button type="button" aria-label="Hapus nama">×</button>';
  r.querySelector('input').value=v;w.appendChild(r);agNum();return r;
}
function agNum(){$$('#agWrap .ag-row').forEach((r,i)=>r.querySelector('span').textContent=(i+1)+'.')}
function agInfo(){
  const n=angList().length,el=$('#agInfo');if(!el)return;
  if(type==='mal'){el.textContent=n?n+' nama dicatat.':'';el.className='';return}
  const f=$('#zf'),jiwa=(Math.floor(+f.jiwaB.value)||0)+(Math.floor(+f.jiwaU.value)||0);
  el.textContent=n?`${n} nama terisi · jumlah jiwa dibayar: ${jiwa}`+(n!==jiwa?' (belum sama dengan jumlah jiwa)':''):'';
  el.className=n&&n!==jiwa?'warn':'';
}
document.addEventListener('click',e=>{
  if(e.target.closest('#agAdd')){const r=agRow();r.querySelector('input').focus();agInfo();return}
  const b=e.target.closest('#agWrap .ag-row button');
  if(b){const rows=$$('#agWrap .ag-row');if(rows.length>1)b.parentElement.remove();else b.parentElement.querySelector('input').value='';agNum();agInfo()}
});
document.addEventListener('input',e=>{if(e.target.closest('#agWrap'))agInfo()});
const agHtml=a=>a&&a.length?`<small class="agn">Anggota: ${a.map(esc).join(', ')}</small>`:'';

function openForm(t,k){
  type=t;kat=KAT.includes(k)?k:'Zakat Mal';rid=crypto.randomUUID();const f=$('#zf');f.reset();f.className='t-'+t;$('#err').textContent='';
  $('#ft').textContent={mal:'Formulir ZIS – '+kat,beras:'Zakat Fitrah – Beras',uang:'Zakat Fitrah – Uang',gabung:'Zakat Fitrah – Beras & Uang (Gabungan)'}[t];
  if(t!=='mal'){f.jiwaB.value=t==='uang'?0:1;f.jiwaU.value=t==='beras'?0:1}
  const liter=LIT();
  $('#perJiwa').value=rp(CFG.perJiwa);
  $('#literJiwa').value=fmtNum(liter)+' liter / jiwa';
  $('#tl').textContent='Total pembayaran (otomatis)';
  f.metode.innerHTML='';
  agRender([]);
  calc();show('form');
}

function setMetode(){
  const f=$('#zf'),ju=type==='beras'?0:(Math.floor(+f.jiwaU.value)||0);
  const want=(type==='mal'||ju>0)?M3:[M3[2]];
  const cur=[...f.metode.options].map(o=>o.value).join('|');
  if(cur!==want.join('|')){const v=f.metode.value;f.metode.innerHTML=want.map(m=>`<option>${m}</option>`).join('');if(want.includes(v))f.metode.value=v}
}

function calc(){
  setMetode();
  const f=$('#zf'),liter=LIT();
  const jb=type==='uang'?0:Math.max(0,Math.floor(+f.jiwaB.value)||0),ju=type==='beras'?0:Math.max(0,Math.floor(+f.jiwaU.value)||0);
  if(type==='mal'){
    $('#nomFmt').textContent=f.nominal.value?rp(num(f.nominal.value)):'';
  }else{
    const p=[];
    if(jb)p.push(`Beras ${fmtNum(jb*liter)} liter (${jb} jiwa × ${fmtNum(liter)} liter)`);
    if(ju)p.push(`Uang ${rp(ju*(+CFG.perJiwa||0))} (${ju} jiwa × ${rp(CFG.perJiwa)})`);
    $('#total').textContent=p.join(' + ')||'-';
  }
  const m=f.metode.value,p=$('#payinfo');f.classList.toggle('proofon',/Transfer|QRIS/.test(m));
  p.innerHTML=/Transfer/.test(m)?(CFG.bank?`<b>${esc(CFG.bank)}</b><br>No. Rek: <b>${esc(CFG.norek)}</b><br>a.n. ${esc(CFG.an)}<br><small>Transfer sesuai total uang, lalu unggah bukti.</small>`:'Rekening belum diatur admin.'):/QRIS/.test(m)?(CFG.qris?`<img src="${esc(CFG.qris)}" alt="QRIS Masjid"><br><small>Scan QRIS, bayar sesuai total uang, lalu unggah bukti.</small>`:'QRIS belum diatur admin.'):`Serahkan langsung ke: ${esc(CFG.lokasi)}`;
}
$('#zf').addEventListener('input',()=>{calc();agInfo()});$('#zf').addEventListener('change',()=>{calc();agInfo()});

function img(file){return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>{const i=new Image();i.onload=()=>{const s=Math.min(1,1280/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*s;c.height=i.height*s;c.getContext('2d').drawImage(i,0,0,c.width,c.height);const dataUrl=c.toDataURL('image/jpeg',.8);ok({b64:dataUrl.split(',')[1],preview:dataUrl})};i.onerror=()=>no(Error('File bukan gambar yang valid'));i.src=r.result};r.readAsDataURL(file)})}

$('#zf').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const f=e.target,m=f.metode.value,file=f.bukti.files[0],jb=type==='uang'?0:+f.jiwaB.value,ju=type==='beras'?0:+f.jiwaU.value,nom=num(f.nominal.value),w=f.wa.value.replace(/\D/g,'');let er='';
  if(!f.nama.value.trim())er='Nama wajib diisi.';
  else if(w.length<9||w.length>15)er='Nomor WhatsApp tidak valid.';
  else if(!f.alamat.value.trim())er='Alamat wajib diisi.';
  else if(type==='mal'&&nom<1)er='Nominal wajib diisi.';
  else if(type!=='mal'&&!(Number.isInteger(jb)&&Number.isInteger(ju)&&jb>=0&&ju>=0&&jb+ju>=1&&jb+ju<=500))er='Jumlah jiwa harus bilangan bulat, total 1–500.';
  else if(type==='gabung'&&(jb<1||ju<1))er='Pembayaran gabungan: isi minimal 1 jiwa untuk beras dan 1 jiwa untuk uang.';
  else if(/Transfer|QRIS/.test(m)&&!file)er='Unggah bukti pembayaran.';
  $('#err').textContent=er;if(er)return;
  busy=true;$('#sb').disabled=true;$('#sb').textContent='Mengirim…';
  try{
    const d={reqId:rid,tipe:type,kategori:kat,nama:f.nama.value,wa:w,alamat:f.alamat.value,nominal:nom,jiwaB:jb,jiwaU:ju,metode:m,catatan:f.catatan.value,anggota:angList()};
    if(file&&/Transfer|QRIS/.test(m))d.bukti=await img(file);
    const r=await api({action:'submit',data:d});if(!r.ok)throw Error(r.error);
    if(!r||!r.trx)throw Error('Respons server tidak lengkap (kemungkinan Apps Script belum di-deploy sebagai versi baru). Cek Dashboard Admin dulu sebelum mengirim ulang agar tidak dobel.');
    showReceipt(r.trx,w,r.wa,d.reqId);
  }catch(x){$('#err').textContent=x.message}finally{busy=false;$('#sb').disabled=false;$('#sb').textContent='KIRIM'}
};


/* Kwitansi resmi (PNG) digambar di canvas */
const TERB_S=['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas'];
function terb(n){n=Math.floor(n);
  if(n<12)return TERB_S[n];
  if(n<20)return terb(n-10)+' belas';
  if(n<100)return terb(n/10|0)+' puluh '+terb(n%10);
  if(n<200)return 'seratus '+terb(n-100);
  if(n<1e3)return terb(n/100|0)+' ratus '+terb(n%100);
  if(n<2e3)return 'seribu '+terb(n-1e3);
  if(n<1e6)return terb(n/1e3|0)+' ribu '+terb(n%1e3);
  if(n<1e9)return terb(n/1e6|0)+' juta '+terb(n%1e6);
  if(n<1e12)return terb(n/1e9|0)+' miliar '+terb(n%1e9);
  return terb(n/1e12|0)+' triliun '+terb(n%1e12);
}
const terbRp=n=>{const w=n>0?terb(n).replace(/\s+/g,' ').trim():'nol';return w.charAt(0).toUpperCase()+w.slice(1)+' rupiah'};
function tglIndo(w){
  const m=String(w||'').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);if(!m)return{hari:String(w||''),pendek:String(w||'')};
  const d=new Date(+m[1],m[2]-1,+m[3]),H=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'],B=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const tg=+m[3]+' '+B[m[2]-1]+' '+m[1];
  return{hari:H[d.getDay()]+', '+tg+' pukul '+m[4]+'.'+m[5]+' WIB',pendek:tg};
}
async function bukti(t,jml){
  try{await document.fonts.ready}catch(e){}
  const W=1080,M=70,F='Georgia,"Times New Roman",serif',G='#2b4428',GOLD='#a97c14',INK='#1b2420',SUB='#5b6660';
  const isF=/Fitrah/.test(t.jenis),ok=t.status==='Berhasil';
  const uang=+t.total||0,beras=+t.beras||0,jb=+t.jiwaB||0,ju=+t.jiwaU||0;
  const untuk=isF?t.jenis:(t.jenis==='Zakat Mal'?'Zakat Mal':'ZIS – '+t.jenis);
  const tg=tglIndo(t.waktu);
  const rows=[['Telah terima dari',t.nama]];
  const ang=(t.anggota||[]).filter(Boolean);
  if(ang.length){const mx=10,sh=ang.slice(0,mx).map((n,i)=>(i+1)+'. '+n);if(ang.length>mx)sh.push('dan '+(ang.length-mx)+' nama lainnya');rows.push(['Anggota keluarga',sh])}
  rows.push(['Untuk pembayaran',untuk]);
  if(isF){const jj=[];if(jb)jj.push(jb+' jiwa dengan beras');if(ju)jj.push(ju+' jiwa dengan uang');rows.push(['Jumlah jiwa',jj.join(' dan ')])}
  if(beras>0)rows.push(['Beras diterima',fmtNum(beras)+' liter']);
  rows.push(['Metode pembayaran',t.metode],['Hari / tanggal',tg.hari]);
  const c=document.createElement('canvas'),x=c.getContext('2d');
  const LW=270,VW=W-2*M-LW-10;
  const wrap=(txt,w)=>{const out=[];let line='';String(txt??'').split(/\s+/).forEach(wd=>{const q=line?line+' '+wd:wd;if(x.measureText(q).width>w&&line){out.push(line);line=wd}else line=q});out.push(line);return out};
  x.font='600 31px '+F;
  const lay=rows.map(r=>({k:r[0],v:Array.isArray(r[1])?r[1]:wrap(r[1],VW)})),RH=42;
  const rowsH=lay.reduce((a,r)=>a+r.v.length*RH+26,0);
  const moneyH=uang>0?200:0;
  const H=300+110+rowsH+moneyH+490;
  c.width=W;c.height=H;
  x.fillStyle='#fffdf8';x.fillRect(0,0,W,H);
  // bingkai ganda
  x.strokeStyle=G;x.lineWidth=6;x.strokeRect(22,22,W-44,H-44);
  x.strokeStyle=GOLD;x.lineWidth=2;x.strokeRect(36,36,W-72,H-72);
  // kop: lambang
  const lx=M+62,ly=128;
  let g=x.createRadialGradient(lx,ly-10,10,lx,ly,64);g.addColorStop(0,'#5a7b53');g.addColorStop(1,'#2b4428');
  x.fillStyle=g;x.beginPath();x.arc(lx,ly,62,0,7);x.fill();
  x.strokeStyle='#e8c96c';x.lineWidth=4;x.beginPath();x.arc(lx,ly,57,0,7);x.stroke();
  x.fillStyle='#f3dd8a';x.textAlign='center';x.font='700 66px '+F;x.fillText('☪',lx,ly+22);
  // kop: teks
  const cx=(W+lx+62)/2;
  x.fillStyle=G;x.font='700 44px '+F;x.fillText('MASJID DARUSSALAM AL-AMIN',cx,112);
  x.fillStyle=INK;x.font='600 25px '+F;x.fillText('Unit Pengumpul Zakat, Infaq & Sedekah (ZIS)',cx,152);
  x.fillStyle=SUB;x.font='italic 22px '+F;x.fillText('Kalibaru, Cilincing, Jakarta Utara',cx,186);
  x.fillStyle=G;x.fillRect(M,218,W-2*M,6);x.fillStyle=GOLD;x.fillRect(M,230,W-2*M,2);
  // judul
  x.fillStyle=INK;x.font='700 42px '+F;
  x.letterSpacing='6px';x.fillText('KWITANSI PENERIMAAN',W/2,300);x.letterSpacing='0px';
  x.fillStyle=SUB;x.font='600 26px '+F;x.fillText('Nomor : '+t.id,W/2,344);
  // isi
  let y=410;x.textAlign='left';
  lay.forEach(r=>{
    x.fillStyle=SUB;x.font='400 28px '+F;x.fillText(r.k,M,y);x.fillText(':',M+LW-14,y);
    x.fillStyle=INK;x.font='600 31px '+F;r.v.forEach((l,j)=>x.fillText(l,M+LW+10,y+j*RH));
    y+=(r.v.length-1)*RH+12;
    x.strokeStyle='#cfc7ad';x.lineWidth=1.5;x.setLineDash([2,6]);x.beginPath();x.moveTo(M,y+10);x.lineTo(W-M,y+10);x.stroke();x.setLineDash([]);
    y+=RH-4;
  });
  // nominal
  if(uang>0){
    y+=6;x.fillStyle=SUB;x.font='400 28px '+F;x.fillText('Uang sejumlah',M,y+44);x.fillText(':',M+LW-14,y+44);
    x.fillStyle='#f1ecda';x.strokeStyle=G;x.lineWidth=3;
    const bx=M+LW+10,bw=W-M-bx,bh=84;x.fillRect(bx,y,bw,bh);x.strokeRect(bx,y,bw,bh);
    x.fillStyle=G;x.font='700 46px '+F;x.fillText(rp(uang),bx+24,y+57);
    x.fillStyle=INK;x.font='italic 27px '+F;
    const tl=wrap('Terbilang: '+terbRp(uang),W-M-bx);tl.forEach((l,j)=>x.fillText(l,bx,y+bh+38+j*34));
    y+=bh+38+tl.length*34+10;
  }
  // tanda tangan & cap
  y+=40;
  x.fillStyle=SUB;x.font='400 24px '+F;
  const nt=wrap('Kwitansi ini diterbitkan secara elektronik oleh Sistem Informasi Pembayaran ZIS Masjid Darussalam Al-Amin dan sah sebagai bukti penerimaan. Harap disimpan sebagai arsip.',400);
  nt.forEach((l,j)=>x.fillText(l,M,y+34+j*32));
  x.textAlign='center';const sx=W-M-190;
  x.fillStyle=INK;x.font='400 27px '+F;x.fillText('Jakarta Utara, '+tg.pendek,sx,y+8);
  x.fillText('Penerima,',sx,y+46);
  // cap bulat
  const px=sx,py=y+190;
  x.save();x.translate(px,py);x.rotate(-0.17);
  const col=ok?'#2f6b3a':'#a8741a';
  x.strokeStyle=col;x.fillStyle=col;x.lineWidth=5;x.beginPath();x.arc(0,0,102,0,7);x.stroke();
  x.lineWidth=2;x.beginPath();x.arc(0,0,92,0,7);x.stroke();
  x.font='700 13px '+F;x.textAlign='center';
  const arc=(txt,r,a0,a1,rev)=>{const n=txt.length;for(let i=0;i<n;i++){const a=a0+(a1-a0)*(n>1?i/(n-1):.5);x.save();x.rotate(a);x.translate(0,rev?r+6:-r);if(rev)x.rotate(Math.PI);x.fillText(txt[i],0,0);x.restore()}};
  arc('MASJID DARUSSALAM AL-AMIN',74,-1.95,1.95,false);
  x.font='700 25px '+F;x.fillText(ok?'DITERIMA':String(t.status||'').toUpperCase().slice(0,10),0,10);
  x.font='700 16px '+F;x.fillText('★ ZIS ★',0,44);
  x.restore();
  x.fillStyle=INK;x.font='700 26px '+F;x.fillText('Pengurus Masjid',sx,y+328);
  x.fillStyle=SUB;x.font='italic 22px '+F;x.fillText('Darussalam Al-Amin',sx,y+358);
  // footer
  x.textAlign='center';
  x.fillStyle=G;x.fillRect(M,H-150,W-2*M,2);
  x.fillStyle=G;x.font='italic 600 27px '+F;x.fillText('“Berbagi dalam keberkahan, meraih ridha Allah”',W/2,H-100);
  x.fillStyle=SUB;x.font='400 22px '+F;x.fillText('Jazakumullahu khairan. Semoga menjadi amal yang diterima Allah SWT.',W/2,H-62);
  return c.toDataURL('image/png');
}

function showReceipt(t,waNo,waRes,reqId){
  const wn=(n=>{n=String(n||'').replace(/\D/g,'');return n.startsWith('0')?'62'+n.slice(1):(n.startsWith('8')?'62'+n:n)})(waNo);
  const ok=t.status==='Berhasil',jb=+t.jiwaB||0,ju=+t.jiwaU||0,pr=[];
  if(jb||ju){if(jb)pr.push(`${jb} jiwa beras = ${fmtNum(t.beras)} liter`);if(ju)pr.push(`${ju} jiwa uang = ${rp(t.total)}`)}else pr.push(rp(t.total));
  const jml=pr.join(' + ');
  $('#rc').innerHTML=`<div class="stamp ${ok?'ok':'wait'}">${ok?'BUKTI PEMBAYARAN – BERHASIL':'BUKTI PEMBAYARAN – '+esc(String(t.status||'').toUpperCase())}</div><dl><dt>No. Transaksi</dt><dd>${esc(t.id)}</dd><dt>Nama</dt><dd>${esc(t.nama)}</dd>${t.anggota&&t.anggota.length?`<dt>Anggota keluarga</dt><dd>${t.anggota.map(esc).join(', ')}</dd>`:''}<dt>Jenis</dt><dd>${esc(t.jenis)}</dd><dt>Jumlah</dt><dd>${esc(jml)}</dd><dt>Metode</dt><dd>${esc(t.metode)}</dd><dt>Tanggal</dt><dd>${esc(t.waktu)}</dd><dt>Status</dt><dd>${esc(t.status)}</dd></dl><p id="wst" class="noprint" style="margin:10px 0 0;font-size:13px">${waRes&&waRes.enabled?'Foto bukti akan dikirim otomatis ke WhatsApp <b>'+esc(waNo)+'</b>…':'Tekan tombol <b>Buka Chat WhatsApp Muzakki</b> di bawah untuk mengirim bukti ke <b>'+esc(waNo)+'</b>.'}</p><p><small>Masjid Darussalam Al-Amin, Kalibaru, Cilincing, Jakarta Utara</small></p>`;
  $('#wa').textContent='Buka Chat WhatsApp Muzakki';
  $('#wa').onclick=()=>open('https://wa.me/'+wn+'?text='+encodeURIComponent(`${ok?'Bukti pembayaran':'Bukti pendaftaran'} zakat – Masjid Darussalam Al-Amin\nNo: ${t.id}\nNama: ${t.nama}\nJenis: ${t.jenis}\nJumlah: ${jml}\nStatus: ${t.status}`));
  const dl=$('#dl'),sh=$('#sh');dl.style.display='none';sh.style.display='none';
  (async()=>{
    let png='';try{png=await bukti(t,jml)}catch(e){console.warn('Gagal membuat foto bukti',e)}
    if(!png)return;
    const setW=h=>{const p=$('#wst');if(p)p.innerHTML=h};
    $('#rc').innerHTML=`<img src="${png}" alt="Foto bukti pembayaran" style="width:100%;height:auto;border-radius:12px;display:block"><p id="wst" class="noprint" style="margin:10px 0 0;font-size:13px">${waRes&&waRes.enabled?'Foto bukti akan dikirim otomatis ke WhatsApp <b>'+esc(waNo)+'</b>…':'Tekan <b>Buka Chat WhatsApp Muzakki</b> lalu lampirkan foto yang sudah disimpan.'}</p>`;
    const fname='Bukti-'+t.id+'.png',blob=await (await fetch(png)).blob(),file=new File([blob],fname,{type:'image/png'});
    dl.style.display='';dl.onclick=()=>{const a=document.createElement('a');a.href=png;a.download=fname;document.body.appendChild(a);a.click();a.remove()};
    if(navigator.canShare&&navigator.canShare({files:[file]})){sh.style.display='';sh.onclick=()=>navigator.share({files:[file],title:'Bukti pembayaran',text:'Bukti pembayaran – Masjid Darussalam Al-Amin'}).catch(()=>{})}
    if(waRes&&waRes.enabled&&reqId){
      const x=await api({action:'sendbukti',reqId,image:png.split(',')[1]});
      if(x.ok&&x.wa&&x.wa.sent)setW('✅ Foto bukti sudah dikirim ke WhatsApp <b>'+esc(waNo)+'</b>.');
      else setW('Foto bukti belum terkirim otomatis'+(x.error?' ('+esc(x.error)+')':(x.wa&&x.wa.reason?' ('+esc(x.wa.reason)+')':''))+'. Simpan foto lalu kirim lewat tombol WhatsApp.');
    }
  })();
  show('bukti');
}

/* ADMIN */
$('#lf').onsubmit=async e=>{
  e.preventDefault();
  const r=await api({action:'login',password:$('#pw').value});
  $('#pw').value='';
  if(!r.ok){$('#lerr').textContent=r.error;return}
  TK=r.token;sessionStorage.tk=TK;$('#lerr').textContent='';show('admin');
};
$('#lo').onclick=()=>{TK='';delete sessionStorage.tk;show('adminlogin')};

async function loadAdmin(){
  if(!TK)return show('adminlogin');
  const r=await api({action:'list',token:TK});
  if(!r.ok){TK='';delete sessionStorage.tk;show('adminlogin');$('#lerr').textContent=r.error;return}
  ROWS=r.rows;CFG=Object.assign({},DEF_CFG,r.config);
  if(!CFG.literJiwa)CFG.literJiwa=3.5;
  rend();cfgForm();
}

const filt=()=>{
  const q=$('#fq').value.toLowerCase(),k=$('#fk').value,s=$('#fs').value;
  return ROWS.filter(r=>(!q||String(r[2]).toLowerCase().includes(q)||String(r[0]).toLowerCase().includes(q)||String(r[19]||'').toLowerCase().includes(q))&&(!k||r[5]===k)&&(!s||r[14]===s));
};

function rend(){
  const R=ringkas(ROWS),st=s=>ROWS.filter(r=>r[14]===s).length;
  $('#stats').innerHTML=[
    ['Total transaksi',ROWS.length],
    ['Total ZIS (Infaq, Zakat Mal, dll)',rp(R.mal)],
    ...KAT.map(k=>[k,rp(sumi(ROWS.filter(r=>r[6]==='Mal'&&r[14]==='Berhasil'&&r[5]===k),11)),'']),
    ['Fitrah Uang / Tunai',rp(R.uang)],
    ['Beras diterima (fisik)',fmtNum(R.beras)+' liter'],
    ['Beras kewajiban dari fitrah uang',fmtNum(R.ekuiv)+' liter'],
    ['Jumlah muzakki',new Set(ROWS.map(r=>r[3])).size],
    ['Berhasil',st('Berhasil')],
    ['Ditolak',st('Ditolak')]
  ].map(c=>`<div class="${c[2]||''}"><small>${c[0]}</small><b>${esc(c[1])}</b></div>`).join('');

  const listData=filt();
  if($('#tblCount')) $('#tblCount').textContent=`Menampilkan ${listData.length} dari ${ROWS.length} transaksi`;
  const rowHtml=(r,idx,fitrah=false)=>{
    const jmlStr=jml(r),jiwaStr=jiwaTxt(r);
    const buktiHtml=(/^https?:/.test(r[13])||/^data:image/.test(r[13]))?`<a href="${esc(r[13])}" target="_blank" rel="noopener">Lihat</a>`:'-';
    return `<tr>
      <td>${idx+1}</td><td>${esc(r[0])}</td><td>${esc(r[1])}</td>
      <td><b>${esc(r[2])}</b><br><small style="color:#667">${esc(r[4]||'')}</small>${agHtml(String(r[19]||'').split(/\s*;\s*/).filter(Boolean))}</td>
      <td>${esc(r[3])}</td>
      ${fitrah?`<td>${esc(jiwaStr)}</td><td><b>${esc(jmlStr)}</b></td>`:`<td>${esc(r[5])}</td><td><b>${esc(jmlStr)}</b></td>`}
      <td>${esc(r[12])}</td><td>${buktiHtml}</td>
      <td><select data-id="${esc(r[0])}">${[...new Set(['Berhasil','Ditolak',r[14]].filter(Boolean))].map(s=>`<option${s===r[14]?' selected':''}>${s}</option>`).join('')}</select></td>
      <td><button class="btn danger small" data-delete="${esc(r[0])}" type="button">Hapus</button></td>
    </tr>`;
  };
  const malRows=listData.filter(r=>r[6]==='Mal');
  const fitrahRows=listData.filter(r=>r[6]==='Fitrah');
  $('#tbMal').innerHTML=malRows.map((r,i)=>rowHtml(r,i,false)).join('')||'<tr><td colspan="11" style="text-align:center;padding:18px;color:#667">Belum ada pembayaran ZIS.</td></tr>';
  $('#tbFitrah').innerHTML=fitrahRows.map((r,i)=>rowHtml(r,i,true)).join('')||'<tr><td colspan="11" style="text-align:center;padding:18px;color:#667">Belum ada pembayaran zakat fitrah.</td></tr>';
}

['#fq','#fk','#fs'].forEach(s=>$(s).addEventListener('input',rend));
$('#admin').addEventListener('click',async e=>{
  const b=e.target.closest('[data-delete]');if(!b)return;
  const id=b.dataset.delete;
  if(!confirm('Hapus transaksi '+id+' secara permanen dari database bersama? Tindakan ini tidak dapat dibatalkan.'))return;
  b.disabled=true;
  const r=await api({action:'delete',token:TK,id});
  if(!r.ok){alert(r.error||'Transaksi gagal dihapus.');b.disabled=false;return}
  ROWS=ROWS.filter(x=>String(x[0])!==String(id));rend();
});

$('#admin').addEventListener('change',async e=>{
  const s=e.target;if(s.tagName!=='SELECT')return;
  const r=await api({action:'status',token:TK,id:s.dataset.id,status:s.value});
  if(!r.ok){alert(r.error);return loadAdmin()}
  ROWS.find(x=>x[0]===s.dataset.id)[14]=s.value;rend();
});

// Export CSV
$('#csv').onclick=()=>{
  const q=v=>'"'+String(v).replace(/"/g,'""')+'"';
  const t='\ufeff'+[HD,...filt().map((r,i)=>norm(r,i))].map(r=>r.map(q).join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([t],{type:'text/csv;charset=utf-8;'}));
  a.download='laporan-zakat-darussalam-alamin-'+new Date().toISOString().slice(0,10)+'.csv';
  a.click();
};

// Export Excel (.xlsx) menggunakan SheetJS
$('#xlsx').onclick=()=>{
  const data=filt();
  if(!data.length) return alert('Tidak ada data untuk diexport ke Excel.');
  if(typeof XLSX==='undefined') return $('#csv').click();
  const sheetRows=[
    ['LAPORAN PENERIMAAN ZAKAT MASJID DARUSSALAM AL-AMIN'],
    ['Kalibaru, Cilincing, Jakarta Utara · Dicetak: '+new Date().toLocaleString('id-ID')],
    [],
    HD
  ];
  data.forEach((r,i)=>sheetRows.push(norm(r,i)));
  const ws=XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols']=[{wch:5},{wch:18},{wch:20},{wch:24},{wch:16},{wch:28},{wch:22},{wch:12},{wch:12},{wch:12},{wch:18},{wch:18},{wch:20},{wch:20},{wch:24}];
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'Laporan Zakat');
  XLSX.writeFile(wb,'Laporan-Zakat-Darussalam-Al-Amin-'+new Date().toISOString().slice(0,10)+'.xlsx');
};

// Export PDF (Membuka jendela cetak / Save as PDF yang bersih & resmi)
$('#pdf').onclick=()=>{
  const data=filt();
  if(!data.length) return alert('Tidak ada data untuk diexport ke PDF.');
  const R=ringkas(data);

  const w=window.open('','_blank');
  w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Laporan Zakat - Masjid Darussalam Al-Amin</title>
  <style>
    body{font-family:Arial,sans-serif;color:#1e2a26;padding:24px;font-size:12px}
    .kop{text-align:center;border-bottom:3px double #435a3d;padding-bottom:12px;margin-bottom:16px}
    .kop h2{margin:0;color:#435a3d;font-size:18px;text-transform:uppercase}
    .kop p{margin:4px 0 0;color:#555;font-size:12px}
    .ringkasan{display:flex;gap:12px;margin-bottom:16px}
    .box{flex:1;border:1px solid #cfd8d3;border-radius:6px;padding:8px 10px;background:#faf8f2}
    .box small{display:block;color:#666;font-size:11px}
    .box b{font-size:14px;color:#435a3d}
    table{width:100%;border-collapse:collapse;margin-top:8px}
    th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;font-size:11px}
    th{background:#435a3d;color:#fff}
    tr:nth-child(even){background:#f9f9f9}
    .ttd{margin-top:28px;display:flex;justify-content:flex-end}
    .ttd div{text-align:center;width:220px}
    @media print{@page{size:landscape;margin:12mm}}
  </style></head><body>
  <div class="kop">
    <h2>Unit Pengumpul Zakat (UPZ) Masjid Darussalam Al-Amin</h2>
    <p>Kalibaru, Cilincing, Jakarta Utara · Laporan Penerimaan Zakat (${esc(CFG.tahun||'1448 H')})</p>
  </div>
  <div class="ringkasan">
    <div class="box"><small>Total Data Ditampilkan</small><b>${data.length} Transaksi</b></div>
    <div class="box"><small>Total ZIS</small><b>${rp(R.mal)}</b></div>
    <div class="box"><small>Fitrah Uang / Tunai</small><b>${rp(R.uang)}</b></div>
    <div class="box"><small>Beras Diterima</small><b>${fmtNum(R.beras)} Liter</b></div>
  </div>
  <table>
    <thead><tr><th>No</th><th>ID Transaksi</th><th>Tanggal</th><th>Nama Muzakki</th><th>No. WA</th><th>Jenis Zakat</th><th>Jiwa</th><th>Nominal / Beras</th><th>Metode</th><th>Status</th></tr></thead>
    <tbody>
      ${data.map((r,i)=>`<tr>
        <td>${i+1}</td>
        <td>${esc(r[0])}</td>
        <td>${esc(r[1])}</td>
        <td>${esc(r[2])}</td>
        <td>${esc(r[3])}</td>
        <td>${esc(r[5])}</td>
        <td>${esc(jiwaTxt(r))}</td>
        <td>${esc(jml(r))}</td>
        <td>${esc(r[12])}</td>
        <td>${esc(r[14])}</td>
      </tr>`).join('')}
    </tbody>
  </table>
  <div class="ttd"><div><p>Jakarta Utara, ${new Date().toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})}<br>Ketua Panitia / UPZ Masjid</p><br><br><p><b>( _______________________ )</b></p></div></div>
  <script>window.onload=function(){window.print();}<\/script>
  </body></html>`);
  w.document.close();
};

const CF=[['tahun','Tahun zakat (mis. 1448 H)'],['perJiwa','Nominal fitrah per jiwa (Rp)'],['literJiwa','Takaran beras per jiwa (Liter)'],['bank','Nama bank'],['norek','Nomor rekening'],['an','Atas nama'],['lokasi','Lokasi sekretariat/panitia']];
function cfgForm(){
  $('#cf').innerHTML=CF.map(([k,l])=>`<label>${l}<input name="${k}" value="${esc(CFG[k])}"></label>`).join('')+
  `<label>Foto QRIS (JPG, PNG, atau WEBP)<input name="qrisFile" type="file" accept="image/*"><small>Pilih foto QRIS langsung dari galeri/perangkat.</small></label>
  <div class="qris-setting-preview">${CFG.qris?`<img src="${esc(CFG.qris)}" alt="Pratinjau QRIS saat ini">`:'<span>Belum ada foto QRIS</span>'}</div>
  <button class="btn">Simpan Pengaturan</button>`;
  const inp=$('#cf [name="qrisFile"]');
  inp.addEventListener('change',()=>{const f=inp.files[0];if(!f)return;if(!f.type.startsWith('image/')){alert('Pilih file gambar.');inp.value='';return;}const rd=new FileReader();rd.onload=()=>{$('.qris-setting-preview').innerHTML=`<img src="${rd.result}" alt="Pratinjau foto QRIS">`;};rd.readAsDataURL(f);});
}
$('#cf').onsubmit=async e=>{
  e.preventDefault();const c={};CF.forEach(([k])=>c[k]=e.target[k].value);
  const file=e.target.qrisFile.files[0];
  if(file){try{const packed=await img(file);c.qrisData=packed.b64;c.qrisMime='image/jpeg';}catch(err){return alert(err.message);}}
  const r=await api({action:'config',token:TK,config:c});
  if(r.ok){CFG=Object.assign({},DEF_CFG,r.config);cfgForm();calc();alert('Pengaturan tersimpan.')}else alert(r.error);
};

/* Ikon footer: isi alamat tautan di sini (kosongkan jika belum ada) */
const SOS={yt:'',wa:'https://wa.me/62895637310335?text='+encodeURIComponent("Assalamu'alaikum, saya ingin bertanya tentang pembayaran zakat di Masjid Darussalam Al-Amin."),map:'https://www.google.com/maps/search/?api=1&query=Masjid+Darussalam+Al-Amin+Kalibaru+Cilincing+Jakarta+Utara'};
$$('[data-s]').forEach(a=>{const u=SOS[a.dataset.s];if(u){a.href=u;a.target='_blank';a.rel='noopener'}else a.style.display='none'});
