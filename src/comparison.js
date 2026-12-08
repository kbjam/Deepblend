// Positions in the specification are 1-based and inclusive.
export function extractComparison(value, kind) {
 const [start,end] = kind === 'box' ? [6,15] : [1,10];
 const digits = value.slice(start,end);
 const reason = value.length < end ? `桁不足（${end}文字以上必要）`
  : !/^[0-9]{9}$/.test(digits) ? '照合する9桁に数字以外を含む' : '';
 return {digits, valid:!reason, reason};
}

export function compareBox(boxValue, referenceValue) {
 const box = extractComparison(boxValue,'box');
 const reference = extractComparison(referenceValue,'reference');
 const reason = !box.valid ? `箱：${box.reason}`
  : !reference.valid ? `照合用：${reference.reason}`
  : box.digits !== reference.digits ? '9桁が不一致' : '';
 return {ok:!reason, box, reference, reason};
}
