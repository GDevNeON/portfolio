"""Máng dẫn sáng. A broken solar conduit built for the laboratory only.

The wall rises from a cool western bank to one pierced circular lantern.
It slopes away across the second vault. Distinct footprints, masonry
courses and sill heights keep the end-on view legible, too.
"""
from math import cos, sin, radians
from stonework import Body, polar
from understory import garden

EYE = (-.35, 1.78)
WEST, EAST = (-2.11, .938), (1.43, 1.204)


def foundation(low):
    a = Body('bedrock', 'stone', low)
    # The outer two footprints and the deep central shelf define the
    # matching registered bounds, including a level bearing at zero.
    for path, y, top, taper, lean, tone, relief in [
        ([(-3.9,-.14),(-3.74,-.66),(-3.37,-.77),(-2.75,-.61),(-2.49,.11),
          (-2.62,.48),(-3.16,.72),(-3.68,.59),(-3.9,.37)], 0,.32,.77,(0,0),.81,.07),
        ([(-3.33,-.67),(-2.89,-.79),(-2.11,-.71),(-1.41,-.52),(-1.09,.2),
          (-1.53,.6),(-2.03,.56),(-2.88,.48),(-3.39,.2)],0,.18,.86,(.03,0),.69,.054),
        ([(-1.98,-.47),(-1.56,-.78),(-.35,-.94),(.37,-.84),(.99,-.46),(.91,.41),
          (.11,.84),(-.74,.94),(-1.34,.85),(-1.83,.56)],0,.36,.88,(.04,0),.88,.07),
        ([(.41,-.39),(1.26,-.65),(1.92,-.65),(2.45,-.39),(2.47,.29),
          (2.1,.55),(1.24,.5),(.66,.39)],0,.175,.89,(-.06,0),.83,.063),
        ([(1.72,-.56),(2.36,-.76),(2.98,-.82),(3.57,-.55),(3.9,-.22),
          (3.9,.24),(3.65,.39),(3.07,.66),(2.62,.84),(1.95,.68),(1.74,.23)],
          0,.33,.82,(0,0),.85,.07),
        ([(-3.76,-.35),(-3.52,-.49),(-3.06,-.5),(-2.77,.05),(-2.86,.41),
          (-3.12,.58),(-3.55,.4)],.16,.57,.71,(.03,-.05),.84,.08),
        ([(-1.55,-.11),(-1.26,-.52),(-.67,-.46),(-.57,.37),(-.77,.72),
          (-1.36,.58)],.21,.57,.73,(-.07,.02),.95,.067),
        ([(.11,-.32),(.35,-.59),(.67,-.38),(.91,.23),(.54,.77),(.23,.74)],
          .15,.54,.71,(.03,-.01),.84,.086),
        ([(1.92,-.4),(2.31,-.53),(2.91,-.48),(3.19,-.07),(3.17,.39),
          (2.46,.62),(2.09,.5)],.22,.66,.71,(.11,-.07),.91,.13),
        ([(2.54,-.22),(2.96,-.49),(3.53,-.21),(3.76,.16),(3.52,.38),(3.01,.41)],
          .17,.56,.72,(-.04,-.02),.84,.077)]:
        a.rock(path,y,top,taper,lean,tone,relief)
    # An irregular face of warm rock behind the graduated feeder stones.
    a.plaque([(-3.63,.29),(-3.49,.78),(-3.19,1.06),(-2.99,.82),(-2.83,.29)],
             -.33,.17,.73,.037,(-.04,0))
    a.plaque([(2.32,.43),(2.43,1.09),(2.67,1.41),(2.99,1.12),(3.2,.42)],
             -.45,.14,.77,.054,(.04,0))
    if not low:
        for i,(x,y,z,w,h,t) in enumerate([
            (-3.53,.34,.49,.18,.114,.63),(-3.81,.14,.16,.066,.13,.91),
            (-3.06,.23,.62,.26,.19,.54),(-2.8,.12,.57,.17,.16,.67),
            (-2.44,.12,.38,.13,.075,.68),(-1.81,.07,-.58,.19,.17,.67),
            (-1.68,.27,.59,.21,.13,.97),(-1.39,.15,.73,.14,.17,.68),
            (-1.04,.25,.79,.13,.13,.81),(-.74,.29,.83,.15,.14,.64),
            (.05,.21,.71,.18,.104,.89),(.83,.17,.5,.215,.23,.63),
            (1.21,.09,.38,.13,.11,.83),(1.88,.24,-.49,.16,.18,.71),
            (2.08,.2,.61,.14,.15,.76),(2.34,.2,.71,.19,.21,.97),
            (2.85,.28,.58,.22,.21,.81),(3.36,.19,.45,.13,.27,.61),
            (3.63,.21,.27,.14,.14,.72),(3.76,.14,.22,.119,.113,.8)]):
            path=[(x+w*u,z+w*v) for u,v in
                  [(-1,-.23),(-.4,-.55),(.45,-.48),(.96,.08),(.31,.52),(-.61,.49)]]
            a.rock(path,y-h*.38,y+h,.71,(w*.13*cos(i),-.02),t,h*.27)
    return a


