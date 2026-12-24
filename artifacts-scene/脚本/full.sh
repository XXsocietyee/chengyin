bash r.sh ft.exr --q 1 --s 1 --n $1 --things . --crop 0 .31 1 1 | tail -1
bash r.sh fb.exr --q 2 --s 1 --n 96 --blur --crop 0 0 1 .42 | tail -1
bash r.sh fe.exr --q 1 --s 1 --n $1 --crop 0 .31 1 1 | tail -1
