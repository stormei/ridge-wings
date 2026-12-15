// Offline audition of the user-supplied voice; original WAV remains unchanged.
import fs from 'node:fs';
const strong=process.argv.includes('--strong');
const clip=process.argv.find(arg=>arg.startsWith('--clip='))?.slice(7)||'guide-hold-left';
if(!/^[a-z0-9-]+$/.test(clip))throw Error('Invalid clip name');
const input=fs.readFileSync(new URL(`../public/audio/${clip}.wav`,import.meta.url));
let rate,pcm;
for(let p=12;p+8<=input.length;){
 const id=input.toString('ascii',p,p+4),n=input.readUInt32LE(p+4);
 if(id==='fmt '){if(input.readUInt16LE(p+8)!==1||input.readUInt16LE(p+10)!==1||input.readUInt16LE(p+22)!==16)throw Error('Expected mono PCM16');rate=input.readUInt32LE(p+12);}
 if(id==='data')pcm=input.subarray(p+8,p+8+n);
 p+=8+n+(n%2);
}
if(!rate||!pcm)throw Error('Invalid WAV');
function filter(samples,f,type){
 const w=2*Math.PI*f/rate,c=Math.cos(w),a=Math.sin(w)/(2*.707),a0=1+a;
 const b0=(type==='high'?(1+c):(1-c))/2/a0,b1=(type==='high'?-(1+c):(1-c))/a0,b2=b0,a1=-2*c/a0,a2=(1-a)/a0;
 let x1=0,x2=0,y1=0,y2=0;
 return samples.map(x=>{const y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y;});
}
let voice=Array.from({length:pcm.length/2},(_,i)=>pcm.readInt16LE(i*2)/32768);
voice=filter(filter(voice,350,'high'),2900,'low');
if(strong){
 voice=filter(filter(voice,480,'high'),2500,'low');
 // Emphasise the small radio speaker's speech-presence region.
 const presence=filter(filter(voice,900,'high'),1900,'low');
 voice=voice.map((x,i)=>x+presence[i]*.85);
}
let env=0;
voice=voice.map(x=>{env+=(Math.abs(x)>env?.02:.0006)*(Math.abs(x)-env);const threshold=strong?.055:.09;const gain=env>threshold?Math.pow(threshold/env,strong?.82:.65):1;return Math.tanh(x*gain*(strong?8:3.5))*(strong?.65:.72);});
if(strong)voice=filter(voice,2700,'low');
const lead=Math.round(rate*.12),tail=Math.round(rate*.16),out=new Float64Array(lead+voice.length+tail);
out.set(voice,lead);
let seed=19;
const noiseBed=new Float64Array(out.length);
for(let i=0;i<out.length;i++){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=seed/2147483648-1;
 const active=i>=lead&&i<lead+voice.length;
 const start=Math.exp(-i/(rate*.012)),end=i>=lead+voice.length?Math.exp(-(i-lead-voice.length)/(rate*.018)):0;
 noiseBed[i]=noise*((active?(strong?.009:.0015):0)+(strong?.14:.045)*(start+end));
}
const shapedNoise=strong?filter(filter(noiseBed,600,'high'),3400,'low'):noiseBed;
for(let i=0;i<out.length;i++)out[i]+=shapedNoise[i];
const data=Buffer.alloc(out.length*2);
out.forEach((x,i)=>data.writeInt16LE(Math.round(Math.max(-1,Math.min(1,x))*32767),i*2));
const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(36+data.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(data.length,40);
const name=`${clip}-radio-${strong?'strong':'preview'}.wav`;
fs.writeFileSync(new URL(`../public/audio/${name}`,import.meta.url),Buffer.concat([h,data]));
const peak=out.reduce((max,x)=>Math.max(max,Math.abs(x)),0);
console.log(`${name}: ${out.length/rate}s, peak ${peak.toFixed(3)}`);