def pier(a, center, floor, spring, half_width, front, lean):
    # The setback between foot, shaft, collar and cap opens a real shadow.
    x, w, d = center, half_width, front
    a.slab(x-w-.055,x+w+.055,floor,spring-.442,-d-.025,d+.027,.81,.041,lean)
    a.slab(x-w-.019,x+w+.019,spring-.461,spring-.388,-d-.031,d+.042,.95,.016)
    a.slab(x-w+.038,x+w-.038,spring-.393,spring-.113,-d+.037,d-.034,.91,.019,lean)
    a.slab(x-w,x+w,spring-.127,spring-.071,-d,d,.72,.017)
    a.slab(x-w-.064,x+w+.064,spring-.083,spring+.016,-d-.032,d+.056,.96,.021)
    if not a.low:
        a.slab(x-w+.057,x+w-.057,spring-.36,spring-.13,d-.047,d-.013,.75,.019,lean,.006)
        for sign in [-1,1]:
            at=x+sign*(w-.076)
            a.slab(at-.012,at+.012,spring-.372,spring-.126,d-.035,d+.003,.98,.006,lean,.004)


def vault(a, center, inner, outer, dep, breaks, raised):
    cx,cy=center
    # The outer stones overlap a recessed continuous inner barrel; open
    # mortar cuts are real gaps in the raised course, not black lines.
    a.course(center,(0,180),(inner,outer-.053),(-dep+.036,dep-.072),.58,0.,
             11 if a.low else 28)
    for i,(lo,hi) in enumerate(zip(breaks,breaks[1:])):
        key=lo<90<hi
        z=dep+.016*cos(.43+1.6*i)
        t=.013*sin(1.87*i+.77)
        r1=outer+(.012 if key else t)
        a.course(center,(lo+.36,hi-.36),(inner+.026-(.024 if key else 0),r1),
                 (-dep-.012,z+(.053 if key else 0)),
                 .97 if key else .84+.13*cos(.9+1.67*i),.017,
                 1 if a.low else max(2,round((hi-lo)/7.7)))
    for z in (dep-.017,-dep-.021):
        # A bevel catches skylight around the bore on both sides.
        a.course(center,(.07,179.93),(inner-.013,inner+.036),(z,z+.044),
                 .91,.008 if z>0 else 0.,12 if a.low else 34)
    if not a.low:
        a.course(center,(.11,179.89),(outer-.115,outer-.083),
                 (dep+.003,dep+.029),.96,0.,31)
    # A split plinth ties the thin lip to both spring points.
    for sign in (-1,1):
        x=cx+sign*(inner+outer)*.5
        pier(a,x,.16 if sign*cx>0 else .26,cy,(outer-inner)*.51+.039,dep,sign*.011)
    if raised:
        a.slab(cx-.116,cx+.116,cy+outer-.028,cy+outer+.052,
               -.157,.166,.93,.019)


