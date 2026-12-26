// node tests/resident-chapters.cjs
const assert=require('node:assert/strict');
const data=new Map();
global.window={ClawCloud:{account:{id:'high'}},ClawTown:{storage:{
  get:key=>data.get(key),set:(key,value)=>data.set(key,{...value})
}}};
function reload(){
  delete require.cache[require.resolve('../js/residents.js')];
  return require('../js/residents.js');
}
let {cast,draw,chooseChapter}=reload();
const ids=Object.keys(cast),lookup=new Map();
for(const [id,v] of Object.entries(cast)){
  assert.equal(v.lines.length,20);
  assert.deepEqual(v.castle.map(a=>a.length),[2,2,2]);
  for(const line of v.lines)lookup.set(line,0);
  v.castle.forEach((pair,i)=>pair.forEach(l=>lookup.set(l,i+1)));
}
assert.equal(lookup.size,468);
for(const [id,index,stage] of [['villager_01',5,1],['villager_03',4,1],['villager_05',10,3],['villager_14',11,2]]){
  lookup.set(cast[id].lines[index],stage);
}
for(const [stage,first,second,expected] of [
  [1,3,3,[100,0,0]],[3,2,0,[100,0,0]],[2,3,3,[40,60,0]],
  [3,3,2,[40,60,0]],[3,3,3,[20,30,50]]
]){
  const counts=[0,0,0];
  for(let i=0;i<100;i++)counts[chooseChapter(stage,{first,second},i/100)-1]++;
  assert.deepEqual(counts,expected);
}
const random=Math.random;
try{
  Math.random=()=>.8;
  // Start above all thresholds, save after every tap, switch speakers.
  for(let i=0;i<25;i++){
    const line=draw(ids[i%18],33);
    assert.equal(lookup.get(line),i%4?0:i<12?1:i<24?2:3);
    draw=reload().draw;
  }
  window.ClawCloud.account.id='other';
  assert.equal(lookup.get(draw(ids[0],50)),1);
  window.ClawCloud.account.id='high';
  Math.random=()=>.1;
  let repeats=0;
  for(let i=0;i<40;i++)if(lookup.get(draw(ids[2],33))===1)repeats++;
  assert.equal(repeats,10);
  Math.random=()=>.8;
  assert.equal(data.get('residentStory:v1:user:high').second,3);
  for(const [level,ceiling,spacing] of [[null,0,0],[10,0,0],[11,1,8],[12,1,7],[13,2,6],[14,2,5],[15,3,4],[50,3,4]]){
    window.ClawCloud.account.id='test-'+level;
    for(let n=0;n<168;n++){
      const chapter=lookup.get(draw(ids[n%18],level));
      assert(chapter<=ceiling);
      assert.equal(chapter>0,!!spacing&&n%spacing===0);
    }
  }
  window.ClawCloud.account=null;
  window.ClawTown.storage={get(){throw Error()},set(){throw Error()}};
  assert.equal(lookup.get(draw(ids[0],33)),1);
}finally{Math.random=random;delete global.window}
console.log('PASS: 468 lines, weighted chapters, level gates, cadence, restart, account isolation, replay');
