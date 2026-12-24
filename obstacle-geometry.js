"use strict";

// Signed distance from the two face offsets. Outside a corner use radial distance.
function obstacleBoxDistance(dx,dy){
 return dx>0&&dy>0?Math.hypot(dx,dy):Math.max(dx,dy);
}

function obstacleDistance(o,x,y){
 const dx=x-o.x,dy=y-o.y;
 if(o.type==="circle")return Math.hypot(dx,dy)-o.hx;
 return obstacleBoxDistance(Math.abs(dx)-o.hx,Math.abs(dy)-o.hy);
}

function obstaclesOverlap(a,b,gap=0){
 if(a.type==="circle")return obstacleDistance(b,a.x,a.y)<a.hx+gap;
 if(b.type==="circle")return obstacleDistance(a,b.x,b.y)<b.hx+gap;
 return obstacleBoxDistance(Math.abs(a.x-b.x)-a.hx-b.hx,Math.abs(a.y-b.y)-a.hy-b.hy)<gap;
}

function obstacleNormal(o,p){
 let x=p.x-o.x,y=p.y-o.y;
 if(o.type==="rect"){
  const dx=Math.abs(x)-o.hx,dy=Math.abs(y)-o.hy;
  // A point inside the block escapes through its nearest face.
  if(dx<=0||dy<=0)return dx>=dy?{x:x<0?-1:1,y:0}:{x:0,y:y<0?-1:1};
  x=Math.sign(x)*dx;y=Math.sign(y)*dy;
 }
 const length=Math.hypot(x,y);
 return length?{x:x/length,y:y/length}:{x:1,y:0};
}

function bounceObstacle(ball,o){
 if(Math.abs(ball.x-o.x)>o.hx+R||Math.abs(ball.y-o.y)>o.hy+R)return 0;
 const depth=R-obstacleDistance(o,ball.x,ball.y);
 if(depth<0)return 0;
 const n=obstacleNormal(o,ball);
 ball.x+=depth*n.x;ball.y+=depth*n.y;
 const incoming=-(ball.vx*n.x+ball.vy*n.y);
 if(incoming<=0)return 0;
 ball.vx+=1.86*incoming*n.x;ball.vy+=1.86*incoming*n.y;
 return incoming;
}

// Sweep the ball centre against the obstacle expanded by the ball radius.
function obstacleRayDistance(o,origin,dx,dy,radius){
 const x=o.x-origin.x,y=o.y-origin.y;
 if(Math.abs(x)<=o.hx+radius+1e-8&&Math.abs(y)<=o.hy+radius+1e-8){
  const gap=obstacleDistance(o,origin.x,origin.y)-radius;
  if(gap< -1e-8)return 0;
  if(gap<=1e-8){
   const n=obstacleNormal(o,origin);
   return dx*n.x+dy*n.y< -1e-10?0:Infinity;
  }
 }
 function circleHit(cx,cy,r){
  const along=cx*dx+cy*dy,across=cx*dy-cy*dx;
  if(along<=0||Math.abs(across)>r+1e-10)return Infinity;
  return Math.max(0,along-Math.sqrt(Math.max(0,r*r-across*across)));
 }
 if(o.type==="circle")return circleHit(x,y,o.hx+radius);
 if(dx){
  const t=(x-Math.sign(dx)*(o.hx+radius))/dx;
  if(t>=0&&Math.abs(y-dy*t)<=o.hy)return t;
 }
 if(dy){
  const t=(y-Math.sign(dy)*(o.hy+radius))/dy;
  if(t>=0&&Math.abs(x-dx*t)<=o.hx)return t;
 }
 // The four rounded corners remain after both flat faces miss.
 return Math.min(circleHit(x-o.hx,y-o.hy,radius),circleHit(x+o.hx,y-o.hy,radius),
                 circleHit(x-o.hx,y+o.hy,radius),circleHit(x+o.hx,y+o.hy,radius));
}
