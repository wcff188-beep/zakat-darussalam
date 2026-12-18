/** Backend Zakat Masjid Darussalam Al-Amin (ZIS 11 kolom: Infaq, Zakat Mal, Dana Yatim, Pembangunan, Dhuafa & Zakat Fitrah 17 kolom, mendukung pembayaran ganda beras + uang). Password default: 1432 */
const H_MAL=['ID Transaksi','Tanggal dan Waktu','Nama Muzakki','Nomor WhatsApp','Alamat','Jenis ZIS','Total Nominal (Rp)','Metode Pembayaran','Link Bukti Pembayaran','Status Pembayaran','Catatan','Anggota Keluarga'];
const H_FIT=['ID Transaksi','Tanggal dan Waktu','Nama Muzakki','Nomor WhatsApp','Alamat','Metode Zakat Fitrah','Jumlah Jiwa','Jiwa Bayar Beras','Jiwa Bayar Uang','Jumlah Beras Diterima (Liter)','Beras Kewajiban dari Uang (Liter)','Nominal per Jiwa (Rp)','Total Nominal Uang (Rp)','Metode Pembayaran','Link Bukti Pembayaran','Status Pembayaran','Catatan','Anggota Keluarga'];

const DEF={tahun:'1448 H',perJiwa:45000,literJiwa:3.5,bank:'',norek:'',an:'',qris:'',lokasi:'Sekretariat Masjid Darussalam Al-Amin, Kalibaru, Cilincing, Jakarta Utara'};
const KAT=['Infaq','Zakat Mal','Dana Yatim','Pembangunan','Dhuafa'],SH_ZIS='ZIS';
const STATUS=['Menunggu Verifikasi','Berhasil','Ditolak'],JN={mal:'ZIS',beras:'Zakat Fitrah (Beras)',uang:'Zakat Fitrah (Uang)',gabung:'Zakat Fitrah (Beras & Uang)'};
const P=()=>PropertiesService.getScriptProperties(),C=()=>CacheService.getScriptCache();
const cfg=()=>{const c=Object.assign({},DEF,JSON.parse(P().getProperty('CFG')||'{}'));if(!c.literJiwa&&c.kgJiwa)c.literJiwa=c.kgJiwa;if(c.qris&&c.qris.includes('uc?export=view&id='))c.qris=c.qris.replace('https://drive.google.com/uc?export=view&id=','https://drive.google.com/thumbnail?id=').split('&')[0]+'&sz=w1000';if(c.qris&&c.qris.includes('thumbnail?id=')&&!c.qris.includes('sz='))c.qris+='&sz=w1000';return c};
const out=o=>ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const clean=(s,n)=>{s=String(s==null?'':s).replace(/[\u0000-\u001f]+/g,' ').trim().slice(0,n);return /^[=+\-@]/.test(s)?"'"+s:s};
const fail=m=>{throw new Error(m)};


/** Normalisasi nomor WA ke format 62xxxxxxxxxx */
function waNum_(n){n=String(n||'').replace(/\D/g,'');if(n.startsWith('0'))n='62'+n.slice(1);else if(n.startsWith('8'))n='62'+n;return n}

/**
 * Kirim bukti transaksi otomatis ke WhatsApp muzakki lewat Fonnte (https://fonnte.com).
 * Token disimpan di Project Settings > Script properties dengan nama FONNTE_TOKEN (tidak terlihat publik).
 * Jika token belum diisi atau pengiriman gagal, transaksi tetap tersimpan normal.
 */
