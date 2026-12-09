import { test, expect } from '@playwright/test';
import bwip from 'bwip-js';
import fs from 'node:fs/promises';
const base = 'http://127.0.0.1:3000';
const key = 'scanly-inspection-v1';
const boxCode = (digits='012345678') => `ABCDEF${digits}Z`;
const refCode = (digits='012345678') => `X${digits}Y`;
const png = (text,bcid='qrcode') => bwip.toBuffer(bcid === 'qrcode' ? {bcid,text,scale:5,padding:20} : {bcid,text,scale:4,height:25,padding:20});
async function upload(page,value,bcid) {
 await page.locator('#file-input').setInputFiles({name:'barcode.png',mimeType:'image/png',buffer:await png(value,bcid)});
 await expect(page.locator('#scan-status')).toHaveText('読み取り完了');
 await expect(page.locator('#start')).toBeEnabled();
}
async function imageMode(page) { await page.getByRole('tab',{name:'画像から読み取る'}).click(); }
async function reference(page,value) { await page.locator('#reference-target').click(); await upload(page,value); }
async function downloadCsv(page) {
 const download = page.waitForEvent('download'); await page.locator('#export').click();
 return fs.readFile(await (await download).path(),'utf8');
}

test('4箱を個別に登録し、判定ボタンで全件一致OK。照合用は箱に混ざらない',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base); await imageMode(page);
 for(let n=1;n<=4;n++) { await upload(page,`BOX00${n}012345678TAIL${n}`,'code128'); await expect(page.locator('#count')).toHaveText(String(n)); }
 await expect(page.locator('#judge')).toBeDisabled();
 await reference(page,refCode());
 await expect(page.locator('#count')).toHaveText('4');
 await expect(page.locator('#judgment-result')).toContainText('未判定');
 await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('OK');
 await expect(page.locator('#shelf-body .matched')).toHaveCount(4);
 const csv=await downloadCsv(page);
 expect(csv.split('\r\n')).toHaveLength(5);
 expect(csv).toContain('全体判定');expect(csv).toContain('"一致","OK"');expect(csv).not.toContain('blob:');
 await expect(page.locator('#file-input')).toHaveValue('');await expect(page.locator('#viewfinder img')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('body')).toHaveJSProperty('scrollWidth',390);
 await page.screenshot({path:'tests/mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1080});await page.screenshot({path:'tests/desktop.png',fullPage:true});
 expect(errors).toEqual([]);
});

test('1箱でも違えばNG。変更後は未判定に戻り、削除・再判定・照合用変更ができる',async({page})=>{
 await page.goto(base);await imageMode(page);
 for(const code of [boxCode(),'UVWXYZ012345678T',boxCode('012345679'),boxCode()]) await upload(page,code);
 await reference(page,refCode());await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('NG');
 await expect(page.locator('#judgment-result')).toContainText('1 / 4');
 await expect(page.locator('.mismatch-row .shelf-code')).toHaveText(boxCode('012345679'));
 const csv=await downloadCsv(page);expect(csv).toContain('"不一致","NG"');
 await page.getByRole('button',{name:'3個目の箱を削除'}).click();
 await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
 expect(await downloadCsv(page)).not.toContain('"NG"');
 await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText('OK');
 await reference(page,refCode('012345679'));await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
 await page.locator('#judge').click();await expect(page.locator('#judgment-result')).toContainText('3 / 3');
 await page.locator('#clear-reference').click();await expect(page.locator('#judge')).toBeDisabled();
 await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
});

test('空リスト・照合用なしでは判定できない。追加・再読み込み・棚リセットで判定をやり直す',async({page})=>{
 await page.goto(base);await imageMode(page);
 await expect(page.locator('#judge')).toBeDisabled();await expect(page.locator('#export')).toBeDisabled();
 await reference(page,refCode());await expect(page.locator('#judge')).toBeDisabled();
 await page.locator('#shelf-target').click();await upload(page,boxCode());await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('OK');
 await upload(page,boxCode());await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
 await page.locator('#judge').click();await page.reload();
 await expect(page.locator('#count')).toHaveText('2');await expect(page.locator('.reference-value')).toHaveText(refCode());
 await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
 page.on('dialog',dialog=>dialog.accept());await page.locator('#reset').click();
 await expect(page.locator('#count')).toHaveText('0');await expect(page.locator('.reference-value')).toHaveCount(0);
 await expect(page.locator('#judge')).toBeDisabled();
 expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key)).toEqual({items:[],reference:null});
});

