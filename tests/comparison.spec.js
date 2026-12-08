import { test, expect } from '@playwright/test';
import { extractComparison, compareBox } from '../src/comparison.js';

test('1文字目から数えて箱7〜15、照合用2〜10の9文字を比較し、前後は無視する',()=>{
 const result = compareBox('ABCDEF012345678SUFFIX','X012345678END');
 expect(result.ok).toBe(true);
 expect(result.box.segment).toBe('012345678');expect(result.reference.segment).toBe('012345678');
 expect(compareBox('UVWXYZ012345678','Y012345678').ok).toBe(true);
});
test('取り出す範囲の最初・最後の1桁の差もNG',()=>{
 for(const key of ['112345678','012345679']){
  expect(compareBox('ABCDEF'+key,'X012345678').ok).toBe(false);
  expect(compareBox('ABCDEF012345678','X'+key).ok).toBe(false);
 }
});
test('先頭の0を残し、空文字・桁不足同士が一致してもNG',()=>{
 expect(extractComparison('ABCDEF000000001','box').segment).toBe('000000001');
 for(const [box,reference] of [['',''],['ABCDEF12345678','X12345678'],['ABCDEF012345678','X12345678'],['ABCDEF12345678','X012345678']]){
  expect(compareBox(box,reference).ok).toBe(false);
  expect(compareBox(box,reference).reason).toContain('桁不足');
 }
});
test('照合範囲の記号・空白・全角数字を認めず、先に空白除去もしない',()=>{
 for(const key of ['012 45678','０１２３４５６７８','012-45678']){
  expect(compareBox('ABCDEF'+key,'X'+key).ok).toBe(false);
  expect(compareBox('ABCDEF012345678','X'+key).ok).toBe(false);
 }
 expect(compareBox(' ABCDEF012345678','X012345678').ok).toBe(false);
});

test('英数字混在・英字のみの9文字を受け付け、大文字と小文字を区別する',()=>{
 for(const segment of ['0Ab12Cd34','AbCdEfGhI','abcdefghi','ABCDEFGHI']){
  const result=compareBox('PREFIX'+segment+'SUFFIX','X'+segment+'END');
  expect(result.ok).toBe(true);expect(result.box.segment).toBe(segment);
 }
 expect(compareBox('PREFIX0Ab12Cd34','X0ab12Cd34').ok).toBe(false);
});
