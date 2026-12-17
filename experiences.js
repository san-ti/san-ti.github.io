;(()=>{
const $=id=>document.getElementById(id)
const all=q=>[...document.querySelectorAll(q)]
const panels=all('#work article'),tabs=all('.tabs button')
const rad=Math.PI/180
let audio,bus,kemar,custom,current=3,request=0
const voices=new Set()
function readSofa(file){
 return new Promise((resolve,reject)=>{
   const reader=new Worker('sofa-worker.js',{type:'module'})
   reader.onmessage=({data})=>{reader.terminate();data.error?reject(Error(data.error)):resolve(data)}
   reader.onerror=()=>{reader.terminate();reject(Error('SOFA reader unavailable'))}
   reader.postMessage(file)
 })
}
function chosen(){return [kemar,null,custom][$('labProfile').selectedIndex]||null}
function refresh(){
 const filter=chosen()
 $('profileNote').textContent=filter?filter.m+' directions · '+filter.rate+' Hz · Files stay local':$('labProfile').selectedIndex===0?'Loading KEMAR · Using browser HRTF for now':'Browser HRTF · Files stay local'
 for(const v of voices){v.filterIndex=undefined;v.place(v.az,v.el,v.d)}
}
$('labProfile').onchange=refresh
fetch('kemar.sofa').then(r=>{if(!r.ok)throw Error();return r.blob()}).then(readSofa).then(data=>{kemar=data;refresh()}).catch(()=>{
 $('labProfile').options[0].disabled=true
 if(!$('labProfile').selectedIndex)$('labProfile').selectedIndex=1
 refresh();$('labError').textContent='Could not preload KEMAR. Browser HRTF is available.'
})
$('personal').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 const ticket=++request
 $('profileNote').textContent='Reading locally…'
 try{
   const data=await readSofa(file);if(ticket!==request)return
   custom=data
   const select=$('labProfile')
   select.options[2]=new Option(file.name,'custom');select.selectedIndex=2;refresh()
 }catch(err){$('profileNote').textContent=err.message+' Previous profile retained.'}
 e.target.value=''
}
function init(){
 headphoneEQ.stop()
 leaveHero()
 if(!audio){
   audio=new AudioContext()
   bus=audio.createDynamicsCompressor()
   bus.threshold.value=-8;bus.ratio.value=12;headphoneEQ.connect(audio,bus)
   audio.createMediaElementSource(rain).connect(bus)
 }
 audio.resume()
 $('labError').textContent=''
}
function smooth(param,v){param.setTargetAtTime(v,audio.currentTime,.016)}
// Each path can crossfade a mono emitter with its original, unfiltered input.
function emitter(input,destination=bus){
 const travel=audio.createGain(),pan=audio.createPanner(),output=audio.createGain(),direct=audio.createGain()
 pan.panningModel='HRTF';pan.rolloffFactor=0
 travel.channelCount=1;travel.channelCountMode='explicit'
 input.connect(travel).connect(pan).connect(output).connect(destination)
 input.connect(direct).connect(destination)
 direct.gain.value=0
 const v={travel,pan,output,az:0,el:0,d:1,spatial:true,
   place(a,e=0,d=1){
     v.az=a;v.el=e;v.d=d
     const x=Math.sin(a*rad)*Math.cos(e*rad),y=Math.sin(e*rad),z=Math.cos(a*rad)*Math.cos(e*rad)
     smooth(pan.positionX,x);smooth(pan.positionY,y);smooth(pan.positionZ,-z)
     spatialFilter(v,x,y,z,chosen(),audio)
     smooth(output.gain,v.spatial?1/Math.max(1,d):0)
     smooth(direct.gain,v.spatial?0:1)
   },
   mode(on){v.spatial=on;v.place(v.az,v.el,v.d)}
 }
 voices.add(v);return v
}
const song=new Audio('aurora.mp3'),stereo=new Audio('aurora.mp3')
song.loop=stereo.loop=true
let player,songUrl,roomNodes,activeTone,round=1,score=0,target=-1,answered=false
const systems=[],pins=all('.bay button')
function stopCue(){if(activeTone){activeTone.stop();activeTone=null}}
function stopLabs(){
 song.pause();stereo.pause();stopCue();rain.pause();stopBurst()
 systems.forEach((s,i)=>{if(s){s.pause();pins[i].setAttribute('aria-pressed','false')}})
 updateSystems()
 if(audio&&audio.state==='running')audio.suspend()
}
window.stopLabs=stopLabs
tabs.forEach((btn,i)=>btn.onclick=()=>{
 leaveHero()
 if(i===current)return
 stopLabs();current=i
 if(i===3&&world===2&&!rainMuted)ambient()
 tabs.forEach((b,j)=>{panels[j].hidden=i!==j;b.setAttribute('aria-pressed',String(i===j))})
 $('labError').textContent=''
})
new IntersectionObserver(([e])=>{if(!e.isIntersecting)stopLabs()}).observe($('work'))
function playMedia(media){
 media.play().catch(e=>{if(e.name!=='AbortError')$('labError').textContent='Unable to play this audio. Try an MP3 or WAV file.'})
}
function locateMusic(){
 const a=+$('azimuth').value,e=+$('altitude').value,d=+$('range').value
 $('azOut').value=a+'°';$('elOut').value=e+'°';$('distOut').value=d+' m'
 const radius=26+d*1.55
 $('musicDot').style.left=50+radius*Math.sin(rad*a)+'%'
 $('musicDot').style.top=50-radius*Math.cos(rad*a)*.76-e*.13+'%'
 if(player){player.spatial=$('music3D').checked;player.place(a,e,d)}
}
function playSong(){
 init()
 if(!player)player=emitter(audio.createMediaElementSource(song))
 locateMusic();playMedia(song)
}
$('musicPlay').onclick=()=>song.paused?playSong():song.pause()
song.onplay=()=>{$('musicPlay').textContent='Pause music';$('listen').classList.add('spinning')}
song.onpause=()=>{$('musicPlay').textContent='Play music';$('listen').classList.remove('spinning')}
$('song').onchange=e=>{
 const f=e.target.files[0];if(!f)return
 if(songUrl)URL.revokeObjectURL(songUrl)
 songUrl=URL.createObjectURL(f);song.src=songUrl;$('trackName').textContent=f.name;playSong()
}
function stamp(s){return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')}
song.ontimeupdate=()=>{if(song.duration){$('seek').value=100*song.currentTime/song.duration;$('stamp').value=stamp(song.currentTime)+' / '+stamp(song.duration)}}
$('seek').oninput=()=>{if(song.duration)song.currentTime=song.duration*$('seek').value/100}
for(const id of ['azimuth','altitude','range','music3D'])$(id).oninput=()=>{
 if(id==='azimuth')$('spin').checked=false
 if(id==='music3D'){
   for(const k of ['azimuth','altitude','range','spin'])$(k).disabled=!$('music3D').checked
   $('musicDot').hidden=!$('music3D').checked
 }
 locateMusic()
}
$('spin').onchange=()=>{if($('spin').checked&&song.paused)playSong()}
setInterval(()=>{
 if(!song.paused&&$('spin').checked&&$('music3D').checked){
   $('azimuth').value=(+$('azimuth').value+182)%360-180;locateMusic()
 }
},60)
locateMusic()
// The target is hidden until the listener commits a guess.
const directions=['Front','Front R','Right','Back R','Back','Back L','Left','Front L']
const guesses=directions.map((name,i)=>{
 const button=document.createElement('button')
 button.textContent=name;button.disabled=true
 button.style.left=50+37*Math.sin(i*Math.PI/4)+'%'
 button.style.top=50-37*Math.cos(i*Math.PI/4)+'%'
 button.onclick=()=>guess(i);document.querySelector('.radar').append(button)
 return button
})
let cue,noise
function soundCue(){
 init();stopCue()
 if(!cue){
   const input=audio.createGain()
   cue=emitter(input);cue.input=input
   noise=audio.createBuffer(1,Math.floor(audio.sampleRate*1.35),audio.sampleRate)
   const data=noise.getChannelData(0)
   for(let i=0;i<data.length;i++){
     const t=i/audio.sampleRate% .45
     data[i]=(.35*(Math.random()*2-1)+.09*Math.sin(2*Math.PI*880*t))*Math.min(1,100*t)*Math.exp(-11*t)
   }
 }
 cue.place(target*45)
 activeTone=audio.createBufferSource();activeTone.buffer=noise;activeTone.connect(cue.input);activeTone.start(audio.currentTime+.1)
}
$('ping').onclick=()=>{
 if(answered){if(round===5){score=0;round=1}else round++}
 answered=false
 const previous=target
 do{target=Math.floor(Math.random()*8)}while(target===previous)
 guesses.forEach(b=>{b.disabled=false;b.className=''})
 $('ping').disabled=true;$('again').disabled=false
 $('answer').textContent='Where did the three pulses come from?'
 $('score').textContent='Round '+round+' / 5　·　'+score+' pts'
 soundCue()
}
$('again').onclick=soundCue
function guess(i){
 if(answered||target<0)return
 answered=true;stopCue()
 const difference=Math.min(Math.abs(i-target),8-Math.abs(i-target))
 const points=[100,50][difference]||0
 score+=points
 guesses.forEach(b=>b.disabled=true)
 guesses[i].className='miss';guesses[target].className='hit'
 $('answer').textContent=(points===100?'Direct hit! ':points?'Close! ':'')+'Source: '+directions[target]+' · +'+points+' points'
 $('score').textContent=(round===5?'Final score':'Round '+round+' / 5')+'　·　'+score+' / 500'
 $('ping').disabled=false;$('ping').textContent=round===5?'Play again':'Next round'
}
// Direct sound plus four image sources per stereo channel.
const markers=all('#plan button')
let coords=[[.15,.2],[.75,.39],[.57,.77]]
function roomGraph(){
 const split=audio.createChannelSplitter(2)
 audio.createMediaElementSource(stereo).connect(split)
 return [0,1].map(channel=>Array.from({length:5},(_,i)=>{
   const delay=audio.createDelay(),level=audio.createGain(),filter=audio.createBiquadFilter()
   filter.frequency.value=i?3400:19000
   split.connect(delay,channel);delay.connect(filter).connect(level)
   return {delay,level,v:emitter(level)}
 }))
}
function roomLayout(){
 const [w,h]=[[4,3],[7,5],[14,10]][$('size').selectedIndex]
 const [hx,hy]=coords[2]
 const distances=[],angles=[]
 markers.forEach((el,i)=>{
   const [x,y]=coords[i]
   el.style.left=x*100+'%';el.style.top=y*100+'%'
   if(i===2)return
   const images=[[x,y],[-x,y],[2-x,y],[x,-y],[x,2-y]]
   images.forEach(([px,py],j)=>{
     const dx=w*(px-hx),dz=h*(hy-py),d=Math.hypot(dx,dz),a=Math.atan2(dx,dz)/rad
     if(!j){angles.push(a);distances.push(d)}
     if(roomNodes){
       const {delay,level,v}=roomNodes[i][j]
       smooth(delay.delayTime,d/343);smooth(level.gain,j?.38:.95)
       v.place(a,0,d)
     }
   })
 })
 const [l,r,hp]=coords.map(pair=>pair.map(x=>x*100).join(' '))
 $('paths').setAttribute('d','M'+l+' L'+hp+' L'+r+' Z')
 const angle=Math.abs(angles[1]-angles[0]),spread=Math.min(angle,360-angle)
 const mismatch=Math.abs(distances[0]-distances[1])/Math.max(.001,...distances)
 const points=Math.max(0,Math.round(100-mismatch*60-Math.abs(angles[0]+30)*.85-Math.abs(angles[1]-30)*.85))
 $('balance').textContent=(points>=90?'Sweet spot! ':'Balance ')+points+' / 100'
 $('metrics').value='L '+distances[0].toFixed(1)+' m　R '+distances[1].toFixed(1)+' m　'+Math.round(spread)+'°'
}
markers.forEach((el,i)=>{
 const clamp=v=>Math.max(.08,Math.min(.92,v))
 el.onpointerdown=e=>el.setPointerCapture(e.pointerId)
 el.onpointermove=e=>{
   if(!el.hasPointerCapture(e.pointerId))return
   const b=$('plan').getBoundingClientRect()
   coords[i]=[clamp((e.clientX-b.left)/b.width),clamp((e.clientY-b.top)/b.height)];roomLayout()
 }
 el.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return
   e.preventDefault()
   const k=['ArrowLeft','ArrowRight'].includes(e.key)?0:1
   coords[i][k]=clamp(coords[i][k]+(['ArrowLeft','ArrowUp'].includes(e.key)?-.015:.015));roomLayout()
 }
})
$('roomPlay').onclick=()=>{
 if(!stereo.paused)return stereo.pause()
 init();roomNodes??=roomGraph();roomLayout();playMedia(stereo)
}
stereo.onplay=()=>$('roomPlay').textContent='Pause stereo'
stereo.onpause=()=>$('roomPlay').textContent='Play stereo'
$('shuffle').onclick=()=>{coords=[[.1+Math.random()*.32,.1+Math.random()*.4],[.58+Math.random()*.32,.1+Math.random()*.4],[.3+Math.random()*.4,.75]];roomLayout()}
$('size').onchange=roomLayout;roomLayout()
let world=0
const worlds=all('.worlds button:not(#motion)'),keys=all('.soundKeys button')
const assets=[['vortex.mp3','jingle.wav','canopy.wav'],['turbine.wav','drone.wav','console.wav'],['cascade.mp3',null,'chimes.wav']]
const rain=new Audio('rain.mp3')
rain.loop=true;rain.volume=.31
let rainMuted=false,fxOn=false,blast,blastVoice,blastFilter,blastGain,burstData
function ambient(){
 if(world!==2)return
 init()
 if(rain.paused)playMedia(rain)
 if(!burstData)burstData=Array.from({length:4},(_,i)=>fetch('burst'+i+'.wav').then(r=>r.arrayBuffer()).then(b=>audio.decodeAudioData(b)).catch(()=>null))
}
function stopBurst(){
 fxOn=false
 if(blast){blast.stop();blast=null}
}
async function launch({x,y,distance,size,n}){
 if(world!==2||!fxOn||!burstData)return
 const data=await burstData[n%4]
 if(!fxOn||world!==2||!data)return
 if(!blastVoice){
   blastFilter=audio.createBiquadFilter();blastGain=audio.createGain()
   blastVoice=emitter(blastFilter.connect(blastGain))
 }
 if(blast)blast.stop()
 blast=audio.createBufferSource();blast.buffer=data
 blast.playbackRate.value=1.22-size/640
 blastFilter.frequency.value=11500/(1+distance/80)
 blastGain.gain.value=.84*(size/160)*Math.min(1,105/distance)
 blastVoice.spatial=$('xrSpatial').checked
 blastVoice.place((x-930)/930*92-Number($('turn').value),(425-y)/12)
 blast.connect(blastFilter);blast.start(audio.currentTime+distance/343)
}
function isActive(i){return world===2&&i===1?fxOn:!!systems[i]&&!systems[i].paused}

const titles=[['Rain Vortex','Christmas Skytrain','Canopy birds'],['Turbine','Service drone','Navigation console'],['Waterfall','Fireworks','Wind chimes']]
let locations=[[930,621],[470,429],[1349,311]]
function placeSource(s,i){
 const [x,y]=locations[i]
 const angle=(x-930)/930*92
 s.voice.spatial=$('xrSpatial').checked
 s.voice.place(angle-Number($('turn').value),(425-y)/12,world===2&&i===1?1:1+Math.abs(x-930)/2300)
}
const showWorld=createWorlds(next=>{
 locations=next
 pins.forEach((pin,i)=>{
   const [x,y]=locations[i]
   pin.style.left=x/18.6+'%'
   pin.style.top=(y-(i===1?94:0))/8.46+'%'
   if(world===2&&i===1){if(blastVoice&&fxOn)placeSource({voice:blastVoice},i)}else if(isActive(i))placeSource(systems[i],i)
 })
},launch)
keys.forEach((k,i)=>k.onclick=()=>activate(i))
document.querySelector('.actions a').onclick=()=>{
 tabs[3].click();worlds[0].click()
 $('jewel').scrollIntoView()
}
worlds.forEach((button,i)=>button.onclick=()=>{
 if(i===world){if(world===2&&rain.paused)ambient();return}
 stopLabs();world=i
 worlds.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===world)))
 const image=document.querySelector('.bay img')
 image.src=['jewel.jpg','hangar.jpg?v=sg7','rooftop.jpg?v=sg7'][i]
 image.alt=['Festive illustration of Jewel Changi Airport in Singapore','Space station overlooking Earth','Rooftop garden overlooking a rainy city'][i]
 $('environment').textContent=i?button.textContent:'Christmas at Jewel'
 $('place').textContent=['Singapore / Changi Airport','Earth / Low orbit','Skyline / After rain'][i]
 $('visit').hidden=i!==0
 $('mission').textContent=['Follow “Jingle Bells” across the viaduct. The waterfall stays centered as birds call from the canopy.','Track the service drone as it flies between the spinning turbine and the navigation console. Watch the clouds move across Earth.','Rain surrounds you. Turn on fireworks to hear a burst every two seconds. Distant flashes reach your ears later and sound softer.'][i]
 pins.forEach((pin,j)=>{
   pin.setAttribute('aria-label',titles[i][j])
   keys[j].textContent='0'+(j+1)+'　'+titles[i][j]
   if(systems[j]&&assets[i][j])systems[j].src=assets[i][j]
 })
 $('turn').value=0;showWorld(i);rainMuted=false;ambient();updateSystems()
})
function updateSystems(){
 const count=pins.filter((_,i)=>isActive(i)).length
 $('systems').value=(world===2&&!rain.paused?'Rain on · ':'')+count+' / 3 sounds active'+(count===3?' · Scene complete':'')
 $('stationPlay').textContent=count?'Power down':'Activate all'
 $('turnOut').value=$('turn').value+'°'
 keys.forEach((key,i)=>{
   key.setAttribute('aria-pressed',String(isActive(i)))
   pins[i].setAttribute('aria-pressed',String(isActive(i)))
 })
 $('rainOff').hidden=world!==2
 $('rainOff').textContent=rain.paused?'Resume rain':'Mute rain'
 if(world===2&&blastVoice)placeSource({voice:blastVoice},1)
 systems.forEach(placeSource)
}
$('rainOff').onclick=()=>{rainMuted=!rain.paused;if(!rainMuted)ambient();else rain.pause();updateSystems()}
rain.onplay=rain.onpause=updateSystems
function activate(i){
 init()
 if(world===2&&rain.paused&&!rainMuted)ambient()
 if(world===2&&i===1){
   if(fxOn)stopBurst();else fxOn=true
   updateSystems();return
 }
 if(!systems[i]){
   const s=new Audio(assets[world][i])
   s.loop=true;s.volume=.63
   s.voice=emitter(audio.createMediaElementSource(s))
   s.onplay=()=>{pins[i].setAttribute('aria-pressed','true');updateSystems()}
   s.onpause=()=>{pins[i].setAttribute('aria-pressed','false');updateSystems()}
   systems[i]=s
 }
 updateSystems()
 const s=systems[i]
 if(s.paused)playMedia(s);else s.pause()
}
pins.forEach((pin,i)=>pin.onclick=()=>activate(i))
$('stationPlay').onclick=()=>{if(pins.some((_,i)=>isActive(i)))stopLabs();else pins.forEach((_,i)=>activate(i))}
$('turn').oninput=updateSystems;$('xrSpatial').onchange=updateSystems
})()
