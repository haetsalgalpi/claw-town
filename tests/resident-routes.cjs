const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
// Run from repo root: node tests/resident-routes.cjs
const source=fs.readFileSync('js/residents.js','utf8'),current=require('../js/residents.js')
assert.equal(new Set(Object.values(current.cast).flatMap(v=>[...v.lines,...v.castle.flat()])).size,468)
const pins=[[76.5193,30.2026,26.7956,8.4254],[24.9309,35.6814,23.0663,6.4917],[75.0691,48.849,33.8398,9.6685],[20.2348,49.1252,27.4862,9.5764],[46.547,44.4291,24.8619,7.5967],[65.884,58.6096,31.768,9.3002],[26.3812,65.2394,15.4696,5.7551],[62.8453,91,48.6188,11.6]]
// Visiting doll paths from PR #50 at 4956ff8c, available before the two branches are merged.
const lanes=[{"id":"plaza","pts":[[42,50.6],[42.6,52],[42.1,53.5],[41.4,55],[39,55.7],[36.4,55.8],[35.6,55.2],[37.7,54.4],[40.6,54.3],[41.7,53.2],[41.6,51.6],[42,50.6]]},{"id":"road","pts":[[42,50.6],[42.5,52],[42,53.4],[41.2,54.8],[41,56.2],[39,57.2],[35.5,57.6],[31,57.8],[26,58],[21,58.2],[16,58.3],[12,58.5],[9.4,58.8],[7.8,60.2],[7.5,62.2],[7.5,64.4],[7.4,66.6],[7.6,68.4],[7.6,70],[7.9,71.3],[9.8,72.2],[12.5,73.3],[15.5,74.4],[18.6,75.5],[20.8,76.6],[22.2,77.9],[23.2,79.2]]},{"id":"field","pts":[[54,66.4],[62,67],[70,66.3],[78,66.9],[85,66.5]]},{"id":"lower","pts":[[28,77.4],[30.2,78.8],[30.6,80.4],[30.9,82],[30.2,83.6],[28.4,85],[26,86.4],[24,87.8],[23.2,89.4],[24.6,90.8],[27.2,92],[29.4,93.2]]}]
// Building labels (.map-pin span), widest of 320/390/412/580 px, and the marquee edge at the end of the scroll.
const labelsOnMap=[[70.5,29.1,82.6,31.3],[19.4,34.6,30.5,36.8],[66.3,47.7,83.9,50],[13.3,48,27.2,50.2],[41,43.3,52,45.6],[60.4,57.5,71.4,59.7],[16.1,64.1,36.7,66.4],[57.2,89.9,68.5,92.1]],marqueeTop=92.5
let visiting=false,active=true,ctx,assertions=0
function node(){return {style:{},children:[],matches:()=>false,closest:()=>null,querySelector:q=>q==='.dv-doll'?visiting:null,append(el){el.parent=this;this.children.push(el)},remove(){this.parent.children=this.parent.children.filter(x=>x!==this)},setAttribute(){},addEventListener(){}}}
const atlas=Object.assign(node(),{clientWidth:390,clientHeight:1170}),screen={querySelector:()=>atlas,classList:{contains:()=>active}}
ctx={Image:class{set src(s){this.url=s;this.onload()}get src(){return this.url}},clearTimeout,document:{head:node(),createElement:node,getElementById:()=>screen,addEventListener(){}},window:node(),matchMedia:()=>({...node(),matches:true}),MutationObserver:class{observe(){}},cancelAnimationFrame(){},requestAnimationFrame(){}}
vm.runInNewContext(source.replace('sync();\n})();','sync();globalThis.test={routes,place,get people(){return people},reroute,sync,labels};})();'),ctx)
let {routes,place,people,reroute,sync,labels}=ctx.test
const intersects=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]
function samples(points,n=50){let arr=[];for(let i=1;i<points.length;i++){let [x,y]=points[i-1],[u,v]=points[i];for(let k=0;k<=n;k++)arr.push([x+(u-x)*k/n,y+(v-y)*k/n])}return arr}
const occupied=lanes.flatMap(l=>samples(l.pts,8)).flatMap(([x,y])=>[[x-8,y-4.6,x+8,y],[x-15,y,x+15,y+2.1]])
for(const width of [320,390,580]){
 atlas.clientWidth=width;atlas.clientHeight=width*3
 for(visiting of [false,true,false]){
 reroute()
 for(let p of ctx.test.people)assert(routes().includes(p.route))
 let prior=[]
 for(const r of routes()){
 const footprints=[]
 for(let [x,y] of samples(r)){
 const bounds=[x-6.5,y-4.12,x+6.5,y+1.7]
 for(let [cx,b,w,h] of pins)assert(!intersects(bounds,[cx-w/2,b-h,cx+w/2,b]),JSON.stringify({x,y,cx,b}))
 for(const o of labelsOnMap)assert(!intersects(bounds,o),'label '+JSON.stringify({x,y,o}))
 assert(bounds[3]<=marqueeTop,'marquee '+y)
 if(visiting)assert(!occupied.some(o=>intersects(bounds,o)))
 assert(!prior.some(o=>intersects(bounds,o)))
 footprints.push(bounds);assertions++
 }
 prior.push(...footprints)
 for(let t=0;t<r.length-1;t+=.01){let p={t,route:r,dir:1,facing:1,dist:0,art:node(),b:node()};place(p,0);assert.match(p.art.style.transform,/^scaleX\(-?1\)$/)}
 }
 }
}
let seen=new Set()
for(let i=0;i<200;i++){
 active=false;sync();active=true;sync();people=ctx.test.people
 assert(people.length===3||people.length===4);assert.equal(new Set(people.map(p=>p.id)).size,people.length)
 for(let p of people){seen.add(p.id);assert.equal(p.b.children.length,['rina_sd','paco_sd','ethan_sd'].includes(p.id)?2:1)}
}
assert.equal(seen.size,18)
// A fourth resident leaves when dolls arrive, and nobody keeps a stale route.
for(let i=0;i<30;i++){visiting=false;active=false;sync();active=true;sync();visiting=true;reroute();people=ctx.test.people;assert.equal(people.length,3);people.forEach((p,k)=>assert.equal(p.route,routes()[k]))}
visiting=false
console.log('PASS',assertions,'positions, 200 entries, 18 characters, 468 unique lines')

for(const width of [320,390,580]){
  atlas.clientWidth=width;atlas.clientHeight=width*3;
  for(const [dx,dy,view,flip] of [[0,1,'front',1],[0,-1,'back',1],[1,0,'side',1],[-1,0,'side',-1],[2,-1,'back',1],[-4,1,'side',-1]]){
    for(let row=0;row<18;row++){
      for(let frame=0;frame<4;frame++){
        const p={route:[[50,50],[50+dx,50+dy]],t:.5,dir:1,dist:(frame+.1)*width*.013,art:node(),b:node(),row};
        place(p,0);
        assert.equal(p.view,view);
        assert.equal(p.art.style.transform,'scaleX('+flip+')');
        assert(p.art.style.backgroundImage.includes('residents-'+(view==='side'?'v2':view)+'.webp'));
        assert.equal(p.art.style.backgroundPosition,(frame*100/3)+'% '+(row*100/17)+'%');
        p.t=1;place(p,.05);assert.equal(p.dir,-1);
        assert.equal(p.view,view==='front'?'back':view==='back'?'front':'side');
        place(p,0);assert.equal(p.dir,-1);
      }
    }
  }
}
console.log('PASS 1296 direction and reversal checks');
