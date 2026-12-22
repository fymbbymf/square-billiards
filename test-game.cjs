const fs=require('fs'),vm=require('vm');
const elements=new Map();
function el(id){if(!elements.has(id))elements.set(id,{value:id==='power'?'5':id==='mode'?'local':'',textContent:'',classList:{toggle(){}},addEventListener(){},getContext(){return {}},showModal(){},close(){}});return elements.get(id)}
const sandbox={document:{querySelectorAll(){return []},getElementById:el,addEventListener(){},body:{}},requestAnimationFrame(){},setTimeout(){return 1},clearTimeout(){},window:{addEventListener(){}},console,Math};
vm.createContext(sandbox);vm.runInContext(fs.readFileSync('renderer.js','utf8').replace(/^\uFEFF/,''),sandbox);vm.runInContext(fs.readFileSync('game.js','utf8').replace(/^\uFEFF/,''),sandbox);
function run(s){return vm.runInContext(s,sandbox)}
console.log('Initial balls:',run('balls.length'),'Square:',run('box.r-box.l===box.b-box.t'));
run('sound=false; angle=0; shoot(); for(let i=0;i<10000&&phase==="moving";i++){let m=physics(1/240);quiet=m?0:quiet+1/240;if(quiet>.18)settle()}');
console.log('After straight shot:',run('JSON.stringify({score,turn,phase,remaining:balls.length,free})'));
run('reset(); angle=-Math.PI/2; shoot(); for(let i=0;i<10000&&phase==="moving";i++){let m=physics(1/240);quiet=m?0:quiet+1/240;if(quiet>.18)settle()}');
console.log('After miss:',run('JSON.stringify({score,turn,phase,remaining:balls.length,free})'));
run('reset(); balls=[{x:800,y:320,vx:0,vy:0}]; hit=true; settle()');
console.log('End condition:',run('JSON.stringify({score,phase,remaining:balls.length})'));



run('reset(); balls=[{x:800,y:320,vx:0,vy:0},{x:500,y:320,vx:0,vy:0}]; cue.x=190; cue.y=320; hit=true; settle()');
if(run('turn!==1 || score[0]!==1 || free'))throw Error('Scoring must pass the turn');
run('shotStart=balls.map(b=>({...b})); hit=false; settle()');
if(run('turn!==0 || !free'))throw Error('Foul must pass the turn with ball in hand');
console.log('Turn switching and foul tests passed');

let pending;
sandbox.setTimeout=fn=>{pending=fn;return 1};
el('mode').value='ai';
const positions=new Set(),powers=new Set();
for(let i=0;i<12;i++){
 run('reset(); turn=1; free=true; scheduleAI()');
 if(!pending)throw Error('AI did not schedule');
 pending();pending=null;
 if(!run('phase==="moving" && canPlace(cue.x,cue.y)'))throw Error('Invalid AI free shot');
 positions.add(run('Math.round(cue.x)+","+Math.round(cue.y)'));
 powers.add(el('power').value);
}
if(positions.size<2)throw Error('AI positions did not vary');
console.log('AI free placement passed:',positions.size,'positions;',powers.size,'power levels');



if(!run('[[38,38],[600,370],[1162,702],[190,370]].every(([x,y])=>{const p=project(x,y),q=unproject(p.x,p.y);return Math.abs(q.x-x)<1e-6&&Math.abs(q.y-y)<1e-6})'))throw Error('Perspective mapping failed');
console.log('Perspective mapping passed');
