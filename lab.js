const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),play=document.querySelector('#play')
const {sin,cos,PI}=Math,tau=2*PI
let ac,gain,playing=false,depth=3
const head=new Image()
head.src='listener.png?v=profile'
const orbit=document.querySelector('#orbit'),statusLine=document.querySelector('#status')
const meter=document.querySelector('#level'),caption=document.querySelector('figcaption b')
let analyser,samples,angleSlider,angleOut
const controls=document.createElement('div')
controls.className='sound-controls'
controls.innerHTML=`<label>Music<select id="music"><option>Glass bells</option><option>Soft keys</option><option>Night pulse</option></select></label>
<label>Room size<select id="room"><option>Dry / no room</option><option>Small studio</option><option selected>Medium room</option><option>Large hall</option></select></label>`
document.querySelector('.actions').before(controls)
const music=controls.querySelector('#music'),room=controls.querySelector('#room')
const scene=new Audio('scene.wav')
let elevation=0,reflection=.7
const experiments=[
['Binaural listening','Move the source from left to right around your head. Check sounds to mix them. Select a name to edit its position or enable its own orbit. Use the browser HRTF or load a local SimpleFreeFieldHRIR .sofa file. The nearest measured direction supplies the left and right filters. Try closing your eyes as you listen.','Azimuth',-180,180,0],
['Sound event localization','Listen for footsteps on the left, a bell on the right and a voice straight ahead. Scrub to replay an overlap. The labels follow a scripted stereo mix.','Scene time',0,60,0],
['Room acoustics','Compare the same music in different spaces. Listen for the first echoes and how long the sound lingers between notes. These rooms are simulations.','Room size',0,3,2],
['VR & AR sound placement','Drag a colored source to change its angle and distance. Zero degrees points straight out from the face at ear height. Raise it above ear level or move it farther away. Orange wavefronts approach the head and blue reflections fade outward. Motion is slowed and distances are compressed for visibility.','Distance in meters',1,10,3]]
experiments.forEach(([title,desc,name,min,max,val],i)=>{
 const el=document.createElement('details')
 el.innerHTML='<summary><span class="mono">0'+(i+1)+'</span>'+title+'</summary><section><p>'+desc+'</p><label>'+name+'<input type="range" min="'+min+'" max="'+max+'" value="'+val+'"></label><output></output></section>'
 document.querySelector('#rows').append(el)
 const slider=el.querySelector('input'),out=el.querySelector('output'),box=el.querySelector('section')
 if(i===1){
   const btn=document.createElement('button')
   btn.className='scene';btn.textContent='Play scene';box.append(btn)
   const labels=()=>{
     const t=scene.currentTime;if(scene.ended)return
     slider.value=Math.round(t*10)
     out.value=t.toFixed(1)+' s · '+[t<3.1?'Footsteps −45°':'',t>=1.8&&t<4.8?'Bell +60°':'',t>=3.9&&t<6?'Speech 0°':''].filter(Boolean).join(' / ')
     if(!scene.paused)requestAnimationFrame(labels)
   }
   btn.onclick=()=>{
     if(!scene.paused)return scene.pause()
     if(playing)toggle()
     if(scene.currentTime>=5.99)scene.currentTime=0
     scene.play().catch(()=>out.value='Could not load scene audio. Please reload.')
   }
   scene.onplay=()=>{btn.textContent='Pause scene';labels()}
   scene.onpause=()=>btn.textContent='Play scene'
   scene.onended=()=>{out.value='6.0 s · End of scene';slider.value=60}
   slider.oninput=()=>{scene.currentTime=slider.value/10;if(scene.paused)labels()}
   labels();return
 }
 if(i===3){
   box.id='xr';slider.id='distance'
   const view=canvas.cloneNode();view.id='xrView';view.width=1320;view.height=1150
   const panel=document.createElement('div')
   panel.append(...box.children)
   box.append(view,panel)
   panel.append(out)
 }
 if(i===0){angleSlider=slider;angleOut=out}
 if(i===2){
   slider.id='roomSlider'
   room.addEventListener('change',()=>{slider.value=room.selectedIndex;out.value=room.options[room.selectedIndex].text})
 }
 if(i!==1){
   const btn=document.createElement('button')
   btn.className='audio';btn.textContent='Play audio';btn.style.marginTop='22px'
   btn.onclick=toggle;(i===3?box.lastChild:box).append(btn)
 }
 function update(init=false){
 const v=+slider.value
 if(i===0)out.value=v+'°'
 if(i===2)out.value=room.options[v].text
 if(i===3)out.value=v+' m · '+(-20*Math.log10(v)).toFixed(1)+' dB · '+(1000*v/343).toFixed(1)+' ms'
 if(init===true)return
 if(i===0){setAngle(v*PI/180);start()}
 if(i===2){room.selectedIndex=v;applyRoom()}
 if(i===3){selected.d=v;sync();start()}
 }
 slider.oninput=update;update(true)
})
const xr=document.querySelector('#xrView')
const distance=document.querySelector('#distance');distance.step=.1
const geometry=document.querySelector('#geometry')
const panel=document.querySelector('#xr div')
const pairs=[]
function control(parent,title,min,max,value,unit,change){
 const label=document.createElement('label')
 label.innerHTML=title+' <output>'+value()+unit+'</output><input type="range" min="'+min+'" max="'+max+'" value="'+value()+'">'
 parent.append(label)
 const input=label.querySelector('input')
 input.oninput=()=>change(+input.value)
 if(title==='Distance')input.step=.1
 pairs.push(()=>{input.value=value();label.querySelector('output').value=value()+unit})
}

