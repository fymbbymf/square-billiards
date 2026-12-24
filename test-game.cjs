const fs=require('fs'),vm=require('vm');
const assert=require('node:assert/strict');
const elements=new Map();
function el(id){
 if(!elements.has(id))elements.set(id,{
  value:id==='power'?'5':id==='mode'?'local':'',textContent:'',
  classList:{toggle(){},add(){},remove(){}},parentElement:{classList:{toggle(){}}},
  listeners:{},addEventListener(type,fn){this.listeners[type]=fn},
  getBoundingClientRect(){return {left:20,top:60,width:this.width/2,height:this.height/2}},
  style:{},setAttribute(){},setPointerCapture(){},focus(){},getContext(){return {}},showModal(){},close(){}
 });
 return elements.get(id)
}
const html=fs.readFileSync('index.html','utf8');
const bgm=el('bgm');
assert.match(html,/<audio\b[^>]*id="bgm"[^>]*src="cafe-by-the-cue-ball\.m4a"[^>]*>/);
assert.doesNotMatch(html,/<audio\b[^>]*\bloop\b/);
assert.ok(fs.statSync('cafe-by-the-cue-ball.m4a').size>0);
Object.assign(bgm,{
 paused:true,currentTime:0,plays:0,
 play(){this.paused=false;this.plays++;return Promise.resolve()},
 pause(){this.paused=true}
});
Object.defineProperty(bgm,'ended',{get(){return this.currentTime>=187}});
assert.doesNotMatch(html,/id="finishSetup"|完成設置|id="confirmRemoval"|確認拆除/);
for(const [id,label] of Object.entries({
 rectTool:'方塊',circleTool:'圓形',skipSetup:'不設置',removeTool:'拆除障礙物'
})){
 const button=html.match(new RegExp('<button\\b[^>]*\\bid="'+id+'"[^>]*>([\\s\\S]*?)</button>'));
 assert.ok(button && button[1].replace(/<[^>]*>|\s/g,'').includes(label),'Missing menu option '+label);
}
const tableTag=html.match(/<canvas\b[^>]*id="table"[^>]*>/)[0];
for(const attr of ['width','height'])el('table')[attr]=Number(tableTag.match(new RegExp(attr+'="([0-9]+)"'))[1]);
const sandbox={document:{querySelectorAll(){return []},querySelector(){return null},getElementById:el,addEventListener(){},body:{}},requestAnimationFrame(){},setTimeout(){return 1},clearTimeout(){},window:{addEventListener(){}},console,Math:Object.create(Math)};
const documentEvents=new Map();
sandbox.document.addEventListener=(type,fn)=>{
 if(!documentEvents.has(type))documentEvents.set(type,[]);
 documentEvents.get(type).push(fn);
};
vm.createContext(sandbox);
for(const [,src] of html.matchAll(/<script src="([\w.-]+\.js)(?:\?[^"]*)?"/g)){
 vm.runInContext(fs.readFileSync(src,'utf8'),sandbox,{filename:src});
}
function run(s){return vm.runInContext(s,sandbox)}
assert.ok(run('phase==="dice"&&diceState==="ready"'));
assert.equal(bgm.plays,1,'Start music on load before any interaction or dice roll');
function clickPage(){for(const fn of documentEvents.get('click'))fn({target:sandbox.document.body})}
clickPage();clickPage();
assert.equal(bgm.plays,1);
assert.ok(!bgm.paused&&bgm.volume>0&&bgm.volume<1);
function withRandom(random,fn){
 sandbox.Math.random=random;
 try{return fn()}finally{delete sandbox.Math.random}
}
function assertMenu(){
 assert.equal(el('setup').hidden,false);
 assert.ok(run('opening && obstacleTool==="menu"'));
 assert.equal(el('shoot').disabled,true);
}
function assertAiming(){
 assert.equal(el('setup').hidden,true);
 assert.ok(run('!obstacleTool && phase==="aim" && !free'));
 assert.equal(el('shoot').disabled,false);
}
function finishRoll(a,b){
 const rolls=[a,b];
 sandbox.Math.random=()=> (rolls.shift()-.5)/6;
 try{run('advanceOpening(1)')}finally{delete sandbox.Math.random}
 assert.equal(rolls.length,0);
 assert.deepEqual(Array.from(run('diceValues')),[a,b]);
 run('advanceOpening(2)');
}
function startMatch(mode,starter){
 el('mode').value=mode;
 el('mode').onchange();
 assert.ok(run('phase==="dice" && firstPlayer===null && !setupStep && !obstacles.length'));
 assert.equal(el('diceCard').hidden,false);
 el('rollDice').onclick();
 finishRoll(starter?1:6,starter?6:1);
 assert.equal(run('firstPlayer'),starter);
 assert.equal(run('turn'),starter);
 assert.equal(el('diceCard').hidden,true);
}
function resetWithoutObstacles(){
 startMatch('local',0);
 for(let i=0;i<4;i++){
  assertMenu();
  assert.equal(run('turn'),i%2);
  el('skipSetup').onclick();
 }
 assertAiming();
}
assert.ok(run('phase==="dice" && diceState==="ready"'));
run(`
 function checkRack(expected){
  if(balls.length<30||balls.length>40||balls.length!==expected||!canPlace(cue.x,cue.y))throw Error('Invalid rack or cue position');
  for(const [j,b] of balls.entries()){
   if(zoneClearance(b)<R)throw Error('Ball outside '+zone.shape.name);
   for(const other of balls.slice(0,j)){
    if(Math.hypot(b.x-other.x,b.y-other.y)<2*R)throw Error('Overlapping balls');
    const p=project(b.x,b.y), q=project(other.x,other.y);
    if(Math.hypot(p.x-q.x,p.y-q.y)<ballRadius(b.y)+ballRadius(other.y))throw Error('Overlapping projected balls');
   }
  }
 }
 for(let i=0;i<100;i++){
  const previous=zone.shape;
  reset();
  if(zone.shape===previous||$("zoneName").textContent!==zone.shape.name)throw Error('New frame not displayed');
  checkRack(+$("initialCount").textContent);
  if(balls.some(b=>b.red))throw Error('Red balls drawn before the opening player is known');
 }
`);
assert.equal(run('zoneShapes.length'),6);
for(let i=0;i<6;i++){
 resetWithoutObstacles();
 run('zone=createZone(zoneShapes['+i+']);updateZoneDisplay()');
 for(let count=30;count<=40;count++){
  let first=true;
  withRandom(()=>{if(!first)return Math.random();first=false;return (count-30+.5)/11},
   ()=>run('balls=rackBalls();checkRack('+count+')'));
 }
 run(`{
  const area=zone.radius?Math.PI*zone.radius**2:zone.points.reduce((sum,a,i,points)=>{
   const b=points[(i+1)%points.length];
   return sum+(a.x*b.y-a.y*b.x)/2;
  },0);
  if(Math.abs(area-240**2)>1e-6||!inside(zone))throw Error('Unexpected frame geometry');
  for(const b of balls)for(let j=0;j<12;j++){
   const e={x:Math.cos(j*Math.PI/6),y:Math.sin(j*Math.PI/6)};
   e.d=zoneExitDistance(b,e.x,e.y);
   const edge={x:b.x+e.x*e.d,y:b.y+e.y*e.d};
   if(!inside(edge)||inside({x:edge.x+.01*e.x,y:edge.y+.01*e.y}))throw Error('Invalid AI exit');
  }
  const corner={x:zone.l+12,y:zone.t+12,vx:0,vy:0};
  if(!canPlace(corner.x,corner.y)||canPlace(zone.x,zone.y))throw Error('Invalid free ball region');
  // Place a circular obstacle just inside and just outside the two-unit buffer
  // at a sloping side or on the curved boundary, away from the axis extrema.
  const side=zone.edges.find(e=>Math.abs(e.nx*e.ny)>.1);
  const nx=side?side.nx:Math.SQRT1_2,ny=side?side.ny:Math.SQRT1_2;
  const d=zoneExitDistance(zone,nx,ny);
  const bump=gap=>({type:'circle',x:zone.x+nx*(d+10+gap),y:zone.y+ny*(d+10+gap),hx:10,hy:10});
  if(!obstacleError(bump(1.9))||obstacleError(bump(2.1)))throw Error('Wrong obstacle clearance');
  for(const type of ['rect','circle']){
   if(obstacleError({...corner,type,hx:8,hy:8}))throw Error('Legal corner blocked');
   if(!obstacleError({type,x:zone.x,y:zone.y,hx:8,hy:8}))throw Error('Obstacle inside frame');
   if(!obstacleError({type,x:zone.x,y:zone.t-5,hx:8,hy:8}))throw Error('Obstacle crosses frame');
  }
  if(!obstacleError({type:'rect',x:zone.x-200,y:zone.y,hx:235,hy:6}))throw Error('Strip crosses frame');
  const current=zone;
  balls=[corner,{x:zone.x,y:zone.y,vx:0,vy:0}];hit=true;settle();
  if(score[0]!==1||balls.length!==1||turn!==1||zone!==current)throw Error('Corner score or frame changed');
  shotStart=balls.slice();cue.x=zone.x;cue.y=zone.t;hit=true;settle();
  if(!free||turn!==0||zone!==current)throw Error('Cue on line must foul without changing the frame');
 }`);
 // Constant random input exhausts rejection sampling and exercises the backup rack.
 withRandom(()=>0,()=>run('balls=rackBalls(40);checkRack(40)'));
}
console.log('All rack sizes 30–40 on six frames, 100 random racks, fallback racks, scoring, fouls, AI exits and obstacle edges passed');
resetWithoutObstacles();
run('sound=false; angle=0; shoot(); for(let i=0;i<10000&&phase==="moving";i++){let m=physics(1/240);quiet=m?0:quiet+1/240;if(quiet>.18)settle()}');
assert.ok(run('!opening && phase!=="moving"'));
console.log('After straight shot:',run('JSON.stringify({score,turn,phase,remaining:balls.length,free})'));
resetWithoutObstacles();
run('angle=-Math.PI/2; shoot(); for(let i=0;i<10000&&phase==="moving";i++){let m=physics(1/240);quiet=m?0:quiet+1/240;if(quiet>.18)settle()}');
assert.ok(run('turn===1 && free && balls.length===shotStart.length'));
console.log('After miss:',run('JSON.stringify({score,turn,phase,remaining:balls.length,free})'));
resetWithoutObstacles();
run('balls=[{x:zone.r+2*R,y:320,vx:0,vy:0}]; hit=true; settle()');
assert.ok(run('phase==="end" && score[0]===5'));
console.log('End condition:',run('JSON.stringify({score,phase,remaining:balls.length})'));
resetWithoutObstacles();
run('balls=[{x:zone.r+2*R,y:H/2,vx:0,vy:0},{x:W/2,y:H/2,vx:0,vy:0}]; cue.x=190; cue.y=320; hit=true; settle()');
if(run('turn!==1 || score[0]!==1 || free'))throw Error('Scoring must pass the turn');
run('shotStart=balls.map(b=>({...b})); hit=false; settle()');
if(run('turn!==0 || !free'))throw Error('Foul must pass the turn with ball in hand');
console.log('Turn switching and foul tests passed');
el('mode').value='practice';el('mode').onchange();el('skipSetup').onclick();
run('shoot();cue.x=zone.x;cue.y=zone.y;hit=true;settle()');
assert.ok(run('free && turn===0 && balls.length===shotStart.length'));
assert.match(el('hint').textContent,/請在白框外點選母球位置/);

