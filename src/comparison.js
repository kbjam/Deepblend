// Positions in the specification are 1-based and inclusive.
export function extractComparison(value, kind) {
 const [start,end] = kind === 'box' ? [6,15] : [1,10];
 const segment = value.slice(start,end);
 const reason = value.length < end ? `桁不足（${end}文字以上必要）`
  : !/^[A-Za-z0-9]{9}$/.test(segment) ? '照合する9文字に半角英数字以外を含む' : '';
 return {segment, valid:!reason, reason};
}

export function compareBox(boxValue, referenceValue) {
 const box = extractComparison(boxValue,'box');
 const reference = extractComparison(referenceValue,'reference');
 const reason = !box.valid ? `箱：${box.reason}`
  : !reference.valid ? `照合用：${reference.reason}`
  : box.segment !== reference.segment ? '9文字が不一致' : '';
 return {ok:!reason, box, reference, reason};
}
