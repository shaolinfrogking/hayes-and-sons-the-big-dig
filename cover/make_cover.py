from PIL import Image, ImageDraw, ImageFont, ImageFilter
import sys
A='/cursor/stores/user/grok-bot/agents/3F40A0E7-1645-451C-92EC-E8E638F48418/assets/'
G='/usr/share/fonts/truetype/sand-box/google/'
BUN=G+'Bungee/Bungee-Regular.ttf'; PS=G+'Press Start 2P/PressStart2P-Regular.ttf'
def make(src,out,top,bot,stripe,sub_col):
  W,H=1080,1500
  im=Image.new('RGB',(W,H),(8,8,10)); d=ImageDraw.Draw(im)
  art=Image.open(A+src).convert('RGB'); art=art.resize((W,int(art.height*W/art.width)),Image.NEAREST)
  im.paste(art,(0,H-art.height))
  # header band
  d.rectangle((0,0,W,96),fill=(10,10,12)); d.rectangle((0,96,W,108),fill=stripe)
  f=ImageFont.truetype(PS,30); d.text((36,48),'16-BIT',font=f,fill=(240,240,240),anchor='lm')
  d.text((W-36,48),'GROUNDWORKS',font=ImageFont.truetype(PS,22),fill=stripe,anchor='rm')
  # title with gradient fill
  tf=ImageFont.truetype(BUN,150); L=Image.new('RGBA',(W,420),(0,0,0,0)); ld=ImageDraw.Draw(L)
  for i,t in enumerate(['HAYES','& SONS']):
    y=110+i*165
    ld.text((W/2+8,y+10),t,font=tf,fill=(0,0,0,255),anchor='mm',stroke_width=16,stroke_fill=(0,0,0,255))
    ld.text((W/2,y),t,font=tf,fill=(0,0,0,255),anchor='mm',stroke_width=14,stroke_fill=(0,0,0,255))
  mask=Image.new('L',(W,420),0); md=ImageDraw.Draw(mask)
  for i,t in enumerate(['HAYES','& SONS']): md.text((W/2,110+i*165),t,font=tf,fill=255,anchor='mm')
  grad=Image.new('RGB',(W,420))
  gd=ImageDraw.Draw(grad)
  for y in range(420):
    tt=(y%165)/165; c=tuple(int(top[k]*(1-tt)+bot[k]*tt) for k in range(3))
    # pixel banding
    gd.line((0,y,W,y),fill=c if (y//8)%1==0 else c)
  L.paste(grad,(0,0),mask)
  # white highlight line
  im.paste(L,(0,120),L)
  # subtitle
  sf=ImageFont.truetype(PS,26); st='THE BIG DIG'
  d.rectangle((W/2-230,555,W/2+230,605),fill=(10,10,12),outline=sub_col,width=4)
  d.text((W/2,581),st,font=sf,fill=sub_col,anchor='mm')
  # bottom badge
  d.rectangle((24,H-84,300,H-24),fill=(10,10,12),outline=(240,240,240),width=4)
  d.text((162,H-54),'1 PLAYER',font=ImageFont.truetype(PS,24),fill=(240,240,240),anchor='mm')
  d.rectangle((0,0,W-1,H-1),outline=stripe,width=10)
  im.save(out,quality=95)
make('6475ca21d4563e81895b437b82c0db0178e1eebfdc99f2c4494d108be072f0e2.jpg','hayes-and-sons-game-cover-sunset.jpg',(255,236,90),(255,110,30),(230,40,40),(255,210,60))
make('bd27f9c56fc1735288a5bbff60abb4b1b34cdf97ed1f64fddfa8421b6191c304.jpg','hayes-and-sons-game-cover-night.jpg',(170,255,250),(40,200,120),(40,220,200),(120,255,170))
print('ok')
