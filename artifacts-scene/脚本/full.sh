# 成品：fe 空场，fb 远处大光圈，ft 有宠物骰子的（只给并排图用）
bash r.sh fe.exr --q 1.25 --s 1 --n $1 --crop 0 .31 1 1 | tail -1
bash r.sh fb.exr --q 2 --s 1 --n 80 --blur --crop 0 0 1 .42 | tail -1
bash r.sh ft.exr --q 1.25 --s 1 --n 56 --things . --crop 0 .31 1 1 | tail -1
