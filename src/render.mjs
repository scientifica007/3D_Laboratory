import * as T from 'three';
import {rooms,byId,slots,surfaces,objects,lineOfSight,roomAt} from './plan.mjs';
import {color,total} from './model.mjs';
const pi=Math.PI, white=0xf2f6f5,steel=0x839397,graph=0x1a3445,teal=0x007b80,blue=0x3278be,oak=0xbc8456,black=0x162936,grey=0xc5d1d2,amber=0x88421e,lime=0x42dab8,coral=0xe26336,sea=0x9bdfeb;
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const waterColors={clear:0x94eaff,uncertain:0xb48081,red:0xc51657,purple:0x803fce,blue:0x1269ed,empty:0xffffff};
export function createScene(canvas,state){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
 renderer.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.022,165);
 camera.rotation.order='YXZ';scene.add(camera);
 const hemi=new T.HemisphereLight(0xf3faff,0xe0e8eb,2.05);
 const sun=new T.DirectionalLight(0xfff0d9,1.78);
 sun.position.set(32,42,24);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-44,right:44,bottom:-43,top:43,near:1,far:115});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00045;sun.shadow.normalBias=.025;sun.shadow.radius=2.5;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 scene.add(hemi,sun);scene.fog=new T.Fog(0xd0e7ef,44,115);
 const sky=new T.Mesh(new T.SphereGeometry(134,40,24),new T.ShaderMaterial({
  uniforms:{night:{value:0}},side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 v;uniform float night;
  float hash(vec2 p){return fract(sin(dot(p,vec2(47.3,93.4)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  void main(){vec3 d=normalize(v);float y=max(0.,d.y);
   vec3 c=mix(vec3(.81,.92,.98),vec3(.13,.49,.79),pow(y,.53));
   vec2 p=d.xz/(.03+y)*2.2;
   float f=noise(p)*.57+noise(p*2.4)*.25+noise(p*5.1)*.12+noise(p*11.)*.06;
   c=mix(c,vec3(1.),smoothstep(.52,.72,f)*smoothstep(0.,.17,y)*.84);
   float l=dot(d,normalize(vec3(32.,42.,24.)));c+=vec3(1.,.96,.8)*(smoothstep(.9994,.9997,l)+.23*pow(max(0.,l),32.));
   vec3 n=mix(vec3(.10,.20,.32),vec3(.013,.032,.091),sqrt(y));
   vec2 s=d.xz/(y+.3)*190.;
   n+=smoothstep(.996,1.,hash(floor(s)))*(1.-smoothstep(.01,.33,length(fract(s)-.5)))*smoothstep(.03,.2,y);
   float m=dot(d,normalize(vec3(-.55,.43,-1.)));float q=dot(d,normalize(vec3(-.528,.441,-1.)));
   n+=.15*pow(max(m,0.),150.)+smoothstep(.9991,.9992,m)*(1.-smoothstep(.9991,.9992,q));
   gl_FragColor=vec4(mix(c,n,night),1.);
  }`}));
 sky.renderOrder=-9;scene.add(sky);
 let seed=985321;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 const walls=[],targets=[],slides=[],picks={},materials=new Map(),textures=new Map(),geo=new Map(),fixed=new T.Group();
 let root=fixed;
 function texture(id,w,h,draw){
  if(textures.has(id))return textures.get(id);
  const el=document.createElement('canvas');el.width=w;el.height=h;const ctx=el.getContext('2d');
  draw(ctx,w,h);const tex=new T.CanvasTexture(el);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;textures.set(id,tex);return tex;
 }
 const soft=texture('soft',128,128,(c,w,h)=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(18,37,39,.63)');g.addColorStop(.55,'rgba(18,37,39,.34)');g.addColorStop(1,'rgba(20,34,37,0)');c.fillStyle=g;c.fillRect(0,0,w,h)});
 function mat(c,alpha=1,lit=true){
  if(c?.isMaterial)return c;
  const key=[c,alpha,lit].join('.');if(!materials.has(key)){
   const m=new (lit?T.MeshLambertMaterial:T.MeshBasicMaterial)({color:c,transparent:alpha!==1,opacity:alpha,depthWrite:alpha===1});materials.set(key,m)
  }return materials.get(key);
 }
 const glass=mat(0x88c9dd,.21),edge=mat(0xd2f1f4,.64),light=mat(0xfaffff,1,false),screen=mat(0x182f41,1,false);
 const cached=(k,f)=>{if(!geo.has(k))geo.set(k,f());return geo.get(k)};
 function entity(geom,x,y,z,w,h,d,c,ry=0){
  const m=new T.Mesh(geom,mat(c));m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.y=ry;m.castShadow=!m.material.transparent;m.receiveShadow=true;root.add(m);return m;
 }
 const box=(x,y,z,w,h,d,c,ry=0)=>entity(cached('b',()=>new T.BoxGeometry()),x,y,z,w,h,d,c,ry);
 const ball=(x,y,z,w,h,d,c)=>entity(cached('s',()=>new T.SphereGeometry(.5,10,7)),x,y,z,w,h,d,c);
 function cyl(x,y,z,r,h,c,rt=r,n=16){const k='c'+(rt/r).toFixed(4)+'-'+n;return entity(cached(k,()=>new T.CylinderGeometry(rt/r,1,1,n)),x,y,z,r,h,r,c)}
 function line(a,b,r,c){let v=vec(...a),u=vec(...b),m=v.clone().lerp(u,.5),o=cyl(m.x,m.y,m.z,r,v.distanceTo(u),c,r,8);o.quaternion.setFromUnitVectors(vec(0,1,0),u.sub(v).normalize());return o}
 function ring(x,y,z,r,t,c){let m=entity(cached('r'+t/r,()=>new T.TorusGeometry(1,t/r,6,24)),x,y,z,r,r,r,c);m.rotation.x=pi/2;return m}
 function decal(tex,x,y,z,w,h,ry=0,floor=false,alpha=false){
  const k='tex'+tex.id+alpha;if(!materials.has(k))materials.set(k,new T.MeshBasicMaterial({map:tex,transparent:alpha,depthWrite:!alpha,polygonOffset:true,polygonOffsetFactor:-1}));
  let o=entity(cached('p',()=>new T.PlaneGeometry()),x,y,z,w,h,1,materials.get(k),ry);o.castShadow=false;
  if(floor)o.rotation.x=-pi/2;return o;
 }
 const radiance=texture('radiance',128,128,(c)=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#fffdeca8');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,128,128)});
 const shade=(x,z,w,d,y=.012)=>decal(soft,x,y,z,w,d,0,true,true);
 function sign(x,y,z,w,h,title,sub='',bg='#133143',fg='#ffffff',ry=0){
  let W=Math.min(1536,Math.max(256,Math.round(180*w/h)));
  const tex=texture([title,sub,bg,fg,W].join('|'),W,180,(c,a,b)=>{
   if(bg)c.fillStyle=bg,c.fillRect(0,0,a,b);
   c.textAlign='center';c.textBaseline='middle';c.fillStyle=fg;
   c.font='bold '+(sub?84:106)+'px Arial, sans-serif';c.fillText(title,a/2,sub?66:96,a*.91);
   if(sub){c.font='bold 41px Arial, sans-serif';c.fillStyle=bg?'#91e5d8':fg;c.fillText(sub,a/2,139,a*.91)}
  });return decal(tex,x,y,z,w,h,ry,false,!bg)
 }
 const block=(x,z,w,d,partition=false,door='')=>walls.push({x,z,w,d,partition,door});
 function target(id,type,x,y,z,rad=.55,more={}){const t={id,type,x,y,z,rad,...more};targets.push(t);return t}
 function group(x,y,z,run,ry=0,dynamic=false){
  const old=root,g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;(dynamic?scene:old).add(g);root=g;run();root=old;return g
 }
 // Bake static geometry into spatial buckets with shared per-vertex colours.
 // Opaque, transparent, emissive and mapped faces retain separate materials.
 const painted=new T.MeshLambertMaterial({vertexColors:true});
 function bake(source=fixed,dest=scene){
  source.updateMatrixWorld(true);const batches=new Map(),u=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();
  source.traverse(o=>{
   if(!o.isMesh)return;
   const m=o.material,g=o.geometry,a=g.attributes;
   const paint=m.isMeshLambertMaterial&&!m.transparent&&!m.map;
   const p=u.setFromMatrixPosition(o.matrixWorld);
   const key=paint&&dest!==scene?'c':paint?'c'+Math.floor(p.x/12)+'/'+Math.floor(p.z/12):'m'+m.id;
   if(!batches.has(key))batches.set(key,{m:paint?painted:m,pos:[],nor:[],rgb:[],uv:[],index:[],cast:false});
   const b=batches.get(key),base=b.pos.length/3;b.cast||=o.castShadow;nm.getNormalMatrix(o.matrixWorld);
   for(let i=0;i<a.position.count;i++){
    u.fromBufferAttribute(a.position,i).applyMatrix4(o.matrixWorld);b.pos.push(u.x,u.y,u.z);
    n.fromBufferAttribute(a.normal,i).applyNormalMatrix(nm);b.nor.push(n.x,n.y,n.z);
    if(paint){const indoors=Math.abs(u.x)<25.05&&Math.abs(u.z)<20.05&&u.y<3.72;
     const ao=indoors? (0.79+Math.min(1,u.y/1.6)*.24)*(n.y>.65?1.24:n.y<-.65?1.14: .90+.10*n.x+.054*n.z) : (u.y<.03&&n.y<.7?.73:1);b.rgb.push(m.color.r*ao,m.color.g*ao,m.color.b*ao)}
    if(m.map)b.uv.push(a.uv.getX(i),a.uv.getY(i));
   }
   if(g.index)for(const i of g.index.array)b.index.push(base+i);
   else for(let i=0;i<a.position.count;i++)b.index.push(base+i);
  });
  for(const b of batches.values()){
   let g=new T.BufferGeometry();for(const [k,v,s]of [['position',b.pos,3],['normal',b.nor,3],['color',b.rgb,3],['uv',b.uv,2]])if(v.length)g.setAttribute(k,new T.Float32BufferAttribute(v,s));
   g.setIndex(b.index);const o=new T.Mesh(g,b.m);o.castShadow=b.cast&&dest===scene;o.receiveShadow=true;dest.add(o);
  }
  source.clear();
 }
 const floorTex=texture('tiles',512,512,(c,w,h)=>{
  c.fillStyle='#d5e1e1';c.fillRect(0,0,w,h);c.fillStyle='#a3b3b7';c.fillRect(0,0,w,2);c.fillRect(0,0,2,h);
  for(let j=0;j<6500;j++){c.fillStyle=rnd()>.5?'#9db3b620':'#ffffff40';c.fillRect(rnd()*w,rnd()*h,rnd()*4,rnd()*4)}
 });
 floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;floorTex.repeat.set(50,40);
 const fm=new T.MeshLambertMaterial({map:floorTex});
 let fl=entity(new T.PlaneGeometry(50,40),0,0,0,1,1,1,fm);fl.rotation.x=-pi/2;fl.castShadow=false;
 box(0,3.82,0,50.6,.34,40.6,0xe4eaed);box(0,4.1,0,51,.23,41,graph);
 for(let x=-23;x<25;x+=4)for(let z=-18;z<20;z+=4){
  box(x,3.624,z,1.7,.05,.55,steel);box(x,3.591,z,1.58,.023,.47,light);
  decal(radiance,x,.008,z,5.8,3.32,0,true,true);
  decal(radiance,x,3.62,z,3.5,2.12,0,true,true).rotation.x=pi/2;
  if(x%3===0){box(x+1.54,3.62,z,.46,.04,.5,grey);for(let i=0;i<5;i++)box(x+1.54,3.591,z-.16+i*.08,.38,.02,.025,steel)}
 }
 for(let i=-24;i<25;i+=2)box(i,3.646,0,.013,.012,40,0xbac9cd);
 for(let i=-19;i<20;i+=2)box(0,3.644,i,50,.01,.013,0xbac9cd);
 const ci=0x168789;
 for(let z of [7,-9])for(let v of [-1.64,1.64])box(0,.006,z+v,49.9,.01,.086,ci);
 for(let x of [-2.06,2.06])box(x,.007,-1,.086,.012,37.8,ci);
 function panel(x,z,w,vertical=false,win=false,out=false){
  if(w<=.01)return;
  const b=(y,h,d,c,off=0)=>box(x,y,z,vertical?d:w,h,vertical?w:d,c);
  block(x,z,vertical?.17:w,vertical?w:.17,true);
  if(win&&w>1.05){
   b(.5,1,.17,white);b(3.31,.68,.17,white);b(2,2,.045,glass);
   for(let y of [1,2.97])b(y,.073,.21,graph);
   b(1.11,.095,.058,teal);
   let count=Math.ceil(w/1.58);
   for(let i=0;i<=count;i++){const off=-w/2+i*w/count;box(x+(vertical?0:off),2,z+(vertical?off:0),vertical?.12:.055,1.97,vertical?.055:.12,graph)}
   if(out)b(2.78,.035,.44,steel);
  }else{
   b(1.825,3.65,.17,white);
   b(1.04,.092,.19,0x559599);b(1.14,.018,.19,grey);
  }
  shade(x,z,vertical?1.16:w*1.54,vertical?w*1.54:1.16,.013);b(.085,.17,.193,0x59747e);
  if(out)b(3.56,.19,.35,teal);
 }
 function entry(x,z,id,v=false,width=1.78,angle=0){
  const info=byId[id.split('-')[0]],w=width,code='D-'+id;
  const locked=id==='MB',main=id==='ADM';
  block(x,z,v?.2:w,v?w:.2,true,code);
  group(x,0,z,()=>{
   box(0,3.12,0,w,1.06,.19,white);
   for(let d of [-1,1]){box(d*(w/2-.033),1.3,0,.087,2.62,.23,graph);
    box(d*(w/2+.14),1.34,d*.114,.15,.27,.077,graph);box(d*(w/2+.14),1.39,d*.155,.09,.055,.012,locked?coral:lime);
   }
   box(0,2.57,0,w,.15,.26,graph);
   for(let side of [1,-1])sign(0,2.976,side*.113,Math.min(w+.2,2.5),.52,main?'VIRTULAB  /  01':info?id+'   /   '+info.name[0]:id==='N'?'SERVICE':'EXIT   ↗',info?info.name[1]:'SORTIE',locked?'#a73d2c':info?'#113b49':'#067348','#ffffff',side===1?0:pi);
  },v?-pi/2:0);
  for(const side of [-1,1]){
   const g=group(x,0,z,()=>{
    const a=side*w/4;
    box(a,1.27,0,w/2-.055,2.45,.038,mat(0x78bacc,.29));
    for(let k of [side*.042,side*(w/2-.068)])box(k,1.25,0,.053,2.5,.075,graph);
    for(let y of [.092,2.47,1.1])box(a,y,0,w/2,.096,.071,y===1.1?teal:graph);
    for(let y of [1.22,1.28])box(a,y,0,w/2,.027,.045,white);
    for(let d of [-1,1])box(side*.124,1.21,d*.072,.035,.52,.038,white);
   },v?-pi/2:0,true);
   slides.push({id:code,g,k:v?'z':'x',base:v?z:x,travel:side*(w/2-.02)});
  }
  target(code,locked?'locked':'door',x,1.35,z,w*.54,{room:id});
 }
 function span(axis,a,b,doors=[],v=false,win=false,out=false){
  let at=a;const part=(p,q)=>{let c=(p+q)/2;panel(v?axis:c,v?c:axis,q-p,v,win,out)};
  for(const [p,id,w=1.78]of doors){part(at,p-w/2);entry(v?axis:p,v?p:axis,id,v,w);at=p+w/2}part(at,b)
 }
 span(20,-25,25,[[0,'ADM',3.3]],false,true,true);
 span(-20,-25,25,[[0,'N',2.4]],false,true,true);
 for(const x of [-25,25])span(x,-20,20,[[7,x<0?'W':'E',2.4]],true,true,true);
 for(const x of [-15,15])span(x,9,20,[],true);
 for(const x of [-6,6])span(x,9,20,[[14.5,x<0?'STO':'SMP',2.2]],true,true);
 for(const side of [-1,1]){
  const [a,b,c]=side<0?[-25,-14,-2.5]:[2.5,14,25];
  const [l,h]=side<0?[-25,-6]:[6,25];
  span(9,l,h,side<0?[[-20,'TRN'],[-10.5,'STO-N']]:[[10.5,'SMP-N'],[20,'QMS']],false,true);
  span(5,a,c,side<0?[[-19.5,'WSH'],[-8.25,'PRE']]:[[8.25,'CHM',2.28],[19.5,'PHY']],false,true);
  span(-7,a,c,side<0?[[-19.5,'MET']]:[[8.25,'CHM-N'],[19.5,'INS']],false,true);
  span(side*2.5,-7,5,[[0,side<0?'PRE-W':'CHM-W']],true,true);
  span(side*14,-7,5,[],true);span(-1,side<0?a:b,side<0?b:c);
  let rear=rooms.filter(r=>r.z1===-20&&r.x*side>0);
  span(-11,a,c,rear.map(r=>[r.x,r.id]));
  for(const r of rear)if(r.x1!==-25&&r.x1!==2.5)span(r.x1,-20,-11,[],true);
  span(2.5*side,-20,-11,[],true);
 }

 // Exterior. Long fins shade the facade, with a raised entrance portal.
 box(0,-.15,0,280,.24,280,0x7ca56d);
 box(0,-.047,0,55,.072,45,0xb5bfc0);
 box(0,-.04,29,12,.073,15,0xcbd2cf);
 for(let i=-5;i<=5;i++)box(i,.001,29,.015,.004,14,0x9faead);
 for(let j=22;j<37;j++)box(0,.001,j,12,.004,.013,0x9faead);
 for(let x of [-4,4])box(x,.004,29,.16,.008,13,0x74999e);
 box(0,-.038,37,120,.068,7,0x485560);box(-33,-.038,0,6,.068,95,0x485560);
 box(0,-.038,-27,103,.068,6,0x637179);
 for(let j=-45;j<46;j+=4)box(j,.01,37,2,.025,.12,white);
 for(let j=0;j<7;j++)box(0,.01,34.5+.80*j,4,.021,.39,white);
 for(const dir of [-1,1]){
  let x=dir*16;
  box(x,-.035,31.2,19,.06,5.7,0x64717a);
  for(let i=0;i<8;i++)box(dir*(6.7+i*2.66),.009,31.2,.09,.018,5.6,white);
  box(dir*3.55,2.58,21.33,.48,5.16,2.9,0xe8e4de);block(dir*3.55,21.33,.5,2.9);
  for(let i=0;i<7;i++)box(dir*(3.36+i*.065),2.15,22.81,.044,4.3,.06,oak);
  for(let i=0;i<8;i++){let x=dir*(4.6+i*2.9);box(x,2.13,20.3,.16,3.65,.65,0xf4eee4);block(x,20.3,.16,.65)}
  for(let i=0;i<14;i++)box(dir*(7+i*.18),2.06,20.62,.073,3.8,.32,oak,-.32);
  box(dir*15,3.66,20.63,22,.22,1.56,white);
 }
 box(0,4.6,21.32,7.64,1.23,3.02,graph);box(0,3.973,21.32,7.69,.069,3.1,teal);
 box(0,3.906,21.3,6.5,.048,2.87,oak);
 for(let i=-2;i<=2;i++)box(i*1.32,3.877,21.37,.11,.024,2.2,light);
 sign(.37,4.61,22.844,5.19,1.11,'V I R T U L A B    3 D','VIRTUAL  ANALYTICAL  LABORATORY','#162f42');
 for(let i=0;i<3;i++)box(-2.82+i*.2,4.54+i*.063,22.87,.126,.4+i*.13,.08,i===0?white:lime).rotation.z=-.25;
 sign(0,3.38,20.158,3.32,.43,'مخبر التحاليل الافتراضي','','#007c80');
 box(0,.014,21.06,3.65,.026,1.55,graph);
 function plant(x,z,size=1,palm=false,base=0){
  shade(x,z,2.4*size,1.83*size,base+.012);
  cyl(x,base+size*.27,z,.286*size,.54*size,0xdedacf,.37*size);cyl(x,base+.55*size,z,.345*size,.024,0x584c39);
  if(palm){
   const Y=base+size*2.68;line([x,base+.49*size,z],[x,Y,z],.1*size,0x806146);
   for(let i=0;i<17;i++){
    const a=i*2.4,g=.66+rnd()*.82,rise=.19+rnd()*.8;
    let last=[x,Y,z];
    for(let k=1;k<=5;k++){
     const f=k*.2,rad=g*size*f,y=Y+size*(Math.sin(f*pi)*.31+rise*f-.65*f*f);
     const pt=[x+Math.sin(a)*rad,y,z+Math.cos(a)*rad];
     const leaf=line(last,pt,Math.sin(f*2.8)*.084*size, [0x408052,0x658e37,0x28704c,0x3f7047][i%4]);leaf.scale.x*=1.45;last=pt;
    }
   }
  }else for(let i=0;i<15;i++){
   let a=i*2.4,r=.09+rnd()*.24;
   const leaf=ball(x+Math.sin(a)*r*size,base+size*(.71+rnd()*.32),z+Math.cos(a)*r*size,.158*size,(.76+rnd()*.47)*size,.089*size,[0x27694f,0x559366,0x357b52,0x859d48][i%4]);
   leaf.rotation.order='YXZ';leaf.rotation.y=a;leaf.rotation.x=r*2;
  }
  if(base===0)block(x,z,.68*size,.68*size)
 }
 function tree(x,z,size){
  shade(x,z,6*size,4*size);block(x,z,.5*size,.5*size);cyl(x,1.36*size,z,.21*size,2.72*size,0x775335,.12*size);
  for(let j=0;j<14;j++){
   const a=j*2.4,t=rnd()*1.22,h=(2.55+rnd()*1.5)*size;
   let u=x+Math.cos(a)*t*size,v=z+Math.sin(a)*t*size;
   if(j%3===0)line([x,h*.48,z],[u,h,v],.068*size,0x775335);
   ball(u,h,v,(1.35+rnd()*.85)*size,(1.56+rnd()*.86)*size,1.9*size,[0x467845,0x63904e,0x7d9d45,0x527a33][j%4]);
  }
 }
 for(const dir of [-1,1]){
  plant(dir*2.67,22.25,1.2);plant(dir*4.9,25.63,1.5,true);
  box(dir*15.45,.22,24.1,17,.44,2,0xf3eee2);box(dir*15.45,.45,24.1,16.82,.02,1.83,0x725d4b);block(dir*15.45,24.1,17,2);
  for(let k=0;k<26;k++)ball(dir*(7.61+k*.61),.65+rnd()*.24,24+rnd()*.47,1.31,.85+rnd()*.24,1.25,[0x659445,0x51854a,0x90b546][k%3]);
  for(let i=0;i<3;i++)plant(dir*(9+5*i),24,1.42,true,.45);
  for(let j=-4;j<=4;j++)tree(dir*36,j*7,1.1+rnd()*.44);
  for(let j=-4;j<=4;j++)tree(j*8,dir*(dir===1?44:34),1.05+rnd()*.56);
  for(let i=0;i<3;i++){let x=dir*(8.03+5.32*i),z=31;block(x,z,1.94,4.25);shade(x,z,3.6,6.7);const paint=[0xdce2e1,0x345774,0xa5acaf][i];
   box(x,.58,z,1.82,.58,4.17,paint);box(x,.85,z,1.78,.22,3.96,paint);box(x,1.18,z+.15,1.64,.52,2.52,0x284558);box(x,1.49,z+.27,1.67,.13,2.33,paint);
   for(let d of [-1,1]){box(x+d*.83,1.2,z+.12,.082,.57,.12,paint);box(x+d*.61,.72,z-2.12,.44,.18,.05,light);box(x+d*.61,.72,z+2.12,.44,.18,.05,coral);
    for(let a of [-1,1]){cyl(x+d*.886,.354,z+a*1.4,.356,.18,black).rotation.z=pi/2;cyl(x+d*.91,.354,z+a*1.4,.215,.169,grey).rotation.z=pi/2}
   }
  }
  for(let i=0;i<3;i++){const x=dir*(5.02-i*.83);cyl(x,.39,32,.085,.78,graph);cyl(x,.69,32,.09,.074,light);block(x,32,.18,.18)}
 }
 for(let i=0;i<35;i++){let a=i*pi/17.5;const m=cyl(Math.cos(a)*81,-2,Math.sin(a)*81,13+rnd()*17,11+rnd()*18,0xa7a591,3,7);m.rotation.z=.1}
 for(let i=0;i<5;i++){
  const x=-19+i*3.1;box(x,.95,-22.1,2.48,1.9,1.22,grey);block(x,-22.1,2.48,1.22);
  for(let k=0;k<10;k++)box(x,.51+k*.114,-22.73,2.18,.061,.075,graph);
 }
 box(30,1.4,24,.16,2.8,.16,steel);sign(30,2.4,24.1,2.45,1.16,'↘   R   ↙','RASSEMBLEMENT','#137a59');block(30,24,.2,.2);
 // Room fittings. Desks are 940 mm high. Negative facing reverses the local z axis.
 function counter(x,z,w,d=1,face=1,open=false){
  shade(x,z,w*1.43,d*2.15);block(x,z,w,d);
  box(x,.905,z,w,.07,d,0xedf3f2);box(x,.945,z-face*(d/2-.032),w,.036,.067,steel);box(x,.861,z,w-.03,.026,d-.022,graph);
  if(!open){
   box(x,.48,z,w-.11,.74,d-.13,0x90a6ae);box(x,.117,z,w-.2,.21,d-.22,graph);
   let n=Math.max(1,Math.round(w/.57));
   for(let i=0;i<n;i++){let X=x-w*.5+(i+.5)*w/n;
    box(X,.481,z+face*(d*.5-.037),w/n-.019,.693,.034,i%5===1?0xaacbd0:white);
    box(X,.715,z+face*(d*.5-.006),.234,.027,.035,steel);
   }
  }else for(let dx of [-1,1])for(let dz of [-1,1])box(x+dx*(w/2-.095),.434,z+dz*(d/2-.086),.071,.876,.072,steel);
 }
 function computer(x,z,ry=0,txt='VIRTULAB',sub='LIMS     /    01'){
  group(x,.94,z,()=>{
   box(0,.023,0,.36,.042,.21,graph);box(0,.22,-.057,.075,.44,.074,graph);
   box(0,.365,0,.69,.435,.055,black);sign(0,.368,.031,.649,.387,txt,sub,'#0c445a');
   box(0,.019,.25,.491,.034,.162,graph);for(let k=0;k<4;k++)box(0,.038,.19+k*.034,.434,.007,.018,steel);
   ball(.334,.023,.254,.072,.051,.114,graph)
  },ry)
 }
 function seat(x,z,rot=0){
  block(x,z,.54,.57);shade(x,z,1.25,1.2);
  group(x,0,z,()=>{
   box(0,.495,0,.55,.121,.51,teal);box(0,.794,.22,.546,.56,.087,graph).rotation.x=.085;
   cyl(0,.252,0,.048,.481,steel);for(let k=0;k<5;k++){let d=k*pi*.4;line([0,.135,0],[.285*Math.sin(d),.054,.285*Math.cos(d)],.024,steel);ball(.28*Math.sin(d),.051,.28*Math.cos(d),.084,.095,.096,black)}
  },rot)
 }
 function rack(x,z,w=1.8,ry=0,kind=0){
  shade(x,z,w*1.46,1.48);block(x,z,w,.62);
  group(x,0,z,()=>{
   for(let i of [-1,1])for(let j of [-1,1])box(i*(w/2-.033),1.16,.268*j,.049,2.32,.058,graph);
   box(0,1.14,-.27,w,2.2,.047,grey);
   for(let k=0;k<5;k++){
    let y=.16+k*.46;box(0,y,0,w,.045,.56,grey);box(0,y,.285,w,.045,.023,teal);
    let n=Math.floor(w/.32);
    for(let j=0;j<n;j++){
     let xx=w*((j+.5)/n-.5);
     if((k+kind)%3===0){
      box(xx,y+.168,.01,w/n-.034,.28,.354,[0x9cbabd,oak,0xdacaad][(k+j)%3]);box(xx,y+.163,.19,.168,.077,.01,white)
     }else bottle(xx,y+.023,.027,j%2?'reagent':'blank',.86+rnd()*.48);
    }
   }
   sign(0,2.177,.282,w,.27,['VERRE   /   01','RÉSERVE   /   02','MATÉRIEL   /   03'][kind],'','#216073')
  },ry)
 }
 function bottle(x,y,z,what='blank',s=1,lab=''){
  const col=what==='reagent'||what==='amber'?amber:what==='sample'?0xa4dfea:0xb4c9d0;
  const r=.068*s;
  cyl(x,y+.091*s,z,r,.182*s,col);cyl(x,y+.2*s,z,r,.041*s,col,r*.58);cyl(x,y+.234*s,z,.039*s,.034*s,col);
  cyl(x,y+.258*s,z,.048*s,.032*s,what==='sample'?blue:what==='blank'?teal:graph);
  cyl(x,y+.097*s,z,r+.001,.097*s,white);cyl(x,y+.131*s,z,r+.002,.015*s,what==='reagent'?coral:teal);
  if(lab)sign(x,y+.094*s,z+r+.003,.11*s,.055*s,lab,'','#eaf4f4','#183c52');
  shade(x,z,r*3.25,r*2.78,y+.002)
 }
 function beaker(x,y,z,s=1,c=0x55aacb){
  cyl(x,y+.103*s,z,.076*s,.205*s,glass,.081*s);ring(x,y+.205*s,z,.081*s,.004*s,edge);
  if(c)cyl(x,y+.052*s,z,.072*s,.098*s,mat(c,.69));
  for(let k=0;k<7;k++)box(x,y+(.04+k*.02)*s,z+.079*s,(k%2?.029:.05)*s,.003,.003,white);
  shade(x,z,.26*s,.21*s,y+.001)
 }
 function erlen(x,y,z,s=1){
  cyl(x,y+.083*s,z,.107*s,.166*s,glass,.037*s,28);
  cyl(x,y+.212*s,z,.037*s,.099*s,glass,.037*s,24);
  ring(x,y+.261*s,z,.037*s,.004*s,edge);ring(x,y+.004*s,z,.106*s,.003*s,edge);
  for(let k=0;k<5;k++)box(x,y+(.027+k*.024)*s,z+(.097-k*.0102)*s,.041*s,.003*s,.003*s,white);
  shade(x,z,.32*s,.25*s,y+.002)
 }
 function fridge(x,z,ry=0){
  block(x,z,1.27,.91);shade(x,z,1.98,1.5);
  group(x,0,z,()=>{box(0,1.11,0,1.22,2.22,.89,0xd0dcdf);box(0,1.16,.45,1.15,1.67,.044,graph);box(0,1.16,.48,1.043,1.57,.044,0xb4dce5);for(let k=0;k<4;k++){
   box(0,.47+k*.381,.51,1.045,.028,.037,white);for(let j=0;j<4;j++)box(-.36+j*.23,.6+k*.38,.508,.181,.21,.032,k%2?0x87b7c1:white)
  }box(-.481,1.2,.57,.039,.65,.05,steel);sign(0,2.085,.456,.58,.157,'COLD   /   04','','#193c4b','#7af5dd');for(let j=0;j<4;j++)box(0,.12+j*.04,.453,1,.022,.023,steel)},ry)
 }
 function sink(x,z,face=1){
  counter(x,z,1.7,1,face);box(x,.948,z,1.13,.026,.74,steel);box(x,.963,z,.996,.014,.585,graph);
  cyl(x,.98,z,.068,.008,steel);let a=z-face*.382;
  cyl(x,1.212,a,.034,.554,steel);line([x,1.48,a],[x,1.48,z],.029,steel);cyl(x,1.42,z,.028,.14,steel);
  for(let i of [-1,1])cyl(x+i*.178,.998,a,.043,.113,i===1?blue:coral);
 }
 function instrument(x,z,what=0,ry=0){
  group(x,.94,z,()=>{
   shade(0,0,1.03,.95,.005);box(0,.081,0,.61,.161,.48,0xacc1c8);box(0,.147,0,.625,.065,.493,white);
   box(0,.091,.247,.524,.097,.02,graph);sign(-.069,.09,.262,.255,.068,what?'0.0000 g':'pH     7.02','','#153544','#76f2d2');
   for(let j=0;j<3;j++)box(.112+j*.049,.086,.26,.031,.038,.021,j?white:teal);
   if(what){
    box(0,.404,-.191,.518,.444,.034,grey);box(0,.623,0,.526,.033,.43,white);
    for(let k of [-1,1]){box(k*.245,.4,0,.015,.44,.41,glass);box(k*.245,.403,.2,.019,.44,.019,steel)}
    cyl(0,.205,0,.168,.043,steel);box(0,.404,.2,.48,.4,.018,glass);
   }else{
    cyl(-.208,.452,-.133,.012,.63,steel);box(-.076,.712,-.127,.315,.04,.056,teal);
    cyl(.074,.524,-.12,.023,.42,white);beaker(.077,.182,-.123,1.28);
   }
  },ry);
 }
 function hood(x,z,rot=0){
  counter(x,z,2.42,1.24,rot? -1:1);group(x,.94,z,()=>{
   box(0,.91,-.53,2.31,1.83,.126,grey);box(0,1.69,0,2.42,.384,1.22,white);box(0,1.46,0,2.1,.043,.943,light);
   for(let j of [-1,1]){box(j*1.124,.81,0,.15,1.62,1.2,white);box(j*1.121,.67,.606,.108,.88,.034,teal);for(let k=0;k<3;k++)box(j*1.12,.412+.159*k,.64,.06,.067,.038,k===2?coral:lime)}
   box(0,1.016,.56,2.1,.87,.038,glass);box(0,.581,.56,2.136,.061,.061,graph);
   sign(0,1.686,.62,1.65,.269,'SORBONNE   /   H-01','','#174358');
   for(let i=0;i<3;i++)cyl(-.65+i*.65,2.23,0,.218,.785,steel);
   for(let j=-2;j<=2;j++)bottle(j*.35,.01,-.18,j%2?'reagent':'blank',1.05)
  },rot)
 }

 // Administration and sampling. Keep the main axis clear.
 counter(-3.52,12.21,3.43);box(-3.52,.477,12.742,3.4,.74,.05,teal);
 for(let j=0;j<12;j++)box(-5.16+j*.071,.485,12.778,.041,.718,.041,oak);
 sign(-3.18,.515,12.786,1.91,.44,'الاستقبال','ACCUEIL','#006d70');computer(-4.16,12.18,pi);seat(-3.82,11.15,pi);
 plant(-5.28,16.84);plant(5.24,18);plant(4.91,10.08);
 for(let j=0;j<4;j++)seat(2.74+j*.64,17.32);
 for(let i of [-1,1]){
  group(2.82*i,0,10.23,()=>{
   box(0,1.49,0,1.62,2.98,.16,graph);
   sign(0,2.32,.096,1.49,.62,i===1?'SMP   →':'←   STO',i===1?'استقبال العينات':'مخزن اللوازم','#0f5a67');
   sign(0,1.6,.096,1.49,.54,i===1?'CHM   ↑':'↑   PRE',i===1?'التحاليل':'التحضير','#174055');
   sign(0,.96,.096,1.49,.42,i===1?'QMS   →':'←   TRN','','#174055');
  });block(2.82*i,10.23,1.62,.16)
 }
 counter(10.5,13.6,4.83,1.06);computer(9.21,13.53,0,'EAU   /   TH','SAMPLE   INTAKE');
 sign(10.5,.508,14.148,2.55,.444,'تسجيل العينات','SMP    /    RÉCEPTION','#106473');
 box(11.92,1.081,13.56,.472,.28,.412,graph);box(11.92,1.21,13.56,.48,.11,.42,grey);
 box(11.92,1.102,13.8,.328,.06,.127,white);for(let j=0;j<11;j++)box(11.81+.021*j,1.135,13.806,.011,.003,.055,black);
 box(11.38,.997,13.64,.21,.108,.262,grey);box(11.38,1.165,13.62,.09,.29,.083,graph).rotation.x=.23;box(11.38,1.276,13.653,.169,.117,.238,teal);
 target('intake','intake',9.39,1.29,13.7,.67);
 fridge(13.8,10.28);rack(7.57,10.04,1.8,0,1);seat(9.18,12.46,pi);plant(13.71,18.65);
 counter(13.81,17.57,1.51);instrument(13.81,17.55,1);target('BAL-S','info',13.81,1.18,17.55,.54);
 box(10.5,2.673,11.7,3.4,.478,.075,graph);sign(10.5,2.673,11.743,3.378,.447,'SMP     /     SAMPLE   INTAKE','','#11646a');
 for(let a of [-1,1])box(10.5+1.48*a,3.27,11.7,.021,.882,.021,steel);
 // Storage: genuine internal cavities, movable panels and physical props.
 for(let i=0;i<4;i++)rack(-13.72+i*2.12,10.19,1.93,0,i%3);
 for(let i=0;i<3;i++)rack(-13.46+i*2.93,18.78,2.23,pi,i%3);
 const cx=-11.76,cz=13.02;
 block(cx,cz,1.43,.83);box(cx,1.146,cz-.389,1.43,2.293,.046,0x859ca7);
 for(let i of [-1,1])box(cx+i*.68,1.145,cz,.07,2.29,.83,white);
 for(let j of [.081,.62,1.18,1.67,2.23])box(cx,j,cz,1.4,.059,.82,white);
 for(let k=-1;k<=1;k++){bottle(cx+k*.36,.651,cz,'blank',1.35);beaker(cx+k*.338,1.702,cz,1.25,0)}
 for(const i of [-1,1]){
  const g=group(cx+i*.344,0,cz+.437,()=>{
   box(0,1.151,0,.681,2.23,.044,0xdbebeb);box(0,1.19,.033,.556,1.664,.029,0xbcd4db);
   box(-i*.268,1.057,.096,.039,.403,.056,graph);
   sign(0,1.904,.056,.51,.124,i===-1?'STO • A':'GLASS','','#146674')
  },0,true);slides.push({id:'cabinet',g,k:'x',base:cx+i*.344,travel:i*.68})
 }
 target('cabinet','locker',cx,1.49,13.49,.9);
 const tx=-9.6;counter(tx,13.15,2.42,1,1,true);
 box(tx,.297,13.15,2.24,.524,.85,0xc6d8d9);
 for(let x of [tx-1.1,tx+1.1])box(x,.7,13.15,.058,.303,.85,white);
 const drawer=group(tx,0,13.15,()=>{
  box(0,.665,0,2.13,.05,.81,0xb3c7cb);
  box(0,.704,.466,2.177,.224,.065,0x176774);box(0,.711,.526,.41,.037,.05,grey);
  for(let i of [-1,1])box(i*1.04,.72,0,.029,.131,.85,white);
 },0,true);
 slides.push({id:'drawer',g:drawer,k:'z',base:13.15,travel:.49});
 target('drawer','locker',tx,.711,13.71,.7);
 sign(tx,.331,13.587,1.57,.22,'PIPETTES   /   B','','#17435a');
 // Chemical laboratory, benches, reagent bridge, hood, wet stations.
 counter(8.25,.174,5.2,1.22);counter(5.55,-4.2,4.21,1.145);
 for(let x of [3.66,7.46])box(x,1.391,-4.42,.056,.91,.069,graph);
 box(5.55,1.792,-4.42,3.942,.045,.399,white);
 for(let j=0;j<10;j++)bottle(3.97+j*.351,1.817,-4.42,j%2?'blank':'reagent',1.11);
 instrument(4.36,-4.01);instrument(6.69,-4.02,1);hood(11.67,-4.93);sink(12.13,2.88);
 for(let [id,x,z]of [['PH-01',4.36,-4.01],['BAL-01',6.69,-4.02],['H-01',11.67,-4.93],['WS-01',12.13,2.88]])target(id,'info',x,1.31,z,.65);
 for(let j of [-1,1]){box(8.25+j*2.473,1.093,-.35,.136,.31,.136,graph);box(8.25+j*2.473,1.223,-.35,.15,.077,.15,coral)}
 for(let j=0;j<3;j++)bottle(6.21+j*.364,.943,.153,j===1?'reagent':'blank',1.18,['QC','EBT','pH 10'][j]);
 beaker(6.38,.94,.55,1.12);erlen(7.14,.941,.45);
 sign(8.25,.5,.801,2.73,.414,'محطة معايرة الصلابة','CHM   /   TH–01   •   EDTA','#106371');
 box(8.25,2.902,-1.46,3.72,.53,.07,graph);sign(8.25,2.9,-1.42,3.69,.496,'CHM     /     PHYSICO-CHIMIE','','#1e5968');
 for(let a of [-1,1])box(8.25+1.55*a,3.405,-1.46,.018,.498,.018,steel);
 const bx=8.25,bz=.346;
 box(bx,.984,bz,.637,.084,.499,graph);box(bx,1.029,bz,.552,.026,.435,white);
 box(bx,1.063,bz,.354,.068,.349,0xb7cfd5);cyl(bx,1.109,bz,.156,.035,white);
 cyl(bx-.237,1.55,bz-.137,.015,1.064,steel);
 for(let j of [1.64,1.968]){
  line([bx-.237,j,bz-.137],[bx,j,bz],.012,graph);cyl(bx,j,bz,.029,.037,teal);
 }
 cyl(bx,1.837,bz,.022,.629,edge);
 for(let j=0;j<=50;j++)box(bx-.01,2.127-j*.0114,bz+.022,j%5?.012:.024,.00184,.003,black);
 cyl(bx,1.499,bz,.008,.128,edge);box(bx,1.5,bz,.094,.016,.019,blue);
 erlen(bx,1.129,bz,1.04);
 const fluid=group(bx,1.137,bz,()=>cyl(0,.5,0,.101,1,mat(sea,.82),.065,32),0,true);
 // Specular-looking rim strips for the active vessel, readable against glass walls.
 for(const a of [.15,1.51]){
  const dx=Math.sin(a),dz=Math.cos(a);
  line([bx+dx*.111,1.135,bz+dz*.111],[bx+dx*.039,1.3,bz+dz*.039],.0024,edge);
  line([bx+dx*.039,1.3,bz+dz*.039],[bx+dx*.039,1.399,bz+dz*.039],.0022,edge);
 }
 for(let k=0;k<=5;k++)sign(bx+.048,2.127-k*.114,bz+.018,.036,.023,String(k*10),'','#f6faf8','#123143',.32);
 const edta=group(bx,1.55,bz,()=>cyl(0,.5,0,.018,1,mat(0x42cedf,.85)),0,true);
 target('TH-01','lab',bx,1.38,bz,.89);
 // PPE station and emergency fixtures
 function safety(x,z,angle=0){
  group(x,0,z,()=>{
   box(0,1.46,0,.69,1.554,.22,0x166e6c);sign(0,1.855,.123,.59,.45,'PPE','EPI','#eef8f6','#116262');
   box(0,1.261,.14,.56,.59,.16,white);for(let i=0;i<4;i++)box(0,1.08+i*.12,.232,.4,.067,.044,blue);
   cyl(.63,.713,0,.113,.61,0xd33724);cyl(.63,1.05,0,.061,.088,black);cyl(.63,.756,0,.115,.196,white);
   sign(.65,1.58,.11,.292,.361,'F','','#bd3731');
  },angle);block(x,z,1.38,.38)
 }
 safety(4.66,1.1);target('PPE','ppe',4.66,1.39,1.27,.75);
 safety(-3.8,6.01);safety(9.18,-18.92);target('SAF-kit','ppe',9.18,1.38,-18.76,.62);
 for(const [x,z,a]of [[1.9,6.98,-pi/2],[-1.89,-9,pi/2]]){
  group(x,0,z,()=>{box(0,3.02,0,2.18,.407,.06,graph);
   for(let d of [-1,1])sign(0,3.02,d*.041,2.14,.379,'SORTIE   ↗   خروج','','#087856','#ffffff',d===1?0:pi);
   for(let i of [-1,1])box(.89*i,3.437,0,.018,.432,.015,steel)
  },a);
 }
 // Other wings: walkable previews only.
 for(const r of rooms.filter(r=>!['SMP','STO','ADM','CHM'].includes(r.id))){
  const x=r.x,f=r.side==='N'?-1:1,z=f===1?r.z1+1.12:r.z2-1.12,ang=f===1?0:pi;
  switch(r.id){
   case 'TRN':case 'QMS':case 'SEN':{
    for(let k of [-1,1])for(let j=0;j<2;j++){let xx=x+k*1.98,zz=z+f*(.56+3.1*j);
     counter(xx,zz,2.86,.91,f,true);
     for(let d of [-1,1]){seat(xx+d*.692,zz+f*.876,ang);if(r.id==='SEN')box(xx+d*1.34,1.41,zz,.04,.95,.891,grey);else computer(xx+d*.672,zz,ang,'VIRTULAB',r.id)}
     if(r.id==='SEN')box(xx,1.41,zz,.043,.95,.891,grey);
    }break;
   }
   case 'PRE':counter(x,0,4.32);beaker(x-1.39,.944,0,1.26);sink(x+3.53,z);rack(x-3.55,z,2.24,0,2);counter(x,z,3.52);instrument(x,z,1);break;
   case 'CLD':fridge(x-.87,z);fridge(x+.87,z);break;
   case 'ICT':case 'TEC':for(let i of [-1,1]){let X=x+i*.69;block(X,z,1,.92);box(X,1.15,z,.95,2.28,.92,graph);for(let j=0;j<12;j++){box(X,.22+j*.164,z+.48,.844,.123,.034,steel);box(X+.31,.22+j*.164,z+.504,.105,.034,.022,lime)}}break;
   case 'SAF':break;
   case 'MB':break;
   case 'WST':for(let k=-1;k<=1;k++){let X=x+k*.98;block(X,z,.72,.65);box(X,.5,z,.67,1,.6,grey);box(X,1.032,z,.717,.077,.67,[blue,teal,coral][k+1]);sign(X,.646,z+.31,.49,.23,'W–0'+(k+2))}break;
   case 'MNT':rack(x,z,2.89,0,2);break;
   case 'WSH':sink(x-2,z);sink(x+2,z);rack(x,z,2.05);break;
   default:counter(x,z,Math.min(r.x2-r.x1-1.55,5.47),1.03,f);instrument(x,z,1,ang);
    if(r.x2-r.x1>6){computer(x-1.42,z,ang,r.id,'PREVIEW');instrument(x+1.49,z,0,ang);rack(x+3.77,z,1.49,ang,2)}
  }
 }
 for(const [id,t]of Object.entries(surfaces))target(id,'surface',t.x,t.y,t.z,.57,{room:t.room});
 for(const id of Object.keys(objects)){
  const g=group(0,0,0,()=>{
   if(id==='flask')erlen(0,0,0);
   else if(id==='beaker')beaker(0,0,0,1,0);
   else if(id==='pipette'){line([-.09,.012,-.19],[.09,.012,.19],.009,teal);ball(0,.017,0,.039,.035,.108,sea).rotation.y=.42}
   else if(id==='cylinder'){cyl(0,.18,0,.045,.36,glass);cyl(0,.013,0,.069,.026,blue);for(let j=0;j<12;j++)box(0,.056+j*.023,.045,.031,.003,.003,graph)}
   else bottle(0,0,0,id,id==='sample'?1.47:.93,id==='sample'?'H₂O • TH':id==='amber'?'A–01':'V–01')
  },0,true);
  picks[id]={g,t:target(id,'item',0,0,0,.24)}
 }
 for(const a of slides){
  const src=new T.Group();
  for(const child of [...a.g.children])src.add(child);
  bake(src,a.g);
 }
 bake();
 let lightMode;
 function sync(){
  const s=state(),w=s.world;
  for(const a of slides)a.g.position[a.k]=a.base+(w.open[a.id]?a.travel:0);
  for(const [id,{g,t}]of Object.entries(picks)){
   const [where,index]=w.items[id],h=where==='hand';
   t.disabled=h||!!(surfaces[where]?.inside&&!w.open[surfaces[where].inside]);g.visible=!t.disabled||h;
   if(h){if(g.parent!==camera)camera.add(g);g.position.set(.267,-.265,-.506);g.rotation.set(-.065,-.29,0);g.scale.setScalar(.525)}
   else{
    if(g.parent!==scene)scene.add(g);
    g.scale.setScalar(1);g.rotation.set(0,0,0);const [x,y,z]=slots(where,w.open)[index];g.position.set(x,y,z);
    Object.assign(t,{x,y:y+(id==='pipette'?.026:.137),z});
   }
  }
  for(const t of targets){
   if(t.type==='surface'&&surfaces[t.id].inside){
    t.disabled=!w.open[surfaces[t.id].inside];t.z=slots(t.id,w.open)[0][2]
   }
   if(t.id==='drawer')t.z=13.71+(w.open.drawer?.49:0);
  }
  const f=s.lab.flask;fluid.visible=!!f.kind;fluid.scale.y=.126*(1-Math.pow(Math.max(.01,1-total(f)/160),.72))+.014;
  const liquid=fluid.children[0];
  if(liquid.userData.h!==fluid.scale.y){
   const h=fluid.scale.y;
   liquid.geometry=cached('liquid'+h.toFixed(3),()=>new T.CylinderGeometry(.101-h*.4,.101,1,32));
   liquid.scale.set(1,1,1);liquid.userData.h=h;
  }
  fluid.children[0].material.color.setHex(waterColors[color(s)]);edta.scale.y=.577*(1-f.reading/50);
  if(lightMode!==w.night){
   lightMode=w.night;scene.fog.color.setHex(w.night?0x1c2f42:0xd0e7ef);hemi.intensity=w.night?1.18:2.05;sun.intensity=w.night?.27:1.78;
   hemi.color.setHex(w.night?0xa5c3e4:0xf3faff);sky.material.uniforms.night.value=w.night?1:0
  }
 }
 function nearby(p){
  let out=[];
  for(const t of targets){
   if(t.disabled)continue;
   let d=Math.hypot(t.x-p[0],t.z-p[1]);
   if(d>3.42||!lineOfSight(p,t.x,t.z,walls,state().world.open,t.id))continue;
   if((t.type==='item'||t.type==='surface')&&roomAt(t.x,t.z)!==roomAt(...p))continue;
   const q=vec(t.x,t.type==='door'||t.type==='locked'?1.62:t.y,t.z).project(camera);
   out.push({...t,d,sx:q.x,sy:q.y,front:q.z<1&&q.z>0});
  }
  return out.sort((a,b)=>a.d-b.d)
 }
 function hit(near,nx=0,ny=0){
  const sorted=[];
  for(const t of near){
   if(!t.front)continue;
   let delta=Math.hypot((t.sx-nx)*camera.aspect,t.sy-ny);
   let radius=Math.min(.72,t.rad/Math.max(.44,t.d)/Math.tan(camera.fov*pi/360)+.055);
   if(delta<radius)sorted.push([delta/radius+(t.type==='item'?-.41:t.type==='surface'?(state().world.hand?-.29:.39):0),t]);
  }
  return sorted.sort((a,b)=>a[0]-b[0])[0]?.[1];
 }
 function resize(settings){
  const w=innerWidth,h=innerHeight;camera.aspect=w/h;
  renderer.setPixelRatio(Math.min(devicePixelRatio,[.68,1,1.5][settings.quality],Math.sqrt([710000,1870000,3800000][settings.quality]/(w*h))));
  renderer.setSize(w,h,false);renderer.shadowMap.enabled=settings.quality>0;renderer.shadowMap.needsUpdate=true;
 }
 function draw(p,settings,macro=false){
  if(macro){
   camera.position.set(bx+.56,1.675,bz+1.46);camera.lookAt(bx,1.565,bz);camera.fov=51;
   if(innerWidth>800)camera.setViewOffset(innerWidth,innerHeight,settings.lang===0?218:-218,0,innerWidth,innerHeight);
  }else{camera.clearViewOffset();camera.position.set(p[0],1.62,p[1]);camera.rotation.set(p[3],p[2],0,'YXZ');camera.fov=settings.fov}
  camera.updateProjectionMatrix();sky.position.copy(camera.position);
  if(macro&&state().world.hand)picks[state().world.hand].g.visible=false;
  renderer.render(scene,camera);
  if(macro&&state().world.hand)picks[state().world.hand].g.visible=true;
 }
 sync();
 return {walls,targets,nearby,hit,resize,draw,sync,renderer};
}

