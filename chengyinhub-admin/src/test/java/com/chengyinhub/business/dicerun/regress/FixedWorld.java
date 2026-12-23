package com.chengyinhub.business.dicerun.regress;

import java.lang.instrument.ClassFileTransformer;
import java.lang.instrument.Instrumentation;
import java.security.ProtectionDomain;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import net.bytebuddy.agent.ByteBuddyAgent;
import net.bytebuddy.jar.asm.ClassReader;
import net.bytebuddy.jar.asm.ClassVisitor;
import net.bytebuddy.jar.asm.ClassWriter;
import net.bytebuddy.jar.asm.Handle;
import net.bytebuddy.jar.asm.MethodVisitor;
import net.bytebuddy.jar.asm.Opcodes;

/**
 * 时间、随机数、单号、骰子都定死:把产品类里「现在几点」「来个随机数」这些调用换到这里来。
 * 产品代码一行不改;关上以后({@link #off})每个调用照旧走 JDK 原来的,不影响同一个 JVM 里别的测试。
 */
public final class FixedWorld {

    private static final String ME = "com/chengyinhub/business/dicerun/regress/FixedWorld";
    private static final String SECURE = ME + "$Dice";
    private static final String PLAIN = ME + "$Plain";
    private static final Set<String> STATICS = Set.of(
            "java/lang/System.currentTimeMillis", "java/lang/System.nanoTime",
            "java/time/Instant.now", "java/time/LocalDateTime.now", "java/time/LocalDate.now",
            "java/time/LocalTime.now", "java/time/ZonedDateTime.now",
            "java/time/Clock.system", "java/time/Clock.systemUTC", "java/time/Clock.systemDefaultZone",
            "java/util/UUID.randomUUID", "java/util/Calendar.getInstance", "java/util/Collections.shuffle");
    private static final Set<String> MINE = Stream.of(FixedWorld.class.getDeclaredMethods())
            .map(m -> m.getName() + net.bytebuddy.jar.asm.Type.getMethodDescriptor(m)).collect(Collectors.toSet());

    private static volatile boolean on;
    private static boolean installed;
    private static long millis;
    private static long ids;
    private static Random random = new Random(1);
    private static final Deque<Integer> D20 = new ArrayDeque<>();

    private FixedWorld() { }

    /** 换掉调用。已经加载过的产品类也重新换一遍,所以跟别的测试谁先谁后都行。 */
    static synchronized void install() throws Exception {
        if (installed) return;
        Instrumentation inst = ByteBuddyAgent.install();
        inst.addTransformer(new Rewrite(), true);
        List<Class<?>> loaded = new ArrayList<>();
        for (Class<?> c : inst.getAllLoadedClasses()) {
            if (mine(c.getName().replace('.', '/')) && !c.isInterface() && !c.isArray() && !c.isHidden()
                    && inst.isModifiableClass(c)) loaded.add(c);
        }
        if (!loaded.isEmpty()) inst.retransformClasses(loaded.toArray(new Class<?>[0]));
        installed = true;
    }

    static void on(Instant start) {
        millis = start.toEpochMilli();
        ids = 0;
        random = new Random(20261223);
        D20.clear();
        on = true;
    }

    static void off() { on = false; }

    static void pass(long seconds) { millis += seconds * 1000; }

    static long at() { return millis; }

    /** 接下来几颗骰子掷出几点,先进先出;没排的按固定种子走。 */
    static void dice(int... faces) { for (int f : faces) D20.add(f); }

    private static boolean mine(String name) {
        return name != null && name.startsWith("com/chengyinhub/") && !name.startsWith("com/chengyinhub/business/dicerun/regress/")
                && !name.contains("$$") && !name.contains("$Mockito");
    }