test('200件を超えても全箱を保持し、古い履歴は棚に取り込まない',async({page})=>{
 await page.goto(base);
 await page.evaluate(({key})=>{
  localStorage.setItem('scanly-history',JSON.stringify([{id:'legacy',value:'OLD',format:'QR_CODE',time:Date.now()}]));
  const items=Array.from({length:250},(_,i)=>({id:String(i),value:'AAAAAA012345678',format:'QR_CODE',time:Date.now()}));
  items[0].value='AAAAAA112345678';localStorage.setItem(key,JSON.stringify({items,reference:{id:'ref',value:'R012345678',format:'QR_CODE',time:Date.now()}}));
 },{key});
 await page.reload();await expect(page.locator('#count')).toHaveText('250');
 await imageMode(page);await upload(page,boxCode());await expect(page.locator('#count')).toHaveText('251');
 await page.locator('#judge').click();await expect(page.locator('#judgment-result')).toContainText('1 / 251');
 await expect(page.locator('.mismatch-row .shelf-code')).toHaveText('AAAAAA112345678');
 await expect(page.locator('#shelf-body')).not.toContainText('OLD');
 const csv=await downloadCsv(page);expect(csv.split('\r\n')).toHaveLength(252);
});

async function mockCamera(page,code,delay=0) {
 const data='data:image/png;base64,'+(await png(code)).toString('base64');
 await page.addInitScript(({data,delay})=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
   const image=new Image();image.src=data;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,640,480);ctx.drawImage(image,150,70,340,340);
   const stream=canvas.captureStream(10);window.testTracks??=[];window.testTracks.push(...stream.getTracks());return stream;
  };
 },{data,delay});
}

test('カメラ1回につき箱1個。照合用のスキャンは分離され、全トラックが停止する',async({page})=>{
 await mockCamera(page,'0000000000000000');await page.goto(base);
 await expect(page.locator('#count')).toHaveText('0');
 for(const n of [1,2]){
  await page.getByRole('button',{name:'箱を1個スキャン',exact:true}).click();await expect(page.locator('#count')).toHaveText(String(n));
  await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
 }
 await page.waitForTimeout(2800);await expect(page.locator('#count')).toHaveText('2');
 await page.locator('#reference-target').click();await page.getByRole('button',{name:'照合用をスキャン',exact:true}).click();
 await expect(page.locator('.reference-value')).toHaveText('0000000000000000');await expect(page.locator('#count')).toHaveText('2');
 await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
 expect(await page.evaluate(()=>window.testTracks.every(track=>track.readyState==='ended'))).toBe(true);
 await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText('OK');
});

test('読み取り先を切り替えた後に古いカメラの結果を登録しない',async({page})=>{
 await mockCamera(page,'STALE',500);await page.goto(base);
 await page.getByRole('button',{name:'箱を1個スキャン',exact:true}).click();
 await page.locator('#reference-target').click();await page.waitForTimeout(1400);
 await expect(page.locator('#count')).toHaveText('0');await expect(page.locator('.reference-value')).toHaveCount(0);
 await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
});

test('読み取れないカメラは10秒で停止し、壊れた画像も再試行できる',async({page})=>{
 await page.addInitScript(()=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,640,480);return canvas.captureStream(10);
  };
 });
 await page.clock.install();await page.goto(base);
 await page.getByRole('button',{name:'箱を1個スキャン',exact:true}).click();await expect(page.locator('#scan-status')).toHaveText('スキャン中');
 await page.clock.fastForward(10001);await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
 await expect(page.locator('#count')).toHaveText('0');await imageMode(page);
 await page.locator('#file-input').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
 await expect(page.locator('#error')).toContainText('検出できません');await expect(page.locator('#start')).toBeEnabled();
});

test('保存容量不足でもリストを切り捨てず、警告してCSV保存できる',async({page})=>{
 await page.addInitScript(()=>{
  Storage.prototype.setItem=function(){throw new DOMException('Storage full','QuotaExceededError');};
 });
 await page.goto(base);await imageMode(page);await upload(page,'00123');
 await expect(page.locator('#count')).toHaveText('1');
 await expect(page.locator('#storage-warning')).toBeVisible();
 expect(await downloadCsv(page)).toContain('00123');
});

