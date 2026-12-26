// node tests/resident-chapters.cjs
const assert=require('node:assert/strict');
const {cast,draw}=require('../js/residents.js');
const legacy={villager_01:[5,1],villager_03:[4,1],villager_05:[10,3],villager_14:[11,2]};
const seen=new Set(), ids=Object.keys(cast);
assert.equal(ids.length,18);
for(const id of ids){
  const {lines,castle}=cast[id];
  assert.equal(lines.length,20);
  assert.deepEqual(castle.map(a=>a.length),[2,2,2]);
  const [index,chapter]=legacy[id]||[];
  for(const [level,stage,spacing] of [[null,0,0],[10,0,0],[11,1,8],[12,1,7],[13,2,6],[14,2,5],[15,3,4],[50,3,4]]){
    draw(id,1);
    const ordinary=lines.filter((_,i)=>i!==index);
    const special=stage?[...castle[stage-1]]:[];
    if(stage===chapter)special.push(lines[index]);
    let previous;
    for(let i=0;i<168;i++){
      const l=draw(id,level);
      const expected=spacing&&i%spacing===0?special:ordinary;
      assert(expected.includes(l),id+' Lv.'+level+' '+l);
      assert.notEqual(l,previous);
      previous=l;seen.add(l);
    }
  }
}
assert.equal(seen.size,468);
draw(ids[0],10);
for(const [level,stage,interval] of [[11,1,8],[13,2,6],[15,3,4]]){
  for(let i=0;i<100;i++){
    const id=ids[i%18],v=cast[id],line=draw(id,level);
    const [index,chapter]=legacy[id]||[];
    const story=v.castle[stage-1].includes(line)||(chapter===stage&&v.lines[index]===line);
    assert.equal(story,i%interval===0);
  }
}
console.log('PASS: 468 unique lines, chapter boundaries, shared cadence');
