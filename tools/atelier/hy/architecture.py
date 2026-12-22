"""Independent circular palace and a masonry viaduct with traversable open barrels."""
from math import cos,sin,tau,pi,exp,sqrt
import numpy as np
import bpy,bmesh
from mathutils import Vector as V
from solids import emit,rand,pick,spindle,Carving,tint,blend,up,groups,column
from workshop import survey

def signal(data,key,u):
    pts=data[key]
    weights=np.exp(-np.square((pts[:,0]-u)/12))
    return float(np.sum(pts[:,2]*weights)/max(.001,weights.sum()))

def citadel(data,collection):
    b=Carving('14')
    # One gently inclined axis, full circles in the horizontal plane.
    def axis(h):return V((76.5+.342*(h-26),149.,h))
    def ray(t):return V((cos(t),sin(t),0))
    def at(h,r,t):return axis(h)+ray(t)*r
    def drum(profile,n=72):
        return b.rings([[b.pt(at(h,r,j*tau/n),tint(col,.87-.23*cos(j*tau/n))) for j in range(n)]
            for h,r,col in profile])
    drum([(22,6.4,'635366'),(26,6.6,'aba2ac'),(27.2,6.4,'ccc2ca'),(28,6.12,'e3dadd'),
          (28.3,5.84,'9290ae'),(40.3,5.48,'c2bed6'),(41,5.62,'fff0e5'),(41.2,5.8,'aaa6c1'),
          (42,5.79,'746eab'),(42.45,5.63,'ffebdb'),(42.62,5.29,'b7a2b1'),(48.8,5.25,'ffeae0'),
          (49.6,5.56,'847aa3'),(50,5.7,'e1b691'),(50.32,5.91,'6582bc')])
    for h,w,c in [(27.7,6.33,'d7bbaa'),(40.46,5.88,'c39770'),(41.01,5.97,'606bad'),
                  (42.,5.96,'766eb1'),(42.38,5.83,'ffdaae'),(49.6,5.98,'daa66a'),(50.27,6.08,'6e7ad5')]:
        drum([(h-.16,w-.47,'66546b'),(h-.07,w,c),(h+.09,w,c),(h+.17,w-.48,'ffe2c6')])
    # Lower galleries, limestone buttresses and leaded lancets on every side.
    for i in range(16):
        t=tau*i/16
        warm=pick(['d7ccde','f1d7c7','f6e0d6'])
        b.vein([at(h,r,t) for h,r in [(26,6.22),(27.7,6.11),(28.5,5.85),(36,5.61),(39.4,5.57),(40.3,5.65)]],
               [.38,.56,.38,.19,.25,.35],warm,8)
        a=t+pi/16
        for k in range(7):
            q=a+(k-3)*.031
            peak=38.96-.57*abs(k-3)
            b.vein([at(h,5.875-(h-28)*.029,q) for h in (28.18,28.8,peak-.25,peak)],
                [.094,.14,.13,.055],['84729c','5d5794','52509a','5866b3','7da2dc','8d9fd3','b2bde0'][k],7)
        for sign in (-1,1):
            b.vein([at(h,5.915-(h-28)*.029,a+sign*d) for h,d in
                   [(28,.12),(35.9,.12),(37.4,.116),(38.3,.082),(39.4,0)]],.125,'f8dabb',8)
        for j in range(3):
            q=t+j*tau/48
            b.vein([at(h,r,q) for h,r in [(42.44,5.39),(42.9,5.3),(48.49,5.28),(49.6,5.66)]],
                [.11,.075,.061,.155],pick(['fff5ea','f1c8a4','e1d5ee']),6)
            # Brackets return to the wall and carry a sculpted star.
            b.vein([at(h,r,q) for h,r in [(48.02,5.19),(48.65,5.34),(49.31,5.73),(49.81,5.83)]],
                   [.055,.095,.185,.21],'d4925b',7)
            spindle(b,at(49.58,5.87,q),ray(q),[(-.23,.13,.67),(.09,.136,1.1),(.19,.043,1.47)],7,'f5bf70')
    roof=[(50.27,6.1),(50.9,5.82),(52.5,5.13),(53.8,4.38),(54.9,3.23),(55.53,1.66)]
    drum([(h,r,'2f3986') for h,r in roof])
    def roof_r(h):return float(np.interp(h,*zip(*roof)))
    for j in range(14):
        h=50.28+.364*j
        n=int(roof_r(h)*14)
        for i in range(n):
            t=(i+.5*(j%2))*tau/n
            w=t+.976*tau/n
            q=h+.415
            c=pick(['344698','3954b6','29398b','384ca4','4864c1','5b6bcc'])
            sky=signal(data,'14',1662+51*cos(t))
            b.tile([at(z,roof_r(z)-.067,a) for z,a in [(h,t),(h,w),(q,w),(q,t)]],
                   (ray((t+w)/2)+up*.42)*(.12+.14*sky),tint(c,rand(.71,1.26)))
    for j in range(16):
        b.vein([at(h,r+.047,tau*j/16) for h,r in roof],.067,'8b9bdd',6)
    drum([(55.36,1.81,'45487e'),(55.91,1.82,'cbc5ef'),(56.1,1.43,'f9e5d2'),
          (59,1.42,'acaedb'),(59.19,1.72,'ffe8a2'),(59.42,1.76,'6674c6'),
          (61.2,1.07,'3646a9'),(62.94,.33,'253984'),(63.8,.04,'f4bc74')],32)
    for i in range(16):
        b.vein([at(h,r,tau*i/16) for h,r in [(55.97,1.52),(56.2,1.44),(59.17,1.45)]],
            [.11,.087,.09],'f6eefa',7)
    return emit(b,collection,'Keep | pearl rotunda')

