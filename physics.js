export const newCar=()=>({x:0,z:0,h:0,u:0,v:0,r:0,steer:0,gear:1,rpm:900,shift:0,nitro:1,ax:0,ay:0,slip:0});
const TOP=[60,100,145,195,250];
const clamp=(n,a)=>Math.max(-a,Math.min(a,n));
export function step(s,i,dt){
  const m=1300,a=1.25,b=1.35,L=a+b,Iz=1900,g=9.81,sp=Math.abs(s.u);
  s.steer+=(i.steer*.55/(1+sp/22)-s.steer)*Math.min(1,dt*7);
  const rev=s.gear<0;
  if(!rev&&i.brake&&s.u<.5&&!i.gas)s.gear=-1;
  else if(rev&&i.gas&&s.u>-.5)s.gear=1;
  const kmh=sp*3.6;
  if(s.gear>0){
    if(s.gear<5&&kmh>TOP[s.gear-1]*.92){s.gear++;s.shift=.18}
    else if(s.gear>1&&kmh<TOP[s.gear-2]*.7)s.gear--;
  }
  s.shift=Math.max(0,s.shift-dt);
  const boost=i.nitro&&i.gas&&s.nitro>0;
  s.nitro=Math.max(0,Math.min(1,s.nitro+dt*(boost?-.3:.05)));
  let Fx=-.42*s.u*sp-160*Math.tanh(s.u*3);
  const gas=s.gear<0?i.brake:i.gas,brk=s.gear<0?i.gas:i.brake;
  if(gas&&!s.shift){
    if(s.gear<0)Fx-=s.u>-9?3500:0;
    else Fx+=(9000-1100*(s.gear-1))*(kmh<TOP[4]?1:0)+(boost?4500:0);
  }
  if(brk)Fx-=13000*Math.tanh(s.u*4);
  if(i.hand)Fx-=1500*Math.tanh(s.u*2);
  const Nf=Math.max(0,m*(g*b-s.ax*.5)/L),Nr=Math.max(0,m*(g*a+s.ax*.5)/L);
  const dir=s.u<0?-1:1,den=Math.max(sp,3);
  const sf=Math.atan2(s.v+a*s.r,den)-s.steer*dir,sr=Math.atan2(s.v-b*s.r,den);
  const Ff=-clamp(sf*75000,1.25*Nf),Fr=-clamp(sr*(i.hand?45000:90000),(i.hand?.9:1.3)*Nr);
  const du=Fx/m+s.v*s.r;
  s.ay=(Ff+Fr)/m;s.ax=Fx/m;
  s.v+=(s.ay-s.u*s.r)*dt;
  s.r+=(a*Ff*Math.cos(s.steer)-b*Fr)/Iz*dt;
  const before=s.u;s.u+=du*dt;
  if(!gas&&before*s.u<0)s.u=0;
  const low=Math.max(0,1-sp/5);
  s.r+=(s.u*Math.tan(s.steer)/L-s.r)*low*Math.min(1,dt*12);
  s.v-=s.v*low*Math.min(1,dt*10);
  s.h+=s.r*dt;
  s.x+=(Math.sin(s.h)*s.u+Math.cos(s.h)*s.v)*dt;
  s.z+=(Math.cos(s.h)*s.u-Math.sin(s.h)*s.v)*dt;
  s.slip=sp>5?Math.abs(sr):0;
  const want=s.gear<0?900+sp*500:Math.max(gas?2500:900,8000*kmh/TOP[s.gear-1]);
  s.rpm+=(Math.min(8000,want)-s.rpm)*Math.min(1,dt*10);
}