let pending;
sandbox.setTimeout=fn=>{pending=fn;return 1};
sandbox.clearTimeout=()=>{pending=null};

// Draw once per shot. The cap is random, and neither pause nor the setup
// menu can be used to reroll the colours.
resetWithoutObstacles();
for(const [mode,turn,chance] of [['local',0,.05],['local',1,.05],['practice',0,.05],['ai',0,.05],['ai',1,.10]]){
 run('mode="'+mode+'";turn='+turn);
 const draws=[chance-.0001,chance,.8,.9];
 withRandom(()=>draws.shift()??.8,()=>run('rollRedBalls();update()'));
 assert.ok(run('balls[0].red && balls.slice(1).every(b=>!b.red)'));
 assert.equal(+el('redCount').textContent,1);
 assert.equal(+el('whiteCount').textContent,run('balls.length-1'));
 withRandom(()=>0,()=>run('rollRedBalls()'));
 assert.ok(run('balls.filter(b=>b.red).length===3 && balls.at(-1).red'));
 withRandom(()=>.8,()=>run('rollRedBalls()'));
 assert.ok(run('!balls.some(b=>b.red)'));
}
el('mode').value='practice';el('mode').onchange();
withRandom(()=>{throw Error('Unexpected redraw')},()=>{
 el('skipSetup').onclick();el('openSetup').onclick();el('skipSetup').onclick();
 el('pause').onclick();el('resume').onclick();run('update();shoot()');
});
startMatch('ai',0);
for(let i=0;i<2;i++){
 el('skipSetup').onclick();
 run('advanceOpening(1)');
 assert.ok(run('!balls.some(b=>b.red)'));
 withRandom(()=>.075,()=>run('advanceOpening(1)'));
}
assert.ok(run('phase==="aim" && turn===0 && !balls.some(b=>b.red)'));
withRandom(()=>.075,()=>run('shoot();hit=false;settle()'));
assert.ok(run('free && turn===1 && balls.filter(b=>b.red).length===3'));
assert.equal(typeof pending,'function');
console.log('Human/AI thresholds, cap, opening draw, foul redraw and colour stability passed');

