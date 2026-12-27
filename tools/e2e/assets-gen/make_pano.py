# Test files for p6-media-privacy.js: two 360° rooms (lounge, kitchen) with a red door frame.
from PIL import Image, ImageDraw, ImageFont
import sys, math
def pano(path, title, top, bottom, door):
    W,H=4096,2048
    im=Image.new("RGB",(W,H)); d=ImageDraw.Draw(im)
    for y in range(H):
        t=y/H; c=[int(top[k]*(1-t)+bottom[k]*t) for k in range(3)]; d.line([(0,y),(W,y)],fill=tuple(c))
    for x in range(0,W,256): d.line([(x,int(H*0.35)),(x,int(H*0.65))],fill=(255,255,255),width=2)
    d.line([(0,H//2),(W,H//2)],fill=(255,255,255),width=3)
    try: f=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",140)
    except: f=ImageFont.load_default()
    for k,lab in enumerate(["FRONT","RIGHT","BACK","LEFT"]):
        x=(W//2 + k*W//4)%W
        d.text((x-200,H//2-300),f"{title}",fill=(255,255,255),font=f)
        d.text((x-120,H//2+60),lab,fill=(255,230,150),font=f)
    # door: yaw=door degrees → x = W/2 + yaw/360*W
    x=int((W/2+door/360*W)%W)
    d.rectangle([x-150,int(H*0.38),x+150,int(H*0.62)],outline=(255,80,80),width=10)
    im.save(path,quality=88)
import os
out = sys.argv[1] if len(sys.argv) > 1 else "."
os.makedirs(out, exist_ok=True)
pano(os.path.join(out, "lounge.jpg"),"LOUNGE",(40,70,90),(200,180,150),90)
pano(os.path.join(out, "kitchen.jpg"),"KITCHEN",(90,60,40),(220,220,210),-90)