function kirimWA_(wa,trx,imgUrl){
  const token=P().getProperty('FONNTE_TOKEN');
  if(!token)return{sent:false,reason:'token'};
  try{
    const rp=n=>'Rp '+Number(n||0).toString().replace(/\B(?=(\d{3})+(?!\d))/g,'.');
    const jml=[];
    if(trx.jiwaB)jml.push(trx.jiwaB+' jiwa beras = '+trx.beras+' liter');
    if(trx.jiwaU||!(trx.jiwaB||trx.jiwaU))jml.push((trx.jiwaU?trx.jiwaU+' jiwa uang = ':'')+rp(trx.total));
    const msg='Assalamu\'alaikum Wr. Wb.\n\nTerima kasih, '+trx.nama+'. Pembayaran Anda telah kami terima dan dicatat oleh pengurus *Masjid Darussalam Al-Amin*.\n\n*KWITANSI PENERIMAAN*\nNo. Transaksi : '+trx.id+'\nJenis : '+trx.jenis+(trx.anggota&&trx.anggota.length?'\nAnggota keluarga :\n'+trx.anggota.map((n,i)=>(i+1)+'. '+n).join('\n'):'')+'\nJumlah : '+jml.join(' + ')+'\nMetode : '+trx.metode+'\nTanggal : '+trx.waktu+'\nStatus : '+trx.status+'\n\nJazakumullahu khairan. Semoga menjadi amal yang diterima Allah SWT.\n\nHormat kami,\nPengurus Masjid Darussalam Al-Amin\nKalibaru, Cilincing, Jakarta Utara';
    const r=UrlFetchApp.fetch('https://api.fonnte.com/send',{method:'post',headers:{Authorization:token},payload:Object.assign({target:waNum_(wa),message:msg,countryCode:'62'},imgUrl?{url:imgUrl}:{}),muteHttpExceptions:true});
    let j={};try{j=JSON.parse(r.getContentText())}catch(e){}
    return{sent:r.getResponseCode()===200&&j.status!==false,reason:j.reason||''};
  }catch(e){return{sent:false,reason:String(e.message||e)}}
}

/** Terima foto bukti (PNG) dari website, simpan ke Drive, lalu kirim ke WhatsApp muzakki. Hanya sekali per transaksi. */
function sendBukti(b){
  const id=String(b.reqId||'');if(!/^[\w-]{8,64}$/.test(id))fail('Permintaan tidak valid');
  const prev=C().get('r_'+id),wa=C().get('w_'+id);if(!prev||!wa)fail('Transaksi tidak ditemukan atau sudah kedaluwarsa');
  if(C().get('s_'+id))fail('Bukti sudah dikirim');
  C().put('s_'+id,'1',21600);
  const trx=JSON.parse(prev).trx;let url='';
  try{
    const by=Utilities.base64Decode(String(b.image||''));
    if(by.length>2.5e6||by[0]!==-119||by[1]!==80)throw new Error('Foto tidak valid');
    const f=folder().createFile(Utilities.newBlob(by,'image/png',trx.id+'-bukti.png'));
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);
    url='https://drive.google.com/thumbnail?id='+f.getId()+'&sz=w1200';
  }catch(e){url=''}
  const r=kirimWA_(wa,trx,url||undefined);
  if(!r.sent)C().remove('s_'+id);
  return{ok:true,wa:r,foto:!!url};
}

function initSheets(){sheet(SH_ZIS);sheet('Zakat Fitrah');importLegacyReport_();reportSheet();syncReport();folder()}

// Tab laporan gabungan: formatnya disamakan dengan file Laporan-Zakat yang diberikan.
const H_REP=['No','ID Transaksi','Tanggal & Waktu','Nama Muzakki','No. WhatsApp','Alamat','Jenis Zakat','Jumlah Jiwa','Jiwa Bayar Beras','Jiwa Bayar Uang','Jumlah Beras Diterima (Liter)','Total Nominal (Rp)','Metode Pembayaran','Status Pembayaran','Catatan','Anggota Keluarga'];
function reportSheet(){
  const ss=SpreadsheetApp.getActive();
  let s=ss.getSheetByName('Laporan Zakat');
  if(!s)s=ss.insertSheet('Laporan Zakat');
  return s;
}
function syncReport(){
  const s=reportSheet(),rows=list();
  const pad=a=>a.concat(Array(H_REP.length-a.length).fill(''));
  const outRows=[
    pad(['LAPORAN PENERIMAAN ZAKAT MASJID DARUSSALAM AL-AMIN']),
    pad(['Kalibaru, Cilincing, Jakarta Utara · Diperbarui: '+Utilities.formatDate(new Date(),'Asia/Jakarta','dd/MM/yyyy HH:mm:ss')]),
    pad([]),
    H_REP
  ];
  rows.forEach((r,i)=>outRows.push([
    i+1,r[0],r[1],r[2],r[3],r[4],r[5],
    r[8]!==''?Number(r[8]):0,
    gjbRep_(r),gjuRep_(r),
    r[9]!==''?Number(r[9]):0,
    r[11]!==''?Number(r[11]):0,
    r[12],r[14],r[15]||'',r[19]||''
  ]));
  s.getRange(1,1,s.getMaxRows(),s.getMaxColumns()).breakApart();
  s.clearContents();
  s.getRange(1,1,outRows.length,H_REP.length).setValues(outRows);
  s.getRange(1,1,1,H_REP.length).merge().setFontSize(14).setFontWeight('bold').setFontColor('#ffffff').setBackground('#3c6939').setHorizontalAlignment('center');
  s.getRange(2,1,1,H_REP.length).merge().setFontColor('#52634d').setFontStyle('italic');
  s.getRange(4,1,1,H_REP.length).setFontWeight('bold').setFontColor('#ffffff').setBackground('#3c6939').setWrap(true);
  s.setFrozenRows(4);
  s.getRange(5,1,Math.max(rows.length,1),1).setHorizontalAlignment('center');
  s.getRange(5,11,Math.max(rows.length,1),1).setNumberFormat('0.00');
  s.getRange(5,12,Math.max(rows.length,1),1).setNumberFormat('"Rp" #,##0');
  s.autoResizeColumns(1,H_REP.length);
  [5,18,21,24,17,28,25,12,14,14,20,20,22,22,28,40].forEach((w,i)=>s.setColumnWidth(i+1,w*7));
}
/**
 * Impor satu kali data lama dari tab Laporan Zakat (baris 5 dst) ke tab sumber.
 * ID transaksi dipakai untuk mencegah duplikasi saat initSheets dijalankan ulang.
 */
