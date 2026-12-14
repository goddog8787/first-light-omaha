// Keep the full character mesh and the selected materials. On touch displays
// react to sustained missed frames before the rate drops below 30 fps.
export function pacing(compact=false){
  let preset,level,last,total,frames,cool,good,bad,fps,late;
  function reset(q){
    preset=q;level=0;last=null;total=frames=good=bad=fps=late=0;cool=1;
  }
  reset('auto');
  function sample(now){
    const gap=now-last,first=last===null;last=now;
    if(first||!(gap>0)||gap>450){
      total=frames=late=bad=good=0;return false;
    }
    total+=gap;frames++;
    if(gap>24)late++;
    if(total<600)return false;
    fps=Math.round(frames*1000/total);
    const uneven=late*5>=frames;
    frames=total=late=0;
    if(cool){cool--;return false;}
    const rich=preset==='high'||preset==='ultra';
    const down=rich&&!compact?29:48;
    const struggling=fps<down||(compact&&uneven);
    bad=struggling?bad+1:0;
    good=!struggling&&fps>=(rich&&!compact?48:57)?good+1:0;
    const cap=preset==='ultra'?2:preset==='high'?(compact?2:1):3;
    const next=Math.max(0,Math.min(cap,level+(bad>=2?1:good>=6?-1:0)));
    if(next===level)return false;
    level=next;bad=good=0;cool=2;return true;
  }
  return {reset,sample,get fps(){return fps;},get level(){return level;},get scale(){return [1,.89,.78,.68][level];}};
}
