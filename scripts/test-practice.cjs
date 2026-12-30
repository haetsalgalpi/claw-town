// Offline account and legacy mail fixtures. No RPC calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
require('../js/workshop-data.js');
const state = {}, owned = {}, bed = 'cozy_first_bed';
let added = 0;
const env = {
  WorkshopData,
  ClawCloud: {account:{id:'one'}},
  ClawTown: {game:{state}, storage:{}},
  MyRoom: {state:{owned}, absorbOwned(ids) {
    for (const id of ids) if (!owned[id]) {
      added++;
      owned[id] = true;
    }
  }},
  document: {readyState:'loading', addEventListener(){}, querySelector(){ return null; }},
  setInterval(){}
};
env.window = env;
const source = name => fs.readFileSync(require.resolve('../js/'+name+'.js'),'utf8');
vm.runInNewContext(source('workshop-practice'),env);
vm.runInNewContext(source('mailbox').replace('window.ClawMail = {','window.ClawMail = {eligibleFurniture,'),env);
const mail = () => env.ClawMail.eligibleFurniture([bed,'acorn_lamp','citizen_certificate']);
const restore = env.WorkshopPractice.reconcile;
state.residentTour = {workshopWelcome:true};
assert.deepEqual(mail(),['acorn_lamp']);
state.residentTour = null;
assert.deepEqual(mail(),[bed,'acorn_lamp']);
state.workshopTour = {owner:'one',granted:true};
restore();
restore();
assert.deepEqual(mail(),['acorn_lamp']);
assert.equal(added,1);
delete owned[bed];
env.ClawCloud.account.id='two';
restore();
assert(!owned[bed]);
env.MyRoom.absorbOwned(mail());
state.workshopTour.owner='two';
restore();
assert.equal(added,3);
assert.deepEqual(mail(),['acorn_lamp']);
assert(!Object.values(WorkshopData.sets).flat().some(p=>p.id===bed));
console.log('PASS pending mail, existing bed, interrupted grant, account switch, season exclusions');