def viaduct(data,collection):
    b=Carving('09')
    # Local plan in metres. Carry a continuously curved roof across the whole
    # deck width and return the walls on both sides of all three openings.
    def deck(x):return 34.75-.0037*(min(129,x)-123)**2+1.05*sin(.104*x)+.37*cos(.39*x)
    def center(x):return 468+7*cos((x-121)*.084)
    def half(x):return 10.6+1.55*sin(.173*x)+1.8*cos(.091*x)
    def pt(x,s,h):return V((x,center(x)+s*half(x),h))
    def rag(x):return .18*sin(3*x)+.12*cos(1.4*x)+.42*sin(.47*x)
    arches=[(85.6,6.65,17.4,9.65),(115.8,13.68,13.76,14.73),(161.6,6.23,16.4,10.35)]
    ends=[55.,185.]
    for x,r,h,d in arches:ends.extend([x-r,x+r])
    ends.sort()
    # Stone piers, each ring a closed cross-section through the rock.
    for i,(l,r) in enumerate(zip(ends[::2],ends[1::2])):
        path=[]
        for x in np.linspace(l,r,max(8,int((r-l)*2)+1)):
            y=deck(x)
            bottom=-4+sin(x*.4)
            skew=rag(x)
            row=[]
            for h,s,c in [(bottom,.95,'453a52'),(bottom,-.98,'453b58'),(4,-1.05,'554053'),
                       (.55*y,-1.04,'825862'),(.79*y,-1.02,'865968'),(y-3,-1.05,'ae7564'),
                       (y-1.6,-1,'b28766'),(y,-.83,'ceaa4d'),(y+.05,-.11,'c8ae55'),
                       (y,.81,'ca9a52'),(y-1.1,1,'be8b6c'),(y-3,1.035,'b77861'),
                       (.84*y,1,'a3695e'),(.49*y,1.04,'755271'),(5,1,'5f5269')]:
                row.append(b.pt(pt(x,s+skew*.045,h+skew*.24),tint(c,rand(.79,1.19))))
            path.append(row)
        b.rings(path)
        for side in (-1,1):
            for j in range(int((r-l)*4.65)):
                x=rand(l+.55,r-.55)
                h=rand(2.1,deck(x)-1.8)
                w=rand(.26,1.38)
                b.stone(pt(x,side*.993,h),(w,rand(1.0,1.56),rand(.32,1.7)*w),
                        pick(['865056','845568','704967','c48b67','865866']),rand(-.37,.37),6,.16)
    for cx,r,z0,rise in arches:
        path=[]
        for t in np.linspace(-pi/2,pi/2,49):
            x=cx+r*sin(t)
            crown=z0+rise*cos(t)
            high=deck(x)
            row=[]
            for h,s,c in [(crown+.16,.84,'684959'),(crown+.48,.31,'564257'),(crown+.48,-.41,'493647'),
                       (crown+.1,-.85,'553b48'),(crown+.45,-1.02,'89515b'),(high-1.16,-1.03,'b68663'),
                       (high,-.83,'d2ad62'),(high+.05,.0,'c7b465'),(high,.84,'c9a950'),
                       (high-1.,1.01,'af755e'),(crown+.45,1.03,'875463')]:
                row.append(b.pt(pt(x,s+rag(x)*.04,h+rag(x)*.24),tint(c,rand(.93,1.14))))
            path.append(row)
        b.rings(path)
        for side in (-1,1):
            for i in range(21):
                a=pi*(i/21-.5)
                end=a+pi*.996/21
                width=rand(1.05,1.67)
                q=[pt(cx+(r+dr)*sin(t),side*.935,z0+(rise+dr)*cos(t)) for t,dr in
                   [(a,-.22),(end,-.22),(end,width),(a,width)]]
                b.tile(q,V((0,side*rand(1.84,2.35),0)),pick(['94635b','c68f73','a97f70','855a55','b7786c']))
    for side in (-1,1):
        for j in range(5):
            a=55+j*25.98
            b.vein([pt(x,side*.97,deck(x)-.93+rag(x)*.27) for x in np.linspace(a,a+26,54)],
                   .58,pick(['b6894b','e8b542','cb9258']),7)
    # Use the model's local signal for broken rims and moss.
    for i in range(1650):
        x=rand(55,185)
        s=rand(-.94,.94)
        p=pt(x,s,deck(x)+rag(x)*.22)
        k=signal(data,'09',survey(p)[0])
        w=rand(.18,1.12)*(1+k)
        b.stone(p-up*.19,(w,w*.91,rand(.28,.73)*w),pick(['d4ae4a','f6c560','ebc54d','c2a14e','997643','ccb055']),
                rand(-1.,1.),6)
    # A rocky promontory below the right pier. Octagonal columns continue below water.
    for j in range(127):
        t=j*2.399963
        f=sqrt((j+.3)/127)
        h=13.+(1-f)*9.5+rand(-1.,1.)
        q=V((112.5+f*13.15*cos(t),348+f*19*sin(t),-6))
        width=rand(1.55,2.8)
        spindle(b,q,up,[(0,width*1.3,.55),(h*.52,width,.71),(h-.82,width,.93),
                         (h,width*.97,1.2),(h+.24,width*.84,1.49)],7,pick(['76505a','7a4d40','664559','93655e']))
    return emit(b,collection,'Basalt | three vaults')

def renew(data,collection):
    forms=[citadel(data,collection),viaduct(data,collection)]
    for o in list(bpy.context.scene.objects):
        if o.name.removeprefix('Relief | ').split(' ')[0] in ('09','14','33'):
            bpy.data.objects.remove(o,do_unlink=True)
    return forms
