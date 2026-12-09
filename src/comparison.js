// Reference positions are 1-based and inclusive: characters 2 through 10.
export function extractReference(value) {
 const characters = Array.from(value);
 const segment = characters.slice(1,10).join('');
 const reason = characters.length < 10 ? '桁不足（10文字以上必要）'
  : !/^[A-Za-z0-9]{9}$/.test(segment) ? '照合する9文字に半角英数字以外を含む' : '';
 return {segment, valid:!reason, reason};
}

export function compareBox(boxValue, referenceValue) {
 const reference = extractReference(referenceValue);
 if (!reference.valid) return {ok:false,reference,matched:'',matchStart:null,reason:`照合用：${reference.reason}`};
 const index = boxValue.indexOf(reference.segment);
 const ok = index !== -1;
 const reason = ok ? '' : Array.from(boxValue).length < 9 ? '箱：桁不足（9文字以上必要）' : '箱データ内に照合用の9文字が含まれていません';
 return {ok,reference,matched:ok ? reference.segment : '',matchStart:ok ? Array.from(boxValue.slice(0,index)).length + 1 : null,reason};
}