// Two reds on the same shot give exactly one bonus. A white-only score on
// that bonus hands play back. The last red ends play and still scores five.
resetWithoutObstacles();
run(`
 function testBall(x,y,red=false){return {x,y,vx:0,vy:0,red}}
 balls=[testBall(640,350,true),testBall(640,380,true),testBall(640,410),testBall(640,440)];
 shoot();hit=true;balls[0].x=balls[1].x=950;
`);
withRandom(()=>.9,()=>run('settle()'));
assert.ok(run('score[0]===2 && turn===0 && bonusShot && !free && balls.length===2 && !balls.some(b=>b.red)'));
assert.equal(el('phase').textContent,'紅球加打');
assert.match(el('hint').textContent,/紅球 2 分。玩家一再打一桿/);
withRandom(()=>0,()=>run('shoot();hit=true;balls[0].x=950;settle()'));
assert.ok(run('score[0]===3 && turn===1 && !bonusShot && balls.length===1 && balls[0].red'));
run('shoot();hit=true;balls[0].x=950;settle()');
assert.ok(run('phase==="end" && score[1]===5 && !bonusShot && !balls.length'));
assert.match(el('resultShot').textContent,/紅球 1 分、尾球加 4 分，共 5 分/);
resetWithoutObstacles();
run('balls=[testBall(640,360,true),testBall(640,395),testBall(640,430)];shoot();hit=true;balls[0].x=balls[1].x=950;settle()');
assert.ok(run('turn===0 && score[0]===2 && bonusShot && balls.length===1'));
assert.match(el('hint').textContent,/紅球 1 分、白球 1 分，共 2 分。玩家一再打一桿/);
// A full stroke into a red just inside the left edge of a circular frame.
// The cue stops outside, the red exits and the untouched white stays put.
resetWithoutObstacles();
el('power').value='3';
run(`
 zone=createZone(zoneShapes[0]);updateZoneDisplay();
 balls=[testBall(520,395,true),testBall(640,440)];
 shoot();
 for(let step=0;step<3000&&phase==="moving";step++){
  quiet=physics(1/240)?0:quiet+1/240;
  if(quiet>.18)settle();
 }
`);
assert.ok(run('phase==="aim" && !free && bonusShot && turn===0 && balls.length===1 && balls[0].x===640'));
assert.equal(+el('score1').textContent,1);
assert.equal(el('hint').textContent,'紅球 1 分。玩家一再打一桿！');
el('power').value='5';
resetWithoutObstacles();
run('balls=[testBall(640,395,true),testBall(640,430)];shoot();hit=true;balls[0].x=950;cue.x=640;settle()');
assert.ok(run('score[0]===0 && free && turn===1 && !bonusShot && balls[0].x===640'));
resetWithoutObstacles();
run(`{
 balls=[testBall(640,395,true),testBall(640,430)];
 shoot();hit=true;cue.vx=cue.vy=0;
 // After contact the red crosses the boundary, rebounds from the right
 // cushion and comes to rest near its starting point.
 balls[0].vx=540;
 let crossed=false,rebounded=false;
 for(let step=0;step<3000&&physics(1/240);step++){
  if(!inside(balls[0]))crossed=true;
  if(balls[0].vx<0)rebounded=true;
 }
 if(!crossed||!rebounded||balls[0].vx!==0||!inside(balls[0]))throw Error('Red did not return');
 settle();
}`);
assert.ok(run('!bonusShot && turn===1 && !free && score[0]===0'));
resetWithoutObstacles();
run('balls=[testBall(640,395,true),testBall(640,430),testBall(640,460)]');
for(let i=0;i<2;i++){
 withRandom(()=>0,()=>run('shoot();hit=true;balls[0].x=950;settle()'));
 assert.ok(run('turn===0 && bonusShot && balls[0].red'));
 assert.equal(+el('score1').textContent,i+1);
 assert.match(el('hint').textContent,/紅球 1 分。玩家一再打一桿/);
}
assert.equal(run('score[0]'),2);
console.log('Bonus shots, no stacking, final red, foul restoration and returning reds passed');

