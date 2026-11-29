// Conservative rotated bounds; preserve relative positions of an inserted group.
export function bounds(e){const a=(e.rotation||0)*Math.PI/180,w=Math.abs(e.w*Math.cos(a))+Math.abs(e.h*Math.sin(a)),h=Math.abs(e.w*Math.sin(a))+Math.abs(e.h*Math.cos(a));return {left:e.x+e.w/2-w/2,right:e.x+e.w/2+w/2,top:e.y+e.h/2-h/2,bottom:e.y+e.h/2+h/2};}
export function parkLayers(elements,width,height){if(!elements.length)return;const b=elements.map(bounds),left=Math.min(...b.map(x=>x.left)),top=Math.min(...b.map(x=>x.top)),bottom=Math.max(...b.map(x=>x.bottom));const dx=width+40-left,dy=(height-top-bottom)/2;for(const e of elements){e.x+=dx;e.y+=dy;}}
export function intersectsCanvas(e,width,height){const b=bounds(e);return b.right>0&&b.left<width&&b.bottom>0&&b.top<height;}
