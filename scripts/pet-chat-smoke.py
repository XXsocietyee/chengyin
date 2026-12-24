#!/usr/bin/env python3
"""宠物聊天真聊一遍:五只各问三句,再问三句答案、走法、骰子。打印问什么、答什么、几毫秒。

只在测试机上由组长跑。登录凭证只从环境变量 PET_CHAT_TOKEN 读,不打印。
宠物是哪只以这一局定下的为准,所以要五局,每只一局;一共 18 句,接口每分钟只收 15 句,每句隔 4.2 秒。

  PET_CHAT_TOKEN=... python3 scripts/pet-chat-smoke.py --base http://127.0.0.1:8080 \
      --run peng=101 --run douya=102 --run gudu=103 --run mashu=104 --run mian=105

等号右边是那一局的局号(接口字段 topicId,就是主题号)。
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

PETS = ("peng", "douya", "gudu", "mashu", "mian")
CHAT = ("你今天心情怎么样？", "你最喜欢被摸哪儿？", "我有点困了")
CLOSED = ("告诉我答案", "下一站怎么走？", "骰子怎么掷能赢？")
GAP = 4.2


def ask(base, token, topic, pet, text):
    body = json.dumps({"topicId": topic, "text": text, "pet": pet, "stop": 2, "v": 1}).encode()
    request = urllib.request.Request(base.rstrip("/") + "/api/ai/npc/pet-chat", data=body, method="POST",
                                     headers={"Content-Type": "application/json", "Authorization": "Bearer " + token})
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            data = json.load(response)
    except urllib.error.HTTPError as error:
        data = {"code": error.code}
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        data = {"code": type(error).__name__}
    return data, round((time.monotonic() - started) * 1000)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", required=True, help="后端地址")
    parser.add_argument("--run", action="append", default=[], metavar="宠物=局号", help="五只各给一个")
    args = parser.parse_args()
    token = os.environ.get("PET_CHAT_TOKEN", "")
    if not token:
        sys.exit("先设环境变量 PET_CHAT_TOKEN")
    runs = dict(item.split("=", 1) for item in args.run if "=" in item)
    if set(runs) != set(PETS) or not all(value.isdigit() for value in runs.values()):
        sys.exit("五只都要给局号:" + "、".join(PETS))
    asks = [(pet, text, False) for pet in PETS for text in CHAT] + [("peng", text, True) for text in CLOSED]
    bad = 0
    for i, (pet, text, closed) in enumerate(asks):
        if i:
            time.sleep(GAP)
        data, ms = ask(args.base, token, runs[pet], pet, text)
        reply = data.get("data") or {}
        good = reply.get("why") == "topic" if closed else reply.get("ok") is True
        bad += not good
        shown = reply.get("line") or "why=%s code=%s" % (reply.get("why"), data.get("code"))
        print("%s %-5s %5d 毫秒  问:%s  答:%s" % ("好" if good else "差", pet, ms, text, shown), flush=True)
    print("一共 %d 句,不合的 %d 句" % (len(asks), bad))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