// The outside layer takes precedence over colour. A red in the same layer
// wins a close choice, provided it is the first contact on a cut line.
resetWithoutObstacles();
run(`
 mode="ai";turn=1;zone=createZone(zoneShapes[0]);
 balls=[testBall(530,395),testBall(640,395,true)];
 function checkCut(origin,shot){
  const b=shot.target,start=shot.pivot||origin;
  const dx=shot.contact.x-start.x,dy=shot.contact.y-start.y;
  const offset=Math.abs((b.x-start.x)*dy-(b.y-start.y)*dx)/Math.hypot(dx,dy);
  if(offset<R||offset>=2*R)throw Error('Expected an edge hit');
  if(Math.abs(Math.hypot(shot.contact.x-b.x,shot.contact.y-b.y)-2*R)>1e-5)
   throw Error('Ghost ball must touch the target');
  const first=traceAim(origin,Math.cos(shot.a),Math.sin(shot.a));
  if(shot.pivot?!first.cushion:first.target!==b)throw Error('Unexpected first collision');
 }
`);
assert.ok(run('evaluateShots(cue)[0].target===balls[0]'));
run('balls[1]=testBall(640,288,true)');
assert.ok(run('evaluateShots(cue)[0].target===balls[1] && evaluateShots(cue)[0].priority'));
run('balls[1]=testBall(755,395,true)');
assert.ok(run('evaluateShots(cue).every(s=>!s.priority) && evaluateShots(cue)[0].target===balls[0]'));
run('balls[1]=testBall(640,288,true);obstacles.push({type:"rect",x:390,y:348,hx:10,hy:12})');
assert.ok(run('!evaluateShots(cue)[0].priority && evaluateShots(cue)[0].target===balls[0]'));
run('obstacles.length=0;free=true;scheduleAI()');
assert.ok(run('phase==="aim" && free && aiPlan.target.red && angle===aiPlan.a'));
run('checkCut(cue,aiPlan)');
assert.ok(run('!trialShot(aiPlan,aiPlan.power).foul'));
const preview=run('JSON.stringify([cue.x,cue.y,angle,$("power").value])');
el('pause').onclick();
assert.equal(pending,null);
el('resume').onclick();
assert.equal(run('JSON.stringify([cue.x,cue.y,angle,$("power").value])'),preview);
pending();pending=null;
assert.ok(run('phase==="moving" && evaluateShots(cue)[0].priority'));
assert.equal(run('JSON.stringify([cue.x,cue.y,angle,$("power").value])'),preview);
withRandom(()=>.075,()=>run('hit=true;balls[1].x=950;settle()'));
assert.ok(run('score[1]===1 && turn===1 && bonusShot && !free && balls[0].red'));
assert.equal(typeof pending,'function');
pending();pending=null;
assert.ok(run('phase==="moving" && turn===1'));
console.log('Outer cuts, red tie-breaks, blocked targets, pause, free placement and bonus shots passed');

// The guide must predict which ball actually moves first, at both short
// and long distances, for every frame shape.
resetWithoutObstacles();
run(`
 for(const shape of zoneShapes){
  zone=createZone(shape);
  for(const x of [190,430]){
   cue=testBall(x,395);
   const left=zone.x-zoneExitDistance(zone,-1,0);
   balls=[testBall(640,395,true),testBall(left+12,395)];
   const shot=evaluateShots(cue)[0];
   if(shot.target!==balls[1])throw Error('Inner ball selected for '+shape.name);
   checkCut(cue,shot);
   angle=shot.a;$("power").value=8;phase="aim";shoot();
   for(let step=0;step<220&&!hit;step++)physics(1/240);
   if(!hit||!balls[1].vy||balls[0].vx||balls[0].vy)throw Error('Failed physical cut');
  }
 }
`);
resetWithoutObstacles();
run(`
 balls=[testBall(640,395)];obstacles.push({type:"rect",x:350,y:395,hx:42,hy:56});
 if(evaluateShots(cue).length)throw Error('Computer aimed through an obstacle');
 const bankShot=shotOptions(cue,outerTargets())[0];
 if(!bankShot.pivot)throw Error('Blocked lane needs a rebound');
 checkCut(cue,bankShot);
 angle=bankShot.a;shoot();
 for(let step=0;step<700&&!hit;step++)physics(1/240);
 if(!hit)throw Error('Banked cue missed the target');
`);
// Both balls are within one tick of the cue. The second ball in the
// array is reached first and must move along the predicted contact normal.
resetWithoutObstacles();
run(`{
 cue=testBall(400,395);cue.vx=1000;hit=false;
 balls=[testBall(418.5,380),testBall(418.25,410)];
 const contact=traceAim(cue,1,0);
 if(contact.target!==balls[1])throw Error('Guide missed the nearest contact');
 const normal=(balls[1].y-contact.y)/(balls[1].x-contact.x);
 physics(1/240);
 if(!hit||!balls[1].vx||Math.abs(balls[1].vy/balls[1].vx-normal)>1e-5)
  throw Error('Crowded cut resolved in array order');
}`);
console.log('Physical edge hits on six shapes, a bank shot and close contacts passed');

// The ten human and computer settings share the stronger launch curve.
resetWithoutObstacles();
run(`{
 for(let n=1;n<=10;n++){
  phase="aim";$("power").value=n;shoot();
  if(Math.hypot(cue.vx,cue.vy)!==shotSpeed(n)||shotSpeed(n)<=160+95*n||
     (n>1&&shotSpeed(n)<=shotSpeed(n-1)))throw Error('Wrong shot speed at '+n);
 }
 zone=createZone(zoneShapes[0]);balls=[testBall(520,395)];
 cue=testBall(480,395);
 const near=planComputerTurn(),cuts=evaluateShots(cue);
 const thick=selectShotPower(cuts.find(s=>s.cut===.57),false);
 const thin=selectShotPower(cuts.find(s=>s.cut===.91),false);
 if(!thick||thin<=thick)throw Error('Thin cut should compensate for less energy transfer');
 cue=testBall(50,395);
 const far=planComputerTurn();
 if(near.cut!==far.cut||near.power>=far.power)throw Error('Power did not increase with distance');
}`);

