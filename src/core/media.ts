import {uuid} from './identity'
import type {Asset} from './repository'
export const MIB=1024*1024
export const MEDIA_LIMITS={imageInput:8*MIB,imageStored:2*MIB,gif:5*MIB,longest:2560,maxPixels:40_000_000,maxSide:10000}
export type MediaKind='image/png'|'image/jpeg'|'image/webp'|'image/gif'
export function identify(bytes:Uint8Array):MediaKind|null{
  const ascii=(a:number,b:number)=>String.fromCharCode(...bytes.slice(a,b))
  if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'image/jpeg'
  if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return 'image/png'
  if(ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP')return 'image/webp'
  if(['GIF87a','GIF89a'].includes(ascii(0,6)))return 'image/gif'
  return null
}
export function isAnimatedOther(bytes:Uint8Array,kind:MediaKind){
  // Inspect chunk headers, not a coincidental byte sequence in image payload.
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(kind==='image/png'){for(let off=8;off+12<=bytes.length;){const len=view.getUint32(off),type=String.fromCharCode(...bytes.slice(off+4,off+8));if(type==='acTL')return true;if(len>bytes.length-off-12)break;off+=12+len}}
  if(kind==='image/webp'){for(let off=12;off+8<=bytes.length;){const type=String.fromCharCode(...bytes.slice(off,off+4)),len=view.getUint32(off+4,true);if(type==='ANIM'||type==='ANMF')return true;if(len>bytes.length-off-8)break;off+=8+len+(len%2)}}
  return false
}
const ext=(mime:string)=>mime==='image/jpeg'?'jpg':mime.split('/')[1]
export const safeName=(original:string,mime:string)=>{const stem=original.replace(/\.[^.]+$/,'').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'').trim().slice(0,100)||'Image';return stem+'.'+ext(mime)}
const blobFromCanvas=(canvas:HTMLCanvasElement,mime:string,quality:number)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not encode image')),mime,quality))
function loadImage(blob:Blob):Promise<{img:HTMLImageElement;release:()=>void}>{
  const url=URL.createObjectURL(blob),img=new Image()
  return new Promise((resolve,reject)=>{img.onload=()=>resolve({img,release:()=>URL.revokeObjectURL(url)});img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('This image is corrupt or unsupported'))};img.src=url})
}
function draw(img:HTMLImageElement,width:number,height:number){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing unavailable')
  ctx.drawImage(img,0,0,width,height);return canvas
}
export async function prepareMedia(file:File):Promise<Asset>{
  if(file.size>MEDIA_LIMITS.imageInput)throw Error('Choose an image of 8 MiB or less')
  const bytes=new Uint8Array(await file.arrayBuffer()),kind=identify(bytes)
  if(!kind)throw Error('Choose JPG, PNG, WebP or GIF (SVG is not supported)')
  if(kind==='image/gif'&&file.size>MEDIA_LIMITS.gif)throw Error('GIFs must be 5 MiB or less')
  if(isAnimatedOther(bytes,kind))throw Error('Use GIF for animation; animated PNG/WebP are not supported yet')
  const source=new Blob([bytes],{type:kind})
  const {img,release}=await loadImage(source)
  try{
    let width=img.naturalWidth,height=img.naturalHeight
    if(!width||!height||width*height>MEDIA_LIMITS.maxPixels||Math.max(width,height)>MEDIA_LIMITS.maxSide)throw Error('Image dimensions are too large; resize it first')
    let blob=source,poster:Blob|undefined
    if(kind==='image/gif'){
      if(Math.max(width,height)>4096)throw Error('GIF dimensions must be at most 4096 px')
      const scale=Math.min(1,640/Math.max(width,height))
      poster=await blobFromCanvas(draw(img,Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))),'image/webp',.78)
    }else if(source.size>MEDIA_LIMITS.imageStored||Math.max(width,height)>MEDIA_LIMITS.longest){
      let scale=Math.min(1,MEDIA_LIMITS.longest/Math.max(width,height)),quality=.9
      const originalW=width,originalH=height,mime=kind==='image/jpeg'?'image/jpeg':'image/webp'
      for(let i=0;i<18;i++){
        width=Math.max(1,Math.round(originalW*scale));height=Math.max(1,Math.round(originalH*scale))
        blob=await blobFromCanvas(draw(img,width,height),mime,quality)
        if(blob.size<=MEDIA_LIMITS.imageStored)break
        if(quality>.55&&blob.type!=='image/png')quality-=.1;else{scale*=.8;quality=.82}
      }
      if(blob.size>MEDIA_LIMITS.imageStored)throw Error('Could not compress image within 2 MiB; resize it first')
    }
    const hash=crypto.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join(''):uuid()
    return {id:uuid(),hash,name:safeName(file.name,blob.type),mime:blob.type,width,height,size:blob.size,blob,poster,createdAt:Date.now()}
  }finally{release()}
}
