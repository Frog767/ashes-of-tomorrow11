/* Same test suite runs in the browser and Node; no dependencies. */
(function(root){
'use strict';
function run(e){
 const results=[];let transitions=0;
 const assert=(v,m='assertion failed')=>{if(!v)throw Error(m);};
 const eq=(a,b)=>assert(JSON.stringify(a)===JSON.stringify(b),`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
 function test(name,fn){try{fn();results.push({name,ok:true});}catch(err){results.push({name,ok:false,error:String(err.message||err)});}}
 function step(s,i){const r=e.transition(s,i,s.revision);assert(r.ok,`rejected ${s.scene} choice ${i}: ${r.reason}`);transitions++;assert(r.state.minutes>s.minutes,'time did not advance');eq(r.state.revision,s.revision+1);e.validate(r.state);return r.state;}
 const sequence=(s,...choices)=>choices.reduce(step,s);
 test('Day 1 initial state and separate packs',()=>{let s=e.createGame(1,1);eq(s.minutes,0);eq(e.packWeight(s,'layken'),200);eq(e.packWeight(s,'kirsty'),0);eq(s.trust,85);e.validate(s);});
 test('Day 62 chapter fixture contains equipment',()=>{let s=e.createGame(62,1);assert(s.minutes>61*1440);assert(s.packs.kirsty.some(i=>i.id==='dressing'));e.validate(s);});
 test('Same seed and choices replay identically',()=>{let a=e.createGame(1,42),b=e.createGame(1,42);for(let i of [1,0,0,0,0,2,2]){a=step(a,i);b=step(b,i);}eq(a,b);});
 test('Transition does not mutate original state',()=>{let s=e.createGame(1,1),before=JSON.stringify(s);step(s,0);eq(JSON.stringify(s),before);});
 test('Stale, invalid and duplicate revisions do not advance',()=>{let s=step(e.createGame(1,1),0);for(const [i,r] of [[0,0],[4,1],[-1,1],[0.5,1]]){let out=e.transition(s,i,r);assert(!out.ok);eq(out.state,s);}});
 test('Pantry can only be emptied once',()=>{let s=sequence(e.createGame(1,1),1,0,1);assert(e.sceneOptions(s)[0].disabled);assert(!e.transition(s,0,s.revision).ok);});
 test('Separate pack capacity and globally unique IDs',()=>{let s=e.createGame(1,1);assert(!e.add(s,'layken',e.objectItem('heavy','Heavy',25000)));assert(!e.add(s,'kirsty',e.objectItem('heavy','Heavy',15001)));assert(!e.add(s,'kirsty',e.objectItem('knife','Duplicate',1)));assert(e.add(s,'kirsty',e.objectItem('max','Full pack',15000)));eq(e.packWeight(s,'kirsty'),15000);});
 test('Dog portions consumed independently',()=>{let s=e.createGame(62,1),before=s.dogs.bella.fedAt,w=e.packWeight(s,'kirsty');assert(e.feedDog(s,'ziggy'));eq(s.dogs.bella.fedAt,before);eq(e.packWeight(s,'kirsty'),w-400);assert(e.feedDog(s,'bella'));assert(!e.feedDog(s,'bella'));eq(e.packWeight(s,'kirsty'),w-800);});
 test('Lost dog cannot consume food remotely',()=>{let s=e.createGame(62,1);s.dogs.bella.lost=true;let w=e.packWeight(s,'kirsty');assert(!e.feedDog(s,'bella'));eq(e.packWeight(s,'kirsty'),w);});
 test('Rain exposure tracks each adult separately',()=>{let s=e.createGame(62,1);for(let i=0;i<3;i++)e.weatherAdvance(s,'HEAVY RAIN',10,{layken:false,kirsty:true});eq(s.people.layken.hp,90);eq(s.people.kirsty.hp,100);assert(s.people.layken.traumas.includes('HYPOTHERMIA'));});
 test('Bleeding persists and dead player cannot act',()=>{let s=e.createGame(1,1);e.trauma(s,'layken','Deep arm wound',90,1);e.weatherAdvance(s,'CLEAR',30,true);eq(s.people.layken.hp,0);assert(!e.transition(s,0,s.revision).ok);});
 test('Dressing and trust consequences at the gate',()=>{let s=sequence(e.createGame(62,1),1,0,0);eq(s.scene,'ute-treated');eq(s.trust,90);assert(!s.packs.kirsty.some(i=>i.id==='dressing'));eq(s.people.kirsty.hp,100);});
 test('Refusing help closes encounter and changes trust',()=>{let s=step(e.createGame(62,1),2);eq(s.trust,78);eq(s.encounter,null);});
 test('Farm cache cannot respawn',()=>{let s=sequence(e.createGame(1,1),2,0,0,0,0,2,2,0,0,0);eq(s.scene,'farm-arrival');s=step(s,0);assert(e.sceneOptions(s)[0].disabled);});
 test('JSON save round trip and legacy migration',()=>{let s=step(e.createGame(1,1),0);eq(JSON.parse(JSON.stringify(s)),s);e.validate(JSON.parse(JSON.stringify(s)));let old=e.createGame(62,1);old.version=1;delete old.history;e.validate(e.migrate(old));});
 test('Seeded random campaigns preserve invariants',()=>{let seen=new Set();for(let seed=1;seed<=80;seed++){let s=e.createGame(seed%2?1:62,seed),r=seed;for(let i=0;i<90&&s.people.layken.hp>0;i++){seen.add(s.scene);let options=e.sceneOptions(s).map((o,j)=>o.disabled?-1:j).filter(j=>j>=0);r=(Math.imul(r,1664525)+1013904223)>>>0;s=step(s,options[r%options.length]);}}assert(seen.size>=30,`only ${seen.size} scenes covered`);});
 return {build:e.BUILD,total:results.length,passed:results.filter(r=>r.ok).length,transitions,results};
}
if(typeof module!=='undefined'&&module.exports){module.exports={run};if(require.main===module){const report=run(require('./game.js'));console.log(JSON.stringify(report,null,2));if(report.passed!==report.total)process.exitCode=1;}}else root.AshesTests={run};
})(typeof window==='undefined'?globalThis:window);