function importLegacyReport_(){
  const ss=SpreadsheetApp.getActive(),rep=ss.getSheetByName('Laporan Zakat');
  if(!rep||rep.getLastRow()<5)return;
  const vals=rep.getRange(5,1,rep.getLastRow()-4,15).getValues();
  const sm=sheet(SH_ZIS),sf=sheet('Zakat Fitrah');
  const ids=new Set();
  [sm,sf].forEach(sh=>{
    if(sh.getLastRow()>1)sh.getRange(2,1,sh.getLastRow()-1,1).getValues().flat().forEach(v=>ids.add(String(v)));
  });
  const malRows=[],fitRows=[],lit=+cfg().literJiwa||3.5;
  vals.forEach(x=>{
    const id=String(x[1]||'').trim();
    if(!id||ids.has(id))return;
    const tanggal=x[2]||'',nama=String(x[3]||''),wa=String(x[4]||''),alamat=String(x[5]||'');
    const jenis=String(x[6]||''),jiwa=+x[7]||0,jb=+x[8]||0,ju=+x[9]||0;
    const beras=+x[10]||0,nominal=+x[11]||0,metode=String(x[12]||'Langsung ke Panitia');
    const status=STATUS.includes(String(x[13]))?String(x[13]):'Berhasil',cat=String(x[14]||'');
    if(/mal|infaq|yatim|pembangunan|dhuafa/i.test(jenis)){
      malRows.push([id,tanggal,nama,wa,alamat,KAT.includes(jenis)?jenis:'Zakat Mal',nominal,metode,'',status,cat,'']);
    }else{
      const fitType=jb&&ju?'Beras & Uang':(jb?'Beras':'Uang');
      const per=ju?Math.round(nominal/ju):0;
      fitRows.push([id,tanggal,nama,wa,alamat,fitType,jiwa||jb+ju,jb,ju,beras,ju*lit,per,nominal,metode,'',status,cat,'']);
    }
    ids.add(id);
  });
  if(malRows.length)sm.getRange(sm.getLastRow()+1,1,malRows.length,H_MAL.length).setValues(malRows);
  if(fitRows.length)sf.getRange(sf.getLastRow()+1,1,fitRows.length,H_FIT.length).setValues(fitRows);
}
function gjbRep_(r){return r[16]!==undefined&&r[16]!==''?Number(r[16])||0:0}
function gjuRep_(r){return r[17]!==undefined&&r[17]!==''?Number(r[17])||0:0}


function sheet(n){
  const ss=SpreadsheetApp.getActive();
  let s=ss.getSheetByName(n);
  // Migrasi otomatis: tab lama 'Zakat Mal' diganti namanya menjadi 'ZIS' (data tetap utuh)
  if(!s&&n===SH_ZIS){const old=ss.getSheetByName('Zakat Mal');if(old){old.setName(SH_ZIS);s=old;s.getRange(1,6).setValue('Jenis ZIS')}}
  if(s&&n==='Zakat Fitrah')migrateFitrah(s);
  const hdr=n===SH_ZIS?H_MAL:H_FIT;
  if(!s){
    s=ss.insertSheet(n);
    s.appendRow(hdr);
    s.setFrozenRows(1);
    s.getRange(1,1,1,hdr.length).setFontWeight('bold').setBackground('#3c6939').setFontColor('#ffffff');
    s.getRange('A:F').setNumberFormat('@');
  }else if(s.getLastRow()>=1&&String(s.getRange(1,hdr.length).getValue())===''){
    s.getRange(1,hdr.length).setValue(hdr[hdr.length-1]).setFontWeight('bold').setBackground('#3c6939').setFontColor('#ffffff');
  }
  return s;
}

