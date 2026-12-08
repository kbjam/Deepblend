import { test, expect } from '@playwright/test';
import bwipjs from 'bwip-js';
import fs from 'node:fs/promises';
test('画像読み取り・履歴・フィルター・CSV・レスポンシブ', async ({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:3000');
 await expect(page.locator('h1')).toContainText('1件ずつ');
 await page.screenshot({path:'tests/desktop.png',fullPage:true});
 await page.getByRole('tab',{name:'画像から読み取る'}).click();
 const png=await bwipjs.toBuffer({bcid:'ean13',text:'4901234567894',scale:3,height:25,includetext:true,padding:20});
 await page.locator('#file-input').setInputFiles({name:'ean.png',mimeType:'image/png',buffer:png});
 await expect(page.locator('.result-value')).toHaveText('4901234567894');
 await expect(page.locator('#count')).toHaveText('1');
 await expect(page.locator('#file-input')).toHaveValue('');
 await expect(page.locator('#viewfinder img')).toHaveCount(0);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('scanly-history')));
 expect(Object.keys(saved[0]).sort()).toEqual(['format','id','time','value']);
 await page.reload();
 await expect(page.locator('#count')).toHaveText('1');
 await page.getByRole('button',{name:'QRコード',exact:true}).click();
 await expect(page.locator('#history-empty')).toContainText('該当する履歴がありません');
 await page.getByRole('button',{name:'すべて',exact:true}).click();
 await page.locator('#search').fill('no-match');
 await expect(page.locator('#history-empty')).toBeVisible();
 await page.locator('#search').fill('490');
 await expect(page.locator('#history-body tr')).toHaveCount(1);
 const downloadPromise=page.waitForEvent('download');
 await page.getByRole('button',{name:'CSVエクスポート'}).click();
 const download=await downloadPromise;
 const path=await download.path();const csv=await fs.readFile(path,'utf8');expect(csv).toContain('4901234567894');expect(csv).toContain('EAN_13');expect(csv).toContain('読み取り日時');expect(csv).not.toContain('blob:');expect(csv).not.toContain('data:image');
 await page.getByRole('tab',{name:'画像から読み取る'}).click();
 const qr=await bwipjs.toBuffer({bcid:'qrcode',text:'https://example.com/scanly',scale:4,padding:20});
 await page.locator('#file-input').setInputFiles({name:'qr.png',mimeType:'image/png',buffer:qr});
 await expect(page.locator('.result-value')).toHaveText('https://example.com/scanly');
 await page.locator('#search').fill('');
 await expect(page.locator('#history-body tr')).toHaveCount(2);
 await page.getByRole('button',{name:'使い方'}).click();await expect(page.locator('dialog')).toBeVisible();await page.getByRole('button',{name:'使ってみる'}).click();
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('body')).toHaveJSProperty('scrollWidth',390);
 await page.screenshot({path:'tests/mobile.png',fullPage:true});
 await page.locator('[data-delete]').first().click();await expect(page.locator('#count')).toHaveText('1');
 page.on('dialog',d=>d.accept());await page.getByRole('button',{name:'すべて削除'}).click();await expect(page.locator('#count')).toHaveText('0');
 await page.getByRole('tab',{name:'カメラで読み取る'}).click();await page.getByRole('button',{name:'スキャンする',exact:true}).click();await expect(page.locator('#error')).toBeVisible();
 expect(errors).toEqual([]);
});
test('カメラの開始・停止と画像エラー',async({browser})=>{
 const {chromium}=await import('@playwright/test');
 const fake=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 const page=await fake.newPage();await page.goto('http://127.0.0.1:3000');
 await page.getByRole('button',{name:'スキャンする',exact:true}).click();
 await expect(page.locator('#scan-status')).toHaveText('スキャン中');
 expect(await page.locator('video').evaluate(v=>v.srcObject.getVideoTracks()[0].readyState)).toBe('live');
 await page.getByRole('button',{name:'スキャンをキャンセル'}).click();
 expect(await page.locator('video').evaluate(v=>v.srcObject)).toBeNull();
 await page.getByRole('tab',{name:'画像から読み取る'}).click();
 await page.locator('#file-input').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
 await expect(page.locator('#error')).toContainText('バーコードを検出できませんでした');
 await expect(page.locator('#start')).toBeEnabled();await fake.close();
});

test('スキャンの操作ごとに1件だけ記録し、同じコードも再スキャンできる',async({page})=>{
 const barcode=await bwipjs.toBuffer({bcid:'qrcode',text:'one-scan-one-result',scale:7,padding:25});
 await page.addInitScript(async(data)=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   const image=new Image();image.src=data;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
   const context=canvas.getContext('2d');
   context.fillStyle='white';context.fillRect(0,0,640,480);context.drawImage(image,150,70,340,340);
   const stream=canvas.captureStream(10);
   window.testTracks??=[];window.testTracks.push(...stream.getTracks());
   return stream;
  };
 },'data:image/png;base64,'+barcode.toString('base64'));
 await page.goto('http://127.0.0.1:3000');
 await expect(page.locator('#count')).toHaveText('0');
 await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
 await page.getByRole('button',{name:'スキャンする',exact:true}).click();
 await expect(page.locator('.result-value')).toHaveText('one-scan-one-result');
 await expect(page.locator('#count')).toHaveText('1');
 await expect(page.locator('#scan-status')).toHaveText('読み取り完了');
 await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
 expect(await page.evaluate(()=>window.testTracks.every(track=>track.readyState==='ended'))).toBe(true);
 // Keep the same code available beyond the old 2.5s duplicate suppression window.
 await page.waitForTimeout(2800);
 await expect(page.locator('#count')).toHaveText('1');
 await page.getByRole('button',{name:'スキャンする',exact:true}).click();
 await expect(page.locator('#count')).toHaveText('2');
 await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
 expect(await page.evaluate(()=>window.testTracks.every(track=>track.readyState==='ended'))).toBe(true);
});

test('読み取れない場合も10秒でカメラを停止する',async({page})=>{
 await page.addInitScript(()=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,640,480);
   return canvas.captureStream(10);
  };
 });
 await page.clock.install();
 await page.goto('http://127.0.0.1:3000');
 await page.getByRole('button',{name:'スキャンする',exact:true}).click();
 await expect(page.locator('#scan-status')).toHaveText('スキャン中');
 await page.clock.fastForward(10001);
 await expect(page.locator('video')).toHaveJSProperty('srcObject',null);
 await expect(page.getByRole('button',{name:'スキャンする',exact:true})).toBeEnabled();
 await expect(page.locator('#count')).toHaveText('0');
 await expect(page.locator('#toast')).toContainText('もう一度スキャン');
});
