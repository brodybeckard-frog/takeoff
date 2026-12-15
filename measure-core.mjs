import {lengthFeet} from './plan-core.mjs';
export function distance(a,b){return Math.hypot(b.x-a.x,b.y-a.y);}
export function pathLength(points){return points.slice(1).reduce((s,p,i)=>s+distance(points[i],p),0);}
export function calibrate(points,feet){const d=pathLength(points);if(points.length!==2||!Number.isFinite(feet)||feet<=0||d<1)throw new Error('Choose two distinct endpoints and enter a positive known distance.');return feet/d;}
export function parseDistance(text){const s=String(text).trim();const n=/^\d+(?:\.\d+)?$/.test(s)?Number(s):lengthFeet(s);if(!Number.isFinite(n)||n<=0)throw new Error('Enter a positive distance, such as 24, 24 ft, or 24\' 6". Bare numbers are feet.');return n;}
export function printedScale(text){const s=String(text).replace(/[″“”]/g,'"').replace(/[′‘’]/g,"'");let m=s.match(/(\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)\s*"\s*=\s*(\d+(?:\.\d+)?)\s*(?:'|ft)/i);if(m){const parts=m[1].split('/').map(Number),inches=parts.length===2?parts[0]/parts[1]:parts[0];return inches>0&&Number(m[2])>0?Number(m[2])/(72*inches):null;}m=s.match(/(?:^|\bscale\s*[:=]?\s*)1\s*:\s*(\d+(?:\.\d+)?)/i);return m&&Number(m[1])>0?Number(m[1])/864:null;}
export function findScales(lines){const found=[];for(const line of lines){const factor=printedScale(line);if(factor&&!found.some(s=>s.factor===factor))found.push({factor,label:line.trim().slice(0,100)});}return found;}
export function selectedTotal(rows){return rows.filter(r=>r.selected).reduce((s,r)=>s+traceQuantity(r),0);}
export function polygonArea(points){return Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p.x*q.y-q.x*p.y;},0))/2;}
export function traceQuantity(t){return t.kind==='area'?(t.pixelArea??polygonArea(t.points))*t.factor*t.factor:pathLength(t.points)*t.factor;}
export function snapPoint(p,anchors,tolerance){let best=p,bestDistance=tolerance;for(const a of anchors){const d=distance(p,a);if(d<bestDistance){best={...a};bestDistance=d;}}return best;}
// Flood only a bounded white region. Boundary gaps are never silently bridged.
export function fillRegion(rgba,width,height,seedX,seedY){
 const total=width*height;if(total>2500000)throw new Error('Zoom out before using room fill.');
 const blocked=new Uint8Array(total),visited=new Uint8Array(total),queue=new Int32Array(total);
 for(let i=0;i<total;i++){const j=i*4;blocked[i]=rgba[j+3]>32&&(rgba[j]*.2126+rgba[j+1]*.7152+rgba[j+2]*.0722)<190?1:0;}
 const x=Math.floor(seedX),y=Math.floor(seedY);if(x<0||y<0||x>=width||y>=height||blocked[y*width+x])throw new Error('Click in the clear interior of a room, away from text and wall lines.');
 let head=0,tail=1;queue[0]=y*width+x;visited[queue[0]]=1;
 while(head<tail){const i=queue[head++],px=i%width,py=Math.floor(i/width);if(px===0||py===0||px===width-1||py===height-1)throw new Error('This region reaches the page edge. Use Trace area to close doorways and open boundaries.');
 for(const next of [i-1,i+1,i-width,i+width])if(!blocked[next]&&!visited[next]){visited[next]=1;queue[tail++]=next;}
 }
 if(tail<25||tail>total*.8)throw new Error('This does not look like a bounded room. Use Trace area instead.');
 const spans=[];for(let yy=0;yy<height;yy++){for(let xx=0;xx<width;xx++){if(!visited[yy*width+xx])continue;const start=xx;while(xx+1<width&&visited[yy*width+xx+1])xx++;spans.push([start,yy,xx-start+1]);}}
 if(spans.length>12000)throw new Error('This region is too complex. Use Trace area instead.');
 return {spans,pixels:tail};
}
