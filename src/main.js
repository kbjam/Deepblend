import { createIcons, ScanLine, History, CircleHelp, Camera, ImageUp, ArrowRight, SwitchCamera, LockKeyhole, Info, Barcode, CircleCheck, ShieldCheck, Download, Trash2, HardDrive, X, Square, Pause, Package, ListChecks, CircleX, RotateCcw } from 'lucide';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import './style.css';
import { extractReference, compareBox } from './comparison.js';
const icons = { ScanLine, History, CircleHelp, Camera, ImageUp, ArrowRight, SwitchCamera, LockKeyhole, Info, Barcode, CircleCheck, ShieldCheck, Download, Trash2, HardDrive, X, Square, Pause, Package, ListChecks, CircleX, RotateCcw };
const icon = name => `<i data-lucide="${name}"></i>`;
const $ = selector => document.querySelector(selector);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storageKey = 'scanly-inspection-v1';
const validEntry = item => item && typeof item.value === 'string' && item.value.length > 0 && typeof item.id === 'string' && typeof item.format === 'string' && Number.isFinite(item.time);
const cleanEntry = ({id,value,format,time}) => ({id,value,format,time});
let items = [], reference = null, judgment = null;
try {
 const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
 if (Array.isArray(saved?.items)) items = saved.items.filter(validEntry).map(cleanEntry);
 if (validEntry(saved?.reference)) reference = cleanEntry(saved.reference);
} catch {}
let mode = 'camera', target = 'shelf', controls, active = false, busy = false;
let sound = true, scanTimer, cameraId = '', cameraRequest = 0, imageRequest = 0;
const hints = new Map([[DecodeHintType.TRY_HARDER,true]]);
const reader = new BrowserMultiFormatReader(hints,150);
$('#app').innerHTML = `
<header class="header"><div class="header-inner"><a class="brand" href="./" aria-label="Scanly ホーム"><span class="brand-icon">${icon('scan-line')}</span>scanly<span class="brand-dot">.</span></a><nav><a class="nav-link current" href="#scanner">${icon('scan-line')}棚の照合</a><a class="nav-link" href="#shelf-list">${icon('list-checks')}箱のリスト</a></nav><button class="help-btn" id="help">${icon('circle-help')}<span>使い方</span></button></div></header>
<main><section class="intro"><div class="eyebrow"><span></span> SHELF BARCODE CHECK</div><h1>棚の箱を、<span>まとめて照合。</span></h1><p>箱を1個ずつ登録 → 照合用バーコードを読み取り → 「判定」<br>照合用の2〜10文字目の9文字が、箱データ内にあれば一致。</p><div class="workflow"><span><b>1</b>棚の箱を登録</span><i>→</i><span><b>2</b>照合用を読み取り</span><i>→</i><span><b>3</b>判定する</span></div></section>
<div class="workspace" id="scanner"><section class="scanner-card card"><div class="card-heading"><div><span class="small-symbol">${icon('scan-line')}</span><h2>棚のバーコード照合</h2></div><span class="ready-status"><span></span><span id="scan-status">準備完了</span></span></div>
<div class="target-tabs" role="group" aria-label="読み取り先"><button id="shelf-target" class="target selected" aria-pressed="true">${icon('package')}<span>1 棚の箱 <b id="target-count">0</b></span></button><button id="reference-target" class="target" aria-pressed="false">${icon('barcode')}<span>2 照合用</span></button></div>
<p class="target-description" id="target-description">箱を1個ずつスキャンしてリストに追加します。個数の上限はありません。</p>
<div class="tabs" role="tablist" aria-label="読み取り方法"><button role="tab" aria-selected="true" class="tab selected" id="camera-tab">${icon('camera')}カメラで読み取る</button><button role="tab" aria-selected="false" class="tab" id="image-tab">${icon('image-up')}画像から読み取る</button></div>
<div class="scan-body"><div class="viewfinder" id="viewfinder"><div class="camera-pattern"></div><video id="video" muted playsinline></video><div class="camera-empty" id="camera-empty"><span class="camera-orb">${icon('camera')}</span><h3 id="empty-title">棚の箱のバーコードをかざしてください</h3><p id="empty-desc">ボタンを押すたびに1件だけ読み取り、自動で停止します</p></div><div class="scan-frame"><b></b><b></b><b></b><b></b><div class="scan-line"></div></div><div class="view-label">${icon('scan-line')}<span id="view-label">箱のバーコード全体を枠内に合わせてください</span></div><input type="file" id="file-input" accept="image/*" hidden/></div>
<div class="action-row"><button class="primary-btn" id="start"></button><button class="secondary-btn" id="camera-switch" title="カメラを切り替える" aria-label="カメラを切り替える">${icon('switch-camera')}</button></div><div class="last-scan" id="last-scan" role="status" hidden></div><p class="scan-note">${icon('lock-keyhole')}画像は保存せず、読み取った情報だけを記録します</p><div class="error" id="error" role="alert" hidden></div>
<div class="scan-options"><span class="single-scan-note">1回の操作で1件を記録</span><label><input id="sound" type="checkbox" checked/><span class="toggle"></span>読み取り音</label><span class="option-info" title="同じ番号の箱も、スキャンするたびに1個として追加します">${icon('info')}</span></div></div></section>
<aside class="right-column"><section class="card reference-card"><div class="card-heading"><div><span class="step-number">2</span><h2>照合用バーコード</h2></div><span class="live-badge">基準</span></div><div class="reference-body" id="reference-body"></div><div class="reference-actions"><button id="choose-reference" class="copy-result">${icon('scan-line')}照合用の読み取りに切り替える</button><button id="clear-reference" class="text-button" aria-label="照合用を削除" hidden>${icon('trash-2')}照合用を削除</button></div></section>
<section class="card judgment-card"><div class="card-heading"><div><span class="step-number">3</span><h2>照合判定</h2></div></div><div class="judgment-body"><div id="judgment-result" class="judgment-result pending" role="status" aria-live="polite"></div><p id="judge-hint" class="judge-hint"></p><p class="comparison-rule">照合用の <b>2〜10文字目</b> の9文字を検索<br>すべての箱データ内に連続して含まれていればOK</p><button id="judge" class="primary-btn judge-button">${icon('list-checks')}判定する</button><button id="next-task" class="copy-result next-task" hidden>${icon('rotate-ccw')}箱リストをクリアして次へ</button><p id="next-task-note" class="next-task-note" hidden>照合用バーコードは残します。CSV保存はクリア前に。</p></div></section>
<div class="privacy-note">${icon('shield-check')}<div><strong>画像・カメラ映像は保存しません。</strong><p>箱のリストと照合用の番号は、このブラウザに保存されます。</p></div></div></aside></div>
<section class="history-section inspection-list" id="shelf-list"><button id="toggle-list" class="list-toggle" aria-expanded="false" aria-controls="shelf-list-content">${icon('list-checks')}箱のリスト <b id="list-count">0</b><span id="list-toggle-label">開く</span></button><div id="shelf-list-content"><div class="history-heading"><div><h2>${icon('package')}棚の箱のリスト <span id="count">0</span></h2><p>同じ番号も1個ずつ登録。照合用の番号はリストに入りません。</p></div><div class="history-actions"><button id="export" class="text-button">${icon('download')}CSVエクスポート</button><button id="reset" class="text-button muted">${icon('rotate-ccw')}全データをリセット</button></div></div><div class="history-card card"><div class="table-wrap"><table class="inspection-table"><thead><tr><th>箱</th><th>バーコード番号</th><th>判定</th><th>操作</th></tr></thead><tbody id="shelf-body"></tbody></table></div><div id="shelf-empty" class="history-empty">${icon('package')}<strong>まだ箱が登録されていません</strong><p>棚の箱を1個ずつスキャンしてください</p></div><div class="history-bottom"><span id="shelf-total">0 個の箱</span><span>${icon('hard-drive')}このデバイスにのみ保存</span></div></div></div></section>
<div id="storage-warning" class="storage-warning" role="alert" hidden></div><footer><a class="footer-brand" href="./">scanly.</a><span>棚の箱を1個ずつ、確実に照合。</span></footer></main>
<div class="mobile-dock" id="mobile-dock"><div class="dock-meta"><button id="quick-list" aria-label="箱のリストを開く">${icon('list-checks')}箱 <b id="dock-count">0</b> 個</button><span id="dock-reference">照合用 未登録</span><button id="quick-export" aria-label="CSVエクスポート">${icon('download')}CSV</button></div><div class="dock-actions" id="dock-actions"></div></div>
<div id="toast" class="toast" role="status"></div><dialog id="help-dialog"><div class="dialog-heading"><h2>棚の照合の使い方</h2><button id="close-help" aria-label="閉じる">${icon('x')}</button></div><ol><li>スマートフォンでは画面下のボタンでスキャン・判定・次の作業へ進めます。箱の一覧は「箱のリスト」または画面下の件数から開けます。</li><li>「1 棚の箱」を選び、「箱を1個スキャン」を押して棚の箱を1個ずつ登録します。同じ番号も別の箱として追加します。</li><li>「2 照合用」に切り替えて、基準となるバーコードを1件読み取ります。</li><li>「判定する」を押します。照合用データの2〜10文字目の英数字9文字が、すべての箱データのどこかに連続して含まれていれば OK です。1箱でも含まれていなければ NG。照合用が桁不足・半角英数字以外の場合も NG です。箱側の文字位置は指定しません。先頭の0とアルファベットの大文字・小文字をそのまま比較します。</li><li>箱の追加・削除や照合用の変更後は、もう一度「判定する」を押してください。</li><li>CSVに保存できます。判定後に「箱リストをクリアして次へ」を押すと、照合用を残して箱だけを消せます。「全データをリセット」は照合用も消します。</li></ol><p>1回のスキャンで1件だけ読み取り、成功または10秒でカメラを停止します。画像は保存しません。</p><button class="primary-btn" id="got-it">使ってみる${icon('arrow-right')}</button></dialog>`;
const refreshIcons = () => createIcons({icons});
function toast(message) {
 $('#toast').textContent = message; $('#toast').classList.add('show');
 clearTimeout(toast.timer); toast.timer = setTimeout(() => $('#toast').classList.remove('show'),3500);
}
function error(message = '') { $('#error').hidden = !message; $('#error').textContent = message; }
function save() {
 try { localStorage.setItem(storageKey,JSON.stringify({items,reference})); $('#storage-warning').hidden = true; }
 catch { $('#storage-warning').hidden = false; $('#storage-warning').textContent = '端末の保存容量が足りません。現在のリストは画面上にありますが、再読み込みで失われるため、ページを閉じる前にCSVを保存してください。'; }
}
function date(time) { return new Intl.DateTimeFormat('ja-JP',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(time); }
function comparisonPreview(value) {
 const part = extractReference(value);
 return `<div class="comparison-preview ${part.valid ? '' : 'invalid'}"><span>2〜10文字目</span><code>${esc(part.segment) || '—'}</code>${!part.valid ? `<small>${esc(part.reason)}</small>` : ''}</div>`;
}
function boxMatchPreview(comparison) {
 if (!comparison?.ok) return '';
 return `<div class="comparison-preview"><span>検出した9文字</span><code>${esc(comparison.matched)}</code><small>${comparison.matchStart}文字目から一致</small></div>`;
}
function render() {
 $('#count').textContent = items.length;
 $('#target-count').textContent = items.length;
 $('#list-count').textContent = items.length;
 $('#dock-count').textContent = items.length;
 $('#dock-reference').textContent = judgment ? (judgment.ok ? 'OK・全件一致' : `NG・不一致 ${judgment.mismatches} 個`) : reference ? '照合用 登録済み' : '照合用 未登録';
 document.body.classList.toggle('has-judgment',!!judgment);
 $('#shelf-total').textContent = `${items.length} 個の箱`;
 $('#shelf-empty').hidden = items.length > 0;
 $('#export').disabled = items.length === 0 || active || busy;
 $('#quick-export').disabled = $('#export').disabled;
 $('#reset').disabled = items.length === 0 && !reference;
 $('#reference-body').innerHTML = reference
  ? `<div class="reference-summary"><span>照合用 9文字</span><code class="${extractReference(reference.value).valid ? '' : 'invalid'}">${esc(extractReference(reference.value).segment) || '—'}</code>${extractReference(reference.value).valid ? '' : '<small>形式不正</small>'}</div><details class="reference-details"><summary>元データを確認</summary><span class="format-badge">${esc(reference.format.replaceAll('_',' '))}</span><div class="reference-value">${esc(reference.value)}</div>${comparisonPreview(reference.value)}<p class="result-time">${date(reference.time)} に読み取り</p></details>`
  : `<div class="reference-empty">${icon('barcode')}<p>照合用 未登録<span>「2 照合用」でスキャン</span></p></div>`;
 $('#clear-reference').hidden = !reference;
 $('#shelf-body').innerHTML = items.map((item,index) => {
  const comparison = judgment ? compareBox(item.value,reference.value) : null;
  const matches = comparison?.ok;
  const status = !judgment ? '未判定' : matches ? '一致' : '不一致';
  return `<tr class="${judgment && !matches ? 'mismatch-row' : ''}"><td>${index + 1}</td><td><span class="shelf-code">${esc(item.value)}</span>${boxMatchPreview(comparison)}<small class="item-format">${esc(item.format.replaceAll('_',' '))} · ${date(item.time)}</small>${comparison && !matches ? `<small class="comparison-reason">${esc(comparison.reason)}</small>` : ''}</td><td><span class="match-badge ${!judgment ? 'pending' : matches ? 'matched' : 'unmatched'}">${status}</span></td><td><button class="delete-item" data-delete="${esc(item.id)}" aria-label="${index + 1}個目の箱を削除">${icon('trash-2')}</button></td></tr>`;
 }).join('');
 const ready = items.length > 0 && !!reference;
 $('#judge').disabled = !ready || active || busy;
 const output = $('#judgment-result');
 output.className = `judgment-result ${judgment ? judgment.ok ? 'ok' : 'ng' : 'pending'}`;
 output.innerHTML = judgment
  ? `${icon(judgment.ok ? 'circle-check' : 'circle-x')}<strong>${judgment.ok ? 'OK' : 'NG'}</strong><p>${judgment.ok ? `${items.length} 個すべて一致しました` : `${judgment.mismatches} / ${items.length} 個が不一致または形式不正です`}</p><small>${date(judgment.time)} に判定</small>`
  : `${icon('list-checks')}<strong>未判定</strong><p>箱のリストと照合用を準備してください</p>`;
 $('#next-task').hidden = !judgment;
 $('#next-task-note').hidden = !judgment;
 $('#judge-hint').textContent = judgment ? '登録内容を変更すると、もう一度判定が必要です。'
  : !items.length ? 'まず棚の箱を1個以上登録してください。'
  : !reference ? '照合用バーコードを読み取ってください。'
  : '準備ができました。「判定する」を押してください。';
 refreshIcons();
}
function dataChanged() { judgment = null; save(); render(); }
function beep() {
 if (!sound) return;
 try {
  const audio = new (window.AudioContext || window.webkitAudioContext)();
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.connect(gain); gain.connect(audio.destination); osc.frequency.value = 1046; gain.gain.value = .06;
  osc.start(); osc.stop(audio.currentTime + .1); osc.onended = () => audio.close();
 } catch {}
}
function record(decoded, destination = target) {
 const entry = {id:crypto.randomUUID(),value:decoded.getText(),format:BarcodeFormat[decoded.getBarcodeFormat()] || 'UNKNOWN',time:Date.now()};
 if (!entry.value) { error('空のバーコードは登録できません。'); return; }
 if (destination === 'shelf') items.push(entry); else reference = entry;
 dataChanged();
 $('#last-scan').hidden = false;
 $('#last-scan').innerHTML = `${icon('circle-check')}<div><strong>${destination === 'shelf' ? `${items.length} 個目の箱を追加しました` : '照合用を読み取りました'}</strong><span title="${esc(entry.value)}">${esc(destination === 'shelf' ? entry.value : extractReference(entry.value).segment || entry.value)}</span></div>`;
 beep();
 if (!mobileScreen.matches) toast(destination === 'shelf' ? `${items.length} 個目を追加しました。次の箱も1個ずつスキャンしてください。` : '照合用を読み取りました。「判定する」で照合できます。');
}
function updateButton() {
 $('#start').innerHTML = mode === 'image'
  ? `${icon('image-up')}<span>${busy ? '読み取り中…' : target === 'shelf' ? '箱の画像を選択' : '照合用の画像を選択'}</span>${icon('arrow-right')}`
  : `${icon(active ? 'square' : 'scan-line')}<span>${active ? 'スキャンをキャンセル' : busy ? 'カメラを準備中…' : target === 'shelf' ? '箱を1個スキャン' : '照合用をスキャン'}</span>${icon(active ? 'pause' : 'arrow-right')}`;
 $('#start').disabled = busy;
 $('#camera-switch').hidden = mode === 'image'; $('#camera-switch').disabled = busy;
 $('#judge').disabled = !items.length || !reference || active || busy;
 $('#export').disabled = !items.length || active || busy;
 $('#quick-export').disabled = $('#export').disabled;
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
 if(mobileScreen.matches) { setListOpen(false); window.scrollTo({top:0,behavior:'instant'}); }
 if(!navigator.mediaDevices?.getUserMedia){error('この環境ではカメラを利用できません。HTTPS で開くか、画像から読み取ってください。');return;}
 const request=++cameraRequest;
 const destination=target;
 busy=true;error();updateButton();
 try{
  const constraints={audio:false,video:cameraId?{deviceId:{exact:cameraId}}:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}};
  const scanControls=await reader.decodeFromConstraints(constraints,$('#video'),(decoded,decodeError,callbackControls)=>{
   if(request!==cameraRequest||!decoded)return;
   // The first frame can decode before decodeFromConstraints resolves.
   // Stop and invalidate this request before accepting its single result.
   callbackControls.stop();
   stop();
   record(decoded, destination);
   $('#scan-status').textContent='読み取り完了';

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
}function cancelPending() { imageRequest++; stop(); error(); }
function updateTarget() {
 $('#shelf-target').classList.toggle('selected',target === 'shelf');
 $('#reference-target').classList.toggle('selected',target === 'reference');
 $('#shelf-target').setAttribute('aria-pressed',target === 'shelf');
 $('#reference-target').setAttribute('aria-pressed',target === 'reference');
 $('#target-description').textContent = target === 'shelf'
  ? '箱を1個ずつスキャンしてリストに追加します。個数の上限はありません。'
  : '基準となるバーコードを1件読み取ります。棚の箱のリストには追加しません。';
 $('#empty-title').textContent = mode === 'image' ? '画像をここにドロップ' : target === 'shelf' ? '棚の箱のバーコードをかざしてください' : '照合用のバーコードをかざしてください';
 $('#empty-desc').textContent = mode === 'image' ? 'または下のボタンから画像を選択（20MB以下）' : 'ボタンを押すたびに1件だけ読み取り、自動で停止します';
 $('#view-label').textContent = target === 'shelf' ? '箱のバーコード全体を枠内に合わせてください' : '照合用バーコード全体を枠内に合わせてください';
 updateButton();
}
function setTarget(next) { if (target === next) return; cancelPending(); target = next; updateTarget(); }
function setMode(next) {
 if (mode === next) return;
 cancelPending(); mode = next;
 $('#viewfinder').classList.toggle('upload-mode',mode === 'image');
 for (const name of ['camera','image']) {
  $(`#${name}-tab`).classList.toggle('selected',mode === name);
  $(`#${name}-tab`).setAttribute('aria-selected',mode === name);
 }
 updateTarget();
}
async function readImage(file) {
 $('#file-input').value = '';
 if (!file || busy || active) return;
 if (!file.type.startsWith('image/')) { error('画像ファイルを選択してください。'); return; }
 if (file.size > 20*1024*1024) { error('20MB以下の画像を選択してください。'); return; }
 const request = ++imageRequest, destination = target;
 busy = true; error(); updateButton();
 const url = URL.createObjectURL(file), image = new Image();
 $('#scan-status').textContent = '解析中';
 try {
  image.src = url; await image.decode();
  if (request !== imageRequest) return;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(image,0,0);
  let decoded;
  try { decoded = new BrowserMultiFormatReader(hints).decodeFromCanvas(canvas); }
  finally { canvas.width = 0; canvas.height = 0; }
  if (request === imageRequest) { record(decoded,destination); $('#scan-status').textContent = '読み取り完了'; }
 } catch {
  if (request === imageRequest) { error('バーコードを検出できませんでした。明るく鮮明な画像でお試しください。'); $('#scan-status').textContent = '再試行してください'; }
 } finally {
  image.removeAttribute('src'); URL.revokeObjectURL(url);
  if (request === imageRequest) { busy = false; updateButton(); }
 }
}
$('#shelf-target').onclick = () => setTarget('shelf');
$('#reference-target').onclick = () => setTarget('reference');
$('#choose-reference').onclick = () => { setTarget('reference'); window.scrollTo({top:0,behavior:'smooth'}); };
$('#camera-tab').onclick = () => setMode('camera');
$('#image-tab').onclick = () => setMode('image');
$('#start').onclick = () => {
 if (mobileScreen.matches && !active) { setListOpen(false); window.scrollTo({top:0,behavior:'instant'}); }
 return mode === 'camera' ? startCamera() : $('#file-input').click();
};
$('#file-input').onchange = event => readImage(event.target.files[0]);
$('#sound').onchange = event => sound = event.target.checked;
$('#camera-switch').onclick = async () => {
 try {
  if (!active) { toast('スキャン中にカメラを切り替えられます'); return; }
  const request = cameraRequest;
  const devices = await BrowserMultiFormatReader.listVideoInputDevices();
  if (request !== cameraRequest) return;
  if (devices.length < 2) { toast('切り替え可能なカメラがありません'); return; }
  const current = $('#video').srcObject?.getVideoTracks()[0]?.getSettings().deviceId;
  cameraId = devices[(devices.findIndex(device => device.deviceId === current) + 1) % devices.length].deviceId;
  stop(); startCamera();
 } catch { error('カメラ一覧を取得できませんでした。'); }
};
const finder = $('#viewfinder');
finder.addEventListener('dragover',event => { if (mode === 'image') { event.preventDefault(); finder.classList.add('dragging'); } });
finder.addEventListener('dragleave',() => finder.classList.remove('dragging'));
finder.addEventListener('drop',event => { event.preventDefault(); finder.classList.remove('dragging'); if (mode === 'image') readImage(event.dataTransfer.files[0]); });
$('#shelf-body').onclick = event => {
 const button = event.target.closest('[data-delete]'); if (!button) return;
 cancelPending(); items = items.filter(item => item.id !== button.dataset.delete); dataChanged();
};
$('#clear-reference').onclick = () => { cancelPending(); reference = null; dataChanged(); };
$('#reset').onclick = () => {
 if (!confirm('箱のリストと照合用をすべて消して、新しい棚を始めますか？')) return;
 cancelPending(); items = []; reference = null; dataChanged();
 $('#last-scan').hidden = true; setTarget('shelf'); setListOpen(false); window.scrollTo({top:0,behavior:'instant'}); toast('新しい棚の箱をスキャンしてください');
};
$('#next-task').onclick = () => {
 if (!judgment) return;
 cancelPending(); items = []; dataChanged();
 $('#last-scan').hidden = true; setTarget('shelf');
 setListOpen(false); window.scrollTo({top:0,behavior:'instant'});
 toast('箱リストをクリアしました。照合用は残しています。次の箱をスキャンしてください。');
};
$('#judge').onclick = () => {
 if (!items.length || !reference || active || busy) return;
 clearTimeout(toast.timer); $('#toast').classList.remove('show');
 if (mobileScreen.matches) { setListOpen(false); window.scrollTo({top:0,behavior:'instant'}); }
 const mismatches = items.reduce((count,item) => count + Number(!compareBox(item.value,reference.value).ok),0);
 judgment = {ok:mismatches === 0,mismatches,time:Date.now()}; render();
};
$('#export').onclick = () => {
 if (!items.length || active || busy) return;
 const cell = value => '"' + String(value).replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""') + '"';
 const rows = [['箱番号','棚のバーコード','形式','読み取り日時','照合用バーコード','箱で検出した照合9文字','照合用の照合9文字（2〜10文字目）','一致開始位置（1文字目から）','箱の判定','全体判定','判定日時','判定理由'],
  ...items.map((item,index) => {
   const comparison = judgment ? compareBox(item.value,reference.value) : null;
   return [index+1,item.value,item.format,new Date(item.time).toISOString(),reference?.value || '',comparison?.matched || '',reference ? extractReference(reference.value).segment : '',comparison?.matchStart ?? '',comparison ? comparison.ok ? '一致' : '不一致' : '未判定',judgment ? judgment.ok ? 'OK' : 'NG' : '未判定',judgment ? new Date(judgment.time).toISOString() : '',comparison?.reason || ''];
  })];
 const csv = '\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n');
 const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
 const link = document.createElement('a'); link.href = url; link.download = `scanly-shelf-${new Date().toISOString().slice(0,10)}.csv`; link.click();
 setTimeout(() => URL.revokeObjectURL(url),1000); toast('棚のリストと判定をCSVに保存しました');
};
$('#help').onclick = () => $('#help-dialog').showModal();
$('#close-help').onclick = $('#got-it').onclick = () => $('#help-dialog').close();
$('#help-dialog').onclick = event => { if (event.target === $('#help-dialog')) $('#help-dialog').close(); };
window.addEventListener('pagehide',cancelPending);
document.addEventListener('visibilitychange',() => { if (document.hidden) cancelPending(); });
// Keep the same controls and handlers when moving them into the thumb-accessible dock.
const mobileScreen = window.matchMedia('(max-width: 650px)');
const dockedControls = ['start','judge','next-task'].map(id => {
 const element = $(`#${id}`), marker = document.createComment(`${id} desktop position`);
 element.before(marker); return {element,marker};
});
function arrangeControls() {
 for (const {element,marker} of dockedControls) {
  if (mobileScreen.matches) $('#dock-actions').append(element);
  else marker.after(element);
 }
}
function setListOpen(open) {
 $('#shelf-list').classList.toggle('list-open',open);
 $('#toggle-list').setAttribute('aria-expanded',String(open));
 $('#list-toggle-label').textContent = open ? '閉じる' : '開く';
}
$('#toggle-list').onclick = () => {
 const open = !$('#shelf-list').classList.contains('list-open'); setListOpen(open);
 if (!open) window.scrollTo({top:0,behavior:'smooth'});
};
$('#quick-list').onclick = () => { setListOpen(true); $('#shelf-list').scrollIntoView({block:'start',behavior:'smooth'}); };
$('#quick-export').onclick = () => $('#export').click();
$('nav a[href="#shelf-list"]').onclick = event => { event.preventDefault(); setListOpen(true); $('#shelf-list').scrollIntoView({block:'start',behavior:'smooth'}); };
$('nav a[href="#scanner"]').onclick = event => { event.preventDefault(); setListOpen(false); window.scrollTo({top:0,behavior:'smooth'}); };
mobileScreen.addEventListener('change',arrangeControls);
arrangeControls(); render(); updateButton();
