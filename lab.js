const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),play=document.querySelector('#play')
const {sin,cos,PI}=Math,tau=2*PI
let yaw=.32,pitch=.47,az=.8,drag,ac,pan,gain,playing=false,shape=3,depth=1,manual=false
let model,modelYaw=0,modelPitch=.47,height=81,radius=70
const controls=document.createElement('div')
controls.className='sound-controls'
controls.innerHTML=`<label>Music<select id="music"><option>Glass bells</option><option>Soft keys</option><option>Night pulse</option></select></label>
<label>Room size<select id="room"><option>Dry / no room</option><option>Small studio</option><option>Medium room</option><option>Large hall</option></select></label>`
document.querySelector('.actions').before(controls)
const music=controls.querySelector('#music'),room=controls.querySelector('#room')
const experiments=[
['Binaural listening','Move the source from left to right around your head. The browser’s HRTF filter shapes the sound for each ear. Try closing your eyes as you listen.','Azimuth',-180,180,46],
['Sound event localization','Explore a simulated SELD timeline. Scrub through six seconds to see which events overlap and where they occur. These are illustrative labels, not live predictions.','Time in tenths of a second',0,60,25],
['Parametric 3D modeling','Change the number of waves in the point cloud. Each ring follows a mathematical curve. Drag this model or use the arrow keys to rotate it.','Wave count',1,8,3],
['VR & AR sound placement','Try a distance cue used in immersive scenes. Move the virtual source away from the listener and hear how inverse-distance attenuation changes its level.','Distance in meters',1,10,1]]
experiments.forEach(([title,desc,name,min,max,val],i)=>{
 const el=document.createElement('details')
 el.innerHTML='<summary><span class="mono">0'+(i+1)+'</span>'+title+'</summary><section><p>'+desc+'</p><label>'+name+'<input type="range" min="'+min+'" max="'+max+'" value="'+val+'"></label><output></output></section>'
 document.querySelector('#rows').append(el)
 const slider=el.querySelector('input'),out=el.querySelector('output'),box=el.querySelector('section')
 if(i===2){
   model=canvas.cloneNode()
   model.id='preview'
   model.width=1100;model.height=956
   model.setAttribute('aria-label','Parametric model. Drag or use arrow keys to rotate')
   box.className='editor'
   const panel=document.createElement('div')
   panel.append(...box.children)
   box.append(model,panel)
   for(const [label,min,max,start,change] of [
     ['Wave height',0,105,81,v=>height=v],
     ['Tube radius',28,85,70,v=>radius=v]
   ]){
     const field=document.createElement('label')
     field.innerHTML=label+'<input type="range" min="'+min+'" max="'+max+'" value="'+start+'"><output>'+start+'</output>'
     const input=field.querySelector('input')
     input.oninput=()=>{change(+input.value);field.lastChild.value=input.value}
     panel.append(field)
   }
   const reset=document.createElement('button')
   reset.textContent='Reset model'
   reset.onclick=()=>{
     modelYaw=0;modelPitch=.47
     panel.querySelectorAll('input').forEach(input=>{input.value=input.defaultValue;input.oninput()})
   }
   panel.append(reset)
 }
 if(i===0||i===3){const btn=document.createElement('button');btn.className='audio';btn.textContent='Play audio';btn.style.marginTop='22px';btn.onclick=()=>{update();toggle()};box.append(btn)}
 function update(init=false){
 const v=+slider.value
 out.textContent=[v+'°',(v/10).toFixed(1)+' s  ·  '+[v<31?'Footsteps −45°':'',v>=18&&v<48?'Bell +60°':'',v>=39?'Speech 0°':''].filter(Boolean).join('  /  '),v+' waves',v+' m  ·  '+(-20*Math.log10(v)).toFixed(1)+' dB'][i]
 if(init===true)return
 if(i===0){depth=1;az=v*PI/180;manual=true}
 if(i===2)shape=v
 if(i===3)depth=v
 }
 slider.oninput=update;update(true)
})
let source,level,wet,reverb
function changeMusic(){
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
 const now=ac.currentTime
 if(source){level.gain.setTargetAtTime(0,now,.012);source.stop(now+.08)}
 source=ac.createBufferSource();source.buffer=buffer;source.loop=true
 level=ac.createGain();level.gain.value=0;level.gain.setTargetAtTime(1,now,.012)
 source.connect(level).connect(pan);source.start()
}
function changeRoom(){
 if(!ac)return
 const i=room.selectedIndex
 if(reverb){pan.disconnect(reverb);reverb.disconnect()}
 reverb=null
 if(!i)return
 const duration=[0,.35,1.1,3.2][i],delay=[0,.007,.019,.043][i]
 const impulse=ac.createBuffer(2,Math.ceil(duration*ac.sampleRate),ac.sampleRate)
 for(let channel=0;channel<2;channel++){
   const samples=impulse.getChannelData(channel)
   for(let j=Math.ceil(delay*ac.sampleRate);j<samples.length;j++){
     const t=j/ac.sampleRate-delay
     samples[j]=(Math.random()*2-1)*Math.exp(-6.9*t/duration)
   }
 }
 reverb=ac.createConvolver();reverb.buffer=impulse
 wet.gain.value=[0,.28,.52,.85][i]
 pan.connect(reverb).connect(wet)
}
music.onchange=changeMusic;room.onchange=changeRoom
async function toggle(){
 if(!ac){
 ac=new AudioContext()
 pan=new PannerNode(ac,{panningModel:'HRTF',distanceModel:'inverse'})
 gain=ac.createGain();gain.gain.value=0;pan.connect(gain).connect(ac.destination)
 wet=ac.createGain();wet.connect(gain)
 changeMusic();changeRoom()
 }
 await ac.resume();playing=!playing
 gain.gain.setTargetAtTime(playing?.85:0,ac.currentTime,.03)
 document.querySelectorAll('#play,.audio').forEach(btn=>{btn.textContent=playing?'Pause audio':'Play audio';btn.classList.toggle('on',playing)})
}
play.onclick=()=>{manual=false;depth=1;toggle()}
function resize(){canvas.width=Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2));canvas.height=Math.round(canvas.width/1.15)}
resize();window.onresize=resize
for(const view of [canvas,model]){
 let pointer
 function rotate(x,y){
   if(view===model){modelYaw+=x;modelPitch+=y}
   else{yaw+=x;pitch+=y;az+=x;manual=true}
 }
 view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);pointer=[e.clientX,e.clientY]}
 view.onpointermove=e=>{if(pointer){rotate((e.clientX-pointer[0])*.012,(e.clientY-pointer[1])*.012);pointer=[e.clientX,e.clientY]}}
 view.onlostpointercapture=()=>pointer=null
 view.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();rotate(({ArrowLeft:-.15,ArrowRight:.15})[e.key]||0,({ArrowUp:-.15,ArrowDown:.15})[e.key]||0)}}
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let last=0
function render(time){
 requestAnimationFrame(render)
 if(time-last<32)return
 const dt=Math.min(.1,(time-last)/1000);last=time
 if(!drag&&!manual){if(!reduced.matches)yaw+=dt*.095;if(playing)az+=dt*.65}
 if(pan){pan.positionX.value=depth*sin(az);pan.positionZ.value=-depth*cos(az)}
 const c=ctx,s=canvas.width/660
 c.setTransform(s,0,0,s,canvas.width/2,canvas.height/2);c.clearRect(-331,-290,662,580)
 c.strokeStyle='#babbb3';c.lineWidth=.8
 function orbit(a,b,r){c.beginPath();c.ellipse(0,0,a,b,r,0,tau);c.stroke()}
 c.setLineDash([2,5]);orbit(265,265,0);c.setLineDash([])
 orbit(322,107,-.39);orbit(275,158,.89)
 for(const x of [-270,270])for(const y of [-215,215]){c.beginPath();c.moveTo(x-6,y);c.lineTo(x+6,y);c.moveTo(x,y-6);c.lineTo(x,y+6);c.stroke()}
 surface(c,3,81,70,yaw-.32,pitch)
 function dot(x,y,r){c.fillStyle='#fa501d';c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
 dot(-248,97,5);dot(160,211,5)
 const x=322*sin(az),y=-107*cos(az)
 c.rotate(-.39);c.translate(x,y);c.strokeStyle='#fa501d';orbit(16,16,0);dot(0,0,9)
 if(model.clientWidth){
   const pc=model.getContext('2d')
   pc.setTransform(1.48,0,0,1.48,550,478)
   pc.clearRect(-380,-330,760,660)
   surface(pc,shape,height,radius,modelYaw,modelPitch)
 }
}
function surface(c,waves,amplitude,tube,angle,pitch){
 c.fillStyle='#171814'
 for(let j=0;j<224;j++){
 const a=tau*j/224,w=a*waves+.32,h=amplitude*sin(w),r=165+23*cos(w),k=tube+19*sin(w+.8)
 for(let l=0;l<100;l++){
 const b=tau*l/100,R=r+k*cos(b),x=R*cos(a+angle),z=R*sin(a+angle),y=h+k*sin(b),Y=y*cos(pitch)-z*sin(pitch),Z=z*cos(pitch)+y*sin(pitch),d=1.85+Z*.0038
 c.globalAlpha=.65+Z*.00145
 c.fillRect(x*.94+Y*.34,Y*.94-x*.34,d,d)
 }}
 c.globalAlpha=1
 }
requestAnimationFrame(render)
