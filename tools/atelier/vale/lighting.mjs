// Source-camera lighting in linear space. Keep the original geometry and Pigment attributes.
const profiles={
  //       EV,   sun,  sky, fog,  air gain, glow, local lights, sky cap, WebGL EV offset
  A01:[   -.055, 11.1, .57, .31,   1.07,    .171, .86,  12.5,  -.4],
  A02:[  -.32,  7.8, .286,.15,    .73,    .055, .55,   3.4,  -.33],
  A03:[  -.65,  7.65,.355,.65,    .58,    .053, .48,   6.2,  -.25],
  A04:[  -.62,  7.1, .47, .14,    .86,    .038, 1,     3.3,  -.17],
  A05:[  -.57,  6.95,.48, .49,    .71,    .037, .57,   3.4,  -.24],
  A06:[  -.58,  6.18,.46, .36,    .73,    .044, .55,   3.4,  -.19],
  A07:[  -.8,   6.4, .42, .51,    .81,    .032, 1,     3.1,  -.19],
  A08:[  -.67,  5.94,.43, .44,    .81,    .054, .53,   3.2,  -.21],
  A09:[  -.59,  6.36,.42, .53,    .66,    .04,  .51,   3.4,  -.26]
}
// Centre roughness, metallic fraction, variation, specular IOR level.
// Roughness modulates with surface grain. Treat dielectric materials separately from metals.
const finishes={
  Rock:[.83,0,.12,.31],Land:[.91,0,.075,.24],Ridge:[.82,0,.13,.33],
  Masonry:[.86,0,.095,.29],Limestone:[.84,0,.11,.31],Plaster:[.89,0,.081,.25],
  Timber:[.72,0,.16,.33],Bark:[.91,0,.08,.24],Cloth:[.9,0,.072,.2],
  Leaves:[.68,0,.17,.36],Grass:[.81,0,.12,.28],Petal:[.76,0,.14,.29],
  Fin:[.63,0,.16,.34],Shell:[.59,0,.19,.36],Copper:[.47,.88,.21,.47],
  Azure:[.48,0,.15,.39],Glacier:[.39,0,.2,.45],Crystal:[.26,0,.18,.5],
  Foam:[.83,0,.13,.24],Glow:[.56,0,.13,.32],Cloud:[.98,0,.018,.08],
  Glass:[.19,0,.09,.49],River:[.14,0,.071,.5]
}
export function lighting(doc){
  const x=doc.extras
  if(x.finish)throw Error('Lighting already applied')
  const [exposure,energy,skylight,haze,gain,bloom,local,cap,webEV]=profiles[x.id]
  const sky=c=>c.map(n=>n*Math.min(1,cap/Math.max(...c)))
  Object.assign(x,{exposure,energy,skylight,haze,bloom,webEV,finish:'mineral-1',
    air:x.air.map(c=>c*gain),horizon:sky(x.horizon),cloud:sky(x.cloud??[2.9,2.81,3.12])})
  for(const light of x.lights??[])light[3]*=local
  for(const mat of doc.materials){
    const [roughnessFactor,metallicFactor,variation,specular]=finishes[mat.name]
    Object.assign(mat.pbrMetallicRoughness,{roughnessFactor,metallicFactor})
    mat.extras={variation,specular}
  }
}