def arcade(low):
    a=Body('arcade','carved_stone',low)
    vault(a,WEST,.556,.839,.271,[0,17,40,62,81,99,118,146,166,180],False)
    vault(a,EAST,.579,.853,.21,[0,22,46,64,84,96,116,137,159,180],True)
    # Steps into the canal at both sides. Their landings sit at different
    # depths, taking the viewer from the organic laboratory into the vaults.
    for x0,x1,y0,y1,b,f,v,lean in [
      (-3.61,-3.29,.32,.78,-.23,.22,.77,.064),
      (-3.51,-3.22,.745,.854,-.296,.29,.91,.018),
      (-3.48,-3.22,.844,1.04,-.21,.19,.84,.019),
      (-3.516,-3.14,1.02,1.1,-.282,.24,.96,.013),
      (-3.225,-2.92,.415,1.081,-.25,.202,.79,.009),
      (-3.245,-2.925,1.067,1.192,-.274,.265,.92,.01),
      (-1.48,-.96,.267,1.037,-.244,.261,.78,.017),
      (-1.53,-.914,1.019,1.108,-.293,.339,.97,-.007),
      (.246,.807,.211,1.032,-.211,.207,.81,.016),
      (.212,.871,1.023,1.125,-.261,.257,.91,-.012),
      (2.24,2.687,.44,1.139,-.31,.27,.78,.017),
      (2.189,2.674,1.124,1.246,-.363,.322,.92,-.009),
      (2.514,2.845,.556,1.406,-.238,.159,.8,.015),
      (2.475,2.903,1.382,1.494,-.297,.247,.94,-.017),
      (2.873,3.161,.412,1.083,-.163,.169,.79,.007),
      (2.821,3.243,1.072,1.181,-.222,.211,.93,.027),
      (3.123,3.415,.264,.832,-.193,.116,.71,.021),
      (3.086,3.442,.816,.898,-.219,.188,.89,-.007),
      (3.418,3.622,.274,.54,-.178,.152,.8,.012),
      (3.369,3.681,.523,.609,-.197,.193,.91,-.006)]:
        a.slab(x0,x1,y0,y1,b,f,v,.021,lean)
    # Braces reach from the two imposts to the outer edges of the eye.
    a.plaque([(-1.50,1.05),(-1.278,1.016),(-1.054,1.382),(-1.237,1.72),
              (-1.489,1.48)],-.172,.151,.78,.031)
    a.plaque([(.176,1.06),(.793,1.081),(.78,1.748),(.473,1.942),
              (.352,1.613)],-.164,.126,.75,.03)
    # The glass has a seat even without the ornament pack.
    for x0,x1,y0,y1,b,f,t in [
        (-.956,.25,.236,.438,-.448,.498,.76),
        (-.899,.194,.421,.539,-.398,.45,.97),
        (-.785,.079,.527,.786,-.318,.359,.85),
        (-.826,.124,.772,.894,-.391,.418,.98),
        (-.689,-.017,.889,1.207,-.216,.231,.68),
        (-.593,-.101,1.189,1.258,-.227,.251,.95)]:
        a.slab(x0,x1,y0,y1,b,f,t,.033)
    return a


def dial(low):
    a=Body('dial','carved_stone',low)
    # Segmented limestone ring with a continuous dark inner reveal.
    # The exact upper registration is the little keystone, not a vertex
    # that happens to fall at the sampled top of a circle.
    a.course(EYE,(-89,269.9),(.594,.891),(-.267,.235),.57,0.,24 if low else 52)
    breaks=[-97,-73,-46,-21,6,34,52,76,103,122,146,171,196,219,244,263]
    for i,(lo,hi) in enumerate(zip(breaks,breaks[1:])):
        sun=.84+.12*cos(1.83*i-.48)
        z=.309+.008*sin(i*1.7)
        a.course(EYE,(lo+.43,hi-.43),(.626,.903+.009*sin(i)),(-.316,z),
                 sun,.019,2 if low else 4)
    for z0,z1,t in [(.304,.365,.98),(-.36,-.31,.86)]:
        a.course(EYE,(-90,269.96),(.597,.661),(z0,z1),t,.013 if z0>0 else 0.,24 if low else (51 if z0>0 else 39))
        a.course(EYE,(-90,269.96),(.839,.897),(z0,z1),t,.011 if z0>0 else 0.,27 if low else (54 if z0>0 else 42))
    a.plaque([(-.448,2.555),(-.269,2.555),(-.214,2.65),(-.248,2.72),
              (-.449,2.72),(-.486,2.651)],-.337,.377,.99,.012)
    # A warm frame brackets the opening; glyphs are *not* required for it.
    for x,sign in [(-1.19,-1),(.49,1)]:
        a.slab(x-.079,x+.079,1.675,1.884,-.336,.368,.96,.016,.016*sign)
    if not low:
        for inner,outer,z0,z1 in [(.664,.675,.307,.337),(.818,.834,.305,.356)]:
            a.course(EYE,(-89.93,269.96),(inner,outer),(z0,z1),.87,0.,48)
        for lo,hi in [(-81,-59),(-44,-26),(32,46),(121,145),(202,221)]:
            a.course(EYE,(lo,hi),(.563,.606),(-.119,.113),.88,.009,5)
    return a


