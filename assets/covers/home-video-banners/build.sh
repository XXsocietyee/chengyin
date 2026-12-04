#!/usr/bin/env bash
# 首页横幅视频产物生成器(2026-12-04)。
# 素材来自 Mixkit(mixkit.co,Mixkit License:可免费商用、无需署名,但不得把素材本身单独再分发),
# 所以 mp4 不进本公开仓:本脚本现场下载 → 裁成横幅竖幅 → 统一调色 → 输出到 out/(已 .gitignore)。
#   out/*.mp4 需上传到服务端静态目录 /profile/home-banners/(与旧 GIF 同目录)。
#   海报 jpg 写进 chengyinhub-xcx/images/(进主包,首帧立刻有图;视频加载失败/弱网/减弱动态时只显示它)。
# 依赖:curl、ffmpeg(带 libx264)。用法:bash assets/covers/home-video-banners/build.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMG="$HERE/../../../chengyinhub-xcx/images"
SRC="$HERE/sources"; OUT="$HERE/out"
mkdir -p "$SRC" "$OUT"

# 名称 | Mixkit 编号 | 分辨率 | 起点秒 | 时长秒 | 水平偏移(占原宽比例,正=右)
CLIPS="fog 26814 720 0 15 0
club 1216 1080 0 8 -0.09
friends 37008 720 2 8 0
shop 41859 1080 0 8 -0.03
mist 50957 720 0 5 0"

fetch() { # id res
  local f="$SRC/$1.mp4"
  [ -s "$f" ] || curl -fsSL -A 'Mozilla/5.0' -o "$f" "https://assets.mixkit.co/videos/$1/$1-$2.mp4"
}

# 横幅在真机约 0.58~0.6 宽高比(全宽 × 屏高-底栏-96px 露出区)。
W=520; H=896
GRADE="eq=contrast=1.06:saturation=1.08,unsharp=5:5:0.6,vignette=PI/5"
crop() { echo "crop=ih*0.58:ih:(iw-ih*0.58)/2+iw*($1):0,scale=$W:$H:flags=lanczos"; }
X264=(-an -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -movflags +faststart -r 30)

while read -r name id res ss dur dx; do
  fetch "$id" "$res"
  [ "$name" = mist ] && continue
  if [ "$name" = fog ]; then
    # 片头 5 秒:白雾(屏幕混合)在城市上散开 —— 首页冷启动只看这一次;之后循环从第 5 秒起。
    ffmpeg -nostdin -v error -y -ss "$ss" -t "$dur" -i "$SRC/$id.mp4" -i "$SRC/50957.mp4" -filter_complex \
      "[0:v]$(crop "$dx"),$GRADE,setsar=1,format=gbrp[city];
       [1:v]$(crop 0),fade=in:st=0:d=0.4,fade=out:st=3.8:d=1.2,tpad=stop_mode=clone:stop_duration=$dur,setsar=1,format=gbrp[mist];
       [city][mist]blend=all_mode=screen:shortest=1,format=yuv420p" \
      "${X264[@]}" "$OUT/home-banner-$name.mp4"
  else
    ffmpeg -nostdin -v error -y -ss "$ss" -t "$dur" -i "$SRC/$id.mp4" -vf "$(crop "$dx"),$GRADE" \
      "${X264[@]}" "$OUT/home-banner-$name.mp4"
  fi
  # 海报 = 视频第一帧(片头雾还没起),压到约 10KB:主包资源棘轮只准降。
  ffmpeg -nostdin -v error -y -ss 0 -i "$OUT/home-banner-$name.mp4" -frames:v 1 -vf "scale=300:-2" -q:v 7 "$IMG/home-hero-$name.jpg"
done <<< "$CLIPS"

ls -l "$OUT" "$IMG"/home-hero-*.jpg
