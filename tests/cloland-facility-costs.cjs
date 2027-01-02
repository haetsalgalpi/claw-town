const assert = require('node:assert/strict');
const K = require('../js/cloland-shop-core.js');
const C = require('../js/cloland-shop-config.js');
function blocked(s,id) {
  const before=structuredClone(s);
  assert.equal(K.upgradeFurniture(s,id).ok,false);
  assert.deepEqual(s,before);
}
assert.ok(K.upgradeFurniture(K.create('early',1),'door').ok);
let total=0;
for(const id of Object.keys(C.furniture)) {
  for(let lv=1;lv<=49;lv++) {
    const s=K.create('late',1);
    s.furn[id]=lv;
    s.supply={receipts:10};
    const bill=K.furnitureQuote(s,id);
    assert.equal(bill.receipts,({10:5,15:7,20:10,25:13,30:15,35:20,40:23,45:27,50:30})[lv+1]||0);
    total+=bill.receipts;
    assert.equal(Object.keys(bill.mats).length,2);
    s.coins=bill.coins-1;
    blocked(s,id);
    s.coins++;
    s.supply.receipts=bill.receipts;
    if (bill.receipts) {
      s.supply.receipts--;
      blocked(s,id);
      s.supply.receipts++;
    }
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
assert.equal(total,1350);
for (const {id} of C.products) {
  const s=K.create('late',1);
  s.prod[id]=1;
  s.coins=1000000;
  for(let lv=1;lv<50;lv++){
    const n=({10:2,20:4,30:6,40:8,50:10})[lv+1]||0;
    s.supply={receipts:0};
    if(n){
      const before=structuredClone(s);
      assert.equal(K.upgradeProduct(s,id).ok,false);
      assert.deepEqual(s,before);
      s.supply.receipts=n;
    }
    assert.ok(K.upgradeProduct(s,id).ok);
    assert.equal(s.supply.receipts,0);
    total+=n;
  }
}
assert.equal(total,2070);
console.log('OK',total);
