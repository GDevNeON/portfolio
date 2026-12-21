"""Review boards with unaltered aspect ratios, source comparisons and mesh previews."""
import json,sys
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont

work,base=map(Path,sys.argv[1:3])
ids=sys.argv[3:]
font=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',23)
title=ImageFont.truetype('C:/Windows/Fonts/seguisb.ttf',34)
names={'A01':'Thung lũng hoàng kim','A02':'Hang tinh thể','A03':'Gió trên vực','A04':'Bờ biển','A05':'Khách qua thung lũng','A06':'Người bảo hộ','A07':'Thành phố trên mây','A08':'Quỹ đạo pha lê','A09':'Thành cổ giữa trời'}
def place(board,path,x,y,w,h):
    with Image.open(path) as image:
        scale=min(w/image.width,h/image.height)
        sw,sh=round(image.width*scale),round(image.height*scale)
        board.paste(image.convert('RGB').resize((sw,sh),Image.Resampling.LANCZOS),(x+(w-sw)//2,y+(h-sh)//2))
def save(board,path):
    board.save(path)
    board.thumbnail((1460,1580))
    board.save(work/(path.stem+'-preview.jpg'),quality=94)
if ids==['A01']:
    rows=[('Tranh gốc',base/'A01-Mira/offline/A01.jpg'),
          ('Atelier số 3    ·    Bản tạm duyệt',base/'A01/A01.png'),
          ('Mira    ·    Góc gốc',base/'A01-Mira/A01.png'),
          ('Mira    ·    Góc lệch',base/'A01-Mira/A01-offset.png'),
          ('Mira    ·    Hình khối',work/'A01/browser/clay.png')]
    sheet=Image.new('RGB',(1968,92+540*len(rows)),(24,25,28))
    draw=ImageDraw.Draw(sheet)
    draw.text((24,16),'A01     /     '+names['A01'],font=title,fill='#f6e4c4')
    for i,(label,path) in enumerate(rows):
        y=72+540*i
        draw.text((24,y),label,font=font,fill='#f7e7cd')
        place(sheet,path,24,y+39,1920,476)
    save(sheet,base/'Mira-A01-A01.png')
elif ids:
    heights={id:520 if id in ['A03','A04'] else 298 for id in ids}
    strip=Image.new('RGB',(1920,104+sum(heights.values())+58*len(ids)),(24,25,28))
    draw=ImageDraw.Draw(strip)
    for i,label in enumerate(['Ảnh gốc','Cycles','Góc lệch','Hình khối']):
        draw.text((20+475*i,18),label,font=title,fill='#f6e4c4')
    y=79
    for id in ids:
        folder=base/(id+'-Mira')
        review=work/id/'browser'
        delivery=json.loads((folder/'delivery.json').read_text())
        draw.text((20,y),id+'     '+names[id],font=font,fill='#f7e7cd')
        draw.text((1900,y),f"{delivery['triangles']:,} tam giác".replace(',','.'),font=font,fill='#c8b69c',anchor='ra')
        y+=39
        for i,path in enumerate([folder/'offline'/(id+'.jpg'),folder/(id+'.png'),folder/(id+'-offset.png'),review/'clay.png']):
            place(strip,path,20+i*475,y,457,heights[id])
        y+=heights[id]+19
    save(strip,base/('Mira-'+ids[0]+'-'+ids[-1]+'.png'))
else:
    # Give each work its natural aspect ratio and align its caption to its edges.
    files={id:base/(id+'-Mira')/(id+'.png') for id in names}
    aspect={}
    for id,path in files.items():
        with Image.open(path) as im:aspect[id]=im.width/im.height
    width,gap,label=2384,18,40
    boxes={}
    def row(ids,x,y,w,h):
        right=x+w
        for id in ids:
            span=round(h*aspect[id]) if id!=ids[-1] else right-x
            boxes[id]=(x,y,span,h)
            x+=span+gap
    hero=round(width/aspect['A01'])
    boxes['A01']=(24,84,width,hero)
    y=84+label+hero+gap
    vertical=['A02','A03','A04']
    stack=1/(1/aspect['A05']+1/aspect['A06'])
    h=round((width-3*gap+stack*(label+gap))/(stack+sum(aspect[k] for k in vertical)))
    w=round(stack*(h-label-gap))
    row(vertical,24,y,width-w-gap,h)
    upper=round(w/aspect['A05'])
    boxes['A05']=(24+width-w,y,w,upper)
    boxes['A06']=(24+width-w,y+upper+gap+label,w,h-upper-gap-label)
    y+=h+label+gap
    bottom=['A07','A08','A09']
    h=round((width-2*gap)/sum(aspect[k] for k in bottom))
    row(bottom,24,y,width,h)
    grid=Image.new('RGB',(width+48,y+h+label+24),(21,22,26))
    draw=ImageDraw.Draw(grid)
    draw.text((27,19),'Mira-Scene     /     Blender',font=title,fill='#f6e4c4')
    draw.text((2400,28),'PHASE 01      ·      CYCLES',font=font,fill='#dfbe80',anchor='ra')
    for id,(x,y,w,h) in boxes.items():
        draw.text((x,y),id+'     '+names[id],font=font,fill='#f3e2c5')
        place(grid,files[id],x,y+label,w,h)
    save(grid,base/'Mira-Phase01.png')