for (const outcome of ['OK','NG']) {
 test(`判定${outcome}の後に箱だけをクリアし、照合用を残して次の作業を開始できる`,async({page})=>{
  await page.goto(base);await imageMode(page);
  await upload(page,boxCode(outcome === 'OK' ? '012345678' : '112345678'));
  await reference(page,refCode());
  await expect(page.locator('#next-task')).toBeHidden();
  await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText(outcome);
  await page.locator('#next-task').click();
  await expect(page.locator('#count')).toHaveText('0');
  await expect(page.locator('.reference-value')).toHaveText(refCode());
  await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
  await expect(page.locator('#judge')).toBeDisabled();await expect(page.locator('#export')).toBeDisabled();
  await expect(page.locator('#next-task')).toBeHidden();
  await expect(page.locator('#shelf-target')).toHaveAttribute('aria-pressed','true');
  await page.reload();await expect(page.locator('#count')).toHaveText('0');
  await expect(page.locator('.reference-value')).toHaveText(refCode());
  await imageMode(page);await upload(page,boxCode());
  await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText('OK');
 });
}

test('短いデータ同士や英数字以外の照合文字はOKにならず、画面とCSVに理由を出す',async({page})=>{
 await page.goto(base);await imageMode(page);
 await upload(page,'SHORT');await reference(page,'SHORT');await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('NG');
 await expect(page.locator('.comparison-reason')).toContainText('桁不足');
 expect(await downloadCsv(page)).toContain('桁不足');
 await page.locator('#next-task').click();await upload(page,boxCode());
 await reference(page,'X012-45678Y');await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('NG');
 await expect(page.locator('.comparison-reason')).toContainText('照合用');
 await expect(page.locator('.comparison-reason')).toContainText('英数字以外');
 expect(await downloadCsv(page)).toContain('英数字以外');
});

test('英数字混在のバーコードを読み取り、9文字の一致・大文字小文字の違いを画面とCSVで判定する',async({page})=>{
 await page.goto(base);await imageMode(page);
 await upload(page,boxCode('0Ab12Cd34'),'code128');
 await upload(page,'UVWXYZ0Ab12Cd34OTHER','code128');
 await reference(page,refCode('0Ab12Cd34'));
 await expect(page.locator('#reference-body .comparison-preview code')).toHaveText('0Ab12Cd34');
 await expect(page.locator('.comparison-preview.invalid')).toHaveCount(0);
 await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText('OK');
 const csv=await downloadCsv(page);expect(csv).toContain('0Ab12Cd34');expect(csv).toContain('照合9文字');expect(csv).toContain('"一致","OK"');
 await reference(page,refCode('0ab12Cd34'));await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('NG');
 await expect(page.locator('#shelf-body .unmatched')).toHaveCount(2);
 expect(await downloadCsv(page)).toContain('"不一致","NG"');
});

for (const viewport of [{width:390,height:844},{width:375,height:667},{width:360,height:640},{width:320,height:568}]) {
 test(`スマートフォン${viewport.width}×${viewport.height}でスキャン→照合→判定→次へをスクロールせず操作できる`,async({page})=>{
  await page.setViewportSize(viewport);await mockCamera(page,'0000000000000000');await page.goto(base);
  async function checkWorkbench(){
   expect(await page.evaluate(()=>window.scrollY)).toBe(0);
   expect(await page.locator('body').evaluate(el=>el.scrollWidth)).toBe(viewport.width);
   const dock=await page.locator('#mobile-dock').boundingBox();
   for(const selector of ['#shelf-target','#reference-target','#viewfinder','#judgment-result']){
    const rect=await page.locator(selector).boundingBox();
    expect(rect.y,selector).toBeGreaterThanOrEqual(0);
    expect(rect.y+rect.height,selector).toBeLessThanOrEqual(dock.y);
   }
   const start=await page.locator('#start').boundingBox();
   expect(start.y).toBeGreaterThanOrEqual(dock.y);expect(start.y+start.height).toBeLessThanOrEqual(viewport.height);
  }
  await checkWorkbench();
  await page.locator('#start').click();await expect(page.locator('#dock-count')).toHaveText('1');
  await page.locator('#start').click();await expect(page.locator('#dock-count')).toHaveText('2');await checkWorkbench();
  await page.locator('#reference-target').click();expect(await page.evaluate(()=>window.scrollY)).toBe(0);
  await page.locator('#start').click();await expect(page.locator('.reference-summary code')).toHaveText('000000000');await checkWorkbench();
  await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText('OK');await checkWorkbench();
  await expect(page.locator('#next-task')).toBeInViewport();
  await page.screenshot({path:`tests/workbench-${viewport.width}.png`});
  const downloaded=page.waitForEvent('download');await page.locator('#quick-export').click();
  expect(await fs.readFile(await (await downloaded).path(),'utf8')).toContain('"一致","OK"');
  await page.locator('#next-task').click();await expect(page.locator('#dock-count')).toHaveText('0');
  await expect(page.locator('#shelf-target')).toHaveAttribute('aria-pressed','true');await checkWorkbench();
 });
}

