package com.chengyinhub.business.service.support;

import java.text.Normalizer;
import java.time.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

public final class StudioKitRules {
    private StudioKitRules() {}

    public record Board(String kind, List<String> cards, String prompt, int number, UUID challengeId) {
        public Board {
            cards = List.copyOf(cards);
        }
    }

    private enum Kind {
        qa(2, 8), predict(2, 8), blindTaste(2, 6), musicCorner(3, 8), trueFalse(2),
        branch(2, 4), profile(2, 6), estimate(1), typeIn, note, diyName,
        sort(2, 8), silentOrder(2, 8), match(2, 4), classify(2, 8),
        compare(2, 8), pricePair(2, 8), barter(4, 8),
        coinFlip(2), diceRoll(6), random(2, 8),
        reaction, ballShake, quietHold, countdown, stopwatch,
        imageGuess(3, 7), jigsaw(1), scratchCard(1), hiddenObject(3, 8),
        bingo(9), hangman(5, 16), mixer(2, 4), shout, slowTask, dailySign,
        timeWindow(4), steps(2), walk(2), photoCheck(2), scan(2), compass(2);

        final int min;
        final int max;

        Kind() { this(0, 0); }
        Kind(int size) { this(size, size); }
        Kind(int min, int max) {
            this.min = min;
            this.max = max;
        }
    }

    @FunctionalInterface
    private interface Check {
        boolean test(Board board, List<String> values, Instant now);
    }

    private record Rule(List<String> cards, int number, Check check) {
        Rule(List<String> cards, Check check) { this(cards, 0, check); }
    }

    private static final Set<String> KINDS = Arrays.stream(Kind.values())
            .map(Kind::name).collect(Collectors.toUnmodifiableSet());
    private static final Set<String> ICONS = Set.of(
            "moon", "sun", "star", "leaf", "key", "boat", "bird", "clock", "door", "bell");
    private static final ZoneId BEIJING = ZoneId.of("Asia/Shanghai");
    private static final Pattern UINT = Pattern.compile("0|[1-9][0-9]{0,5}");
    private static final Pattern CLOCK = Pattern.compile("(?:[01][0-9]|2[0-3]):[0-5][0-9]");
    private static final Pattern CODE = Pattern.compile("CHEIN-[A-Z0-9]{3,24}");
    private static final List<String> PUZZLE = List.of("0", "1", "2", "3", "4", "5", "6", "7", "8");

    public static Set<String> kinds() {
        return KINDS;
    }

    public static String issue(String kind, String a, String b) {
        try {
            rule(kindOf(kind), a, b);
            return null;
        } catch (IllegalArgumentException e) {
            return e.getMessage();
        }
    }

    public static Board open(String kind, String a, String b, String prompt,
                             UUID challengeId, Instant now) {
        require(challengeId != null && now != null, "缺少题目编号或开题时间");
        Kind k = kindOf(kind);
        Rule r = rule(k, a, b);
        List<String> cards = new ArrayList<>(r.cards());
        int number = r.number();

        // Shuffle once and persist the result in the room. A public nonce must not encode the answer.
        Random random = java.util.concurrent.ThreadLocalRandom.current();
        switch (k) {
            case sort, silentOrder, match, hangman -> {
                int from = k == Kind.match ? cards.size() / 2 : 0;
                List<String> part = cards.subList(from, cards.size());
                Collections.shuffle(part, random);
                if (cards.equals(r.cards())) Collections.rotate(part, -1);
            }
            case coinFlip, diceRoll, random -> number = random.nextInt(cards.size());
            case dailySign -> cards = List.of(day(now));
            default -> {}
        }
        return new Board(k.name(), cards, prompt, number, challengeId);
    }

    public static boolean accepts(Board board, String a, String b, List<String> values, Instant now) {
        if (board == null || board.challengeId() == null || now == null
                || values == null || values.isEmpty() || values.size() > 16) return false;
        try {
            Kind k = kindOf(board.kind());
            Rule r = rule(k, a, b);
            if (!compatible(k, r, board)) return false;
            List<String> v = new ArrayList<>(values.size());
            for (Object value : values) {
                if (!(value instanceof String s)) return false;
                v.add(field(text(s, false), 80));
            }
            return r.check().test(board, v, now);
        } catch (IllegalArgumentException | DateTimeException e) {
            return false;
        }
    }

