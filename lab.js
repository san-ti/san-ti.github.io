const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),play=document.querySelector('#play')
const {sin,cos,PI}=Math,tau=2*PI
let az=46*PI/180,ac,pan,gain,playing=false,depth=1,auto=false
const head=new Image()
head.src='listener.png'
const orbit=document.querySelector('#orbit'),statusLine=document.querySelector('#status')
const meter=document.querySelector('#level'),caption=document.querySelector('figcaption b')
let analyser,samples,angleSlider,angleOut
const controls=document.createElement('div')
controls.className='sound-controls'
controls.innerHTML=`<label>Music<select id="music"><option>Glass bells</option><option>Soft keys</option><option>Night pulse</option></select></label>
<label>Room size<select id="room"><option>Dry / no room</option><option>Small studio</option><option>Medium room</option><option>Large hall</option></select></label>`
document.querySelector('.actions').before(controls)
const music=controls.querySelector('#music'),room=controls.querySelector('#room')
const experiments=[
['Binaural listening','Move the source from left to right around your head. The browser’s HRTF filter shapes the sound for each ear. Try closing your eyes as you listen.','Azimuth',-180,180,46],
['Sound event localization','Explore a simulated SELD timeline. Scrub through six seconds to see which events overlap and where they occur. These are illustrative labels, not live predictions.','Time in tenths of a second',0,60,25],
['Room acoustics','Compare the same music in different spaces. Listen for the first echoes and how long the sound lingers between notes. These rooms are simulations.','Room size',0,3,0],
['VR & AR sound placement','Try a distance cue used in immersive scenes. Move the virtual source away from the listener and hear how inverse-distance attenuation changes its level.','Distance in meters',1,10,1]]
experiments.forEach(([title,desc,name,min,max,val],i)=>{
 const el=document.createElement('details')
 el.innerHTML='<summary><span class="mono">0'+(i+1)+'</span>'+title+'</summary><section><p>'+desc+'</p><label>'+name+'<input type="range" min="'+min+'" max="'+max+'" value="'+val+'"></label><output></output></section>'
 document.querySelector('#rows').append(el)
 const slider=el.querySelector('input'),out=el.querySelector('output'),box=el.querySelector('section')
 if(i===0){angleSlider=slider;angleOut=out}
 if(i===2){
   slider.id='roomSlider'
   room.addEventListener('change',()=>{slider.value=room.selectedIndex;out.value=room.options[room.selectedIndex].text})
 }
 if(i!==1){
   const btn=document.createElement('button')
   btn.className='audio';btn.textContent='Play audio';btn.style.marginTop='22px'
   btn.onclick=toggle;box.append(btn)
 }
 function update(init=false){
 const v=+slider.value
 out.textContent=[v+'°',(v/10).toFixed(1)+' s  ·  '+[v<31?'Footsteps −45°':'',v>=18&&v<48?'Bell +60°':'',v>=39?'Speech 0°':''].filter(Boolean).join('  /  '),room.options[i===2?v:0].text,v+' m  ·  '+(-20*Math.log10(v)).toFixed(1)+' dB'][i]
 if(init===true)return
 if(i===0){setAngle(v*PI/180);start()}
 if(i===2){room.selectedIndex=v;applyRoom()}
 if(i===3){depth=v;position();start()}
 }
 slider.oninput=update;update(true)
})
let source,level,wet,reverb,dry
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
 wet.gain.value=[0,.32,.57,.82][i]
 wet.connect(reverb).connect(gain)
}
function position(){
 if(!pan)return
 const x=depth*sin(az),z=-depth*cos(az)
 if(pan.positionX){pan.positionX.setTargetAtTime(x,ac.currentTime,.01);pan.positionZ.setTargetAtTime(z,ac.currentTime,.01)}
 else pan.setPosition(x,0,z)
}
function display(){
 document.querySelectorAll('#play,.audio').forEach(btn=>{
   btn.textContent=playing?'Pause audio':'Play audio';btn.classList.toggle('on',playing)
 })
 statusLine.textContent=playing?music.value+' · '+room.value+' · Use headphones':'Paused · Press play to listen'
}
function applyRoom(){if(ac)changeRoom();start()}
room.onchange=applyRoom
music.onchange=()=>{if(ac)changeMusic();start()}
async function start(){
 try{
   if(!ac){
     ac=new (window.AudioContext||window.webkitAudioContext)()
     pan=ac.createPanner();pan.panningModel='HRTF';pan.distanceModel='inverse'
     gain=ac.createGain();gain.gain.value=0
     dry=ac.createGain();wet=ac.createGain()
     pan.connect(dry).connect(gain);pan.connect(wet)
     analyser=ac.createAnalyser();analyser.fftSize=1024
     samples=new Float32Array(analyser.fftSize)
     gain.connect(analyser).connect(ac.destination)
     position();changeMusic();changeRoom()
   }
   if(ac.state!=='running')await ac.resume()
   playing=true
   gain.gain.setTargetAtTime(.9,ac.currentTime,.015)
   display()
 }catch(err){statusLine.textContent='Playback failed. Check browser audio permissions and press play.';console.error(err)}
}
function toggle(){
 if(!playing||ac.state!=='running')return start()
 playing=false;gain.gain.setTargetAtTime(0,ac.currentTime,.012);display()
}
play.onclick=toggle
function setAngle(a,follow=false){
 az=Math.atan2(sin(a),cos(a))
 auto=follow
 orbit.setAttribute('aria-pressed',String(auto))
 orbit.textContent=auto?'Stop orbit':'Auto orbit'
 const degrees=Math.round(az*180/PI)
 angleSlider.value=degrees;angleOut.value=degrees+'°'
 const names=['Front','Front right','Right','Back right','Back','Back left','Left','Front left']
 caption.textContent=names[(Math.round(degrees/45)+8)%8]+' · '+degrees+'°'
 position()
}
orbit.onclick=()=>{setAngle(az,!auto);if(auto)start()}
function move(e){
 const rect=canvas.getBoundingClientRect()
 const x=(e.clientX-rect.left)*660/rect.width-330
 const y=(e.clientY-rect.top)*575/rect.height-235
 setAngle(Math.atan2(x/284,y/120))
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);move(e);start()}
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e)}
canvas.onkeydown=e=>{
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault();setAngle(az+(['ArrowRight','ArrowUp'].includes(e.key)?1:-1)*PI/36);start()
}
canvas.width=1320;canvas.height=1150
const c=ctx
c.scale(2,2)
let last=0
function render(time){
 requestAnimationFrame(render)
 if(time-last<30)return
 const dt=Math.min(.1,(time-last)/1000);last=time
 if(auto&&playing)setAngle(az+dt*.62,true)
 if(analyser){
   analyser.getFloatTimeDomainData(samples)
   let sum=0
   for(const value of samples)sum+=value*value
   meter.value=Math.max(meter.value*.84,Math.min(1,5*Math.sqrt(sum/samples.length)))
 }
 c.clearRect(0,0,660,575)
 c.strokeStyle='#c4c5bd';c.lineWidth=1
 c.setLineDash([2,5]);c.beginPath();c.arc(330,275,260,0,tau);c.stroke();c.setLineDash([])
 if(head.naturalWidth)c.drawImage(head,0,0,660,575)
 c.font='bold 16px monospace';c.fillStyle='#363731';c.textAlign='center'
 c.fillText('L',17,240);c.fillText('R',643,240)
 for(const back of [true,false]){
   c.beginPath();c.ellipse(330,235,284,120,0,back?PI:0,back?tau:PI)
   c.setLineDash(back?[5,6]:[]);c.strokeStyle='#f8f8f4';c.lineWidth=4;c.stroke()
   c.strokeStyle='#ef501e';c.lineWidth=1.6;c.stroke()
 }
 const x=330+284*sin(az),y=235+120*cos(az)
 c.beginPath();c.arc(x,y,21+meter.value*13,0,tau);c.stroke()
 c.beginPath();c.arc(x,y,14,0,tau);c.fillStyle='#fa501d';c.fill()
 c.strokeStyle='white';c.lineWidth=3;c.stroke()
}
requestAnimationFrame(render)
