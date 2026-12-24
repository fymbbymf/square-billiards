"use strict";

let aiPlan=null;
const edgeCuts=[.77,.68,.85,.57,.91];

// Trace the centre of the moving cue ball. Both the guide and the computer
// stop at the first contact, including the cue radius around other objects.
function traceAim(origin,dx,dy,targets=balls){
 const tx=dx===0?Infinity:((dx>0?rail.r-R:rail.l+R)-origin.x)/dx;
 const ty=dy===0?Infinity:((dy>0?rail.b-R:rail.t+R)-origin.y)/dy;
 let distance=Math.min(tx,ty),target=null,cushion=tx<ty?"x":"y";
 for(const o of obstacles){
  const d=obstacleRayDistance(o,origin,dx,dy,R);
  if(d<distance){distance=d;cushion=null}
 }
 for(const b of targets){
  const x=b.x-origin.x,y=b.y-origin.y,along=x*dx+y*dy,across=x*dy-y*dx;
  if(along<=0||Math.abs(across)>=2*R)continue;
  const d=Math.max(0,along-Math.sqrt(4*R*R-across*across));
  if(d<distance){distance=d;target=b;cushion=null}
 }
 return {x:origin.x+dx*distance,y:origin.y+dy*distance,distance,target,cushion};
}

function outerTargets(){
 return balls.map(b=>({b,depth:zoneClearance(b)})).sort((a,b)=>a.depth-b.depth);
}

// Only consider reds in the outermost reachable layer. Among balls of
// the same colour, the one closest to the actual frame always comes first.
function rankShots(shots){
 if(!shots.length)return shots;
 const limit=Math.min(...shots.map(s=>s.depth))+R/2;
 for(const s of shots)s.priority=s.depth<=limit&&!!s.target.red;
 return shots.sort((a,b)=>Number(b.priority)-Number(a.priority)||a.depth-b.depth||a.cost-b.cost);
}

function cutCost(contact,cut){
 const b=contact.target,nx=(b.x-contact.x)/(2*R),ny=(b.y-contact.y)/(2*R);
 const exit=zoneExitDistance(b,nx,ny);
 // Choose which shoulder to brush. Prefer a ghost ball outside the frame
 // and a clear path for the struck ball to leave it.
 let cost=exit+Math.abs(cut-.77)*180+Math.max(0,zoneClearance(contact))*5;
 for(const other of balls){
  if(other===b)continue;
  const x=other.x-b.x,y=other.y-b.y,along=x*nx+y*ny;
  if(along>0&&along<exit+2*R&&Math.abs(x*ny-y*nx)<2*R)cost+=90;
 }
 if(obstacles.some(o=>obstacleRayDistance(o,b,nx,ny,R)<exit+R))cost+=200;
 return cost;
}

function evaluateShots(origin,targets=outerTargets(),bank=null){
 const choices=[];
 let limit=Infinity;
 // Unfold a single cushion only if every direct cut is screened.
 const from={...origin};
 if(bank)from[bank.axis]=bank.edge+(bank.edge-origin[bank.axis])*cushionRestitution;
 for(const {b,depth} of targets){
  if(depth>limit)break;
  const x=b.x-from.x,y=b.y-from.y,d=Math.hypot(x,y);
  if(d<2*R-1e-6)continue;
  const centre=Math.atan2(y,x);
  for(const cut of edgeCuts)for(const sign of [-1,1]){
   // Offset the ray by a fraction of the combined radii, not a fixed
   // angle. A long shot and a short shot then hit the same part of a ball.
   const direction=centre+sign*Math.asin(2*R*cut/d);
   const dx=Math.cos(direction),dy=Math.sin(direction);
   let a=direction,pivot=null;
   if(bank){
    const t=(bank.edge-from[bank.axis])/(bank.axis==="x"?dx:dy);
    if(!(t>0&&t<d))continue;
    a=Math.atan2(from.y+dy*t-origin.y,from.x+dx*t-origin.x);
    pivot=traceAim(origin,Math.cos(a),Math.sin(a));
    if(pivot.cushion!==bank.axis||Math.abs(pivot[bank.axis]-bank.edge)>.001)continue;
   }
   const contact=traceAim(pivot||origin,dx,dy);
   if(contact.target!==b)continue;
   const distance=contact.distance+(pivot?pivot.distance:0);
   const cost=distance*.15+cutCost(contact,cut);
   choices.push({a,target:b,depth,contact,pivot,distance,cost,cut,sign});
   limit=Math.min(limit,depth+R/2);
  }
 }
 return rankShots(choices);
}

