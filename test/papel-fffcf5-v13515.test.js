const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');
const css=fs.readFileSync(__dirname+'/../styles.css','utf8');
test('papel #FFFCF5 sem bege/creme',()=>{assert.match(css,/--fundo-papel:#FFFCF5/);assert.doesNotMatch(css,/#FFF8EC|#FBE5BF|#F3EDDC/i)});
