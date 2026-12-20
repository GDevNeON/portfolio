import {CatmullRomCurve3,Vector3} from 'three'

const curve=points=>new CatmullRomCurve3(points.map(p=>new Vector3(...p)))
export const track=curve([[9,8,23],[4.2,3.75,15],[1,1.64,6],[0,1.95,0],[-1,2.5,-6],[-4,5,-16],[-4,9,-25],[-6,12,-35],[-15,16,-41],[-32,20,-39]])
export const target=curve([[-13,8,-9],[-6,5,-7],[0,2.1,-11],[-2,3.3,-14],[-8,5,-16],[-14,7,-16],[-17,10,-18],[-18,12,-16],[-20,11,-16],[-17,8,-14]])
