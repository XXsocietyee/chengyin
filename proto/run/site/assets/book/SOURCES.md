# 护照册子的素材出处
- city.woff2：Noto Serif SC Black 的子集（SIL Open Font License 1.1），只含城市名和数字用到的字。https://fonts.google.com/noto/specimen/Noto+Serif+SC
- 纸纹、机雕花纹、水印、机读字、爪印：都由 `src/fin/book.js` 用代码画，没有外来图片。
- 照片：用路线自己的站点图，样例见 `../sample/SOURCES.md`。
- heavy.woff2：Noto Sans SC Black（和思源黑体 Heavy 同一套字形，© 2014-2021 Adobe，SIL Open Font License 1.1，https://scripts.sil.org/OFL ）的子集，1126 个字：示范路线用到的字、数字、常见的地名用字。取自 npm 包 `@expo-google-fonts/noto-sans-sc` 0.4.4 的 `900Black`，用 `pyftsubset --flavor=woff2 --layout-features= --no-hinting` 裁。要加字：重裁，再把字补进 `src/fin/book.js` 的 `HAVE`。
