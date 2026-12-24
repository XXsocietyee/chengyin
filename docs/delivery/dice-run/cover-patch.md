# 开局、分点两屏：封面图透出来、顶上黑边

## 哪一层没盖住
`run-duel`、`run-points` 从来不铺底：地平线以上是透明的，全靠故事页 `.chfull` 里那张 `worldBg` 垫着。开局这时故事页还没铺正文，那张底图要晚一点才画好；`.chfull` 没盖住的地方，露出的是页面最底下那层 `.fx-bg`（`pages/play/index.wxml` 里 `topicCover` 那张虚化的封面）。
**这是照源码推的，真机没看。** 黑边是不是同一层，也没在真机上确认。

## 已经改的（在 run-duel 里）
开局这一场自己在最底下垫一层：先是外观的底色，整屏、不透明，再用现成的 `run-ground/backdrop` 画星空、纸、雨。`run-points` 盖在 `run-duel` 上面，分点时 `run-duel` 还在，所以两屏一起盖住。路上、结尾不垫，照旧透出故事页。

## 要总控定的（没改）
1. 封面那层在掷骰时本来就不用画，可以省掉。`pages/play/index.wxml` 两处 `fx-bg`，条件各加一句：
```diff
-<view class="fx-bg …" wx:if="{{sky && mode==2 && (topicCover || chapter.cover)}}">
+<view class="fx-bg …" wx:if="{{sky && mode==2 && order !== 'dice' && (topicCover || chapter.cover)}}">
-<view class="fx-bg …" wx:if="{{!sky && (topicCover || chapter.cover)}}">
+<view class="fx-bg …" wx:if="{{!sky && order !== 'dice' && (topicCover || chapter.cover)}}">
```
2. `run-ground/backdrop/index.wxss` 有两行 Skyline 不认：城市那行（一条里写了两张背景、`repeating-linear-gradient`、色标写 `rpx`），纸本红格那行（色标写 `rpx`）。纸本红格的两条竖线在手机上会没有。
