"""Palette and relief on existing geometry. Pure 3D coordinates, no image lookups."""
from workshop import *

def finish():
    for k,o in groups.items():
        m=o.data
        tag=m.color_attributes['Pigment']
        ink=column(tag.data,'color',4)
        c=ink[:,:3]
        co=column(m.vertices,'co',3)
        x,y,z=co.T
        a,b,d=c.T
        lum=c @ np.array([.2126,.7152,.0722],np.float32)
        def glaze(target,t):
            c[:]+= (np.array(rgb(target),np.float32)-c)*np.clip(t,0,1).reshape(-1,1)
        def region(px,py,pz,sx,sy,sz):
            return np.exp(-((x-px)/sx)**2-((y-py)/sy)**2-((z-pz)/sz)**2)
        if k=='01':
            c[:]*=(1.04,.96,1.02)
            # Violet zenith, apricot around the eastern horizon.
            glaze('a792e0',.25*np.clip((z-100)/320,0,1))
        elif k=='02':
            c[:]*=(1.0,.937,.97)
            glaze('e6b7dc',.13*(1-np.clip(lum,0,1)))
        elif k in ('03','04','05','06','06b','23','25','29','34'):
            # Clearer mineral differentiation between layers.
            if k in ('05','06b','34'):
                c[:]*=(.78,.99,1.073)
                glaze('36b6dc',(.105+.11*np.sin(x*.115+z*.07))*np.clip((b-a)*6+.17,0,1)*(1-np.minimum(lum,1)))
                c[:]*=(.90+.19*np.clip((z+30)/162,0,1))[:,None]
            if k in ('25','29','06','23'):
                c[:]*=(.80,1.03,1.13)
                glaze('1390a6',.2*region(-115,262,12,46,155,23))
            if k=='04':
                c[:]*=(.91,1,1.05)
                glaze('9a775e',.08*np.clip((z-38)*.053,0,1))
        elif k=='07':
            # Subsurface sense of depth, warmer reflected light near the falls.
            q=np.clip((y-185)/118,0,1)*np.clip((924-y)/370,0,1)
            v=.54+.19*np.sin(.31*x-.71*y)+.15*np.cos(.64*y+.28*x)+.11*np.sin(x*1.1+y*.52)
            glaze('0c6d8b',q*np.clip((.35-lum)*1.42,0,.52))
            glaze('1bbecb',q*np.clip(1-lum,0,1)*.38*v)
            c[:]*=(1+q*(v-.54)*.45)[:,None]
            c[:]*=(.9,1.07,1.12)
        elif k in ('08','09','10','33'):
            straw=np.clip((b-d)*4,0,1)
            glaze('95aa2f',straw*(.09+.06*np.sin(.39*x-.24*y)+.086*np.cos(y*.69)))
            if k=='10':
                shade=np.clip((x-31)/9,0,1)*np.clip((220-y)/35,0,1)
                c[:]*=(1-.25*shade*(.6+.4*np.sin(.52*y+.38*x)))[:,None]
            glaze('402f4c',np.clip((.18-lum)*1.79,0,.21)*(1-straw))
        elif k in ('11','12','21'):
            c[:]*=(1.04,1.12,1.19)
        elif k in ('13','14','15','16','22','27','28'):
            blue=np.clip((d-a)*4.3,0,1)
            glaze('1843bd',blue*.32*np.clip(lum*4,0,1))
            if k in ('14','22'):
                light=.93+.09*np.cos(x*1.7+z*2.)+.07*np.cos(x*3.5+y*2+z)
                c[:]*=light[:,None]
                c[:]*=(1.07,1.035,1.055)
            if k=='16':
                glaze('102638',np.clip((98-y)/60,0,.57)*.72)
        elif k in ('18','19','26','30'):
            c[:]*=(.95,1.13,.9)
            glaze('214235',np.clip(.095-lum,0,.095))
        elif k=='20':
            c[:]*=(1.29,1.11,.84)
        tag.data.foreach_set('color',ink.ravel())
        m.update()
    # Keep the source materials and emissive hand paint. Add relief in world space.
    for k in ('04','05','06','06b','07','09','10','14','16','19','25','29'):
        m=groups[k].data.materials[0]
        tree=m.node_tree
        e=next(n for n in tree.nodes if n.type=='EMISSION')
        base=e.inputs['Color'].links[0].from_socket
        def new(name,x,y):
            n=tree.nodes.new('ShaderNode'+name)
            n.location=(e.location.x+x,e.location.y+y)
            n.label='Atelier | grain '+k
            return n
        link=tree.links.new
        v=new('NewGeometry',-1330,-1050)
        space=new('VectorMath',-1120,-1050)
        space.operation='MULTIPLY'
        space.inputs[1].default_value={'07':(.38,3,.25),'05':(.129,.094,.029),
            '06b':(.18,.16,.055),'04':(.28,.29,.104),'14':(4.2,4.2,3.6),
            '19':(1.1,1.51,4.7),'16':(4.3,2.,3.)}.get(k,(.53,.61,.31))
        link(v.outputs['Position'],space.inputs[0])
        wave=new('TexNoise',-884,-1050)
        for name,value in [('Scale',1.7),('Detail',3.1),('Roughness',.55),('Distortion',.49)]:
            wave.inputs[name].default_value=value
        link(space.outputs[0],wave.inputs[0])
        ramp=new('ValToRGB',-632,-1050)
        rc=ramp.color_ramp
        rc.elements[0].position=.29;rc.elements[0].color=(.61,.68,.76,1)
        rc.elements[1].position=.74;rc.elements[1].color=(1.48,1.43,1.35,1)
        for p,h in [(.442,.85),(.49,.94),(.528,1.08),(.59,1.11)]:
            rc.elements.new(p).color=(h,h,h,1)
        link(wave.outputs[0],ramp.inputs[0])
        mod=new('MixRGB',-220,-1030)
        mod.blend_type='MULTIPLY';mod.inputs[0].default_value=.71 if k=='07' else .45
        link(base,mod.inputs[1]);link(ramp.outputs[0],mod.inputs[2]);link(mod.outputs[0],e.inputs[0])
    for n in scene.compositing_node_group.nodes:
        if n.bl_idname=='CompositorNodeGlare':
            n.inputs['Strength'].default_value=.146
            n.inputs['Threshold'].default_value=.86
        elif n.bl_idname=='CompositorNodeHueSat':
            n.inputs['Saturation'].default_value=1.086
