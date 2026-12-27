ls=>ls.map(l=>{
 const c=l.querySelector('.gift-contents'),b=l.querySelector('.gift-lid'),z=l.querySelector('.gift-closed');
 const size=Math.ceil(Math.max(l.offsetWidth,l.offsetHeight)*3),offset=Math.floor(size/3);
 function raster(img){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const css=getComputedStyle(img),w=img.offsetWidth,h=img.offsetHeight,origin=css.transformOrigin.split(' ').map(parseFloat),m=new DOMMatrix(css.transform==='none'?undefined:css.transform);
  let dw=w,dh=h,dx=0,dy=0;
  if(css.objectFit==='contain') {const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);dw=img.naturalWidth*scale;dh=img.naturalHeight*scale;dx=(w-dw)/2;dy=css.objectPosition.endsWith('100%')||css.objectPosition.endsWith('bottom')?h-dh:(h-dh)/2;}
  ctx.translate(offset+img.offsetLeft+origin[0],offset+img.offsetTop+origin[1]);ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);ctx.translate(-origin[0],-origin[1]);ctx.drawImage(img,dx,dy,dw,dh);return ctx.getImageData(0,0,size,size).data;
 }
 const coin=raster(c),lid=raster(b);let overlap=0,coinPixels=0;
 for(let i=3;i<coin.length;i+=4){if(coin[i]>100){coinPixels++;if(lid[i]>100)overlap++;}}
 return {overlap,coinPixels,content:getComputedStyle(c).opacity,closed:getComputedStyle(z).visibility};
})
