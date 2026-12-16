const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),play=document.querySelector('#play')
const {sin,cos,PI}=Math,tau=2*PI
let yaw=.32,pitch=.47,az=.8,drag,ac,pan,gain,playing=false,shape=3,depth=1,manual=false
const experiments=[
['Binaural listening','Move the source from left to right around your head. The browser’s HRTF filter shapes the sound for each ear. Try closing your eyes as you listen.','Azimuth',-180,180,46],
['Sound event localization','Explore a simulated SELD timeline. Scrub through six seconds to see which events overlap and where they occur. These are illustrative labels, not live predictions.','Time in tenths of a second',0,60,25],
['Parametric 3D modeling','Change the number of waves in the point cloud. Each ring follows a mathematical curve. Drag the sound field at the top of the page to inspect its silhouette.','Wave count',1,8,3],
['VR & AR sound placement','Try a distance cue used in immersive scenes. Move the virtual source away from the listener and hear how inverse-distance attenuation changes its level.','Distance in meters',1,10,1]]
experiments.forEach(([title,desc,name,min,max,val],i)=>{
 const el=document.createElement('details')
 el.innerHTML='<summary><span class="mono">0'+(i+1)+'</span>'+title+'</summary><section><p>'+desc+'</p><label>'+name+'<input type="range" min="'+min+'" max="'+max+'" value="'+val+'"></label><output></output></section>'
 document.querySelector('#rows').append(el)
 const slider=el.querySelector('input'),out=el.querySelector('output'),box=el.querySelector('section')
 if(i===2){const model=canvas.cloneNode();model.removeAttribute('tabindex');model.setAttribute('aria-label','Live preview of the parametric surface');model.style.cssText='max-width:480px;cursor:auto;touch-action:auto';model.id='preview';box.prepend(model);model.width=920;model.height=800}
 if(i===0||i===3){const btn=document.createElement('button');btn.textContent='Play audio';btn.style.marginTop='22px';btn.onclick=()=>{update();toggle()};box.append(btn)}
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
async function toggle(){
 if(!ac){
 ac=new AudioContext()
 pan=new PannerNode(ac,{panningModel:'HRTF',distanceModel:'inverse'})
 gain=ac.createGain();gain.gain.value=0;gain.connect(pan).connect(ac.destination)
 const buffer=ac.createBuffer(1,ac.sampleRate*4,ac.sampleRate),data=buffer.getChannelData(0)
 for(let j=0;j<data.length;j++){
 const t=j/ac.sampleRate,u=t%.5,f=[440,660,880,550,330,660,495,825][Math.floor(t*2)]
 data[j]=(1-Math.exp(-u*100))*Math.exp(-u*8)*(.28*sin(tau*t*f)+.095*sin(tau*t*f*2)+.04*sin(tau*t*f*3)+.06*(Math.random()-.5))
 }
 const src=ac.createBufferSource();src.buffer=buffer;src.loop=true;src.connect(gain);src.start()
 }
 await ac.resume();playing=!playing
 gain.gain.setTargetAtTime(playing?.85:0,ac.currentTime,.03)
 document.querySelectorAll('button').forEach(btn=>{btn.textContent=playing?'Pause audio':'Play audio';btn.classList.toggle('on',playing)})
}
play.onclick=()=>{manual=false;depth=1;toggle()}
function resize(){canvas.width=Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2));canvas.height=Math.round(canvas.width/1.15)}
resize();window.onresize=resize
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
function rotate(x,y){yaw+=x;pitch+=y;az+=x;manual=true}
canvas.onpointermove=e=>{if(drag){rotate((e.clientX-drag[0])*.012,(e.clientY-drag[1])*.012);drag=[e.clientX,e.clientY]}}
canvas.onpointerup=canvas.onpointercancel=()=>drag=null
canvas.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();rotate(({ArrowLeft:-.15,ArrowRight:.15})[e.key]||0,({ArrowUp:-.15,ArrowDown:.15})[e.key]||0)}}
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
 c.fillStyle='#171814'
 for(let j=0;j<224;j++){
 const a=tau*j/224,w=a*shape+yaw,h=81*sin(w),r=165+23*cos(w),k=70+19*sin(w+.8)
 for(let l=0;l<100;l++){
 const b=tau*l/100,R=r+k*cos(b),x=R*cos(a),z=R*sin(a),y=h+k*sin(b),Y=y*cos(pitch)-z*sin(pitch),Z=z*cos(pitch)+y*sin(pitch),d=1.85+Z*.0038
 c.globalAlpha=.65+Z*.00145
 c.fillRect(x*.94+Y*.34,Y*.94-x*.34,d,d)
 }}
 c.globalAlpha=1
 function dot(x,y,r){c.fillStyle='#fa501d';c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
 dot(-248,97,5);dot(160,211,5)
 const x=322*sin(az),y=-107*cos(az)
 c.rotate(-.39);c.translate(x,y);c.strokeStyle='#fa501d';orbit(16,16,0);dot(0,0,9)
 const preview=document.querySelector('#preview');if(preview.clientWidth){const pc=preview.getContext('2d');pc.clearRect(0,0,920,800);pc.drawImage(canvas,0,0,920,800)}
}
requestAnimationFrame(render)
