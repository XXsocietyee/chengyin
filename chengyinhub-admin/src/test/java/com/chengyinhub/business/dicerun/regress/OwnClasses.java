package com.chengyinhub.business.dicerun.regress;

import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.junit.jupiter.api.extension.InvocationInterceptor;
import org.junit.jupiter.api.extension.ReflectiveInvocationContext;

/**
 * 这一组测试用自己的类加载器另装一份产品类,装的时候把时间和随机数换掉。
 * 这样改过的类、静态字段里的缓存都只在这一份里,整套后端测试放在一个进程里跑也互不影响。
 */
public final class OwnClasses implements InvocationInterceptor {

    private static final ClassLoader OWN = new Loader(OwnClasses.class.getClassLoader());

    @Override
    public void interceptTestMethod(Invocation<Void> call, ReflectiveInvocationContext<Method> what, ExtensionContext context) throws Throwable {
        call.skip();
        Thread thread = Thread.currentThread();
        ClassLoader before = thread.getContextClassLoader();
        thread.setContextClassLoader(OWN);
        try {
            Class<?> test = OWN.loadClass(what.getTargetClass().getName());
            Constructor<?> make = test.getDeclaredConstructor();
            make.setAccessible(true);
            Method method = test.getDeclaredMethod(what.getExecutable().getName());
            method.setAccessible(true);
            method.invoke(make.newInstance());
        } catch (InvocationTargetException e) {
            throw e.getCause();
        } finally {
            thread.setContextClassLoader(before);
        }
    }

    private static final class Loader extends ClassLoader {
        private Loader(ClassLoader parent) { super("dicerun-regress", parent); }

        @Override
        protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
            if (!name.startsWith("com.chengyinhub.")) return super.loadClass(name, resolve);
            synchronized (getClassLoadingLock(name)) {
                Class<?> c = findLoadedClass(name);
                if (c == null) {
                    String path = name.replace('.', '/');
                    try (InputStream in = getParent().getResourceAsStream(path + ".class")) {
                        if (in == null) throw new ClassNotFoundException(name);
                        byte[] bytes = FixedWorld.rewrite(path, in.readAllBytes());
                        c = defineClass(name, bytes, 0, bytes.length);
                    } catch (IOException e) { throw new ClassNotFoundException(name, e); }
                }
                if (resolve) resolveClass(c);
                return c;
            }
        }
    }
}