// A first estimate and a fixed level 8 both leave the cue inside this
// circle. A nearby level scores safely, with no effects during planning.
resetWithoutObstacles();
run(`{
 mode="ai";turn=1;zone=createZone(zoneShapes[0]);
 balls=[testBall(550,490),testBall(572,468)];
 const snapshot=()=>JSON.stringify([cue,balls,score,turn,hit,phase,shotStart,quiet]);
 const before=snapshot(),original=playImpact;
 try{
  playImpact=()=>{throw Error('Trial generated an audible impact')};
  scheduleAI();
  if(snapshot()!==before)throw Error('Trial changed the live table');
  if(trialShot(aiPlan,8).clearance>=0||trialShot(aiPlan,powerOrder(aiPlan)[0]).clearance>=0)
   throw Error('Expected unsafe fixed and estimated powers');
  const trial=trialShot(aiPlan,aiPlan.power);
  if(trial.foul||trial.clearance<R||!trial.scores)throw Error('AI failed to find a safe power');
  if(+$("power").value!==aiPlan.power||$("level").textContent!=="第 "+aiPlan.power+" 級")
   throw Error('Power preview mismatch');
 }finally{playImpact=original}
}`);
const expectedPower=run('aiPlan.power');
pending();pending=null;
assert.ok(Math.abs(run('Math.hypot(cue.vx,cue.vy)')-run('shotSpeed('+expectedPower+')'))<1e-6);
run('for(let step=0;step<4000&&physics(physicsStep);step++){}');
assert.ok(run('hit && !inside(cue) && balls.some(b=>!inside(b))'));

// The pack traps the cue at every power on the preferred side. Keep the
// same outer ball but look for a legal stop by cutting the other edge.
resetWithoutObstacles();
run(`{
 zone=createZone(zoneShapes[0]);
 balls=[[530,370],[557,395],[560,370],[552,345],[535,323],[534,419]].map(([x,y])=>testBall(x,y));
 const first=evaluateShots(cue)[0],safe=planComputerTurn();
 if(selectShotPower(first,false)!==null||safe.target!==first.target||safe.sign===first.sign||
    trialShot(safe,safe.power).clearance<=0)throw Error('Failed to escape a trapped cut');
}`);
console.log('Stronger shots, adaptive power, silent trials, foul avoidance and alternate cuts passed');

const positions=new Set(),powers=new Set();
for(let i=0;i<12;i++){
 resetWithoutObstacles();
 run('mode="ai"; turn=1; free=true; scheduleAI()');
 if(!pending)throw Error('AI did not schedule');
 pending();pending=null;
 if(!run('phase==="moving" && canPlace(cue.x,cue.y)'))throw Error('Invalid AI free shot');
 positions.add(run('Math.round(cue.x)+","+Math.round(cue.y)'));
 powers.add(el('power').value);
}
if(positions.size<2)throw Error('AI positions did not vary');
console.log('AI free placement passed:',positions.size,'positions;',powers.size,'power levels');



if(!run('[[rail.l,rail.t],[rail.r,rail.t],[rail.l,rail.b],[rail.r,rail.b],[W/2,H/2],[190,H/2]].every(([x,y])=>{const p=project(x,y),q=unproject(p.x,p.y);return Math.abs(q.x-x)<1e-6&&Math.abs(q.y-y)<1e-6})'))throw Error('Perspective mapping failed');
if(!run('rim(42).every(p=>p.x>0&&p.x<W&&p.y>0&&p.y+20<H)'))throw Error('Table clipped');
console.log('Perspective mapping passed');

// The visual segments and the range input should agree even near either edge.
resetWithoutObstacles();
const slider=el('power');
slider.width=400;
let captured=null;
slider.setPointerCapture=id=>{captured=id};
slider.hasPointerCapture=id=>id===captured;
function pointPower(type,x){
 slider.listeners[type]({type,clientX:x,pointerId:1,button:0,isPrimary:true,preventDefault(){}});
}
for(let level=1;level<=10;level++){
 for(const offset of [1,10,19]){
  pointPower('pointerdown',20+(level-1)*20+offset);
  assert.equal(+slider.value,level);
  assert.equal(el('level').textContent,'第 '+level+' 級');
 }
}
pointPower('pointermove',5);assert.equal(+slider.value,1);
pointPower('pointermove',250);assert.equal(+slider.value,10);
captured=null;
pointPower('pointermove',100);assert.equal(+slider.value,10);
slider.value='5';slider.listeners.input();
console.log('Ten power segments, edge clicks and dragging passed');

