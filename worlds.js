// World coordinates use the 1860 × 846 artwork frame. Only visible scenes run.
function createWorlds(onMove,onBurst){
 const bay=document.querySelector('.bay'),canvas=document.createElement('canvas')
 canvas.width=1860;canvas.height=846;canvas.setAttribute('aria-hidden','true')
 bay.querySelector('img').after(canvas)
 const c=canvas.getContext('2d'),sprites=new Image()
 sprites.src='vehicles.png'
 const tau=Math.PI*2,{sin,cos}=Math
 let world=0,time=0,last=0,visible=false,frame,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
 const motion=document.querySelector('#motion')
 function updateMotion(){
   motion.textContent=paused?'Play motion':'Pause motion'
   motion.setAttribute('aria-pressed',String(!paused))
 }
 updateMotion()
 motion.onclick=()=>{paused=!paused;updateMotion();last=0;run()}
 const seeds=Array.from({length:760},()=>[Math.random(),Math.random(),Math.random()])
 function halo(x,y,r,rgb,alpha){
   const g=c.createRadialGradient(x,y,0,x,y,r)
   g.addColorStop(0,'rgba('+rgb+','+alpha+')');g.addColorStop(1,'rgba('+rgb+',0)')
   c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
 }
 function fall(x,y,width,height,base){
   c.save()
   c.globalCompositeOperation='screen'
   for(const [a,b,k] of seeds){
     const p=(b+time*(.54+k*.23))%1
     const run=p*.32+p*p*.68
     const u=x+(a-.5)*width*(1-.29*Math.sqrt(run))+3*sin(14*p+22*k)
     const v=y+run*height
     c.strokeStyle='rgba(226,245,255,'+(.14+.54*k)*sin(Math.PI*p)+')'
     c.lineWidth=.85+2.6*k;c.beginPath();c.moveTo(u,v);c.lineTo(u+(a-.5)*-4,v+height*(.012+.045*p*k));c.stroke()
   }
   for(let j=0;j<88;j++){
     const [a,b,k]=seeds[j],t=(time*(1+k)+a)%1
     c.fillStyle='rgba(255,255,255,'+(.68*(1-t))+')'
     c.fillRect(x+(b-.5)*base*(1+t),y+height-100*t*(1-t)*k,2,2)
   }
   for(let i=0;i<6;i++)halo(x+sin(i*7+time*.8)*base*.38,y+height-12+10*sin(time+i),base*.38,'232,245,255',.09)
   c.restore()
 }
 function jewel(){
   const x=930-515*cos(time*.235+.48)
   c.save()
   // The viaduct and train pass behind the falling water.
   const mask=c.createLinearGradient(370,0,1480,0)
   mask.addColorStop(0,'transparent');mask.addColorStop(.055,'black');mask.addColorStop(.41,'black');mask.addColorStop(.43,'transparent')
   mask.addColorStop(.57,'transparent');mask.addColorStop(.59,'black');mask.addColorStop(.93,'black');mask.addColorStop(1,'transparent')
   if(sprites.naturalWidth)c.drawImage(sprites,15,97,1507,198,x-205,401,410,54)
   c.globalCompositeOperation='destination-in';c.fillStyle=mask;c.fillRect(0,0,1860,846);c.restore()
   fall(930,177,252,582,204)
   const bx=1300+155*sin(time*.62),by=311+51*cos(time*.91)
   for(let j=0;j<4;j++){
     c.save();c.translate(bx+j*34,by+24*sin(j*4+time*.9));c.rotate(.14*cos(time+j))
     const lift=sin(time*12+j)*13
     c.fillStyle='#151e26';c.beginPath();c.moveTo(-19,lift);c.quadraticCurveTo(-8,lift-4,0,-2)
     c.quadraticCurveTo(9,lift-4,19,lift);c.quadraticCurveTo(7,lift+1,0,5);c.closePath();c.fill();c.restore()
   }
   for(let i=0;i<72;i++){
     const [a,b,k]=seeds[i];halo(1710+(a-.5)*(40+b*330),248+b*560,5+6*k,'255,196,76',.48+.44*sin(time*3+i))
   }
   return [[930,621],[x,429],[bx+49,by-54]]
 }
 // Spherical cloud bands behind the window frames. Longitude advances with time.
 function earth(){
   c.save()
   c.clip(new Path2D('M1012 350 L1064 198 L1155 170 L1100 331 Z M1170 329 L1260 130 L1650 59 L1724 54 L1634 305 Z M1710 305 L1810 41 L1860 35 L1860 290 Z'))
   c.globalCompositeOperation='screen'
   for(let i=0;i<760;i++){
     const [a,b,k]=seeds[i],lon=(a*1.9+time*.041)%1.9-.95,lat=b*.25
     const x=1460+720*sin(lon)*cos(lat)
     const y=103-.325*(x-1460)+.00029*(x-1460)**2+lat*790+26*sin(a*38+b*3)
     if(y<90-.32*(x-1460)+.0003*(x-1460)**2)continue
     c.save();c.translate(x,y);c.rotate(-.32+.38*lon);c.scale(1,.15+.1*k)
     halo(0,0,15+60*k,'174,225,255',.14+.14*k);c.restore()
   }
   c.restore()
 }
 function hangar(){
   earth()
   c.save();c.translate(357,370);c.scale(.69,1);c.rotate(time*2)
   for(let j=0;j<16;j++){
     c.rotate(tau/16);c.fillStyle='rgba(36,17,5,.46)'
     c.beginPath();c.moveTo(44,0);c.quadraticCurveTo(88,-18,151,7);c.lineTo(149,28);c.quadraticCurveTo(118,1,44,7);c.fill()
   }
   c.restore()
   c.save();c.translate(1580,399);c.rotate(-.2);c.scale(1,.25)
   for(let j=0;j<3;j++){
     c.strokeStyle='rgba(120,252,255,.86)';c.lineWidth=4;c.beginPath()
     c.arc(0,0,54+j*46,time*(j+1),time*(j+1)+2.3);c.stroke()
   }
   c.restore()
   const x=937+655*sin(time*.39-.63),y=258+60*sin(time*.93)+30*cos(time*1.41)
   for(const dx of [-50,0,50])halo(x+dx,y+39,46+5*sin(time*17),'68,236,255',.68)
   if(sprites.naturalWidth)c.drawImage(sprites,511,376,500,266,x-99,y-53,198,106)
   return [[355,370],[x,y],[1580,400]]
 }
 let shell
 function garden(){
   fall(371,119,105,472,125)
   for(let i=0;i<420;i++){
     const [a,b,k]=seeds[i],x=a*1860,y=((time*(.6+k)+b)%1)*846
     c.strokeStyle='rgba(205,234,255,.25)';c.beginPath();c.moveTo(x,y);c.lineTo(x-2,y+10+k*17);c.stroke()
   }
   const n=Math.floor(time/2),age=time-2*n
   if(!shell||shell.n!==n){
     const far=75+Math.random()*170
     shell={n,x:535+((n*0.618+Math.random()*.18)%1)*740,y:181+Math.random()*110,
       distance:far,size:95+Math.random()*100,color:['255,192,85','255,114,159','103,229,255','220,159,255'][n%4]}
     if(!paused)onBurst(shell)
   }
   const {x,y,color,size,distance}=shell
   const radius=Math.min(y-15,size*Math.sqrt(120/distance))
   c.save();c.globalCompositeOperation='lighter'
   halo(x,y,radius*1.5,color,.55*Math.exp(-age*2.6))
   halo(x,y,60,'255,235,210',.95*Math.exp(-age*8))
   for(let i=0;i<205;i++){
     const [u,v,w]=seeds[i],theta=u*tau,speed=radius*Math.sqrt(1-(v*2-1)**2)
     const fading=Math.max(0,1-age/(.85+1.12*w))
     if(!fading)continue
     const r=speed*(1-Math.exp(-age*2.45)),tail=speed*(1-Math.exp(-Math.max(0,age-.12)*2.45))
     const dx=cos(theta),dy=sin(theta),px=x+r*dx,py=y+r*dy+age*age*36
     c.strokeStyle='rgba('+color+','+fading*.83+')';c.lineWidth=1.7+w*2.5
     c.beginPath();c.moveTo(x+tail*dx,y+tail*dy+Math.max(0,age-.12)**2*36);c.lineTo(px,py);c.stroke()
     c.fillStyle='rgba(255,248,224,'+fading*(.7+.3*cos(i+age*22))+')';c.fillRect(px,py,3,3)
   }
   c.restore()
   for(let i=0;i<8;i++){
     const x=1442+i*39,phase=sin(time*2.4+i*.8)
     c.strokeStyle='rgba(255,214,141,.62)';c.lineWidth=3;c.beginPath();c.moveTo(x,96);c.lineTo(x+phase*13,322+48*sin(i));c.stroke()
     halo(x+phase*13,322+48*sin(i),28,'255,176,59',.48+.42*phase)
   }
   return [[368,501],[x,y],[1575+12*sin(time*2.4),277]]
 }
 function run(now=performance.now()){
   cancelAnimationFrame(frame)
   if(!visible)return
   if(!paused)frame=requestAnimationFrame(run)
   if(last&&now-last<32)return
   if(last&&!paused)time+=(now-last)/1000
   last=now
   c.clearRect(0,0,1860,846)
   onMove([jewel,hangar,garden][world]())
 }
 sprites.onload=()=>{last=0;run()}
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;last=0;run()}).observe(bay)
 return i=>{world=i;shell=null;time=last=0;run()}
}
