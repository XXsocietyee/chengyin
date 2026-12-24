S=工作目录; export MAT=$S/mat; $S/v/bin/python -W ignore /home/user/chengyin/artifacts-scene/脚本/render.py "$@" 2>&1 | grep -v "Deprec\|^ \|^$\|Fra:"
export MAT=$S/mat
