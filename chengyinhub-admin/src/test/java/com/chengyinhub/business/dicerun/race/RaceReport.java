package com.chengyinhub.business.dicerun.race;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;

/** 跑出来的表,放在 chengyinhub-admin/target/race/ 下。 */
final class RaceReport {
    private RaceReport() { }

    static Path folder() {
        try {
            return Files.createDirectories(Path.of(System.getProperty("race.out", RaceWorld.repo().resolve("chengyinhub-admin/target/race").toString())).resolve(RaceWorld.MYSQL.isEmpty() ? "h2" : "mysql"));
        } catch (IOException failed) {
            throw new IllegalStateException(failed);
        }
    }

    static synchronized void line(String file, String text) {
        try {
            Files.writeString(folder().resolve(file + ".txt"), text + "\n", StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException failed) {
            throw new IllegalStateException(failed);
        }
    }
}
