import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION').getArray(), I = prim.getIndices().getArray(), N = P.length / 3;
// vÃ©rtices soldados
const key = new Map(), wid = new Int32Array(N), uniq = [];
for (let v = 0; v < N; v++) { const k = `${Math.round(P[v*3]*1e5)},${Math.round(P[v*3+1]*1e5)},${Math.round(P[v*3+2]*1e5)}`; if (!key.has(k)) { key.set(k, uniq.length); uniq.push(v); } wid[v] = key.get(k); }
const NU = uniq.length, U = new Float32Array(NU*3); uniq.forEach((v,i)=>{U[i*3]=P[v*3];U[i*3+1]=P[v*3+1];U[i*3+2]=P[v*3+2];});
const nbS = Array.from({length:NU},()=>new Set());
for (let t=0;t<I.length;t+=3){const a=wid[I[t]],b=wid[I[t+1]],c=wid[I[t+2]];nbS[a].add(b).add(c);nbS[b].add(a).add(c);nbS[c].add(a).add(b);}
const nb=nbS.map((x,i)=>[...x].filter(y=>y!==i));
// componentes
const comp = new Int32Array(NU).fill(-1); let nc=0; const sizes=[];
for (let i=0;i<NU;i++){ if(comp[i]>=0) continue; const st=[i]; comp[i]=nc; let n=0; while(st.length){const u=st.pop(); n++; for(const w of nb[u]) if(comp[w]<0){comp[w]=nc; st.push(w);} } sizes.push(n); nc++; }
console.log('componentes', nc, sizes.sort((a,b)=>b-a).slice(0,8));
// vÃ©rtice mÃ¡s alto con max z (hocico)
let sn=-1, best=-1e9;
for (let i=0;i<NU;i++){ if (U[i*3+1] > 0.7 && U[i*3+2] > best) { best=U[i*3+2]; sn=i; } }
console.log('hocico', sn, [U[sn*3],U[sn*3+1],U[sn*3+2]]);

class Heap{constructor(){this.k=[];this.v=[];this.lk=0;}get size(){return this.k.length;}
push(key,val){const K=this.k,V=this.v;let i=K.length;K.push(key);V.push(val);while(i>0){const p=(i-1)>>1;if(K[p]<=key)break;K[i]=K[p];V[i]=V[p];i=p;}K[i]=key;V[i]=val;}
pop(){const K=this.k,V=this.v;const top=V[0];this.lk=K[0];const lk=K.pop(),lv=V.pop();const n=K.length;if(n>0){let i=0;for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&K[c+1]<K[c])c++;if(K[c]>=lk)break;K[i]=K[c];V[i]=V[c];i=c;}K[i]=lk;V[i]=lv;}return top;}}
const dist=new Float32Array(NU).fill(Infinity); dist[sn]=0; const h=new Heap(); h.push(0,sn);
const el=(a,b)=>Math.hypot(U[a*3]-U[b*3],U[a*3+1]-U[b*3+1],U[a*3+2]-U[b*3+2]);
while(h.size){const u=h.pop(),du=h.lk; if(du>dist[u])continue; for(const w of nb[u]){const nd=du+el(u,w); if(nd<dist[w]){dist[w]=nd;h.push(nd,w);}}}

let L=0; for(let i=0;i<NU;i++) if(isFinite(dist[i])&&dist[i]>L) L=dist[i];
// s por vértice soldado; las islas sueltas (agua, destellos) toman la s del vértice del cuerpo más cercano
const s=new Float32Array(NU).fill(-1); const reached=[]; for(let i=0;i<NU;i++) if(isFinite(dist[i])){s[i]=dist[i]/L;reached.push(i);}
const cell=0.02, grid=new Map(); const ck=(x,y,z)=>`${Math.floor(x/cell)},${Math.floor(y/cell)},${Math.floor(z/cell)}`;
for(const i of reached){const k=ck(U[i*3],U[i*3+1],U[i*3+2]); if(!grid.has(k))grid.set(k,[]); grid.get(k).push(i);}
let isl=0;
for(let i=0;i<NU;i++){ if(s[i]>=0) continue; isl++; let best=-1,bd=1e9; for(let r=1;r<=12&&best<0;r++){ const cx=Math.floor(U[i*3]/cell),cy=Math.floor(U[i*3+1]/cell),cz=Math.floor(U[i*3+2]/cell);
  for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)for(let c=-r;c<=r;c++){const g=grid.get(`${cx+a},${cy+b},${cz+c}`); if(!g)continue; for(const j of g){const d=el(i,j); if(d<bd){bd=d;best=j;}}} }
  s[i]= best>=0? s[best]: 0.5; }
console.log('vértices de islas:',isl,'L',L.toFixed(3));
// posiciones de las articulaciones: media recortada de cada franja y suavizado a lo largo de la cadena
const byS=reached.slice().sort((a,b)=>s[a]-s[b]);
const band=(c,w)=>{const b=byS.filter(i=>Math.abs(s[i]-c)<w); if(b.length<8) return null; const m=[0,1,2].map(k=>{const a=b.map(i=>U[i*3+k]).sort((x,y)=>x-y); return a[a.length>>1];});
  const dd=b.map(i=>[Math.hypot(U[i*3]-m[0],U[i*3+1]-m[1],U[i*3+2]-m[2]),i]).sort((x,y)=>x[0]-y[0]).slice(0,Math.ceil(b.length*0.5)); return [0,1,2].map(k=>dd.reduce((q,[,i])=>q+U[i*3+k],0)/dd.length);};
