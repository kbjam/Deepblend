import { createIcons, ScanLine, History, CircleHelp, Camera, ImageUp, ArrowRight, SwitchCamera, LockKeyhole, Info, FileScan, Barcode, CircleCheck, Lightbulb, ShieldCheck, Download, Trash2, Search, HardDrive, Sparkles, X, QrCode, Copy, Square, Pause } from 'lucide';
const icons = { ScanLine, History, CircleHelp, Camera, ImageUp, ArrowRight, SwitchCamera, LockKeyhole, Info, FileScan, Barcode, CircleCheck, Lightbulb, ShieldCheck, Download, Trash2, Search, HardDrive, Sparkles, X, QrCode, Copy, Square, Pause };
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import './style.css';
const icon = (name, cls='') => `<i data-lucide="${name}" class="${cls}"></i>`;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let history = []; try { history = JSON.parse(localStorage.getItem('scanly-history') || '[]'); if (!Array.isArray(history)) history=[]; history=history.filter(x=>typeof x.value==='string' && typeof x.format==='string' && typeof x.id==='string' && Number.isFinite(x.time)); } catch {}
let mode='camera', controls, active=false, busy=false, result=null, search='', filter='all', sound=true, scanTimer, cameraId='', cameraRequest=0, imageRequest=0;
const hints = new Map([[DecodeHintType.TRY_HARDER,true]]);
const reader = new BrowserMultiFormatReader(hints,150);
$('#app').innerHTML=`
<header class="header"><div class="header-inner"><a class="brand" href="./" aria-label="Scanly ホーム"><span class="brand-icon">${icon('scan-line')}</span>scanly<span class="brand-dot">.</span></a><nav><a class="nav-link current" href="#scanner">${icon('scan-line')}スキャナー</a><a class="nav-link" href="#history">${icon('history')}読み取り履歴</a></nav><button class="help-btn" id="help">${icon('circle-help')}<span>使い方</span></button></div></header>
<main><section class="intro"><div class="eyebrow"><span></span> SIMPLE. FAST. PRIVATE.</div><h1>ボタンを押して、<span>1件ずつ読み取り。</span></h1><p>読み取った情報を、まとめてCSVに。<br class="mobile-break">画像は保存せず、コード・形式・日時だけを残します。</p></section>
<div class="workspace" id="scanner"><section class="scanner-card card"><div class="card-heading"><div><span class="small-symbol">${icon('scan-line')}</span><h2>バーコードを読み取る</h2></div><span class="ready-status"><span></span><span id="scan-status">準備完了</span></span></div>
<div class="tabs" role="tablist" aria-label="読み取り方法"><button role="tab" aria-selected="true" class="tab selected" id="camera-tab">${icon('camera')}カメラで読み取る</button><button role="tab" aria-selected="false" class="tab" id="image-tab">${icon('image-up')}画像から読み取る</button></div>
<div class="scan-body"><div class="viewfinder" id="viewfinder"><div class="camera-pattern"></div><video id="video" muted playsinline></video><div class="camera-empty" id="camera-empty"><span class="camera-orb">${icon('camera')}</span><h3 id="empty-title">カメラの準備はできていますか？</h3><p id="empty-desc">下のボタンを押して、カメラへのアクセスを許可してください</p></div><div class="scan-frame"><b></b><b></b><b></b><b></b><div class="scan-line"></div></div><div class="view-label">${icon('scan-line')}<span id="view-label">バーコードを枠内に合わせてください</span></div><input type="file" id="file-input" accept="image/*" hidden/></div>
<div class="action-row"><button class="primary-btn" id="start">${icon('camera')}<span>スキャンする</span>${icon('arrow-right')}</button><button class="secondary-btn" id="camera-switch" title="カメラを切り替える" aria-label="カメラを切り替える">${icon('switch-camera')}</button></div><p class="scan-note" id="scan-note">${icon('lock-keyhole')}画像は保存せず、読み取った情報だけを記録します</p><div class="error" id="error" role="alert" hidden></div>
<div class="scan-options"><span class="single-scan-note">1回のスキャンで1件を記録</span><label><input id="sound" type="checkbox" checked/><span class="toggle"></span>読み取り音</label><span class="option-info" title="JAN・EAN・UPC・Code 128・QRコードなどに対応">${icon('info')}</span></div></div></section>
<aside class="right-column"><section class="result-card card"><div class="card-heading"><div><span class="small-symbol">${icon('file-scan')}</span><h2>読み取り結果</h2></div><span class="live-badge">LIVE</span></div><div id="result-body" class="result-body"><div class="result-placeholder"><span class="result-icon">${icon('barcode')}</span><h3>スキャンを待っています</h3><p>読み取ったバーコードの情報が<br>ここに表示されます</p></div></div><div class="result-footer">${icon('circle-check')}読み取った情報は履歴からCSVに出力できます</div></section>
<section class="tips-card"><span class="tip-icon">${icon('lightbulb')}</span><div><h3>読み取りのヒント</h3><ul><li>明るい場所でスキャンしましょう</li><li>バーコード全体を枠内に収めてください</li><li>ピントが合うまで少し距離を調整してください</li></ul></div></section>
<div class="privacy-note">${icon('shield-check')}<div><strong>あなたのデータは、あなたのもの。</strong><p>すべての処理はお使いの端末内で行われます。</p></div></div></aside></div>
<section class="history-section" id="history"><div class="history-heading"><div><h2>${icon('history')}読み取り履歴 <span id="count">0</span></h2><p>コード・形式・日時を記録。画像は保存されません</p></div><div class="history-actions"><button id="export" class="text-button">${icon('download')}CSVエクスポート</button><button id="clear" class="text-button muted">${icon('trash-2')}すべて削除</button></div></div><div class="history-card card"><div class="history-toolbar"><div class="filters"><button class="filter selected" data-filter="all">すべて</button><button class="filter" data-filter="barcode">バーコード</button><button class="filter" data-filter="qr">QRコード</button></div><label class="search">${icon('search')}<input id="search" placeholder="コードを検索..." aria-label="履歴を検索"/></label></div><div class="table-wrap"><table><thead><tr><th>コード / 内容</th><th>フォーマット</th><th>読み取り日時</th><th class="right">操作</th></tr></thead><tbody id="history-body"></tbody></table></div><div id="history-empty" class="history-empty"></div><div class="history-bottom"><span id="history-total">0 件の読み取り</span><span>${icon('hard-drive')}このデバイスにのみ保存</span></div></div></section>
<section class="formats"><span>対応フォーマット</span><div><b>JAN / EAN</b><b>UPC</b><b>Code 128</b><b>Code 39</b><b>ITF</b><b>QR Code</b><b>Data Matrix</b><b>ほか</b></div></section>
<footer><a class="footer-brand" href="./">scanly.</a><span>毎日の「読み取る」を、もっとシンプルに。</span><span class="footer-right">ブラウザで、かんたんスキャン。${icon('sparkles')}</span></footer></main>
<div id="toast" class="toast" role="status"></div><dialog id="help-dialog"><div class="dialog-heading"><h2>Scanly の使い方</h2><button id="close-help" aria-label="閉じる">${icon('x')}</button></div><ol><li>「スキャンする」を押して、カメラへのアクセスを許可します。</li><li>バーコードを枠内にかざしてください。1件読み取るとカメラが停止します。続けて読み取るときは、もう一度「スキャンする」を押します。10秒で読み取れない場合も自動で停止します。</li><li>画像の場合は「画像から読み取る」で、ファイルを選択またはドロップします。</li><li>読み取ったコード・形式・日時を記録します。「CSVエクスポート」でまとめて保存できます。画像は保存しません。</li></ol><p>カメラには HTTPS または localhost が必要です。読み取りづらい場合は明るさ・距離を調整してください。</p><button class="primary-btn" id="got-it">使ってみる${icon('arrow-right')}</button></dialog>`;
const refreshIcons=()=>createIcons({icons});
function toast(message){ $('#toast').textContent=message; $('#toast').classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),2800); }
function error(message=''){ $('#error').hidden=!message; $('#error').textContent=message; }
function save(){try{localStorage.setItem('scanly-history',JSON.stringify(history));}catch{toast('ブラウザに履歴を保存できませんでした');}}
function date(time){return new Intl.DateTimeFormat('ja-JP',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(time);}
function renderHistory(){let rows=history.filter(x=>(filter==='all'||(filter==='qr'?x.format==='QR_CODE':x.format!=='QR_CODE')) && x.value.toLowerCase().includes(search.toLowerCase())); $('#count').textContent=history.length; $('#history-total').textContent=`${rows.length} 件の読み取り`; $('#export').disabled=!history.length; $('#clear').disabled=!history.length; $('#history-body').innerHTML=rows.map(x=>`<tr><td><span class="table-code-icon">${icon(x.format==='QR_CODE'?'qr-code':'barcode')}</span><span class="code-text" title="${esc(x.value)}">${esc(x.value)}</span></td><td><span class="format-badge">${esc(x.format.replaceAll('_',' '))}</span></td><td class="date">${date(x.time)}</td><td><div class="row-actions"><button data-copy="${x.id}" aria-label="コードをコピー">${icon('copy')}</button><button data-delete="${x.id}" aria-label="この履歴を削除">${icon('trash-2')}</button></div></td></tr>`).join(''); $('#history-empty').hidden=!!rows.length; $('#history-empty').innerHTML=`${icon(history.length?'search':'scan-line')}<strong>${history.length?'該当する履歴がありません':'まだ読み取り履歴がありません'}</strong><p>${history.length?'検索条件を変えてお試しください':'最初のバーコードをスキャンしてみましょう'}</p>`; refreshIcons(); }
async function copy(value){try {await navigator.clipboard.writeText(value); toast('コードをコピーしました');}catch{toast('コピーできませんでした。結果のテキストを選択してください');}}
function beep(){if(!sound)return;try{const audio=new(window.AudioContext||window.webkitAudioContext)(); const osc=audio.createOscillator(), gain=audio.createGain();osc.connect(gain);gain.connect(audio.destination);osc.frequency.value=1046;gain.gain.value=.06;osc.start();osc.stop(audio.currentTime+.1);osc.onended=()=>audio.close();}catch{}}
function record(decoded){const value=decoded.getText(), format=BarcodeFormat[decoded.getBarcodeFormat()]||'UNKNOWN';result={id:crypto.randomUUID(),value,format,time:Date.now()};history.unshift(result);history=history.slice(0,200);save();renderHistory();$('#result-body').innerHTML=`<div class="success-label">${icon('circle-check')}読み取り成功</div><span class="format-badge">${esc(format.replaceAll('_',' '))}</span><div class="result-value">${esc(value)}</div><div class="result-time">${date(result.time)}</div><button class="copy-result" id="copy-result">${icon('copy')}コードをコピー</button>`;$('#copy-result').onclick=()=>copy(value);refreshIcons();beep();}
function updateButton(){
 $('#start').innerHTML=mode==='image'
  ?`${icon('image-up')}<span>${busy?'読み取り中…':'画像を選択する'}</span>${icon('arrow-right')}`
  :`${icon(active?'square':'scan-line')}<span>${active?'スキャンをキャンセル':busy?'カメラを準備中…':'スキャンする'}</span>${icon(active?'pause':'arrow-right')}`;
 $('#start').disabled=busy;
 $('#camera-switch').hidden=mode==='image';
 $('#camera-switch').disabled=busy;
 refreshIcons();
}
function stop(){
 cameraRequest++;
 clearTimeout(scanTimer);
 controls?.stop();controls=null;
 const video=$('#video');
 video.srcObject?.getTracks().forEach(t=>t.stop());video.srcObject=null;
 active=false;busy=false;
 $('#viewfinder').classList.remove('is-active');
 $('#camera-empty').hidden=false;
 $('#scan-status').textContent='準備完了';
 updateButton();
}
async function startCamera(){
 if(active){stop();return;}
 if(busy)return;
 if(!navigator.mediaDevices?.getUserMedia){error('この環境ではカメラを利用できません。HTTPS で開くか、画像から読み取ってください。');return;}
 const request=++cameraRequest;
 busy=true;error();updateButton();
 try{
  const constraints={audio:false,video:cameraId?{deviceId:{exact:cameraId}}:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}};
  const scanControls=await reader.decodeFromConstraints(constraints,$('#video'),(decoded,decodeError,callbackControls)=>{
   if(request!==cameraRequest||!decoded)return;
   // The first frame can decode before decodeFromConstraints resolves.
   // Stop and invalidate this request before accepting its single result.
   callbackControls.stop();
   stop();
   record(decoded);
   $('#scan-status').textContent='読み取り完了';
   toast('1件読み取りました。次は「スキャンする」を押してください');
  });
  if(request!==cameraRequest){scanControls.stop();return;}
  controls=scanControls;active=true;
  $('#camera-empty').hidden=true;
  $('#viewfinder').classList.add('is-active');
  $('#scan-status').textContent='スキャン中';
  scanTimer=setTimeout(()=>{
   if(request!==cameraRequest)return;
   stop();
   toast('読み取れませんでした。位置を調整して、もう一度スキャンしてください');
  },10000);
 }catch(e){
  if(request===cameraRequest){
   stop();
   error(e.name==='NotAllowedError'?'カメラへのアクセスが許可されていません。ブラウザの設定から許可してください。':e.name==='NotFoundError'?'カメラが見つかりません。画像からの読み取りをお試しください。':'カメラを起動できませんでした。他のアプリで使用していないかご確認ください。');
  }
 }finally{
  if(request===cameraRequest){busy=false;updateButton();}
 }
}
function setMode(next){if(mode===next)return;stop();imageRequest++;mode=next;$('#viewfinder').classList.toggle('upload-mode',mode==='image');$('#camera-tab').classList.toggle('selected',mode==='camera');$('#image-tab').classList.toggle('selected',mode==='image');$('#camera-tab').setAttribute('aria-selected',mode==='camera');$('#image-tab').setAttribute('aria-selected',mode==='image');$('#empty-title').textContent=mode==='image'?'画像をここにドロップ':'カメラの準備はできていますか？';$('#empty-desc').textContent=mode==='image'?'または下のボタンから画像を選択（PNG・JPEG・WebP など）':'下のボタンを押して、カメラへのアクセスを許可してください';$('#view-label').textContent=mode==='image'?'バーコードが鮮明に写った画像をお使いください':'バーコードを枠内に合わせてください';error();updateButton();}
async function readImage(file){
 $('#file-input').value='';
 if(!file)return;
 if(!file.type.startsWith('image/')){error('画像ファイルを選択してください。');return;}
 if(file.size>20*1024*1024){error('20MB以下の画像を選択してください。');return;}
 const request=++imageRequest;
 busy=true;error();updateButton();
 const url=URL.createObjectURL(file), image=new Image();
 $('#scan-status').textContent='解析中';
 try{
  image.src=url;await image.decode();
  if(request!==imageRequest)return;
  const decoded=await new BrowserMultiFormatReader(hints).decodeFromImageElement(image);
  if(request===imageRequest){record(decoded);$('#scan-status').textContent='読み取り完了';toast('読み取った情報を記録しました。CSVに出力できます');}
 }catch{
  if(request===imageRequest){error('バーコードを検出できませんでした。明るく鮮明な画像でお試しください。');$('#scan-status').textContent='再試行してください';}
 }finally{
  image.removeAttribute('src');
  URL.revokeObjectURL(url);
  if(request===imageRequest){busy=false;updateButton();}
 }
}
$('#camera-tab').onclick=()=>setMode('camera');$('#image-tab').onclick=()=>setMode('image');$('#start').onclick=()=>mode==='camera'?startCamera():$('#file-input').click();$('#file-input').onchange=e=>readImage(e.target.files[0]);$('#sound').onchange=e=>sound=e.target.checked;
$('#camera-switch').onclick=async()=>{try{if(!active){toast('先にカメラを起動してください');return;}const devices=(await BrowserMultiFormatReader.listVideoInputDevices());if(devices.length<2){toast('切り替え可能なカメラがありません');return;}const current=$('#video').srcObject?.getVideoTracks()[0]?.getSettings().deviceId;cameraId=devices[(devices.findIndex(d=>d.deviceId===current)+1)%devices.length].deviceId;stop();startCamera();}catch{error('カメラ一覧を取得できませんでした。');}};
const finder=$('#viewfinder');finder.addEventListener('dragover',e=>{if(mode==='image'){e.preventDefault();finder.classList.add('dragging');}});finder.addEventListener('dragleave',()=>finder.classList.remove('dragging'));finder.addEventListener('drop',e=>{e.preventDefault();finder.classList.remove('dragging');if(mode==='image'&&!busy)readImage(e.dataTransfer.files[0]);});
$('.filters').onclick=e=>{const btn=e.target.closest('[data-filter]');if(!btn)return;filter=btn.dataset.filter;document.querySelectorAll('.filter').forEach(b=>b.classList.toggle('selected',b===btn));renderHistory();};$('#search').oninput=e=>{search=e.target.value;renderHistory();};$('#history-body').onclick=e=>{const copyBtn=e.target.closest('[data-copy]'), delBtn=e.target.closest('[data-delete]');if(copyBtn)copy(history.find(x=>x.id===copyBtn.dataset.copy).value);if(delBtn){history=history.filter(x=>x.id!==delBtn.dataset.delete);save();renderHistory();toast('履歴を削除しました');}};
$('#clear').onclick=()=>{if(confirm('読み取り履歴をすべて削除しますか？')){history=[];save();renderHistory();toast('すべての履歴を削除しました');}};
$('#export').onclick=()=>{const cell=x=>'"'+String(x).replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';const csv='\ufeff'+[['コード','フォーマット','読み取り日時'],...history.map(x=>[x.value,x.format,new Date(x.time).toISOString()])].map(row=>row.map(cell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const link=document.createElement('a');link.href=url;link.download=`scanly-${new Date().toISOString().slice(0,10)}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('CSVを書き出しました');};
$('#help').onclick=()=>$('#help-dialog').showModal();$('#close-help').onclick=$('#got-it').onclick=()=>$('#help-dialog').close();$('#help-dialog').onclick=e=>{if(e.target===$('#help-dialog'))$('#help-dialog').close();};window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop();});renderHistory();refreshIcons();