/** Migrasi otomatis sheet Zakat Fitrah lama (14 kolom) ke format baru (17 kolom). */
function migrateFitrah(s){
  if(s.getLastColumn()!==14)return;
  const lr=s.getLastRow(),old=lr>1?s.getRange(2,1,lr-1,14).getValues():[],L=+cfg().literJiwa||3.5;
  const rows=old.map(x=>{
    const isB=String(x[5]).toLowerCase()==='beras',j=+x[6]||0;
    return [x[0],x[1],x[2],x[3],x[4],x[5],x[6],isB?j:0,isB?0:j,x[7],isB?0:Math.round(j*L*100)/100,x[8],x[9],x[10],x[11],x[12],x[13],''];
  });
  s.clear();
  s.getRange('A:F').setNumberFormat('@');
  s.getRange(1,1,1,H_FIT.length).setValues([H_FIT]).setFontWeight('bold').setBackground('#3c6939').setFontColor('#ffffff');
  s.setFrozenRows(1);
  if(rows.length)s.getRange(2,1,rows.length,H_FIT.length).setValues(rows);
}

function folder(){const id=P().getProperty('FOLDER');if(id){try{return DriveApp.getFolderById(id)}catch(e){}}const f=DriveApp.createFolder('Bukti Zakat Darussalam Al-Amin (PRIVAT)');P().setProperty('FOLDER',f.getId());return f}

function doGet(e){
  const a=e&&e.parameter&&e.parameter.action;
  if(a==='stats')return out(stats());
  if(a==='laporan')return out(laporan());
  return out({ok:true,config:cfg()});
}

/** Laporan publik: hanya data terverifikasi, tanpa nomor WA / alamat / bukti. */
function laporan(){
  const r=list().filter(x=>x[14]==='Berhasil');
  return{
    ok:true,
    mal:r.filter(x=>x[6]==='Mal').map(x=>({nama:String(x[2]),kategori:String(x[5]||'Zakat Mal'),nominal:+x[11]||0,anggota:angArr_(x[19])})),
    fitrah:r.filter(x=>x[6]==='Fitrah').map(x=>({nama:String(x[2]),jiwa:+x[8]||0,beras:+x[9]||0,tunai:+x[11]||0,anggota:angArr_(x[19])}))
  };
}

function angArr_(v){return String(v||'').split(/\s*;\s*/).filter(Boolean)}

function stats(){
  const r=list().filter(x=>x[14]==='Berhasil');
  const s=(f,i)=>f.reduce((t,x)=>t+(+x[i]||0),0);
  return{
    ok:true,
    trx:r.length,
    muzakki:new Set(r.map(x=>x[3])).size,
    mal:s(r.filter(x=>x[6]==='Mal'),11),
    uang:s(r.filter(x=>x[6]==='Fitrah'),11),
    beras:Math.round(s(r,9)*100)/100
  };
}

function doPost(e){try{const b=JSON.parse(e.postData.contents);
 if(b.action==='submit')return out(submit(b.data));
 if(b.action==='login')return out(login(b.password));
 if(b.action==='sendbukti')return out(sendBukti(b));
 if(!b.token||!C().get('t_'+b.token))fail('Sesi berakhir, silakan login ulang.');
 if(b.action==='list')return out({ok:true,rows:list(),config:cfg()});
 if(b.action==='status')return out(setStatus(b));
 if(b.action==='delete')return out(deleteTransaction(b));
 if(b.action==='config')return out(saveCfg(b.config));
 fail('Aksi tidak dikenal')}catch(x){return out({ok:false,error:String(x.message||x)})}}