function adjust(){sync();start()}
control(geometry,'Distance',1,10,()=>depth,' m',v=>{distance.value=v;distance.oninput()})
for(const container of [geometry,panel]){
 control(container,'Elevation',-45,60,()=>elevation,'°',v=>{selected.el=v;adjust()})
 control(container,'Reflections',0,100,()=>Math.round(reflection*100),'%',v=>{reflection=v/100;adjust()})
}
panel.append(panel.querySelector('button'))
const note=document.createElement('small')
note.textContent='Colors estimate relative sound intensity from all active sources, surface orientation, distance and reflections. This is an illustration, not a Mesh2HRTF calculation.'
panel.append(note)
let wet,reverb,dry
function musicBuffer(){
 if(!ac)return
 const index=music.selectedIndex
 const notes=[[440,660,880,550,330,660,495,825],[293.66,440,523.25,392,261.63,329.63,392,493.88],[220,330,440,392,196,294,392,330]][index]
 const beat=[.5,.875,.375][index]
 const buffer=ac.createBuffer(1,Math.round(ac.sampleRate*beat*16),ac.sampleRate)
 const data=buffer.getChannelData(0)
 for(let j=0;j<data.length;j++){
   const t=j/ac.sampleRate,n=Math.floor(t/beat),u=t-n*beat
   const f=notes[n%8]*(n>=8&&n%3===0?.75:1),a=tau*u*f
   const env=(1-Math.exp(-u*110))*Math.min(1,(beat-u)*45)
   data[j]=env*[
     Math.exp(-u*8)*(.28*sin(a)+.095*sin(2*a)+.04*sin(3*a)+.06*(Math.random()-.5)),
     Math.exp(-u*3)*(.22*sin(a)+.125*sin(a*1.5)+.1*sin(a*.5)+.04*sin(a*2.01)),
     .19*sin(a+1.8*sin(a*2))*Math.exp(-u*6)+.22*sin(a*.5)*Math.exp(-u*4)+.18*sin(tau*55*u+6*(1-Math.exp(-40*u)))*Math.exp(-u*18)
   ][index]
 }
 return buffer
}
function changeRoom(){
 const i=room.selectedIndex
 const now=ac.currentTime
 if(reverb){wet.disconnect();reverb.disconnect();reverb=null}
 dry.gain.setTargetAtTime([1,.94,.8,.64][i],now,.015)
 if(!i)return
 const duration=[0,.45,1.55,4.2][i],delay=[0,.012,.038,.085][i]
 const impulse=ac.createBuffer(2,Math.ceil(duration*ac.sampleRate),ac.sampleRate)
 for(let channel=0;channel<2;channel++){
   const samples=impulse.getChannelData(channel)
   let energy=0
   for(let j=Math.ceil(delay*ac.sampleRate);j<samples.length;j++){
     const t=j/ac.sampleRate-delay
     samples[j]=(Math.random()*2-1)*Math.exp(-6.9*t/duration)
     energy+=samples[j]**2
   }
   const scale=1/Math.sqrt(energy)
   for(let j=0;j<samples.length;j++)samples[j]*=scale
   for(let k=1;k<=3;k++)samples[Math.round(ac.sampleRate*delay*(k+channel*.16))]+=.66/k
 }
 reverb=ac.createConvolver();reverb.normalize=false;reverb.buffer=impulse
 updateReflections()
 wet.connect(reverb).connect(gain)
}
const tracks=['Music','Speech','Bell','Footsteps'].map((name,i)=>({
 name,color:['#ef501e','#006ba8','#9a38ac','#008362'][i],active:i===0,
 az:[0,-65,78,155][i]*PI/180,el:0,d:3,auto:false,energy:0,speed:[.62,-.48,.83,-.34][i]
}))
let selected=tracks[0],profile=null,worker
const enabled=()=>tracks.filter(t=>t.active)
const mixer=document.createElement('div')
mixer.className='mixer'
mixer.innerHTML='<div class="mono">Sound sources</div><div class="chips"></div><div class="profile"><label>Load .sofa<input type="file" accept=".sofa" id="sofa"></label><small role="status">Browser HRTF · Files stay on this device</small><button hidden>Reset</button></div>'
controls.after(mixer)
const hint=document.createElement('small')
hint.textContent='Tick to mix · Select a name to move or orbit it'
mixer.querySelector('.chips').after(hint)
const fileInput=mixer.querySelector('input'),report=mixer.querySelector('.profile small'),reset=mixer.querySelector('button')
for(const t of tracks){
 const chip=document.createElement('div')
 chip.style.setProperty('--tone',t.color)
 chip.innerHTML='<input type="checkbox" aria-label="Enable '+t.name+'"><button>'+t.name+'</button>'
 t.check=chip.firstChild;t.check.checked=t.active;t.chip=chip
 t.check.onchange=()=>{
   t.active=t.check.checked
   if(t.active)selected=t
   else if(t===selected)selected=enabled()[0]||t
   sync()
   if(enabled().length)start()
   else if(playing)toggle()
 }
 chip.lastChild.onclick=()=>{
   if(!t.active){t.check.click();return}
   selected=t;sync()
 }
 mixer.querySelector('.chips').append(chip)
}
function useProfile(value){
 profile=value
 for(const t of tracks)if(t.input){t.filterIndex=undefined;position(t)}
 reset.hidden=!profile
}
reset.onclick=()=>{
 worker?.terminate();fileInput.value='';useProfile(null)
 report.textContent='Browser HRTF · Files stay on this device'
}
fileInput.onchange=()=>{
 const file=fileInput.files[0];if(!file)return
 worker?.terminate()
 report.textContent='Reading locally…';reset.hidden=false
 worker=new Worker('sofa-worker.js',{type:'module'})
 const finish=data=>{
   worker.terminate()
   if(data.error){report.textContent=data.error+' Previous setting retained.';fileInput.value='';return}
   useProfile(data)
   report.textContent=file.name+' · '+data.m+' directions · '+data.rate+' Hz'
 }
 worker.onmessage=e=>finish(e.data)
 worker.onerror=()=>finish({error:'Unable to open SOFA reader.'})
 worker.postMessage(file)
}
const buffers=new Map()
async function loadTrack(t){
 const key=t===tracks[0]?music.value:t.name
 if(t.key===key)return
 t.key=key
 try{
   if(!buffers.has(key))buffers.set(key,t===tracks[0]?musicBuffer():fetch(key.toLowerCase()+'.wav').then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)))
   const buffer=await buffers.get(key)
   if(key!==t.key)return
   if(t.source)t.source.stop()
   t.source=ac.createBufferSource();t.source.buffer=buffer;t.source.loop=true
   t.source.connect(t.input);t.source.start()
 }catch{buffers.delete(key);t.key=null;statusLine.textContent='Could not load '+key}
}
function makeTrack(t){
 t.input=ac.createGain();t.input.gain.value=0
 t.travel=ac.createDelay();t.meter=ac.createAnalyser();t.meter.fftSize=4096
 t.samples=new Float32Array(4096)
 t.input.connect(t.travel).connect(t.meter)
 t.pan=ac.createPanner();t.pan.panningModel='HRTF';t.pan.rolloffFactor=0
 t.output=ac.createGain();t.send=ac.createGain()
 t.output.connect(dry);t.output.connect(t.send).connect(wet)
 t.travel.connect(t.pan);t.pan.connect(t.output)
 t.echo=ac.createDelay();t.bounce=ac.createGain()
 const low=ac.createBiquadFilter();low.frequency.value=2400
 t.output.connect(t.echo).connect(low).connect(t.bounce).connect(gain)
 position(t)
}
// The SOFA axes are forward, left, up. The UI uses positive angles to the right.
function spatialFilter(t,x,y,z){
 const now=ac.currentTime
 let index=-1
 if(profile){
   let best=-Infinity
   const {dir}=profile
   for(let i=0;i<dir.length;i+=3){
     const dot=z*dir[i]-x*dir[i+1]+y*dir[i+2]
     if(dot>best){index=i/3;best=dot}
   }
 }
 if(index===t.filterIndex)return
 t.filterIndex=index
 if(t.branch){
   const old=t.branch
   old.fade.gain.setTargetAtTime(0,now,.006)
   setTimeout(()=>{t.travel.disconnect(old.conv);old.fade.disconnect()},65)
   t.branch=null
 }
 if(!t.native){
   t.pan.disconnect();t.native=ac.createGain();t.pan.connect(t.native).connect(t.output)
 }
 t.native.gain.setTargetAtTime(profile?0:1,now,.006)
 if(!profile)return
 const {n,rate,data,delay}=profile
 const j=delay.length===2?0:index*2
 const shift=Math.min(0,delay[j],delay[j+1])
 const ratio=ac.sampleRate/rate
 const ir=ac.createBuffer(2,Math.ceil((n+Math.max(delay[j],delay[j+1])-shift)*ratio)+1,ac.sampleRate)
 for(let ch=0;ch<2;ch++){
   const dest=ir.getChannelData(ch),offset=(2*index+ch)*n
   for(let k=0;k<dest.length;k++){
     const f=k/ratio-delay[j+ch]+shift,l=Math.floor(f),u=f-l
     if(l>=0&&l<n)dest[k]=(data[offset+l]*(1-u)+(l+1<n?data[offset+l+1]*u:0))/ratio
   }
 }
 const conv=ac.createConvolver(),fade=ac.createGain()
 conv.normalize=false;conv.buffer=ir;fade.gain.value=0
 t.travel.connect(conv).connect(fade).connect(t.output)
 fade.gain.setTargetAtTime(1,now,.006);t.branch={conv,fade}
}
function position(t){
 if(!t.input)return
 const a=t.az,e=t.el*PI/180,x=sin(a)*cos(e),z=cos(a)*cos(e),y=sin(e),now=ac.currentTime
 const ramp=(param,v)=>param.setTargetAtTime(v,now,.018)
 if(t.pan.positionX){ramp(t.pan.positionX,x);ramp(t.pan.positionY,y);ramp(t.pan.positionZ,-z)}
 else t.pan.setPosition(x,y,-z)
 if(t.active||!profile)spatialFilter(t,x,y,z)
 ramp(t.input.gain,t.active?1:0)
 ramp(t.output.gain,1/t.d)
 ramp(t.travel.delayTime,t.d/343)
 ramp(t.echo.delayTime,.008+2*t.d/343)
 ramp(t.bounce.gain,.32*reflection/Math.sqrt(t.d))
 ramp(t.send.gain,reflection/Math.sqrt(t.d))
}
function updateReflections(){
 wet.gain.value=[0,.32,.57,.82][room.selectedIndex]
}
function display(){
 document.querySelectorAll('#play,.audio').forEach(btn=>{
   btn.textContent=playing?'Pause audio':'Play audio';btn.classList.toggle('on',playing)
 })
 statusLine.textContent=playing?enabled().map(t=>t.name).join(' + ')+' · '+room.value:'Paused · Choose sounds and press play'
}
room.onchange=applyRoom
function applyRoom(){if(ac)changeRoom();start()}
music.onchange=()=>{tracks[0].active=true;selected=tracks[0];sync();start()}
async function start(){
 scene.pause()
 if(!enabled().length){selected.active=true;sync()}
 try{
   if(!ac){
     ac=new (window.AudioContext||window.webkitAudioContext)()
     gain=ac.createGain();gain.gain.value=0
     dry=ac.createGain();wet=ac.createGain();dry.connect(gain)
     analyser=ac.createAnalyser();samples=new Float32Array(analyser.fftSize)
     const limiter=ac.createDynamicsCompressor()
     limiter.threshold.value=-6;limiter.ratio.value=16
     gain.connect(analyser).connect(limiter).connect(ac.destination)
     changeRoom()
   }
   if(ac.state!=='running')await ac.resume()
   for(const t of tracks){
     if(t.active&&!t.input)makeTrack(t)
     if(t.active)loadTrack(t)
     position(t)
   }
   playing=true;gain.gain.setTargetAtTime(.86,ac.currentTime,.012);display()
 }catch(err){statusLine.textContent='Playback failed. Check audio permissions.';console.error(err)}
}
function toggle(){
 if(!playing)return start()
 playing=false;gain.gain.setTargetAtTime(0,ac.currentTime,.012);display()
}
play.onclick=toggle
const face=-PI/2,earY=237
function ellipse(t){
 const rx=116+17*t.d
 return {rx,ry:rx*.48,cy:earY-1.95*t.el}
}
function point(t){
 const {rx,ry,cy}=ellipse(t)
 return [330+rx*sin(t.az+face),cy+ry*cos(t.az+face)]
}
function move(e){
 const rect=e.currentTarget.getBoundingClientRect()
 const x=(e.clientX-rect.left)*660/rect.width-330
 const py=(e.clientY-rect.top)*575/rect.height-earY
 let y=(py+1.95*selected.el)/.48
 const radius=Math.hypot(x,y)
 // Beyond the near and far rings, vary elevation to follow the pointer.
 if(radius<133||radius>286){
   const r=Math.max(133,Math.min(286,radius))
   const side=Math.abs(y)<5?(Math.sign(cos(selected.az+face))||1):Math.sign(y)
   y=side*Math.sqrt(Math.max(0,r*r-x*x))
   selected.el=Math.round(Math.max(-45,Math.min(60,(.48*y-py)/1.95)))
 }
 const a=Math.atan2(x,y)-face
 selected.az=Math.atan2(sin(a),cos(a))
 selected.d=Math.max(1,Math.min(10,Math.round((radius-116)/1.7)/10))
 selected.auto=false;position(selected);sync()
}
for(const view of [canvas,xr]){
 view.width=1320;view.height=1150
 view.onpointerdown=e=>{
   const rect=view.getBoundingClientRect()
   const x=(e.clientX-rect.left)*660/rect.width,y=(e.clientY-rect.top)*575/rect.height
   let best=32,hit
   for(const t of enabled()){
     const [u,v]=point(t),d=Math.hypot(x-u,y-v)
     if(d<best||d===best&&t===selected){best=d;hit=t}
   }
   view.setPointerCapture(e.pointerId)
   if(hit){selected=hit;selected.auto=false;sync()}else move(e)
   start()
 }
 view.onpointermove=e=>{if(view.hasPointerCapture(e.pointerId))move(e)}
 view.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return
   e.preventDefault()
   const sign=['ArrowRight','ArrowUp'].includes(e.key)?1:-1
   if(['ArrowRight','ArrowLeft'].includes(e.key))setAngle(selected.az+sign*PI/36)
   else selected.el=Math.max(-45,Math.min(60,selected.el+sign*5))
   sync();start()
 }
}
function setAngle(a){selected.az=Math.atan2(sin(a),cos(a));selected.auto=false;position(selected);sync()}
orbit.onclick=()=>{selected.auto=!selected.auto;sync();if(selected.auto)start()}
const front=document.createElement('button')
front.textContent='Front 0°, 0°';front.id='front'
front.onclick=()=>{selected.el=0;setAngle(0);start()}
orbit.after(front)
function sync(){
 const t=selected
 for(const s of tracks){
   s.check.checked=s.active
   s.chip.lastChild.setAttribute('aria-pressed',String(t===s&&s.active))
   s.chip.lastChild.textContent=s.name+(s.auto?' ↻':'')
 }
 orbit.setAttribute('aria-pressed',String(t.auto))
 orbit.textContent=t.auto?'Stop orbit':'Auto orbit'
 depth=t.d;elevation=t.el
 const deg=Math.round(t.az*180/PI)
 caption.textContent=t.name+' · '+deg+'° / '+t.el+'°'
 angleSlider.value=deg;angleOut.value=deg+'°'
 distance.value=depth
 distance.closest('label').nextElementSibling.value=depth+' m · '+(-20*Math.log10(depth)).toFixed(1)+' dB · '+(1000*depth/343).toFixed(1)+' ms'
 pairs.forEach(fn=>fn())
}
sync()
const c=ctx
c.scale(2,2)
// Surface samples are packed as grid column, row, three normal components and depth.
let points
const legend=document.createElement('div')
legend.className='heat-key'
legend.innerHTML='<span>Estimated intensity</span> Low <i></i> High'
geometry.before(legend)
xr.after(legend.cloneNode(true))
const key=xr.nextElementSibling
const viewWrap=document.createElement('div')
xr.before(viewWrap);viewWrap.append(xr,key)
fetch('surface.bin?v=profile').then(response=>{
 if(!response.ok)throw Error('Missing surface')
 return response.arrayBuffer()
}).then(data=>{
 const bytes=new Uint8Array(data)
 points=new Float32Array(bytes.length)
 for(let i=0;i<bytes.length;i+=6){
   const row=bytes[i+1]
   points[i]=bytes[i]*3.25+(row%2)*1.625
   points[i+1]=row*3.02
   for(let j=2;j<=4;j++)points[i+j]=(bytes[i+j]-128)/127
   points[i+5]=(bytes[i+5]-128)/28
 }
}).catch(()=>{legend.textContent=key.textContent='Surface data unavailable'})
const colors=['#192f97','#0878cb','#00b6cb','#00b379','#86c934','#ffdc2a','#ff7b18','#d21d12']
const palette=Array.from({length:256},(_,i)=>{
 const p=i*6.999/255,k=Math.floor(p),a=parseInt(colors[k].slice(1),16),b=parseInt(colors[k+1].slice(1),16)
 return 'rgb('+[16,8,0].map(shift=>Math.round(((a>>shift)&255)*(1-p+k)+((b>>shift)&255)*(p-k))).join(',')+')'
})
function drawSurface(dt){
 if(!points||!playing){
   if(head.naturalWidth)c.drawImage(head,132,121,396,345)
   return
 }
 const fields=enabled().filter(t=>t.meter).map(t=>{
   t.meter.getFloatTimeDomainData(t.samples)
   let power=0
   for(const sample of t.samples)power+=sample*sample
   const rms=Math.sqrt(power/t.samples.length)
   t.energy+=(rms-t.energy)*(1-Math.exp(-dt/(rms>t.energy?.055:.36)))
   const el=t.el*PI/180,a=t.az+face
   return {sx:sin(a)*cos(el),sy:sin(el),sz:cos(a)*cos(el),
     weight:(t.energy/(.09*t.d))**2,diffuse:.004+reflection*(.009+.006*room.selectedIndex)/Math.sqrt(t.d)}
 })
 c.save()
 c.translate(132,121);c.scale(.6,.6)
 for(let i=0;i<points.length;i+=6){
   const x=points[i],y=points[i+1],nx=points[i+2],ny=points[i+3],nz=points[i+4],z=points[i+5]
   // Blend local incidence with the broader shadow of the head.
   let total=0
   for(const {sx,sy,sz,weight,diffuse} of fields){
   const facing=nx*sx+ny*sy+nz*sz
   const side=((x-330)*sx+(214-y)*sy+z*52*sz)/130
   const exposure=Math.max(0,Math.min(1,.23+.55*side+.42*facing))
   total+=weight*(diffuse+exposure*exposure)
   }
   const db=10*Math.log10(total+1e-10)
   const index=Math.max(0,Math.min(255,Math.round((db+33)*8.5)))
   c.fillStyle=palette[index]
   c.globalAlpha=Math.min(1,(520-y)/85)
   c.fillRect(x-1.75,y-1.62,3.5,3.24)
 }
 c.globalAlpha=.42
 c.drawImage(head,0,0,660,575)
 c.restore()
}

