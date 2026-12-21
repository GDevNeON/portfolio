"""Review boards with unaltered aspect ratios, source comparisons and mesh previews."""
import json,sys,math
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
if ids:
    heights={id:520 if id in ['A03','A04'] else 208 if id=='A01' else 298 for id in ids}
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
    grid=Image.new('RGB',(2432,2150),(21,22,26))
    draw=ImageDraw.Draw(grid)
    draw.text((27,19),'Mira-Scene     /     Blender',font=title,fill='#f6e4c4')
    draw.text((2400,28),'PHASE 01      ·      CYCLES',font=font,fill='#dfbe80',anchor='ra')
    boxes=[(24,90,2384,550),(24,654,418,775),(460,654,508,775),(986,654,418,775),
           (1422,654,986,375),(1422,1045,986,384),(24,1448,778,660),(816,1448,778,660),(1608,1448,800,660)]
    for id,(x,y,w,h) in zip(names,boxes):
        path=base/(id+'-Mira')/(id+'.png')
        draw.text((x,y),id+'     '+names[id],font=font,fill='#f3e2c5')
        place(grid,path,x,y+38,w,h-38)
    save(grid,base/'Mira-Phase01.png')
