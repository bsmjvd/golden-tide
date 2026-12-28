// Original action time for this independent cut, in seconds. Derivatives are continuous.
const knots = [[0,0],[142,142/60],[288,4.73],[324,5.28],[351,5.62],[385,6.01],[422,6.54],[470,7.30],[511,7.89],[550,8.35],[597,8.805],[611,8.913],[622,8.948],[645,8.980],[674,9.020],[688,9.089],[729,9.60],[792,10.72],[850,11.90],[869,12.24],[879,12.34],[977,13.0375],[984,13.084],[1013,13.47],[1056,14.50],[1082,14.77],[1140,15.33],[1270,16.34],[1499,18.755]];
const slope = i => (knots[i+1][1]-knots[i][1])/(knots[i+1][0]-knots[i][0]);
const rate = i => i===0?slope(0):i===knots.length-1?slope(i-1):2/(1/slope(i)+1/slope(i-1));
export function actionTime(f){
 let i=0; while(i<knots.length-2 && knots[i+1][0]<f) ++i;
 const [a,x]=knots[i], [b,y]=knots[i+1], k=(f-a)/(b-a);
 return x+(y-x)*k*k*(3-2*k)+(b-a)*k*(k-1)*((k-1)*rate(i)+k*rate(i+1));
}
export const times=Array.from({length:1500},(_,i)=>actionTime(i));
