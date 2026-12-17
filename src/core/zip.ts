// Bounded ZIP reader/writer for offline OOXML and portable notes. No filesystem writes.
export const ZIP_LIMITS={file:128*1048576,total:160*1048576,entry:32*1048576,entries:2500}
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true})
const table=new Uint32Array(256)
for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;table[i]=c>>>0}
export function crc32(bytes:Uint8Array){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function need(ok:unknown,message:string):asserts ok{if(!ok)throw Error(message)}
export function safePath(p:string){
 need(typeof p==='string'&&p.length>0&&p.length<=512&&!/[\\\u0000-\u001f\u007f]/.test(p)&&!p.startsWith('/')&&!p.includes(':')&&!p.split('/').some((s,i,a)=>s==='.'||s==='..'||(!s&&i!==a.length-1)),'Unsafe archive path')
 return p
}
export function resolvePackagePath(base:string,target:string){
 if(!target||target.length>1000||/[\\\u0000-\u001f]/.test(target)||/^[a-z][a-z0-9+.-]*:/i.test(target)||target.startsWith('//')||target.includes('?')||target.includes('#'))return null
 try{target=decodeURIComponent(target)}catch{return null}
 if(/[\\\u0000-\u001f:]/.test(target))return null
 const out=target.startsWith('/')?[]:base.split('/').slice(0,-1)
 for(const part of target.split('/')){if(!part||part==='.')continue;if(part==='..'){if(!out.length)return null;out.pop()}else out.push(part)}
 try{return safePath(out.join('/'))}catch{return null}
}
export type ZipFile={name:string;data:Blob|string|Uint8Array<ArrayBuffer>}
export async function createZip(files:ZipFile[],mime='application/zip'):Promise<Blob>{
 need(files.length>0&&files.length<=ZIP_LIMITS.entries,'Too many archive entries')
 const local:BlobPart[]=[],central:Uint8Array<ArrayBuffer>[]=[],names=new Set<string>();let offset=0,total=0
 for(const f of files){
  const name=enc.encode(safePath(f.name));need(!f.name.endsWith('/')&&!names.has(f.name),'Duplicate archive entry');names.add(f.name)
  const data=typeof f.data==='string'?enc.encode(f.data):f.data instanceof Blob?new Uint8Array(await f.data.arrayBuffer()):f.data
  need(data.length<=ZIP_LIMITS.entry,'Archive entry exceeds size limit');total+=data.length;need(total<=ZIP_LIMITS.file,'Archive exceeds 128 MiB')
  const crc=crc32(data),h=new Uint8Array(30+name.length),v=new DataView(h.buffer)
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(8,0,true);v.setUint16(12,0x21,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);h.set(name,30)
  const c=new Uint8Array(46+name.length),w=new DataView(c.buffer)
  w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(10,0,true);w.setUint16(14,0x21,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,name.length,true);w.setUint32(42,offset,true);c.set(name,46)
  local.push(h,data);central.push(c);offset+=h.length+data.length
 }
 const size=central.reduce((n,c)=>n+c.length,0),end=new Uint8Array(22),e=new DataView(end.buffer)
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true)
 need(offset+size+22<=ZIP_LIMITS.file,'Archive exceeds 128 MiB')
 return new Blob([...local,...central,end],{type:mime})
}
type Entry={name:string;size:number;compressed:number;crc:number;method:number;offset:number}
export class ZipReader{
 private entries=new Map<string,Entry>()
 private cache=new Map<string,Uint8Array<ArrayBuffer>>()
 private constructor(private bytes:Uint8Array<ArrayBuffer>){}
 static async open(file:Blob){
  need(file.size>=22&&file.size<=ZIP_LIMITS.file,'Archive is invalid or exceeds 128 MiB')
  const reader=new ZipReader(new Uint8Array(await file.arrayBuffer()));reader.index();return reader
 }
 private index(){
  const b=this.bytes,v=new DataView(b.buffer,b.byteOffset,b.byteLength),u16=(x:number)=>v.getUint16(x,true),u32=(x:number)=>v.getUint32(x,true)
  let e=-1;for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(u32(p)===0x06054b50&&p+22+u16(p+20)===b.length){e=p;break}
  need(e>=0,'Invalid ZIP directory');need(u16(e+4)===0&&u16(e+6)===0&&u16(e+8)===u16(e+10),'Multi-disk ZIP is not supported')
  const count=u16(e+10),size=u32(e+12),start=u32(e+16);need(count>0&&count<=ZIP_LIMITS.entries&&start+size===e,'Invalid or oversized ZIP directory')
  let pos=start,total=0;const spans:{start:number;end:number}[]=[]
  for(let i=0;i<count;i++){
   need(pos+46<=e&&u32(pos)===0x02014b50,'Invalid ZIP entry header')
   const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),compressed=u32(pos+20),bytes=u32(pos+24),nl=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),offset=u32(pos+42)
   need(!(flags&~(0x800|0x8|0x6))&&[0,8].includes(method)&&u16(pos+34)===0,'Encrypted or unsupported ZIP format')
   need(nl>0&&pos+46+nl+extra+comment<=e&&bytes<=ZIP_LIMITS.entry,'Invalid or oversized ZIP entry')
   const name=safePath(dec.decode(b.slice(pos+46,pos+46+nl)));need(!this.entries.has(name),'Duplicate archive path')
   total+=bytes;need(total<=ZIP_LIMITS.total,'Expanded archive exceeds 160 MiB')
   need(offset+30<=start&&u32(offset)===0x04034b50&&u16(offset+6)===flags&&u16(offset+8)===method,'ZIP local header mismatch')
   const ln=u16(offset+26),lx=u16(offset+28),body=offset+30+ln+lx
   need(body<=start&&body+compressed<=start&&dec.decode(b.slice(offset+30,offset+30+ln))===name,'ZIP data outside archive or mismatched path')
   if(!(flags&8))need(u32(offset+14)===crc&&u32(offset+18)===compressed&&u32(offset+22)===bytes,'ZIP size or CRC header mismatch')
   if(method===0)need(compressed===bytes,'Invalid stored ZIP size')
   spans.push({start:offset,end:body+compressed})
   this.entries.set(name,{name,size:bytes,compressed,crc,method,offset:body});pos+=46+nl+extra+comment
  }
  need(pos===e,'Unexpected ZIP directory data')
  spans.sort((a,b)=>a.start-b.start);for(let i=1;i<spans.length;i++)need(spans[i-1].end<=spans[i].start,'Overlapping ZIP entries')
 }
 names(){return [...this.entries.keys()].filter(n=>!n.endsWith('/'))}
 has(name:string){return this.entries.has(name)&&!name.endsWith('/')}
 async get(name:string,max=ZIP_LIMITS.entry):Promise<Uint8Array<ArrayBuffer>>{
  const entry=this.entries.get(name);need(entry&&!name.endsWith('/'),'Archive entry missing: '+name);need(entry.size<=max,'Archive entry exceeds import limit')
  const cached=this.cache.get(name);if(cached)return cached
  const data=this.bytes.subarray(entry.offset,entry.offset+entry.compressed);let out:Uint8Array<ArrayBuffer>
  if(entry.method===0)out=data.slice()
  else{
   let stream:DecompressionStream
   try{stream=new DecompressionStream('deflate-raw')}catch{throw Error('This browser cannot decompress Word or ZIP files. Use a current browser.')}
   const reader=new Blob([data]).stream().pipeThrough(stream).getReader(),parts:Uint8Array[]=[];let size=0
   try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>entry.size||size>max){await reader.cancel();throw Error('Expanded ZIP entry exceeds declared size')}parts.push(r.value)}}finally{reader.releaseLock()}
   need(size===entry.size,'ZIP entry size mismatch');out=new Uint8Array(size);let at=0;for(const p of parts){out.set(p,at);at+=p.length}
  }
  need(crc32(out)===entry.crc,'ZIP entry checksum failed');this.cache.set(name,out);return out
 }
 async text(name:string,max=8*1048576){return dec.decode(await this.get(name,max))}
}