    public static String consequence(Board board, String b, List<String> values) {
        if (board == null || values == null || values.size() != 1) return "";
        try {
            int n = board.cards().size();
            return switch (kindOf(board.kind())) {
                case branch, profile -> {
                    int i = integer(text(values.getFirst(), false), 0, n - 1);
                    yield outcomes(text(b, true), n).get(i);
                }
                case coinFlip, diceRoll, random -> {
                    int i = board.number();
                    yield i >= 0 && i < n && str(i).equals(text(values.getFirst(), false))
                            ? board.cards().get(i) : "";
                }
                default -> "";
            };
        } catch (IllegalArgumentException e) {
            return "";
        }
    }

    private static Rule rule(Kind k, String a, String rawB) {
        List<String> c = text(a, true).lines().map(String::strip)
                .filter(s -> !s.isEmpty()).limit(k.max + 1L).toList();
        int n = c.size();
        require(n >= k.min && n <= k.max, "公开材料行数不符合玩法要求");
        if (k != Kind.match && k != Kind.classify) {
            c.forEach(s -> field(s, 80));
            distinct(c);
        }

        String b = text(rawB, k == Kind.branch || k == Kind.profile);
        switch (k) {
            case note, diyName, sort, silentOrder, match, classify, coinFlip, diceRoll,
                    random, jigsaw, scratchCard, bingo, shout, dailySign ->
                    require(b.isEmpty(), "此玩法不允许填写保密规则");
            default -> require(!b.isEmpty(), "缺少保密规则");
        }

        return switch (k) {
            case qa, predict, blindTaste, musicCorner, trueFalse, imageGuess, hiddenObject -> {
                if (k == Kind.imageGuess) icon(c.getFirst());
                int i = choice(c, b, k == Kind.imageGuess ? 1 : 0);
                yield new Rule(c, k == Kind.hiddenObject ? i : 0,
                        (board, v, now) -> v.equals(List.of(str(i))));
            }
            case branch, profile -> {
                outcomes(b, n);
                yield new Rule(c, (board, v, now) -> v.size() == 1 && count(v.getFirst()) < n);
            }
            case estimate -> {
                List<String> p = parts(b, 2);
                int target = count(p.getFirst()), tolerance = count(p.getLast());
                yield new Rule(c, (board, v, now) -> v.size() == 1
                        && Math.abs(count(v.getFirst()) - target) <= tolerance);
            }
            case typeIn -> exact(c, List.of(field(b, 80)));
            case note -> exact(c, List.of("sealed"));
            case diyName -> exact(c, List.of("named"));
            case sort, silentOrder -> ordered(c, 0);
            case match, classify -> columns(k, c);
            case compare, pricePair, barter -> {
                List<String> p = parts(b, 2);
                int x = choice(c, p.getFirst(), 0), y = choice(c, p.getLast(), 0);
                require(x != y, "必须指定两个不同选项");
                if (k == Kind.barter) {
                    require(n % 2 == 0 && x < n / 2 && y >= n / 2, "持有项和换取项分组错误");
                }
                yield exact(c, List.of(str(Math.min(x, y)), str(Math.max(x, y))));
            }
            case coinFlip, diceRoll, random ->
                    new Rule(c, (board, v, now) -> v.equals(List.of(str(board.number()))));
            case reaction, ballShake, quietHold, countdown, stopwatch, slowTask -> timed(k, c, b);
            case jigsaw -> {
                icon(c.getFirst());
                yield exact(c, PUZZLE);
            }
            case scratchCard -> new Rule(c, (board, v, now) ->
                    pair(v, "scratch") && between(count(v.getLast()), 60, 100));
            case bingo -> new Rule(c, (board, v, now) -> bingo(v));
            case hangman -> {
                require(c.stream().allMatch(s -> length(s) == 1), "字卡必须为单字");
                field(b, 8);
                require(length(b) >= 2 && b.codePoints().allMatch(cp -> c.contains(Character.toString(cp))),
                        "答案长度不合规则或包含卡组外的字");
                yield new Rule(c, length(b), (board, v, now) -> v.equals(List.of(b)));
            }
            case mixer -> {
                List<String> levels = parts(b, n);
                levels.forEach(s -> integer(s, 0, 3));
                yield exact(c, levels);
            }
            case shout -> new Rule(c, (board, v, now) ->
                    v.equals(List.of("voice")) || v.equals(List.of("tap", "4")));
            case dailySign -> new Rule(c, (board, v, now) ->
                    v.equals(List.of("day", board.cards().getFirst())));
            case timeWindow -> {
                LocalTime start = clock(c.get(0)), end = clock(c.get(1));
                require(!start.equals(end), "开启和关闭时间不能相同");
                List<String> archive = List.of("archive", str(choice(c, b, 2)));
                yield new Rule(c, (board, v, now) -> {
                    if (v.equals(archive)) return true;
                    if (!v.equals(List.of("window"))) return false;
                    LocalTime t = now.atZone(BEIJING).toLocalTime();
                    return start.isBefore(end)
                            ? !t.isBefore(start) && t.isBefore(end)
                            : !t.isBefore(start) || t.isBefore(end);
                });
            }
            case steps, walk, photoCheck, scan, compass -> device(k, c, b);
        };
    }