const SB={head:0.03,neck2:0.075,neck:0.12,chest:0.175,spine2:0.235,spine:0.295,root:0.355}; const TN=12; for(let k=1;k<=TN;k++) SB['tail_'+k]=0.355+k*(0.64/TN);
const names=Object.keys(SB); const raw=names.map(n=>band(SB[n],0.012)); for(let i=0;i<raw.length;i++) if(!raw[i]) raw[i]=raw[Math.max(0,i-1)];
const sm=raw.map((p,i)=>{const a=raw[Math.max(0,i-1)],b=raw[Math.min(raw.length-1,i+1)]; return [0,1,2].map(k=>0.25*a[k]+0.5*p[k]+0.25*b[k]);});
const J={}; names.forEach((n,i)=>{J[n]=sm[i];});
J.head_end=[U[sn*3],U[sn*3+1],U[sn*3+2]]; J.hips=J.root.slice(); J.tail_end=band(0.995,0.01)||J['tail_'+TN].slice();
J.jaw=[J.head[0],J.head[1]-0.025,J.head[2]-0.02]; J.jaw_end=[0,J.head_end[1]-0.045,J.head_end[2]-0.03];
const PAR={spine:'root',spine2:'spine',chest:'spine2',neck:'chest',neck2:'neck',head:'neck2',head_end:'head',jaw:'head',jaw_end:'jaw',hips:'root',tail_1:'root',tail_end:'tail_'+TN};
for(let k=2;k<=TN;k++) PAR['tail_'+k]='tail_'+(k-1);
const order=[],seen=new Set(); const visit=(n)=>{if(seen.has(n))return; if(PAR[n])visit(PAR[n]); seen.add(n); order.push(n);}; ['root',...Object.keys(PAR)].forEach(visit);
const NB=order.length, bi=Object.fromEntries(order.map((n,i)=>[n,i]));
// cadena con s creciente para interpolar
const chain=['head','neck2','neck','chest','spine2','spine','root',...Array.from({length:TN},(_,k)=>'tail_'+(k+1))].map(n=>({n,s:SB[n]}));
const Wt=new Float32Array(NU*NB); const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
for(let i=0;i<NU;i++){ const v=s[i]; let a=-1;
  const hd=0.045; // la cabeza es rígida hasta aquí y luego se mezcla con el cuello
  if(v<=hd){ Wt[i*NB+bi.head]=1; }
  else { let k=0; while(k<chain.length-1&&chain[k+1].s<v) k++; if(k>=chain.length-1){Wt[i*NB+bi[chain[chain.length-1].n]]=1;} else { const c0=chain[k], c1=chain[k+1]; const lo=Math.max(c0.s,k===0?hd:c0.s); const t=ss(lo,c1.s,v); Wt[i*NB+bi[c0.n]]=1-t; Wt[i*NB+bi[c1.n]]=t; } }
  // mandíbula inferior
  const x=U[i*3],y=U[i*3+1],z=U[i*3+2];
  if(v<0.07 && z>0.1 && y<0.715 && y>0.64 && Math.abs(x)<0.12){ const jw=ss(0.715,0.695,y); for(let b=0;b<NB;b++) Wt[i*NB+b]*=(1-jw); Wt[i*NB+bi.jaw]+=jw; } }
// JOINTS_0 / WEIGHTS_0
const NV=P.length/3; const J0=new Uint16Array(NV*4), W0=new Float32Array(NV*4);
for(let v=0;v<NV;v++){ const row=Wt.subarray(wid[v]*NB,wid[v]*NB+NB); const idx=[]; for(let b=0;b<NB;b++) if(row[b]>1e-5) idx.push(b); idx.sort((x,y)=>row[y]-row[x]); let sm2=0; for(let k=0;k<4&&k<idx.length;k++){J0[v*4+k]=idx[k];W0[v*4+k]=row[idx[k]];sm2+=row[idx[k]];} if(sm2<=0){J0[v*4]=0;W0[v*4]=1;sm2=1;} for(let k=0;k<4;k++) W0[v*4+k]/=sm2; }
const buffer=doc.getRoot().listBuffers()[0];
prim.setAttribute('JOINTS_0',doc.createAccessor('JOINTS_0').setType('VEC4').setArray(J0).setBuffer(buffer));
prim.setAttribute('WEIGHTS_0',doc.createAccessor('WEIGHTS_0').setType('VEC4').setArray(W0).setBuffer(buffer));
const nodes={}; for(const n of order){const p=PAR[n],wp=J[n],pp=p?J[p]:[0,0,0]; nodes[n]=doc.createNode(n).setTranslation([wp[0]-pp[0],wp[1]-pp[1],wp[2]-pp[2]]);}
for(const n of order) if(PAR[n]) nodes[PAR[n]].addChild(nodes[n]);
const rootN=doc.getRoot(); rootN.listScenes()[0].addChild(nodes.root);
const skin=doc.createSkin('rig'); const ibm=new Float32Array(NB*16);
order.forEach((n,i)=>{skin.addJoint(nodes[n]); ibm.set([1,0,0,0,0,1,0,0,0,0,1,0,-J[n][0],-J[n][1],-J[n][2],1],i*16);});
skin.setInverseBindMatrices(doc.createAccessor('ibm').setType('MAT4').setArray(ibm).setBuffer(buffer)); skin.setSkeleton(nodes.root);
for(const nd of rootN.listNodes().filter(x=>x.getMesh())) nd.setSkin(skin);
await io.write(process.argv[3],doc);
fs.writeFileSync(process.argv[3]+'.joints.json',JSON.stringify(J));
console.log('huesos',NB,'->',process.argv[3]); console.log(JSON.stringify(Object.fromEntries(Object.entries(J).map(([k,v])=>[k,v.map(x=>+x.toFixed(3))]))));
