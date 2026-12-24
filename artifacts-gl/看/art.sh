#!/bin/sh
# 取样例素材（宠物图、样例照片、护照的粗体字），都在公开仓的 finale/web-final 里。用法：sh art.sh 目录；然后 export ENTER_ART=目录/proto/run/site WEB=$ENTER_ART ENTER_SITE=空目录
git fetch -q --depth 1 origin finale/web-final && mkdir -p "$1" && git archive FETCH_HEAD proto/run/site/pet proto/run/site/assets | tar x -C "$1"
