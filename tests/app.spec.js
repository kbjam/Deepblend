import { test, expect } from '@playwright/test';
import bwip from 'bwip-js';
import fs from 'node:fs/promises';
const base = 'http://127.0.0.1:3000';
const key = 'scanly-inspection-v1';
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
 for(let n=1;n<=4;n++) { await upload(page,'4901234567894','ean13'); await expect(page.locator('#count')).toHaveText(String(n)); }
 await expect(page.locator('#judge')).toBeDisabled();
 await reference(page,'4901234567894');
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
 for(const code of ['001234','001234','1234','001234']) await upload(page,code);
 await reference(page,'001234');await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('NG');
 await expect(page.locator('#judgment-result')).toContainText('1 / 4');
 await expect(page.locator('.mismatch-row .shelf-code')).toHaveText('1234');
 const csv=await downloadCsv(page);expect(csv).toContain('"不一致","NG"');
 await page.getByRole('button',{name:'3個目の箱を削除'}).click();
 await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
 expect(await downloadCsv(page)).not.toContain('"NG"');
 await page.locator('#judge').click();await expect(page.locator('#judgment-result strong')).toHaveText('OK');
 await reference(page,'1234');await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
 await page.locator('#judge').click();await expect(page.locator('#judgment-result')).toContainText('3 / 3');
 await page.locator('#clear-reference').click();await expect(page.locator('#judge')).toBeDisabled();
 await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
});

test('空リスト・照合用なしでは判定できない。追加・再読み込み・棚リセットで判定をやり直す',async({page})=>{
 await page.goto(base);await imageMode(page);
 await expect(page.locator('#judge')).toBeDisabled();await expect(page.locator('#export')).toBeDisabled();
 await reference(page,'ABC');await expect(page.locator('#judge')).toBeDisabled();
 await page.locator('#shelf-target').click();await upload(page,'ABC');await page.locator('#judge').click();
 await expect(page.locator('#judgment-result strong')).toHaveText('OK');
 await upload(page,'ABC');await expect(page.locator('#judgment-result strong')).toHaveText('未判定');
 await page.locator('#judge').click();await page.reload();
 await expect(page.locator('#count')).toHaveText('2');await expect(page.locator('.reference-value')).toHaveText('ABC');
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
  const items=Array.from({length:250},(_,i)=>({id:String(i),value:'A',format:'QR_CODE',time:Date.now()}));
  items[0].value='WRONG';localStorage.setItem(key,JSON.stringify({items,reference:{id:'ref',value:'A',format:'QR_CODE',time:Date.now()}}));
 },{key});
 await page.reload();await expect(page.locator('#count')).toHaveText('250');
 await imageMode(page);await upload(page,'A');await expect(page.locator('#count')).toHaveText('251');
 await page.locator('#judge').click();await expect(page.locator('#judgment-result')).toContainText('1 / 251');
 await expect(page.locator('.mismatch-row .shelf-code')).toHaveText('WRONG');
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
 await mockCamera(page,'SAME');await page.goto(base);
 await expect(page.locator('#count')).toHaveText('0');
 for(const n of [1,2]){
  await page.getByRole('button',{name:'箱を1個スキャン',exact:true}).click();await expect(page.locator('#count')).toHaveText(String(n));
  await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
 }
 await page.waitForTimeout(2800);await expect(page.locator('#count')).toHaveText('2');
 await page.locator('#reference-target').click();await page.getByRole('button',{name:'照合用をスキャン',exact:true}).click();
 await expect(page.locator('.reference-value')).toHaveText('SAME');await expect(page.locator('#count')).toHaveText('2');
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