let last=0,clock=0
function render(time){
 requestAnimationFrame(render)
 if(time-last<30)return
 const dt=Math.min(.1,(time-last)/1000);last=time
 if(playing)for(const t of enabled())if(t.auto){
   t.az+=dt*t.speed;t.az=Math.atan2(sin(t.az),cos(t.az));position(t)
   if(t===selected)sync()
 }
 if(playing)clock+=dt
 if(analyser){
   analyser.getFloatTimeDomainData(samples)
   let sum=0
   for(const value of samples)sum+=value*value
   meter.value=Math.max(meter.value*.84,Math.min(1,5*Math.sqrt(sum/samples.length)))
 }
 c.clearRect(0,0,660,575)
 c.strokeStyle='#c4c5bd';c.lineWidth=1;c.setLineDash([2,5])
 for(const r of [133,201,286]){
   c.beginPath();c.ellipse(330,earY,r,r*.48,0,0,tau);c.stroke()
 }
 c.setLineDash([])
 c.font='bold 16px monospace';c.fillStyle='#363731';c.textAlign='center'
 for(const [angle,text] of [[0,'FRONT'],[PI,'BACK'],[-PI/2,'L'],[PI/2,'R']]){
   c.fillText(text,330+288*sin(angle+face),earY+207*cos(angle+face)+(Math.abs(sin(angle+face))<.1?5:-31))
 }
 const active=enabled()
 for(const back of [true,false]){
   if(!back)drawSurface(dt)
   for(const t of active){
     const {rx,ry,cy}=ellipse(t)
     c.beginPath();c.ellipse(330,cy,rx,ry,0,back?PI:0,back?tau:PI)
     c.setLineDash(back?[5,6]:[]);c.strokeStyle=t.color;c.lineWidth=t===selected?2:1;c.stroke()
   }
 }
 c.setLineDash([])
 for(const t of active){
 const [x,y]=point(t),depth=t.d
 const angle=Math.atan2(y-earY,x-330),dist=Math.hypot(x-330,y-earY)
 const hit=Math.min(58,dist*.58),path=dist-hit
 function wave(cx,cy,r,a,width,color,opacity){
   c.globalAlpha=Math.min(1,opacity);c.strokeStyle=color;c.lineWidth=3.2
   c.beginPath();c.arc(cx,cy,r,a-width,a+width);c.stroke();c.globalAlpha=1
 }
 if(playing&&t.energy>.001){
   const period=1.6+depth*.16
   for(let n=0;n<5;n++){
     const f=(clock/period+n/5)%1
     if(f<.55){
       const u=f/.55
       wave(x,y,5+path*u,angle+PI,.64,t.color,Math.min(1,t.energy*15)/(1+depth*u*.19))
     }else{
       const u=(f-.55)/.45
       wave(330+hit*cos(angle),earY+hit*sin(angle),4+u*135,angle,1.12,'#007999',reflection*(1-u)/Math.sqrt(depth)*Math.min(2.25,t.energy*34))
     }
   }
 }
 }
 for(const t of active.sort((a,b)=>Number(a===selected)-Number(b===selected))){
   const [x,y]=point(t)
   if(t===selected){
     c.strokeStyle=t.color;c.lineWidth=2
     c.beginPath();c.arc(x,y,23+Math.min(10,t.energy*65),0,tau);c.stroke()
   }
   c.beginPath();c.arc(x,y,17,0,tau);c.fillStyle=t.color;c.fill()
   c.strokeStyle='white';c.lineWidth=2;c.stroke()
   c.fillStyle='white';c.fillText(t.name[0],x,y+5)
 }
 if(xr.clientWidth){const pc=xr.getContext('2d');pc.clearRect(0,0,1320,1150);pc.drawImage(canvas,0,0)}
}
requestAnimationFrame(render)
