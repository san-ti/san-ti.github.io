const headphoneEQ=(()=>{
 const $=id=>document.getElementById(id)
 const on=$('eqOn'),info=$('eqInfo'),chart=$('after'),button=$('explain')
 const outputs=[],sample=new Audio('aurora.mp3')
 const bands=[60,250,1000,4000,12000].map(hz=>({type:'PK',hz,q:1,gain:0}))
 let imported=[],preamp=0,name='',preview,frame,illustrating=false
 const hz=i=>20*1000**(i/400)
 const frequencies=Float32Array.from({length:401},(_,i)=>hz(i))
 const analysis=new OfflineAudioContext(1,1,48000)
 // Audio EQ Cookbook coefficients allow adjustable Q on AutoEq shelf filters.
 function biquad(ctx,{type,hz,q,gain}){
   const w=2*Math.PI*hz/ctx.sampleRate,c=Math.cos(w),A=10**(gain/40),alpha=Math.sin(w)/(2*q)
   const u=A+1,v=A-1,k=2*Math.sqrt(A)*alpha
   if(type==='PK')return ctx.createIIRFilter([1+alpha*A,-2*c,1-alpha*A],[1+alpha/A,-2*c,1-alpha/A])
   if(type==='LSC')return ctx.createIIRFilter([A*(u-v*c+k),2*A*(v-u*c),A*(u-v*c-k)],[u+v*c+k,-2*(v+u*c),u+v*c-k])
   return ctx.createIIRFilter([A*(u+v*c+k),-2*A*(v+u*c),A*(u+v*c-k)],[u-v*c+k,2*(v-u*c),u-v*c-k])
 }
 const filters=()=>[...imported,...bands].filter(f=>f.gain!==0)
 function response(){
   const db=new Float32Array(401),mag=new Float32Array(401),phase=new Float32Array(401)
   for(const f of filters()){
     biquad(analysis,f).getFrequencyResponse(frequencies,mag,phase)
     for(let i=0;i<401;i++)db[i]+=20*Math.log10(Math.max(.00001,mag[i]))
   }
   return db
 }
 let trim=0
 function rebuild(route){
   const {ctx,input}=route,now=ctx.currentTime,previous=route.path
   const entry=ctx.createGain(),volume=ctx.createGain()
   input.connect(entry);entry.gain.value=10**((on.checked?trim:0)/20)
   let node=entry
   if(on.checked)for(const f of filters())node=node.connect(biquad(ctx,f))
   node.connect(volume).connect(ctx.destination)
   volume.gain.value=previous?0:1;volume.gain.setTargetAtTime(1,now,.009)
   route.path={entry,volume}
   if(previous){
     previous.volume.gain.setTargetAtTime(0,now,.009)
     setTimeout(()=>{input.disconnect(previous.entry);previous.volume.disconnect()},100)
   }
 }
 function connect(ctx,input){const route={ctx,input};outputs.push(route);rebuild(route)}
 function parse(text){
   const list=[]
   let pad=0
   for(const line of text.split(/\r?\n/).map(v=>v.trim())){
     if(!line||line.startsWith('#')||/^Filter\s+\d+:\s+OFF\b/i.test(line))continue
     const p=line.match(/^Preamp:\s*([-+.\d]+)\s*dB$/i)
     if(p){pad=Number(p[1]);if(!Number.isFinite(pad)||Math.abs(pad)>40)throw Error();continue}
     const m=line.match(/^Filter\s+\d+:\s+ON\s+(PK|LSC|HSC)\s+Fc\s+([.\d]+)\s*Hz\s+Gain\s+([-+.\d]+)\s*dB\s+Q\s+([.\d]+)$/i)
     if(!m)throw Error()
     const hz=+m[2],gain=+m[3],q=+m[4]
     if(!(hz>=10&&hz<=20000&&Math.abs(gain)<=30&&q>=.05&&q<=50))throw Error()
     list.push({type:m[1].toUpperCase(),hz,gain,q})
   }
   if(!list.length||list.length>32)throw Error()
   return {list,pad}
 }
 const example=Array.from(frequencies,f=>{
   const bump=(center,width)=>Math.exp(-((Math.log2(f/center)/width)**2))
   return 6*bump(72,1.5)-4*bump(650,1.15)+7*bump(3600,.65)-6*bump(9400,.58)
 })
 function plot(data,scale){
   return Array.from(data,(v,i)=>(i?'L':'M')+(40+i)+' '+(85-70*v/scale).toFixed(2)).join('')
 }
 function grid(scale){
   $('guides').innerHTML=[scale,scale/2,0,-scale/2,-scale].map(v=>{
     const y=85-70*v/scale
     return '<path d="M40 '+y+'H440" stroke="'+(v?'#dddeda':'#80837c')+'"/><text x="32" y="'+(y+4)+'" text-anchor="end">'+(v>0?'+':'')+v+'</text>'
   }).join('')+[20,100,1000,10000,20000].map(f=>'<text text-anchor="middle" y="180" x="'+(40+400*Math.log10(f/20)/3)+'">'+(f>=1000?f/1000+'k':f)+'</text>').join('')+'<text x="431" y="194">Hz</text>'
 }
 function live(db=response()){
   cancelAnimationFrame(frame);illustrating=false
   const scale=Math.max(12,6*Math.ceil(Math.max(...db.map(Math.abs))/6))
   grid(scale);$('before').setAttribute('d',plot(db,scale))
   chart.setAttribute('d',plot(on.checked?db:db.map(()=>0),scale))
   $('chartTitle').textContent='Filter gain (dB) · Before preamp'
   $('curveLabel').textContent=on.checked?'Orange · Applied EQ':'Dashed · Saved EQ　 Orange · Bypass'
   button.textContent='Show example'
 }
 function illustrate(){
   if(illustrating){live();return}
   illustrating=true;grid(12);button.textContent='Live EQ'
   $('before').setAttribute('d',plot(example,12))
   $('chartTitle').textContent='Example · Difference from target (dB)'
   $('curveLabel').textContent='Dashed · Example headphones　 Orange · Corrected'
   const start=performance.now()
   function animate(now){
     const t=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,Math.max(0,(now-start-400)/2300))
     chart.setAttribute('d',plot(example.map(v=>v*(1-.94*t*t*(3-2*t))),12))
     if(t<1)frame=requestAnimationFrame(animate)
   }
   frame=requestAnimationFrame(animate)
 }
 button.onclick=illustrate
 function update(){
   const db=response()
   trim=Math.min(preamp,-Math.max(0,...db))
   $('headroom').textContent='Preamp '+(on.checked?trim:0).toFixed(1)+' dB'
   $('eqState').textContent=on.checked?'On':'Off'
   info.textContent=(name||'Manual EQ')+' · '+(on.checked?(filters().length?'Active':'Flat · Adjust a band or load a file'):'Bypassed')
   outputs.forEach(rebuild);live(db)
 }
 const sliders=bands.map(b=>{
   const label=document.createElement('label')
   label.innerHTML=(b.hz>=1000?b.hz/1000+' kHz':b.hz+' Hz')+'<input type="range" min="-10" max="10" step="0.5" value="0"><output>0 dB</output>'
   $('manual').append(label)
   const input=label.querySelector('input')
   input.oninput=()=>{b.gain=+input.value;label.lastChild.value=b.gain+' dB';on.checked=true;update()}
   return input
 })
 function clearBands(){sliders.forEach((s,i)=>{bands[i].gain=0;s.value=0;s.nextElementSibling.value='0 dB'})}
 on.onchange=update
 $('eqFile').onchange=async e=>{
   const file=e.target.files[0];if(!file)return
   try{
     if(file.size>65536)throw Error()
     const {list,pad}=parse(await file.text())
     clearBands();imported=list;preamp=pad;name=file.name;on.checked=true;update()
   }catch{info.textContent='Use an AutoEq ParametricEQ.txt file with PK, LSC or HSC filters. Settings unchanged.'}
   e.target.value=''
 }
 $('clearEQ').onclick=()=>{clearBands();imported=[];name='';preamp=0;on.checked=false;update()}
 sample.loop=true
 $('previewEQ').onclick=async()=>{
   if(!sample.paused){sample.pause();return}
   leaveHero();window.stopLabs?.()
   if(!preview){preview=new AudioContext();connect(preview,preview.createMediaElementSource(sample))}
   await preview.resume();await sample.play()
 }
 sample.onplay=()=>$('previewEQ').textContent='Pause sample'
 sample.onpause=()=>$('previewEQ').textContent='Play sample'
 document.addEventListener('visibilitychange',()=>{if(document.hidden)sample.pause()})
 const observer=new IntersectionObserver(([e])=>{
   if(e.isIntersecting){if(!chart.hasAttribute('d'))illustrate()}
   else sample.pause()
 })
 observer.observe($('equalizer'))
 return {connect,stop:()=>sample.pause()}
})()
