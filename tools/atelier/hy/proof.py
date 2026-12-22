"""Make A01 comparison sheets at native dimensions. Never alter the scene inputs."""
import sys,json
from pathlib import Path
from PIL import Image,ImageFont,ImageDraw
work,base=map(Path,sys.argv[1:3])
out=base/'A01-HY'
primary=base/'A01-Mira'
compare=out/'compare'
compare.mkdir(exist_ok=True)
(out/'detail').mkdir(exist_ok=True)
stats=json.loads((out/'comparison.json').read_bytes())
def photo(path):
    with Image.open(path) as im:return im.convert('RGB')
def font(name,size):
    return ImageFont.truetype('C:/Windows/Fonts/'+name+'.ttf',size)
header=font('seguisb',32)
body=font('segoeui',22)
small=font('segoeui',18)
source=photo('portfolio-planning/sketches/resources/young-qin-10re.jpg')
mira=photo(primary/'A01.png')
hy=photo(out/'A01.png')
def board(w,h,title,note):
    page=Image.new('RGB',(w,h),'#16191e')
    draw=ImageDraw.Draw(page)
    draw.text((24,15),title,font=header,fill='#f6dfba')
    draw.text((w-24,27),note,font=body,fill='#c7b89f',anchor='ra')
    return page,draw
def caption(draw,x,y,text):
    draw.text((x,y),text,font=body,fill='#f7ebd5')
def save(image,name):
    image.save(compare/(name+'.png'))
    image.thumbnail((1440,1550),Image.Resampling.LANCZOS)
    image.save(work/(name+'.jpg'),quality=95,subsampling=0)
main,draw=board(1968,2767,'A01    /    Thung lũng hoàng kim','Tranh gốc và hai bản dựng    ·    1920 × 476')
for i,(label,ref) in enumerate([
    ('Tranh gốc',source),('Mira + Atelier    ·    Góc gốc',mira),('HY-World + Atelier    ·    Góc gốc',hy),
    ('Mira + Atelier    ·    Góc lệch',photo(primary/'A01-offset.png')),
    ('HY-World + Atelier    ·    Góc lệch',photo(out/'A01-offset.png'))]):
    y=68+i*536
    caption(draw,24,y,label)
    main.paste(ref,(24,y+36))
save(main,'A01-comparison')
shape,draw=board(1968,2231,'A01    /    Hình khối','Cùng nguồn sáng xám    ·    Bỏ màu đỉnh, sương và hậu kỳ')
for i,(run,key) in enumerate([('Mira','front'),('HY','front'),('Mira','offset'),('HY','offset')]):
    y=68+i*536
    label='Mira + Atelier' if run=='Mira' else 'HY-World + Atelier'
    tag='Góc gốc' if key=='front' else 'Góc lệch'
    caption(draw,24,y,label+'    ·    '+tag)
    count=stats[run]['visibleTriangles'][key]
    draw.text((1940,y),f'{count:,} tam giác chạm tâm điểm ảnh'.replace(',','.'),font=body,fill='#bfcbd0',anchor='ra')
    shape.paste(photo(work/(run.lower()+'-probe')/(key+'-clay.png')),(24,y+36))
save(shape,'A01-shape')
stress,draw=board(1968,1167,'A01    /    Kiểm tra góc rộng hơn','Dịch ngang 20,5 đơn vị    ·    Đen là phần không có mặt lưới')
for i,(run,label) in enumerate([('Mira','Mira + Atelier'),('HY','HY-World + Atelier')]):
    y=68+i*536
    caption(draw,24,y,label)
    empty=stats[run]['stress']['uncoveredFraction']*100
    draw.text((1940,y),f'{empty:.2f}% diện tích trống'.replace('.',','),font=body,fill='#bfcbd0',anchor='ra')
    stress.paste(photo(work/(run.lower()+'-probe')/'stress-clay.png'),(24,y+36))
save(stress,'A01-stress')
crops=[('Thành phố dưới chân tinh thể',814,220),('Cầu đá',1285,260),
       ('Thác nước',799,389),('Cổng tháp',1693,235),('Vườn trên hành lang',1547,322)]
page,draw=board(1908,2092,'A01    /    Năm vùng chi tiết','Cùng tọa độ    ·    Phóng 2× từ khung hình gốc')
for col,label in enumerate(['Tranh gốc','Mira + Atelier','HY-World + Atelier']):
    draw.text((24+col*624,74),label,font=header,fill='#fff4e6')
for row,(name,x,y) in enumerate(crops):
    b=(x-153,y-84,x+153,y+84)
    yy=128+row*393
    caption(draw,24,yy,name)
    for col,img in enumerate([source,mira,hy]):
        page.paste(img.crop(b).resize((612,336),Image.Resampling.LANCZOS),(24+624*col,yy+37))
save(page,'A01-crops')
orbit=json.loads((out/'orbit.json').read_bytes())
plate,draw=board(2260,1474,'A01    /    Kiểm tra thể tích','HY-World + Atelier    ·    Cùng vật thể, tắt màu và sương    ·    Tự căn khung')
for i,text in enumerate(['Góc đầu','Xoay 80°','Xoay 160°']):
    draw.text((384+i*746,72),text,font=body,anchor='ma',fill='#f6eddc')
for j,(model,label) in enumerate([('keep','Tháp men lam'),('arch','Cụm cầu đá')]):
    y=112+j*672
    caption(draw,24,y,label)
    for i,angle in enumerate([0,80,160]):
        x=24+i*746
        entry=next(v for v in orbit['views'] if v['asset']==model and v['angle']==angle)
        with Image.open(work/entry['file']) as im:
            assert im.mode=='RGBA' and im.size==(720,620)
            draw.rectangle([x,y+35,x+719,y+654],fill='#242b34')
            plate.paste(im,(x,y+35),im.getchannel('A'))
save(plate,'A01-orbit')
# The existing viewer opens a 4x3 sheet of paired crops, sourced from true 2x renders.
double=photo(out/'A01-2x.png')
assert double.size==(3840,952)
sheet,draw=board(3152,630,'A01    /    WorldMirror 2.0 + Blender','Trái    Tranh gốc         /         Phải    Cycles 3840 × 952')
for j in range(3):
    for i in range(4):
        x,y=24+780*i,78+j*181
        box=i*480,j*476//3,(i+1)*480,(j+1)*476//3
        draw.text((x,y),f'{j*4+i+1:02}    /    x {box[0]}–{box[2]}     y {box[1]}–{box[3]}',font=small,fill='#edd9bc')
        for k,img in enumerate([source.crop(box),double.crop(tuple(2*v for v in box))]):
            sheet.paste(img.resize((378,round(img.height/img.width*378)),Image.Resampling.LANCZOS),(x+k*383,y+36))
sheet.save(out/'detail/A01.png')
print('A01 proof sheets ready.')
