set -e
cd /workspace/video-drafts
C="/workspace/hayes-game/cover/hayes-and-sons-game-cover-sunset.jpg"
V="scale=720:-2,crop=720:1280,fps=30,setsar=1,format=yuv420p"
ffmpeg -loglevel error -y \
 -i dig/src1.mp4 -i dig/src2.mp4 -i dig/src3.mp4 -loop 1 -t 3.2 -i "$C" \
 -i overlays/dig-ai.png -i overlays/dig-hook.png -i overlays/dig-end-v2.png \
 -i sfx/thud.wav -i sfx/coinblip.wav -i sfx/rumble.wav -i sfx/sparkle.wav \
 -filter_complex "
 [0:v]trim=0:6.0,setpts=PTS-STARTPTS,$V[a0];
 [a0][5:v]overlay=enable='lt(t,3.0)'[a1]; [a1][4:v]overlay[va];
 [1:v]trim=0:5.8,setpts=PTS-STARTPTS,$V[b0]; [b0][4:v]overlay[vb];
 [2:v]trim=0.2:5.0,setpts=PTS-STARTPTS,$V[c0]; [c0][4:v]overlay[vc];
 [3:v]split[e1][e2];
 [e1]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,boxblur=20,eq=brightness=-0.25[ebg];
 [e2]scale=-2:800,zoompan=z='1+0.0006*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=576x800:fps=30[efg];
 [ebg][efg]overlay=(W-w)/2:150[e3]; [e3][6:v]overlay,fps=30,setsar=1,format=yuv420p,fade=t=in:d=0.25[vd];
 [va][vb][vc][vd]concat=n=4:v=1:a=0[v];
 [0:a]atrim=0:6.0,asetpts=PTS-STARTPTS,aresample=48000,afade=t=out:st=5.9:d=0.1[aa];
 [1:a]atrim=0:5.8,asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:d=0.05,afade=t=out:st=5.7:d=0.1[ab];
 [2:a]atrim=0.2:5.0,asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:d=0.05,afade=t=out:st=4.5:d=0.3[ac];
 [9:a]atrim=0:3.2[rum]; [7:a]adelay=0[th]; [8:a]adelay=350|350[cb];
 [rum][th][cb]amix=3:normalize=0,aresample=48000,apad=whole_dur=3.2[ad];
 [aa][ab][ac][ad]concat=n=4:v=0:a=1,aformat=channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11[aout]" \
 -map "[v]" -map "[aout]" -c:v libx264 -preset slow -crf 19 -profile:v high -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -movflags +faststart \
 bigdig-asmr-draft-v2.mp4
