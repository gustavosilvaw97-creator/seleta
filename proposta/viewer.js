(function(){
const box=document.getElementById('v3d');if(!box)return;
const cv=box.querySelector('canvas'),msg=box.querySelector('.v3msg');
let started=false;
const io=new IntersectionObserver(es=>{if(es[0].isIntersecting&&!started){started=true;io.disconnect();init().catch(e=>{console.error(e);msg.textContent='Não foi possível abrir o 3D neste aparelho.'})}},{rootMargin:'300px'});
io.observe(box);

// ---- mat4 helpers (column-major) ----
const M={
 persp(f,a,n,fa){const t=1/Math.tan(f/2),nf=1/(n-fa);return[t/a,0,0,0,0,t,0,0,0,0,(fa+n)*nf,-1,0,0,2*fa*n*nf,0]},
 ortho(l,r,b,t,n,f){return[2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]},
 look(e,c,u){let z=norm(sub(e,c)),x=norm(cross(u,z)),y=cross(z,x);return[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1]},
 mul(a,b){const o=new Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o}
};
function sub(a,b){return[a[0]-b[0],a[1]-b[1],a[2]-b[2]]}
function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function norm(a){const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]}

const VS=`#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;
uniform mat4 uVP,uL;uniform float uS;
out vec3 vW,vN;out vec2 vU;out vec4 vL;
void main(){vec3 p=aP*uS;vW=p;vN=aN;vU=aU;vL=uL*vec4(p,1.);gl_Position=uVP*vec4(p,1.);}`;
const FS=`#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 vW,vN;in vec2 vU;in vec4 vL;
uniform vec4 uC;uniform bool uT;uniform sampler2D uTex;uniform sampler2DShadow uSh;
uniform vec3 uSun,uEye,uSunC,uSky,uGnd,uFog,uE;uniform float uNight;
out vec4 o;
vec3 ln(vec3 n,vec3 a,vec3 b,vec3 col,float r){vec3 ab=b-a;float t=clamp(dot(vW-a,ab)/dot(ab,ab),0.,1.);vec3 d=a+ab*t-vW;float L=max(length(d),.05);return col*max(dot(n,d/L),0.)/(1.+L*L*r);}
vec3 nightL(vec3 n){return ln(n,vec3(-8.3,7.25,10.6),vec3(8.8,7.25,10.6),vec3(2.6,2.7,2.8),1.2)+ln(n,vec3(-8.,5.6,7.6),vec3(8.4,5.6,7.6),vec3(1.9,1.5,1.05),.09);}
float sh(){vec3 p=vL.xyz/vL.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 1.;float s=0.;vec2 t=vec2(1./2048.);
for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)s+=texture(uSh,vec3(p.xy+vec2(x,y)*t,p.z-.0015));return s/9.;}
void main(){vec4 b=uC;if(uT)b*=vec4(pow(texture(uTex,vU).rgb,vec3(2.2)),1.);
vec3 n=normalize(vN);if(dot(n,uEye-vW)<0.)discard;
float d=max(dot(n,uSun),0.)*sh();
vec3 hemi=mix(uGnd,uSky,n.y*.5+.5);
vec3 v=normalize(uEye-vW);vec3 h=normalize(v+uSun);float sp=pow(max(dot(n,h),0.),48.)*.25*d;
vec3 c=b.rgb*(hemi+uSunC*d)+sp*uSunC;
c+=b.rgb*uNight*nightL(n)+uE;
float f=1.-exp(-pow(length(uEye-vW)/170.,2.));c=mix(c,uFog,f);
c=c/(1.+c*.35);o=vec4(pow(c,vec3(1./2.2)),max(b.a,min(1.,length(uE)*1.4)));}`;
const SVS=`#version 300 es
layout(location=0) in vec3 aP;uniform mat4 uL;uniform float uS;void main(){gl_Position=uL*vec4(aP*uS,1.);}`;
const SFS=`#version 300 es
precision mediump float;out vec4 o;void main(){o=vec4(1);}`;
const GVS=`#version 300 es
layout(location=0) in vec2 aP;uniform mat4 uVP,uL;out vec3 vW;out vec4 vL;void main(){vW=vec3(aP.x,-.16,aP.y);vL=uL*vec4(vW,1.);gl_Position=uVP*vec4(vW,1.);}`;
const GFS=`#version 300 es
precision highp float;precision highp sampler2DShadow;in vec3 vW;in vec4 vL;uniform sampler2DShadow uSh;uniform vec3 uEye,uFog,uSky,uSunC,uSun;uniform vec3 uGC;uniform float uNight;out vec4 o;
vec3 ln(vec3 n,vec3 a,vec3 b,vec3 col,float r){vec3 ab=b-a;float t=clamp(dot(vW-a,ab)/dot(ab,ab),0.,1.);vec3 d=a+ab*t-vW;float L=max(length(d),.05);return col*max(dot(n,d/L),0.)/(1.+L*L*r);}
vec3 nightL(vec3 n){return ln(n,vec3(-8.3,7.25,10.6),vec3(8.8,7.25,10.6),vec3(2.6,2.7,2.8),1.2)+ln(n,vec3(-8.,5.6,7.6),vec3(8.4,5.6,7.6),vec3(1.9,1.5,1.05),.09);}
void main(){vec3 p=vL.xyz/vL.w*.5+.5;float s=1.;if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.)s=texture(uSh,vec3(p.xy,p.z-.002));
vec3 c=uGC*(uSky*.9+uSunC*uSun.y*s+uNight*nightL(vec3(0,1,0)));float f=1.-exp(-pow(length(uEye-vW)/170.,2.));c=mix(c,uFog,f);c=c/(1.+c*.35);o=vec4(pow(c,vec3(1./2.2)),1.);}`;
const BVS=`#version 300 es
layout(location=0) in vec2 aP;out vec2 v;void main(){v=aP;gl_Position=vec4(aP,.9999,1.);}`;
const BFS=`#version 300 es
precision mediump float;in vec2 v;uniform vec3 uTop,uHor;out vec4 o;void main(){float t=clamp(v.y*.5+.5,0.,1.);vec3 c=mix(uHor,uTop,pow(t,.7));o=vec4(c,1.);}`;

async function init(){
 const gl=cv.getContext('webgl2',{antialias:true});if(!gl)throw new Error('no webgl2');
 msg.textContent='Carregando o modelo 3D…';
 const meta=await (await fetch('../3d/model.json')).json();
 const b64=await (await fetch('../3d/model.b64.txt')).text();const bin=Uint8Array.from(atob(b64.trim()),c=>c.charCodeAt(0));let buf;
 if('DecompressionStream' in window){buf=await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}else throw new Error('no gzip');
 function prog(v,f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));gl.attachShader(p,sh)}gl.linkProgram(p);const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name]=gl.getUniformLocation(p,a.name)}return{p,u}}
 const P=prog(VS,FS),SP=prog(SVS,SFS),GP=prog(GVS,GFS),BP=prog(BVS,BFS);
 const texCache={};
 function tex(name){if(texCache[name])return texCache[name];const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([200,200,200]));const im=new Image();im.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,im);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);dirty=true};im.src='../3d/'+name;return texCache[name]=t}
 const groups=meta.groups.map(g=>{const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const pb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,new Int16Array(buf,g.p,g.nv*4),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.SHORT,true,8,0);
  const nb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,nb);gl.bufferData(gl.ARRAY_BUFFER,new Int8Array(buf,g.nm,g.nv*4),gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.BYTE,true,4,0);
  if(g.uv!=null){const ub=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ub);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(buf,g.uv,g.nv*2),gl.STATIC_DRAW);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0)}else{gl.vertexAttrib2f(2,0,0)}
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(buf,g.i,g.ni),gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const lin=c=>Math.pow(c,2.2);
  const off=/^(Seleta|DeHeus)/.test(g.name)?2:(g.name=='M00_Soft_Cloud'?1:0);
  return{off,vao,n:g.ni,c:[lin(g.col[0]),lin(g.col[1]),lin(g.col[2]),g.a],t:g.tex?tex(g.tex):null,a:g.a}});
 const S=meta.scale;
 // ground + sky quads
 const gq=gl.createVertexArray();gl.bindVertexArray(gq);const gb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,gb);const R=600;gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-R,-R,R,-R,-R,R,R,R]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const bq=gl.createVertexArray();gl.bindVertexArray(bq);const bb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null);
 // shadow map
 const SM=2048,st=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,st);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SM,SM);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const dummy=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,dummy);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255]));
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,st,0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);

 const THEMES={
  dia:{sun:norm([.55,.75,.55]),sunC:[2.1,1.95,1.75],sky:[.36,.42,.5],gnd:[.17,.16,.14],fog:[.78,.86,.93],top:[.33,.55,.85],hor:[.82,.9,.96],gc:[.32,.33,.3]},
  tarde:{sun:norm([-.75,.35,.45]),sunC:[2.4,1.55,.95],sky:[.3,.3,.38],gnd:[.2,.14,.1],fog:[.95,.78,.6],top:[.3,.38,.62],hor:[1,.78,.55],gc:[.34,.3,.26]},
  noite:{sun:norm([.3,.8,.6]),sunC:[.18,.22,.35],sky:[.06,.08,.14],gnd:[.03,.03,.04],fog:[.04,.06,.12],top:[.01,.02,.06],hor:[.08,.11,.2],gc:[.12,.12,.14],night:1}
 };
 let th=THEMES.dia,dirty=true;
 // camera state (orbit)
 const VIEWS={
  fachada:{t:[.2,3.6,10],yaw:0,pit:.04,d:17},
  esquina:{t:[.5,3.6,10],yaw:-.85,pit:.06,d:19},
  direita:{t:[0,3.6,10],yaw:.85,pit:.06,d:19},
  recepcao:{t:[5,3,9.5],yaw:-.6,pit:.1,d:15},
  longe:{t:[.2,4,6],yaw:-.6,pit:.12,d:40},
  aerea:{t:[0,0,0],yaw:-.7,pit:.85,d:75}
 };
 let cam={...VIEWS.esquina,t:[...VIEWS.esquina.t]},goal=null,auto=true,lastInt=0;
 function setView(k){const v=VIEWS[k];goal={t:[...v.t],yaw:v.yaw,pit:v.pit,d:v.d};auto=false;lastInt=performance.now();dirty=true}
 box.querySelectorAll('[data-v]').forEach(b=>b.addEventListener('click',()=>{box.querySelectorAll('[data-v]').forEach(x=>x.classList.toggle('on',x===b));setView(b.dataset.v)}));
 box.querySelectorAll('[data-t]').forEach(b=>b.addEventListener('click',()=>{box.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('on',x===b));th=THEMES[b.dataset.t];dirty=true}));
 const fsb=box.querySelector('.v3fs');if(fsb)fsb.addEventListener('click',()=>{if(document.fullscreenElement)document.exitFullscreen();else(box.requestFullscreen||box.webkitRequestFullscreen).call(box)});
 // input
 const ptrs=new Map();let pinch0=0;
 cv.addEventListener('contextmenu',e=>e.preventDefault());
 cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY,b:e.button,sh:e.shiftKey});goal=null;auto=false;lastInt=performance.now();box.classList.add('used');if(ptrs.size==2){const[a,b]=[...ptrs.values()];pinch0=Math.hypot(a.x-b.x,a.y-b.y)}});
 cv.addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;lastInt=performance.now();
  if(ptrs.size==1){if(p.b==2||p.sh||e.shiftKey)pan(dx,dy);else{cam.yaw-=dx*.005;cam.pit=Math.min(1.45,Math.max(-.05,cam.pit+dy*.004))}}
  else if(ptrs.size==2){p.x=e.clientX;p.y=e.clientY;const[a,b]=[...ptrs.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch0){cam.d=Math.min(160,Math.max(2,cam.d*pinch0/d))}pinch0=d;pan(dx/2,dy/2);dirty=true;return}
  p.x=e.clientX;p.y=e.clientY;dirty=true});
 const up=e=>{ptrs.delete(e.pointerId);pinch0=0};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
 cv.addEventListener('wheel',e=>{if(!box.classList.contains('used')&&!e.ctrlKey&&!document.fullscreenElement){return}e.preventDefault();goal=null;auto=false;lastInt=performance.now();cam.d=Math.min(160,Math.max(2,cam.d*Math.exp(e.deltaY*.0012)));dirty=true},{passive:false});
 cv.addEventListener('click',()=>box.classList.add('used'));
 function pan(dx,dy){const k=cam.d*.0016;const cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw);cam.t[0]-=(cy*dx)*k;cam.t[2]-=(-sy*dx)*k;cam.t[1]=Math.min(30,Math.max(0,cam.t[1]+dy*k*.8));dirty=true}
 addEventListener('keydown',e=>{if(!box.matches(':hover')&&!document.fullscreenElement)return;const s=cam.d*.03;const cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw);let h=true;
  switch(e.key){case'w':case'ArrowUp':cam.t[0]-=sy*s;cam.t[2]-=cy*s;break;case's':case'ArrowDown':cam.t[0]+=sy*s;cam.t[2]+=cy*s;break;case'a':case'ArrowLeft':cam.t[0]-=cy*s;cam.t[2]+=sy*s;break;case'd':case'ArrowRight':cam.t[0]+=cy*s;cam.t[2]-=sy*s;break;default:h=false}
  if(h){e.preventDefault();goal=null;auto=false;lastInt=performance.now();dirty=true}});
 msg.textContent='';box.classList.add('ready');
 let W=0,H=0,prev=performance.now();
 function eye(){const cp=Math.cos(cam.pit);return[cam.t[0]+Math.sin(cam.yaw)*cp*cam.d,Math.max(.25,cam.t[1]+Math.sin(cam.pit)*cam.d),cam.t[2]+Math.cos(cam.yaw)*cp*cam.d]}
 function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-prev)/1000);prev=now;
  const r=cv.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);if(w!=W||h!=H){W=cv.width=w;H=cv.height=h;dirty=true}
  if(!auto&&!goal&&ptrs.size==0&&now-lastInt>14000)auto=true;
  if(auto){cam.yaw+=dt*.06;dirty=true}
  if(goal){const k=1-Math.exp(-dt*3.2);let dy=goal.yaw-cam.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));cam.yaw+=dy*k;cam.pit+=(goal.pit-cam.pit)*k;cam.d+=(goal.d-cam.d)*k;for(let i=0;i<3;i++)cam.t[i]+=(goal.t[i]-cam.t[i])*k;if(Math.abs(dy)<.002&&Math.abs(goal.d-cam.d)<.02)goal=null;dirty=true}
  if(!dirty||W==0)return;dirty=false;
  const E=eye();const V=M.look(E,cam.t,[0,1,0]);const Pm=M.persp(48*Math.PI/180,W/H,.1,900);const VP=M.mul(Pm,V);
  const L=th.sun,lc=[0,3,4];const LE=[lc[0]+L[0]*80,lc[1]+L[1]*80,lc[2]+L[2]*80];const LV=M.look(LE,lc,[0,1,0]);const LP=M.ortho(-42,42,-42,42,1,180);const LVP=M.mul(LP,LV);
  // shadow pass
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,SM,SM);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.colorMask(false,false,false,false);
  gl.useProgram(SP.p);gl.uniformMatrix4fv(SP.u.uL,false,LVP);gl.uniform1f(SP.u.uS,S);for(const g of groups){if(g.a<.9)continue;gl.bindVertexArray(g.vao);gl.drawElements(gl.TRIANGLES,g.n,gl.UNSIGNED_INT,0)}
  gl.colorMask(true,true,true,true);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.clearColor(...th.hor,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  // sky
  gl.depthMask(false);gl.useProgram(BP.p);gl.uniform3fv(BP.u.uTop,th.top);gl.uniform3fv(BP.u.uHor,th.hor);gl.bindVertexArray(bq);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.depthMask(true);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,st);
  // ground
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(2,2);
  gl.useProgram(GP.p);gl.uniformMatrix4fv(GP.u.uVP,false,VP);gl.uniformMatrix4fv(GP.u.uL,false,LVP);gl.uniform1i(GP.u.uSh,1);gl.uniform3fv(GP.u.uEye,E);gl.uniform3fv(GP.u.uFog,th.fog);gl.uniform3fv(GP.u.uSky,th.sky);gl.uniform3fv(GP.u.uSunC,th.sunC);gl.uniform3fv(GP.u.uSun,L);gl.uniform3fv(GP.u.uGC,th.gc);gl.uniform1f(GP.u.uNight,th.night||0);gl.bindVertexArray(gq);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  // model
  gl.useProgram(P.p);const u=P.u;gl.uniformMatrix4fv(u.uVP,false,VP);gl.uniformMatrix4fv(u.uL,false,LVP);gl.uniform1f(u.uS,S);gl.uniform1i(u.uTex,0);gl.uniform1i(u.uSh,1);
  gl.uniform3fv(u.uSun,L);gl.uniform3fv(u.uEye,E);gl.uniform3fv(u.uSunC,th.sunC);gl.uniform3fv(u.uSky,th.sky);gl.uniform3fv(u.uGnd,th.gnd);gl.uniform3fv(u.uFog,th.fog);gl.uniform1f(u.uNight,th.night||0);
  gl.activeTexture(gl.TEXTURE0);
  for(const pass of[0,1]){if(pass){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)}
   for(const g of groups){if((g.a<.99)!=!!pass)continue;gl.uniform4fv(u.uC,g.c);gl.uniform3fv(u.uE,(th.night&&g.a<.99)?[.55,.38,.2]:[0,0,0]);gl.uniform1i(u.uT,g.t?1:0);gl.bindTexture(gl.TEXTURE_2D,g.t||dummy);if(g.off){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-g.off,-g.off*6)}else gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindVertexArray(g.vao);gl.drawElements(gl.TRIANGLES,g.n,gl.UNSIGNED_INT,0)}}gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
 }
 requestAnimationFrame(frame);
}
})();
