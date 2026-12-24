"use strict";

const zoneShapes=[
 {name:"圓形",sides:0},
 {name:"正三角形",sides:3},
 {name:"菱形",sides:4},
 {name:"正五邊形",sides:5},
 {name:"正六邊形",sides:6,rotation:0},
 {name:"正八邊形",sides:8,rotation:Math.PI/8}
];
let zone;

function randomZone(){
 const choices=zoneShapes.filter(shape=>shape!==zone?.shape);
 return createZone(choices[Math.floor(Math.random()*choices.length)]);
}

function createZone(shape){
 // Preserve the original 240 × 240 playing area for every shape.
 const area=240*240,x=W/2,y=H/2;
 const {sides,rotation=-Math.PI/2}=shape;
 const step=2*Math.PI/(sides||96);
 const radius=sides?Math.sqrt(2*area/(sides*Math.sin(step))):Math.sqrt(area/Math.PI);
 const rx=sides===4?180:radius,ry=sides===4?area/(2*rx):radius;
 // For a circle only the artwork uses samples. Rules use its exact radius.
 const points=Array.from({length:sides||96},(_,i)=>({
  x:x+rx*Math.cos(rotation+i*step),y:y+ry*Math.sin(rotation+i*step)
 }));
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const edges=sides?points.map((a,i)=>{
  const b=points[(i+1)%sides],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  // Outward unit normals for clockwise vertices in table coordinates.
  return {a,length,nx:dy/length,ny:-dx/length};
 }):[];
 return {shape,x,y,points,edges,radius:sides?0:radius,
  l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...ys),b:Math.max(...ys)};
}

function edgeClearance(e,p){
 return (e.a.x-p.x)*e.nx+(e.a.y-p.y)*e.ny;
}
function zoneClearance(p){
 if(zone.radius)return zone.radius-Math.hypot(p.x-zone.x,p.y-zone.y);
 let distance=Infinity;
 for(const e of zone.edges)distance=Math.min(distance,edgeClearance(e,p));
 return distance;
}
// A ball whose centre rests exactly on the line is still in the zone.
function inside(p){return zoneClearance(p)>=-1e-8}

function obstacleIntersectsZone(o,gap){
 if(zone.radius)return obstacleDistance(o,zone.x,zone.y)<zone.radius+gap;
 if(inside(o))return true;
 // Sweep each finite edge against the obstacle, including its rounded clearance.
 return zone.edges.some(e=>obstacleRayDistance(o,e.a,-e.ny,e.nx,gap)<=e.length);
}

// Distance from an interior point to the first boundary along a unit direction.
function zoneExitDistance(p,dx,dy){
 if(zone.radius){
  const x=zone.x-p.x,y=zone.y-p.y,across=x*dy-y*dx;
  return Math.max(0,x*dx+y*dy+Math.sqrt(Math.max(0,zone.radius**2-across**2)));
 }
 let distance=Infinity;
 for(const e of zone.edges){
  const speed=dx*e.nx+dy*e.ny;
  if(speed>1e-10)distance=Math.min(distance,edgeClearance(e,p)/speed);
 }
 return Math.max(0,distance);
}

function rackBalls(count=30+Math.floor(Math.random()*11)){
 // Leave space between the balls and the outline in the perspective view.
 const rack=[],margin=R+6,spacing=2*R+8;
 function hasSpace(x,y,gap){
  for(const b of rack){
   const d2=(b.x-x)**2+(b.y-y)**2;
   if(d2<gap**2)return false;
   if(d2<spacing**2){
    const p=project(x,y),q=project(b.x,b.y);
    if(Math.hypot(p.x-q.x,p.y-q.y)<ballRadius(y)+ballRadius(b.y)+.5)return false;
   }
  }
  return true;
 }
 for(let i=0;i<4000&&rack.length<count;i++){
  const x=zone.l+Math.random()*(zone.r-zone.l),y=zone.t+Math.random()*(zone.b-zone.t);
  const gap=i<500?spacing:2*R+4;
  if(zoneClearance({x,y})>=margin&&hasSpace(x,y,gap))rack.push({x,y,vx:0,vy:0});
 }
 if(rack.length<count){
  // Draw a random subset of the staggered grid, spanning the whole frame.
  rack.length=0;
  for(let row=0,y=zone.t+margin;y<=zone.b-margin;row++,y+=spacing*.88){
   for(let x=zone.l+margin+(row%2)*spacing/2;x<=zone.r-margin;x+=spacing)
    if(zoneClearance({x,y})>=margin)rack.push({x,y,vx:0,vy:0});
  }
  while(rack.length>count)rack.splice(Math.floor(Math.random()*rack.length),1);
 }
 return rack;
}
