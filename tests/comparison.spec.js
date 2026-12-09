import { test, expect } from '@playwright/test';
import { extractReference, compareBox } from '../src/comparison.js';

test('照合用の2〜10文字目を取り出し、箱の先頭・途中・末尾・9文字だけでも一致する',()=>{
 const segment='0Ab12Cd34';
 expect(extractReference('X'+segment+'END').segment).toBe(segment);
 for(const [box,position] of [[segment,1],[segment+'END',1],['Z'+segment,2],['PREFIX'+segment+'END',7],['a'.repeat(40)+segment,41]]){
  const result=compareBox(box,'X'+segment+'END');
  expect(result.ok).toBe(true);expect(result.matched).toBe(segment);expect(result.matchStart).toBe(position);
 }
});
test('長い英数字列の一部や、記号を含む箱データ内でも連続した9文字を検索する',()=>{
 expect(compareBox('12301234567899','X012345678').ok).toBe(true);
 expect(compareBox('LOT/#:012345678;END','X012345678').ok).toBe(true);
 expect(compareBox('箱😀012345678','X012345678').matchStart).toBe(3);
 const multiple=compareBox('012345678-012345678','X012345678');
 expect(multiple.ok).toBe(true);expect(multiple.matchStart).toBe(1);
});
test('8文字のみ・飛び飛びの文字・1文字違い・大文字小文字違いは一致しない',()=>{
 for(const box of ['01234567','0123-45678','012 345678','112345678','012345679','nothing']){
  expect(compareBox(box,'X012345678').ok).toBe(false);
 }
 expect(compareBox('PREFIX0Ab12Cd34','X0ab12Cd34').ok).toBe(false);
});
test('先頭の0を保持し、短い照合用データや空文字が箱に含まれていてもNG',()=>{
 expect(compareBox('000000001','X000000001').ok).toBe(true);
 for(const reference of ['','X','X12345678']){
  const result=compareBox('PREFIX12345678END',reference);
  expect(result.ok).toBe(false);expect(result.reason).toContain('桁不足');expect(result.matchStart).toBeNull();
 }
 expect(compareBox('','X012345678').ok).toBe(false);
});
test('照合用の9文字の記号・空白・全角数字はNGで、空白除去や補正をしない',()=>{
 for(const segment of ['012 45678','０１２３４５６７８','012-45678']){
  const result=compareBox('PREFIX'+segment,'X'+segment);
  expect(result.ok).toBe(false);expect(result.reason).toContain('英数字以外');
 }
 expect(compareBox('012345678',' X012345678').ok).toBe(false);
});
test('英数字混在・英字のみの9文字を利用できる',()=>{
 for(const segment of ['0Ab12Cd34','AbCdEfGhI','abcdefghi','ABCDEFGHI']){
  expect(compareBox(segment,'X'+segment+'END').ok).toBe(true);
 }
});