function login(pw){const c=C(),n=+c.get('fail')||0,real=P().getProperty('ADMIN_PASSWORD')||'1432';
 if(n>=5)fail('Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
 if(!real||String(pw||'')!==real){c.put('fail',n+1,600);fail('Password salah')}
 c.remove('fail');const t=Utilities.getUuid()+Utilities.getUuid();c.put('t_'+t,'1',21600);return{ok:true,token:t}}

function submit(d){
 if(!d||!/^[\w-]{8,64}$/.test(d.reqId||''))fail('Permintaan tidak valid');
 const L=LockService.getScriptLock();L.waitLock(25000);
 try{
  const prev=C().get('r_'+d.reqId);if(prev)return JSON.parse(prev);
  const t=d.tipe,K=cfg();if(!JN[t])fail('Jenis tidak valid');const kat=t==='mal'?(KAT.includes(d.kategori)?d.kategori:fail('Kategori ZIS tidak valid')):'';
  const nama=clean(d.nama,80),wa=String(d.wa||'').replace(/\D/g,''),al=clean(d.alamat,250),cat=clean(d.catatan,200);
  if(!nama||!al)fail('Nama dan alamat wajib diisi');if(wa.length<9||wa.length>15)fail('Nomor WhatsApp tidak valid');
  const ang=(Array.isArray(d.anggota)?d.anggota:[]).slice(0,30).map(n=>clean(String(n==null?'':n).replace(/;/g,','),80)).filter(Boolean),angStr=ang.join('; ');
  let jiwa='',jb=0,ju=0,beras='',eq='',per='',tot='';
  if(t==='mal'){
    tot=Math.floor(+d.nominal);if(!(tot>=1&&tot<=1e12))fail('Nominal tidak valid');
  }else{
    jb=t==='uang'?0:Math.floor(+d.jiwaB)||0;ju=t==='beras'?0:Math.floor(+d.jiwaU)||0;
    if(jb<0||ju<0||jb+ju<1||jb+ju>500)fail('Jumlah jiwa harus 1–500');
    if(t==='gabung'&&(!jb||!ju))fail('Pembayaran gabungan memerlukan jiwa beras dan jiwa uang');
    jiwa=jb+ju;const lit=+K.literJiwa||3.5;
    beras=jb?Math.round(jb*lit*100)/100:0;       // beras fisik yang diterima masjid
    eq=ju?Math.round(ju*lit*100)/100:0;          // beras kewajiban dari fitrah uang (mengurangi persediaan)
    if(ju){per=+K.perJiwa;if(!(per>0))fail('Nominal per jiwa belum diatur admin');tot=ju*per}else{per=0;tot=0}
  }
  const met=(t==='mal'||ju>0)?d.metode:'Langsung ke Panitia';
  if(!['Transfer Bank','QRIS','Langsung ke Panitia'].includes(met))fail('Metode pembayaran tidak valid');
  const now=new Date(),cnt=(+P().getProperty('CNT')||0)+1,id='ZKT-'+Utilities.formatDate(now,'Asia/Jakarta','yyMMdd')+'-'+Utilities.formatString('%04d',cnt);
  let link='';
  if(met!=='Langsung ke Panitia'){
    const b=d.bukti;if(!b||!b.b64)fail('Bukti pembayaran wajib diunggah');
    const by=Utilities.base64Decode(b.b64);if(by.length>3e6||by[0]!==-1||by[1]!==-40)fail('Bukti harus berupa gambar (maks 3 MB)');
    link=folder().createFile(Utilities.newBlob(by,'image/jpeg',id+'.jpg')).getUrl();
  }
  const waktu=Utilities.formatDate(now,'Asia/Jakarta','yyyy-MM-dd HH:mm:ss');
  if(t==='mal'){
    // Simpan ke tab ZIS (11 kolom)
    sheet(SH_ZIS).appendRow([id,waktu,nama,wa,al,kat,tot,met,link,STATUS[1],cat,angStr]);
  }else{
    const metFit=t==='gabung'?'Beras & Uang':(t==='beras'?'Beras':'Uang');
    sheet('Zakat Fitrah').appendRow([id,waktu,nama,wa,al,metFit,jiwa,jb,ju,beras,eq,per,tot,met,link,STATUS[1],cat,angStr]);
  }
  P().setProperty('CNT',String(cnt));
  syncReport();
  const res={ok:true,trx:{id:id,waktu:waktu,nama:nama,jenis:t==='mal'?kat:JN[t],jiwa:jiwa,jiwaB:jb,jiwaU:ju,beras:beras,total:tot,metode:met,status:STATUS[1],anggota:ang}};
  res.wa={enabled:!!P().getProperty('FONNTE_TOKEN')};
  C().put('w_'+d.reqId,wa,21600);
  C().put('r_'+d.reqId,JSON.stringify(res),21600);return res
 }finally{L.releaseLock()}}

function list(){
  let r=[];
  // Baca Zakat Mal (11 kolom) dan normalkan ke format dashboard admin (16 kolom internal)
  const sm=sheet(SH_ZIS),lm=sm.getLastRow();
  if(lm>1){
    sm.getRange(2,1,lm-1,H_MAL.length).getValues().forEach(x=>{
      r.push([x[0],x[1],x[2],x[3],x[4],String(x[5]||'Zakat Mal'),'Mal','-','','','',x[6],x[7],x[8],x[9],x[10],'','','',x[11]||'']);
    });
  }
  // Baca Zakat Fitrah (17 kolom) dan normalkan ke format dashboard (19 kolom internal)
  const sf=sheet('Zakat Fitrah'),lf=sf.getLastRow();
  if(lf>1){
    sf.getRange(2,1,lf-1,H_FIT.length).getValues().forEach(x=>{
      const jb=+x[7]||0,ju=+x[8]||0;
      const jns=jb&&ju?JN.gabung:(jb?JN.beras:JN.uang);
      r.push([x[0],x[1],x[2],x[3],x[4],jns,'Fitrah',x[5],x[6],x[9],x[11],x[12],x[13],x[14],x[15],x[16],x[7],x[8],x[10],x[17]||'']);
    });
  }
  return r.sort((a,b)=>String(b[1]).localeCompare(String(a[1])));
}

function setStatus(b){
  if(!STATUS.includes(b.status))fail('Status tidak valid');
  const L=LockService.getScriptLock();L.waitLock(20000);
  try{
    // Cek di ZIS (kolom status = 10 / J)
    const sm=sheet(SH_ZIS),fm=sm.getRange('A:A').createTextFinder(String(b.id)).matchEntireCell(true).findNext();
    if(fm&&fm.getRow()>1){sm.getRange(fm.getRow(),10).setValue(b.status);syncReport();return{ok:true}}
    // Cek di Zakat Fitrah (kolom status = 16 / P)
    const sf=sheet('Zakat Fitrah'),ff=sf.getRange('A:A').createTextFinder(String(b.id)).matchEntireCell(true).findNext();
    if(ff&&ff.getRow()>1){sf.getRange(ff.getRow(),16).setValue(b.status);syncReport();return{ok:true}}
    fail('Transaksi tidak ditemukan');
  }finally{L.releaseLock()}
}

function saveCfg(c){c=c||{};const cur=cfg();const o={};['tahun','bank','norek','an','lokasi'].forEach(k=>o[k]=clean(c[k],200));
 const rawQris=String(c.qris||cur.qris||'').trim();
 o.qris=rawQris.startsWith('data:image/')?rawQris:clean(rawQris,500);
 if(c.qrisData){
   const b64=String(c.qrisData).replace(/^data:[^;]+;base64,/,'');
   const bytes=Utilities.base64Decode(b64);
   const mime=String(c.qrisMime||'image/jpeg');
   if(!/^image\/(jpeg|png|webp)$/.test(mime))fail('Format foto QRIS tidak didukung');
   const ext=mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg';
   const blob=Utilities.newBlob(bytes,mime,'qris-masjid-darussalam-'+Date.now()+'.'+ext);
   let file;
   try{file=folder().createFile(blob);}catch(err){file=DriveApp.createFile(blob);}
   try{file.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);}catch(err){}
   o.qris='https://drive.google.com/thumbnail?id='+file.getId()+'&sz=w1000';
 }
 o.perJiwa=Math.max(0,Math.floor(+c.perJiwa)||0);o.literJiwa=Math.max(0,Math.round((+c.literJiwa||3.5)*100)/100);
 P().setProperty('CFG',JSON.stringify(o));return{ok:true,config:cfg()}}


/** Hapus transaksi berdasarkan ID. Hanya dapat dipanggil dengan sesi admin aktif. */
function deleteTransaction(b){
 const id=String(b.id||'').trim();if(!id)fail('ID transaksi tidak valid');
 const L=LockService.getScriptLock();L.waitLock(20000);
 try{
  const targets=[[SH_ZIS,1],['Zakat Fitrah',1]];
  for(const [name,col] of targets){
   const sh=sheet(name),last=sh.getLastRow();if(last<2)continue;
   const cell=sh.getRange(2,col,last-1,1).createTextFinder(id).matchEntireCell(true).findNext();
   if(cell){sh.deleteRow(cell.getRow());syncReport();return {ok:true,deleted:id};}
  }
  fail('Transaksi tidak ditemukan');
 }finally{L.releaseLock()}
}