    private static Rule exact(List<String> cards, List<String> answer) {
        return new Rule(cards, (board, v, now) -> v.equals(answer));
    }

    private static Rule ordered(List<String> original, int from) {
        return new Rule(original, (board, v, now) -> {
            if (v.size() != original.size() - from) return false;
            for (int i = from; i < original.size(); i++) {
                int index = count(v.get(i - from));
                if (index < from || index >= original.size()
                        || !original.get(i).equals(board.cards().get(index))) return false;
            }
            return true;
        });
    }

    private static Rule columns(Kind k, List<String> rows) {
        List<String> left = new ArrayList<>(), right = new ArrayList<>();
        for (String row : rows) {
            List<String> p = parts(row, 2);
            left.add(p.getFirst());
            right.add(p.getLast());
        }
        if (k == Kind.match) {
            int half = left.size();
            left.addAll(right);
            distinct(left);
            return ordered(List.copyOf(left), half);
        }
        distinct(left);
        require(new HashSet<>(right).equals(Set.of("甲", "乙")), "分类必须且只能包含甲乙两类");
        return exact(List.copyOf(left), right.stream().map(s -> s.equals("甲") ? "0" : "1").toList());
    }

    private static Rule timed(Kind k, List<String> c, String b) {
        int target = switch (k) {
            case reaction -> integer(b, 300, 10000);
            case ballShake -> integer(b, 3, 24);
            case quietHold -> integer(b, 2, 15);
            case countdown -> integer(b, 3, 30);
            case stopwatch, slowTask -> integer(b, 2, 30);
            default -> throw new IllegalArgumentException("不支持的计时玩法");
        };
        return new Rule(c, target, (board, v, now) -> {
            if (v.size() != 2) return false;
            String mode = v.getFirst();
            int x = count(v.getLast());
            return switch (k) {
                case ballShake -> (mode.equals("shake") || mode.equals("tap")) && x == target;
                case quietHold -> (mode.equals("still") || mode.equals("hold")) && x >= target;
                case slowTask -> mode.equals("seconds") && x >= target;
                case reaction, countdown, stopwatch ->
                        (mode.equals("accessible") && x == 4)
                        || (mode.equals("ms") && x > 0 && switch (k) {
                            case reaction -> x <= target;
                            case countdown -> x <= target * 1000;
                            case stopwatch -> Math.abs(x - target * 1000) <= 500;
                            default -> false;
                        });
                default -> false;
            };
        });
    }

    private static Rule device(Kind k, List<String> c, String b) {
        List<String> p = parts(b, 2);
        String target = p.getFirst();
        List<String> archive = List.of("archive", str(choice(c, p.getLast(), 0)));
        int number = switch (k) {
            case steps -> integer(target, 5, 300);
            case walk -> integer(target, 10, 300);
            case photoCheck -> integer(target, 0, 2);
            case compass -> integer(target, 0, 359);
            case scan -> {
                require(CODE.matcher(target).matches(), "扫码目标格式错误");
                yield 0;
            }
            default -> throw new IllegalArgumentException("不支持的设备玩法");
        };
        return new Rule(c, number, (board, v, now) -> {
            if (v.equals(archive)) return true;
            return switch (k) {
                case steps -> pair(v, "steps") && count(v.getLast()) >= number;
                case walk -> pair(v, "meters") && count(v.getLast()) >= number;
                case photoCheck -> v.equals(List.of("vision", target));
                case scan -> v.equals(List.of("scan", target));
                case compass -> {
                    if (!pair(v, "bearing")) yield false;
                    int diff = Math.abs(integer(v.getLast(), 0, 359) - number);
                    yield Math.min(diff, 360 - diff) <= 15;
                }
                default -> false;
            };
        });
    }

    // Only verify the persisted public projection. Never reshuffle or resolve the player's answer here.
    static boolean compatible(Board board, String a, String b) {
        if (board == null || board.challengeId() == null) return false;
        try {
            Kind kind = kindOf(board.kind());
            return compatible(kind, rule(kind, a, b), board);
        } catch (IllegalArgumentException | DateTimeException invalid) {
            return false;
        }
    }