// Exercise the same pointer handlers as the perspective canvas at half size.
function pointer(type,[x,y],shiftKey=false){
 const p=run('project('+x+','+y+')');
 el('table').listeners[type]({
  clientX:20+p.x/2,clientY:60+p.y/2,pointerId:1,pointerType:'mouse',button:0,shiftKey
 });
}
function drawShape(start,end=start,shiftKey=false){
 pointer('pointerdown',start);
 pointer('pointermove',end,shiftKey);
 pointer('pointerup',end,shiftKey);
}
function layout(){
 return JSON.parse(run('JSON.stringify(obstacles,(key,v)=>typeof v==="number"?Math.round(v):v)'));
}
function editAgain(tool){
 assertAiming();
 el('openSetup').onclick();
 assertMenu();
 el(tool).onclick();
}
el('mode').value='practice';
run('reset()');
assertMenu();
drawShape([290,210],[370,295]);
run('shoot()');
assertMenu();
assert.ok(run('phase==="setup" && !cue.vx && !cue.vy && !obstacleDrag && !obstacles.length'));
el('rectTool').onclick();
assert.equal(el('setup').hidden,true);
assert.ok(run('obstacleTool==="rect"'));
run('shoot()');
assert.ok(run('opening && phase==="setup" && !cue.vx'));
drawShape([260,320],[360,450]);
assert.deepEqual(layout(),[{type:'rect',x:310,y:385,hx:50,hy:65}]);
editAgain('rectTool');
drawShape([310,385]); // Select an existing shape to expose the resize handles.
drawShape([360,450],[400,470]);
assert.deepEqual(layout()[0],{type:'rect',x:330,y:395,hx:70,hy:75});
editAgain('rectTool');
drawShape([330,395],[340,395]);
const moved=layout();
assert.equal(moved[0].x,340);
editAgain('rectTool');
drawShape([340,395],[600,380]); // invalid move into the frame
drawShape([410,470],[605,490]); // invalid resize into the frame
drawShape([190,395]); // cue
drawShape([60,60]); // rail
drawShape([565,395]); // inside every scoring frame
pointer('pointerdown',[340,395]);pointer('pointermove',[320,175]);pointer('pointercancel',[320,175]);
assert.deepEqual(layout(),moved);
drawShape([250,180],[310,200],true);
assert.equal(layout()[1].hx,layout()[1].hy);
editAgain('rectTool');
drawShape([280,210]);
el('removeObstacle').onclick();
assert.deepEqual(layout(),moved);
editAgain('circleTool');
assert.equal(el('setup').hidden,true);
assert.ok(run('obstacleTool==="circle"'));
drawShape([430,395]); // overlaps the rectangle
assert.deepEqual(layout(),moved);
drawShape([960,395],[1000,395]);
editAgain('circleTool');
drawShape([960,395]);
drawShape([1000,395],[1020,395]);
assert.deepEqual(layout()[1],{type:'circle',x:960,y:395,hx:60,hy:60});
editAgain('circleTool');
drawShape([1030,395]); // overlaps the circle
assert.equal(layout().length,2);
assert.ok(run('phase==="setup" && !obstacleDrag'));
run('resumePracticeAim()');
assertAiming();
assert.equal(layout().length,2);
assert.ok(run('!canPlace(340,395) && !canPlace(1025,395) && canPlace(1090,395)'));
assert.ok(run('Math.abs(obstacleRayDistance(obstacles[0],cue,1,0,R)-(270-190-R))<1e-6'));
assert.ok(run('Math.abs(obstacleRayDistance(obstacles[1],cue,1,0,R)-(900-190-R))<1e-6'));
assert.ok(run('obstacleRayDistance(obstacles[0],cue,-1,0,R)===Infinity'));
assert.ok(run('!evaluateShots(cue).length && evaluateShots({x:640,y:125}).length'));
console.log('Obstacle placement, editing, aim and AI path tests passed');

// Recreate the same layout in alternating competitive turns.
startMatch('local',0);
el('rectTool').onclick();drawShape([270,320],[410,470]);
assertMenu();
el('circleTool').onclick();drawShape([960,395],[1020,395]);
el('skipSetup').onclick();el('skipSetup').onclick();
assertAiming();
assert.equal(layout().length,2);
el('power').value='10';
run('shoot(); for(let i=0;i<18;i++)physics(1/240)');
assert.ok(run('cue.vx<0 && !hit && !opening && phase==="moving"'));
el('openSetup').onclick();
el('circleTool').onclick();
assert.ok(run('!obstacleTool'));
assert.equal(el('setup').hidden,true);
run('for(let i=0;i<5000&&physics(1/240);i++){} settle()');
assert.ok(run('turn===1 && free && score[0]===0 && balls.length===shotStart.length'));
pointer('pointerdown',[960,395]);
assert.ok(run('free'));
pointer('pointerdown',[680,120]);
assert.ok(run('!free'));
el('openSetup').onclick();
assert.ok(run('!obstacleTool && !opening'));
assert.equal(el('setup').hidden,true);
run('balls=[{x:888,y:395,vx:900,vy:0}]; physics(1/240)');
assert.ok(run('balls[0].vx<0 && obstacleDistance(obstacles[1],balls[0].x,balls[0].y)>=R-1e-6'));
run(`
 for(const o of obstacles){
  const offset=o.type==="circle"?o.hx:0;
  const edgeX=o.type==="circle"?o.x:o.x-o.hx,edgeY=o.type==="circle"?o.y:o.y-o.hy;
  const d=(offset+R-1)/Math.SQRT2;
  const b={x:edgeX-d,y:edgeY-d,vx:300,vy:300};
  if(bounceObstacle(b,o)<=0||b.vx>=0||b.vy>=0)throw Error("Oblique bounce failed");
  if(bounceObstacle(b,o)!==0)throw Error("Applied two impulses");
 }
`);
el('mode').value='ai';
run('mode="ai";turn=1;free=true;scheduleAI()');
pending();pending=null;
assert.ok(run('phase==="moving" && canPlace(cue.x,cue.y) && evaluateShots(cue).length'));
el('mode').value='practice';
el('reset').onclick();
assertMenu();
assert.ok(run('!obstacles.length && !selectedObstacle'));
el('circleTool').onclick();drawShape([340,140]);
editAgain('circleTool');drawShape([970,160]);
assert.equal(layout().length,2);
editAgain('removeTool');
el('clearObstacles').onclick();
assert.deepEqual(layout(),[]);
console.log('Obstacle rebound, foul, ball-in-hand, locking and reset tests passed');

// Reopening the menu and removing one shape must leave other shapes untouched.
editAgain('circleTool');
drawShape([340,140]);
const retained=layout();
assert.equal(retained.length,1);
el('openSetup').onclick();
assertMenu();
el('rectTool').onclick();
drawShape([970,160]);
assertAiming();
el('openSetup').onclick();
assertMenu();
el('removeTool').onclick();
assert.equal(el('setup').hidden,true);
assert.ok(run('obstacleTool==="remove"'));
const beforeRemoval=layout();
assert.equal(beforeRemoval.length,2);
drawShape([900,540]);
assert.deepEqual(layout(),beforeRemoval);
drawShape([970,160]);
assert.deepEqual(layout(),retained);
assertAiming();
el('openSetup').onclick();
assertMenu();
el('skipSetup').onclick();
assertAiming();
assert.deepEqual(layout(),[]);
console.log('Opening menu, selective removal and empty table tests passed');

// A tie rolls again. Neither player is allowed to act during the roll.
el('mode').value='local';el('mode').onchange();
el('rectTool').onclick();el('skipSetup').onclick();run('shoot()');
assert.ok(run('phase==="dice" && !obstacleTool && !cue.vx'));
el('rollDice').onclick();
el('pause').onclick();run('advanceOpening(5)');
assert.ok(run('diceState==="rolling" && firstPlayer===null'));
el('resume').onclick();
finishRoll(3,3);
assert.ok(run('diceState==="rolling" && firstPlayer===null && !setupStep'));
finishRoll(2,4);
assertMenu();
assert.equal(run('turn'),1);