test('モバイルのリストは必要時に開き、長いリストでも操作ボタンを使える',async({page})=>{
 await page.setViewportSize({width:375,height:667});await mockCamera(page,'0000000000000000');
 await page.goto(base);await page.evaluate(({key})=>{
  const items=Array.from({length:80},(_,i)=>({id:String(i),value:'ABCDEF012345678Z',format:'CODE_128',time:Date.now()}));
  localStorage.setItem(key,JSON.stringify({items,reference:{id:'ref',value:'X012345678Y',format:'CODE_128',time:Date.now()}}));
 },{key});await page.reload();
 await expect(page.locator('#shelf-list-content')).toBeHidden();
 await page.locator('#quick-list').click();await expect(page.locator('#shelf-list-content')).toBeVisible();
 const list=page.locator('.inspection-list .table-wrap');
 expect(await list.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
 await expect(page.locator('#start')).toBeInViewport();await expect(page.locator('#judge')).toBeInViewport();
 await page.locator('#start').click();await expect(page.locator('#dock-count')).toHaveText('81');
 await expect(page.locator('#shelf-list-content')).toBeHidden();
 expect(await page.evaluate(()=>window.scrollY)).toBe(0);
 await page.locator('#quick-list').click();
 await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('NG');
 await expect(page.locator('#judgment-result')).toBeInViewport();
 await expect(page.locator('#shelf-list-content')).toBeHidden();
 expect(await page.evaluate(()=>window.scrollY)).toBe(0);
 await expect(page.locator('#toast')).not.toHaveClass(/show/);
 await page.locator('#quick-list').click();
 await page.getByRole('button',{name:'1個目の箱を削除',exact:true}).click();await expect(page.locator('#dock-count')).toHaveText('80');
 await page.locator('#toggle-list').click();await expect(page.locator('#shelf-list-content')).toBeHidden();
 await page.setViewportSize({width:1024,height:768});
 await expect(page.locator('#shelf-list-content')).toBeVisible();await expect(page.locator('.action-row #start')).toBeVisible();
});

test('箱の位置を問わず9文字が含まれればOK、画面とCSVの一致位置も正しい',async({page})=>{
 const values=['0Ab12Cd34','Z0Ab12Cd34END','PREFIX0Ab12Cd34','LONGER-BOX-PREFIX-0Ab12Cd34TAIL'];
 await page.goto(base);await imageMode(page);
 for(const value of values)await upload(page,value,'code128');
 await reference(page,'X0Ab12Cd34REFERENCE');
 await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
 await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText('OK');
 await expect(page.locator('#shelf-body .matched')).toHaveCount(4);
 const cells=page.locator('#shelf-body .comparison-preview');
 for(const [index,position] of [1,2,7,19].entries()){
  await expect(cells.nth(index).locator('code')).toHaveText('0Ab12Cd34');
  await expect(cells.nth(index)).toContainText(`${position}文字目から一致`);
 }
 const csv=await downloadCsv(page);
 expect(csv).toContain('一致開始位置');expect(csv).not.toContain('7〜15文字目');
 for(const position of [1,2,7,19]) expect(csv).toContain(`"${position}","一致","OK"`);
});

test('9文字を含まない箱が1個あればNG。後から同じ箱に別位置で含まれていても見つける',async({page})=>{
 await page.goto(base);await imageMode(page);
 await upload(page,'012345678');await upload(page,'PREFIX0123-45678END');
 await reference(page,'X012345678');await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('NG');
 await expect(page.locator('#judgment-result')).toContainText('1 / 2');
 await expect(page.locator('.mismatch-row .shelf-code')).toHaveText('PREFIX0123-45678END');
 await expect(page.locator('.comparison-reason')).toContainText('含まれていません');
 expect(await downloadCsv(page)).toContain('含まれていません');
 await page.getByRole('button',{name:'2個目の箱を削除'}).click();
 await page.locator('#shelf-target').click();await upload(page,'WRONG-FIRST-000000000-THEN-012345678');
 await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText('OK');
});