    // ---------- 换过来以后走的 ----------
    public static long currentTimeMillis() { return on ? millis : System.currentTimeMillis(); }
    public static long nanoTime() { return on ? millis * 1_000_000 : System.nanoTime(); }
    public static java.util.Date date() { return new java.util.Date(currentTimeMillis()); }
    public static Instant now() { return on ? Instant.ofEpochMilli(millis) : Instant.now(); }
    public static Clock system(ZoneId zone) { return new Ticking(zone); }
    public static Clock systemUTC() { return new Ticking(ZoneId.of("Z")); }
    public static Clock systemDefaultZone() { return new Ticking(ZoneId.systemDefault()); }
    public static LocalDateTime localDateTime(ZoneId zone) { return LocalDateTime.now(new Ticking(zone)); }
    public static LocalDate localDate(ZoneId zone) { return LocalDate.now(new Ticking(zone)); }
    public static LocalTime localTime(ZoneId zone) { return LocalTime.now(new Ticking(zone)); }
    public static ZonedDateTime zoned(ZoneId zone) { return ZonedDateTime.now(new Ticking(zone)); }
    public static UUID randomUUID() { return on ? new UUID(0x4000L, 0x8000000000000000L | ++ids) : UUID.randomUUID(); }
    public static Calendar getInstance() { return set(Calendar.getInstance()); }
    public static Calendar getInstance(TimeZone zone) { return set(Calendar.getInstance(zone)); }
    public static Calendar getInstance(Locale locale) { return set(Calendar.getInstance(locale)); }
    public static Calendar getInstance(TimeZone zone, Locale locale) { return set(Calendar.getInstance(zone, locale)); }
    public static void shuffle(List<?> list) { java.util.Collections.shuffle(list, on ? random : new Random()); }
    public static void shuffle(List<?> list, Random by) { java.util.Collections.shuffle(list, by); }
    public static int nextInt(ThreadLocalRandom r) { return on ? random.nextInt() : r.nextInt(); }
    public static int nextInt(ThreadLocalRandom r, int bound) { return on ? random.nextInt(bound) : r.nextInt(bound); }
    public static int nextInt(ThreadLocalRandom r, int from, int to) { return on ? random.nextInt(from, to) : r.nextInt(from, to); }
    public static long nextLong(ThreadLocalRandom r) { return on ? random.nextLong() : r.nextLong(); }
    public static long nextLong(ThreadLocalRandom r, long bound) { return on ? random.nextLong(bound) : r.nextLong(bound); }
    public static long nextLong(ThreadLocalRandom r, long from, long to) { return on ? random.nextLong(from, to) : r.nextLong(from, to); }
    public static double nextDouble(ThreadLocalRandom r) { return on ? random.nextDouble() : r.nextDouble(); }

    private static Calendar set(Calendar c) { if (on) c.setTimeInMillis(millis); return c; }

    private static final class Ticking extends Clock {
        private final ZoneId zone;
        private Ticking(ZoneId zone) { this.zone = zone; }
        @Override public ZoneId getZone() { return zone; }
        @Override public Clock withZone(ZoneId other) { return new Ticking(other); }
        @Override public Instant instant() { return FixedWorld.now(); }
        @Override public long millis() { return currentTimeMillis(); }
        @Override public boolean equals(Object other) { return other instanceof Ticking t && t.zone.equals(zone); }
        @Override public int hashCode() { return zone.hashCode(); }
    }

    /** 产品里 new SecureRandom() 拿到的。掷二十面骰先看排好的点数。 */
    public static final class Dice extends SecureRandom {
        private static final long serialVersionUID = 1L;
        public Dice() { }
        public Dice(byte[] seed) { super(seed); }
        @Override public int nextInt() { return on ? random.nextInt() : super.nextInt(); }
        @Override public int nextInt(int bound) {
            if (!on) return super.nextInt(bound);
            if (bound == 20 && !D20.isEmpty()) return D20.poll() - 1;
            return random.nextInt(bound);
        }
        @Override public int nextInt(int from, int to) { return on ? random.nextInt(from, to) : super.nextInt(from, to); }
        @Override public long nextLong() { return on ? random.nextLong() : super.nextLong(); }
        @Override public double nextDouble() { return on ? random.nextDouble() : super.nextDouble(); }
        @Override public boolean nextBoolean() { return on ? random.nextBoolean() : super.nextBoolean(); }
        @Override public void nextBytes(byte[] bytes) { if (on) random.nextBytes(bytes); else super.nextBytes(bytes); }
    }

    /** 产品里 new Random() 拿到的;带种子的照旧。 */
    public static final class Plain extends Random {
        private static final long serialVersionUID = 1L;
        public Plain() { }
        public Plain(long seed) { super(seed); seeded = true; }
        private boolean seeded;
        @Override protected int next(int bits) { return on && !seeded ? random.nextInt() >>> (32 - bits) : super.next(bits); }
    }