    private static boolean compatible(Kind k, Rule r, Board board) {
        List<String> cards = board.cards(), original = r.cards();
        int number = board.number();
        if (!k.name().equals(board.kind())) return false;
        return switch (k) {
            case coinFlip, diceRoll, random ->
                    cards.equals(original) && number >= 0 && number < cards.size();
            case dailySign -> cards.size() == 1 && number == 0
                    && cards.getFirst().length() == 10
                    && LocalDate.parse(cards.getFirst()).getYear() > 0;
            case sort, silentOrder, match, hangman -> {
                if (number != r.number() || cards.size() != original.size()
                        || !cards.containsAll(original)) yield false;
                if (k == Kind.match) {
                    int half = cards.size() / 2;
                    yield cards.subList(0, half).equals(original.subList(0, half));
                }
                yield k == Kind.hangman || !cards.equals(original);
            }
            default -> number == r.number() && cards.equals(original);
        };
    }

    private static boolean bingo(List<String> v) {
        if (v.size() != 3) return false;
        int x = count(v.get(0)), y = count(v.get(1)), z = count(v.get(2));
        if (x >= y || y >= z || z > 8 || y - x != z - y) return false;
        return switch (y - x) {
            case 1 -> x % 3 == 0;
            case 3 -> true;
            case 2, 4 -> y == 4;
            default -> false;
        };
    }

    private static Kind kindOf(String raw) {
        String key = text(raw, false);
        require(key.equals(raw) && KINDS.contains(key), "不支持的玩法");
        return Kind.valueOf(key);
    }

    private static String text(String raw, boolean multiline) {
        if (raw == null) return "";
        require(raw.codePoints().noneMatch(cp ->
                (Character.isISOControl(cp) && !(multiline && (cp == '\r' || cp == '\n')))
                || Character.getType(cp) == Character.FORMAT || Character.getType(cp) == Character.SURROGATE || cp == 0x2028 || cp == 0x2029),
                "文本包含非法字符");
        return Normalizer.normalize(raw, Normalizer.Form.NFC)
                .replace('\u00a0', ' ').replace('\u2007', ' ').replace('\u202f', ' ').strip();
    }

    private static String field(String s, int max) {
        String value = s.strip();
        require(!value.isEmpty() && value.indexOf('|') < 0 && length(value) <= max,
                "字段为空、过长或包含非法分隔符");
        return value;
    }

    private static List<String> parts(String s, int n) {
        String[] p = s.split("\\|", n + 1);
        require(p.length == n, "字段数量不符合玩法要求");
        return Arrays.stream(p).map(x -> field(x, 80)).toList();
    }

    private static List<String> outcomes(String b, int n) {
        List<String> result = b.lines().limit(n + 1L).map(s -> field(s, 300)).toList();
        require(result.size() == n, "剧情后果必须与选项逐行对应");
        return result;
    }

    private static void distinct(List<String> cards) {
        require(new HashSet<>(cards).size() == cards.size(), "公开卡片不能重复");
    }

    private static void icon(String s) {
        require(ICONS.contains(s), "图标编号无效");
    }

    private static int choice(List<String> cards, String s, int from) {
        int index = cards.indexOf(field(s, 80));
        require(index >= from, "指定答案不在可选范围内");
        return index;
    }

    private static LocalTime clock(String s) {
        require(CLOCK.matcher(s).matches(), "时间必须为有效的两位小时和分钟");
        return LocalTime.parse(s);
    }

    private static String day(Instant now) {
        try {
            LocalDate date = now.atZone(BEIJING).toLocalDate();
            require(between(date.getYear(), 1, 9999), "开题日期超出范围");
            return date.toString();
        } catch (DateTimeException e) {
            throw new IllegalArgumentException("开题日期超出范围");
        }
    }

    private static int integer(String s, int min, int max) {
        require(UINT.matcher(s).matches(), "整数格式错误");
        int value = Integer.parseInt(s);
        require(between(value, min, max), "整数超出允许范围");
        return value;
    }

    private static int count(String s) { return integer(s, 0, 999999); }
    private static int length(String s) { return s.codePointCount(0, s.length()); }
    private static String str(int i) { return Integer.toString(i); }
    private static boolean between(int x, int min, int max) { return x >= min && x <= max; }
    private static boolean pair(List<String> v, String key) {
        return v.size() == 2 && v.getFirst().equals(key);
    }

    private static void require(boolean condition, String message) {
        if (!condition) throw new IllegalArgumentException(message);
    }
}