def bloom(low):
    b=Body('bloom','crystal',low)
    # Turquoise held in the housing rather than floating inside it.
    b.gem([(-.35,1.162,.013,.155,.119),(-.358,1.36,.014,.199,.181),
           (-.335,1.883,.009,.129,.104),(-.291,2.126,.009,.019,.018)],
          6 if low else 9,.37)
    for x,y,z,r,h,l in [
         (-.493,1.191,.047,.093,.491,-.11),(-.163,1.194,.063,.088,.36,.099),
         (-.328,1.195,.132,.073,.318,.016),(2.676,1.443,-.051,.132,.476,.093),
         (2.819,1.425,.019,.074,.297,.1),(2.579,1.464,.046,.085,.24,-.046),
         (-3.358,1.048,-.021,.087,.325,.049),(-3.432,1.082,.022,.045,.147,-.047),
         (2.969,.232,.44,.093,.572,.097),(3.084,.221,.409,.074,.44,.097)]:
        b.gem([(x,y,z,r,r*.78),(x+.46*l,y+h*.61,z+.01,r*.82,r*.68),
               (x+l,y+h,z+.027,.004,.003)],5 if low else 7,.18)
    return b


def channel(low):
    a=Body('channel','crystal',low)
    # A shallow line slots into the wheel and both arches on the front.
    for center, start, end, radius, z, n in [
       (EYE,-89,269.94,.707,.319,33),
       (WEST,.2,179.8,.704,.292,18),(EAST,.21,179.79,.721,.231,18)]:
        a.course(center,(start,end),(radius-.021,radius+.021),(z-.029,z+.015),
                 .96,0.,n if low else round(n*1.65))
    for x0,x1,y,z in [(-3.457,-3.25,.933,.197),(-.78,.09,.617,.36),
                       (2.55,2.819,1.312,.142),(2.912,3.143,.988,.171)]:
        a.slab(x0,x1,y-.024,y+.024,z-.023,z+.018,.98,.007,.003,.004)
    # A taper in the trough reads from the side and from above.
    for path in [[(-3.346,1.11,-.031,.039),(-3.203,1.14,-.048,.048),
                  (-2.988,1.213,-.08,.039),(-2.876,1.239,-.081,.028)],
                 [(2.191,1.232,-.043,.036),(2.372,1.262,-.043,.05),
                  (2.486,1.296,-.056,.052),(2.627,1.374,-.072,.026)]]:
        a.shoot(path,.92)
    return a


def structure(low=False):
    return [foundation(low), arcade(low), dial(low), bloom(low), channel(low), garden(low)]


def ornaments():
    """Standalone, self-contained relief. Nothing essential depends on it."""
    metal=Body('copper','aged_copper')
    enamel=Body('enamel','lagoon_enamel')
    # These two fine bands are shouldered into the ring, not floating on
    # its tangent. The four station markers interrupt them.
    for lo,hi in [(-80,-11),(11,77),(103,169),(191,259)]:
        metal.course(EYE,(lo,hi),(.787,.805),(.293,.341),.9,0.,12)
    for angle,extent in [(0,9),(90,9),(180,9),(270,9),
                         (37,4.7),(58,4.2),(126,4.6),(148,5.3),
                         (212,5.3),(238,4.6),(303,4.8),(331,4.8)]:
        # Copper bezels and green glazing sit entirely inside the wall.
        for form,dr,spread,z0,z1 in [(metal,.079,1.,.291,.374),
                                     (enamel,.048,.52,.362,.391)]:
            positions=[(angle-extent*spread,.765),(angle,.764-dr),
                       (angle+extent*spread,.765),(angle,.769+dr)]
            form.plaque([polar(*EYE,t,r,0)[:2] for t,r in positions],
                        z0,z1,.99,.0031)
    # Long, fine hooks on the carved sill. They keep the opening clear
    # and meet the front edge at each end.
    for sign in [-1,1]:
        def x(v):
            return -.35+sign*v
        for height,offset in [(.688,0),(.664,.047)]:
            metal.shoot([(x(.027+offset),height+.053,.358,.005),
                         (x(.103+offset),height-.018,.371,.01),
                         (x(.223+offset),height,.373,.013),
                         (x(.279+offset),height+.035,.368,.0064),
                         (x(.302+offset),height+.017,.355,.002)],1.,5,2)
    # The side bores are deliberately unequal, but their inlay belongs
    # to the same calibration family as the oculus.
    for center,radius,d,keys in [(WEST,.705,.303,[39,66,90,126,151]),
                                (EAST,.721,.243,[29,56,90,112,148])]:
        for angle in keys:
            coords=[(angle-2.1,radius),(angle,radius-.064),
                    (angle+2.1,radius),(angle,radius+.064)]
            metal.plaque([polar(*center,t,r,0)[:2] for t,r in coords],
                         d-.037,d+.041,.91,.003)
            u,v,_=polar(*center,angle,radius,d)
            enamel.plaque([(u-.018,v),(u,v+.028),(u+.018,v),(u,v-.028)],
                          d+.031,d+.052,.89,.0018)
    return [metal,enamel]