    // ---------- 改字节码 ----------
    private static final class Rewrite implements ClassFileTransformer {
        @Override
        public byte[] transform(ClassLoader loader, String name, Class<?> type, ProtectionDomain domain, byte[] bytes) {
            if (!mine(name)) return null;
            try {
                ClassReader in = new ClassReader(bytes);
                ClassWriter out = new ClassWriter(in, ClassWriter.COMPUTE_MAXS);
                boolean[] changed = {false};
                in.accept(new ClassVisitor(Opcodes.ASM9, out) {
                    @Override
                    public MethodVisitor visitMethod(int access, String method, String desc, String sig, String[] ex) {
                        return new Calls(super.visitMethod(access, method, desc, sig, ex), changed);
                    }
                }, 0);
                return changed[0] ? out.toByteArray() : null;
            } catch (Throwable broken) {
                throw new IllegalStateException("定时间失败:" + name, broken);
            }
        }
    }

    private static final class Calls extends MethodVisitor {
        private final boolean[] changed;

        private Calls(MethodVisitor next, boolean[] changed) { super(Opcodes.ASM9, next); this.changed = changed; }

        private static String swap(String type) {
            return "java/security/SecureRandom".equals(type) ? SECURE : "java/util/Random".equals(type) ? PLAIN : null;
        }

        @Override
        public void visitTypeInsn(int op, String type) {
            String mine = op == Opcodes.NEW ? swap(type) : null;
            if (mine != null) changed[0] = true;
            super.visitTypeInsn(op, mine == null ? type : mine);
        }

        @Override
        public void visitMethodInsn(int op, String owner, String name, String desc, boolean itf) {
            if (op == Opcodes.INVOKESPECIAL && "<init>".equals(name)) {
                if (swap(owner) != null) { changed[0] = true; super.visitMethodInsn(op, swap(owner), name, desc, false); return; }
                if ("java/util/Date".equals(owner) && "()V".equals(desc)) {
                    changed[0] = true;
                    super.visitMethodInsn(Opcodes.INVOKESTATIC, ME, "currentTimeMillis", "()J", false);
                    super.visitMethodInsn(op, owner, name, "(J)V", false);
                    return;
                }
            }
            if (op == Opcodes.INVOKEVIRTUAL && "java/util/concurrent/ThreadLocalRandom".equals(owner)) {
                changed[0] = true;
                super.visitMethodInsn(Opcodes.INVOKESTATIC, ME, need(name, "(L" + owner + ";" + desc.substring(1)),
                        "(L" + owner + ";" + desc.substring(1), false);
                return;
            }
            if (op == Opcodes.INVOKESTATIC && STATICS.contains(owner + "." + name) && !desc.startsWith("(Ljava/time/Clock;)")) {
                changed[0] = true;
                String zoned = switch (owner) {
                    case "java/time/LocalDateTime" -> "localDateTime";
                    case "java/time/LocalDate" -> "localDate";
                    case "java/time/LocalTime" -> "localTime";
                    case "java/time/ZonedDateTime" -> "zoned";
                    default -> null;
                };
                if (zoned == null) {
                    super.visitMethodInsn(op, ME, need(name, desc), desc, false);
                    return;
                }
                if (desc.startsWith("()")) super.visitMethodInsn(op, "java/time/ZoneId", "systemDefault", "()Ljava/time/ZoneId;", false);
                String full = "(Ljava/time/ZoneId;)L" + owner + ";";
                super.visitMethodInsn(op, ME, need(zoned, full), full, false);
                return;
            }
            super.visitMethodInsn(op, owner, name, desc, itf);
        }

        @Override
        public void visitInvokeDynamicInsn(String name, String desc, Handle boot, Object... args) {
            Object[] mine = Arrays.stream(args).map(a -> {
                if (!(a instanceof Handle h)) return a;
                if (h.getTag() == Opcodes.H_INVOKESTATIC && STATICS.contains(h.getOwner() + "." + h.getName())
                        && MINE.contains(h.getName() + h.getDesc())) {
                    changed[0] = true;
                    return new Handle(h.getTag(), ME, h.getName(), h.getDesc(), false);
                }
                if (h.getTag() == Opcodes.H_NEWINVOKESPECIAL && "java/util/Date".equals(h.getOwner()) && "()V".equals(h.getDesc())) {
                    changed[0] = true;
                    return new Handle(Opcodes.H_INVOKESTATIC, ME, "date", "()Ljava/util/Date;", false);
                }
                return a;
            }).toArray();
            super.visitInvokeDynamicInsn(name, desc, boot, mine);
        }

        private static String need(String name, String desc) {
            if (!MINE.contains(name + desc)) throw new IllegalStateException("还没定住的调用:" + name + desc);
            return name;
        }
    }
}