function shotOptions(origin,targets){
 const direct=evaluateShots(origin,targets);
 if(direct.length)return direct;
 const banks=[{axis:"x",edge:rail.l+R},{axis:"x",edge:rail.r-R},
              {axis:"y",edge:rail.t+R},{axis:"y",edge:rail.b-R}];
 const rebounds=banks.flatMap(bank=>evaluateShots(origin,targets,bank));
 if(rebounds.length)return rankShots(rebounds);
 // Trapped by obstacles: keep an off-centre line and show the real blocker.
 const b=targets[0].b,x=b.x-origin.x,y=b.y-origin.y;
 const a=Math.atan2(y,x)+Math.asin(.77*2*R/Math.max(2*R,Math.hypot(x,y)));
 return [{a,contact:traceAim(origin,Math.cos(a),Math.sin(a)),pivot:null,cut:.77,distance:Math.hypot(x,y)}];
}

function placeFreeCue(targets){
 const candidates=[];
 for(let i=0;i<180;i++){
  const x=rail.l+R+Math.random()*(rail.r-rail.l-2*R);
  const y=rail.t+R+Math.random()*(rail.b-rail.t-2*R);
  if(!canPlace(x,y))continue;
  const best=evaluateShots({x,y},targets)[0];
  if(best)candidates.push({...best,x,y});
 }
 if(!candidates.length)return;
 const best=rankShots(candidates)[0];
 const shortlist=candidates.filter(s=>s.target===best.target).slice(0,15);
 const chosen=shortlist[Math.floor(Math.random()*shortlist.length)];
 cue.x=chosen.x;cue.y=chosen.y;
}

function powerOrder(shot){
 // The offset is sin(cut angle). Only the normal component of the
 // incoming velocity transfers to the object ball on a thin cut.
 const transfer=Math.sqrt(1-shot.cut**2)*(1+ballRestitution)/2;
 const approach=Math.sqrt(2*rollingDeceleration*shot.distance);
 const b=shot.target,c=shot.contact;
 const exit=b?zoneExitDistance(b,(b.x-c.x)/(2*R),(b.y-c.y)/(2*R)):0;
 const carry=Math.sqrt(2*rollingDeceleration*(exit+8*R))/transfer;
 const preferred=(approach+carry)/(shot.pivot?cushionRestitution:1);
 const error=level=>Math.abs(shotSpeed(level)-preferred);
 return Array.from({length:10},(_,i)=>i+1).sort((a,b)=>error(a)-error(b));
}

function trialShot(shot,level){
 const trialCue={...cue},targets=balls.map(b=>({...b}));
 const trial={cue:trialCue,balls:targets,all:[trialCue,...targets],hit:false};
 const speed=launchCue(trialCue,shot.a,level);
 // Even with no collisions, rolling friction stops the cue within this time.
 const limit=Math.ceil(speed/rollingDeceleration/physicsStep)+2;
 for(let i=0;i<limit;i++){
  if(stepMotion(trial,physicsStep))continue;
  return {foul:isFoul(trial.hit,trialCue),clearance:-zoneClearance(trialCue),scores:targets.some(b=>!inside(b))};
 }
 return null;
}

function selectShotPower(shot,randomize){
 const choices=[];
 for(const level of powerOrder(shot)){
  const result=trialShot(shot,level);
  if(!result||result.foul)continue;
  // Prefer an extra radius of clearance over a stop just outside the line.
  const rank=(result.clearance>=R?2:0)+(result.scores?1:0);
  choices.push({level,rank});
  if(rank===3&&(!randomize||choices.length>=3))break;
 }
 if(!choices.length)return null;
 choices.sort((a,b)=>b.rank-a.rank);
 const pool=choices.filter(c=>c.rank===choices[0].rank).slice(0,3);
 return pool[randomize?Math.floor(Math.random()*pool.length):0].level;
}

function planComputerTurn(){
 const targets=outerTargets();
 if(free)placeFreeCue(targets);
 const options=shotOptions(cue,targets),first=options[0];
 // If every power sends the cue into the pack, try the opposite side of
 // the same ball before finer variations. Keep the search bounded for banks.
 const same=options.filter(s=>s.target===first.target);
 const sides=[same.filter(s=>s.sign===first.sign),same.filter(s=>s.sign!==first.sign)];
 for(let i=0;i<edgeCuts.length;i++)for(const side of sides){
  const shot=side[i];
  if(!shot)continue;
  const power=selectShotPower(shot,free);
  if(power)return {...shot,power};
 }
 return {...first,power:powerOrder(first)[0]};
}

function scheduleAI(){
 if(paused||!bot()||phase!=="aim"||!balls.length)return;
 if(!aiPlan){
  aiPlan=planComputerTurn();
  angle=aiPlan.a;
  $("power").value=aiPlan.power;powerUI();
 }
 // The preview and the shot use one plan, including across a pause.
 clearTimeout(aiTimer);
 aiTimer=setTimeout(()=>{
  if(paused||!bot()||phase!=="aim"||!aiPlan)return;
  free=false;shoot();
 },bonusShot?1650:1300);
}
