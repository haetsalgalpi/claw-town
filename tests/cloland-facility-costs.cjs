const assert = require('node:assert/strict');
const K = require('../js/cloland-shop-core.js');
const C = require('../js/cloland-shop-config.js');
function blocked(s,id) {
  const before=structuredClone(s);
  assert.equal(K.upgradeFurniture(s,id).ok,false);
  assert.deepEqual(s,before);
}
blocked(K.create('early',1),'door');
for(const id of Object.keys(C.furniture)) {
  for(let lv=1;lv<=49;lv++) {
    const s=K.create('late',1);
    s.furn[id]=lv;
    s.supply={receipts:10};
    const bill=K.furnitureQuote(s,id);
    assert.equal(bill.receipts,1+Math.floor(lv/10));
    assert.equal(Object.keys(bill.mats).length,2);
    s.coins=bill.coins-1;
    blocked(s,id);
    s.coins++;
    s.supply.receipts=bill.receipts-1;
    blocked(s,id);
    s.supply.receipts++;
    for(const [key,need] of Object.entries(bill.mats)){
      s.mats[key]=need-1;
      blocked(s,id);
      s.mats[key]++;
    }
    assert.ok(K.upgradeFurniture(s,id).ok);
    assert.equal(s.coins,0);
    assert.equal(s.supply.receipts,0);
    for(const key of Object.keys(bill.mats)) assert.equal(s.mats[key],0);
    assert.equal(s.furn[id],lv+1);
  }
  const max=K.create('late',1);
  max.supply={receipts:100};
  blocked(max,id);
}
const locked=K.create('early',1);
locked.supply={receipts:10};
blocked(locked,'glass');
console.log('Facility costs OK');
