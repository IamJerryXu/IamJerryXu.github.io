/* The plates include the rigid hardware. Keep the cloth and cast shadow
   separate so a net impact can deform locally between the actual posts. */
(function(root){
  'use strict';
  const n=x=>Number(x.toFixed(3));
  function court(project,first,{netY,netHeight,netHalfWidth}){
    const pt=(x,y)=>{const p=project(x,y);return n(p.x)+' '+n(p.y)};
    const rect=(a,b,c,d)=>`M${pt(a,b)}L${pt(c,b)} ${pt(c,d)} ${pt(a,d)}Z`;
    const deck=rect(-.76,0,.76,2.74);
    const plate=first?'court-assets/eye.webp':'court-assets/overview.webp';
    const room=`<image href="${plate}" x="-88" width="576" height="440" preserveAspectRatio="none"/>`;
    const mid=project(0,netY),half=n(project(netHalfWidth,netY).x-200);
    const h=n(mid.y-project(0,netY,netHeight).y);
    // The tops project slightly wider than the feet of the uprights.
    const span=n(half*(first?1.01739:1.01827));
    const net=`<g transform="translate(200 ${mid.y})">
      <path id="net-cloth" fill="#051324" opacity=".36"/>
      <path id="net-threads" fill="url(#mesh)"/>
      <path id="net-bottom" fill="none" stroke="#0c1726" stroke-width=".9"/>
      <path id="net-seam" fill="none" stroke="#0b1a24" stroke-width="2.4" transform="translate(0 1.5)"/>
      <path id="net-tape" fill="none" stroke="#f3f6ef" stroke-width="2.2" transform="translate(0 1.1)"/>
    </g>`;
    const shade=`<path d="${rect(-.76,netY,.76,netY+.16)}" fill="url(#netShade)"/>`;
    function deflect(x=0,amount=0){
      const c=Math.max(-half+1,Math.min(half-1,n(project(x,netY).x-200)));
      const curve=(r,y,d,s=1)=>{
        const w=Math.min(10,(r-Math.abs(c))*.45);
        return `${s===1?'M':'L'}${-s*r} ${y}C${c-(c+s*r)*.4} ${y} ${c-s*w} ${y+d} ${c} ${y+d}S${c+(s*r-c)*.4} ${y} ${s*r} ${y}`;
      };
      const top=curve(span,-h,amount),bottom=curve(half,0,amount*.35);
      return {top,bottom,cloth:top+curve(half,0,amount*.35,-1)+'Z'};
    }
    return {room,deck,net,shade,deflect};
  }
  root.TableTennisCourt=court;
})(typeof module==='object'?module.exports:window);
