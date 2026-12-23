import { COLORES_PIXEL } from './dibujos-pixel';
import { CABECERA_DEL_AGUA, SD_MIN, SD_RANGE } from './sombreador-del-agua';
import { rgb } from './terreno-pixel';

// EL AGUA DEL MAPA EN PÍXEL (WebGL): el mismo patrón que el agua del pergamino (la distancia a la costa
// para la espuma y las olas, y dos texturas Voronoi para los brillos), pero calculado una sola vez por
// píxel del mapa, con pocos colores planos (los de dibujos-pixel.ts) y el tiempo a saltitos.

const color = (c: string) => `vec3(${rgb(c).map(v => (v / 255).toFixed(4)).join(',')})`;

export const SOMBREADOR_PIXEL = `${CABECERA_DEL_AGUA}
void main(){
 vec2 dev=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
 vec2 fino=(dev-uView.xy)/uView.z;
 if(fino.x<0.||fino.y<0.||fino.x>=uL.x||fino.y>=uL.y){gl_FragColor=vec4(0.);return;}
 vec2 lp=floor(fino)+.5;                        // el centro del píxel del mapa: todo él tendrá un color
 vec2 w=(lp-uO.xy)/uO.z;
 vec2 kd=hexKind(w,.19,1./uPxU);
 if(kd.y<.5){gl_FragColor=vec4(0.);return;}     // fuera de los hexágonos del mapa
 vec3 col=texture2D(uBase,lp/uL).rgb;
 float sd=texture2D(uSD,lp/uSDsz).r*${SD_RANGE.toFixed(1)}+(${SD_MIN.toFixed(1)}); // >0 mar, <0 tierra
 if(sd>0.){
  float t=floor(uT*8.)/8.;                      // 8 dibujos por segundo
  float deep=step(.5,kd.x);
  col=mix(${color(COLORES_PIXEL.costa)},${color(COLORES_PIXEL.altaMar)},deep);
  // brillos: dos Voronoi que se deslizan
  vec2 q=w/.028;
  float a=texture2D(uA,(q+vec2(t*4.,t*2.5))/128.).r;
  float b=texture2D(uB,(vec2(q.y,-q.x)+vec2(-t*3.,t*3.5))/128.).r;
  if(a*b>mix(.46,.56,deep))col=mix(${color(COLORES_PIXEL.brillo)},${color(COLORES_PIXEL.brilloAltaMar)},deep);
  float wob=(vn(w*3.5+vec2(t*.25,-t*.2))-.5)*.08;
  // líneas de ola que avanzan hacia la costa
  float dl=sd+wob*1.4;
  float dd=abs(fract(dl*1.5+t*.28+.5)-.5)/1.5;
  if(dd<.034&&dl>.16&&dl<.85&&vn(w*1.7-t*.12)>.45)col=${color(COLORES_PIXEL.ola)};
  // espuma de la orilla: crece al llegar la ola y se recoge despacio
  float wave=fract(t*.28);
  float sw=smoothstep(0.,.14,wave)*(1.-smoothstep(.14,.85,wave));
  if(sd+wob<.08+.08*sw)col=${color(COLORES_PIXEL.espuma)};
 }
 vec4 dc=texture2D(uDecor,fino/uL);             // los dibujos (pueden tener más detalle que el suelo)
 gl_FragColor=vec4(mix(col,dc.rgb,dc.a),1.);
}`;
