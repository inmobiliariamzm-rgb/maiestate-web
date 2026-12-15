#!/bin/bash
# Genera los cuadros del recorrido de la home (public/recorrido/v1) a partir de los clips propios.
# Uso: bash scripts/recorrido-frames.sh  (requiere ffmpeg con libwebp). Luego copiar OUT/d y OUT/m a public/recorrido/vN/.
set -e
SRC=/mnt/project-files/maiestate-videos/clips-ale-2026-12-07
OUT=/tmp/frames
rm -rf $OUT/d $OUT/m; mkdir -p $OUT/d $OUT/m $OUT/tmp
N=30
# name start dur cropY(fraction of free space for desktop band)
clips=(
"eaf761c6-12062275_1080_1920_60fps.mp4 0 8 0.5"
"5bfc7cc0-17436023_2160_3840_30fps.mp4 0.3 5.2 0.55"
"cc365eb6-15875813_2160_3840_30fps.mp4 0 7.5 0.55"
"4f6d2f15-14498961_2160_3840_24fps.mp4 0 6.2 0.5"
)
i=0
for c in "${clips[@]}"; do
  set -- $c
  f=$1; ss=$2; t=$3; cy=$4
  fps=$(python3 -c "print($N/$t)")
  rm -f $OUT/tmp/*
  ffmpeg -v error -y -ss $ss -t $t -i "$SRC/$f" -vf "fps=$fps,crop=iw:iw*9/16:0:(ih-iw*9/16)*$cy,scale=1280:720:flags=lanczos" -frames:v $N -c:v libwebp -quality 58 -compression_level 6 $OUT/tmp/d%03d.webp
  ffmpeg -v error -y -ss $ss -t $t -i "$SRC/$f" -vf "fps=$fps,scale=720:1280:flags=lanczos" -frames:v $N -c:v libwebp -quality 52 -compression_level 6 $OUT/tmp/m%03d.webp
  for k in $(seq 1 $N); do
    n=$(printf "%03d" $((i*N+k-1)))
    mv $OUT/tmp/d$(printf "%03d" $k).webp $OUT/d/$n.webp
    mv $OUT/tmp/m$(printf "%03d" $k).webp $OUT/m/$n.webp
  done
  i=$((i+1))
done
du -sh $OUT/d $OUT/m; ls $OUT/d | wc -l
