// The worker and its in-memory filesystem are discarded after each import.
import * as h5 from './vendor/h5wasm/hdf5_hl.js'
self.onmessage=async ({data:file})=>{
 try{
   if(file.size>128*1024*1024)throw Error('Choose a SOFA file under 128 MB.')
   await h5.ready
   h5.FS.writeFile('local.sofa',new Uint8Array(await file.arrayBuffer()))
   const f=new h5.File('local.sofa','r')
   const ir=f.get('Data.IR'),pos=f.get('SourcePosition')
   if(String(f.attrs.SOFAConventions?.value)!=='SimpleFreeFieldHRIR'||!ir||!pos)
     throw Error('Choose a SimpleFreeFieldHRIR SOFA file.')
   const [m,r,n]=ir.shape
   if(ir.shape.length!==3||r!==2||!m||!n||n>16384||m*n>12000000||pos.shape.join()!==m+',3')
     throw Error('Expected two ears and up to 12 million samples per ear.')
   const rate=Number(f.get('Data.SamplingRate').value[0])
   const delay=Float32Array.from(f.get('Data.Delay')?.value||[0,0])
   const type=String(pos.attrs.Type?.value).toLowerCase()
   const coords=pos.value,dir=new Float32Array(m*3)
   if(!['spherical','cartesian'].includes(type)||!(rate>=8000&&rate<=192000)||
      ![2,m*2].includes(delay.length)||!delay.every(d=>Number.isFinite(d)&&Math.abs(d)<rate*.2))
     throw Error('Unsupported position, delay or sample rate.')
   const rad=String(pos.attrs.Units?.value).includes('radian')?1:Math.PI/180
   for(let i=0;i<m*3;i+=3){
     let x=coords[i],y=coords[i+1],z=coords[i+2]
     if(type==='spherical'){
       const a=x*rad,e=y*rad
       x=Math.cos(a)*Math.cos(e);y=Math.sin(a)*Math.cos(e);z=Math.sin(e)
     }
     const len=Math.hypot(x,y,z)
     if(!(len>0&&Number.isFinite(len)))throw Error('Invalid measurement position.')
     dir.set([x/len,y/len,z/len],i)
   }
   const data=Float32Array.from(ir.value)
   if(!data.every(Number.isFinite)||!data.some(v=>v!==0))throw Error('No usable impulse responses.')
   f.close()
   self.postMessage({dir,data,n,m,rate,delay},[dir.buffer,data.buffer,delay.buffer])
 }catch(e){self.postMessage({error:e.message||'Cannot read this file.'})}
}
