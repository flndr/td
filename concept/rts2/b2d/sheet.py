import sys
from PIL import Image
D='/tmp/claude-0/s/158573741181/scratchpad/ages-rts2/b2d/'
R='shooter bombard snare treasury marksman rally plague storm'.split()
W=Image.new('RGB',(1280,640))
for i,r in enumerate(R):
    try: W.paste(Image.open(D+'tower-'+r+'.png'),((i%4)*320,(i//4)*320))
    except Exception as e: print(e)
W.save(D+'check-sheet.png')