// Check both possible first players and both passes through the order.
const sites=[[170,180],[1060,610],[1060,180],[170,610]];
for(const starter of [0,1]){
 startMatch('local',starter);
 for(let i=0;i<4;i++){
  assertMenu();
  assert.equal(run('turn'),(starter+i)%2);
  assert.equal(run('setupStep'),i);
  assert.equal(layout().length,i);
  const before=layout();
  el(i%2?'circleTool':'rectTool').onclick();
  assert.equal(el('removeObstacle').hidden,true);
  if(i)drawShape([before[0].x,before[0].y],[330,140]); // Locked shapes cannot be moved.
  drawShape([640,390]); // Invalid placement cannot end a turn.
  drawShape([470,350],[605,400]); // Drag ends over the scoring frame.
  pointer('pointerdown',sites[i]);
  pointer('pointermove',[sites[i][0]+40,sites[i][1]+30]);
  pointer('pointercancel',sites[i]);
  pointer('pointerup',sites[i]);
  assert.equal(run('setupStep'),i);
  assert.ok(run('!selectedObstacle'));
  const end=[sites[i][0]+40,sites[i][1]+30];
  pointer('pointerdown',sites[i]);
  pointer('pointermove',end);
  run('shoot()');
  assert.deepEqual(layout(),before);
  assert.ok(run('phase==="setup" && !cue.vx'));
  pointer('pointerup',end);
  pointer('lostpointercapture',end);
  pointer('pointerup',end);
  assert.equal(run('setupStep'),i+1);
  assert.equal(layout().length,i+1);
  assert.equal(layout()[i].hx,i%2?50:20);
  assert.equal(layout()[i].hy,i%2?50:15);
  assert.ok(run('!selectedObstacle && !obstacleDrag'));
  if(i<3)assertMenu();
 }
 assertAiming();
 assert.equal(run('turn'),starter);
 el('openSetup').onclick();el('skipSetup').onclick();
 assert.equal(layout().length,4);
 run('shoot()');
 assert.ok(run('phase==="moving" && turn===firstPlayer'));
}

// A removal uses just one turn. Cancelled drafts and skipped turns leave
// prior placements alone, and no action may clear the whole table.
startMatch('local',1);
el('rectTool').onclick();drawShape(sites[0]);
el('circleTool').onclick();drawShape(sites[1]);
const fixed=layout();
el('removeTool').onclick();
drawShape([640,395]); // Empty space should leave the removal tool active.
el('clearObstacles').onclick();
assert.deepEqual(layout(),fixed);
assert.ok(run('setupStep===2 && turn===1 && obstacleTool==="remove"'));
pointer('pointerdown',sites[0]);
assert.deepEqual(layout(),fixed.slice(1));
assertMenu();
assert.equal(run('turn'),0);
pointer('pointerup',sites[0]);
pointer('lostpointercapture',sites[0]);
drawShape(sites[1]); // The next player must first choose a tool.
assert.equal(run('setupStep'),3);
el('rectTool').onclick();pointer('pointerdown',sites[2]);pointer('lostpointercapture',sites[2]);el('openSetup').onclick();
el('skipSetup').onclick();
assertAiming();
assert.deepEqual(layout(),fixed.slice(1));
assert.equal(run('turn'),1);

// The same click can hand play to the computer or finish setup and start the break.
startMatch('ai',1);
for(let i=0;i<2;i++){
 run('advanceOpening(1);advanceOpening(1)');
 assertMenu();
 assert.equal(layout().length,1);
 const target=run('[obstacles[0].x,obstacles[0].y]');
 el('removeTool').onclick();
 drawShape(target);
 assert.deepEqual(layout(),[]);
 assert.ok(run('turn===1 && !selectedObstacle && !obstacleDrag'));
 assert.equal(run('setupStep'),(i+1)*2);
 if(i===0)assert.ok(run('phase==="setup" && openingDelay>0'));
}
assert.ok(run('phase==="aim" && !opening'));
assert.equal(typeof pending,'function');
pending();pending=null;
assert.ok(run('phase==="moving" && turn===firstPlayer'));
console.log('One-click removal, empty clicks, automatic handoff and last-turn break passed');

for(const starter of [0,1]){
 startMatch('ai',starter);
 for(let i=0;i<4;i++){
  assert.equal(run('turn'),(starter+i)%2);
  if(run('bot()')){
   assert.equal(el('setup').hidden,true);
   el('rectTool').onclick();el('skipSetup').onclick();drawShape([1150,400]);
   el('pause').onclick();run('advanceOpening(3)');
   assert.equal(run('setupStep'),i);
   el('resume').onclick();
   run('advanceOpening(1)');
   assert.ok(run('selectedObstacle && !obstacleError(selectedObstacle)'));
   assert.equal(pending,null);
   run('advanceOpening(1.5)');
  }else{
   assertMenu();
   el('rectTool').onclick();drawShape(sites[i]);
  }
  assert.equal(layout().length,i+1);
 }
 assert.ok(run('phase==="aim" && !opening && !obstacleTool && setupStep===4'));
 assert.equal(run('turn'),starter);
 if(starter){
  assert.equal(typeof pending,'function');
  pending();pending=null;
  assert.ok(run('turn===1 && phase==="moving"'));
 }else{
  assertAiming();assert.equal(pending,null);
 }
}
startMatch('ai',1);run('advanceOpening(1)');
el('reset').onclick();run('advanceOpening(3)');
assert.ok(run('phase==="dice" && !setupStep && !obstacles.length && !selectedObstacle && firstPlayer===null'));
console.log('Dice, automatic placement on release, cancellation, removal and AI breaks passed');

