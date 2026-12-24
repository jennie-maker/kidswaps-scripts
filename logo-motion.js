/* logo-motion.js  v1  (Dec 23 2026)  KidSwaps header logo animation.
   Plays ONCE PER VISIT over .header-logo, then hands back to the normal logo. The hover and scroll flip in header.css is untouched.
   WHERE: one <script> line at the END of the page's "Inside <head> tag" box. No defer: it hides the still logo before the first paint.
   UNDO: delete that line. If anything here fails, the normal logo shows.
   TEST AGAIN: add ?logo=play to the address, or run sessionStorage.removeItem('ks_logo_played'). */
(function(){
'use strict';
var KEY='ks_logo_played',H=document.documentElement,force=/[?&]logo=play\b/.test(location.search);
try{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  if(!force&&sessionStorage.getItem(KEY))return;
}catch(e){return}

var css=document.createElement('style');
css.textContent='html.ks-logo-playing .header-logo{opacity:0!important}.header-logo-link.ks-logo-host{position:relative}.ks-logo-canvas{position:absolute;pointer-events:none;max-width:none;display:block}';
document.head.appendChild(css);H.classList.add('ks-logo-playing');

var canvas=null,host=null,over=false,net=setTimeout(done,6000); // the net: whatever happens, the logo comes back
function done(){if(over)return;over=true;clearTimeout(net);H.classList.remove('ks-logo-playing');if(canvas)canvas.remove();if(host)host.classList.remove('ks-logo-host')}

const G={
k:"M41.7 119.8C41 121.4 41 122.6 41.6 123.4C42.2 124.1 43.3 124.4 44.9 124C59.4 120.3 71.2 114.3 80.1 105.8C89.1 97.4 93.6 88.1 93.6 77.9C93.6 71.3 91 67.9 85.9 67.9C80 67.9 73 72.6 65.1 81.8C57.3 91 49.4 103.7 41.7 119.8M82 198C73 198 65.8 190.7 60.1 176.1L45.7 138C43.9 133.7 41.7 131.6 39.1 131.6C36.5 131.6 34.2 133.8 32.3 138.2C30.5 142.1 28.6 147.3 26.6 153.9C24.6 160.5 22.7 167.6 20.9 175.3L17 192.7C16.5 194.6 15.2 195.6 13.3 195.6L3 195.6C0.6 195.6 -0.4 194.5 0.1 192.2L38.6 27.2C39.3 24.2 39.3 22 38.6 20.7C37.9 19.4 36.3 18.6 33.8 18.5L25.9 17.7C23.3 17.3 22.2 16.2 22.5 14.3C22.9 12.7 24.1 11.7 26.2 11.4C33.7 10.1 39.8 8.7 44.4 7.2C48.9 5.6 52.4 3.7 54.9 1.6C56.3 0.6 57.5 0.1 58.6 0.1C60.8 0.1 61.7 1.4 61.2 4L36.7 108.2C36.5 109.4 36.8 110.2 37.5 110.3C38.2 110.5 38.8 110.1 39.4 109L48 93.5C60.7 71 74.9 59.8 90.7 59.8C96.6 59.8 101.4 61.4 104.9 64.5C108.4 67.7 110.1 72 110.1 77.4C110.1 86 106 94.6 97.6 103.2C89.3 111.8 78.4 118.8 64.9 124.3C60.7 125.9 59.4 128.7 61.2 132.7L76.5 171.6C78.2 176 80 179.1 81.7 181C83.5 182.8 85.7 183.8 88.3 183.8C92.3 183.8 95.4 181.3 97.5 176.3C99.6 171.3 101.5 162.5 103 150.1C103.4 147.8 104.4 146.6 106.2 146.6C108.1 146.6 109 148.4 108.8 151.9C108 166.6 105.2 178 100.5 186C95.9 194 89.7 198 82 198Z",
i:"M160.9 36.4C157.6 36.4 154.8 35.2 152.6 32.8C150.5 30.4 149.4 27.6 149.4 24.3C149.4 19.5 150.8 15.8 153.7 12.9C156.6 10.1 159.9 8.7 163.6 8.7C167.1 8.7 170 9.8 172.4 12C174.8 14.2 175.9 17.1 175.9 20.6C175.9 25.5 174.4 29.4 171.5 32.2C168.5 35 165 36.4 160.9 36.4M139.4 198.2C133.6 198.2 129.4 196.1 127 191.8C124.5 187.5 124.4 180.4 126.7 170.6L146.2 87.2C147.1 83.3 147.2 80.3 146.6 78.1C146 75.9 144.4 74.8 141.7 74.8C138.6 74.8 135.1 77.1 131.3 81.8C127.6 86.4 123.3 95.2 118.6 108.2C117.9 110.5 116.6 111.6 114.9 111.6C112.3 111.6 111.6 110.1 112.8 106.9C116.6 94.8 120.7 85.3 125 78.5C129.3 71.6 133.7 66.8 138 64C142.4 61.2 146.5 59.8 150.1 59.8C156.3 59.8 160.6 61.9 163 66.2C165.5 70.5 165.6 77.6 163.3 87.4L143.8 170.9C143 174.7 142.8 177.7 143.4 179.9C144.1 182.1 145.7 183.2 148.3 183.2C151.5 183.2 154.9 180.9 158.7 176.3C162.5 171.6 166.7 162.8 171.5 149.8C172.2 147.5 173.4 146.4 175.2 146.4C177.8 146.4 178.5 148 177.3 151.1C173.6 163.1 169.5 172.5 165 179.4C160.5 186.3 156.1 191.2 151.7 194C147.3 196.8 143.2 198.2 139.4 198.2Z",
d:"M204.4 184.5C208.6 184.5 213.2 182 218.3 176.9C223.4 171.8 228.4 165.2 233.4 157.2C238.4 149.1 243.1 140.4 247.3 131.1C251.5 121.8 254.8 112.9 257.4 104.3C259.9 95.7 261.2 88.4 261.2 82.4C261.2 71.7 257.4 66.4 249.9 66.4C245.3 66.4 240.5 68.4 235.4 72.6C230.3 76.7 225.5 82.3 220.8 89.3C216.2 96.3 211.9 104.2 208.2 113.1C204.4 121.9 201.4 131.2 199.1 140.7C196.8 150.3 195.7 159.6 195.7 168.8C195.7 174.9 196.5 179.1 198.2 181.3C199.8 183.4 201.9 184.5 204.4 184.5M198 198C191.6 198 186.6 195.2 183 189.8C179.5 184.4 177.8 176.4 177.8 165.9C177.8 155.9 179.2 145.8 182 135.7C184.8 125.6 188.7 116 193.6 106.9C198.5 97.8 204.1 89.7 210.3 82.7C216.5 75.7 223.1 70.1 230 66C237 61.9 243.8 59.8 250.7 59.8C255.4 59.8 259.5 61 263.1 63.5C265.5 65.1 267 64.5 267.5 61.9L275.9 27.2C276.8 24 276.9 21.8 276.1 20.6C275.3 19.4 273.7 18.6 271.2 18.5L263.3 17.7C260.7 17.5 259.5 16.4 259.9 14.3C260.2 12.7 261.5 11.7 263.6 11.4C269.9 10.3 275.5 9 280.4 7.6C285.3 6.1 289.3 4.1 292.3 1.6C293.7 0.6 295 0.1 296.2 0.1C298.3 0.1 299.1 1.4 298.6 4L261.2 165.9C258.6 177.3 260.3 183 266.5 183C270.5 183 274.1 180.2 277.4 174.8C280.6 169.4 283.9 160.9 287.3 149.5C287.8 147.6 288.9 146.6 290.7 146.6C291.9 146.6 292.7 147.2 293.1 148.2C293.4 149.3 293.4 150.5 293.1 151.9C289.7 168.4 285.1 180.2 279.2 187.3C273.4 194.4 266.5 198 258.6 198C251.7 198 246.9 195.1 244 189.3C241.1 183.5 240.8 175.6 243.1 165.6L245.9 153.5C246.3 152.3 246.1 151.6 245.3 151.4C244.5 151.2 243.8 151.6 243.3 152.7C234.9 169.2 226.9 180.9 219.4 187.7C211.8 194.5 204.7 198 198 198Z",
S:"M338.8 198C335.3 198 331.4 197.6 327.1 196.9C322.8 196.2 318.8 195.3 315 194.3C311.3 193.2 308.3 192.1 306.2 190.9C305 190.2 304.1 189.4 303.4 188.6C302.8 187.8 302.5 186.5 302.5 184.5L301.2 143.2C301.2 139.7 302.4 138 304.6 138C306.6 138 307.9 139.5 308.6 142.7L311 152.7C316.9 177.8 328.1 190.3 344.4 190.3C353.1 190.3 360.1 187.4 365.3 181.5C370.5 175.6 373.1 167.3 373.1 156.6C373.1 146.3 370.4 136.6 365 127.7C359.7 118.7 351.1 109.9 339.4 101.1C326.4 91.8 316.9 82.8 311 74.1C305 65.5 302 56.2 302 46.4C302 33.4 306.5 23 315.6 15.2C324.6 7.4 336.1 3.5 350.2 3.5C355.4 3.5 360.5 4.1 365.4 5.3C370.3 6.5 374.4 8.3 377.5 10.6C378.6 11.3 379.4 12.1 380 12.9C380.6 13.8 381 15 381 16.4L381.7 56.1C381.7 59.1 380.6 60.6 378.3 60.6C376.7 60.6 375.6 59.4 374.9 56.9L373.1 50.3C369.2 36.8 365.2 26.9 361.1 20.7C357 14.5 351 11.4 343.3 11.4C335.8 11.4 329.8 13.8 325.3 18.7C320.8 23.6 318.6 30.6 318.6 39.5C318.6 47.1 321 54.3 326 61.1C330.9 67.9 339.5 76.3 351.7 86.1C364.9 96.8 374.5 107.1 380.6 117C386.6 126.9 389.6 137.5 389.6 148.8C389.6 158.6 387.4 167.2 383.1 174.5C378.7 181.9 372.7 187.7 365 191.8C357.4 195.9 348.7 198 338.8 198Z",
w:"M432.8 198C430.5 198 428.9 196.2 428.1 192.7L396.2 79C395 74.8 393.8 72.1 392.7 70.8C391.5 69.6 389.7 68.7 387.3 68.2L383.3 67.4C381.1 66.9 379.9 65.8 379.9 64C379.9 62.3 381.1 61.4 383.6 61.4L426.2 61.4C428.7 61.4 429.9 62.3 429.9 64C429.9 65.9 428.8 67.1 426.5 67.4L422.3 67.9C418.1 68.5 415.4 69.5 414.4 71C413.3 72.5 413.3 75.1 414.4 79L435.2 155.6C435.7 157.3 436.5 158.2 437.7 158.2C438.8 158.2 439.6 157.3 440.2 155.6L458.1 87.4C458.4 86 458.6 84.6 458.7 83.2C458.8 81.8 458.6 80.3 458.1 78.7C456.8 74.5 455.7 71.9 454.5 70.7C453.4 69.6 451.6 68.7 449.1 68.2L445.2 67.4C442.9 66.9 441.8 65.8 441.8 64C441.8 62.3 443 61.4 445.4 61.4L488.1 61.4C490.5 61.4 491.8 62.3 491.8 64C491.8 65.9 490.6 67.1 488.3 67.4L484.1 67.9C479.9 68.5 477.4 69.5 476.5 71C475.6 72.5 475.5 75.1 476.2 79L493.1 155.1C493.4 156.8 494.2 157.7 495.3 157.7C496.4 157.7 497.3 156.8 497.8 155.1L517.8 83.7C519.2 79 519.6 75.5 519 73.1C518.4 70.7 515.9 69.2 511.5 68.5L506 67.4C503.7 66.9 502.6 65.8 502.6 64C502.6 62.3 503.8 61.4 506.2 61.4L539.1 61.4C541.6 61.4 542.8 62.3 542.8 64.3C542.8 66 541.8 67.3 539.7 67.9L537.3 68.7C534.7 69.6 532.4 71.2 530.4 73.5C528.5 75.8 526.8 79.7 525.2 85.3L495.2 192.7C494.3 196.2 492.6 198 490.2 198C488.1 198 486.6 196.2 485.7 192.7L465.2 108.5C464.7 106.6 463.8 105.5 462.7 105.5C461.5 105.4 460.7 106.4 460.2 108.5L437.5 192.7C436.7 196.2 435.1 198 432.8 198Z",
a:"M567.6 185.9C572.1 185.9 576.3 184.2 580.2 181C584 177.7 587.2 173.4 589.7 168C592.1 162.5 593.3 156.4 593.3 149.5L593.3 130.3C593.3 127 591.5 126 587.8 127.4C577.1 131.3 568.8 136.6 562.9 143.4C557.1 150.1 554.1 158.2 554.1 167.7C554.1 179.8 558.6 185.9 567.6 185.9M560.4 198C553.1 198 547 195.6 542.3 191C537.6 186.3 535.2 180.2 535.2 172.4C535.2 164.9 537.6 157.7 542.3 151C547 144.2 553.5 138.1 561.8 132.7C570 127.3 579.4 122.9 589.9 119.5C592.2 118.8 593.3 117.3 593.3 115.1L593.3 91.1C593.3 82.7 592 76.7 589.4 73.1C586.8 69.5 583.2 67.7 578.6 67.7C574.2 67.7 570.2 69.7 566.6 73.6C563 77.6 560.4 84.2 558.9 93.5C558 99.1 556.1 103.2 553.2 105.7C550.3 108.3 547.4 109.5 544.4 109.5C539.5 109.5 537 107.1 537 102.2C537 97.1 538.5 92 541.4 87C544.3 82 548.1 77.5 552.8 73.3C557.6 69.2 562.7 65.9 568.3 63.5C574 61 579.6 59.8 585.2 59.8C602.6 59.8 611.2 69.9 611.2 90.1L611.2 170.6C611.2 178 613.1 181.6 616.8 181.6C619 181.6 621.2 180.1 623.1 177C625 174 626 168.8 626 161.4C626 158.6 627.1 157.2 629.4 157.2C631.5 157.2 632.6 158.7 632.6 161.6C632.6 174.5 630.3 183.7 625.8 189.4C621.4 195.1 616.3 198 610.7 198C606.5 198 603.2 196.3 600.7 192.8C598.3 189.4 596.6 185.3 595.7 180.6C595.5 178.8 594.8 177.9 593.5 177.8C592.2 177.7 590.9 178.6 589.7 180.3C585.4 186.1 581.1 190.5 576.8 193.5C572.4 196.5 566.9 198 560.4 198Z",
p:"M681.8 191.4C691.6 191.4 699.5 185.6 705.6 174C711.6 162.4 714.7 146.8 714.7 127.2C714.7 109.1 712 95.3 706.8 85.8C701.5 76.4 694 71.6 684.4 71.6C678.4 71.6 673.3 74.1 668.9 79C664.5 83.9 662.3 90.8 662.3 99.5L662.3 165.9C662.3 173.8 664.1 180 667.7 184.5C671.3 189.1 676 191.4 681.8 191.4M632.3 249.5C629.7 249.5 628.3 248.6 628.3 246.6C628.3 244.7 629.5 243.7 631.8 243.5L635.4 243C639.1 242.4 641.5 241.4 642.7 239.8C643.8 238.2 644.4 235.6 644.4 231.9L644.4 89.5C644.4 86.4 643.9 84.2 642.9 83.1C642 81.9 640.3 81.2 637.8 80.8L632.3 80.1C630 79.9 628.9 78.9 628.9 77.2C628.9 75.8 630.3 74.8 633.1 74.3C638.5 73.4 642.7 72 645.6 70.1C648.5 68.1 651.5 65.8 654.7 62.9C656.2 61.4 657.6 60.6 658.6 60.6C660.2 60.6 661 61.6 661 63.7L661 71.9C661 73.1 661.5 74 662.6 74.4C663.6 74.8 664.8 74.4 666.2 72.9L669.1 70.1C672.6 66.5 676.2 64 679.9 62.3C683.6 60.6 687.8 59.8 692.6 59.8C700.6 59.8 707.8 62.5 714 67.8C720.2 73.2 725.1 80.6 728.7 90.1C732.3 99.5 734.1 110.7 734.1 123.5C734.1 138 731.9 150.9 727.3 162.2C722.7 173.4 716.5 182.2 708.5 188.5C700.5 194.8 691.3 198 681 198C675.7 198 671.1 197 667 195.1C663.9 193.7 662.3 194.6 662.3 198L662.3 231.9C662.3 235.6 662.9 238.1 664 239.4C665.1 240.7 667.6 241.6 671.2 242.2L681 243.5C682.9 243.8 683.9 244.8 683.9 246.4C683.9 248.5 682.6 249.5 679.9 249.5Z",
s:"M767.8 198C763.8 198 759.5 197.5 754.9 196.5C750.4 195.6 746.7 194.4 743.9 193C742.3 192.1 741.5 190.6 741.5 188.5L740.7 159C740.7 156 741.9 154.5 744.1 154.5C746.1 154.5 747.4 155.9 748.1 158.8C751.1 171.2 754.7 179.7 759 184.3C763.3 188.8 768.5 191.1 774.7 191.1C779.8 191.1 784 189.1 787.3 185.2C790.6 181.3 792.3 175.8 792.3 168.8C792.3 161.7 790.4 155.5 786.5 150.1C782.7 144.6 776.2 138.7 767 132.2C757.9 126 751.2 119.8 747 113.6C742.8 107.4 740.7 100.6 740.7 93.2C740.7 83.2 744.2 75.1 751.2 69C758.3 62.9 767.6 59.8 779.1 59.8C782.7 59.8 786.1 60.2 789.4 61C792.7 61.8 795.7 63 798.4 64.8C799.9 65.8 800.7 67.3 800.7 69L801.3 98C801.3 100.6 800.2 101.9 798.1 101.9C796.9 101.9 796 101.5 795.5 100.7C794.9 99.9 794.5 98.9 794.1 97.7C790.6 86.3 787.1 78.3 783.6 73.9C780.1 69.4 775.8 67.2 770.7 67.2C766.2 67.2 762.4 68.7 759.4 71.9C756.4 75.1 754.9 79 754.9 83.7C754.9 89.9 756.8 95.2 760.5 99.8C764.1 104.4 770.8 110 780.5 116.6C789.2 123 795.9 129.8 800.3 137C804.8 144.3 807 152.3 807 160.9C807 172.1 803.4 181.1 796.3 187.8C789.1 194.6 779.6 198 767.8 198Z"};
// Three ideas. ideas[name].draw(ctx, t) draws one frame at t seconds; every one ends on the finished logo and stays there.
const BASE=197,PI=Math.PI;
const cl=x=>x<0?0:x>1?1:x,seg=(t,a,d)=>cl((t-a)/d),mix=(a,b,k)=>a+(b-a)*k;
const ss=x=>x*x*(3-2*x),bell=x=>Math.sin(PI*x),out=(x,p=3)=>1-(1-x)**p;
const settle=(x,o)=>{const s=1+o*10;return x<=0?0:x>=1?1:1+(s+1)*(x-1)**3+s*(x-1)**2}; // a little past, then home
const P={};for(const c in G)P[c]=new Path2D(G[c]);
const cut=G.i.indexOf('M',1);P.dot=new Path2D(G.i.slice(0,cut));P.stem=new Path2D(G.i.slice(cut));
const MID={k:55,i:145,stem:145,d:238,S:345.5,w:461.5,a:584,p:681,s:774},DC=[162.6,22.5],R=13.8;
// place a letter: moved by x,y, stretched from its foot, spun about its middle, leaning like a pushed domino
function put(c,ch,{x=0,y=0,sx=1,sy=1,rot=0,lean=0}={}){
  if(sx<.004||sy<.004)return;const m=MID[ch];c.save();c.translate(m+x,BASE+y);
  if(rot){const q=(ch==='S'?97:ch==='p'?42:68)*sy;c.translate(0,-q);c.rotate(rot);c.translate(0,q)}
  c.transform(1,0,-lean,1,0,0);c.scale(sx,sy);c.translate(-m,-BASE);c.fill(P[ch]);c.restore()}
function dot(c,x,y,sx=1,sy=1,g=1){c.save();c.translate(x,y);c.scale(sx*g,sy*g);c.translate(-DC[0],-DC[1]);c.fill(P.dot);c.restore()}
// "Swaps" as one flat word turning on its middle: solid ink, a slim edge so it never vanishes, and both sides read "Swaps"
function flat(d){const n=d.match(/[MLCZ]|-?[\d.]+/g),O=[];let i=0,c,x,y,Q;
  while(i<n.length){if(/[A-Z]/.test(n[i]))c=n[i++];if(c==='Z')continue;
    if(c==='M'){Q=[[x=+n[i++],y=+n[i++]]];O.push(Q);continue}
    if(c==='L'){Q.push([x=+n[i++],y=+n[i++]]);continue}
    const [a,b,e,f,g,h]=n.slice(i,i+=6).map(Number);
    for(let k=1;k<=8;k++){const t=k/8,u=1-t;Q.push([u*u*u*x+3*u*u*t*a+3*u*t*t*e+t*t*t*g,u*u*u*y+3*u*u*t*b+3*u*t*t*f+t*t*t*h])}x=g;y=h}return O}
const WORD=[...'Swaps'].map(h=>flat(G[h])),AX=554,AY=128;
function spinWord(c,a,g,ox){
  if(g<.004)return;const q=a-Math.round(a/PI)*PI,C=Math.cos(q),S=Math.sin(q),D=5*g*cl(Math.abs(S)*4),F=1250;
  const pr=(p,z)=>{const u=(p[0]-AX)*g,Z=-u*S+z*C,k=F/(F-Z);return[ox+AX+(u*C+z*S)*k,AY+(p[1]-AY)*g*k]};
  if(D>.3){const e=new Path2D();for(const O of WORD)for(const Q of O)for(let i=0,j=Q.length-1;i<Q.length;j=i++){
      const v=[pr(Q[j],D/2),pr(Q[i],D/2),pr(Q[i],-D/2),pr(Q[j],-D/2)];let A=0;v.forEach((m,k)=>{const w=v[(k+1)%4];A+=m[0]*w[1]-w[0]*m[1]});if(A<0)v.reverse();
      v.forEach((m,k)=>k?e.lineTo(...m):e.moveTo(...m));e.closePath()}c.fill(e)}
  for(const O of WORD){c.beginPath();for(const Q of O){Q.forEach((p,i)=>{const m=pr(p,D/2);i?c.lineTo(...m):c.moveTo(...m)});c.closePath()}c.fill()}}

// The whole story, in seconds: "Swaps" turns once as it grows in, a small "kid" appears, then grows up and nudges it along
const SPIN=.7,HELLO=.58,GROW=1,FLIGHT=.57,END=2;
const place=kw=>{const x0=(808-(kw+508))/2;return[x0,x0+kw+2-301]}; // keeps the pair centred
function drawLogo(c,t,{ink,lift=105}){
  t=Math.min(t,END);c.fillStyle=ink;const small=.24*settle(seg(t,HELLO,.24),.08),up=t>GROW;
  const g=up?mix(.24,1,settle(seg(t,GROW,.36),.06)):small,bend=bell(seg(t,GROW-.17,.2))*.16;
  const kw=299*g,[x0,sw]=place(299*(up?mix(.24,1,out(seg(t,GROW,.26))):small));
  if(g>.004){c.save();c.translate(x0-kw*bend*.5,BASE);c.scale(g*(1+bend*.5),g*(1-bend));c.translate(0,-BASE);for(const l of ['k','stem','d'])put(c,l);if(!up)dot(c,...DC);c.restore()}
  // the dot: left behind in the air, then drops into place
  if(up){const u=seg(t,GROW,FLIGHT),l=bell(seg(t,GROW+FLIGHT,.17)),z=seg(t,GROW+FLIGHT+.13,.2),e=Math.abs(1-2*u)*(u<1);
    dot(c,mix(place(299*.24)[0]+DC[0]*.24,DC[0],out(u,2)),mix(BASE-(BASE-DC[1])*.24,DC[1],out(cl(u*3.2),2))-lift*4*u*(1-u)+10*l-9*4*z*(1-z),1-.1*e+.3*l,1+.14*e-.33*l,mix(.24,1,out(u,4)))}
  // "Swaps": one turn on the way in, then a push and a small wiggle, letter by letter
  if(t<SPIN){const u=t/SPIN;return spinWord(c,-PI*(1-ss(cl(u*1.04))),out(cl(u*1.05),2.2),sw)}
  const v=Math.max(0,t-GROW-.02),kick=22*Math.exp(-v*6)*Math.sin(Math.min(PI,v*9));
  [...'Swaps'].forEach((h,n)=>{const w=Math.max(0,v-n*.032);put(c,h,{x:sw+kick,lean:.33*Math.exp(-w*5.6)*Math.sin(w*15)*(1-n*.08)*(1-seg(t,END-.35,.3))})});
}

// find where the ink sits inside the picture, and its colour, so the drawing lands exactly on it
function measure(img,then){
  var ratio=img.naturalWidth/img.naturalHeight,sent=false;
  function go(b){if(!sent){sent=true;then(b)}}
  function guess(){Math.abs(ratio-808/249.6)<.12?go({x:0,y:0,w:1,ink:'#1e1a19'}):go(null)}
  var p=new Image();p.crossOrigin='anonymous';p.onerror=guess;setTimeout(guess,1500);
  p.onload=function(){try{
    var w=Math.min(1200,p.naturalWidth),h=Math.round(w/ratio),k=document.createElement('canvas');k.width=w;k.height=h;
    var x=k.getContext('2d',{willReadFrequently:true});x.drawImage(p,0,0,w,h);var d=x.getImageData(0,0,w,h).data,l=w,r=-1,t=h,b=-1,s=[0,0,0],n=0;
    for(var j=0;j<h;j++)for(var i=0;i<w;i++){var o=(j*w+i)*4;if(d[o+3]>127){if(i<l)l=i;if(i>r)r=i;if(j<t)t=j;if(j>b)b=j;if(d[o+3]>250){s[0]+=d[o];s[1]+=d[o+1];s[2]+=d[o+2];n++}}}
    var bw=r-l+1,bh=b-t+1;
    if(r<0||!n||Math.abs(bw/bh-807/249.5)>.12)return go(null); // not this wordmark: leave the logo alone
    go({x:l/w,y:t/h,w:bw/w,ink:'rgb('+s.map(function(v){return Math.round(v/n)}).join()+')'})
  }catch(e){guess()}};
  p.src=img.currentSrc||img.src}

function play(img,box){
  if(over)return;host=img.closest('.header-logo-link')||img.parentElement;host.classList.add('ks-logo-host');
  canvas=document.createElement('canvas');canvas.className='ks-logo-canvas';canvas.setAttribute('aria-hidden','true');host.appendChild(canvas);
  var c=canvas.getContext('2d'),L=40,T=125,R=115,B=45,t=0,last=0,was='';
  try{sessionStorage.setItem(KEY,'1')}catch(e){}
  console.log('[ks-logo] build v1');
  function frame(now){
    if(over)return;
    try{
      var cs=getComputedStyle(img),W=parseFloat(cs.width)||img.offsetWidth,Hh=parseFloat(cs.height)||img.offsetHeight,cw=Math.min(W,Hh*img.naturalWidth/img.naturalHeight),ch=cw*img.naturalHeight/img.naturalWidth; // the header shrinks on scroll, so look every frame
      if(!cw)return done();
      var z=cw*box.w/807,hr=host.getBoundingClientRect(),ir=img.getBoundingClientRect(),x=(ir.left+ir.right)/2-hr.left-cw/2+cw*box.x,y=(ir.top+ir.bottom)/2-hr.top-ch/2+ch*box.y,d=Math.min(3,devicePixelRatio||1);
      var ax=hr.left+x-(L-.5)*z,ay=hr.top+y-T*z,sx=Math.round(ax*d)/d-ax,sy=Math.round(ay*d)/d-ay; // sit on whole pixels, and make up the difference inside the drawing
      var key=[z,x,y,d,sx.toFixed(3),sy.toFixed(3)].join();if(key!==was){was=key;canvas.style.left=x-(L-.5)*z+sx+'px';canvas.style.top=y-T*z+sy+'px';canvas.width=Math.ceil((808+L+R)*z*d);canvas.height=Math.ceil((250+T+B)*z*d);canvas.style.width=canvas.width/d+'px';canvas.style.height=canvas.height/d+'px'}
      if(last)t+=Math.min(.034,(now-last)/1000);last=now; // a slow moment pauses the motion instead of skipping it
      var room=(hr.top+y)/z; // on a phone the dot hops only as high as the screen allows
      c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);c.setTransform(z*d,0,0,z*d,((L-1)*z-sx)*d,(T*z-sy)*d);
      drawLogo(c,t,{ink:box.ink,lift:Math.max(30,Math.min(105,room+2))});
      if(t>=END)return done();requestAnimationFrame(frame)
    }catch(e){done()}}
  requestAnimationFrame(frame)}

function start(){
  var img=document.querySelector('.header-logo');if(img&&img.tagName!=='IMG')img=img.querySelector('img');if(!img)return done();
  function ready(){if(!img.naturalWidth)return done();measure(img,function(b){b?play(img,b):done()})}
  if(img.complete)ready();else{img.addEventListener('load',ready,{once:true});img.addEventListener('error',done,{once:true})}}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();
})();