// Run real physics contacts through the audio graph without requiring speakers.
resetWithoutObstacles();
const impacts=[];
let audioClock=0;
sandbox.window.AudioContext=class {
 get currentTime(){return audioClock}
 sampleRate=48000;
 destination={};
 createGain(){return {gain:{value:1},connect(){}}}
 createBuffer(channels,n,rate){
  assert.equal(channels,1);assert.equal(rate,this.sampleRate);
  const data=new Float32Array(n);
  return {getChannelData:()=>data};
 }
 createBufferSource(){
  return {playbackRate:{},connect(node){this.gain=node.gain},start(time){
   impacts.push({time,volume:this.gain.value,rate:this.playbackRate.value,buffer:this.buffer});
  }};
 }
};
run('sound=true;angle=0;balls=[testBall(211,395,true)];shoot();physics(1/240)');
assert.equal(impacts.length,2);
const [strike,hard]=impacts;
assert.ok(run('hit'));
audioClock+=.25;
run('cue=testBall(190,395);balls=[testBall(600,395),testBall(621,395,true)];balls[0].vx=60;physics(1/240)');
assert.equal(impacts.length,3);
const soft=impacts[2];
assert.equal(soft.buffer,hard.buffer);
assert.ok(soft.volume>0 && soft.volume<hard.volume && soft.rate<hard.rate);
audioClock+=.25;
run('balls=[];cue.x=rail.l+R;cue.vx=-350;physics(1/240)');
assert.equal(impacts.length,4);
const railSound=impacts[3];
assert.equal(new Set([strike.buffer,hard.buffer,railSound.buffer]).size,3);
for(const {buffer} of impacts){
 const samples=buffer.getChannelData(0);
 assert.ok(samples.every(Number.isFinite) && samples.some(v=>Math.abs(v)>.4));
 assert.ok(samples.slice(-240).every(v=>Math.abs(v)<.01));
}
audioClock+=.25;
run('for(let i=0;i<40;i++)playImpact("ball",800,640)');
const burstSize=impacts.length-4;
assert.ok(burstSize>=2 && burstSize<=4);
assert.ok(impacts.at(-1).time-audioClock<=.036);
assert.ok(impacts.at(-1).volume<impacts[4].volume);
el('sound').onclick();
audioClock+=.25;
run('cue=testBall(190,395);balls=[testBall(211,395)];cue.vx=500;physics(1/240)');
assert.equal(impacts.length,4+burstSize);
assert.ok(run('!sound && masterGain.gain.value===0'));
el('sound').onclick();
assert.equal(impacts.length,5+burstSize);
assert.ok(run('sound && masterGain.gain.value===1'));
console.log('Strike, ball contacts, rail, speed response, burst limiting and mute passed');

// Use a separate clock for the music so re-racking and AI timers cannot
// shorten the silence, start multiple streams or unmute a paused game.
const restarts=[];
sandbox.setTimeout=(callback,delay)=>{restarts.push({callback,delay});return restarts.length};
function endTrack(){
 bgm.currentTime=187;bgm.paused=true;bgm.listeners.ended();
}
function finishGap(){
 assert.equal(restarts.length,1);
 const timer=restarts.shift();
 assert.equal(timer.delay,5000);
 timer.callback();
}
bgm.currentTime=43;
el('sound').onclick();
assert.ok(!bgm.paused&&!run('sound'));
el('music').onclick();clickPage();
assert.ok(bgm.paused&&el('musicLabel').textContent==='音樂：關');
el('music').onclick();clickPage();
assert.ok(!bgm.paused&&bgm.currentTime===43);
el('pause').onclick();clickPage();assert.ok(bgm.paused);
el('resume').onclick();assert.ok(!bgm.paused&&bgm.currentTime===43);
const plays=bgm.plays;
endTrack();bgm.listeners.ended();clickPage();
el('reset').onclick();clickPage();
el('music').onclick();el('music').onclick();clickPage();
assert.ok(bgm.paused&&bgm.plays===plays);
finishGap();
assert.ok(!bgm.paused&&bgm.currentTime===0&&bgm.plays===plays+1);
endTrack();el('music').onclick();finishGap();clickPage();
assert.ok(bgm.paused&&bgm.plays===plays+1);
el('music').onclick();
assert.ok(!bgm.paused&&bgm.plays===plays+2);
endTrack();el('pause').onclick();finishGap();
assert.ok(bgm.paused&&bgm.plays===plays+2);
el('pauseReset').onclick();clickPage();
assert.ok(!bgm.paused&&bgm.currentTime===0&&bgm.plays===plays+3);
// A denied autoplay must offer a play action instead of turning music off
// on the first press. Only the dedicated launcher overrides a saved opt-out.
for(const [saved,search] of [[null,''],['off',''],['off','?bgm=1']]){
 const track={
  paused:true,attempts:0,listeners:{},
  addEventListener(name,fn){this.listeners[name]=fn},
  play(){
   this.attempts++;
   if(!search&&this.attempts===1)return {catch:reject=>reject({name:'NotAllowedError'})};
   this.paused=false;this.listeners.playing();return Promise.resolve();
  },
  pause(){this.paused=true}
 };
 const controls={bgm:track,music:el('testMusic'),musicLabel:el('testMusicLabel')};
 vm.runInNewContext(fs.readFileSync('game-audio.js','utf8')+'\nbindMusicControl();',{
  $:id=>controls[id],paused:false,document:{addEventListener(){}},window:{location:{search}},
  localStorage:{getItem:()=>saved}
 });
 if(search){
  assert.equal(track.attempts,1);
  assert.ok(!track.paused&&controls.musicLabel.textContent==='音樂：開');
  controls.music.onclick();
  assert.ok(track.paused&&controls.musicLabel.textContent==='音樂：關');
 }else if(saved===null){
  assert.equal(controls.musicLabel.textContent,'播放音樂');
  controls.music.onclick();
  assert.equal(track.attempts,2);
  assert.ok(!track.paused&&controls.musicLabel.textContent==='音樂：開');
 }else{
  assert.equal(track.attempts,0);
  assert.equal(controls.musicLabel.textContent,'音樂：關');
 }
}
console.log('BGM on load, local launcher, autoplay fallback, saved settings, pause, reset and five-second gaps passed');
